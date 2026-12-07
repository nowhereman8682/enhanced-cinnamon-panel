# Performance verification

Measured December 6, 2026, for development versions v0.2.2 and v0.2.3. Environment: Linux Mint 22.3, Cinnamon 6.6.9, X11, single monitor, one always-visible bottom panel. Personal device identifiers, raw local logs and configuration backups are excluded. Hardware specifications and exact window counts were not recorded in the sanitized report.

## Idle performance

Four consecutive phases (disabled, enabled, disabled, enabled), each with 15 seconds of settling and 60 nominal one-second samples. Same-process comparisons estimate incremental overhead. CPU uses the difference in user plus system CPU ticks from `/proc/<pid>/stat`, divided by clock ticks per second and elapsed monotonic time, multiplied by 100. A value of 100% represents one logical CPU core. RSS, proportional set size (PSS), and private clean plus dirty memory come from `/proc/<pid>/smaps_rollup`; KiB values are divided by 1024 to give MiB. Threads are counted from `/proc/<pid>/task`. The two phase summaries for each state are averaged, then disabled is subtracted from enabled. Median and p95 are averages of phase-level statistics, not pooled sample statistics.

| Metric | v0.2.2 overhead | v0.2.3 overhead |
| --- | ---: | ---: |
| Mean CPU (percentage points) | 0.566 | 0.641 |
| Median CPU (percentage points) | 0.492 | 0.987 |
| p95 CPU (percentage points) | 0.977 | 1.449 |
| RSS (MiB) | 0.191 | 0.104 |
| PSS (MiB) | 0.200 | 0.102 |
| Private memory (MiB) | 0.187 | 0.101 |
| Mean thread count difference | 0 | 0 |

| Version / phase | Mean CPU (%) | PSS (MiB) | PSS change (MiB) |
| --- | ---: | ---: | ---: |
| v0.2.2 A disabled | 0.542 | 164.971 | -0.195 |
| v0.2.2 B enabled | 1.148 | 165.261 | +0.171 |
| v0.2.2 C disabled | 0.640 | 165.202 | -0.088 |
| v0.2.2 D enabled | 1.165 | 165.312 | -0.123 |
| v0.2.3 A disabled | 0.624 | 170.850 | +0.007 |
| v0.2.3 B enabled | 1.230 | 170.937 | -0.021 |
| v0.2.3 C disabled | 0.559 | 170.833 | -0.092 |
| v0.2.3 D enabled | 1.234 | 170.950 | -0.070 |

Mean CPU overhead increased by 0.075 percentage points, within the internal preferred threshold of 1 percentage point. Idle PSS overhead decreased by approximately 49% using rounded reported values. Higher median and p95 CPU overhead remain noted. The absolute process memory baselines differ between sessions; compare incremental overhead, not absolute process memory.

## Lifecycle retention — ECP-PERF-001

An initial 30-cycle test of v0.2.2 retained 1.391 MiB PSS after a 15-second settling period. Extended testing used a 15-second initial disabled settling period, five minutes disabled as a control, 100 cycles (three seconds enabled, three seconds disabled), then five minutes disabled for recovery. Memory was sampled after each cycle and each recovery minute. The original enabled-extension setting was restored afterwards. The extended test checked Cinnamon process identity and native applet configuration; settings changes are not proof of successful graphical rendering at every cycle.

| Metric | v0.2.2 | v0.2.3 |
| --- | ---: | ---: |
| Disabled control drift (MiB) | -0.072 | +0.043 |
| PSS baseline (MiB) | 166.550 | 170.394 |
| PSS after 100 cycles (MiB) | 169.306 | 170.834 |
| PSS after recovery (MiB) | 169.042 | 170.902 |
| Increment after cycling (MiB) | 2.756 | 0.440 |
| Retained PSS (MiB) | 2.492 | 0.509 |
| Retained RSS (MiB) | 2.496 | 0.500 |
| Retained private memory (MiB) | 2.496 | 0.500 |
| Memory reclaimed during recovery (MiB) | +0.264 | -0.068 |
| Persistent additional threads | 0 | 0 |
| Cycles completed | 100/100 | 100/100 |
| Native applet configuration | Unchanged | Unchanged |
| Original extension settings | Restored | Restored |

Values are rounded independently. The v0.2.3 retention reduction is approximately 79.6%; the cycling increment decreased by approximately 84.0%.

### Mean additional PSS by cycle group (MiB)

| Cycles | v0.2.2 | v0.2.3 |
| --- | ---: | ---: |
| 1–10 | 0.389 | 0.274 |
| 11–20 | 0.631 | 0.342 |
| 21–30 | 0.828 | 0.335 |
| 31–40 | 1.111 | 0.345 |
| 41–50 | 1.321 | 0.384 |
| 51–60 | 1.532 | 0.437 |
| 61–70 | 1.797 | 0.526 |
| 71–80 | 2.079 | 0.545 |
| 81–90 | 2.258 | 0.599 |
| 91–100 | 2.536 | 0.587 |

The v0.2.3 workaround releases the extension-owned menu item's retained parent signal references, addressing a mechanism described in Cinnamon [issue #13956](https://github.com/linuxmint/cinnamon/issues/13956). The comparative results support the correction but do not establish the exclusive cause of retention. No Cinnamon system files were patched.

## Acceptance and limitations

v0.2.3 was accepted for the private development repository after local regression checks, installation integrity, live manual desktop acceptance and performance testing. The internal preferred lifecycle target of less than 0.500 MiB was narrowly missed by 0.009 MiB; ECP-PERF-001 remains mitigated, with residual growth under observation. These internal thresholds are not official Cinnamon requirements.

Measurements include the entire Cinnamon process, not extension-specific allocations. Garbage collection, allocator retention, graphics resources, hidden native applets, background activity and different session baselines can influence results. Only one extended run per version is available; no statistical confidence interval or cross-device validation is claimed. Idle measurements do not establish active workload performance, long-term memory stability or absence of leaks. Further testing should cover window switching, window-count scaling, prolonged use and clean standalone installation. Public distribution and independent review remain pending.

## v0.2.4 candidate

The temporary launcher strip and visibility migration require fresh live acceptance. The numbers above apply only to v0.2.2 and v0.2.3; repeat idle and lifecycle measurements on both separate-launcher and default Grouped Window List profiles.
