## Container

|                         | office-pdf | uno-daemon | uno-direct |
| ----------------------- | ---------: | ---------: | ---------: |
| image size (MiB)        |        350 |       2551 |       2551 |
| cold start → ready (ms) |        427 |       7271 |        194 |
| idle memory (MiB)       |         11 |        178 |         13 |

## dummy.docx

|                           | office-pdf | uno-daemon |  uno-direct |
| ------------------------- | ---------: | ---------: | ----------: |
| first request (ms)        |          8 |        467 |         742 |
| sequential p50 (ms, n=20) |          2 |        106 |         571 |
| sequential p95 (ms)       |          3 |        110 |         590 |
| sequential min / max (ms) |      2 / 3 |  101 / 111 |   553 / 612 |
| c=1 throughput (req/s)    |     590.64 |       9.25 |        1.72 |
| c=1 p50 / p95 (ms)        |      2 / 2 |  106 / 117 |   583 / 598 |
| c=4 throughput (req/s)    |    2230.45 |      16.36 |        5.81 |
| c=4 p50 / p95 (ms)        |      2 / 4 |  237 / 258 |   656 / 788 |
| c=8 throughput (req/s)    |    2917.23 |      15.84 |        5.34 |
| c=8 p50 / p95 (ms)        |      2 / 3 |  430 / 480 | 1411 / 1755 |
| failures (seq + conc)     |          0 |          0 |           0 |
| peak memory (MiB)         |         21 |        377 |         696 |
| output pages / KiB        |      1 / 8 |     1 / 11 |      1 / 11 |

## dummy.pptx

|                           | office-pdf | uno-daemon |  uno-direct |
| ------------------------- | ---------: | ---------: | ----------: |
| first request (ms)        |        175 |        267 |         643 |
| sequential p50 (ms, n=20) |        131 |        179 |         630 |
| sequential p95 (ms)       |        141 |        183 |         706 |
| sequential min / max (ms) |  124 / 145 |  173 / 189 |   610 / 706 |
| c=1 throughput (req/s)    |       7.63 |       5.51 |        1.42 |
| c=1 p50 / p95 (ms)        |  130 / 138 |  179 / 193 |   703 / 729 |
| c=4 throughput (req/s)    |      11.87 |       7.08 |        5.71 |
| c=4 p50 / p95 (ms)        |  326 / 387 |  563 / 580 |   700 / 712 |
| c=8 throughput (req/s)    |      12.56 |       7.08 |        5.43 |
| c=8 p50 / p95 (ms)        |  620 / 669 | 978 / 1982 | 1489 / 1507 |
| failures (seq + conc)     |          0 |          0 |           0 |
| peak memory (MiB)         |        467 |        435 |         573 |
| output pages / KiB        |   10 / 275 |    10 / 20 |     10 / 20 |

## VorlageBusinessplan.doc

|                           | office-pdf |            uno-daemon |  uno-direct |
| ------------------------- | ---------: | --------------------: | ----------: |
| first request (ms)        |         19 |                   447 |         702 |
| sequential p50 (ms, n=20) |          7 |                     1 |         713 |
| sequential p95 (ms)       |         10 |                     1 |         853 |
| sequential min / max (ms) |     6 / 11 |                 1 / 2 |   684 / 853 |
| c=1 throughput (req/s)    |     140.29 |               1734.31 |        1.45 |
| c=1 p50 / p95 (ms)        |      7 / 8 |                 1 / 1 |   707 / 729 |
| c=4 throughput (req/s)    |     581.48 |               3137.57 |        5.33 |
| c=4 p50 / p95 (ms)        |      7 / 7 |                 1 / 2 |   748 / 772 |
| c=8 throughput (req/s)    |     565.16 |                  2.67 |        5.39 |
| c=8 p50 / p95 (ms)        |    12 / 14 |             1 / 15002 | 1496 / 1559 |
| failures (seq + conc)     |          0 |                   140 |           0 |
| peak memory (MiB)         |        197 |                     0 |         804 |
| output pages / KiB        |     7 / 66 | undefined / undefined |     7 / 142 |
