import importlib.util, pathlib, unittest, tempfile, json, sys
root=pathlib.Path(__file__).resolve().parents[1]; sys.path.insert(0,str(root))
spec=importlib.util.spec_from_file_location('ecp',root/'ecp-test.py'); e=importlib.util.module_from_spec(spec); spec.loader.exec_module(e)
from probe_source import create_probe, EXPECTED
class Tests(unittest.TestCase):
    def test_mean(self): self.assertEqual(e.mean([{'x':1},{'x':3}]),{'x':2})
    def test_delta(self): self.assertEqual(e.delta({'x':3},{'x':1}),{'x':-2})
    def test_percentile(self): self.assertAlmostEqual(e.percentile([0,10],.95),9.5)
    def test_stat(self): self.assertEqual(e.fields('123 (name with ) chars) S 1 2'),['S','1','2'])
    def test_presets(self): self.assertEqual(e.PRESETS['stress'],(500,1,240,300,3,25))
    def test_json(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d)/'journal'; e.save_json(p,{'x':1}); self.assertEqual(json.loads(p.read_text()),{'x':1})
    def test_noop(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d); create_probe(p,'noop',p); self.assertIn('function disable()', (p/'extension.js').read_text())
    def test_schema_rejection(self):
        with tempfile.TemporaryDirectory() as d:
            p=pathlib.Path(d); (p/'settings-schema.json').write_text('{}')
            with self.assertRaises(RuntimeError): create_probe(p,'settings',p)
if __name__=='__main__': unittest.main()
