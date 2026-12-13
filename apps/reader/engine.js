export const RECYCLE_BYTES = 32 * 1024 * 1024;

export class Engine {
  constructor({ create, startupRetries = 0, threshold = RECYCLE_BYTES, onReady = () => {}, onFatal = () => {}, onError = () => {} }) {
    Object.assign(this, { create, threshold, onReady, onFatal, onError });
    this.pending = new Map();
    this.request = 0;
    this.size = 0;
    this.spawn(startupRetries);
  }
  spawn(retries = 0, attempt = 0) {
    const worker = (this.worker = this.create(attempt));
    let started = false;
    // A reloading WebView can cancel an in-flight script or WASM fetch.
    // Only retry a pristine engine. Never replay a transferred buffer or
    // replace a running editor with an empty session.
    const retry = () => {
      if (!retries || started || this.request || this.size) return false;
      worker.terminate();
      this.spawn(retries - 1, attempt + 1);
      return true;
    };
    worker.onmessage = ({ data }) => {
      if (worker !== this.worker) return;
      if (data.ready) { started = true; return this.onReady(); }
      if (data.fatal) {
        if (!retry()) { this.rejectAll(data.fatal); this.onFatal(data.fatal); }
        return;
      }
      const p = this.pending.get(data.id);
      if (!p) return;
      this.pending.delete(data.id);
      data.error ? p.reject(Error(data.error)) : p.resolve(data.result);
    };
    worker.onerror = (event) => {
      if (worker !== this.worker) return;
      if (retry()) { event.preventDefault?.(); return; }
      const message = event.message || 'The document worker could not load. Please reload the reader.';
      this.rejectAll(message);
      this.onError(message);
    };
  }
  rejectAll(message) {
    for (const p of this.pending.values()) p.reject(Error(message));
    this.pending.clear();
  }
  call(message, transfer = []) {
    return new Promise((resolve, reject) => {
      const id = ++this.request;
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, ...message }, transfer);
    });
  }
  opened(bytes) { this.size = bytes; }
  release() {
    const big = this.size >= this.threshold;
    this.size = 0;
    if (!big) {
      this.call({ op: 'close' }).catch(() => {   });
      return false;
    }
    const old = this.worker;
    this.spawn();
    old.terminate();
    this.rejectAll('Document closed');
    return true;
  }
}
