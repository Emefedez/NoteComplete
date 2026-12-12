"""Check NoteComplete UML SVGs in Markdown or standalone SVG files."""
import argparse
import base64
import math
import re
import sys
import xml.etree.ElementTree as ET
from itertools import combinations
from pathlib import Path
from urllib.parse import unquote_to_bytes

import gi

gi.require_version("Rsvg", "2.0")
from gi.repository import Rsvg


def diagrams(path):
    if path.suffix.lower() == ".svg":
        yield ET.parse(path).getroot()
        return
    for encoding, data in re.findall(
        r"""data:image/svg\+xml([^,]*),([^\s)"'<>]+)""", path.read_text(encoding="utf8")
    ):
        raw = unquote_to_bytes(data)
        root = ET.fromstring(base64.b64decode(raw) if ";base64" in encoding else raw)
        if 'uml-badge' in raw.decode() or '"type":"uml"' in unquote_to_bytes(
            root.get("data-nc-prefab-spec", "")
        ).decode().replace(" ", ""):
            yield root


def ink_boxes(root):
    # Measure painted glyphs including font fallback, anchors and bold text.
    labels = root.findall(".//{*}text")
    for i, label in enumerate(labels):
        label.set("id", f"layout-{i}")
    svg = Rsvg.Handle.new_from_data(ET.tostring(root))
    viewport = Rsvg.Rectangle()
    viewport.x, viewport.y, viewport.width, viewport.height = map(float, root.attrib["viewBox"].split())
    for label in labels:
        _, box, _ = svg.get_geometry_for_layer("#" + label.get("id"), viewport)
        if box.width and box.height:
            yield "".join(label.itertext()), (box.x, box.y, box.x + box.width, box.y + box.height)


def segments(root):
    # Straight paths emitted by renderUml. Rectangles are borders, not flows.
    for el in root.iter():
        tag = el.tag.split("}")[-1]
        if tag in ("line", "rect", "path") and el.get("stroke", "none") != "none":
            if el.get("transform"):
                raise ValueError("transformed geometry requires visual review")
            if tag == "line":
                yield tuple(float(el.get(k, 0)) for k in ("x1", "y1", "x2", "y2")), False
            elif tag == "rect":
                x, y, w, h = (float(el.get(k, 0)) for k in ("x", "y", "width", "height"))
                for a, b in ((x, y), (x+w, y+h)):
                    yield (x, b, x+w, b), True
                    yield (a, y, a, y+h), True
            else:
                d = el.get("d", "")
                if re.search("[A-Za-z]", re.sub("[MLHVZ]", "", d)):
                    raise ValueError("expected straight UML paths (M L H V Z)")
                x = y = 0
                for op, args in re.findall(r"([MLHVZ])([^MLHVZ]*)", d):
                    values = list(map(float, args.replace(",", " ").split()))
                    if op == "M":
                        x, y = start = values
                        continue
                    if op == "H":
                        values = [values[0], y]
                    elif op == "V":
                        values = [x, values[0]]
                    elif op == "Z":
                        values = start
                    a, b = values
                    yield (x, y, a, b), el.get("fill") != "none"
                    x, y = a, b


def hits(line, box):
    """Clip the segment against both axis intervals of a text rectangle."""
    lo, hi = 0, 1
    for start, end, lower, upper in zip(line[:2], line[2:], box[:2], box[2:]):
        if start == end:
            if not lower <= start <= upper:
                return False
        else:
            a, b = sorted(((lower-start)/(end-start), (upper-start)/(end-start)))
            lo, hi = max(lo, a), min(hi, b)
    return lo <= hi


def conflict(first, second, limit):
    x, y, a, b = first
    u, v, c, d = second
    length = math.hypot(a-x, b-y)
    if not length or (u, v) == (c, d):
        return
    dx, dy = (a-x)/length, (b-y)/length
    # Project onto the first segment and its normal.
    p, q = (u-x)*dx + (v-y)*dy, (c-x)*dx + (d-y)*dy
    r, s = (v-y)*dx - (u-x)*dy, (d-y)*dx - (c-x)*dy
    if max(abs(r), abs(s)) <= 1:
        overlap = min(length, max(p, q)) - max(0, min(p, q))
        if overlap > limit:
            return f"shared line ({overlap:.1f} units)"
    elif min(abs(r), abs(s)) > 1e-6 and r*s < 0 and 1e-6 < p + (q-p)*r/(r-s) < length - 1e-6:
        return "crossing"


def check(root, limit=4):
    if root.findall(".//{*}g[@transform]"):
        raise ValueError("transformed groups require visual review")
    labels, lines = list(ink_boxes(root)), list(segments(root))
    for (name, a), (other, b) in combinations(labels, 2):
        if all(a[i] < b[i+2] and b[i] < a[i+2] for i in (0, 1)):
            yield f"text overlap {name!r} / {other!r} at {a[:2]}"
    for name, box in labels:
        for line, _ in lines:
            if hits(line, box):
                yield f"line through {name!r} {line}"
    for a, b in combinations([line for line, border in lines if not border], 2):
        issue = conflict(a, b, limit)
        if issue:
            yield f"{issue} {a} / {b}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--max-shared", type=float, default=4, help="allowed shared SVG units")
    args = parser.parse_args()
    if not math.isfinite(args.max_shared) or args.max_shared < 0:
        parser.error("--max-shared must be finite and nonnegative")
    count = errors = 0
    for path in args.files:
        for index, root in enumerate(diagrams(path), 1):
            count += 1
            for issue in check(root, args.max_shared):
                errors += 1
                print(f"{path} #{index} {issue}")
    print(f"{count} diagrams, {errors} issues")
    return 1 if errors else 0 if count else 2


if __name__ == "__main__":
    sys.exit(main())
