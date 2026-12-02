import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { runCode } from './code-runner.js';
import { createRBridge } from './r-bridge.js';

for (const [language, tools, source] of [
  ['python', ['python3', 'python', 'py'], 'print(6 * 7)'],
  ['r', ['Rscript'], 'cat(6 * 7)'],
  ['c', ['cc', 'gcc', 'clang'], '#include <stdio.h>\nint main(void) { puts("42"); }'],
  ['cpp', ['c++', 'g++', 'clang++'], '#include <iostream>\nint main() { std::cout << 42; }'],
  ['java', ['java'], 'public class Demo { public static void main(String[] args) { System.out.println(42); } }'],
]) {
  test(`runs a ${language} block with the system toolchain`, async t => {
    if (!tools.some(tool => !spawnSync(tool, ['--version']).error)) return t.skip('Toolchain unavailable');
    const rBridge = createRBridge({ discoveryFile: '' });
    assert.equal(await runCode(language, source, rBridge), '42');
  });
}

test('rejects empty or unsupported blocks before running anything', async () => {
  await assert.rejects(runCode('python', ' '), /nonempty/);
  await assert.rejects(runCode('toString', 'test'), /Unsupported/);
});

test('R shows a final assignment and prints explicit output once', async t => {
  if (spawnSync('Rscript', ['--version']).error) return t.skip('Rscript unavailable');
  const bridge = createRBridge({ discoveryFile: '' });
  assert.equal(await runCode('r', 'y <- 6\nanswer <- y * 7', bridge), '[1] 42');
  assert.equal(await runCode('r', 'print(42)', bridge), '[1] 42');
});
