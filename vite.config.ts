import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Dev/preview relay for encrypted team garages. It only sees ciphertext.
 * In a static production build, point the Team garage relay URL at any
 * compatible relay (or share the encrypted team file).
 */
const relayStore = new Map<string, string>();
const MAX_RELAY_BYTES = 6_000_000;

function attachRelay(middlewares: { use: (handler: (req: any, res: any, next: () => void) => void) => void }) {
  middlewares.use((req: any, res: any, next: () => void) => {
    const url = String(req.url ?? '');
    if (!url.startsWith('/api/team/')) {
      next();
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const roomId = url.slice('/api/team/'.length).split('?')[0];
    if (!/^[a-f0-9]{8,64}$/.test(roomId)) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Invalid team room id.' }));
      return;
    }

    if (req.method === 'GET') {
      const stored = relayStore.get(roomId);
      if (!stored) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'No team data yet.' }));
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(stored);
      return;
    }

    if (req.method === 'PUT') {
      const chunks: Uint8Array[] = [];
      let total = 0;
      let tooLarge = false;
      req.on('data', (chunk: Uint8Array) => {
        total += chunk.length;
        if (total > MAX_RELAY_BYTES) {
          tooLarge = true;
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        if (tooLarge) {
          res.statusCode = 413;
          res.end(JSON.stringify({ error: 'Team data is above the 6 MB relay limit.' }));
          return;
        }
        const merged = new Uint8Array(total);
        let at = 0;
        for (const chunk of chunks) {
          merged.set(chunk, at);
          at += chunk.length;
        }
        const Decoder = (
          globalThis as unknown as { TextDecoder: new () => { decode: (input: Uint8Array) => string } }
        ).TextDecoder;
        const body = new Decoder().decode(merged);
        try {
          const parsed = JSON.parse(body) as { data?: unknown; salt?: unknown; iv?: unknown };
          if (typeof parsed.data !== 'string' || typeof parsed.salt !== 'string' || typeof parsed.iv !== 'string') {
            throw new Error('Missing encrypted fields.');
          }
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Body must be an encrypted team blob.' }));
          return;
        }
        relayStore.set(roomId, body);
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, size: body.length }));
      });
      req.on('error', () => {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: 'Upload failed.' }));
      });
      return;
    }

    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed.' }));
  });
}

function teamRelayPlugin(): Plugin {
  return {
    name: 'stintcraft-team-relay',
    configureServer(server) {
      attachRelay(server.middlewares as any);
    },
    configurePreviewServer(server) {
      attachRelay(server.middlewares as any);
    },
  };
}

export default defineConfig({
  plugins: [react(), teamRelayPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        drop: 'drop.html',
        lmu: 'lmu.html',
        dropLmu: 'drop-lmu.html',
      },
    },
  },
  server: { host: '0.0.0.0', port: 3000 },
  preview: { host: '0.0.0.0', port: 3000 },
});
