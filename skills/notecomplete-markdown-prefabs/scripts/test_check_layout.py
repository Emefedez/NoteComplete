import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import quote
from xml.etree import ElementTree as ET

from check_layout import check, conflict, diagrams, hits


class LayoutTests(unittest.TestCase):
    def test_connector_geometry(self):
        line = (0, 0, 20, 20)
        self.assertEqual(conflict(line, (20, 0, 0, 20), 4), "crossing")
        self.assertIn("shared", conflict(line, (15, 15, 0, 0), 4))
        self.assertIsNone(conflict(line, (19, 19, 30, 30), 4))
        self.assertIsNone(conflict(line, (20, 20, 30, 0), 4))
        self.assertFalse(hits(line, (2, 10, 4, 14)))

    def test_embedded_labels_and_lines(self):
        svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -10 200 120">
        <g class="uml-badge"/>
        <text x="10" y="40" font-size="18">Editor</text>
        <text x="12" y="40" font-size="18">Revista</text>
        <path d="M0 34H100" stroke="black" fill="none"/></svg>"""
        with TemporaryDirectory() as folder:
            path = Path(folder) / "study.md"
            path.write_text(f"![uml](data:image/svg+xml;utf8,{quote(svg)})")
            root, = diagrams(path)
            issues = list(check(root))
            self.assertTrue(any("text overlap" in issue for issue in issues))
            self.assertEqual(sum("line through" in issue for issue in issues), 2)


if __name__ == "__main__":
    unittest.main()
