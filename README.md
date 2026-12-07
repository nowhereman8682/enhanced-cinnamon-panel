# Enhanced Cinnamon Panel

**Give your running applications their own taskbar.**

## Quick Start

**[Install Enhanced Cinnamon Panel](INSTALL.md)** |
**[Download v0.2.5 Public Beta](https://github.com/nowhereman8682/enhanced-cinnamon-panel/releases/tag/v0.2.5)** |
**[Report an Issue](https://github.com/nowhereman8682/enhanced-cinnamon-panel/issues)**

New users: start with the installation guide.
No source compilation or development tools are required.


Enhanced Cinnamon Panel is a customizable raised window list for the Cinnamon desktop. It places open applications above the native bottom panel, leaving the original panel available for your menu, pinned launchers, system tray and other applets.

![Enhanced Cinnamon Panel with Manila Folder taskbar on Linux Mint](docs/screenshots/enhanced-cinnamon-panel.png)

*Enhanced Cinnamon Panel v0.2.5 — Manila Folder styling on Linux Mint 22.3.*

**Development status:** v0.2.5 is an experimental public beta. Independent testing and feedback are welcome. Not yet distributed through official Cinnamon Spices.

### Manila Folder in action

![Animated demonstration of Manila Folder window switching](docs/screenshots/manila-folder-demo.gif)

*Switch between open applications with overlapping Manila Folder tabs, dynamic tab sizing, active-window highlighting and recent-window stacking.*

## Features

- Independent raised taskbar above the native Cinnamon panel.
- Five appearance presets: Classic, Raised, Floating, Minimal and Manila Folder.
- Overlapping folder tabs with most-recently-used paint order, without rearranging button positions.
- Customizable colors, geometry, dimensions, independent taskbar group and button content alignment, and optional height tiers.
- Active window highlighting, window activation, minimization and context menus.
- Two visibility modes: Always visible and Hide when empty, with reversible native window-list hiding.
- Temporary lower-panel launchers mirror the Grouped Window List pinned applications while the enhanced row is visible (v0.2.4 candidate).
- No advertising, telemetry or runtime AI service dependency.

## Appearance presets

| Preset | Description |
| --- | --- |
| Classic | Traditional taskbar styling |
| Raised | Raised button styling |
| Floating | Floating button styling |
| Minimal | Simplified button styling |
| Manila Folder | Overlapping folder-shaped tabs with recent-window stacking |

## Compatibility

Tested with Linux Mint 22.3 and Cinnamon 6.6.9, using X11, one monitor and one always-visible bottom panel. The extension targets Cinnamon 6.6. Other configurations, including Wayland, multiple monitors and auto-hide panels, are not supported in this baseline. A native Window List or Grouped Window List must already be configured. Private Cinnamon implementation interfaces are used; future Cinnamon versions may require changes.

## Installation

This is an independent public beta, not an official Cinnamon Spices release. Back up relevant Cinnamon settings before installation. Choose **one** installation method; do not install the standalone and Debian variants together.

### Standalone extension

Download the standalone extension ZIP from the [v0.2.5 release](https://github.com/nowhereman8682/enhanced-cinnamon-panel/releases/tag/v0.2.5). Alternatively, build from source using `bash tools/build-standalone.sh`. Extract the resulting `dist/enhanced-panel@nowhereman8682.zip` so that its UUID directory is directly under `~/.local/share/cinnamon/extensions/`. Enable Enhanced Cinnamon Panel in Cinnamon System Settings > Extensions. Clean-profile standalone installation remains to be validated.

### Debian package

Download the Debian package from the [v0.2.5 release](https://github.com/nowhereman8682/enhanced-cinnamon-panel/releases/tag/v0.2.5). Alternatively, build from source using `bash build.sh` as an ordinary user. The build creates `packages/enhanced-cinnamon-panel_0.2.5_all.deb`. Review the package and install it using your package manager, for example `sudo apt install ./enhanced-cinnamon-panel_0.2.5_all.deb` from the directory containing the downloaded package. Enable the extension through Cinnamon Extensions. No external build framework is required.

### Upgrading from 0.2.x

Back up every affected user profile, close extension settings windows, and disable the existing extension before upgrading. **Before opening extension settings or restarting after installing v0.2.5, run `python3 tools/migrate-settings.py --upgrade-visibility` as each desktop user from the extracted source (or standalone UUID directory).** This prevents Cinnamon 6.6.9 schema upgrade checks from resetting valid numeric endpoints. A logged-out user can run the migration under their own account. See [MIGRATION.md](MIGRATION.md) for details and rollback. Restart Cinnamon, then enable only the intended extension UUID.

## Configuration and operation

New profiles default to Manila Folder with 120 px maximum button width, 97% rail opacity, 13 px icons, 9 px overlap and dynamic folder heights. Taskbar button alignment positions the entire group left, center or right; button content alignment independently positions each icon/title. Both default to left. Existing saved values are retained during a verified migration.

Use Cinnamon System Settings > Extensions to enable, disable and configure the extension. The lower panel context menu also offers Enhanced Panel Settings when available.

The extension temporarily hides the stock Window List and Grouped Window List actors on the selected panel, **without removing their applet definitions or configuration files**. Native applets continue running while hidden. On a supported profile with Grouped Window List, the extension mirrors the native pinned applications into a temporary launcher strip in the same panel zone. Existing visible Panel Launchers are retained, and matching desktop IDs are not duplicated. Buttons launch applications via Cinnamon; running-window management stays in the upper row. Edit pinned applications using the native applet while the extension is disabled; dragging and custom launcher context menus are not implemented for the temporary strip. The original actors are shown when the enhanced taskbar is hidden, in panel edit mode, on unsupported configuration changes, on handled runtime failure and on normal disable. A Cinnamon restart recreates native applets from unchanged settings. A crash or interference from other extensions may affect behavior; restart Cinnamon if needed.

## Performance

Measured on the tested configuration using repeated disabled/enabled idle observations and a 100-cycle lifecycle stress test:

| Metric | v0.2.2 | v0.2.3 |
| --- | ---: | ---: |
| Mean idle CPU overhead (one logical core) | 0.566 percentage points | 0.641 percentage points |
| Idle PSS overhead | 0.200 MiB | 0.102 MiB |
| Retained PSS after 100 cycles and recovery | 2.492 MiB | 0.509 MiB |
| Persistent additional threads | 0 | 0 |

Lifecycle memory retention decreased by approximately 79.6%. Both releases completed 100 cycles without detected Cinnamon restarts or changes to native applet configuration. The preferred 0.500 MiB retention target was narrowly missed; residual growth remains under observation. These are whole-process measurements from one environment, not universal guarantees or proof that all memory leaks have been eliminated. See the repository's [PERFORMANCE.md](https://github.com/nowhereman8682/enhanced-cinnamon-panel/blob/main/PERFORMANCE.md) for methodology and limitations.

## Known limitations

- Only the tested configuration described above is supported.
- Cinnamon private APIs are version-sensitive; the v0.2.3 menu cleanup is a targeted workaround for upstream [issue #13956](https://github.com/linuxmint/cinnamon/issues/13956).
- A 350 ms maintenance check remains in use, including launcher reconciliation. Native applets continue to consume resources while hidden. v0.2.4 live launcher and performance acceptance remain pending.
- Active workload, scalability, extended-session, accessibility and clean-profile standalone tests remain outstanding.

## Upgrade from 0.1.x (important)

Earlier versions removed native taskbar applets from GSettings. Before installing, back up the installed extension, all relevant user configuration directories, the legacy `original.json` snapshot, and Cinnamon panel settings. Disable the old extension. Install 0.2.5, follow the settings migration procedure, restart Cinnamon, and **while the extension is disabled**, use Cinnamon Applets to add a native Window List or Grouped Window List if missing. Alternatively, run `enhanced-cinnamon-panel recover-legacy` to restore one native list from the old snapshot, preserving other applets and panel height. This explicit operation validates the saved instance and configuration destinations, skips unrelated paths, and never overwrites existing configuration files. It does not restore an entire historical layout. If no suitable record exists or an instance ID conflicts, add the applet manually. Leave the snapshot intact. Confirm the native list is visible before enabling 0.2.5. Do not use the old `recover --force` procedure. The new utility does not support forced full-layout recovery.

## Optional commands

- `enhanced-cinnamon-panel activate`: request enabling through Cinnamon settings.
- `enhanced-cinnamon-panel deactivate`: request disabling.
- `enhanced-cinnamon-panel recover`: disable; use Cinnamon restart if needed.
- `enhanced-cinnamon-panel recover-legacy`: explicit recovery for older releases while disabled.
- `enhanced-cinnamon-panel settings`: open native extension settings.
- `enhanced-cinnamon-panel status`: show settings (optional xprop diagnostics if available).

Run as the desktop user, never with sudo. Normal extension operation does not change native panel configuration or access the network. The one-time settings migration writes only this extension’s settings and a backup.

## Development and roadmap

The immediate goals are v0.2.5 group alignment, factory defaults and migration verification, clean-profile launcher acceptance, regression testing, active workload and scalability testing, extended-session testing, clean standalone installation, final attribution review and independent technical review. The public beta is open for independent testing. Official Cinnamon Spices submission remains planned. Native Cinnamon integration is a long-term aspiration, not an approved upstream proposal.

See [DEVELOPMENT.md](https://github.com/nowhereman8682/enhanced-cinnamon-panel/blob/main/DEVELOPMENT.md) for architecture, build commands and regression tests. JavaScript mocks and Python unit tests complement, but do not replace, real desktop tests.

## Contributing

Reproducible bug reports, independent code review and suggestions are welcome through GitHub Issues. Include Cinnamon version, display protocol and panel configuration, but remove personal details from logs and screenshots. See [CONTRIBUTING.md](https://github.com/nowhereman8682/enhanced-cinnamon-panel/blob/main/CONTRIBUTING.md).

## License and attribution

Maintained by **nowhereman8682**. GPL-2.0-or-later is the approved license for material the project has rights to license; see [LICENSE](LICENSE) and [PROVENANCE.md](PROVENANCE.md). Final copyright ownership and attribution review remain outstanding. This experimental public beta is not a claim of complete legal clearance.

Development is human-directed and extensively AI-assisted. Feature requirements, design decisions, release approvals and practical desktop testing are human-directed. Independent human technical review remains outstanding. No AI services are required at runtime.

Enhanced Cinnamon Panel is an independent project, not officially affiliated with or endorsed by Cinnamon or Linux Mint. The screenshot depicts the Linux Mint website in Firefox for demonstration; third-party names, logos and imagery retain their respective rights.

## Optional diagnostics toolkit

A standalone experimental [diagnostics toolkit](diagnostics/)
is available for users who wish to independently measure
idle performance, lifecycle memory retention and extension stability.

See [historical benchmark results](diagnostics/benchmarks/)
and the [testing methodology](diagnostics/METHODOLOGY.md).
The toolkit is not required for normal extension use.
