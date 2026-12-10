
export const HTML_DOCUMENTS_INHERIT_POLICY = true;

const sources = {
  'default-src': [
    ["'self'", 'the app loads its own files only, unless a directive below says otherwise'],
  ],
  'script-src': [
    ["'self'", 'app.js and its modules, vendor/ (pdf.js, Tesseract, Transformers, KaTeX, MathLive, TinyMDE, Mammoth, SheetJS, Yjs), pkg/ (the engine)'],
    ["'wasm-unsafe-eval'", 'WebAssembly: the engine (pkg/), Tesseract, ONNX Runtime (speech), pdf.js image decoders, WebLLM'],
    ['blob:', 'WebLLM (local-ai.js): downloaded from jsDelivr with fetch, run only if its SHA-256 is the pinned one, then imported from a blob: URL by the page and by local-ai-worker.js'],
    ['https://accounts.google.com/gsi/client', 'Google sign-in for Drive in a browser (drive-auth.js adds this one script)'],
    ['http://127.0.0.1:*', 'Local Euro-Office DocumentServer api.js (office-view.js, desktop loopback only)'],
  ],
  'style-src': [
    ["'self'", 'style.css, vendor/katex/katex.min.css, vendor/tinymde/tiny-mde.min.css'],
    ["'unsafe-inline'", 'the <style> block of tabs.html, style="…" attributes, <style> elements added by MathLive and pdf.js, KaTeX output, and HTML documents'],
    ['data:', 'HTML documents with an embedded stylesheet (the srcdoc frame inherits this policy)'],
    ['blob:', 'HTML documents, as above'],
    ['https://accounts.google.com/gsi/style', 'Google sign-in, if it shows its own interface'],
  ],
  'img-src': [
    ["'self'", "the app's own icons"],
    ['data:', 'page previews, crops and pasted pictures as data: URLs; pictures embedded in documents'],
    ['blob:', 'page images, covers, Drive thumbnails (fetched, then shown from a blob)'],
    ['https:', 'pictures in Markdown documents may come from any https address (rich-text.js keeps https: sources); Internet Archive covers (archive.org/services/img/…)'],
  ],
  'media-src': [
    ["'self'", 'none today; costs nothing'],
    ['blob:', 'recordings and audio attached to a note (audio.js)'],
    ['data:', 'HTML documents with embedded audio or video'],
    ['https://cdn.jsdelivr.net', 'Chinese pronunciation (chinese/speech.js): a recording per syllable and tone, streamed when 🔊 is pressed'],
    ['https://translate.google.com', 'Chinese pronunciation: online text-to-speech of a word or sentence, streamed when 🔊 is pressed'],
    ['https://dict.youdao.com', 'Chinese pronunciation: second online text-to-speech, when the first fails'],
  ],
  'font-src': [
    ["'self'", 'vendor/katex/fonts (KaTeX and MathLive)'],
    ['data:', 'fonts embedded in PDFs (pdf.js) and in HTML documents'],
    ['blob:', 'fonts pdf.js loads from a blob: URL'],
  ],
  'connect-src': [
    ["'self'", "the app's own files (fetch), precache.json, site.json, the Android app's /incoming/… files"],
    ['https:', 'Google Drive, Internet Archive, jsDelivr (WebLLM, Tesseract language data, word lists), raw.githubusercontent.com, Hugging Face and its storage hosts, api.github.com: see `inventory`'],
    ['wss:', 'a sharing session over the internet (wss://<name>.trycloudflare.com)'],
    ['ws:', 'a sharing session on the local network (ws://<lan address>:41237, ws://127.0.0.1:41237 for the host)'],
    ['http://127.0.0.1:*', 'Local Euro-Office DocumentServer on desktop loopback (office-view.js)'],
    ['data:', 'fetch(dataUrl) turns pasted pictures into bytes (chat.js, quiz.js, study.js, explain.js, app.js)'],
    ['blob:', 'fetch(blobUrl) reads audio and images back (app.js)'],
  ],
  'worker-src': [
    ["'self'", 'worker.js (engine), transcript-worker.js, local-ai-worker.js, raster-encoder.js, vendor/pdfjs/build/pdf.worker.mjs, vendor/tesseract/worker.min.js, sw.js'],
    ['blob:', 'ONNX Runtime may start its threads from a blob: URL inside transcript-worker.js'],
  ],
  'frame-src': [
    ["'self'", 'tabs.html shows the reader in one frame per tab (tab-host.js). The HTML document frame is srcdoc, which frame-src does not govern; <webview> on the desktop is not a frame of this page'],
    ['blob:', 'a PDF opened beside the chart editor while filling in an exercise (chart-editor.js)'],
    ['https://accounts.google.com/gsi/', 'Google sign-in, if it shows its own interface'],
    ['http://127.0.0.1:*', 'Local Euro-Office DocumentServer editor iframe on desktop loopback (office-view.js)'],
  ],
  'object-src': [["'none'", 'no plugins, <object> or <embed> anywhere']],
  'base-uri': [["'none'", 'no page has a <base>; an injected one would redirect every relative address']],
};

const inheritedByHtmlDocuments = [
  ["'unsafe-inline'", 'HTML documents (html-view.js): inline <script> and on…= handlers inside the srcdoc frame, which inherits this policy'],
  ["'unsafe-eval'", 'HTML documents (html-view.js): their own policy allows eval, and this one is applied on top'],
];

const build = (inherit) => Object.fromEntries(Object.entries(sources).map(([name, list]) => [
  name, [...list, ...(inherit && name === 'script-src' ? inheritedByHtmlDocuments : [])].map(([source]) => source),
]));
const text = (policy) => Object.entries(policy).map(([name, list]) => `${name} ${list.join(' ')}`).join('; ');

export const policy = build(HTML_DOCUMENTS_INHERIT_POLICY);
export const header = text(policy);
export const strictPolicy = build(false);
export const strictHeader = text(strictPolicy);
export const reasons = Object.fromEntries(Object.entries(sources).map(([name, list]) => [
  name, Object.fromEntries([...list, ...(name === 'script-src' ? inheritedByHtmlDocuments : [])]),
]));
export const frameAncestors = "frame-ancestors 'self'";
export const metaTag = `<meta http-equiv="Content-Security-Policy" content="${header}" />`;

export const inventory = [
  { url: 'https://accounts.google.com/gsi/client', directive: 'script-src', feature: 'Google sign-in in a browser (drive-auth.js)' },
  { url: 'https://accounts.google.com/gsi/style', directive: 'style-src', feature: 'Google sign-in, if it shows its own interface (loaded by the sign-in script)', literal: false },
  { url: 'https://accounts.google.com/gsi/button', directive: 'frame-src', feature: 'Google sign-in, if it shows its own interface (loaded by the sign-in script)', literal: false },
  { url: 'https://www.googleapis.com/drive/v3/', directive: 'connect-src', feature: 'Google Drive listing and download (drive-client.js)' },
  { url: 'https://www.googleapis.com/upload/drive/v3/files', directive: 'connect-src', feature: 'Creating and updating files in Google Drive (drive-client.js)' },
  { url: 'https://lh3.googleusercontent.com/', directive: 'connect-src', feature: 'Drive thumbnails: thumbnailLink is fetched and redirects are followed (drive-client.js)', literal: false },
  { url: 'https://lh3.googleusercontent.com/', directive: 'img-src', feature: 'Direct display of public Drive thumbnails when cross-origin fetch is unavailable (drive-client.js)', literal: false },
  { url: 'https://api.dropboxapi.com/2/', directive: 'connect-src', feature: 'Dropbox listing, search and metadata (dropbox-client.js)' },
  { url: 'https://content.dropboxapi.com/2/', directive: 'connect-src', feature: 'Dropbox downloads, byte ranges and thumbnails (dropbox-client.js)' },
  { url: 'https://api.dropboxapi.com/oauth2/token', directive: 'connect-src', feature: 'Dropbox OAuth code exchange and token refresh (dropbox-auth.js)' },
  { url: 'https://archive.org/metadata/', directive: 'connect-src', feature: 'Internet Archive item listing (archive-client.js)' },
  { url: 'https://archive.org/cors/', directive: 'connect-src', feature: 'Internet Archive download in a browser (archive-client.js)' },
  { url: 'https://archive.org/download/', directive: 'connect-src', feature: 'Internet Archive download (archive-client.js)' },
  { url: 'https://ia800100.us.archive.org/', directive: 'connect-src', feature: 'Internet Archive download: where archive.org redirects to', literal: false },
  { url: 'https://archive.org/services/img/', directive: 'img-src', feature: 'Internet Archive covers (archive-browser.js)' },
  { url: 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@', directive: 'connect-src', feature: 'WebLLM, fetched and hash-checked before it runs (local-ai.js)' },
  { url: 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/', directive: 'connect-src', feature: 'Chinese stroke order of characters outside the bundled 3 000, hash-checked (chinese/strokes.js)' },
  { url: 'https://cdn.jsdelivr.net/npm/', directive: 'connect-src', feature: 'Word lists for text recognition (ocr-dictionary.js)' },
  { url: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/', directive: 'connect-src', feature: 'Tesseract language data, fetched by its worker (vendor/tesseract/worker.min.js)', literal: false },
  { url: 'https://cdn.jsdelivr.net/gh/davinfifield/mp3-chinese-pinyin-sound@master/mp3/', directive: 'media-src', feature: 'Chinese pronunciation: a recording per syllable and tone, streamed on 🔊 (chinese/speech.js)' },
  { url: 'https://translate.google.com/translate_tts', directive: 'media-src', feature: 'Chinese pronunciation: online text-to-speech, streamed on 🔊 (chinese/speech.js)' },
  { url: 'https://dict.youdao.com/dictvoice', directive: 'media-src', feature: 'Chinese pronunciation: second online text-to-speech (chinese/speech.js)' },
  { url: 'https://translate.googleapis.com/translate_a/single', directive: 'connect-src', feature: 'Translating selected Chinese and Spanish meanings (chinese/translate.js), when Translate or ES is pressed' },
  { url: 'https://api.mymemory.translated.net/get', directive: 'connect-src', feature: 'Translating selected Chinese when the first service does not answer (chinese/translate.js)' },
  { url: 'https://raw.githubusercontent.com/drkameleon/complete-hsk-vocabulary/', directive: 'connect-src', feature: 'Chinese dictionary expansions by HSK level, SHA-256 pinned (chinese/packs.js)' },
  { url: 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/', directive: 'connect-src', feature: 'Word frequencies for text recognition (ocr-dictionary.js)' },
  { url: 'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/', directive: 'connect-src', feature: 'WebLLM model code (WebAssembly), fetched by WebLLM', literal: false },
  { url: 'https://raw.githubusercontent.com/', directive: 'connect-src', feature: 'GitHub auto-chunked shared note manifests and chunks (chunked-note.js)' },
  { url: 'https://huggingface.co/', directive: 'connect-src', feature: 'Whisper models (Transformers.js in transcript-worker.js) and WebLLM model weights', literal: false },
  { url: 'https://cas-bridge.xethub.hf.co/', directive: 'connect-src', feature: 'Hugging Face storage: where huggingface.co redirects to (also cdn-lfs*.huggingface.co, cdn-lfs*.hf.co)', literal: false },
  { url: 'https://api.github.com/repos/', directive: 'connect-src', feature: 'Update check in the Android app (android-updates.js); the desktop app checks from its main process' },
  { url: 'https://github.com/', directive: 'connect-src', feature: 'GitHub Releases Atom/assets fallback when api.github.com is rate-limited (android-updates.js)' },
  { url: 'ws://192.168.1.20:41237/', directive: 'connect-src', feature: 'Sharing on the local network (sync.js)', literal: false },
  { url: 'ws://127.0.0.1:41237/', directive: 'connect-src', feature: "Sharing: the host's own reader (sync.js)", literal: false },
  { url: 'http://127.0.0.1:41239', directive: 'connect-src', feature: 'Local Companion discovery and requests (agent-bridge-client.js)' },
  { url: 'wss://example.trycloudflare.com/', directive: 'connect-src', feature: 'Sharing over the internet (sync.js)', literal: false },
];

export function allows(list, url, self = 'https://example.github.io') {
  const target = new URL(url, self.endsWith('/') ? self : self + '/');
  const sameOrigin = (a, b) => a.protocol === b.protocol && a.host === b.host;
  return list.some((source) => {
    if (source === "'none'" || (source.startsWith("'") && source !== "'self'")) return false;
    if (source === "'self'") {
      const own = new URL(self);
      return sameOrigin(own, target) || (own.host === target.host && { 'http:': 'ws:', 'https:': 'wss:' }[own.protocol] === target.protocol);
    }
    if (/^[a-z][a-z\d+.-]*:$/i.test(source)) return target.protocol === source.toLowerCase();
    const anyPort = source.endsWith(':*');
    let allowed;
    try { allowed = new URL((anyPort ? source.slice(0, -2) : source).replace('://*.', '://wildcard.')); } catch { return false; }
    if (allowed.protocol !== target.protocol || (!anyPort && allowed.port !== target.port)) return false;
    const wild = source.includes('://*.');
    const host = wild ? allowed.hostname.slice('wildcard'.length) : allowed.hostname;
    if (wild ? !target.hostname.endsWith(host) : target.hostname !== host) return false;
    if (allowed.pathname === '/' && !/^[^/]+:\/\/[^/]+\//.test(source)) return true;
    return allowed.pathname.endsWith('/') ? target.pathname.startsWith(allowed.pathname) : target.pathname === allowed.pathname;
  });
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) console.log(metaTag);
