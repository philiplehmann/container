## Container

|                                       | office-pdf | uno-daemon | uno-direct |
| ------------------------------------- | ---------: | ---------: | ---------: |
| image size (MiB)                      |        351 |       2551 |       2551 |
| cold start → ready (ms)               |        140 |       7279 |        185 |
| idle memory (MiB)                     |         11 |        352 |         15 |
| idle memory 15 s after the load (MiB) |         63 |        n/a |         30 |

## dummy.docx

|                           | office-pdf | uno-daemon |  uno-direct |
| ------------------------- | ---------: | ---------: | ----------: |
| first request (ms)        |          3 |        462 |         819 |
| sequential p50 (ms, n=20) |          2 |        108 |         595 |
| sequential p95 (ms)       |          3 |        114 |         632 |
| sequential min / max (ms) |      2 / 3 |  105 / 117 |   572 / 656 |
| c=1 throughput (req/s)    |     541.05 |       9.02 |        1.69 |
| c=1 p50 / p95 (ms)        |      2 / 2 |  110 / 119 |   584 / 627 |
| c=4 throughput (req/s)    |    2200.19 |       15.8 |        6.53 |
| c=4 p50 / p95 (ms)        |      2 / 3 |  247 / 261 |   609 / 631 |
| c=8 throughput (req/s)    |    2935.27 |      15.84 |        6.17 |
| c=8 p50 / p95 (ms)        |      2 / 3 |  428 / 482 | 1303 / 1376 |
| failures (seq + conc)     |          0 |          0 |           0 |
| peak memory (MiB)         |         20 |        585 |         703 |
| output pages / KiB        |      1 / 8 |     1 / 11 |      1 / 11 |

## dummy.pptx

|                           | office-pdf |  uno-daemon |  uno-direct |
| ------------------------- | ---------: | ----------: | ----------: |
| first request (ms)        |        220 |         256 |         679 |
| sequential p50 (ms, n=20) |        142 |         191 |         622 |
| sequential p95 (ms)       |        155 |         202 |         634 |
| sequential min / max (ms) |  127 / 159 |   183 / 205 |   611 / 645 |
| c=1 throughput (req/s)    |       7.33 |        5.27 |         1.6 |
| c=1 p50 / p95 (ms)        |  136 / 149 |   190 / 197 |   621 / 639 |
| c=4 throughput (req/s)    |      12.35 |        6.75 |        5.66 |
| c=4 p50 / p95 (ms)        |  317 / 358 |   588 / 602 |   710 / 718 |
| c=8 throughput (req/s)    |      12.11 |        6.43 |        5.43 |
| c=8 p50 / p95 (ms)        |  674 / 683 | 1021 / 1199 | 1479 / 1507 |
| failures (seq + conc)     |          0 |           0 |           0 |
| peak memory (MiB)         |        607 |         653 |         578 |
| output pages / KiB        |   10 / 275 |     10 / 20 |     10 / 20 |

## VorlageBusinessplan.doc

|                           | office-pdf |            uno-daemon |  uno-direct |
| ------------------------- | ---------: | --------------------: | ----------: |
| first request (ms)        |         18 |                   467 |         704 |
| sequential p50 (ms, n=20) |          8 |                     1 |         683 |
| sequential p95 (ms)       |          8 |                     1 |         722 |
| sequential min / max (ms) |      7 / 9 |                 0 / 1 |   649 / 731 |
| c=1 throughput (req/s)    |     131.08 |               1702.82 |         1.5 |
| c=1 p50 / p95 (ms)        |      8 / 8 |                 1 / 1 |   662 / 692 |
| c=4 throughput (req/s)    |     516.65 |               3718.03 |        5.32 |
| c=4 p50 / p95 (ms)        |      8 / 8 |                 1 / 1 |   748 / 789 |
| c=8 throughput (req/s)    |     594.76 |                3729.2 |        5.27 |
| c=8 p50 / p95 (ms)        |    13 / 14 |                 2 / 2 | 1498 / 1708 |
| failures (seq + conc)     |          0 |                   140 |           0 |
| peak memory (MiB)         |         81 |                     0 |         632 |
| output pages / KiB        |     7 / 66 | undefined / undefined |     7 / 142 |
