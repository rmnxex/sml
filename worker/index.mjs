import { assets } from './assets.mjs';

const services = new Set(['migas', 'umum', 'jaminan', 'konstruksi', 'lainnya']);
const statuses = new Set(['baru', 'diproses', 'selesai']);
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const maxBodyBytes = 8192;

const securityHeaders = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

function respond(body, status, headers = {}) {
  return new Response(body, { status, headers: { ...securityHeaders, ...headers } });
}

function json(data, status = 200, headers = {}) {
  return respond(JSON.stringify(data), status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
}

function error(message, status, headers) {
  return json({ error: message }, status, headers);
}

function visitorId(request) {
  return request.headers.get('oai-authenticated-user-id');
}

function isAdmin(request, env) {
  const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const owner = env.SML_ADMIN_EMAIL?.trim().toLowerCase();
  return Boolean(visitorId(request) && owner && email === owner);
}

async function readJson(request) {
  const origin = request.headers.get('Origin');
  if (origin !== new URL(request.url).origin || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return { failure: error('Permintaan lintas situs ditolak.', 403) };
  }
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return { failure: error('Format permintaan harus JSON.', 415) };
  }
  if (!request.body || Number(request.headers.get('Content-Length')) > maxBodyBytes) {
    return { failure: error('Ukuran permintaan melebihi batas.', 413) };
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBodyBytes) {
        await reader.cancel();
        return { failure: error('Ukuran permintaan melebihi batas.', 413) };
      }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Expected an object');
    return { data };
  } catch {
    return { failure: error('Permintaan tidak dapat dibaca.', 400) };
  } finally {
    reader.releaseLock();
  }
}

function field(data, name) {
  return typeof data[name] === 'string' ? data[name].trim() : '';
}

async function submit(request, db, userId) {
  const { data, failure } = await readJson(request);
  if (failure) return failure;
  const id = field(data, 'id').toLowerCase();
  const name = field(data, 'name');
  const email = field(data, 'email');
  const company = field(data, 'company');
  const service = field(data, 'service');
  const message = field(data, 'message');
  if (!uuidPattern.test(id) || name.length < 2 || name.length > 100 || email.length > 254 ||
      !emailPattern.test(email) || company.length > 120 || !services.has(service) ||
      message.length < 10 || message.length > 1500) {
    return error('Periksa nama, email, layanan, dan pesan Anda.', 422);
  }

  const now = Date.now();
  const inserted = await db.prepare(`
    INSERT INTO inquiries (id, visitor_id, name, email, company, service, message, created_at, updated_at)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM inquiries WHERE visitor_id = ? AND created_at > ?) < 5
    ON CONFLICT DO NOTHING
    RETURNING id
  `).bind(id, userId, name, email, company, service, message, now, now, userId, now - 3600000).first();
  if (inserted) return json({ id: inserted.id }, 201);

  const existing = await db.prepare(`
    SELECT id FROM inquiries
    WHERE id = ? AND visitor_id = ? AND name = ? AND email = ? AND company = ? AND service = ? AND message = ?
  `).bind(id, userId, name, email, company, service, message).first();
  if (existing) return json({ id: existing.id });
  const collision = await db.prepare('SELECT id FROM inquiries WHERE id = ? AND visitor_id = ?').bind(id, userId).first();
  if (collision) return error('Muat ulang formulir sebelum mengirim kembali.', 409);
  return error('Batas pengiriman tercapai. Coba lagi dalam satu jam.', 429, { 'Retry-After': '3600' });
}

async function listInquiries(db, url) {
  const before = url.searchParams.get('before');
  const previousId = url.searchParams.get('id');
  if ((before !== null || previousId !== null) &&
      (!/^\d{1,15}$/.test(before ?? '') || !uuidPattern.test(previousId ?? ''))) {
    return error('Halaman tidak valid.', 400);
  }
  const cursor = before === null ? '' : 'WHERE (created_at, id) < (?, ?)';
  const query = db.prepare(`
    SELECT id, name, email, company, service, message, status, created_at, updated_at
    FROM inquiries ${cursor}
    ORDER BY created_at DESC, id DESC LIMIT 26
  `);
  const { results } = await (cursor ? query.bind(Number(before), previousId) : query).all();
  const rows = results.slice(0, 25);
  const last = rows.at(-1);
  const next = results.length > 25 ? new URLSearchParams({ before: last.created_at, id: last.id }).toString() : null;
  return json({ rows, next });
}

async function updateInquiry(request, db, id) {
  const { data, failure } = await readJson(request);
  if (failure) return failure;
  if (!statuses.has(data.status) || !Number.isSafeInteger(data.updated_at)) {
    return error('Status permintaan tidak valid.', 422);
  }
  const updated = await db.prepare(`
    UPDATE inquiries SET status = ?, updated_at = MAX(updated_at + 1, ?)
    WHERE id = ? AND updated_at = ? RETURNING updated_at
  `).bind(data.status, Date.now(), id, data.updated_at).first();
  if (!updated) return error('Permintaan sudah berubah. Muat ulang daftar.', 409);
  return json(updated);
}

function staticResponse(request, asset) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return error('Metode tidak tersedia.', 405, { Allow: 'GET, HEAD' });
  }
  const body = request.method === 'HEAD' ? null :
    asset.encoding === 'base64' ? Uint8Array.from(atob(asset.content), c => c.charCodeAt(0)) : asset.content;
  return respond(body, 200, { 'Content-Type': asset.type, 'Cache-Control': 'private, no-cache' });
}

function methodNotAllowed(method) {
  return error('Metode tidak tersedia.', 405, { Allow: method });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    try {
      if (pathname === '/admin' || pathname === '/api/admin/inquiries' || pathname.startsWith('/api/admin/inquiries/')) {
        if (!isAdmin(request, env)) return error('Akses panel dibatasi untuk pengelola situs.', 403);
        if (pathname === '/admin') {
          const page = staticResponse(request, assets.admin);
          page.headers.set('Cache-Control', 'no-store');
          return page;
        }
        if (!env.DB) return error('Penyimpanan sedang tidak tersedia.', 503);
        if (pathname === '/api/admin/inquiries') {
          return request.method === 'GET' ? await listInquiries(env.DB, url) : methodNotAllowed('GET');
        }
        const id = pathname.slice('/api/admin/inquiries/'.length);
        if (!uuidPattern.test(id)) return error('Permintaan tidak ditemukan.', 404);
        return request.method === 'PATCH' ? await updateInquiry(request, env.DB, id) : methodNotAllowed('PATCH');
      }
      if (pathname === '/api/inquiries') {
        if (request.method !== 'POST') return methodNotAllowed('POST');
        const userId = visitorId(request);
        if (!userId) return error('Masuk untuk mengirim permintaan konsultasi.', 401);
        if (!env.DB) return error('Penyimpanan sedang tidak tersedia.', 503);
        return await submit(request, env.DB, userId);
      }
      if (pathname === '/konsultasi') {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          return methodNotAllowed('GET, HEAD');
        }
        return respond(null, 308, { Location: '/kontak#formulir', 'Cache-Control': 'no-store' });
      }
      if (Object.hasOwn(assets, pathname)) return staticResponse(request, assets[pathname]);
      return respond('Halaman tidak ditemukan.', 404, { 'Content-Type': 'text/plain; charset=utf-8' });
    } catch {
      console.error('SML request failed while processing an application route.');
      return error('Layanan sedang tidak tersedia. Silakan coba kembali.', 500);
    }
  },
};
