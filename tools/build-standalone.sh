#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-2.0-or-later
set -euo pipefail
cd "$(dirname "$0")/.."
python3 - <<'PY'
import json, zipfile
from pathlib import Path
uuid = json.loads(Path('extension/metadata.json').read_text())['uuid']
Path('dist').mkdir(exist_ok=True)
with zipfile.ZipFile(Path('dist') / (uuid + '.zip'), 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(Path('extension').iterdir()):
        if p.is_file():
            z.write(p, uuid + '/' + p.name)
    z.write('LICENSE', uuid + '/LICENSE')
    z.write('README.md', uuid + '/README.md')
    z.write('INSTALL.md', uuid + '/INSTALL.md')
    z.write("MIGRATION.md", uuid + "/MIGRATION.md")
    z.write("PROVENANCE.md", uuid + "/PROVENANCE.md")
    z.write("PERFORMANCE.md", uuid + "/PERFORMANCE.md")
    z.write("tools/migrate-settings.py", uuid + "/tools/migrate-settings.py")
PY
