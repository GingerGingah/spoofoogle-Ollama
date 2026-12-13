import hashlib
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

TOOLS = Path(__file__).resolve().parents[1] / 'tools'
sys.path.insert(0, str(TOOLS))
spec = importlib.util.spec_from_file_location('check_source_manifest', TOOLS / 'check_source_manifest.py')
manifest = importlib.util.module_from_spec(spec)
spec.loader.exec_module(manifest)


class SourceManifestTests(unittest.TestCase):
    def test_documentation_change_is_detected_before_export(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            (root / 'README.md').write_bytes(b'Original\n')
            rows = [{'path': 'README.md', 'bytes': 9,
                     'sha256': hashlib.sha256(b'Original\n').hexdigest()}]
            (root / 'SOURCE_MANIFEST.json').write_text(json.dumps(rows))
            self.assertTrue(manifest.check(root))
            # Same length: catches content changes as well as size mismatches in #21.
            (root / 'README.md').write_bytes(b'Modified\n')
            self.assertFalse(manifest.check(root))
            (root / 'README.md').write_bytes(b'Original\n')
            (root / 'README.pl.md').write_bytes(b'Added\n')
            self.assertFalse(manifest.check(root))
            (root / 'README.pl.md').unlink()
            (root / 'README.md').unlink()
            self.assertFalse(manifest.check(root))

    def test_missing_invalid_or_duplicate_manifest_is_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            self.assertFalse(manifest.check(root))
            for content in ('invalid', '{}', '[{}, {}]'):
                (root / 'SOURCE_MANIFEST.json').write_text(content)
                self.assertFalse(manifest.check(root))
