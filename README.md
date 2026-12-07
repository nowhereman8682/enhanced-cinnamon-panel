# Enhanced Cinnamon Panel 0.2.3

A customizable raised taskbar for Cinnamon 6.6. This development release uses the new extension UUID `enhanced-panel@nowhereman8682` and all v0.1.8 appearance settings. Supported configuration: X11, one monitor, one always-visible bottom panel. Other configurations are not supported. Panel IDs are detected rather than assumed to be 1.

## Screenshot

![Enhanced Cinnamon Panel with Manila Folder taskbar on Linux Mint](docs/screenshots/enhanced-cinnamon-panel.png)

*Enhanced Cinnamon Panel v0.2.3 — Manila Folder taskbar styling on Linux Mint 22.3, with an independent raised window list above the native Cinnamon panel.*

## Operation

Enable or disable the extension using Cinnamon System Settings > Extensions. The extension temporarily hides the stock Window List and Grouped Window List actors on the selected panel, **without removing their applet definitions or configuration files**. The original actors are shown when the enhanced taskbar is hidden, when panel edit mode is entered, on unsupported configuration changes, on handled runtime failure and on normal disable. A Cinnamon process restart recreates native applets from unchanged settings. Native applets still run while hidden. A crash, other extensions or unexpected changes to the applet actors can affect runtime behavior; use a Cinnamon restart if necessary.

The lower panel context menu offers Enhanced Panel Settings when available; the standard Extensions settings interface works independently. No external management utility is required by the extension. The upper row retains Classic, Raised, Floating, Minimal and Manila Folder styles, alignment, folder geometry, colors, MRU paint order, optional height tiers and focus-triggered updates. The existing 350 ms maintenance check remains; 0.2.3 targets lifecycle resource retention without changing visuals or polling.

## Installation and upgrade from 0.2.x

See MIGRATION.md before changing UUIDs. Fresh installations can build the Debian package with `bash build.sh`, or build the standalone ZIP with `bash tools/build-standalone.sh` and extract its UUID directory under `~/.local/share/cinnamon/extensions/`. Do not install both variants simultaneously. Enable through Cinnamon Extensions. The native window list must already be configured.

## Upgrade from 0.1.x (important)

Earlier versions removed native taskbar applets from GSettings. Before installing, back up the installed extension, all relevant user configuration directories, the legacy `original.json` snapshot, and Cinnamon panel settings. Disable the old extension. Install 0.2.3, restart Cinnamon, and **while the extension is disabled**, use Cinnamon Applets to add a native Window List or Grouped Window List if missing. Alternatively, run `enhanced-cinnamon-panel recover-legacy` to restore one native list from the old snapshot, preserving other applets and panel height. This explicit operation validates the saved instance and configuration destinations, skips unrelated paths, and never overwrites existing configuration files. It does not restore an entire historical layout. If no suitable record exists or an instance ID conflicts, add the applet manually. Leave the snapshot intact. Confirm the native list is visible before enabling 0.2.3. Do not use the old `recover --force` procedure. The new utility does not support forced full-layout recovery.

## Optional commands

- `enhanced-cinnamon-panel activate`: request enabling through Cinnamon settings.
- `enhanced-cinnamon-panel deactivate`: request disabling.
- `enhanced-cinnamon-panel recover`: disable; use Cinnamon restart if needed.
- `enhanced-cinnamon-panel recover-legacy`: explicit recovery for older releases while disabled.
- `enhanced-cinnamon-panel settings`: open native extension settings.
- `enhanced-cinnamon-panel status`: show settings (optional xprop diagnostics if available).

Run as the desktop user, never with sudo. Normal extension operation does not change the native panel configuration, write recovery files, or access the network.

## Implementation and development

`extension.js` implements geometry, window enumeration, input and drawing layers, focus updates, native applet visibility, and cleanup. The extension uses the Cinnamon 6.6.9 applet manager definition lookup and private panel/chrome interfaces; these are compatibility risks, not stable public API guarantees. `settings-schema.json` and `stylesheet.css` retain the established appearance. `bin/enhanced-cinnamon-panel` is an optional Python management/legacy migration tool. No compilation is required.

Build: `bash build.sh`. Tests: `node tests/test-mock.js` and `PYTHONDONTWRITEBYTECODE=1 python3 tests/test_management.py`. These are mocked control-flow and pure unit tests, not actual compositor or desktop tests.

## License and release status

GPL-2.0-or-later is the approved project license for material the project has rights to license; see LICENSE and PROVENANCE.md. This is a private preparation candidate, not a public release or a claim of complete copyright clearance. Maintainer: nowhereman8682. Human-directed, extensively AI-assisted implementation and testing; independent review remains outstanding. No runtime AI or telemetry. Repository: https://github.com/nowhereman8682/enhanced-cinnamon-panel.

Live UUID migration, performance profiling, broader compatibility and official Spices validation remain outstanding.
