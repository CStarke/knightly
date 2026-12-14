import assert from 'node:assert/strict';
import Module from 'node:module';
import { mock, test } from 'node:test';

import type { CreatePostInput } from '@/context/feed-context';
import type { Post } from '@/data/feed';
import type { FetchFeedPostsResult } from '@/services/posts-api';
import { posts } from './fixtures/feed-posts';

// Run the actual provider with hook/storage/network boundaries, keeping its state transitions real.
test('FeedProvider uses API cache, authoritative empty results and confirmed publications', async () => {
  const React = require('react');
  const slots: any[] = [];
  let cursor = 0;
  const effects: (() => void)[] = [];
  const cached = [{ ...posts[0], id: 'cached-api-post' }];
  let persisted: Post[] = [];
  let result: FetchFeedPostsResult = { posts: [], isError: true, errorMessage: 'offline' };
  let fetcher = async () => result;
  let created: Post | null = null;
  let finishCreate: ((post: Post | null) => void) | undefined;
  let follows = 0;
  const stubs = new Map<string, unknown>([
    ['@/context/auth-context', { AuthContext: {} }],
    ['@/context/club-follow-context', { useClubFollow: () => ({
      isFollowing: () => false, toggleFollow: () => { follows++; },
    }) }],
    ['@/services/feed-cache', {
      loadCachedFeedPosts: () => cached,
      persistCachedFeedPosts: (value: Post[]) => { persisted = value; },
    }],
    ['@/services/posts-api', {
      fetchFeedPostsDetailed: () => fetcher(),
      createPostApi: () => new Promise<Post | null>(resolve => { finishCreate = resolve; }),
      deletePostApi: async () => true,
      deletePostApiDetailed: async () => ({ deleted: true }),
    }],
    ['react', {
      ...React,
      useContext: () => ({ user: { id: 'student' } }),
      useState: (initial: any) => {
        const index = cursor++;
        if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
        return [slots[index], (next: any) => {
          slots[index] = typeof next === 'function' ? next(slots[index]) : next;
        }];
      },
      useRef: (initial: unknown) => {
        const index = cursor++;
        return slots[index] ??= { current: initial };
      },
      useMemo: (calculate: () => unknown) => calculate(),
      useCallback: (callback: unknown) => callback,
      useEffect: (effect: () => void, dependencies: unknown[]) => {
        const index = cursor++;
        const previous: unknown[] | undefined = slots[index];
        if (!previous || dependencies.some((dep, i) => !Object.is(dep, previous[i]))) effects.push(effect);
        slots[index] = dependencies;
      },
    }],
  ]);
  const loader = Module as unknown as { _load: (...args: any[]) => any };
  const originalLoad = loader._load;
  const loadMock = mock.method(loader, '_load', (...args: any[]) =>
    stubs.has(args[0]) ? stubs.get(args[0]) : originalLoad(...args)
  );
  try {
    const { FeedProvider } = require('@/context/feed-context');
    const render = () => {
      cursor = 0;
      const value = FeedProvider({ children: null }).props.value;
      effects.splice(0).forEach(effect => effect());
      return value;
    };
    const settle = async () => {
      await new Promise(resolve => setImmediate(resolve));
      return render();
    };
    let feed = render();
    assert.deepEqual(feed.posts, cached, 'Only cached API posts appear before a response');
    feed = await settle();
    assert.deepEqual(feed.posts, cached, 'Mount errors preserve the API cache');
    assert.equal(feed.error, 'offline');

    result = { posts: [], isError: false };
    await feed.refreshFeed();
    feed = render();
    assert.deepEqual(feed.posts, [], 'A successful empty API response clears cached posts');
    assert.deepEqual(persisted, []);

    const input = { club: { id: 'club', name: 'Club', category: 'Social' }, title: 'New', description: 'Body' } as CreatePostInput;
    const failed = feed.createPost(input);
    const rejected = assert.rejects(failed, /Unable to publish/);
    finishCreate!(null);
    await rejected;
    feed = render();
    assert.deepEqual(feed.posts, [], 'Failed publication must not create a local feed card');
    assert.equal(follows, 0);

    const publishing = feed.createPost(input);
    assert.deepEqual(render().posts, [], 'Pending publications stay out of the feed');
    created = { ...posts[1], id: 'server-created-post' };
    finishCreate!(created);
    assert.deepEqual(await publishing, created);
    feed = render();
    assert.deepEqual(feed.posts, [created]);
    assert.deepEqual(persisted, [created]);
    assert.equal(follows, 1);

    // A refresh started before a successful create cannot discard that confirmed post.
    let finishRefresh!: (value: FetchFeedPostsResult) => void;
    fetcher = () => new Promise(resolve => { finishRefresh = resolve; });
    const refreshing = feed.refreshFeed();
    const anotherCreate = feed.createPost(input);
    const second = { ...created, id: 'second-server-post' };
    finishCreate!(second);
    await anotherCreate;
    finishRefresh({ posts: [], isError: false });
    await refreshing;
    feed = render();
    assert.equal(feed.posts.length, 2, 'Older snapshots cannot erase a confirmed mutation');

    fetcher = async () => ({ posts: [], isError: true, errorMessage: 'timeout' });
    await feed.refreshFeed();
    feed = render();
    assert.equal(feed.posts.length, 2, 'Refresh failure preserves API records');
    assert.equal(persisted.length, 2);
  } finally { loadMock.mock.restore(); }
});
