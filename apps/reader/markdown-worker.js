import init, { markdown_html } from './pkg/noteful_wasm.js';

const ready = init();
ready.catch(error => postMessage({ fatal: String(error) }));
self.onmessage = async ({ data: { id, text } }) => {
  try {
    await ready;
    postMessage({ id, result: markdown_html(text) });
  } catch (error) {
    postMessage({ id, error: String(error) });
  }
};
