# Changelog

## 0.2.6 — Panel Edit Mode correction

- Suspend the entire taskbar runtime while native Panel Edit Mode is active: cancel maintenance and focus callbacks, remove chrome, input actors, context menu contribution and temporary launchers, and restore native actors.
- Resume after Cinnamon finishes its edit-mode handlers, reading the current native layout. Handle rapid edit transitions, enabling while editing and disabling before resume.
- Preserve UUID, all 37 preferences, schema bytes, appearance and independent distribution migration support. Panel Edit Mode correction passed focused live verification on Cinnamon 6.6.9 under X11.

## 0.2.5 — Appearance and factory defaults candidate

- Add independent taskbar group alignment (Left, Center, Right) for all five presets, preserving stable window order and per-button content alignment.
- Adopt Manila Folder and eight other approved default changes; retain the remaining 27 defaults. New group alignment defaults to Left.
- Extend backed-up schema migration from the known 0.2.2–0.2.4 schemas to preserve existing values while updating default metadata and adding the new setting.
- Add mock alignment and migration tests and exact factory-default assertions. Live desktop and performance acceptance remain pending.

## 0.2.4 — Default desktop compatibility candidate

- ECP-INSTALL-002: mirror Grouped Window List pins in temporary native-zone launcher actors; preserve existing separate launchers, skip duplicate and unresolved desktop IDs, and destroy owned strips on hide/disable/edit/failure.
- ECP-UI-001: remove Always hidden; retain Always visible and Hide when empty.
- ECP-UI-002: migrate the known old schema before Cinnamon validation, mapping only obsolete visibility to automatic and preserving inclusive numeric boundary values; backup and offline migration tooling provided.
- Preserve v0.2.3 menu cleanup, public UUID and appearance stylesheet. Add launcher lifecycle and settings migration regression coverage.
- Live Cinnamon launcher, schema upgrade and performance verification pending.

## 0.2.3 — Lifecycle resource management

- Release parent-menu signal references to the extension-owned settings item after normal destruction (Cinnamon issue #13956).
- Track the item before insertion for failure cleanup; release remaining owned actor/workspace references on shutdown.
- Model the upstream retention path in 100 repeated mock cycles and test partial insertion failure. Preserve native sibling signals.
- Keep the public UUID, settings schema, appearance and polling unchanged. Subsequent desktop acceptance testing measured a 79.6% reduction in retained PSS after 100 cycles and five minutes of recovery. Residual retention remains under observation; see PERFORMANCE.md in the repository.
- Carry forward the sanitized GitHub baseline and its test fixture and translation whitespace corrections.

## 0.2.2 — Private public-distribution preparation

- New UUID and repository URL; explicit non-overwriting settings migration.
- GPL license text, SPDX notices and preliminary attribution record.
- Standalone ZIP builder, contribution/security guidance and CI configuration.
- Existing rendering and settings schema unchanged; refuse activation alongside legacy UUID.
- Live migration and copyright clearance pending.

## 0.2.1 — Source quality and maintainability candidate

- Reformat JavaScript and mocks; document actor ownership, geometry, scheduling and teardown.
- Add gettext domain and development translation template; no translated catalogs shipped.
- Keep settings schema and UUID unchanged; defer removal of Always Hidden pending safe migration.
- Remove redundant CSS declaration; derive package version from metadata.
- Add developer guide, preliminary provenance register and regression checks for repeated cleanup and translation.
- Preserve the 0.2.0 lifecycle and visual behavior.

## 0.2.0 — Safety and maintainability candidate

- Preserve native applet configuration; hide stock window-list actors reversibly rather than removing applets.
- Restore owned actor visibility on disable, hidden mode, edit mode, incompatible layout and handled failures.
- Detect bottom panel ID dynamically; retain single-monitor X11 restriction.
- Launch native settings directly; management utility is optional.
- Replace unsafe legacy full-layout recovery with explicit bounded restoration of one native window list.
- Improve cleanup isolation; standardize package directory permissions and remove unused dependencies.
- Add lifecycle and legacy recovery tests. Preserve all existing appearance settings and geometry.

## 0.1.8

Event-driven focus refresh for folder sizing, highlighting and stacking. Previous immutable source releases are retained separately.
