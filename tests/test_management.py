# SPDX-License-Identifier: GPL-2.0-or-later
"""Pure unit tests; no desktop settings or actual files are changed."""
import importlib.machinery
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

loader = importlib.machinery.SourceFileLoader('management', str(Path(__file__).resolve().parents[1] / 'bin/enhanced-cinnamon-panel'))
spec = importlib.util.spec_from_loader(loader.name, loader)
mod = importlib.util.module_from_spec(spec)
loader.exec_module(mod)


class LegacyRecoveryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.config = self.home / '.config'
        self.path = self.config / 'cinnamon/spices/window-list@cinnamon.org/14.json'
        self.data = {'version': 1, 'original': {'enabled-applets': ['panel7:left:5:window-list@cinnamon.org:14']},
                     'configs': [{'path': str(self.path), 'text': '{}'}]}
        self.current = ['panel7:left:6:menu@cinnamon.org:1', 'panel7:right:5:calendar@cinnamon.org:3']

    def plan(self):
        return mod.legacy_plan(self.data, self.current, '7', self.home, self.config)

    def test_valid_plan(self):
        entry, files = self.plan()
        self.assertEqual(entry, 'panel7:left:7:window-list@cinnamon.org:14')
        self.assertEqual(files, {self.path: '{}'})

    def test_unrelated_path_ignored(self):
        self.data['configs'].append({'path': str(self.home / 'unrelated'), 'text': '{}'})
        self.assertEqual(self.plan()[1], {self.path: '{}'})

    def test_id_collision(self):
        self.current.append('panel7:right:7:other@local:14')
        with self.assertRaises(ValueError): self.plan()

    def test_bad_json(self):
        self.data['configs'][0]['text'] = 'invalid'
        with self.assertRaises(ValueError): self.plan()

    def test_bad_snapshot_version(self):
        self.data['version'] = 99
        with self.assertRaises(ValueError): self.plan()

    def test_wrong_panel(self):
        self.data['original']['enabled-applets'][0] = 'panel2:left:5:window-list@cinnamon.org:14'
        with self.assertRaises(ValueError): self.plan()

    def test_symlink(self):
        self.path.parent.parent.mkdir(parents=True)
        self.path.parent.symlink_to(self.home, target_is_directory=True)
        with self.assertRaises(ValueError): self.plan()

    def test_invalid_configs(self):
        self.data['configs'] = [None]
        with self.assertRaises(ValueError): self.plan()


if __name__ == '__main__':
    unittest.main(verbosity=2)
