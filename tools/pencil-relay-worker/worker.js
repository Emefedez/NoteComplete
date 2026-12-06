const TOKEN_RE = /^\/pen-shortcut\/([a-f0-9]{32})$/;

function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Expose-Headers': 'X-NoteComplete-Shortcut',
    'Cache-Control': 'no-store',
    ...extra,
  };
}

export class PencilRelayRoom {
  constructor(state) {
    this.state = state;
    this.clients = new Set();
  }

  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders({ 'X-NoteComplete-Shortcut': 'open-menu' }),
      });
    }
    if (request.method === 'POST') {
      const payload = new TextEncoder().encode('event: open-menu\ndata: {}\n\n');
      for (const writer of [...this.clients]) {
        try {
          await writer.write(payload);
        } catch {
          this.clients.delete(writer);
        }
      }
      return new Response(null, {
        status: 204,
        headers: corsHeaders({ 'X-NoteComplete-Shortcut': 'open-menu' }),
      });
    }
    if (request.method === 'GET') {
      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();
      const enc = new TextEncoder();
      this.clients.add(writer);
      writer.write(enc.encode(': connected\n\n')).catch(() => this.clients.delete(writer));
      const keepalive = setInterval(() => {
        writer.write(enc.encode(': ping\n\n')).catch(() => {
          clearInterval(keepalive);
          this.clients.delete(writer);
        });
      }, 25000);
      request.signal?.addEventListener('abort', () => {
        clearInterval(keepalive);
        this.clients.delete(writer);
        writer.close().catch(() => {});
      });
      return new Response(readable, {
        status: 200,
        headers: corsHeaders({
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Connection': 'keep-alive',
          'X-NoteComplete-Shortcut': 'open-menu',
        }),
      });
    }
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders() });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    const match = TOKEN_RE.exec(url.pathname);
    if (!match) {
      return new Response('NoteComplete Apple Pencil Shortcut Relay', {
        status: 200,
        headers: corsHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }),
      });
    }
    const id = env.PENCIL_RELAY.idFromName(match[1]);
    return env.PENCIL_RELAY.get(id).fetch(request);
  },
};
