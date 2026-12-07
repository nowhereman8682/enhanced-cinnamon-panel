# SPDX-License-Identifier: GPL-2.0-or-later
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('migration', ROOT / 'tools/migrate-settings.py')
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


class MigrationTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.schema = ROOT / 'extension/settings-schema.json'
        self.data = json.loads(self.schema.read_bytes())
        for item in self.data.values():
            if 'default' in item:
                item['value'] = item['default']
        self.data['__md5__'] = hashlib.md5(self.schema.read_bytes()).hexdigest()
        self.src = self.root / 'old.json'
        self.dest = self.root / 'new' / 'new.json'

    def migrate(self):
        self.src.write_text(json.dumps(self.data))
        return mod.migrate(self.src, self.dest, self.schema)

    def test_copy_and_repeat(self):
        self.migrate()
        self.assertEqual(self.src.read_bytes(), self.dest.read_bytes())
        self.assertIn('already exists', self.migrate())

    def test_bounds(self):
        for key, item in self.data.items():
            if isinstance(item, dict) and 'min' in item:
                item['value'] = item['min']
        self.migrate()
        self.dest.unlink()
        for item in self.data.values():
            if isinstance(item, dict) and 'max' in item:
                item['value'] = item['max']
        self.migrate()
        self.assertEqual(self.src.read_bytes(), self.dest.read_bytes())

    def test_overwrite_refused(self):
        self.migrate()
        self.dest.write_text('existing')
        with self.assertRaises(FileExistsError):
            self.migrate()
        self.assertEqual(self.dest.read_text(), 'existing')

    def test_wrong_schema(self):
        self.data['__md5__'] = 'bad'
        with self.assertRaises(ValueError):
            self.migrate()
        self.assertFalse(self.dest.exists())

    def test_missing_value(self):
        del self.data['visibility']['value']
        with self.assertRaises(ValueError):
            self.migrate()

    def test_bad_value(self):
        self.data['visibility']['value'] = 'invalid'
        with self.assertRaises(ValueError):
            self.migrate()

    def test_symlink(self):
        self.dest.parent.mkdir()
        other = self.root / 'other'
        other.write_text('untouched')
        self.dest.symlink_to(other)
        with self.assertRaises(ValueError):
            self.migrate()
        self.assertEqual(other.read_text(), 'untouched')

    def old_data(self, visibility='hidden'):
        self.data.pop('group-alignment', None)
        self.data['__md5__'] = mod.OLD_SCHEMA
        self.data['visibility']['options']['Always hidden'] = 'hidden'
        self.data['visibility']['value'] = visibility
        for index, item in enumerate(self.data.values()):
            if isinstance(item, dict) and 'min' in item:
                item['value'] = item['min'] if index % 2 else item['max']
        return self.data

    def test_old_uuid_to_new_schema(self):
        before = self.old_data()
        self.migrate()
        after = json.loads(self.dest.read_bytes())
        self.assertEqual(after['visibility']['value'], 'automatic')
        self.assertEqual(after['visibility']['options'], {'Hide when empty': 'automatic', 'Always visible': 'always'})
        self.assertEqual(after['__md5__'], mod.NEW_SCHEMA)
        self.assertEqual(json.loads(self.src.read_bytes()), before)
        for key in before:
            if key not in ('visibility', '__md5__'):
                self.assertEqual(before[key], after[key])
        self.assertIn('already exists', self.migrate())

    def test_in_place_upgrade_backup_and_idempotence(self):
        self.old_data()
        self.src.write_text(json.dumps(self.data))
        raw = self.src.read_bytes()
        backups = self.root / 'backups'
        self.assertIn('safe visibility upgrade', mod.upgrade_visibility(self.src, self.schema, backups, check=True))
        self.assertEqual(self.src.read_bytes(), raw)
        self.assertFalse(backups.exists())
        self.assertIn('all other values preserved', mod.upgrade_visibility(self.src, self.schema, backups))
        self.assertEqual(len(list(backups.iterdir())), 1)
        self.assertEqual(next(backups.iterdir()).read_bytes(), raw)
        updated = self.src.read_bytes()
        self.assertEqual(json.loads(updated)['visibility']['value'], 'automatic')
        self.assertIn('already match', mod.upgrade_visibility(self.src, self.schema, backups))
        self.assertEqual(self.src.read_bytes(), updated)
        self.assertEqual(len(list(backups.iterdir())), 1)

    def test_retained_visibility_modes(self):
        for mode in ('always', 'automatic'):
            self.old_data(mode)
            updated = json.loads(mod.migrated_bytes(json.dumps(self.data).encode(), self.schema))
            self.assertEqual(updated['visibility']['value'], mode)

    def test_upgrade_rejects_bad_numeric_value(self):
        self.old_data()
        self.data['upper-height']['value'] = 1000
        self.src.write_text(json.dumps(self.data))
        raw = self.src.read_bytes()
        with self.assertRaises(ValueError):
            mod.upgrade_visibility(self.src, self.schema, self.root / 'backups')
        self.assertEqual(self.src.read_bytes(), raw)
        self.assertFalse((self.root / 'backups').exists())

    def test_upgrade_rejects_symlink(self):
        self.old_data()
        other = self.root / 'other'
        other.write_text(json.dumps(self.data))
        self.src.symlink_to(other)
        with self.assertRaises(ValueError):
            mod.upgrade_visibility(self.src, self.schema, self.root / 'backups')

    def test_fresh_profile(self):
        self.assertIn('fresh profile', mod.upgrade_visibility(self.src, self.schema, self.root / 'backups'))
        self.assertFalse(self.src.exists())

    def test_current_schema_rejects_obsolete_option(self):
        self.data['visibility']['options']['Always hidden'] = 'hidden'
        self.src.write_text(json.dumps(self.data))
        with self.assertRaises(ValueError):
            mod.upgrade_visibility(self.src, self.schema, self.root / 'backups')

    def test_upgrade_refuses_concurrent_change(self):
        self.src.write_text('changed')
        with self.assertRaises(RuntimeError):
            mod.atomic_write(self.src, b'new', expected=b'old')
        self.assertEqual(self.src.read_text(), 'changed')

    def test_previous_schema_upgrade(self):
        previous = {'appearance':'raised','button-width':130,'rail-opacity':95,'icon-size':20,'overlap-depth':8,'folder-dynamic':False,'folder-rise':2,'folder-reduction':3,'folder-recent':2}
        for key, value in previous.items():
            self.data[key]['value'] = self.data[key]['default'] = value
        self.data.pop('group-alignment')
        self.data['__md5__'] = mod.PREVIOUS_SCHEMA
        self.src.write_text(json.dumps(self.data))
        mod.upgrade_visibility(self.src, self.schema, self.root / 'backups')
        after = json.loads(self.src.read_bytes())
        for key, item in self.data.items():
            if isinstance(item, dict) and 'value' in item:
                self.assertEqual(after[key]['value'], item['value'])
        defaults = json.loads(self.schema.read_bytes())
        for key in previous:
            self.assertEqual(after[key]['default'], defaults[key]['default'])
        self.assertEqual(after['group-alignment']['value'], 'left')
        self.assertEqual(after['__md5__'], mod.NEW_SCHEMA)

    def test_factory_defaults(self):
        values = {key: item['default'] for key, item in self.data.items() if isinstance(item, dict) and 'default' in item}
        self.assertEqual(len(values), 37)
        self.assertEqual(values, {
            'visibility':'automatic','all-workspaces':False,'appearance':'manila','upper-height':28,'custom-geometry':False,'spacing':5,'radius':5,'elevation':6,'button-width':120,'group-alignment':'left','rail-opacity':97,'show-titles':True,'content-alignment':'left','icon-size':13,'font-size':11,'allow-overlap':True,'overlap-depth':9,'button-shadows':True,'inactive-opacity':100,'hover-opacity':100,'active-opacity':100,'hover-highlight':True,'folder-shoulder':14,'folder-vertical':8,'folder-gap':4,'folder-border':1,'folder-inactive':'rgba(223,202,152,1)','folder-active':'rgba(255,240,200,1)','folder-text':'rgba(57,46,32,1)','folder-outline':'rgba(166,139,87,1)','folder-shadows':True,'folder-stacking':True,'folder-dynamic':True,'folder-rise':1,'folder-reduction':1,'folder-recent':1,'folder-bold':True})
