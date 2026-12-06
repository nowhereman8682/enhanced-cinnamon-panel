#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Copy a verified v0.2.1 settings snapshot before enabling the new UUID."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile

OLD = 'enhanced-panel@local'
NEW = 'enhanced-panel@nowhereman8682'


def migrate(source, destination, schema_path):
    raw = source.read_bytes()
    schema_bytes = schema_path.read_bytes()
    schema = json.loads(schema_bytes)
    data = json.loads(raw)
    if not isinstance(data, dict) or data.get('__md5__') != hashlib.md5(schema_bytes).hexdigest():
        raise ValueError('Snapshot schema checksum differs; manual review required')
    for key, spec in schema.items():
        if 'default' not in spec:
            continue
        item = data.get(key)
        if not isinstance(item, dict) or 'value' not in item or item.get('type') != spec['type']:
            raise ValueError('Missing or incompatible setting: ' + key)
        value = item['value']
        default = spec['default']
        if isinstance(default, bool):
            valid = type(value) is bool
        elif isinstance(default, (int, float)):
            valid = type(value) in (int, float) and spec.get('min', -float('inf')) <= value <= spec.get('max', float('inf'))
        else:
            valid = type(value) is type(default)
        if 'options' in spec:
            valid = valid and value in spec['options'].values()
        if not valid:
            raise ValueError('Invalid setting: ' + key)
    if destination.resolve() != destination.absolute():
        raise ValueError('Symlink in destination path')
    if destination.exists():
        if destination.read_bytes() == raw:
            return 'Identical destination already exists'
        raise FileExistsError('Destination exists; refusing to overwrite')
    destination.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    # Create privately and atomically without overwriting an existing destination.
    fd, tmp = tempfile.mkstemp(dir=destination.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
        os.link(tmp, destination)
    finally:
        os.unlink(tmp)
    return 'Copied verified settings without changing source'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path)
    args = parser.parse_args()
    if os.geteuid() == 0:
        raise SystemExit('Run as desktop user, not root')
    from gi.repository import Gio
    active = Gio.Settings.new('org.cinnamon').get_strv('enabled-extensions')
    if any(x.lstrip('!') in (OLD, NEW) for x in active):
        raise SystemExit('Disable both UUIDs before migration')
    config = Path(os.environ.get('XDG_CONFIG_HOME', str(Path.home() / '.config')))
    dest = config / 'cinnamon/spices' / NEW / (NEW + '.json')
    legacy_dest = Path.home() / '.cinnamon/configs' / NEW / (NEW + '.json')
    if legacy_dest.exists() or legacy_dest.is_symlink():
        raise SystemExit('New UUID legacy settings already exist; manual review required')
    print(migrate(args.snapshot, dest, Path(__file__).resolve().parents[1] / 'extension/settings-schema.json'))
    print(dest)


if __name__ == '__main__':
    main()
