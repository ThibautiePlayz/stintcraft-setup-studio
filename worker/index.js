/**
 * Hosting worker for the static app plus the encrypted team relay.
 * The relay only stores ciphertext in D1. It never sees passphrases or setup data.
 */
const MAX_RELAY_BYTES = 6_000_000;
const ROOM_RE = /^[a-f0-9]{8,64}$/;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const schemaReady = new WeakMap();

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

function ensureSchema(db) {
  let ready = schemaReady.get(db);
  if (!ready) {
    ready = db
      .prepare(
        'CREATE TABLE IF NOT EXISTS team_rooms (room_id TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at INTEGER NOT NULL)',
      )
      .run()
      .catch((error) => {
        schemaReady.delete(db);
        throw error;
      });
    schemaReady.set(db, ready);
  }
  return ready;
}

async function handleRelay(request, env, roomId) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (!ROOM_RE.test(roomId)) {
    return json({ error: 'Invalid team room id.' }, 400);
  }
  if (request.method !== 'GET' && request.method !== 'PUT') {
    return json({ error: 'Method not allowed.' }, 405);
  }
  if (!env.DB) {
    return json({ error: 'Team storage is not ready on this site.' }, 503);
  }
  await ensureSchema(env.DB);

  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT body FROM team_rooms WHERE room_id = ?').bind(roomId).first();
    if (!row || typeof row.body !== 'string') {
      return json({ error: 'No team data yet.' }, 404);
    }
    return new Response(row.body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...CORS_HEADERS,
      },
    });
  }

  const body = await request.text();
  const size = new TextEncoder().encode(body).length;
  if (size > MAX_RELAY_BYTES) {
    return json({ error: 'Team data is above the 6 MB relay limit.' }, 413);
  }
  try {
    const parsed = JSON.parse(body);
    if (
      !parsed ||
      typeof parsed.data !== 'string' ||
      typeof parsed.salt !== 'string' ||
      typeof parsed.iv !== 'string'
    ) {
      throw new Error('Missing encrypted fields.');
    }
  } catch {
    return json({ error: 'Body must be an encrypted team blob.' }, 400);
  }
  await env.DB.prepare(
    'INSERT INTO team_rooms (room_id, body, updated_at) VALUES (?, ?, ?) ON CONFLICT(room_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at',
  )
    .bind(roomId, body, Date.now())
    .run();
  return json({ ok: true, size }, 200);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/team/')) {
      const roomId = url.pathname.slice('/api/team/'.length);
      try {
        return await handleRelay(request, env, roomId);
      } catch (error) {
        console.error('team relay error', error);
        return json({ error: 'Team relay request failed.' }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
