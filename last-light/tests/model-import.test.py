"""Exercise archive handling and import failure atomicity with temporary fixtures."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import struct
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location('model_import', Path(__file__).parents[1] / 'scripts/import-selected-models.py')
importer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(importer)


def glb(**extra):
    payload = json.dumps({'asset': {'version': '2.0'}, 'scenes': [{'nodes': [0]}],
                          'nodes': [{'mesh': 0}], 'meshes': [{'primitives': []}], **extra}).encode()
    payload += b' ' * (-len(payload) % 4)
    return struct.pack('<4sIIII', b'glTF', 2, len(payload) + 20, len(payload), 0x4E4F534A) + payload


def archive(names):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w') as zipped:
        for name in names:
            zipped.writestr(name, glb())
    return out.getvalue()


class ModelImportTests(unittest.TestCase):
    def test_zip_is_read_without_extracting_paths(self):
        raw, summary = importer.read_glb(archive(['../../outside.glb']))
        self.assertEqual(raw, glb())
        self.assertEqual(summary['skins'], 0)

    def test_ambiguous_archive_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'exactly one'):
            importer.read_glb(archive(['one.glb', 'two.glb']))

    def test_truncated_or_external_model_is_rejected(self):
        for blob in [glb()[:-1], b'not a model', glb(images=[{'uri': '../texture.png'}]),
                     glb(buffers=[{'byteLength': 100}])]:
            with self.subTest(blob=blob[:20]), self.assertRaises(ValueError):
                importer.read_glb(blob)

    def test_inspection_reports_actual_skeleton_and_clips(self):
        _, report = importer.read_glb(glb(nodes=[{'name': 'Hips'}], skins=[{'joints': [0]}],
                                        animations=[{'name': 'Idle'}]))
        self.assertEqual(report['joints'], ['Hips'])
        self.assertEqual(report['animations'], ['Idle'])

    def test_missing_input_does_not_partially_import_and_replace_is_explicit(self):
        with tempfile.TemporaryDirectory() as temp:
            original_root, original_catalog = importer.ROOT, importer.CATALOG
            try:
                importer.ROOT = Path(temp)
                importer.CATALOG = Path(temp) / 'catalog.json'
                importer.CATALOG.write_text(json.dumps({'models': [
                    {'id': 'one', 'filename': 'one.glb'}, {'id': 'two', 'filename': 'two.glb'}]}))
                incoming = Path(temp) / 'incoming'
                incoming.mkdir()
                (incoming / 'one.glb').write_bytes(glb())
                args = ['--from', str(incoming)]
                with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                    self.assertEqual(importer.main(args), 1)
                    self.assertFalse((Path(temp) / 'public').exists())
                    self.assertEqual(importer.main(args + ['--only', 'one', '--dry-run']), 0)
                    self.assertFalse((Path(temp) / 'public').exists())
                    self.assertEqual(importer.main(args + ['--only', 'one']), 0)
                    target = Path(temp) / 'public/models/selected/one.glb'
                    original = target.read_bytes()
                    (incoming / 'one.glb').write_bytes(glb(materials=[{'name': 'new'}]))
                    self.assertEqual(importer.main(args + ['--only', 'one']), 1)
                    self.assertEqual(target.read_bytes(), original)
                    self.assertEqual(importer.main(args + ['--only', 'one', '--replace']), 0)
                    self.assertNotEqual(target.read_bytes(), original)
                    manifest = json.loads(target.with_name('manifest.json').read_text())
                    self.assertEqual(len(manifest['models']), 1)
                    self.assertEqual(manifest['models'][0]['status'], 'imported-awaiting-adaptation')
            finally:
                importer.ROOT, importer.CATALOG = original_root, original_catalog


if __name__ == '__main__':
    unittest.main()
