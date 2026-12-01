
import { runJava } from './index.js';

self.onmessage = ({ data }) => {
  const { id, source, options = {} } = data || {};
  const opts = { ...options };
  if (opts.cancelBuffer) { opts.cancelFlag = new Int32Array(opts.cancelBuffer); delete opts.cancelBuffer; }
  let trace;
  try {
    trace = runJava(source, opts);
  } catch (e) {
    trace = { structures: {}, steps: [], error: { kind: 'internal', message: String(e && e.message) } };
  }
  self.postMessage({ id, trace });
};
