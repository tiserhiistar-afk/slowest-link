# Slowest Link 1.0.0: guide for the reviewer / 审核说明

Source, tests and test report: https://github.com/tiserhiistar-afk/slowest-link

## English

**Test in a few minutes**

1. Install the package and open Slowest Link from the desktop.
2. Write a place name, for example "Desk", and choose "Turn on the water". The test takes about 25 seconds.
3. The garden hose shows each part as thick as it is fast; the boot stands on the slowest one, and the sentence at the top says what helps.
4. Repeat the test on another device or in another room. The list compares the places.
5. "See an example" shows five measured places without a test.

**Rights.** Own system user `slowest-link` without root rights. Hardened systemd unit: `ProtectSystem=strict`, `NoNewPrivileges`,
no capabilities, 512 MB memory limit. Writes only to `/usr/local/slowest-link/data`, `/usr/local/slowest-link/logs` and its socket
`/var/api/slowest-link.sock`. Opens no port. Uses no shared folder.

**Network.** None of its own. The test data runs over the page connection of TOS, between the NAS and the device that shows the page.

**Sign-in.** The page runs in the TOS desktop (iframe) and sends the cookie and `X-Csrf-Token` with every request through
the platform proxy.

**Removal.** Uninstalling stops the service and deletes the program; `data/` stays for a new installation.
`dpkg --purge` deletes everything.

**Known limit.** From about 2 Gbit/s upwards the browser of the device can be the limit.

**What was not tested.** So far the app ran on a stand-in for TOS (Ubuntu 22.04 with systemd and nginx), not on a real NAS.
The program was written with an AI assistant (Claude).

## 中文

**几分钟内完成测试**

1. 安装后从桌面打开 Slowest Link。
2. 输入地点名称（例如“书桌”），点击“打开水龙头”。测试约 25 秒。
3. 花园水管中每一段的粗细代表速度，靴子踩住最慢的部分，顶部的一句话给出改善建议。
4. 可在其他设备或房间重复测试，列表会比较各个地点。
5. “查看示例”无需测试即可显示五个地点的结果。

**权限。** 使用独立系统用户 `slowest-link`，无 root 权限。systemd 单元已加固：`ProtectSystem=strict`、`NoNewPrivileges`、无特权能力、
内存上限 512 MB。仅写入 `/usr/local/slowest-link/data`、`/usr/local/slowest-link/logs` 和套接字 `/var/api/slowest-link.sock`。不开放端口，不使用共享文件夹。

**网络。** 应用自身没有网络连接。测试数据只通过 TOS 页面连接，在 NAS 与显示页面的设备之间传输。

**登录。** 页面在 TOS 桌面内（iframe）运行，每个请求都通过平台代理携带 Cookie 和 `X-Csrf-Token`。

**卸载。** 卸载会停止服务并删除程序；`data/` 会保留，供重新安装时使用。`dpkg --purge` 会删除全部内容。

**已知限制。** 速度超过约 2 Gbit/s 时，瓶颈可能是设备上的浏览器。

**尚未测试。** 目前仅在模拟 TOS 的环境（Ubuntu 22.04、systemd、nginx）中运行过，尚未在真实 NAS 上测试。程序由 AI 助手（Claude）协助编写。
