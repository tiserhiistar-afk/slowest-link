# How Slowest Link decides

## The test

| Step | What happens | Time |
|---|---|---|
| Answer | 14 tiny requests; the middle value of the last 12 counts | under 1 s |
| From the NAS | the service sends random data in two streams, the page counts what arrives | 6 s |
| To the NAS | the page sends random data in five streams, in pieces of 0.9 MB, because web servers often refuse larger ones | 5 s |
| Disks | a file of at most 1 GB is written, synced and read back, past the memory of the NAS where the file system allows it | up to 5 s each |

The first second of each direction does not count, because connections start slowly. During the two network
steps the service also notes how busy the busiest processor core was and how many damaged packets arrived at
the port.

## The rules, in this order

| Finding | Condition |
|---|---|
| The port of the NAS runs too slowly | it has agreed on 100 Mbit/s or less |
| The disks | they read less than 85% of what the network delivered |
| The port is used to the full | at least 85% of what fits through it (94.1% of the nominal speed) arrived |
| A long way (internet, VPN) | an answer takes more than 25 ms |
| A part with a fixed speed on the way | the speed is steady and between 78% and 98.5% of 10, 100 or 1000 Mbit/s, or between 88% and 98.5% of 2500 Mbit/s, and the port could do more |
| The processor | one core was busy at 93% or more, with more than 200 Mbit/s |
| A shaky way (Wi-Fi) | the speed varied by 18% or more |
| No limit found | 2 Gbit/s or more arrived |
| The way in general | none of the above |

"Varied by" is the standard deviation of pieces of a quarter of a second, divided by the mean.

Joined ports (bonding) count with the speed of one port, because one device uses only one of them.

## Further findings

These are added below the answer if they apply: a port that cannot send and receive at the same time, damaged
packets, one direction four times slower than the other, and writing to the disks that is slower than the network.

The rules are in `webui/judge.js`, their tests in `tests/judge.test.js`.
