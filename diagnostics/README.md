# Enhanced Cinnamon Panel diagnostics

Version 0.1.0-rc1 — experimental public release.

Run in your own Cinnamon 6.6 X11 desktop terminal, as your normal user. Requires Linux /proc, Python 3 and system PyGObject (Gio and GLib), Cinnamon and its session D-Bus API. No UBF, Debian installation of ECP, root, or network access needed. Install ECP separately first. Save work and preferably use a disposable desktop profile. Do not change extensions/panel preferences during testing. Tests visibly toggle extensions and can expose Cinnamon bugs. No graphical-rendering verification is implied.

```sh
./ecp-test.py check
./ecp-test.py info
./ecp-test.py idle
./ecp-test.py lifecycle
./ecp-test.py lifecycle --preset legacy
./ecp-test.py stress
./ecp-test.py isolate noop
./ecp-test.py isolate settings
```

Mutating commands require typing TEST (or explicit --yes). For a brief smoke test:

```sh
./ecp-test.py lifecycle --cycles 3 --control 2 --recovery 2 --settle 2 --warmup 0
```

Use `--help` on each command for options. Results go to a new directory under `ecp-results` (or `--output`); JSON, text and CSV are local. Review before sharing. Engineering target failures are review findings, not execution errors. Interrupted/failed tests do not produce a completed report. Keep the terminal output private unless reviewed.

Recovery: normal exit, Ctrl+C, SIGTERM and SIGHUP attempt restoration. A crash, power loss or SIGKILL may leave a private recovery journal in `$XDG_STATE_HOME/ecp-diagnostics` (default `~/.local/state/ecp-diagnostics`). Run `./ecp-test.py recover` in the same user's Cinnamon session and type RESTORE only if appropriate; it restores the saved enabled-extension list, not arbitrary panel settings or files. Inspect retained temporary probe directories manually after recovery; do not delete a running probe. Isolation creates user-local extensions and may leave separate diagnostic preferences under Cinnamon's settings directory. The settings probe uses the installed schema with the original 37 bindings; incompatible schemas are rejected by key set. Do not run multiple desktop sessions under the same user while testing.

Offline tests: `python3 -m unittest discover -s tests -v`. These do not validate live D-Bus calls. See METHODOLOGY.md and PRIVACY.md.

## Validation status

Validated on Linux Mint 22.3, Cinnamon 6.6.9, X11,
with Enhanced Cinnamon Panel v0.2.5.

Eight offline unit tests, live lifecycle smoke testing,
SIGTERM restoration and SIGKILL manual recovery passed.

Full-length benchmarks and isolation tests using this
consolidated toolkit have not yet been independently validated.
Historical results were obtained using the original diagnostic scripts.

This optional toolkit is provided for independent testing
and experimentation. It is not required to use Enhanced Cinnamon Panel.
