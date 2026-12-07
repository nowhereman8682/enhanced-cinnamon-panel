#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Migrate known legacy settings or upgrade to v0.2.5 without resetting preferences."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile
import time

OLD = 'enhanced-panel@local'
NEW = 'enhanced-panel@nowhereman8682'
OLD_SCHEMA = '3540cb2f91b8153d175c841d4a7e8fdf'
PREVIOUS_SCHEMA = '3879f55c6bbd600be45b0b820d6ad750'
NEW_SCHEMA = 'a489c7af9562903139d9e52c49890374'


def migrated_bytes(raw, schema_path):
    """Validate known settings, allowing inclusive numeric endpoints."""
    schema_bytes = schema_path.read_bytes()
    checksum = hashlib.md5(schema_bytes).hexdigest()
    if checksum != NEW_SCHEMA:
        raise ValueError('Unexpected target schema checksum')
    schema = json.loads(schema_bytes)
    data = json.loads(raw)
    if not isinstance(data, dict) or data.get('__md5__') not in (OLD_SCHEMA, PREVIOUS_SCHEMA, NEW_SCHEMA):
        raise ValueError('Snapshot schema checksum differs; manual review required')
    old = data['__md5__'] == OLD_SCHEMA
    upgrade = data['__md5__'] != NEW_SCHEMA
    for key, spec in schema.items():
        if 'default' not in spec:
            continue
        if upgrade and key == 'group-alignment':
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
            valid = valid and (value in spec['options'].values() or (old and key == 'visibility' and value == 'hidden'))
        if not valid:
            raise ValueError('Invalid setting: ' + key)
    if not upgrade:
        if any(data[key].get('options') != schema[key]['options'] for key in ('visibility', 'group-alignment')):
            raise ValueError('Unexpected visibility options in current schema')
        return raw
    for key, spec in schema.items():
        if 'default' in spec:
            value = spec['default'] if key == 'group-alignment' else data[key]['value']
            data[key] = dict(spec, value=value)
    if data['visibility']['value'] == 'hidden':
        data['visibility']['value'] = 'automatic'
    # Keep the settings UI section order from the target schema.
    data = {**{key: data[key] for key in schema if key in data},
            **{key: value for key, value in data.items() if key not in schema}}
    data['__md5__'] = checksum
    return (json.dumps(data, indent=2, ensure_ascii=False) + '\n').encode()


def check_path(path):
    if path.resolve() != path.absolute() or path.is_symlink():
        raise ValueError('Symlink in settings path')


def atomic_write(destination, raw, expected=None):
    """Create privately without overwrite, or atomically replace verified content."""
    check_path(destination)
    destination.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=destination.parent)
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(raw)
            stream.flush()
            os.fsync(stream.fileno())
        if expected is None:
            os.link(tmp, destination)
        else:
            check_path(destination)
            if destination.read_bytes() != expected:
                raise RuntimeError('Settings changed during upgrade; refusing to overwrite')
            os.replace(tmp, destination)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def migrate(source, destination, schema_path):
    raw = migrated_bytes(source.read_bytes(), schema_path)
    check_path(destination)
    if destination.exists():
        if destination.read_bytes() == raw:
            return 'Identical destination already exists'
        raise FileExistsError('Destination exists; refusing to overwrite')
    atomic_write(destination, raw)
    return 'Copied verified settings to new UUID without changing source'


def upgrade_visibility(path, schema_path, backup_dir, check=False):
    check_path(path)
    if not path.exists():
        return 'No existing extension settings; fresh profile'
    if not path.is_file() or path.stat().st_uid != os.getuid():
        raise ValueError('Expected a regular settings file owned by the desktop user')
    raw = path.read_bytes()
    updated = migrated_bytes(raw, schema_path)
    if updated == raw:
        return 'Settings already match the current schema'
    if check:
        return 'Known old schema verified; safe visibility upgrade available (includes factory defaults and group alignment)'
    check_path(backup_dir)
    backup_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    backup = backup_dir / ('pre-0.2.5-' + str(time.time_ns()) + '.json')
    atomic_write(backup, raw)
    if backup.read_bytes() != raw:
        raise RuntimeError('Backup verification failed')
    atomic_write(path, updated, expected=raw)
    if path.read_bytes() != updated:
        raise RuntimeError('Settings verification failed; preserve backup')
    # Compare every stored value, including numeric endpoints, after the write.
    before, after = json.loads(raw), json.loads(updated)
    values = lambda data: {k: v['value'] for k, v in data.items() if isinstance(v, dict) and 'value' in v}
    expected = values(before)
    if expected['visibility'] == 'hidden':
        expected['visibility'] = 'automatic'
    expected['group-alignment'] = 'left'
    if values(after) != expected:
        raise RuntimeError('Unexpected settings change; preserve backup')
    return 'Settings schema upgraded; all other values preserved. Backup: ' + str(backup)


def settings_paths(uuid):
    config = Path(os.environ.get('XDG_CONFIG_HOME', str(Path.home() / '.config')))
    return (config / 'cinnamon/spices' / uuid / (uuid + '.json'),
            Path.home() / '.cinnamon/configs' / uuid / (uuid + '.json'))


def active_extensions():
    from gi.repository import Gio
    return Gio.Settings.new('org.cinnamon').get_strv('enabled-extensions')


def cinnamon_running():
    for proc in Path('/proc').iterdir():
        if not proc.name.isdigit():
            continue
        try:
            if proc.stat().st_uid == os.getuid() and (proc / 'comm').read_text().strip() == 'cinnamon':
                return True
        except (OSError, PermissionError):
            continue
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path, nargs='?')
    parser.add_argument('--upgrade-visibility', action='store_true', help='Upgrade existing public UUID settings in place (visibility, defaults and alignment)')
    parser.add_argument('--check', action='store_true', help='Validate without changing settings (upgrade only)')
    args = parser.parse_args()
    if os.geteuid() == 0:
        raise SystemExit('Run as desktop user, not root')
    if args.upgrade_visibility == (args.snapshot is not None) or (args.check and not args.upgrade_visibility):
        parser.error('Choose either a legacy snapshot or --upgrade-visibility [--check]')
    if cinnamon_running() and any(x.lstrip('!') in (OLD, NEW) for x in active_extensions()):
        raise SystemExit('Disable both UUIDs and close all extension settings windows before migration')
    root = Path(__file__).resolve().parents[1]
    schema = root / 'extension/settings-schema.json'
    if not schema.is_file():
        schema = root / 'settings-schema.json'  # standalone ZIP layout
    dest, legacy_dest = settings_paths(NEW)
    if args.upgrade_visibility:
        check_path(dest)
        check_path(legacy_dest)
        path = dest if dest.exists() or not legacy_dest.exists() else legacy_dest
        state = Path(os.environ.get('XDG_STATE_HOME', str(Path.home() / '.local/state')))
        backup_dir = state / 'enhanced-cinnamon-panel' / 'settings-backups'
        print(upgrade_visibility(path, schema, backup_dir, args.check))
        return
    if legacy_dest.exists() or legacy_dest.is_symlink():
        raise SystemExit('New UUID legacy settings already exist; manual review required')
    print(migrate(args.snapshot, dest, schema))
    print(dest)


if __name__ == '__main__':
    main()
