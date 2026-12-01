const RAW = { linux: 'image/png', win32: 'PNG', darwin: 'public.png' };
export const MAX_PNG = 64 * 1024 * 1024;
const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const rawFormat = (platform) => `electron application/osclipboard;format="${RAW[platform] || 'image/png'}"`;

export function pngClipboard({ clipboard, ClipboardItem, platform = process.platform, env = process.env, run, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  async function waylandHas(bytes) {
    for (let i = 0; i < 3; i++) {
      const got = await run('wl-paste', ['--no-newline', '--type', 'image/png']).catch(() => null);
      if (!got) return null;
      if (got.code === 0 && Buffer.compare(got.stdout, bytes) === 0) return true;
      await wait(80);
    }
    return false;
  }
  return {
    async write(bytes, text) {
      if (!(bytes instanceof Uint8Array) || bytes.length > MAX_PNG || !SIGNATURE.every((b, i) => bytes[i] === b)) throw Error('Not a PNG.');
      const png = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const entries = { [rawFormat(platform)]: new Blob([png], { type: 'image/png' }) };
      if (typeof text === 'string' && text) entries['text/plain'] = text.slice(0, 1000);
      await clipboard.write([new ClipboardItem(entries)]);
      if (platform !== 'linux' || !env.WAYLAND_DISPLAY) return 'electron';
      if ((await waylandHas(png)) !== false) return 'electron';
      const put = await run('wl-copy', ['--type', 'image/png'], png).catch(() => null);
      if (put?.code !== 0) throw Error('Could not put the picture on the clipboard.');
      return 'wl-copy';
    },
  };
}

export function processRunner(spawn) {
  return (cmd, args, input) => new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: [input ? 'pipe' : 'ignore', input ? 'ignore' : 'pipe', 'ignore'] });
    const out = [];
    const timer = setTimeout(() => child.kill(), 5000);
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.stdout?.on('data', (d) => out.push(d));
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout: Buffer.concat(out) }); });
    if (input) child.stdin.end(input);
  });
}
