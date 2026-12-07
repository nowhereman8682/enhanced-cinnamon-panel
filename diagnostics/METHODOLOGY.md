# Benchmark methodology

Whole Cinnamon process measurements: RSS, PSS and private clean+dirty memory from smaps_rollup in MiB; threads from stat; CPU user+system ticks divided by clock frequency and monotonic elapsed time, multiplied by 100 (one logical CPU = 100%). Process selected using the Cinnamon D-Bus owner PID; process start time and owner checked during tests. Native panel keys and extension list are checked; runtime membership is checked during transitions. This cannot prove every graphical frame renders correctly.

Idle: disabled/enabled/disabled/enabled, 15 seconds settle and 60 one-second CPU intervals per phase. Memory averages include the initial sample. Phase-level mean, median and interpolated p95 CPU summaries are averaged by state, then disabled subtracted from enabled. Internal targets: CPU delta <1 percentage point; PSS delta <5 MiB.

| Preset | Cycles | Dwell per state | Control seconds | Recovery seconds | Warmup | Group |
|---|---:|---:|---:|---:|---:|---:|
| current |100|1|240|300|3|10|
| stress |500|1|240|300|3|25|
| legacy |100|3|300|300|0|10|

All default to 15 seconds settling. Five one-second-spaced snapshots averaged at initial, baseline, post-cycle and recovered points. Control/recovery observations at 30-second intervals. Legacy is an approximation of documented older timing, not an exact historical reproduction. Extra validation calls and sample timing differ from original scripts. Current and stress use the recovered v0.2.5 timing. Raw per-cycle samples are exported. Preferred recovered PSS <=0.500 MiB and additional threads <=0 are internal engineering targets, not Cinnamon requirements.

Isolation disables production ECP and cycles a temporary empty or settings-binding extension. These are separate runs, not additive components of ECP memory. Settings defaults may differ with installed schema; use matching version for comparisons. Avoid interaction and keep windows, monitor layout and other extensions constant; record workload/profile separately. Background activity, garbage collection, allocation retention and graphics can influence results; repeat tests. No leak attribution or statistical confidence is established by one run.
