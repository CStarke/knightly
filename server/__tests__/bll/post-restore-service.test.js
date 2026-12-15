const test = require('node:test');
const assert = require('node:assert/strict');
const { restorePost } = require('../../services/post-cancel-service');
const { registerPostRestoreRoute } = require('../../routes/post-restore-route');
const postsDal = require('../../dal/posts-dal');

const id = '11111111-1111-4111-8111-111111111111';
const canceled = {
  id, club_id: 'abstraction', source: 'club', status: 'published', is_cancelled: true,
  headline: 'Meeting', body: 'Bring your robot',
};
function setup(post = canceled, memberships = [{ club_id: 'abstraction' }]) {
  let current = post;
  const writes = [];
  const posts = {
    getPostById: async () => current,
    restorePost: async (postId, clubId) => {
      writes.push({ postId, clubId });
      current = current ? { ...current, is_cancelled: false } : null;
      return current;
    },
  };
  return { posts, clubs: { getMembershipsForStudent: async () => memberships }, writes };
}

test('leader restores a canceled post, keeping its content', async () => {
  const { posts, clubs, writes } = setup();
  const result = await restorePost(id, { studentId: 'leader' }, posts, clubs);
  assert.equal(result.is_cancelled, false);
  assert.equal(result.headline, 'Meeting');
  assert.deepEqual(writes, [{ postId: id, clubId: 'abstraction' }]);
});

test('restoring an already-active post is a no-op success', async () => {
  const { posts, clubs, writes } = setup({ ...canceled, is_cancelled: false });
  const result = await restorePost(id, { studentId: 'leader' }, posts, clubs);
  assert.equal(result.is_cancelled, false);
  assert.equal(writes.length, 0);
});

test('the post author may restore; strangers and malformed requests may not', async () => {
  const author = '22222222-2222-4222-8222-222222222222';
  const owned = setup({ ...canceled, author_student_id: author }, []);
  owned.clubs.resolveStudentUuid = async (value) => value;
  await restorePost(id, { studentId: author }, owned.posts, owned.clubs);
  assert.equal(owned.writes.length, 1);

  const stranger = setup(canceled, []);
  await assert.rejects(restorePost(id, { studentId: 'other' }, stranger.posts, stranger.clubs), { status: 403 });
  for (const payload of [null, {}, { studentId: ' ' }, { studentId: 'leader', is_cancelled: false }]) {
    const { posts, clubs, writes } = setup();
    await assert.rejects(restorePost(id, payload, posts, clubs), { status: 400 });
    assert.equal(writes.length, 0);
  }
  const { posts, clubs } = setup();
  await assert.rejects(restorePost('local-1', { studentId: 'leader' }, posts, clubs), { status: 400 });
});

test('a concurrent change produces a conflict and a missing column a 503', async () => {
  const conflict = setup();
  conflict.posts.restorePost = async () => null;
  await assert.rejects(restorePost(id, { studentId: 'leader' }, conflict.posts, conflict.clubs), { status: 409 });

  const missing = setup();
  missing.posts.restorePost = async () => {
    throw new Error("[posts-dal.restorePost] Failed: Could not find the 'is_cancelled' column of 'posts' in the schema cache");
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    await assert.rejects(restorePost(id, { studentId: 'leader' }, missing.posts, missing.clubs), { status: 503 });
  } finally {
    console.error = originalError;
  }
});

test('DAL clears only the cancellation flag with ownership and publication filters', async () => {
  const calls = [];
  const query = {
    update(value) { calls.push(['update', value]); return this; },
    eq(key, value) { calls.push(['eq', key, value]); return this; },
    select() { return this; },
    async maybeSingle() { return { data: { ...canceled, is_cancelled: false }, error: null }; },
  };
  const client = { from(table) { assert.equal(table, 'posts'); return query; } };
  const result = await postsDal.restorePost(id, 'abstraction', client);
  assert.equal(result.is_cancelled, false);
  assert.deepEqual(calls, [
    ['update', { is_cancelled: false }], ['eq', 'id', id], ['eq', 'club_id', 'abstraction'],
    ['eq', 'source', 'club'], ['eq', 'status', 'published'],
  ]);
});

test('route reports success, denied access and a safe database error', async () => {
  const { posts, clubs } = setup();
  let handler;
  registerPostRestoreRoute({ patch(path, callback) {
    assert.equal(path, '/api/posts/:id/restore');
    handler = callback;
  } }, posts, clubs);
  const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
  const req = { params: { id }, body: { studentId: 'leader' } };
  await handler(req, res);
  assert.equal(res.body.is_cancelled, false);
  clubs.getMembershipsForStudent = async () => [];
  await handler(req, res);
  assert.equal(res.code, 403);
  posts.getPostById = async () => { throw new Error('database details'); };
  const originalError = console.error;
  console.error = () => {};
  try {
    await handler(req, res);
  } finally {
    console.error = originalError;
  }
  assert.equal(res.code, 500);
  assert.equal(res.body.error, 'Unable to restore the post. Please try again.');
});
