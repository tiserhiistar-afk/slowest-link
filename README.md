# Slowest Link

**Finds the part that makes copying to and from your NAS slow.**

A file on the NAS has to pass four places before it reaches you: the disks, the processor, the network
port of the NAS, and everything between that port and your device. One slow place is enough to spoil the
speed of all others. Slowest Link measures each of them, puts a boot on the one that brakes, and tells you
what helps.

![The page of Slowest Link](docs/page.png)

## Features

- **One test of about 25 seconds**, right on the page. Nothing to install on the device.
- **One answer in plain words**, for example "Something on the way can only do 100 Mbit/s", followed by
  the steps that help, the cheapest first.
- **A garden hose as a diagram.** Each part is as thick as it is fast, so you see at a glance where it is tight.
- **Knows the typical signatures:** the steady 94 Mbit/s of a cable with a broken wire, the ups and downs of
  Wi-Fi, the long answers of a VPN, a port that has agreed on 100 Mbit/s, a processor that cannot keep up.
- **Every place in your home.** Measure in each room; the list shows where Wi-Fi is good and where it is not.
- **Both directions**, because backups run the other way.
- **Ports of the NAS:** agreed speed, lost connections, joined ports.
- Opens inside the TOS desktop and uses the TOS sign-in.
- English, 简体中文, Deutsch, Русский. Light and dark. Made for phones too.
- Measures only between the NAS and your device. Nothing goes to the internet.

## Installation

1. You need TOS 7.0 or later, on x86_64 or ARM64.
2. Install Slowest Link from the TOS App Center and open it.
3. Write where you are ("Living room, TV") and choose **Turn on the water**.

Open TOS on the phone or laptop that is slow, not on another one: the test measures the way to the device
on which the page is open. **See an example** shows five measured places.

## Permissions

| Permission | Why |
|---|---|
| Network | none of its own. The test data runs over the page connection of TOS |
| File system: `/usr/local/slowest-link/data`, `/logs`, `/var/api` | its own folders and the TOS socket folder. Everything else is read-only for the service |
| Reading `/sys/class/net`, `/proc/net/route`, `/proc/stat` | speed and state of the network ports, load of the processor cores |
| User: `slowest-link` | separate system user without any rights of its own |
| Shared folder: none | the app never looks at your files |

## Ports

None. The page is reached through TOS only.

## Files created while running

| Path (below `/usr/local/slowest-link/data/`) | Purpose | Format | Created when | Growth | Lifecycle |
|---|---|---|---|---|---|
| `results.json` | your measurements | JSON | after each test | about 300 bytes each, the last 200 are kept | stays through updates and removal |
| `settings.json` | chosen language | JSON | when you choose one | under 1 KB | stays through updates and removal |
| `speedtest.tmp` | test file for the disks | random data | during the disk test | at most 1 GB, and only if four times as much is free | deleted when the test ends and at every start |
| `*.tmp` | half-written copy of one of the files above | JSON | during a save | one at a time | renamed at once |
| `/var/api/slowest-link.sock` | socket for the TOS proxy | Unix socket | at the start | none | removed before each start |

Messages go to the systemd journal. `logs/` stays empty. Purging the package removes all of this.

## What the numbers mean, and what they do not

- The speed is that of the TOS page connection in a browser. Copies through shared folders usually reach the
  same or a little more, because they need no encryption by the web server.
- From about 2 Gbit/s upwards the browser or the processor of your own device can be the limit. The app then
  shows what has arrived, not what the network could carry.
- The disks are tested with one large file on the volume on which the app is installed. Many small files are
  slower on every disk.

The rules are explained in [docs/how-it-decides.md](docs/how-it-decides.md).

## Building and testing

`./build.sh` makes both packages. `cd src && go test ./...` and `node --test tests/*.test.js` run the tests.
`tests/e2e.py` installs the package on Ubuntu 22.04, opens the page in Chrome and slows the network down in
several ways; [docs/testing.md](docs/testing.md) shows the result.

## How it was made

The program, its texts and its tests were written with an AI assistant (Claude). [docs/testing.md](docs/testing.md)
says what was tested and what was not: so far on a stand-in for TOS, not on a real NAS. Reports from real devices
are very welcome.

## Support

Please open an issue: https://github.com/tiserhiistar-afk/slowest-link/issues

## 中文简介

Slowest Link 帮您找出拷贝文件变慢的那一环：硬盘、NAS 处理器、NAS 网口，还是到您设备的线路。
测试约 25 秒，直接在页面上进行，设备上无需安装任何软件。结果用一句话说明最慢的部分，并给出改善步骤；
花园水管图中，每一段的粗细代表它的速度，靴子踩住的地方就是瓶颈。您可以拿着手机在每个房间测试，
比较哪里的 Wi-Fi 好。应用在 TOS 桌面内打开，使用 TOS 登录；不开放端口、不访问共享文件夹，
也不向互联网发送任何数据。

## Changelog

### 1.0.0

- First release.

## License

MIT, see [LICENSE](LICENSE). The typeface Sofia Sans is under the SIL Open Font License; see
[THIRD-PARTY.md](THIRD-PARTY.md).
