#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Generate the development translation template from literal UI messages."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
messages = {}
def add(value, source):
    if isinstance(value, str) and value:
        messages.setdefault(value, set()).add(source)

js = (ROOT / 'extension/extension.js').read_text()
for match in re.finditer(r"\b_\('([^'\\]*)'\)", js):
    add(match.group(1), 'extension.js:' + str(js.count('\n', 0, match.start()) + 1))
for key, setting in json.loads((ROOT / 'extension/settings-schema.json').read_text()).items():
    for field in ('description', 'tooltip', 'units', 'title'):
        add(setting.get(field), 'settings-schema.json:' + key)
    for option in setting.get('options', {}):
        add(option, 'settings-schema.json:' + key)
for key in ('name', 'description'):
    add(json.loads((ROOT / 'extension/metadata.json').read_text())[key], 'metadata.json')

header = ['msgid ""', 'msgstr ""', '"Project-Id-Version: Enhanced Cinnamon Panel 0.2.3\\n"', '"MIME-Version: 1.0\\n"', '"Content-Type: text/plain; charset=UTF-8\\n"', '"Content-Transfer-Encoding: 8bit\\n"', '']
for msg, refs in sorted(messages.items()):
    header.extend(['#: ' + ' '.join(sorted(refs)), 'msgid ' + json.dumps(msg, ensure_ascii=False), 'msgstr ""', ''])
(ROOT / 'po/enhanced-panel@nowhereman8682.pot').write_text('\n'.join(header).rstrip('\n') + '\n', encoding='utf-8')
print(f'{len(messages)} messages')
