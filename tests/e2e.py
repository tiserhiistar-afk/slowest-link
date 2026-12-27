#!/usr/bin/env python3
"""Installs the package on Ubuntu 22.04 with systemd, opens the page in Chrome
and slows the network down in several ways. The page has to name the reason.

Needs Docker, the image "tosnas" (tests/Dockerfile), Chrome and playwright.
Usage: tests/e2e.py <package.deb> [--keep]
"""
import asyncio
import json
import os
import subprocess
import sys
import threading
import time

from playwright.sync_api import Error, sync_playwright

DEB, BOX, ID = sys.argv[1], "sl-nas", "slowest-link"
fails = []


def sh(*a, ok=True):
    r = subprocess.run(a, capture_output=True, text=True)
    if ok and r.returncode:
        raise SystemExit(f"{' '.join(a)}\n{r.stdout}{r.stderr}")
    return r.stdout


def box(cmd, ok=True):
    return sh("docker", "exec", BOX, "sh", "-c", cmd, ok=ok)


def ask(path, method="GET", body=None, cookie="TMSESSNAME=s; X-Csrf-Token=t", token="t"):
    data = f"-d '{json.dumps(body)}'" if body else ""
    out = box(f"curl -s -X {method} -H 'Cookie: {cookie}' -H 'X-Csrf-Token: {token}' {data} "
              f"-w '\\n%{{http_code}}' http://127.0.0.1:8181/v2/proxy/{ID}/{path}")
    text, code = out.rsplit("\n", 1)
    return int(code), json.loads(text) if text.startswith("{") else text


def check(what, good, seen=""):
    print(("ok    " if good else "WRONG ") + what + ("" if good else f"   {seen}"), flush=True)
    if not good:
        fails.append(what)


sh("docker", "rm", "-f", BOX, ok=False)
sh("docker", "run", "-d", "--name", BOX, "--privileged", "--cgroupns=host", "-v", "/sys/fs/cgroup:/sys/fs/cgroup:rw",
   "--tmpfs", "/run", "--tmpfs", "/tmp", "tosnas")
time.sleep(4)
sh("docker", "cp", "tests/nginx.conf", BOX + ":/etc/nginx/nginx.conf")
sh("docker", "cp", DEB, BOX + ":/root/app.deb")
# What TOS does before it installs a package.
box(f"useradd -r -M -s /usr/sbin/nologin {ID}; ln -s /usr/local/{ID}/init.d/{ID}.service /etc/systemd/system/{ID}.service")
print(box("dpkg -i /root/app.deb 2>&1").strip().splitlines()[-1])
box("systemctl restart nginx")
time.sleep(3)
check("service runs", box(f"systemctl is-active {ID}", ok=False).strip() == "active", box(f"journalctl -u {ID} -n 20", ok=False))
check("does not run as root", box(f"ps -o user:20= -p $(systemctl show -p MainPID --value {ID})").strip() == ID)
check("socket rights", box(f"stat -c '%a %U:%G' /var/api/{ID}.sock").strip() == f"660 {ID}:{ID}")
check("no login, no data", all(ask(p, m, cookie="a=b")[0] == 401 for p, m in (("state", "GET"), ("down?s=1", "GET"), ("up", "POST"), ("disk", "POST"))))
_, s = ask("state")
check("finds the port", any(p["main"] and p["up"] for p in s["ports"]), s["ports"])

IP = sh("docker", "inspect", "-f", "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}", BOX).strip()
NIC = "eth0"


def long_way(host, port, listen, delay=0.022, rate=5e6):
    """A detour through the internet: everything arrives later, at 40 Mbit/s."""
    async def pump(r, w):
        loop, free = asyncio.get_running_loop(), 0.0
        queue = asyncio.Queue(64)

        async def out():
            while (x := await queue.get()) is not None:
                at, b = x
                await asyncio.sleep(max(0, at - loop.time()))
                w.write(b)
                await w.drain()
            w.close()

        task = asyncio.create_task(out())
        try:
            while b := await r.read(32768):
                free = max(free, loop.time()) + len(b) / rate
                await queue.put((free + delay, b))
        except OSError:
            pass
        await queue.put(None)
        await task

    async def guest(r, w):
        r2, w2 = await asyncio.open_connection(host, port)
        await asyncio.gather(pump(r, w2), pump(r2, w), return_exceptions=True)

    async def main():
        async with await asyncio.start_server(guest, "127.0.0.1", listen) as s:
            await s.serve_forever()

    asyncio.run(main())


def far_end():
    """The host's end of the network cable of the container."""
    n = box(f"cat /sys/class/net/{NIC}/iflink").strip()
    return next(d for d in os.listdir("/sys/class/net") if open(f"/sys/class/net/{d}/ifindex").read().strip() == n)


def shape(down="", up=""):
    """Limits what leaves the NAS and what reaches it, with Linux traffic control."""
    box(f"tc qdisc del dev {NIC} root", ok=False)
    sh("tc", "qdisc", "del", "dev", FAR, "root", ok=False)
    if down:
        box(f"tc qdisc add dev {NIC} root {down}")
    if up:
        sh("tc", "qdisc", "add", "dev", FAR, "root", *up.split())


FAR = far_end()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--no-proxy-server"])
    url = f"http://{IP}:8181/{ID}/"
    c = b.new_context(viewport={"width": 1120, "height": 900}, locale="en-CA")
    c.add_cookies([{"name": n, "value": v, "domain": d, "path": "/"} for d in (IP, "localhost") for n, v in (("TMSESSNAME", "s"), ("X-Csrf-Token", "t"))])
    page = c.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and errors.append(m.text))

    def until(what, seconds=20):
        """Asks the page itself; its security policy allows no other way."""
        for _ in range(seconds * 10):
            try:
                if page.evaluate(what):
                    return
            except Error as e:  # the page is still loading
                why = e
            else:
                why = "false"
            page.wait_for_timeout(100)
        raise SystemExit(f"waited in vain for: {what} ({why})")

    page.goto(url)
    until("state !== null")

    def measure(name, disks=False):
        page.fill("#place", name)
        page.set_checked("#withDisk", disks)
        page.click("#start")
        until("run !== null")
        until("run === null", 90)
        r = page.evaluate("({...shown, ...judge(shown)})")
        print(f"      {name}: {r['down']:.0f} down, {r['up']:.0f} up Mbit/s, {r['ping']:.1f} ms, shake {r['shake']:.2f}, core {r['core']:.2f}, disks {r['read']:.0f}/{r['write']:.0f} MB/s -> {r['spot']} {r['why']} {r.get('step') or ''} {r['notes']}")
        return r

    print("-- no limit")
    shape()
    r = measure("Full speed", disks=True)
    check("fast", r["down"] > 1000 and r["up"] > 500, r)
    check("disks are tested", r["read"] > 0 and r["write"] > 0, r)

    print("-- a part with 100 Mbit/s on the way")
    shape("tbf rate 100mbit burst 64kb latency 30ms", "tbf rate 100mbit burst 64kb latency 30ms")
    r = measure("Old cable")
    check("the 100 Mbit step is named", r["why"] == "wayStep" and r["step"] == 100, r)
    check("speed is right", 84 < r["down"] < 101, r["down"])

    print("-- gigabit")
    shape("tbf rate 1000mbit burst 256kb latency 20ms", "tbf rate 1000mbit burst 256kb latency 20ms")
    r = measure("Office")
    check("the gigabit step is named", r["why"] == "wayStep" and r["step"] == 1000, r)

    print("-- a shaky radio link")
    stop = subprocess.Popen(["docker", "exec", BOX, "sh", "-c",
                             f"while :; do for r in 260 90 180 60 220 120; do tc qdisc replace dev {NIC} root tbf rate ${{r}}mbit burst 64kb latency 40ms; sleep 0.6; done; done"])
    time.sleep(1)
    r = measure("Garden")
    stop.kill()
    box("pkill -f 'while :; do for r'", ok=False)
    check("the shaky way is named", r["why"] == "wayShaky", r)

    print("-- over the internet")
    shape()
    far = threading.Thread(target=long_way, args=(IP, 8181, 19191), daemon=True)
    far.start()
    time.sleep(1)
    page.goto(f"http://localhost:19191/{ID}/")
    until("state !== null")
    r = measure("Hotel")
    page.goto(url)
    until("state !== null")
    check("the long way is named", r["why"] == "wayFar" and r["ping"] > 40, r)

    print("-- the connection breaks off")
    shape()
    page.fill("#place", "Broken")
    page.click("#start")
    until("run && run.step === 'down'")
    page.wait_for_timeout(1500)
    n = len(errors)
    box(f"systemctl stop {ID}")
    until("run === null", 60)
    check("the page says so", "broke off" in page.inner_text("#sub"), page.inner_text("#sub"))
    del errors[n:]
    box(f"systemctl start {ID}")
    time.sleep(2)

    print("-- the NAS falls silent, without any error")
    for step, seconds in (("down", 12), ("up", 25)):
        page.click("#start")
        until(f"run && run.step === '{step}'")
        page.wait_for_timeout(1000)
        box(f"systemctl kill -s STOP {ID}")
        t = time.time()
        until("run === null", 60)
        check(f"the page notices it ({step})", "broke off" in page.inner_text("#sub") and time.time() - t < seconds, f"{time.time() - t:.0f} s, {page.inner_text('#sub')}")
        box(f"systemctl kill -s CONT {ID}")
        time.sleep(1)
    del errors[n:]

    page.reload()
    until("state !== null")
    check("measurements are kept", page.evaluate("state.results.length") == 5, page.evaluate("state.results.length"))
    page.click("#bars li:nth-child(1) .pick")
    page.wait_for_timeout(300)
    page.screenshot(path="/tmp/sl-e2e.png", full_page=True)
    page.click("#bars li:nth-child(1) .edit")
    page.fill("#editName", "Attic")
    page.click("#editForm button[value=save]")
    until("!document.getElementById('edit').open")
    check("a place can be renamed", "Attic" in page.inner_text("#bars"))
    page.click("#bars li:nth-child(1) .edit")
    page.click("#editForm button[value=remove]")
    until("!document.getElementById('edit').open")
    check("a measurement can be deleted", "Attic" not in page.inner_text("#bars") and page.evaluate("state.results.length") == 4)
    check("no errors on the page", not errors, errors)
    b.close()

print("-- update, removal")
box("dpkg -i /root/app.deb 2>&1")
time.sleep(3)
check("an update keeps the measurements and runs on", box(f"systemctl is-active {ID}", ok=False).strip() == "active" and len(ask("state")[1]["results"]) == 4)
check("no test file is left", "speedtest" not in box(f"ls /usr/local/{ID}/data"))
box(f"dpkg -r {ID} 2>&1")
check("removal stops the service", box(f"systemctl is-active {ID}", ok=False).strip() != "active")
check("removal leaves only the data folder", box(f"ls -A /usr/local/{ID}", ok=False).split() == ["data"], box(f"ls -A /usr/local/{ID}", ok=False))
check("removal keeps the measurements", "results.json" in box(f"ls /usr/local/{ID}/data", ok=False))
box(f"dpkg --purge {ID} 2>&1")
check("purge leaves nothing", box(f"ls -d /usr/local/{ID} /var/api/{ID}.sock 2>/dev/null", ok=False).strip() == "")
if "--keep" not in sys.argv:
    sh("docker", "rm", "-f", BOX, ok=False)
print("\nALL GOOD" if not fails else f"\n{len(fails)} WRONG: " + "; ".join(fails))
sys.exit(bool(fails))
