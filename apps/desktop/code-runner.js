import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const exec = promisify(execFile);
const tools = {
  python: process.platform === 'win32' ? ['py', 'python', 'python3'] : ['python3', 'python'],
  c: ['cc', 'gcc', 'clang'],
  cpp: ['c++', 'g++', 'clang++'],
  java: ['java'],
};

async function execute(commands, args, cwd) {
  for (const command of commands) {
    try {
      const job = exec(command, command === 'py' ? ['-3', ...args] : args, {
        cwd, timeout: 15000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024, windowsHide: true,
      });
      job.child.stdin.end();
      const { stdout, stderr } = await job;
      return [stdout, stderr].filter(Boolean).join('\n').trimEnd();
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      if (error.killed) throw Error(`${command} exceeded the execution limit.`);
      throw Error([error.stdout, error.stderr].filter(Boolean).join('\n').trim() || error.message);
    }
  }
  throw Error(`Install a system tool on PATH: ${commands.join(' or ')}.`);
}

export async function runCode(language, source, rBridge) {
  if (typeof source !== 'string' || !source.trim() || source.length > 400000) throw Error('Choose a nonempty code block under 400,001 characters.');
  if (language === 'r') {
    const rCode = `local({
  expressions <- parse(text = ${JSON.stringify(source)})
  scope <- parent.frame()
  for (i in seq_along(expressions)) {
    expr <- expressions[[i]]
    result <- withVisible(eval(expr, scope))
    if (result$visible || (i == length(expressions) && is.call(expr) &&
        is.symbol(expr[[1L]]) && as.character(expr[[1L]]) %in% c("<-", "=", "<<-"))) {
      print(result$value)
    }
  }
  invisible(NULL)
})`;
    const result = await rBridge.evalCode({ rCode });
    return [result.stdout, ...(result.warnings || [])].filter(Boolean).join('\n');
  }
  if (!Object.hasOwn(tools, language)) throw Error('Unsupported code language.');
  const cwd = await mkdtemp(path.join(tmpdir(), 'notecomplete-code-'));
  try {
    const extension = language === 'python' ? 'py' : language;
    const input = `Main.${extension}`;
    await writeFile(path.join(cwd, input), source);
    if (language === 'c' || language === 'cpp') {
      const binary = path.join(cwd, process.platform === 'win32' ? 'program.exe' : 'program');
      const warnings = await execute(tools[language], [input, '-o', binary], cwd);
      return [warnings, await execute([binary], [], cwd)].filter(Boolean).join('\n');
    }
    return await execute(tools[language], [input], cwd);
  } finally {
    await rm(cwd, { force: true, recursive: true });
  }
}
