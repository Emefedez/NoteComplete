#!/usr/bin/env python3
"""Build browser bindings from the same Rust core. No publishing."""
import hashlib
import json
import re
import sys
import os
import urllib.request
from pathlib import Path
import shutil
import subprocess
try:
    import tomllib
except ModuleNotFoundError:
    raise SystemExit('Python 3.11 or newer is required to read Cargo.lock. Run this build with python3.11 or newer.')

ROOT = Path(__file__).resolve().parents[1]
STAMPS_FILE = ROOT / 'work/web-build-stamps.json'

TAILWIND_FILES = (
    ('tailwind.js', 'https://cdn.tailwindcss.com/3.4.17', '176e894661aa9cdc9a5cba6c720044cbbf7b8bd80d1c9a142a7c24b1b6c50d15'),
    ('LICENSE', 'https://raw.githubusercontent.com/tailwindlabs/tailwindcss/v3.4.17/LICENSE', '60e0b68c0f35c078eef3a5d29419d0b03ff84ec1df9c3f9d6e39a519a5ae7985'),
)


def load_stamps():
    if not STAMPS_FILE.is_file():
        return {}
    try:
        data = json.loads(STAMPS_FILE.read_text())
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_stamps(stamps):
    STAMPS_FILE.parent.mkdir(parents=True, exist_ok=True)
    STAMPS_FILE.write_text(json.dumps(stamps, indent=2, sort_keys=True) + '\n')


def hash_inputs(paths, extra=''):
    h = hashlib.sha256()
    seen = set()
    items = []
    for p in paths:
        p = Path(p)
        if not p.is_file():
            continue
        rel = p.relative_to(ROOT).as_posix()
        if rel not in seen:
            seen.add(rel)
            items.append((rel, p))
    items.sort(key=lambda x: x[0])
    for rel, p in items:
        h.update(rel.encode('utf-8'))
        h.update(b'\0')
        h.update(p.read_bytes())
        h.update(b'\0')
    if extra:
        h.update(extra.encode('utf-8'))
    return h.hexdigest()


def wasm_input_hash():
    files = [ROOT / 'Cargo.lock', ROOT / 'Cargo.toml']
    crates_dir = ROOT / 'crates'
    for p in crates_dir.rglob('*'):
        if not p.is_file():
            continue
        if p.name == 'Cargo.toml' or p.suffix == '.rs' or 'assets' in p.relative_to(crates_dir).parts:
            files.append(p)
    return hash_inputs(files, extra='wasm-v1')


def vendor_input_hash():
    extra = 'vendor-v2:' + json.dumps(TAILWIND_FILES)
    return hash_inputs([ROOT / 'apps/reader/package-lock.json'], extra=extra)


def chinese_input_hash():
    files = [
        ROOT / 'tools/build_chinese_strokes.mjs',
        ROOT / 'tools/build_chinese_data.mjs',
        ROOT / 'tools/chinese-data.lock.json',
        ROOT / 'apps/reader/chinese/pack.js',
        ROOT / 'apps/reader/chinese/pinyin.js',
        ROOT / 'apps/reader/package-lock.json',
    ]
    return hash_inputs(files, extra='chinese-v1')


def build_wasm():
    env = dict(os.environ)
    cargo = shutil.which('cargo')
    if shutil.which('rustup') and 'RUSTC' not in env:
        env['RUSTC'] = subprocess.check_output(['rustup', 'which', 'rustc'], text=True).strip()
        cargo = subprocess.check_output(['rustup', 'which', 'cargo'], text=True).strip()
    suffix = '.exe' if os.name == 'nt' else ''
    bindgen = ROOT / 'work/wasm-tools/bin' / ('wasm-bindgen' + suffix)
    if not bindgen.is_file():
        found = shutil.which('wasm-bindgen')
        if not found:
            raise SystemExit('Install wasm-bindgen-cli matching Cargo.lock, then retry.')
        bindgen = Path(found)
    lock = tomllib.loads((ROOT / 'Cargo.lock').read_text())
    version = next(p['version'] for p in lock['package'] if p['name'] == 'wasm-bindgen')
    installed = subprocess.check_output([str(bindgen), '--version'], text=True).split()[-1]
    if installed != version:
        raise SystemExit(f'wasm-bindgen-cli {version} required, found {installed}')
    subprocess.run(
        [cargo, 'build', '--locked', '--release', '-p', 'noteful-wasm', '-p', 'noteful-import-wasm', '--target', 'wasm32-unknown-unknown'],
        cwd=ROOT, env=env, check=True,
    )
    pkg = ROOT / 'apps/reader/pkg'
    if pkg.exists():
        shutil.rmtree(pkg)
    pkg.mkdir(parents=True, exist_ok=True)
    subprocess.run([str(bindgen), '--target', 'web', '--out-dir', str(pkg), str(ROOT / 'target/wasm32-unknown-unknown/release/noteful_wasm.wasm')], check=True)
    subprocess.run([str(bindgen), '--target', 'web', '--out-dir', str(pkg / 'import'), str(ROOT / 'target/wasm32-unknown-unknown/release/noteful_import_wasm.wasm')], check=True)


def build_pdfjs():
    pdfjs = ROOT / 'apps/reader/node_modules/pdfjs-dist'
    vendor = ROOT / 'apps/reader/vendor/pdfjs'
    if vendor.exists():
        shutil.rmtree(vendor)
    # Older Android WebViews need the Iterator polyfill in both execution contexts.
    for folder in ['build', 'legacy/build']:
        (vendor / folder).mkdir(parents=True, exist_ok=True)
        for name in ['pdf.mjs', 'pdf.worker.mjs']:
            shutil.copy2(pdfjs / folder / name.replace('.mjs', '.min.mjs'), vendor / folder / name)
    for folder in ['cmaps', 'standard_fonts', 'wasm']:
        shutil.copytree(pdfjs / folder, vendor / folder, dirs_exist_ok=True)
    shutil.copy2(pdfjs / 'LICENSE', vendor / 'LICENSE')


def build_vendor():
    build_pdfjs()
    comic = ROOT / 'apps/reader/node_modules/@fontsource/comic-neue'
    fonts = ROOT / 'apps/reader/vendor/fonts'
    fonts.mkdir(parents=True, exist_ok=True)
    for weight in ['400', '700']:
        for style in ['normal', 'italic']:
            shutil.copy2(comic / 'files' / f'comic-neue-latin-{weight}-{style}.woff2', fonts / f'comic-neue-{weight}-{style}.woff2')
    shutil.copy2(comic / 'LICENSE', fonts / 'LICENSE-comic-neue')

    speech = ROOT / 'apps/reader/vendor/transformers'
    if speech.exists():
        shutil.rmtree(speech)
    speech.mkdir(parents=True, exist_ok=True)
    transformers = ROOT / 'apps/reader/node_modules/@huggingface/transformers'
    shutil.copy2(transformers / 'dist/transformers.min.js', speech / 'transformers.min.js')
    shutil.copy2(transformers / 'LICENSE', speech / 'LICENSE')
    runtime = ROOT / 'apps/reader/node_modules/onnxruntime-web/dist'
    for name in ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']:
        shutil.copy2(runtime / name, speech / name)

    ocr = ROOT / 'apps/reader/vendor/tesseract'
    if ocr.exists():
        shutil.rmtree(ocr)
    ocr.mkdir(parents=True, exist_ok=True)
    tesseract = ROOT / 'apps/reader/node_modules/tesseract.js'
    for name in ['tesseract.esm.min.js', 'worker.min.js']:
        shutil.copy2(tesseract / 'dist' / name, ocr / name)
    shutil.copy2(tesseract / 'LICENSE.md' if (tesseract / 'LICENSE.md').exists() else tesseract / 'LICENSE', ocr / 'LICENSE')
    core = ROOT / 'apps/reader/node_modules/tesseract.js-core'
    for name in ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']:
        shutil.copy2(core / name, ocr / name)
    shutil.copy2(core / 'LICENSE', ocr / 'LICENSE-core')

    mde = ROOT / 'apps/reader/vendor/tinymde'
    if mde.exists():
        shutil.rmtree(mde)
    mde.mkdir(parents=True, exist_ok=True)
    tinymde = ROOT / 'apps/reader/node_modules/tiny-markdown-editor'
    for name in ['tiny-mde.min.js', 'tiny-mde.min.css']:
        shutil.copy2(tinymde / 'dist' / name, mde / name)
    shutil.copy2(tinymde / 'LICENSE', mde / 'LICENSE')

    tex = ROOT / 'apps/reader/vendor/katex'
    if tex.exists():
        shutil.rmtree(tex)
    tex.mkdir(parents=True, exist_ok=True)
    katex = ROOT / 'apps/reader/node_modules/katex'
    for name in ['katex.mjs', 'katex.min.css']:
        shutil.copy2(katex / 'dist' / name, tex / name)
    shutil.copytree(katex / 'dist/fonts', tex / 'fonts', ignore=shutil.ignore_patterns('*.ttf', '*.woff'))
    shutil.copy2(katex / 'LICENSE', tex / 'LICENSE')

    ml = ROOT / 'apps/reader/vendor/mathlive'
    if ml.exists():
        shutil.rmtree(ml)
    ml.mkdir(parents=True, exist_ok=True)
    mathlive = ROOT / 'apps/reader/node_modules/mathlive'
    shutil.copy2(mathlive / 'mathlive.min.mjs', ml / 'mathlive.min.mjs')
    shutil.copy2(mathlive / 'LICENSE.txt', ml / 'LICENSE')

    dr = ROOT / 'apps/reader/vendor/darkreader'
    if dr.exists():
        shutil.rmtree(dr)
    dr.mkdir(parents=True, exist_ok=True)
    darkreader = ROOT / 'apps/reader/node_modules/darkreader'
    for name in ['darkreader.js', 'LICENSE']:
        shutil.copy2(darkreader / name, dr / name)

    tw = ROOT / 'apps/reader/vendor/tailwind'
    if tw.exists():
        shutil.rmtree(tw)
    tw.mkdir(parents=True, exist_ok=True)
    for name, url, pinned in TAILWIND_FILES:
        request = urllib.request.Request(url, headers={'User-Agent': 'NoteComplete build_web.py'})
        with urllib.request.urlopen(request, timeout=60) as response:
            data = response.read()
        actual = hashlib.sha256(data).hexdigest()
        if actual != pinned:
            raise SystemExit(f'{name} from {url} has SHA-256 {actual}; update the pin in build_web.py.')
        (tw / name).write_bytes(data)

    for folder, package, name in (('mammoth', 'mammoth', 'mammoth.browser.min.js'), ('sheetjs', 'xlsx', 'dist/xlsx.core.min.js')):
        out = ROOT / 'apps/reader/vendor' / folder
        if out.exists():
            shutil.rmtree(out)
        out.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / 'apps/reader/node_modules' / package / name, out / Path(name).name)
        shutil.copy2(ROOT / 'apps/reader/node_modules' / package / 'LICENSE', out / 'LICENSE')

    heif = ROOT / 'apps/reader/vendor/libheif'
    if heif.exists():
        shutil.rmtree(heif)
    heif.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / 'apps/reader/node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs', heif / 'libheif-bundle.mjs')
    shutil.copy2(ROOT / 'apps/reader/node_modules/libheif-js/LICENSE', heif / 'LICENSE')

    vendor_modules()


def main(force=False):
    stamps = {} if force else load_stamps()

    # 1. WASM stage (apps/reader/pkg/)
    wasm_hash = wasm_input_hash()
    wasm_outputs = (
        ROOT / 'apps/reader/pkg/noteful_wasm_bg.wasm',
        ROOT / 'apps/reader/pkg/noteful_wasm.js',
        ROOT / 'apps/reader/pkg/import/noteful_import_wasm_bg.wasm',
        ROOT / 'apps/reader/pkg/import/noteful_import_wasm.js',
    )
    if not force and stamps.get('wasm') == wasm_hash and all(p.is_file() for p in wasm_outputs):
        print('[build_web] WASM unchanged — skipping cargo & wasm-bindgen')
    else:
        build_wasm()
        stamps['wasm'] = wasm_hash
        save_stamps(stamps)

    npm_ready = False

    def ensure_npm_ci():
        nonlocal npm_ready
        if npm_ready:
            return
        lock_hash = hash_inputs([ROOT / 'apps/reader/package-lock.json'])
        nm = ROOT / 'apps/reader/node_modules'
        if not force and stamps.get('npm') == lock_hash and (nm / 'pdfjs-dist').is_dir() and (nm / 'hanzi-writer-data').is_dir():
            npm_ready = True
            return
        npm = 'npm.cmd' if os.name == 'nt' else 'npm'
        subprocess.run([npm, 'ci', '--ignore-scripts'], cwd=ROOT / 'apps/reader', check=True)
        stamps['npm'] = lock_hash
        save_stamps(stamps)
        npm_ready = True

    # 2. Vendor stage (apps/reader/vendor/ excluding Chinese data & fonts)
    vendor_hash = vendor_input_hash()
    vendor_outputs = (
        ROOT / 'apps/reader/vendor/pdfjs/legacy/build/pdf.mjs',
        ROOT / 'apps/reader/vendor/pdfjs/legacy/build/pdf.worker.mjs',
        ROOT / 'apps/reader/vendor/pdfjs/build/pdf.mjs',
        ROOT / 'apps/reader/vendor/pdfjs/build/pdf.worker.mjs',
        ROOT / 'apps/reader/vendor/fonts/comic-neue-400-normal.woff2',
        ROOT / 'apps/reader/vendor/transformers/transformers.min.js',
        ROOT / 'apps/reader/vendor/tesseract/tesseract.esm.min.js',
        ROOT / 'apps/reader/vendor/tinymde/tiny-mde.min.js',
        ROOT / 'apps/reader/vendor/katex/katex.mjs',
        ROOT / 'apps/reader/vendor/mathlive/mathlive.min.mjs',
        ROOT / 'apps/reader/vendor/darkreader/darkreader.js',
        ROOT / 'apps/reader/vendor/tailwind/tailwind.js',
        ROOT / 'apps/reader/vendor/mammoth/mammoth.browser.min.js',
        ROOT / 'apps/reader/vendor/sheetjs/xlsx.core.min.js',
        ROOT / 'apps/reader/vendor/libheif/libheif-bundle.mjs',
        ROOT / 'apps/reader/vendor/yjs/yjs.mjs',
        ROOT / 'apps/reader/vendor/jsqr/jsqr.mjs',
    )
    if not force and stamps.get('vendor') == vendor_hash and all(p.is_file() for p in vendor_outputs):
        print('[build_web] Vendor assets unchanged — skipping npm ci, vendor copy & Tailwind download')
    else:
        ensure_npm_ci()
        build_vendor()
        stamps['vendor'] = vendor_hash
        save_stamps(stamps)

    # 3. Chinese stage (apps/reader/vendor/chinese/ + apps/reader/vendor/fonts/noto-sans-sc*)
    chinese_hash = chinese_input_hash()
    chinese_outputs = (
        ROOT / 'apps/reader/vendor/fonts/noto-sans-sc.css',
        ROOT / 'apps/reader/vendor/fonts/noto-sans-sc/LICENSE',
        ROOT / 'apps/reader/vendor/chinese/strokes/index.json',
        ROOT / 'apps/reader/vendor/chinese/strokes/00.json',
        ROOT / 'apps/reader/vendor/chinese/strokes/handwriting.json',
        ROOT / 'apps/reader/vendor/chinese/ime-core.bin',
        ROOT / 'apps/reader/vendor/chinese/chars.bin',
        ROOT / 'apps/reader/vendor/chinese/opencc.bin',
    )
    if not force and stamps.get('chinese') == chinese_hash and all(p.is_file() for p in chinese_outputs):
        print('[build_web] Chinese data & fonts unchanged — skipping Chinese build')
    else:
        ensure_npm_ci()
        chinese_fonts()
        subprocess.run(['node', str(ROOT / 'tools/build_chinese_strokes.mjs')], check=True)
        subprocess.run(['node', str(ROOT / 'tools/build_chinese_data.mjs')], check=True)
        stamps['chinese'] = chinese_hash
        save_stamps(stamps)

    # 4. Always-run fast steps (<1s): WebLLM pin check (when node_modules present), prefab index, precache manifest
    if (ROOT / 'apps/reader/node_modules/@mlc-ai/web-llm/lib/index.js').is_file():
        check_webllm()
    subprocess.run(['node', str(ROOT / 'tools/prefab_index.mjs')], check=True)
    write_manifest()
    print('Built apps/reader/. Serve with any static HTTP server. No Python/Rust server required at runtime.')


def chinese_fonts():
    """Noto Sans SC (SIL OFL 1.1) for Chinese text where the system has no such font, in the 101
    unicode-range slices Fontsource cuts it into: vendor/fonts/noto-sans-sc.css declares them
    (chinese/fonts.js loads it only for notes with Chinese), and a slice downloads only when a
    character in it is drawn. Exports embed the slices a page needs (docs/CHINESE-INPUT.md §6)."""
    package = ROOT / 'apps/reader/node_modules/@fontsource-variable/noto-sans-sc'
    out = ROOT / 'apps/reader/vendor/fonts/noto-sans-sc'
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    for f in (package / 'files').glob('*.woff2'):
        shutil.copy2(f, out / f.name)
    shutil.copy2(package / 'LICENSE', out / 'LICENSE')
    css = (package / 'index.css').read_text().replace("'Noto Sans SC Variable'", "'Noto Sans SC'").replace('url(./files/', 'url(./noto-sans-sc/').replace("format('woff2-variations')", "format('woff2')")
    (out.parent / 'noto-sans-sc.css').write_text(css)


def check_webllm():
    """The model in this app (local-ai.js) downloads WebLLM from jsDelivr on first use instead of
    shipping it: the desktop stage copies every vendored file into the installers. It runs the file
    only if its hash is the one pinned in local-ai.js, so the pin must match the npm package here."""
    package = ROOT / 'apps/reader/node_modules/@mlc-ai/web-llm'
    source = (ROOT / 'apps/reader/local-ai.js').read_text()
    version = re.search(r"WEBLLM_VERSION = '([^']+)'", source).group(1)
    pinned = re.search(r"WEBLLM_SHA256 = '([0-9a-f]{64})'", source).group(1)
    installed = json.loads((package / 'package.json').read_text())['version']
    actual = hashlib.sha256((package / 'lib/index.js').read_bytes()).hexdigest()
    if installed != version:
        raise SystemExit(f'local-ai.js pins WebLLM {version}, package.json installs {installed}: update WEBLLM_VERSION.')
    if actual != pinned:
        raise SystemExit(f'WebLLM {version} lib/index.js has SHA-256 {actual}; set WEBLLM_SHA256 in apps/reader/local-ai.js to it.')


LAZY = ('vendor/pdfjs/legacy/', 'pdf-compat-polyfills.js', 'pdf-compat-worker.js', 'vendor/libheif/', 'vendor/transformers/', 'vendor/tesseract/', 'vendor/mammoth/', 'vendor/sheetjs/', 'vendor/katex/', 'vendor/mathlive/', 'vendor/darkreader/', 'vendor/tailwind/', 'vendor/pdfjs/cmaps/', 'vendor/pdfjs/standard_fonts/', 'vendor/pdfjs/wasm/', 'vendor/chinese/', 'vendor/fonts/noto-sans-sc')


SKIP_READER_DIRS = {'node_modules', 'pkg', 'vendor', 'prefabs', 'test', 'tests'}


def verify_manifest_imports(reader, files):
    """Fail the build if any shipped reader JS module has a relative import missing from precache.json."""
    imp = re.compile(r"""(?:import|export)\b[^;'"\n]*?\bfrom\s*['"](\.[^'"]+)['"]|import\s*\(\s*['"](\.[^'"]+)['"]\s*\)""")
    missing = []
    for rel in sorted(files):
        if not rel.endswith('.js') or rel.startswith(('vendor/', 'pkg/')):
            continue
        text = (reader / rel).read_text(encoding='utf-8', errors='ignore')
        for g1, g2 in imp.findall(text):
            spec = (g1 or g2).split('?')[0]
            if not (spec.endswith('.js') or spec.endswith('.mjs')):
                continue
            target = os.path.normpath(os.path.join(os.path.dirname(rel), spec)).replace(os.sep, '/')
            if target not in files:
                missing.append(f'{rel} -> {target}')
    if missing:
        raise SystemExit('precache.json is missing imported reader modules:\n  ' + '\n  '.join(missing))


def write_manifest():
    """precache.json: every file the app ships, with a hash of its contents (the service worker
    downloads a file again only when its hash changes; the desktop and Android apps ship
    exactly these files), and the shell the service worker caches at install."""
    reader = ROOT / 'apps/reader'
    names = sorted(p.name for p in reader.iterdir() if p.is_file() and p.suffix in ('.html', '.js', '.css', '.svg', '.png', '.webmanifest'))
    names += sorted(p.relative_to(reader).as_posix() for folder in ('pkg', 'vendor') for p in (reader / folder).rglob('*') if p.is_file() and p.suffix not in ('.map', '.ts'))
    # Auto-discover all reader JS/CSS subfolders (chinese/, math/, links/, study/, sync/, and any future ones)
    for sub in sorted(p for p in reader.iterdir() if p.is_dir() and not p.name.startswith('.') and p.name not in SKIP_READER_DIRS):
        names += sorted(
            p.relative_to(reader).as_posix()
            for p in sub.rglob('*')
            if p.is_file() and p.suffix in ('.js', '.css', '.woff2') and '/test/' not in p.as_posix() and not p.name.endswith(('.test.js', '.test.mjs'))
        )
    names += sorted(p.relative_to(reader).as_posix() for p in (reader / 'prefabs').rglob('*') if p.is_file() and '/test/' not in p.as_posix() and not p.name.endswith('.test.mjs'))
    files = {name: hashlib.sha256((reader / name).read_bytes()).hexdigest()[:16] for name in names}
    verify_manifest_imports(reader, files)
    shell = [name for name in names if not name.startswith(LAZY) and 'LICENSE' not in name and name != 'sw.js']
    packs = json.loads(subprocess.check_output(['node', str(ROOT / 'tools/prefab_packs.mjs'), str(reader)], text=True))
    lazy = set(packs['lazy'])
    shell = [name for name in shell if name not in lazy]
    packed = {pid: {'bytes': p['bytes'], 'files': {f: n for f, n in p['files'].items() if f in files}} for pid, p in packs['packs'].items()}
    (reader / 'precache.json').write_text(json.dumps({'files': files, 'shell': shell, 'packs': packed}) + '\n')


IMPORT = re.compile(r"""(^[ \t]*(?:(?:import|export)\b[^;'"]*?\bfrom\s*|import\s*))(['"])([^'"]+)\2""", re.M)


def vendor_modules():
    """Sharing (collab.js) loads Yjs, y-protocols and a QR encoder on first use. They are npm
    ES modules with bare imports ('yjs', 'lib0/x'); the files they need are copied with each
    import rewritten to a relative path, so the browser loads them without a bundler."""
    modules = ROOT / 'apps/reader/node_modules'
    out = ROOT / 'apps/reader/vendor'

    def source(spec, base):
        if spec == 'yjs':
            return modules / 'yjs/dist/yjs.mjs'
        if spec.startswith('lib0/'):
            return modules / 'lib0' / (spec[5:] + '.js')
        if spec.startswith('.'):
            path = (base.parent / spec).resolve()
            return path if path.suffix in ('.js', '.mjs') else path.with_name(path.name + '.js')
        raise SystemExit(f'Unexpected import {spec} in {base}')

    def target(path):
        rel = path.relative_to(modules)
        if rel.parts[0] == 'yjs':
            return out / 'yjs/yjs.mjs'
        if rel.parts[0] == 'qrcode-generator':
            return out / 'qrcode/qrcode.mjs'
        return out / rel.parts[0] / rel.name

    for name in ('yjs', 'y-protocols', 'lib0', 'qrcode'):
        if (out / name).exists():
            shutil.rmtree(out / name)
    todo = [
        modules / 'yjs/dist/yjs.mjs',
        modules / 'y-protocols/sync.js',
        modules / 'y-protocols/awareness.js',
        modules / 'lib0/encoding.js',
        modules / 'lib0/decoding.js',
        modules / 'qrcode-generator/dist/qrcode.mjs',
    ]
    done = set()
    while todo:
        path = todo.pop()
        if path in done:
            continue
        done.add(path)
        text = path.read_text()

        def rewrite(m):
            dep = source(m.group(3), path)
            todo.append(dep)
            rel = os.path.relpath(target(dep), target(path).parent).replace(os.sep, '/')
            return m.group(1) + m.group(2) + (rel if rel.startswith('.') else './' + rel) + m.group(2)

        text = IMPORT.sub(rewrite, text)
        dest = target(path)
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(text)
    for package, name in (('yjs', 'yjs'), ('y-protocols', 'y-protocols'), ('lib0', 'lib0'), ('qrcode-generator', 'qrcode')):
        licence = modules / package / 'LICENSE'
        if licence.exists():
            shutil.copy2(licence, out / name / 'LICENSE')
    jsqr_out = out / 'jsqr'
    if jsqr_out.exists():
        shutil.rmtree(jsqr_out)
    jsqr_out.mkdir(parents=True, exist_ok=True)
    jsqr_umd = (modules / 'jsqr/dist/jsQR.js').read_text()
    (jsqr_out / 'jsqr.mjs').write_text(
        '// ESM wrapper generated from jsqr/dist/jsQR.js for offline QR scanning without globals or eval.\n'
        'const _target = {};\n'
        'const _mod = { exports: _target };\n'
        '((module, exports, define, self) => {\n'
        + jsqr_umd
        + '\n})(_mod, _mod.exports, undefined, _target);\n'
        'export default typeof _mod.exports === \'function\' ? _mod.exports : (_mod.exports?.default || _target.jsQR);\n'
    )
    jsqr_licence = modules / 'jsqr/LICENSE'
    if jsqr_licence.exists():
        shutil.copy2(jsqr_licence, jsqr_out / 'LICENSE')


if __name__ == '__main__':
    args = sys.argv[1:]
    if args == ['--manifest']:
        write_manifest()
    elif args == ['--force']:
        main(force=True)
    elif not args:
        main(force=False)
    else:
        raise SystemExit(f'Unknown arguments: {" ".join(args)}. Usage: build_web.py [--force | --manifest]')
