# Installing Enhanced Cinnamon Panel

**Version 0.2.5 — Public Beta**

Give your running applications their own taskbar.

## 1. Requirements

Tested with:

- Linux Mint 22.3
- Cinnamon 6.6.9
- X11 desktop session
- Single monitor
- Always-visible bottom panel
- An existing Window List or Grouped Window List applet

Wayland, multiple monitors and auto-hide panels are not
currently supported.

If upgrading an existing installation, read
[MIGRATION.md](MIGRATION.md) before proceeding.

## 2. Download and install

Choose ONE of the following installation methods.
Do not install both variants.

### Option A — Debian package (recommended)

1. [Download the Debian package](https://github.com/nowhereman8682/enhanced-cinnamon-panel/releases/download/v0.2.5/enhanced-cinnamon-panel_0.2.5_all.deb).
2. Open your Downloads folder.
3. Double-click the downloaded .deb file.
4. Select Install Package and follow the prompts.

Alternatively, install from a terminal:

```bash
cd ~/Downloads
sudo apt install ./enhanced-cinnamon-panel_0.2.5_all.deb
```

### Option B — Standalone extension (no sudo required)

1. [Download the standalone ZIP](https://github.com/nowhereman8682/enhanced-cinnamon-panel/releases/download/v0.2.5/enhanced-panel@nowhereman8682.zip).
2. Extract the ZIP file.
3. Move the extracted `enhanced-panel@nowhereman8682`
   folder into `~/.local/share/cinnamon/extensions/`.

Press Ctrl+H in the file manager to display hidden folders.

Alternatively, use a terminal:

```bash
mkdir -p ~/.local/share/cinnamon/extensions
unzip ~/Downloads/enhanced-panel@nowhereman8682.zip \
    -d ~/.local/share/cinnamon/extensions/
```

Clean-profile standalone installation remains under evaluation.

## 3. Enable the extension

1. Open the Linux Mint application menu.
2. Search for **Extensions**.
3. Open the Cinnamon Extensions manager.
4. Select **Enhanced Cinnamon Panel**.
5. Enable it using the plus (+) button.

If the extension does not appear immediately, log out
and back in, then reopen Extensions.

The enhanced taskbar appears when applications are open.
The default visibility mode is Hide when empty.

## 4. Customize

Open Cinnamon System Settings > Extensions.

Select Enhanced Cinnamon Panel and open its settings
using the configuration button.

Available appearance styles:

- Classic
- Raised
- Floating
- Minimal
- Manila Folder (default)

Colors, dimensions, spacing, alignment and other
appearance settings can be customized.

![Enhanced Cinnamon Panel](docs/screenshots/enhanced-cinnamon-panel.png)

![Manila Folder demonstration](docs/screenshots/manila-folder-demo.gif)

## 5. Disable or uninstall

### Disable

Open Cinnamon Extensions, select Enhanced Cinnamon Panel
and disable it.

The original native window list should return automatically.

### Uninstall the Debian package

Disable the extension first, then run:

```bash
sudo apt remove enhanced-cinnamon-panel
```

### Uninstall the standalone extension

Disable the extension first.

Using the file manager, remove the following folder:

```text
~/.local/share/cinnamon/extensions/enhanced-panel@nowhereman8682
```

Log out and back in if necessary.

Removing the extension does not necessarily remove
your saved extension preferences.

## 6. Troubleshooting

If the native window list does not return:

1. Disable Enhanced Cinnamon Panel.
2. Save any open work.
3. Log out and back in.
4. Check that the original Window List or Grouped
   Window List applet is still configured.

For upgrades from earlier development versions,
see [MIGRATION.md](MIGRATION.md).

## 7. Download verification (optional)

Download [SHA256SUMS.txt](https://github.com/nowhereman8682/enhanced-cinnamon-panel/releases/download/v0.2.5/SHA256SUMS.txt)
into the same directory as your downloaded package.

For the Debian package:

```bash
cd ~/Downloads
grep 'enhanced-cinnamon-panel_0.2.5_all.deb$' \
    SHA256SUMS.txt | sha256sum -c -
```

For the standalone ZIP:

```bash
cd ~/Downloads
grep 'enhanced-panel@nowhereman8682.zip$' \
    SHA256SUMS.txt | sha256sum -c -
```

The selected file should report OK.

## 8. Feedback and support

This is an experimental public beta.

[Report a bug or request a feature](https://github.com/nowhereman8682/enhanced-cinnamon-panel/issues).

Please include your Linux Mint version, Cinnamon version,
display protocol and a description of the problem.
Remove personal information from screenshots and logs.

The [optional diagnostics toolkit](diagnostics/)
is available for independent testing but is not required
for installation or normal use.

No UBF, development environment or AI service is required.

[Return to the project homepage](README.md)
