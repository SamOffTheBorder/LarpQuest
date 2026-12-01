import contextlib
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('build_vault', Path(__file__).with_name('build-vault.py'))
b = importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

class VaultTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name) / 'campaign'
        b.ROOT = self.root
        b.VAULT = self.root / 'obsidian' / 'vault'
        b.GMRULES = self.root.parent / 'gm-rules'
        b.VAULT.mkdir(parents=True)
        b.notes.clear(); b.forms.clear(); b.assets.clear(); b.written.clear(); b.skipped.clear()
        b.manifest = None
        self.put('rules/universe.md', '# Guide\n## Premise\npremise\n## Tone and texture\ntone\n## Nen in one paragraph\nnen\n')
        self.put('rules/nen.md', '# Nen\n## 1. Basics\npublic\n')
        self.put('rules/progression.md', '# Progress\npublic\n')
        self.put('entities/locations.md', '# Places\n## Place\npublic\n')
        self.put('entities/factions.md', '# Factions\n## Group\npublic\n')
        self.put('entities/npcs/canon.md', '# People\n## People\n### Person\npublic\n')
        self.put('session-zero.md', '# Session\n## 1. Questions\n1. How?\n')
        self.put('OGFile.md', '# Transcript\n')
    def tearDown(self):
        self.tmp.cleanup()
    def put(self, rel, text):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding='utf-8')
        return p
    def run_build(self):
        with contextlib.redirect_stdout(io.StringIO()):
            b.main()
    def snapshot(self):
        return {p.relative_to(b.VAULT).as_posix(): (p.read_bytes(), p.stat().st_mtime_ns) for p in b.VAULT.rglob('*') if p.is_file()}
    def test_private_structures(self):
        source = ('### GM-private: X\nsecret\n#### Detail\nnested secret\n---\n### Public\nvisible\n'
                  '- **GM-private:** secret\n  continuation\n\n  - nested secret\n- public\n'
                  '* **GM-Private:** secret\n[GM-private] secret\nmore secret\n\n'
                  '## GM-private\nsecret\n## Public again\nvisible again\n')
        result = b.strip_private(source)
        self.assertNotIn('secret', result)
        self.assertIn('visible again', result)
        self.assertIn('- public', result)
        self.assertIn('### Public', result)
    def test_private_forms_and_guard(self):
        for label in ['**GM-private:**', '**GM-private**:', 'GM-private:', '[GM-private]', '**[GM-private]**']:
            with self.subTest(label=label):
                self.assertNotIn('secret', b.strip_private('+ ' + label + ' secret\n  child secret\npublic'))
                self.assertTrue(b.private_hits('prefix ' + label + ' secret'))
        self.assertFalse(b.private_hits('kept in the GM-private files'))
        self.assertFalse(b.private_hits('```\n[GM-private] example\n```'))
        self.assertNotIn('secret', b.strip_private('- **Next, if nobody interferes:** secret\n  nested secret\n- public'))
    def test_private_lazy_continuation(self):
        result = b.strip_private('- **GM-private:** secret\nmore of the same secret\n- public\n')
        self.assertNotIn('secret', result)
        self.assertIn('- public', result)
    def test_indented_heading_does_not_end_private_section(self):
        result = b.strip_private('## GM-private\nsecret\n      # note\nmore secret\n## Public\nvisible\n')
        self.assertNotIn('secret', result)
        self.assertNotIn('# note', result)
        self.assertIn('## Public', result)
    def test_banner_stops_before_writes(self):
        self.put('rules/universe.md', '# Guide\n\n**GM-PRIVATE**. secret\n')
        with self.assertRaisesRegex(SystemExit, 'universe.md'):
            self.run_build()
        self.assertEqual({}, self.snapshot())
    def test_ownership_and_template(self):
        human = b.VAULT / 'human.md'
        human.write_text('---\nnotes: human generated: true example\n---\n', encoding='utf-8')
        self.assertFalse(b.is_ours(human))
        path = b.VAULT / '03 World' / 'Progression.md'
        path.parent.mkdir(parents=True)
        path.write_text('human', encoding='utf-8')
        self.run_build()
        self.assertEqual('human', path.read_text(encoding='utf-8'))
        template = (b.VAULT / 'Templates' / 'Character questions.md').read_text(encoding='utf-8')
        self.assertNotIn('generated: true', template)
        self.assertNotIn('Built from', template)
    def test_images_collide_before_writes(self):
        self.put('visuals/_smoke-test/same.png', 'x')
        self.put('visuals/chapter/same.png', 'x')
        self.put('visuals/manifest.md', '| 1 | chapter/same.png | slot | x | x | x | accepted |\n')
        with self.assertRaisesRegex(SystemExit, 'collision'):
            self.run_build()
        self.assertEqual({}, self.snapshot())
    def test_unowned_attachment(self):
        self.put('visuals/_smoke-test/pic.png', 'source')
        path = b.VAULT / '06 Images/files/pic.jpg'
        path.parent.mkdir(parents=True)
        path.write_bytes(b'human')
        (b.VAULT / '.build-manifest.json').write_text('{"notes": [], "assets": []}', encoding='utf-8')
        self.run_build()
        self.assertEqual(b'human', path.read_bytes())
        gallery = (b.VAULT / '06 Images/Gallery.md').read_text(encoding='utf-8')
        self.assertIn('`visuals/_smoke-test/pic.png`', gallery)
    def test_stale_moved(self):
        path = b.VAULT / 'old.md'
        path.write_text('old', encoding='utf-8')
        (b.VAULT / '.build-manifest.json').write_text('{"notes": ["old.md"], "assets": []}', encoding='utf-8')
        self.run_build()
        self.assertFalse(path.exists())
        retired = list((self.root / 'obsidian/_retired').rglob('old.md'))
        self.assertEqual('old', retired[0].read_text(encoding='utf-8'))
        self.assertNotIn('old.md', json.loads((b.VAULT / '.build-manifest.json').read_text())['notes'])
    def test_stale_asset_moved_unlisted_untouched(self):
        folder = b.VAULT / '06 Images/files'
        folder.mkdir(parents=True)
        stale = folder / 'old.jpg'
        human = folder / 'human.jpg'
        stale.write_bytes(b'old asset')
        human.write_bytes(b'human asset')
        rel = '06 Images/files/old.jpg'
        (b.VAULT / '.build-manifest.json').write_text(json.dumps({'notes': [], 'assets': [rel]}), encoding='utf-8')
        self.run_build()
        self.assertFalse(stale.exists())
        self.assertEqual(b'old asset', next((self.root / 'obsidian/_retired').rglob('old.jpg')).read_bytes())
        self.assertEqual(b'human asset', human.read_bytes())
        self.assertNotIn(rel, json.loads((b.VAULT / '.build-manifest.json').read_text())['assets'])
    def test_human_sentinel_stops(self):
        (b.VAULT / 'human.md').write_text('Karsa Codex', encoding='utf-8')
        with contextlib.redirect_stdout(io.StringIO()) as out:
            with self.assertRaisesRegex(SystemExit, 'STOP'):
                b.main()
        self.assertIn('human.md', out.getvalue())
        self.assertIn('Karsa Codex', out.getvalue())
    def test_autolink_contexts(self):
        text = '~~~md\nNetero\n~~~\n    Netero\n<https://x.test?q=Netero>\nhttps://x.test/Netero\nNetero'
        result = b.autolink(text, [('Netero', 'Isaac Netero')], 'other')
        self.assertEqual(text.rsplit('\n', 1)[0] + '\n[[Isaac Netero|Netero]]', result)
    def test_fenced_headings(self):
        text = '```md\n## fake\n```\n## real\nbody\n'
        self.assertEqual(['real'], [h for h, _ in b.split_on(text, 2)[1]])
        self.put('OGFile.md', '```\n# Chapter 1 \u2014 Example\n```\n# Chapter 2 \u2014 Real\nStory\n')
        b.build_chapters()
        self.assertEqual(['Chapter 002 - Real', 'Chapters'], [n['title'] for n in b.notes])
    def test_idempotent_build(self):
        self.run_build()
        before = self.snapshot()
        self.run_build()
        self.assertEqual(before, self.snapshot())

if __name__ == '__main__':
    unittest.main()
