import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { forYouPosts, getPostsByClubId, searchPosts } from '@/data/feed';
import { loadCachedFeedPosts, persistCachedFeedPosts } from '@/services/feed-cache';
import { fetchFeedPostsDetailed } from '@/services/posts-api';
import { posts } from './fixtures/feed-posts';

test('feed API preserves cached records only on failures, including malformed responses', async t => {
  const cached = [posts[0]];
  for (const scenario of [
    { name: 'empty success replaces cache', response: () => new Response('[]'), error: false, expected: [] },
    { name: 'HTTP failure preserves cache', response: () => new Response('', { status: 503 }), error: true, expected: cached },
    { name: 'malformed response preserves cache', response: () => new Response('{}'), error: true, expected: cached },
    { name: 'invalid JSON preserves cache', response: () => new Response('broken'), error: true, expected: cached },
    { name: 'offline preserves cache', response: (): Response => { throw new Error('offline'); }, error: true, expected: cached },
  ]) {
    await t.test(scenario.name, async () => {
      const network = mock.method(globalThis, 'fetch', async () => scenario.response());
      try {
        const result = await fetchFeedPostsDetailed({}, cached);
        assert.equal(result.isError, scenario.error);
        assert.deepEqual(result.posts, scenario.expected);
        if (scenario.error) assert.equal(result.posts, cached, 'Keep record identity and server timestamps');
      } finally { network.mock.restore(); }
    });
  }
});

test('feed cache persists API posts and migrates only server-confirmed legacy records', async () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } },
  });
  const confirmed = { ...posts[0], id: '58c6fb36-9274-4b9a-a3db-e2119913f723' };
  try {
    assert.deepEqual(loadCachedFeedPosts(), [], 'First visit must not load demo announcements');
    storage.set('knightly_local_authored_posts', JSON.stringify([
      posts[0], { ...posts[1], id: 'p-local-123' }, confirmed,
    ]));
    assert.deepEqual(loadCachedFeedPosts(), [confirmed], 'Migrate confirmed posts, excluding demo IDs and drafts');

    persistCachedFeedPosts([confirmed]);
    assert.deepEqual(loadCachedFeedPosts(), [confirmed], 'Full API feed survives browser reloads');
    const network = mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
    try {
      assert.deepEqual((await fetchFeedPostsDetailed()).posts, [confirmed], 'API service uses stored cache on failure');
    } finally { network.mock.restore(); }

    persistCachedFeedPosts([]);
    assert.deepEqual(loadCachedFeedPosts(), [], 'Empty API snapshots must not resurrect legacy cache');
    storage.set('knightly_api_posts_v1', '[null, {}, {"id":"broken"}]');
    assert.deepEqual(loadCachedFeedPosts(), [], 'Malformed cache records cannot crash feed rendering');

    Object.defineProperty(globalThis, 'window', { configurable: true, value: undefined });
    persistCachedFeedPosts([confirmed]);
    assert.deepEqual(loadCachedFeedPosts(), [confirmed], 'Native keeps API posts for the current session');
  } finally {
    persistCachedFeedPosts([]);
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('feed utilities return no sample posts without an explicit API list', () => {
  assert.deepEqual(forYouPosts(), []);
  assert.deepEqual(searchPosts('', 'All'), []);
  assert.deepEqual(getPostsByClubId('student-activities'), []);
});
