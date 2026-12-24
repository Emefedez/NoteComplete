// Polyfills for older WebViews (e.g. Huawei WebView / pre-Chrome 119) running pdfjs-dist legacy builds.
// Loaded lazily ONLY when PDF compatibility mode is active; never loaded on modern devices.
export function installPdfCompatPolyfills(g = globalThis) {
  if (typeof g.Promise?.withResolvers !== "function") {
    g.Promise.withResolvers = function withResolvers() {
      let resolve, reject;
      const promise = new this((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };
  }

  if (typeof g.AbortSignal === "function" && typeof g.AbortSignal.any !== "function") {
    g.AbortSignal.any = function any(signals) {
      const controller = new g.AbortController();
      const list = Array.from(signals);
      for (const signal of list) {
        if (signal?.aborted) {
          controller.abort(signal.reason);
          return controller.signal;
        }
      }
      const onAbort = function () {
        for (const signal of list) signal?.removeEventListener?.("abort", onAbort);
        controller.abort(this.reason);
      };
      for (const signal of list) signal?.addEventListener?.("abort", onAbort, { once: true });
      return controller.signal;
    };
  }

  if (typeof g.ArrayBuffer?.prototype?.transferToFixedLength !== "function") {
    const copyBuffer = function (newByteLength) {
      const len = newByteLength === undefined ? this.byteLength : Number(newByteLength) || 0;
      const out = new g.ArrayBuffer(len);
      const copyLen = Math.min(this.byteLength, len);
      if (copyLen > 0) new g.Uint8Array(out, 0, copyLen).set(new g.Uint8Array(this, 0, copyLen));
      return out;
    };
    Object.defineProperty(g.ArrayBuffer.prototype, "transferToFixedLength", {
      value: copyBuffer,
      writable: true,
      configurable: true,
    });
    if (typeof g.ArrayBuffer.prototype.transfer !== "function") {
      Object.defineProperty(g.ArrayBuffer.prototype, "transfer", {
        value: copyBuffer,
        writable: true,
        configurable: true,
      });
    }
  }

  if (typeof g.Object?.hasOwn !== "function") {
    g.Object.hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(Object(obj), key);
  }

  const at = function (n) {
    const len = this.length >>> 0;
    let k = Math.trunc(n) || 0;
    if (k < 0) k += len;
    if (k < 0 || k >= len) return undefined;
    return this[k];
  };
  const TypedArrayProto = g.Uint8Array ? Object.getPrototypeOf(g.Uint8Array.prototype) : null;
  for (const proto of [g.Array?.prototype, g.String?.prototype, TypedArrayProto]) {
    if (proto && typeof proto.at !== "function") {
      Object.defineProperty(proto, "at", { value: at, writable: true, configurable: true });
    }
  }

  if (typeof g.Array?.prototype?.findLast !== "function") {
    Object.defineProperty(g.Array.prototype, "findLast", {
      value(predicate, thisArg) {
        for (let i = this.length - 1; i >= 0; i--) {
          if (predicate.call(thisArg, this[i], i, this)) return this[i];
        }
        return undefined;
      },
      writable: true,
      configurable: true,
    });
  }

  if (typeof g.Array?.prototype?.findLastIndex !== "function") {
    Object.defineProperty(g.Array.prototype, "findLastIndex", {
      value(predicate, thisArg) {
        for (let i = this.length - 1; i >= 0; i--) {
          if (predicate.call(thisArg, this[i], i, this)) return i;
        }
        return -1;
      },
      writable: true,
      configurable: true,
    });
  }
}

installPdfCompatPolyfills();
