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
