const route = /^\/pen-shortcut\/([a-f0-9]{32})$/;
const maxReaders = 24;
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-NoteComplete-Shortcut': 'open-menu',
};

export function pencilShortcutRelay() {
  const readers = new Map();

  function end(reader) {
    clearInterval(reader.heartbeat);
    reader.response.end();
  }

  return {
    handle(request, response, pathname) {
      const match = route.exec(pathname);
      if (!match) return false;
      const [, key] = match;
      const reply = (status) => { response.writeHead(status, headers); response.end(); return true; };
      if (request.headers['sec-fetch-site'] === 'cross-site') return reply(403);
      if (request.method === 'HEAD') return reply(204);
      const current = readers.get(key);

      if (request.method === 'POST') {
        if (!current || current.response.destroyed) return reply(409);
        const now = Date.now();
        if (now - current.last < 350) return reply(204);
        current.last = now;
        current.response.write('event: open-menu\ndata: {}\n\n');
        return reply(204);
      }

      if (request.method !== 'GET' || !request.headers.accept?.includes('text/event-stream')) return reply(405);
      if (!current && readers.size >= maxReaders) return reply(503);
      if (current) end(current);
      response.writeHead(200, {
        ...headers,
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
      });
      response.write('retry: 3000\n: connected\n\n');
      const heartbeat = setInterval(() => {
        if (!response.writableNeedDrain) response.write(': keepalive\n\n');
      }, 15000);
      heartbeat.unref();
      const reader = { response, heartbeat, last: 0 };
      readers.set(key, reader);
      response.on('close', () => {
        clearInterval(heartbeat);
        if (readers.get(key) === reader) readers.delete(key);
      });
      return true;
    },
    close() {
      for (const reader of readers.values()) end(reader);
      readers.clear();
    },
  };
}
