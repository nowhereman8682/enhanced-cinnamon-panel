# Developer guide

## Scope and architecture

Enhanced Cinnamon Panel separates open windows from the native bottom panel. The Manila Folder preset uses fixed interactive cells and overlapping non-reactive Cairo drawings. MRU changes paint order, not physical button order. The other four presets use the standard box layout. This maintenance release preserves the 0.2.0 actor-visibility lifecycle and all existing settings.

- `extension/extension.js`: `init` selects the translation domain; `enable` owns one `Taskbar`; `disable` releases it. `start` validates X11/single-monitor/single bottom panel without auto-hide, binds native settings, then creates chrome actors and callbacks. `tick` checks layout/workspace/window state and redraws only when its signature changes. Focus notifications schedule a coalesced idle refresh; the 350 ms timer covers other changes.
- Reservation actor affects struts but not input; the visual frame does not affect struts. Buttons are tracked individually for input. The separate folder layer is non-reactive and painted in MRU order. `folderGeometry`, `folderPath`, `folderColor`, `folderHeight` and `folderRank` contain the pure visual calculations.
- `hideNative` resolves stock Window List / Grouped Window List instances via the applet manager and hides only currently visible actors, recording ownership. `restoreNative` shows only owned actors; `hideRows` also drops reservation. `stop` attempts cleanup of callbacks, actors and settings independently. No normal-operation write to `enabled-applets` is needed. Native actors continue running while hidden. In v0.2.4, owned temporary launcher strips mirror pinned desktop IDs in the original applet zone, with duplicate filtering against visible native Panel Launchers.
- `bin/enhanced-cinnamon-panel` is optional: CLI activation/deactivation, settings, status and explicit legacy migration. Recovery is not required on an already migrated 0.2.0 installation. Never run as root.

## Cinnamon integration risks

Locally tested baseline: Cinnamon 6.6.9, Linux Mint 22.3, X11, single bottom panel. Other platforms not validated. The source calls `Main.panelManager.getPanel(0, 1)` (monitor and position), `AppletManager.getAppletDefinition({real_uuid, applet_id})`, `Main.layoutManager.addChrome/removeChrome/trackChrome/untrackChrome`, `Main.layoutManager._chrome.modifyActorParams`, `Main.uiGroup` sibling ordering and `panel._context_menu`. These are Cinnamon implementation interfaces; the underscore members are particularly fragile. See upstream tag 6.6.9 in https://github.com/linuxmint/cinnamon/tree/6.6.9/js/ui . Do not assume API stability. No upstream files are patched.

## Settings compatibility

The 0.2.0 settings schema is byte-identical in 0.2.1. Although Always Hidden is redundant, removal is deferred: the upstream 6.6.9 settings upgrade checks numeric bounds strictly (`_checkSanity` in `js/ui/settings.js`), so changing a schema can reset existing values at exact minima or maxima. Before a future schema migration, test all valid boundary values with real Cinnamon and retain recovery backups. The schema is unchanged in 0.2.2; the UUID migration copies the verified settings file without modifying its schema checksum. See MIGRATION.md.

## Translation preparation

The JS `_()` wrapper uses the extension UUID and gettext. With no installed catalog, original English messages are returned. `po/update-pot.py` extracts the current literal JS messages, settings labels/options/units and metadata strings into a development POT. It is deliberately limited to the current literal message format; use the official `cinnamon-spices-makepot` for submission and compare its results. Native Cinnamon settings handle schema translations. Install compiled catalogs via the native per-user locale mechanism when translating; no catalogs are shipped. CLI and desktop launcher translation are still pending. The POT is installed as documentation, not runtime code. The translation domain now matches the public UUID. No dependency on gettext command-line tools is introduced for normal builds.

## Build and checks

`bash build.sh` reads the release version from `extension/metadata.json` and produces one architecture-independent .deb in `packages/`. The package can be built directly from the source archive; no external build framework is required at runtime. Build without root. Run:

```
node --check extension/extension.js
node tests/test-mock.js
PYTHONDONTWRITEBYTECODE=1 python3 tests/test_management.py
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s tests -p 'test_*.py'
python3 po/update-pot.py
bash -n build.sh
bash build.sh
```

Mock tests cover geometry, input/layout control flow, window state, settings preservation, focus refresh, native actor ownership, repeated enable/disable, and translation fallback. Python tests cover legacy recovery planning. No test here runs CJS, the real compositor, actual gettext catalogs, or real panel settings migration. Test on Cinnamon before designating a new stable baseline. Use the native Extensions manager, confirm the stock list returns on disable, and check restart/login/reboot behavior. Verify the new UUID migration separately before release. Idle performance and lifecycle profiling have been completed on the tested desktop; see PERFORMANCE.md in the repository. Active workload profiling, scalability, extended-session testing, accessibility/keyboard testing, clean installation on another system and official Spices validation remain pending.

## Lifecycle retention (0.2.3)

ECP-PERF-001: v0.2.2 retained 2.492 MiB PSS after 100 activation/deactivation cycles and five minutes disabled; disabled control drift was -0.072 MiB. This is process-level retention, not proof of a JavaScript leak. Cinnamon issue https://github.com/linuxmint/cinnamon/issues/13956 documents a persistent parent-menu signal reference. The v0.2.3 implementation calls the existing signal manager disconnect method for its own destroyed plain menu item after normal destruction, preserving sibling signals and menu bookkeeping. No upstream files are patched. This private interface is version-sensitive. Repeat the same test after a fresh session, with matched configuration, and compare trends; mocked checks do not establish actual memory improvement.

Subsequent v0.2.3 testing measured 0.509 MiB retained PSS after 100 cycles and five minutes disabled, versus 2.492 MiB in v0.2.2. The mean idle CPU overhead was 0.641 percentage points versus 0.566 previously. ECP-PERF-001 is mitigated, not proven eliminated. See PERFORMANCE.md in the repository for measured results and limitations.

## Default-profile compatibility (0.2.4 candidate)

ECP-INSTALL-002: hiding the complete Grouped Window List hides both window buttons and its pinned launchers. The extension reads the existing applet settings, resolves applications through Cinnamon's AppSystem, and creates separate themed buttons as temporary sibling actors. No native applet is instantiated, removed, or reconfigured. Native configuration is authoritative; missing applications are omitted. Unchanged signatures retain the existing strip; panel edit mode removes it immediately. Reconciliation and icon sizing use private interfaces and require real desktop acceptance. The launcher tooltip uses Cinnamon's actor-destroy cleanup; no native orientation signal is attached. The new strip launches a new window using the native application API, not a second task list.

ECP-UI-001/002: the schema change removes only the obsolete Always hidden option. Cinnamon 6.6.9 checks numeric values with exclusive boundaries on schema upgrades, so the known old checksum is upgraded before native settings initialization. `tools/migrate-settings.py --upgrade-visibility --check` performs a read-only preflight; `--upgrade-visibility` performs a backed-up atomic upgrade as the desktop user. Close settings dialogs, disable the extension or log out, and run the helper before opening the new settings UI. The runtime migration is an additional fallback, using the file ETag and a retained backup. Unknown schema checksums fail closed. On rollback, restore the old extension settings JSON before loading the old schema. Numeric endpoints, old UUID migration, idempotence, file safety and partial failure are covered by mocks/unit tests, not real CJS execution.

## Appearance and defaults (0.2.5 candidate)

Group alignment computes the unused horizontal space after button widths, gaps and margins. Manila offsets both decorative drawings and stable input cells together; other styles position the existing padded box layout. The alignment is part of the render signature. The rail and workspace reservation remain full width. The migration updates stored default metadata and inserts the new preference in schema order while preserving old values. Tests exercise all five presets, independent content alignment, window-count changes and exact defaults. Actual allocation under St/CJS and high-DPI rendering require live testing.

## Panel Edit Mode (0.2.6 candidate)

The settings bindings and edit observer remain active during editing, but runtime chrome, input actors, temporary launchers, menu contribution, timer, focus and capture handlers are torn down. Resume is deferred to idle and cancelled on re-entry or disable. No native applet configuration is written. Mock tests exercise these transitions; actual drag-and-drop requires live verification.
