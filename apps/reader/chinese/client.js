import { userDict, joinChoices } from './user-dict.js';
import { packManager } from './packs.js';

let instance = null;
export function chinese() { return (instance ||= createClient()); }

function defaultWorker() {
  const url = new URL('./engine-worker.js', import.meta.url);
  if (typeof SharedWorker === 'function') {
    try {
      const shared = new SharedWorker(url, { type: 'module', name: 'notecomplete-chinese-engine' });
      const port = shared.port;
      port.start?.();
      return {
        postMessage: (msg, transfer) => port.postMessage(msg, transfer),
        set onmessage(fn) { port.onmessage = fn; },
        get onmessage() { return port.onmessage; },
        set onerror(fn) { shared.onerror = fn; port.onmessageerror = fn; },
        get onerror() { return shared.onerror; },
        terminate() { port.close?.(); },
      };
    } catch {
      // Fall back to a dedicated Worker when SharedWorker is unavailable or blocked.
    }
  }
  return new Worker(url, { type: 'module' });
}

export function createClient({
  createWorker = defaultWorker,
  dict = userDict(), packs = null,
} = {}) {
  let worker = null, started = null, next = 0, latest = 0;
  const waiting = new Map();
  const call = async (op, ...args) => {
    start();
    await started;
    return post(op, args);
  };
  const post = (op, args) => new Promise((resolve, reject) => {
    const id = ++next;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, op, args });
  });
  function start() {
    if (worker) return;
    worker = createWorker();
    worker.onmessage = ({ data }) => {
      const w = waiting.get(data.id);
      if (!w) return;
      waiting.delete(data.id);
      if ('error' in data) w.reject(new Error(data.error)); else w.resolve(data.result);
    };
    worker.onerror = e => {
      e?.preventDefault?.();
      const error = new Error(e?.message || 'The Chinese dictionary stopped');
      for (const w of waiting.values()) w.reject(error);
      waiting.clear();
      worker?.terminate?.();
      worker = null;
    };
    started = Promise.all([dict.all().catch(() => null), pm.installedWords().catch(() => [])]).then(([user, words]) => {
      if (user) post('user', [user]).catch(() => {});
      if (words.length) post('expansions', [words]).catch(() => {});
    });
  }
  const pm = packs || packManager({ core: () => call('info') });
  const refreshExpansions = async () => { if (worker) await post('expansions', [await pm.installedWords()]); };
  const refreshUser = async () => { if (worker) await post('user', [await dict.all()]); };

  return {
    async candidates(input, opts = {}) {
      const n = ++latest;
      const result = await call('candidates', input, opts);
      return n === latest ? result : null;
    },
    async choose(input, item, script) {
      if (!item?.text || !item.pinyin) return;
      const row = await dict.choose(item, script);
      if (worker) await post('learn', [row]);
    },
    async chooseSequence(parts, script) {
      const joined = joinChoices(parts || []);
      if (!joined) return;
      const row = await dict.choose(joined, script, { word: true });
      if (worker) await post('learn', [row]);
    },
    async addWord(hanzi, pinyin, gloss = '') { const row = await dict.addWord(hanzi, pinyin, gloss); await refreshUser(); return row; },
    favorites: () => dict.listWords(),
    isFavorite: (hanzi, pinyin = '') => dict.findWord(hanzi, pinyin).then(Boolean),
    async toggleFavorite(hanzi, pinyin = '', gloss = '') { const res = await dict.toggleWord(hanzi, pinyin, gloss); await refreshUser(); return res; },
    async removeFavorite(key) { await dict.removeWord(key); await refreshUser(); },
    annotate: (text, opts = {}) => call('annotate', text, opts),
    lookup: (text, opts = {}) => call('lookup', text, opts),
    convert: (text, direction) => call('convert', text, direction),
    convertParts: (text, direction) => call('convertParts', text, direction),
    packs: () => pm.packs(),
    async installPack(id, onProgress) { await pm.installPack(id, onProgress); await refreshExpansions(); },
    async installLocalPack(name, text) { const row = await pm.installLocalPack(name, text); await refreshExpansions(); return row; },
    async removePack(id) { await pm.removePack(id); await refreshExpansions(); },
    exportUser: () => dict.export(),
    async importUser(data) { await dict.import(data); await refreshUser(); },
  };
}
