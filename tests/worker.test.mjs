import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../dist/server/index.js';
import { testDatabase } from './database.mjs';

const origin = 'https://sml.example.test';
const owner = { 'oai-authenticated-user-id': 'owner-id', 'oai-authenticated-user-email': 'owner@example.test' };
const visitor = { 'oai-authenticated-user-id': 'visitor-id', 'oai-authenticated-user-email': 'visitor@example.test' };
const requestDetails = {
  name: 'Sample Visitor', email: 'visitor@example.test', company: 'Sample',
  service: 'jaminan', message: 'Consultation request for a sample project',
};

function setup(t) {
  const DB = testDatabase();
  t.after(DB.close);
  const env = { DB, SML_ADMIN_EMAIL: 'owner@example.test' };
  return (path, { method = 'GET', identity = {}, headers = {}, data, body } = {}) => {
    const jsonHeaders = data === undefined ? {} : { Origin: origin, 'Content-Type': 'application/json' };
    return worker.fetch(new Request(origin + path, {
      method, headers: { ...identity, ...jsonHeaders, ...headers },
      body: data === undefined ? body : JSON.stringify(data),
    }), env);
  };
}

test('public routes, private inbox and security headers', async t => {
  const request = setup(t);
  const home = await request('/');
  const homeHtml = await home.text();
  assert.match(homeHtml, /href="\/kontak"/);
  assert.doesNotMatch(homeHtml, /href="https?:\/\//);
  assert.match(home.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  const contact = await request('/kontak');
  assert.equal(contact.status, 200);
  const contactHtml = await contact.text();
  assert.match(contactHtml, /Kantor SML/);
  assert.match(contactHtml, /Formulir konsultasi/);
  assert.match(contactHtml, /Salin Alamat/);
  assert.doesNotMatch(contactHtml, /href="https?:\/\//);
  const previousConsultation = await request('/konsultasi');
  assert.equal(previousConsultation.status, 308);
  assert.equal(previousConsultation.headers.get('Location'), '/kontak#formulir');
  assert.equal((await request('/assets/sml-logo.png', {method: 'HEAD'})).headers.get('Content-Type'), 'image/png');
  assert.equal((await request('/admin')).status, 403);
  assert.equal((await request('/api/admin/inquiries', {identity: visitor})).status, 403);
  assert.equal((await request('/admin', {identity: owner})).headers.get('Cache-Control'), 'no-store');
  assert.equal((await request('/admin.html', {identity: owner})).status, 404);
});

test('validates and persists one inquiry across retries, then updates its status', async t => {
  const request = setup(t);
  const id = crypto.randomUUID();
  const data = { ...requestDetails, id };
  const post = {method: 'POST', identity: visitor, data};
  assert.equal((await request('/api/inquiries', {...post, identity: {}})).status, 401);
  assert.equal((await request('/api/inquiries', {...post, headers: {Origin: 'https://other.example'}})).status, 403);
  assert.equal((await request('/api/inquiries', {...post, data: {...data, message: '短'.repeat(3000)}})).status, 413);
  assert.equal((await request('/api/inquiries', {...post, data: {...data, email: 'bad-email'}})).status, 422);
  assert.equal((await request('/api/inquiries', post)).status, 201);
  assert.equal((await request('/api/inquiries', post)).status, 200);
  const inbox = await request('/api/admin/inquiries', {identity: owner});
  const { rows } = await inbox.json();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, id);
  assert.equal(rows[0].status, 'baru');
  assert.equal(rows[0].email, data.email);
  const update = {method: 'PATCH', identity: owner, data: {status: 'diproses', updated_at: rows[0].updated_at}};
  assert.equal((await request(`/api/admin/inquiries/${id}`, {...update, identity: visitor})).status, 403);
  assert.equal((await request(`/api/admin/inquiries/${id}`, update)).status, 200);
  assert.equal((await request(`/api/admin/inquiries/${id}`, update)).status, 409);
  assert.equal((await (await request('/api/admin/inquiries', {identity: owner})).json()).rows[0].status, 'diproses');
});

test('submission limits are scoped to the signed-in visitor', async t => {
  const request = setup(t);
  const submit = identity => request('/api/inquiries', {
    method: 'POST', identity, data: {...requestDetails, id: crypto.randomUUID()},
  });
  const results = await Promise.all(Array.from({length: 6}, () => submit(visitor)));
  assert.deepEqual(results.map(response => response.status).sort(), [201, 201, 201, 201, 201, 429]);
  assert.equal((await submit(owner)).status, 201);
});
