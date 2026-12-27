# What was tested, and what was not

Tested on 26 December 2026, version 1.0.0.

## The package with a slowed-down network

`tests/e2e.py` installs the package on Ubuntu 22.04 (systemd, nginx in place of TOS), opens the page in Chrome and
slows the network down with Linux traffic control. The numbers are what the page measured:

| Network | From the NAS | To the NAS | Answer | The page says |
|---|---|---|---|---|
| no limit | 4752 Mbit/s | 2448 Mbit/s | 1.4 ms | nothing slows you down |
| 100 Mbit/s | 95 | 95 | 1.3 ms | something on the way can only do 100 Mbit/s |
| 1 Gbit/s | 954 | 956 | 1.3 ms | something on the way can only do 1 Gbit/s |
| changing between 60 and 260 Mbit/s | 145 | 952 | 1.3 ms | the way is shaky |
| detour with 45 ms and 40 Mbit/s per connection | 72 | 156 | 49 ms | the way is long |

Also passed: a connection that breaks off during a test or falls silent without any error (the page notices it after
8 to 19 seconds, tried at 38 random moments), renaming and deleting, no data without login, the service does not run as
root, no test file is left behind, update, removal (only `data/` stays) and purge, no errors in the browser.

"No limit" shows what the test machine (two processor cores for the NAS, the network and the browser together)
could do. It is the ceiling of this test, not of the app.

## Unit tests

6 tests of the service (`go test ./...`), also compiled for ARM64 in emulation, and 4 of the rules
(`node --test tests/*.test.js`).

## Not tested

- On a real TerraMaster NAS with TOS, with real hard disks and real Wi-Fi.
- The findings "port of the NAS", "disks" and "processor" on real devices. Their rules are covered by unit tests.
- With Safari and Firefox.
- On real ARM64 hardware.
