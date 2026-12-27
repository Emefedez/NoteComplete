import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTypstBridge, parseTypstDiagnostics } from './typst.js';

test('parseTypstDiagnostics parses syntax errors, multi-line errors, hints, and font warnings', () => {
  assert.deepEqual(parseTypstDiagnostics(''), []);

  const stderr = [
    '\x1b[31merror:\x1b[0m expected expression',
    '  continuation of error description',
    '  ┌─ <stdin>:12:4',
    '  │',
    '12 │ #let x = 1 +',
    '  │             ^',
    '  = hint: try adding an operand',
    '',
    'warning: unknown font family: nonexistentfontxyz',
    '  ┌─ C:\\Users\\dev\\resume.typ:3:16',
    '  │',
    '3 │ #set text(font: "NonExistentFontXYZ")',
    '  │                 ^^^^^^^^^^^^^^^^^^^^',
    '',
    'warning: unknown font family: fallbackfont',
  ].join('\n');

  assert.deepEqual(parseTypstDiagnostics(stderr), [
    {
      severity: 'error',
      message: 'expected expression\ncontinuation of error description',
      line: 12,
      col: 4,
      hint: 'try adding an operand',
    },
    {
      severity: 'warning',
      message: 'unknown font family: nonexistentfontxyz',
      line: 3,
      col: 16,
      hint: null,
    },
    {
      severity: 'warning',
      message: 'unknown font family: fallbackfont',
      line: null,
      col: null,
      hint: null,
    },
  ]);
});

test('createTypstBridge reports missing binary cleanly without throwing', async () => {
  const enoent = () => Object.assign(new Error('spawn typst ENOENT'), { code: 'ENOENT' });
  const mockExec = (_bin, _args, _opts, cb) => { cb(enoent(), '', ''); };
  const bridge = createTypstBridge({ execFile: mockExec });

  assert.deepEqual(await bridge.status(), { installed: false, path: null, version: null });

  const svg = await bridge.compileSvg({ source: '= Hello' });
  assert.equal(svg.ok, false);
  assert.equal(svg.missing, true);
  assert.deepEqual(svg.pages, []);
  assert.equal(svg.errors.length, 1);
  assert.match(svg.errors[0].message, /not installed/i);

  const pdf = await bridge.compilePdf({ source: '= Hello' });
  assert.equal(pdf.ok, false);
  assert.equal(pdf.missing, true);
  assert.equal(pdf.bytes.byteLength, 0);
  assert.equal(pdf.errors.length, 1);
});

test('createTypstBridge returns structured diagnostics on compile errors without throwing', async () => {
  const stderr = [
    'error: unclosed delimiter',
    '  ┌─ <stdin>:2:10',
    '  │',
    '2 │ #heading(level: 1',
    '  │          ^',
    '  = hint: add a closing parenthesis',
    '',
    'warning: unknown font family: fakefont',
    '  ┌─ <stdin>:1:16',
  ].join('\n');

  const mockExec = (_bin, args, _opts, cb) => {
    if (args[0] === '--version') return cb(null, 'typst 0.15.1 (9dfd3a08)\n', '');
    const err = Object.assign(new Error('Command failed'), { code: 1 });
    cb(err, '', stderr);
  };
  const bridge = createTypstBridge({ execFile: mockExec });

  const status = await bridge.status();
  assert.equal(status.installed, true);
  assert.equal(status.version, '0.15.1');

  const svg = await bridge.compileSvg({ source: '#heading(level: 1' });
  assert.equal(svg.ok, false);
  assert.deepEqual(svg.pages, []);
  assert.equal(svg.stderr, stderr);
  assert.deepEqual(svg.errors, [
    { severity: 'error', message: 'unclosed delimiter', line: 2, col: 10, hint: 'add a closing parenthesis' },
  ]);
  assert.deepEqual(svg.warnings, [
    { severity: 'warning', message: 'unknown font family: fakefont', line: 1, col: 16, hint: null },
  ]);
  assert.equal(typeof svg.durationMs, 'number');

  const pdf = await bridge.compilePdf({ source: '#heading(level: 1' });
  assert.equal(pdf.ok, false);
  assert.equal(pdf.bytes.byteLength, 0);
  assert.equal(pdf.errors[0].message, 'unclosed delimiter');
});

test('createTypstBridge orders multi-page SVGs numerically, returns PDF bytes, and cleans up temp dirs', async () => {
  const seenDirs = [];
  const mockExec = async (_bin, args) => {
    if (args[0] === '--version') return { stdout: 'typst 0.15.1 (abc)\n', stderr: '' };
    const format = args[args.indexOf('--format') + 1];
    const outTarget = args[args.length - 1];
    const outDir = path.dirname(outTarget);
    seenDirs.push(outDir);
    if (format === 'svg') {
      // Write out of order including page-10 to verify numeric sorting.
      await writeFile(path.join(outDir, 'page-10.svg'), '<svg data-page="10"/>');
      await writeFile(path.join(outDir, 'page-2.svg'), '<svg data-page="2"/>');
      await writeFile(path.join(outDir, 'page-1.svg'), '<svg data-page="1"/>');
      return { stdout: '', stderr: 'warning: unknown font family: demo\n  ┌─ <stdin>:1:1\n' };
    }
    await writeFile(outTarget, Buffer.from('%PDF-1.7\n%mock\n'));
    return { stdout: '', stderr: '' };
  };

  const bridge = createTypstBridge({ execFile: mockExec });
  const svg = await bridge.compileSvg({ source: 'Hello' });
  assert.equal(svg.ok, true);
  assert.deepEqual(svg.pages, ['<svg data-page="1"/>', '<svg data-page="2"/>', '<svg data-page="10"/>']);
  assert.equal(svg.warnings.length, 1);
  assert.equal(svg.errors.length, 0);
  assert.equal(existsSync(seenDirs[0]), false, 'temp dir cleaned up after SVG compile');

  const pdf = await bridge.compilePdf({ source: 'Hello' });
  assert.equal(pdf.ok, true);
  assert.ok(pdf.bytes instanceof Uint8Array);
  assert.equal(Buffer.from(pdf.bytes).toString('utf8'), '%PDF-1.7\n%mock\n');
  assert.equal(existsSync(seenDirs[1]), false, 'temp dir cleaned up after PDF compile');
});

test('createTypstBridge enforces files.assertOpened when filePath is provided', async () => {
  let compiled = false;
  const mockExec = async (_bin, args) => {
    if (args[0] === '--version') return { stdout: 'typst 0.15.1\n', stderr: '' };
    compiled = true;
    return { stdout: '', stderr: '' };
  };
  const files = {
    async assertOpened() { throw Error('That file was not opened from this device.'); },
  };
  const bridge = createTypstBridge({ execFile: mockExec, files });
  await assert.rejects(bridge.compileSvg({ source: '= Hi', filePath: '/etc/secret.typ' }), /not opened/);
  assert.equal(compiled, false);
});

test('createTypstBridge cancels superseded in-flight compileSvg processes', async () => {
  const killed = [];
  const pending = [];
  const mockExec = (_bin, args, _opts, cb) => {
    if (args[0] === '--version') {
      cb(null, 'typst 0.15.1\n', '');
      return {};
    }
    const outDir = path.dirname(args[args.length - 1]);
    let done = false;
    const child = {
      stdin: { on() {}, end() {} },
      kill(sig) {
        killed.push(sig);
        if (!done) {
          done = true;
          cb(Object.assign(new Error('killed'), { killed: true, signal: sig }), '', '');
        }
      },
    };
    pending.push({
      outDir,
      finish: async (pageText) => {
        if (done) return;
        done = true;
        await writeFile(path.join(outDir, 'page-1.svg'), pageText);
        cb(null, '', '');
      },
    });
    return child;
  };

  const bridge = createTypstBridge({ execFile: mockExec });
  await bridge.status();

  const p1 = bridge.compileSvg({ source: '= First' });
  await new Promise((r) => setTimeout(r, 15));
  const p2 = bridge.compileSvg({ source: '= Second' });
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(killed.length, 1, 'first in-flight compile should be killed');
  assert.equal(pending.length, 2);
  await pending[1].finish('<svg data-page="2"/>');

  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.ok, false);
  assert.equal(r1.cancelled, true);
  assert.equal(r2.ok, true);
  assert.deepEqual(r2.pages, ['<svg data-page="2"/>']);
});

test('createTypstBridge supports --pages and noCancel for concurrent cover compiles', async () => {
  const seenArgs = [];
  const pending = [];
  const mockExec = (_bin, args, _opts, cb) => {
    if (args[0] === '--version') {
      cb(null, 'typst 0.15.1\n', '');
      return {};
    }
    seenArgs.push(args);
    const outDir = path.dirname(args[args.length - 1]);
    let killed = false;
    pending.push({
      finish: async (svg) => {
        if (killed) return;
        await writeFile(path.join(outDir, 'page-1.svg'), svg);
        cb(null, '', '');
      },
    });
    return {
      stdin: { on() {}, end() {} },
      kill() {
        killed = true;
        cb(Object.assign(new Error('killed'), { killed: true }), '', '');
      },
    };
  };

  const bridge = createTypstBridge({ execFile: mockExec });
  await bridge.status();

  const p1 = bridge.compileSvg({ source: '= Card 1', pages: '1', noCancel: true });
  const p2 = bridge.compileSvg({ source: '= Card 2', pages: 1, noCancel: true });
  const p3 = bridge.compileSvg({ source: '= Card 3', pages: '--evil', noCancel: true });
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(pending.length, 3, 'all three concurrent cover compiles should remain active');
  await pending[0].finish('<svg data-card="1"/>');
  await pending[1].finish('<svg data-card="2"/>');
  await pending[2].finish('<svg data-card="3"/>');

  const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(r3.ok, true);
  assert.deepEqual(r1.pages, ['<svg data-card="1"/>']);
  assert.deepEqual(r2.pages, ['<svg data-card="2"/>']);
  assert.ok(seenArgs[0].includes('--pages') && seenArgs[0][seenArgs[0].indexOf('--pages') + 1] === '1');
  assert.ok(seenArgs[1].includes('--pages') && seenArgs[1][seenArgs[1].indexOf('--pages') + 1] === '1');
  assert.equal(seenArgs[2].includes('--pages'), false, 'invalid pages spec should be ignored');
});

const REAL_TYPST = '/home/m1-max/.local/bin/typst';
const REAL_CV = '/home/m1-max/Documents/CV/main.typ';

test('integration: compiles real CV main.typ to SVG and PDF with photo.png resolved', {
  skip: !(existsSync(REAL_TYPST) && existsSync(REAL_CV)),
}, async () => {
  const source = await readFile(REAL_CV, 'utf8');
  const bridge = createTypstBridge();

  const st = await bridge.status();
  assert.equal(st.installed, true);
  assert.ok(st.path);
  assert.ok(st.version);

  const svg = await bridge.compileSvg({ source, filePath: REAL_CV });
  assert.equal(svg.ok, true, `Expected compileSvg ok, got stderr: ${svg.stderr || ''}`);
  assert.ok(svg.pages.length >= 1, 'Expected at least 1 SVG page');
  assert.match(svg.pages[0], /<svg\b/);
  assert.match(svg.pages.join('\n'), /data:image\/png;base64,/);

  const pdf = await bridge.compilePdf({ source, filePath: REAL_CV });
  assert.equal(pdf.ok, true, `Expected compilePdf ok, got stderr: ${pdf.stderr || ''}`);
  assert.ok(pdf.bytes instanceof Uint8Array);
  assert.ok(pdf.bytes.byteLength > 1000);
  assert.equal(Buffer.from(pdf.bytes.subarray(0, 5)).toString('ascii'), '%PDF-');
});
