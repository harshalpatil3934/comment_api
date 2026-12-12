const request = require('supertest');
const { createApp } = require('../src/app');
const { createDb } = require('../src/db');

let app;
const tokenFor = async (username) => (await request(app).post('/auth/token').send({ username })).body.token;
const bearer = (t) => ({ Authorization: `Bearer ${t}` });

beforeEach(() => {
  app = createApp({ db: createDb(':memory:'), jwtSecret: 'test-secret' });
});

async function seed() {
  const alice = await tokenFor('alice');
  const bob = await tokenFor('bob');
  const res = await request(app).post('/comments').set(bearer(alice)).send({ postId: 'post-1', content: 'Hello world' });
  return { alice, bob, comment: res.body };
}

test('serves the demo UI at /', async () => {
  const res = await request(app).get('/');
  expect(res.status).toBe(200);
  expect(res.text).toContain('Comment API');
});

describe('create & read (success cases)', () => {
  test('creates a comment owned by the token user', async () => {
    const { comment } = await seed();
    expect(comment).toMatchObject({ postId: 'post-1', authorId: 'alice', content: 'Hello world', edited: false });
  });
  test('lists and gets comments (public)', async () => {
    const { comment } = await seed();
    const list = await request(app).get('/comments?postId=post-1');
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(1);
    expect((await request(app).get(`/comments/${comment.id}`)).status).toBe(200);
  });
});

describe('ownership: edit', () => {
  test('owner can edit; edited flag set', async () => {
    const { alice, comment } = await seed();
    await new Promise((r) => setTimeout(r, 5));
    const res = await request(app).patch(`/comments/${comment.id}`).set(bearer(alice)).send({ content: 'Updated' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ content: 'Updated', edited: true });
  });
  test('non-owner gets 403 and comment is unchanged', async () => {
    const { bob, comment } = await seed();
    const res = await request(app).patch(`/comments/${comment.id}`).set(bearer(bob)).send({ content: 'Hacked' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect((await request(app).get(`/comments/${comment.id}`)).body.content).toBe('Hello world');
  });
  test('repeated identical edit is idempotent in content', async () => {
    const { alice, comment } = await seed();
    const a = await request(app).patch(`/comments/${comment.id}`).set(bearer(alice)).send({ content: 'Same' });
    const b = await request(app).patch(`/comments/${comment.id}`).set(bearer(alice)).send({ content: 'Same' });
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.body.content).toBe('Same');
  });
});

describe('ownership: delete', () => {
  test('non-owner gets 403 and comment survives', async () => {
    const { bob, comment } = await seed();
    expect((await request(app).delete(`/comments/${comment.id}`).set(bearer(bob))).status).toBe(403);
    expect((await request(app).get(`/comments/${comment.id}`)).status).toBe(200);
  });
  test('owner deletes (204); repeating the delete returns 404', async () => {
    const { alice, comment } = await seed();
    expect((await request(app).delete(`/comments/${comment.id}`).set(bearer(alice))).status).toBe(204);
    const again = await request(app).delete(`/comments/${comment.id}`).set(bearer(alice));
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe('NOT_FOUND');
  });
});

describe('auth errors', () => {
  test('missing token -> 401 on write endpoints', async () => {
    const { comment } = await seed();
    expect((await request(app).post('/comments').send({ postId: 'p', content: 'x' })).status).toBe(401);
    expect((await request(app).patch(`/comments/${comment.id}`).send({ content: 'x' })).status).toBe(401);
    expect((await request(app).delete(`/comments/${comment.id}`)).status).toBe(401);
  });
  test('forged token (wrong secret) -> 401', async () => {
    const forged = require('jsonwebtoken').sign({ sub: 'alice' }, 'other-secret');
    const { comment } = await seed();
    expect((await request(app).delete(`/comments/${comment.id}`).set(bearer(forged))).status).toBe(401);
  });
});

describe('validation & boundary cases', () => {
  test.each([
    ['empty content', { postId: 'p1', content: '' }],
    ['whitespace content', { postId: 'p1', content: '   ' }],
    ['non-string content', { postId: 'p1', content: 42 }],
    ['over 1000 chars', { postId: 'p1', content: 'a'.repeat(1001) }],
    ['missing postId', { content: 'hi' }],
    ['bad postId chars', { postId: 'p 1/..', content: 'hi' }],
  ])('rejects %s with 400', async (_n, body) => {
    const t = await tokenFor('alice');
    const res = await request(app).post('/comments').set(bearer(t)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
  test('exactly 1000 chars is accepted', async () => {
    const t = await tokenFor('alice');
    const res = await request(app).post('/comments').set(bearer(t)).send({ postId: 'p1', content: 'a'.repeat(1000) });
    expect(res.status).toBe(201);
  });
  test('invalid id -> 400, unknown id -> 404, malformed JSON -> 400', async () => {
    const t = await tokenFor('alice');
    expect((await request(app).get('/comments/abc')).status).toBe(400);
    expect((await request(app).get('/comments/9999')).status).toBe(404);
    const bad = await request(app).post('/comments').set(bearer(t)).set('Content-Type', 'application/json').send('{oops');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_JSON');
  });
  test('pagination limit bounds', async () => {
    expect((await request(app).get('/comments?postId=p1&limit=0')).status).toBe(400);
    expect((await request(app).get('/comments?postId=p1&limit=101')).status).toBe(400);
    expect((await request(app).get('/comments?postId=p1&limit=100')).status).toBe(200);
  });
  test('invalid username on token endpoint -> 400', async () => {
    expect((await request(app).post('/auth/token').send({ username: 'a' })).status).toBe(400);
  });
});
