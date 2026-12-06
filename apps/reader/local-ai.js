import { jobChip } from './jobs.js';

export const LOCAL_ID = 'webllm';
export const LOCAL_LABEL = 'In this app (WebLLM)';
export const WEBLLM_VERSION = '0.2.87';
export const WEBLLM_URL = `https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@${WEBLLM_VERSION}/lib/index.js`;
export const WEBLLM_SHA256 = '3bff4c55cd2f0200711517341babcebe7a91a8ef85b983420439fcf26835a674';
const LIBRARY_CACHE = 'notecomplete-webllm';
const MODEL_CACHES = ['webllm/model', 'webllm/config', 'webllm/wasm'];
const DOWNLOADED_KEY = 'notecomplete-local-models';

export const CATALOGUE = [
  { id: 'qwen3-1.7b', label: 'Qwen3 1.7B', f16: 'Qwen3-1.7B-q4f16_1-MLC', f32: 'Qwen3-1.7B-q4f32_1-MLC', download: 1.0, memory: 2.0, thinking: true },
  { id: 'qwen3-0.6b', label: 'Qwen3 0.6B (fastest)', f16: 'Qwen3-0.6B-q4f16_1-MLC', f32: 'Qwen3-0.6B-q4f32_1-MLC', download: 0.3, memory: 1.4, thinking: true },
  { id: 'llama-3.2-1b', label: 'Llama 3.2 1B', f16: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', f32: 'Llama-3.2-1B-Instruct-q4f32_1-MLC', download: 0.7, memory: 0.9 },
  { id: 'llama-3.2-3b', label: 'Llama 3.2 3B', f16: 'Llama-3.2-3B-Instruct-q4f16_1-MLC', f32: 'Llama-3.2-3B-Instruct-q4f32_1-MLC', download: 1.8, memory: 2.3 },
  { id: 'qwen3-4b', label: 'Qwen3 4B (best, slower)', f16: 'Qwen3-4B-q4f16_1-MLC', f32: 'Qwen3-4B-q4f32_1-MLC', download: 2.3, memory: 3.4, thinking: true },
  { id: 'phi-3.5-vision', label: 'Phi 3.5 Vision', f16: 'Phi-3.5-vision-instruct-q4f16_1-MLC-6k', f32: 'Phi-3.5-vision-instruct-q4f32_1-MLC-6k', download: 2.8, memory: 5.3, vision: true, context: 6144 },
];
export const DEFAULT_MODEL = 'qwen3-1.7b';
const IOS_DEFAULT_MODEL = 'qwen3-0.6b';
const OPFS_ROOT_DIR = 'tvmjs-opfs-store';

export function isIOSDevice(nav = globalThis.navigator) {
  const ua = String(nav?.userAgent || '');
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && Number(nav?.maxTouchPoints) > 1;
}

export function isAppleWebKit(nav = globalThis.navigator) {
  if (isIOSDevice(nav)) return true;
  const ua = String(nav?.userAgent || '');
  return /AppleWebKit/i.test(ua) && !/Chrome|CriOS|Edg|EdgiOS|FxiOS|Firefox|Android/i.test(ua);
}

export function defaultModelId(nav = globalThis.navigator) {
  return isIOSDevice(nav) ? IOS_DEFAULT_MODEL : DEFAULT_MODEL;
}

export function cacheBackendCandidates({
  nav = globalThis.navigator,
  fileHandle = globalThis.FileSystemFileHandle,
} = {}) {
  const hasOpfs = typeof nav?.storage?.getDirectory === 'function'
    && typeof fileHandle?.prototype?.createWritable === 'function';
  if (isAppleWebKit(nav)) {
    return hasOpfs ? ['opfs', 'indexeddb'] : ['indexeddb'];
  }
  return hasOpfs ? ['cache', 'opfs', 'indexeddb'] : ['cache', 'indexeddb'];
}
export const CUSTOM_RECORDS = [
  { base: 'Phi-3.5-vision-instruct-q4f16_1-MLC', id: 'Phi-3.5-vision-instruct-q4f16_1-MLC-6k', context: 6144, extraMB: 800 },
  { base: 'Phi-3.5-vision-instruct-q4f32_1-MLC', id: 'Phi-3.5-vision-instruct-q4f32_1-MLC-6k', context: 6144, extraMB: 800 },
];
export function appModelList(prebuilt = []) {
  const ours = CUSTOM_RECORDS.flatMap(c => {
    const record = prebuilt.find(r => r.model_id === c.base);
    if (!record || (c.lib && !record.model_lib.includes(c.lib[0]))) return [];
    return [{ ...record, model_id: c.id, model_lib: c.lib ? record.model_lib.replace(c.lib[0], c.lib[1]) : record.model_lib, overrides: { ...record.overrides, context_window_size: c.context }, vram_required_MB: (record.vram_required_MB || 0) + c.extraMB }];
  });
  return [...ours, ...prebuilt.filter(r => !ours.some(o => o.model_id === r.model_id))];
}
export const CONTEXT_TOKENS = 4096;
const CHARS_PER_TOKEN = 3;
const ANSWER_TOKENS = { json: 1536, text: 1024 };
const STOPPED = 'The AI request was stopped.';
export const NO_WEBGPU = 'This browser has WebGPU but found no graphics adapter it can use, so the AI in this app cannot run here. Try Chrome or Edge with up-to-date graphics drivers, or the desktop app with an AI tool.';


export function mergeProviders(native = [], local = null) {
  return [...(Array.isArray(native) ? native : []).filter(p => p?.id !== LOCAL_ID), ...(local ? [local] : [])];
}

export const localEntry = () => ({ id: LOCAL_ID, label: LOCAL_LABEL, available: true, contextTokens: CONTEXT_TOKENS });

export function modelList(downloaded = new Set(), f16 = true) {
  return CATALOGUE.map(m => {
    const have = downloaded.has(f16 ? m.f16 : m.f32) || downloaded.has(m.f16) || downloaded.has(m.f32);
    return { id: m.id, label: `${m.label} · ${m.vision ? 'reads pages' : 'text only'} · ${have ? 'downloaded' : `${m.download} GB download`}` };
  });
}

export function resolveModel(choice, { f16 = true, list = [], fallback = DEFAULT_MODEL } = {}) {
  const wanted = String(choice || '').trim() || fallback;
  const entry = CATALOGUE.find(m => m.id === wanted || m.f16 === wanted || m.f32 === wanted);
  const id = entry ? (f16 ? entry.f16 : entry.f32) : wanted;
  const record = list.find(r => r.model_id === id);
  if (!entry && (!record || record.model_type === 1)) throw Error(`"${wanted}" is not a model the AI in this app offers. Choose one from the list, or type a model id from WebLLM's prebuilt list.`);
  if (!entry && !f16 && record.required_features?.includes('shader-f16')) throw Error(`${wanted} needs half-precision shaders (shader-f16), which this GPU does not offer. Choose a q4f32 model.`);
  return {
    id,
    label: entry?.label.replace(/ \(.*\)$/, '') || id,
    thinking: entry ? !!entry.thinking : /qwen3/i.test(id),
    vision: entry ? !!entry.vision : record?.model_type === 2,
    context: Number(record?.overrides?.context_window_size) || CONTEXT_TOKENS,
  };
}
export function capabilitiesOf(choice, fallback = DEFAULT_MODEL) {
  const wanted = String(choice || '').trim() || fallback;
  const entry = CATALOGUE.find(m => m.id === wanted || m.f16 === wanted || m.f32 === wanted);
  return entry ? { vision: !!entry.vision, contextTokens: entry.context || CONTEXT_TOKENS } : { vision: /vision/i.test(wanted), contextTokens: CONTEXT_TOKENS };
}

export function visionSize(width, height) {
  const ratio = width / height;
  let scale = 1;
  while (scale * Math.ceil(scale / ratio) <= 16) scale++;
  scale--;
  const w = scale * 336;
  return [w, Math.floor(w / ratio)];
}
export function visionTokens(width, height) {
  const [w, h] = visionSize(width, height), rows = Math.ceil(h / 336), cols = w / 336;
  return rows * 12 * (cols * 12 + 1) + 1 + 12 * 13;
}
export function imageLayout(width, height) {
  const [w] = visionSize(width, height), s = Math.min(1, w / width);
  const r = v => Math.max(1, Math.round(v * s));
  return { width: r(width), height: r(height) };
}

export function wantsJson(request) {
  return !!request?.schema || /reply with only (this )?json/i.test(String(request?.prompt || ''));
}
export const ANY_OBJECT = '{"type":"object"}';
export function responseFormat(request) {
  if (request?.schema && typeof request.schema === 'object') return { type: 'json_object', schema: JSON.stringify(request.schema) };
  return wantsJson(request) ? { type: 'json_object', schema: ANY_OBJECT } : undefined;
}

export function promptBudget(context = CONTEXT_TOKENS, json = false) {
  return Math.max(1200, (context - ANSWER_TOKENS[json ? 'json' : 'text'] - 200) * CHARS_PER_TOKEN);
}

export function fitPrompt(prompt, limit) {
  const text = String(prompt);
  if (text.length <= limit) return { text, cut: 0 };
  const room = Math.max(200, limit - 170);
  let head = Math.floor(room * 0.4), tail = room - head;
  const at = (s, from, to) => { const i = Math.max(s.lastIndexOf('\n', to), s.lastIndexOf(' ', to)); return i > from ? i : to; };
  head = at(text, head - 200, head);
  const start = text.length - tail, next = text.slice(start, start + 200).search(/[\n ]/);
  tail = next >= 0 ? tail - next : tail;
  const cut = text.length - head - tail;
  return { text: `${text.slice(0, head)}\n\n[… ${cut} characters of the notes were left out: the model in this app reads about ${limit} characters at a time]\n\n${text.slice(text.length - tail).replace(/^[\n ]+/, '')}`, cut };
}

export function requestToMessages(request, { context = CONTEXT_TOKENS, scale = 1, vision = false, image = null } = {}) {
  const images = Array.isArray(request?.images) ? request.images.length : 0;
  const json = wantsJson(request);
  const asked = Number(request?.maxTokens) > 0 ? Math.floor(Number(request.maxTokens)) : ANSWER_TOKENS[json ? 'json' : 'text'];
  let answer = Math.min(asked, Math.floor(context / 2)), room = context - 200, lead = '';
  const seen = vision && image;
  if (seen) {
    room -= visionTokens(image.width, image.height);
    if (images > 1) lead = `(Only the first image is attached; ${images - 1} other${images > 2 ? 's were' : ' was'} left out.)\n\n`;
    if ((room - answer) * CHARS_PER_TOKEN < 600) answer = Math.max(256, room - 200);
  } else if (images) {
    lead = `(You cannot see images: ${images === 1 ? 'the attached image was' : `the ${images} attached images were`} left out. Use only the text given here; where it says to read an image, rely on the extracted text.)\n\n`;
  }
  const budget = Math.max(600, (room - answer) * CHARS_PER_TOKEN);
  const { text, cut } = fitPrompt(String(request?.prompt || ''), Math.floor(budget * scale) - lead.length);
  const content = seen ? [{ type: 'image_url', image_url: { url: image.url } }, { type: 'text', text: lead + text }] : lead + text;
  return { messages: [{ role: 'user', content }], json, cut, maxTokens: answer };
}

export function visibleText(full) {
  return String(full).replace(/<think>[\s\S]*?<\/think>\s*/g, '').replace(/<think>[\s\S]*$/, '').replace(/^\s+/, '');
}
export function nextDelta(sent, full) {
  const visible = visibleText(full);
  return visible.startsWith(sent) ? { delta: visible.slice(sent.length), sent: visible } : { delta: '', sent };
}

export function phaseOf(report = {}) {
  const text = String(report.text || ''), pct = Math.round((Number(report.progress) || 0) * 100);
  const mb = text.match(/(\d+)\s*MB (fetched|loaded)/);
  if (/fetch/i.test(text) && !/finish/i.test(text)) return `downloading ${pct}%${mb ? ` · ${(Number(mb[1]) / 1000).toFixed(1)} GB` : ''}`;
  if (/loading model from cache/i.test(text)) return `loading ${pct}%`;
  if (/shader|gpu/i.test(text)) return 'preparing the GPU';
  return pct ? `loading ${pct}%` : 'starting';
}

export function friendlyError(error) {
  const name = String(error?.name || ''), message = String(error?.message || error || '');
  const combined = `${name} ${message}`;
  if (message === STOPPED) return error;
  if (/DeviceLost|out of memory|OOM|worker stopped|crashed|maxBufferSize|maxStorageBufferBindingSize/i.test(combined)) {
    return Error('The GPU ran out of memory for this model. Close other tabs or choose a smaller model (such as Qwen3 0.6B).');
  }
  if (/ShaderF16/i.test(name)) return Error('This GPU cannot run half-precision models. Choose another model.');
  if (/WebGPUNot/i.test(name)) return Error(NO_WEBGPU);
  if (/NonVLM/i.test(name)) return Error('This model cannot read images. Choose Phi 3.5 Vision, or tick One page at a time so images are left out.');
  if (/QuotaExceeded|quota|NoModificationAllowed|SecurityError|InvalidStateError|OPFSStore|Database error|database/i.test(combined)) {
    return Error('Not enough browser storage for this model (or Private Browsing is blocking offline storage). Free space, use a normal tab, or choose Qwen3 0.6B (0.3 GB).');
  }
  if (/Failed to fetch|Load failed|NetworkError|network|Cannot fetch|Unable to fetch|Failed to store/i.test(message)) {
    return Error('Could not download the model. Check the connection and try again; what was already downloaded is kept.');
  }
  return Error(`The AI in this app failed: ${message.slice(0, 300) || 'unknown error'}`);
}

export function shouldFallbackCacheBackend(error) {
  const text = `${error?.name || ''} ${error?.message || error || ''}`;
  return /QuotaExceeded|quota|Cache\.add|OPFSStore|createWritable|createSyncAccessHandle|Database error|database|SecurityError|NoModificationAllowed|InvalidStateError|Load failed|Failed to fetch|Cannot fetch|Unable to fetch|Failed to store/i.test(text);
}


async function sha256(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function loadWebLLM({ fetchImpl = globalThis.fetch, cacheStorage = globalThis.caches } = {}) {
  const cache = await cacheStorage?.open(LIBRARY_CACHE).catch(() => null);
  let bytes = null;
  const kept = await cache?.match(WEBLLM_URL).catch(() => null);
  if (kept) {
    bytes = new Uint8Array(await kept.arrayBuffer());
    if (await sha256(bytes) !== WEBLLM_SHA256) { bytes = null; await cache.delete(WEBLLM_URL).catch(() => {   }); }
  }
  if (!bytes) {
    const response = await fetchImpl(WEBLLM_URL, { mode: 'cors', credentials: 'omit' }).catch(() => null);
    if (!response?.ok) throw Error('Could not download the AI engine (WebLLM). Check the connection and try again.');
    bytes = new Uint8Array(await response.arrayBuffer());
    if (await sha256(bytes) !== WEBLLM_SHA256) throw Error('The downloaded AI engine is not the expected version, so it was not run.');
    await cache?.put(WEBLLM_URL, new Response(bytes, { headers: { 'content-type': 'text/javascript' } })).catch(() => {   });
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
  return { module: await import(  url), url, bytes };
}

export async function shrinkImage(image) {
  const bitmap = await createImageBitmap(new Blob([image.bytes], { type: image.type }));
  try {
    const { width, height } = imageLayout(bitmap.width, bitmap.height);
    const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = canvas.convertToBlob ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 }) : await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { url: `data:image/jpeg;base64,${btoa(binary)}`, width, height };
  } finally {
    bitmap.close?.();
  }
}

function startWorker(worker, lib, { throttleDownloads = false } = {}) {
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data?.notecomplete === 'ready') resolve();
      else if (data?.notecomplete === 'error') reject(Error(data.message || 'The AI worker failed to start.'));
    };
    worker.onerror = event => { event.preventDefault?.(); reject(Error(event.message || 'The AI worker failed to start.')); };
    worker.postMessage({
      notecomplete: 'load',
      url: lib.url,
      ...(lib.bytes ? { bytes: new Uint8Array(lib.bytes) } : {}),
      ...(throttleDownloads ? { throttleDownloads: true } : {}),
    });
  });
}

const readDownloaded = storage => { try { return new Set(JSON.parse(storage?.getItem(DOWNLOADED_KEY) || '[]')); } catch { return new Set(); } };
const writeDownloaded = (storage, set) => { try { storage?.setItem(DOWNLOADED_KEY, JSON.stringify([...set])); } catch {   } };

function chipProgress() {
  let chips = null;
  return {
    start(title, cancel) {
      chips ||= jobChip({ status: () => {} });
      return chips.start(title, { kind: 'local-model', cancel });
    },
  };
}

async function hasOpfsModelRoot(nav) {
  try {
    const root = await nav?.storage?.getDirectory?.();
    if (!root) return false;
    await root.getDirectoryHandle(OPFS_ROOT_DIR, { create: false });
    return true;
  } catch {
    return false;
  }
}

async function deleteIndexedDb(idbFactory, name) {
  if (typeof idbFactory?.deleteDatabase !== 'function') return;
  await new Promise((resolve) => {
    try {
      const req = idbFactory.deleteDatabase(name);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function createLocalRuntime({
  gpu = globalThis.navigator?.gpu,
  nav = globalThis.navigator,
  fileHandle = globalThis.FileSystemFileHandle,
  idbFactory = globalThis.indexedDB,
  loadLibrary = loadWebLLM,
  createWorker = () => new Worker(new URL('./local-ai-worker.js', import.meta.url), { type: 'module' }),
  progress = chipProgress(),
  storage = globalThis.localStorage,
  persist = () => globalThis.navigator?.storage?.persist?.().catch(() => false),
  prepareImage = shrinkImage,
  resolveBackends = () => cacheBackendCandidates({ nav, fileHandle }),
  idleMs = 3 * 60 * 1000,
} = {}) {
  let library = null, engine = null, worker = null, loaded = '', activeBackend = '', abort = null, probed = null, tail = Promise.resolve();
  const entries = new Set();
  const fallbackModel = defaultModelId(nav);
  const webKitMode = isAppleWebKit(nav);

  const probe = () => (probed ||= (async () => {
    const adapter = await gpu?.requestAdapter?.().catch(() => null);
    return { adapter: !!adapter, f16: !!adapter?.features?.has?.('shader-f16') };
  })());
  const getLibrary = () => (library ||= loadLibrary().catch(error => { library = null; throw error; }));
  const appConfigOf = (lib, backend) => ({
    ...lib.module.prebuiltAppConfig,
    model_list: appModelList(lib.module.prebuiltAppConfig?.model_list || []),
    ...(backend && backend !== 'cache' ? { cacheBackend: backend } : {}),
    ...(backend === 'opfs' ? { opfsAccessMode: 'auto' } : {}),
  });

  function teardown() {
    worker?.terminate();
    worker = engine = null;
    loaded = '';
    activeBackend = '';
  }
  function reset() {
    abort?.(Error(STOPPED));
    abort = null;
    teardown();
  }

  async function ensure(choice, gpuInfo) {
    let chip = null;
    const stopped = new Promise((_, reject) => { abort = reject; });
    stopped.catch(() => {   });
    const race = promise => Promise.race([promise, stopped]);
    try {
      if (!library) chip = progress.start('AI engine', () => cancel());
      chip?.set?.(0.02, 'downloading WebLLM');
      const lib = await race(getLibrary());
      const model = resolveModel(choice, { f16: gpuInfo.f16, list: appConfigOf(lib).model_list, fallback: fallbackModel });
      if (engine && loaded === model.id) return model;
      if (engine) teardown();
      const downloaded = readDownloaded(storage);
      if (!downloaded.has(model.id)) await persist();
      chip?.finish?.('');
      chip = progress.start(`AI model ${model.label}`, () => cancel());
      const backends = resolveBackends();
      let lastError = null;
      for (let i = 0; i < backends.length; i++) {
        const backend = backends[i];
        chip?.set?.(0.01, downloaded.has(model.id) ? 'loading' : i === 0 ? 'starting the download' : `retrying download (${backend})`);
        try {
          const w = createWorker();
          worker = w;
          await race(startWorker(w, lib, { throttleDownloads: webKitMode }));
          w.onerror = (event) => {
            event.preventDefault?.();
            const fail = Error(event?.message || 'The AI worker stopped (likely out of GPU memory).');
            abort?.(fail);
            teardown();
          };
          w.onmessageerror = () => {
            const fail = Error('The AI worker stopped responding.');
            abort?.(fail);
            teardown();
          };
          engine = new lib.module.WebWorkerMLCEngine(w, {
            appConfig: appConfigOf(lib, backend),
            initProgressCallback: report => chip?.set?.(Math.min(0.99, Number(report?.progress) || 0), phaseOf(report)),
          });
          await race(engine.reload(model.id));
          activeBackend = backend;
          lastError = null;
          break;
        } catch (error) {
          teardown();
          lastError = error;
          if (i + 1 < backends.length && shouldFallbackCacheBackend(error)) continue;
          throw error;
        }
      }
      if (lastError) throw lastError;
      loaded = model.id;
      downloaded.add(model.id);
      writeDownloaded(storage, downloaded);
      chip?.finish?.('');
      chip = null;
      return model;
    } catch (error) {
      chip?.fail?.('');
      if (!loaded) teardown();
      throw error;
    } finally {
      abort = null;
    }
  }

  async function execute(entry, request, onDelta) {
    const check = () => { if (entry.cancelled) throw Error(STOPPED); };
    check();
    if (typeof request?.prompt !== 'string' || !request.prompt.trim() || request.prompt.length > 400_000) throw Error('Empty or oversized request.');
    const gpuInfo = await probe();
    if (!gpuInfo.adapter) throw Error(NO_WEBGPU);
    entry.stage = 'loading';
    let model;
    try { model = await ensure(request.model, gpuInfo); } catch (error) { check(); throw friendlyError(error); }
    check();
    let image = null;
    const first = model.vision ? (request.images || []).find(i => /^image\/(jpeg|png|webp)$/.test(i?.type || '') && i.bytes) : null;
    if (first) {
      try { image = await prepareImage(first); } catch (error) { throw Error(`Could not prepare the page image: ${error.message}`); }
    }
    check();
    entry.stage = 'writing';
    for (let attempt = 0, scale = 1; ; attempt++, scale = 0.6) {
      const { messages, json, maxTokens } = requestToMessages(request, { context: model.context, scale, vision: model.vision, image });
      try {
        const format = responseFormat(request);
        const chunks = await engine.chat.completions.create({
          messages, stream: true, max_tokens: maxTokens, temperature: json ? 0.3 : 0.6,
          ...(format ? { response_format: format } : {}),
          ...(model.thinking ? { extra_body: { enable_thinking: false } } : {}),
        });
        let full = '', sent = '';
        for await (const chunk of chunks) {
          full += chunk?.choices?.[0]?.delta?.content || '';
          if (!onDelta) continue;
          const next = nextDelta(sent, full);
          sent = next.sent;
          if (next.delta) onDelta(next.delta);
        }
        check();
        const text = visibleText(full).trim();
        if (!text) throw Error('The model in this app returned no answer. Try again, or choose a larger model.');
        return { text };
      } catch (error) {
        check();
        if (!attempt && /ContextWindowSizeExceeded|exceed context window/i.test(`${error?.name} ${error?.message}`)) continue;
        throw /returned no answer/.test(error?.message) ? error : friendlyError(error);
      }
    }
  }

  let idle = 0;
  function run(request, onDelta = null) {
    clearTimeout(idle);
    const entry = { tag: String(request?.tag || ''), cancelled: false, stage: 'queued' };
    entries.add(entry);
    const job = tail.then(() => execute(entry, request, typeof onDelta === 'function' ? onDelta : null));
    tail = job.catch(() => {   });
    return job.finally(() => {
      entries.delete(entry);
      if (!entries.size && engine) { clearTimeout(idle); idle = setTimeout(() => { if (!entries.size) teardown(); }, idleMs); idle?.unref?.(); }
    });
  }
  function cancel(tag = '') {
    for (const entry of entries) if (!tag || entry.tag === tag) {
      entry.cancelled = true;
      if (entry.stage === 'loading') reset();
      if (entry.stage === 'writing') engine?.interruptGenerate?.();
    }
    if (!tag) abort?.(Error(STOPPED));
  }

  async function models() {
    const { f16 } = await probe();
    return modelList(readDownloaded(storage), f16);
  }

  async function downloadedModels() {
    const known = readDownloaded(storage);
    const hasCache = await globalThis.caches?.has?.(LIBRARY_CACHE).catch(() => false);
    const hasOpfs = await hasOpfsModelRoot(nav);
    if (!library && !hasCache && !hasOpfs && !known.size) return known;
    const lib = await getLibrary().catch(() => null);
    if (!lib?.module?.hasModelInCache) return known;
    const backends = activeBackend ? [activeBackend, ...resolveBackends().filter(b => b !== activeBackend)] : resolveBackends();
    const ids = new Set([...CATALOGUE.flatMap(m => [m.f16, m.f32]), ...known]);
    const found = new Set();
    for (const backend of backends) {
      const config = appConfigOf(lib, backend);
      for (const id of ids) {
        if (!found.has(id) && await lib.module.hasModelInCache(id, config).catch(() => false)) found.add(id);
      }
    }
    writeDownloaded(storage, found);
    return found;
  }
  async function remove(ids) {
    const lib = await getLibrary();
    if (ids.includes(loaded)) reset();
    const backends = new Set([...resolveBackends(), 'cache', 'opfs', 'indexeddb']);
    for (const backend of backends) {
      const config = appConfigOf(lib, backend);
      for (const id of ids) await lib.module.deleteModelAllInfoInCache(id, config).catch(() => {   });
    }
    const kept = readDownloaded(storage);
    for (const id of ids) kept.delete(id);
    writeDownloaded(storage, kept);
  }
  async function removeAll() {
    reset();
    for (const name of [...MODEL_CACHES, LIBRARY_CACHE]) await globalThis.caches?.delete(name).catch(() => {   });
    for (const name of MODEL_CACHES) await deleteIndexedDb(idbFactory, name);
    try {
      const root = await nav?.storage?.getDirectory?.();
      await root?.removeEntry?.(OPFS_ROOT_DIR, { recursive: true });
    } catch {   }
    writeDownloaded(storage, new Set());
  }

  return { probe, run, cancel, models, reset, capabilities: choice => capabilitiesOf(choice, fallbackModel), downloadedModels, remove, removeAll, manage: () => manageDialog({ downloadedModels, remove, removeAll }) };
}

async function manageDialog({ downloadedModels, remove, removeAll }) {
  const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
  const dialog = make('dialog', { className: 'ocr-dialog local-models' });
  dialog.setAttribute('aria-label', 'Models in this app');
  const usage = make('p', { className: 'muted', textContent: 'Checking storage…' });
  const table = make('table', { className: 'local-models-table' });
  const close = make('button', { type: 'button', className: 'primary', textContent: 'Close' });
  const all = make('button', { type: 'button', textContent: 'Delete everything' });
  dialog.append(
    make('h2', { textContent: 'Models in this app' }),
    make('p', { textContent: 'These models run on this device’s graphics card. Each is downloaded once and kept in this browser’s storage; what you ask never leaves the device.' }),
    table, usage,
    make('div', { className: 'ocr-actions' }, all, make('span', { className: 'spacer' }), close));
  close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  close.focus();
  async function draw() {
    let found = new Set();
    try { found = await downloadedModels(); } catch {   }
    const rows = CATALOGUE.map(m => {
      const ids = [m.f16, m.f32].filter(id => found.has(id));
      const button = make('button', { type: 'button', textContent: 'Delete', disabled: !ids.length });
      button.onclick = async () => { button.disabled = true; await remove(ids).catch(error => { usage.textContent = error.message; }); draw(); };
      return make('tr', {}, make('th', { textContent: m.label }), make('td', { textContent: `${m.download} GB` }), make('td', { textContent: ids.length ? 'Downloaded' : 'Not downloaded' }), make('td', {}, button));
    });
    for (const id of found) if (!CATALOGUE.some(m => m.f16 === id || m.f32 === id)) {
      const button = make('button', { type: 'button', textContent: 'Delete' });
      button.onclick = async () => { button.disabled = true; await remove([id]).catch(error => { usage.textContent = error.message; }); draw(); };
      rows.push(make('tr', {}, make('th', { textContent: id }), make('td'), make('td', { textContent: 'Downloaded' }), make('td', {}, button)));
    }
    table.replaceChildren(...rows);
    const estimate = await globalThis.navigator?.storage?.estimate?.().catch(() => null);
    usage.textContent = estimate?.usage ? `This site uses ${(estimate.usage / 1e9).toFixed(1)} GB of storage${estimate.quota ? ` of ${(estimate.quota / 1e9).toFixed(0)} GB available` : ''}.` : '';
  }
  all.onclick = async () => {
    if (!confirm('Delete every downloaded model? They download again when next used.')) return;
    all.disabled = true; await removeAll(); all.disabled = false; draw(); };
  draw();
}


import { sharedRemoteRuntime } from './agent-bridge-client.js';

export function withLocalAI(native = null, { gpu = globalThis.navigator?.gpu, nav = globalThis.navigator, runtime = null } = {}) {
  if (!gpu) return native || null;
  const local = runtime || createLocalRuntime({ gpu, nav });
  const fallback = defaultModelId(nav);
  const entry = async () => ((await local.probe()).adapter || !native ? localEntry() : null);
  return {
    async providers() {
      const [mine, theirs] = await Promise.all([entry(), native ? native.providers().catch(() => []) : []]);
      return mergeProviders(theirs, mine);
    },
    async models(provider, options) {
      if (provider === LOCAL_ID) return local.models();
      return native?.models ? native.models(provider, options) : [];
    },
    run(request, onDelta, onActivity) {
      if (request?.provider === LOCAL_ID) return local.run(request, onDelta);
      if (!native) return Promise.reject(Error('No AI tool is available here.'));
      if (typeof onDelta !== 'function') return native.run(request);
      return typeof onActivity === 'function' ? native.run(request, onDelta, onActivity) : native.run(request, onDelta);
    },
    cancel(tag) {
      native?.cancel?.(tag);
      local.cancel(typeof tag === 'string' ? tag : '');
    },
    t3Status: native?.t3Status ? () => native.t3Status() : null,
    t3Start: native?.t3Start ? () => native.t3Start() : null,
    t3Stop: native?.t3Stop ? () => native.t3Stop() : null,
    t3Install: native?.t3Install ? (opts, onProgress) => native.t3Install(opts, onProgress) : null,
    canManage: provider => provider === LOCAL_ID,
    manage: () => local.manage(),
    capabilities: (provider, model) => (provider === LOCAL_ID ? (local.capabilities ? local.capabilities(model) : capabilitiesOf(model, fallback)) : { vision: true, contextTokens: 0 }),
    smallByDefault: provider => provider === LOCAL_ID,
    defaultLabel: provider => (provider === LOCAL_ID ? `Default: ${CATALOGUE.find(m => m.id === fallback).label.replace(/ \(.*\)$/, '')}` : undefined),
  };
}

let shared;
export function sharedAI() {
  if (shared === undefined) {
    const remote = sharedRemoteRuntime();
    const native = globalThis.notecompleteAI || null;
    const composite = {
      async providers() {
        const [localList, remoteList] = await Promise.all([
          native?.providers ? native.providers().catch(() => []) : [],
          remote.connected ? remote.providers().catch(() => []) : [],
        ]);
        const seen = new Set(localList.map((p) => p.id));
        return [...localList, ...remoteList.filter((p) => !seen.has(p.id))];
      },
      async models(provider, options) {
        if (native?.models) {
          const m = await native.models(provider, options).catch(() => []);
          if (m.length) return m;
        }
        return remote.connected ? remote.models(provider, options) : [];
      },
      run(request, onDelta, onActivity) {
        if (native?.run) return native.run(request, onDelta, onActivity);
        if (remote.connected) return remote.run(request, onDelta, onActivity);
        return Promise.reject(Error('No AI tool is available here. Pair a Desktop AI Bridge or Android Companion in Setup Wizard.'));
      },
      cancel(tag) {
        native?.cancel?.(tag);
        remote.cancel(tag);
      },
      t3Status: native?.t3Status ? () => native.t3Status() : null,
      t3Start: native?.t3Start ? () => native.t3Start() : null,
      t3Stop: native?.t3Stop ? () => native.t3Stop() : null,
      t3Install: native?.t3Install ? (opts, onProgress) => native.t3Install(opts, onProgress) : null,
    };
    shared = withLocalAI(composite);
  }
  return shared;
}

