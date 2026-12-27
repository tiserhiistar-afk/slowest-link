"use strict";
// The rules that turn the measured numbers into one sentence. No page, no
// network: tests/judge.test.js runs them with node.

// What a network of the given nominal speed delivers after its own overhead.
const PAYLOAD = 0.941;
const STEPS = [10, 100, 1000, 2500];

// judge names the slowest link. Speeds are in Mbit/s, disks in MB/s.
//   spot: disk, port, core, way or none
//   why:  the text that explains it
//   notes: further findings, the most important first
function judge(r) {
  const notes = [], port = r.port || 0, full = port * PAYLOAD, disk = (r.read || 0) * 8;
  if (r.half) notes.push("half");
  if (r.bad > 0) notes.push("bad");
  if (r.up && r.down && Math.max(r.up, r.down) > 4 * Math.min(r.up, r.down)) notes.push(r.up < r.down ? "slowUp" : "slowDown");
  if (r.write && r.read && r.write * 8 < 0.85 * r.up && r.write < 0.6 * r.read) notes.push("slowWrite");
  const out = (spot, why, step) => ({ spot, why, step, notes });

  if (port && port <= 100) return out("port", "port100", port);
  if (disk && disk < 0.85 * r.down) return out("disk", "disk");
  if (full && r.down >= 0.85 * full) return out("port", port >= 2500 ? "portFast" : "portFull", port);
  if (r.ping > 25) return out("way", "wayFar");
  // Old parts agree on fixed speeds, so a slow part leaves its signature.
  // Above a gigabit the browser itself may be the limit, so the match must be closer.
  const step = STEPS.find((s) => (!port || s < port) && r.down >= (s > 1000 ? 0.88 : 0.78) * s && r.down <= 0.985 * s);
  if (step && r.shake < 0.15) return out("way", "wayStep", step);
  if (r.core >= 0.93 && r.down > 200) return out("core", "core");
  if (r.shake >= 0.18) return out("way", "wayShaky");
  if (r.down >= 2000) return out("none", "fast");
  return out("way", "wayPlain");
}

// width draws a hose: 10 Mbit/s is a straw, 10 Gbit/s a fire hose.
function width(mbit) {
  return 5 + Math.max(0, Math.min(1, (Math.log10(Math.max(10, mbit)) - 1) / 3)) ** 1.7 * 35;
}

// steady gives the speed after the start and how much it went up and down.
// marks is a list of [milliseconds, bytes so far].
function steady(marks) {
  const end = marks.at(-1)[0], from = Math.min(1000, end * 0.25), m = marks.filter(([t]) => t >= from);
  if (m.length < 2) return { mbit: 0, shake: 0 };
  const mbit = (m.at(-1)[1] - m[0][1]) * 8 / 1000 / (m.at(-1)[0] - m[0][0]);
  const parts = [];
  let a = m[0];
  for (const b of m) if (b[0] - a[0] >= 250) { parts.push((b[1] - a[1]) / (b[0] - a[0])); a = b; }
  const mean = parts.reduce((x, y) => x + y, 0) / (parts.length || 1);
  const shake = parts.length > 2 ? Math.sqrt(parts.reduce((x, y) => x + (y - mean) ** 2, 0) / parts.length) / mean : 0;
  return { mbit, shake };
}

if (typeof module !== "undefined") module.exports = { judge, width, steady };
