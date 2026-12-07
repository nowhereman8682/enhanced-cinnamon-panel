# Historical reference results

ECP v0.2.5, December 6–7 2026, Cinnamon 6.6.9 X11. Values from original private reports; no raw logs included. These are not results of the new toolkit.

| Profile | Idle CPU delta (percentage points) | Idle PSS delta (MiB) |
|---|---:|---:|
| Customized |0.375|0.894|
| Default |0.725|0.148|

| Test | Control PSS drift | Post-cycle PSS delta | Recovered PSS delta |
|---|---:|---:|---:|
| Customized 100 |-0.080|0.966|0.457|
| Default 100 |-0.045|1.333|0.752|
| Customized 500 |0.007|1.959|1.652|
| Default 500 |-0.113|2.961|2.862|
| No-op 500 |5.266|1.262|2.572|
| Settings 500 |-0.059|0.933|0.904|

All memory values MiB. All six reported no persistent additional threads, restored state, unchanged native panel configuration and process continuity. The no-op control drift is large and confounds comparison. These are single runs, not proof of exclusive causation or absence of leaks.
