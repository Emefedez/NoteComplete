// Start compiling WASM while the browser fetches the reader's module graph.
// Both module scripts share this instance. Deliver early results only after
// app.js has finished installing its controls and document handlers.
import { Engine } from "./engine.js";

let connect;
const handlers = new Promise(resolve => { connect = resolve; });
const engine = new Engine({
  startupRetries: 2,
  create: attempt => new Worker(attempt ? `./worker.js?retry=${Date.now()}-${attempt}` : "./worker.js", { type: "module" }),
  onReady: () => handlers.then(h => h.onReady()),
  onFatal: text => handlers.then(h => h.onFatal(text)),
  onError: message => handlers.then(h => h.onError(message)),
});

export function connectEngine(callbacks) {
  connect(callbacks);
  return engine;
}
