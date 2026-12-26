import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { join } from 'node:path';
import { describe, it, mock } from 'node:test';

import type * as ShareModule from '../src/utils/share-post';

/** Loads share-post with expo-linking stubbed, so URL building is deterministic in Node. */
function loadSharePost(): typeof ShareModule {
  const loader = Module as unknown as { _load: (request: string, ...args: unknown[]) => unknown };
  const originalLoad = loader._load;
  const loadMock = mock.method(loader, '_load', (request: string, ...args: unknown[]) =>
    request === 'expo-linking'
      ? { createURL: (path: string) => `knightly://${path.replace(/^\//, '')}` }
      : Reflect.apply(originalLoad, loader, [request, ...args]));
  try {
    const modulePath = require.resolve('../src/utils/share-post');
    delete require.cache[modulePath];
    return require(modulePath) as typeof ShareModule;
  } finally {
    loadMock.mock.restore();
  }
}

const { buildPostShareContent, buildPostUrl, sharePost } = loadSharePost();

const post = {
  id: 'abc 123',
  org: 'Calvin Esports',
  headline: 'Rocket League Winter Showdown',
  when: 'Sat, Dec 19 · 2:00 PM',
  where: 'Esports Arena, Spoelhof Fieldhouse',
  isCancelled: false,
};

describe('buildPostUrl', () => {
  it('links to the /posts/[id] route with an encoded id', () => {
    assert.equal(buildPostUrl('abc 123'), 'knightly://posts/abc%20123');
  });
});

describe('buildPostShareContent', () => {
  it('puts headline, details and link on separate lines (Android/web)', () => {
    const content = buildPostShareContent(post, 'knightly://posts/x', 'android');
    assert.equal(content.title, 'Rocket League Winter Showdown');
    assert.equal(
      content.message,
      'Rocket League Winter Showdown\nCalvin Esports · Sat, Dec 19 · 2:00 PM · Esports Arena, Spoelhof Fieldhouse\nknightly://posts/x'
    );
    assert.equal(content.url, 'knightly://posts/x');
  });

  it('leaves the link out of the iOS message, which attaches it via url', () => {
    const content = buildPostShareContent(post, 'knightly://posts/x', 'ios');
    assert.doesNotMatch(content.message, /knightly:\/\//);
    assert.equal(content.url, 'knightly://posts/x');
  });

  it('skips blank details and flags canceled posts', () => {
    const content = buildPostShareContent(
      { ...post, when: undefined, where: '  ', isCancelled: true },
      'u',
      'web'
    );
    assert.equal(content.title, '[Canceled] Rocket League Winter Showdown');
    assert.equal(content.message, '[Canceled] Rocket League Winter Showdown\nCalvin Esports\nu');
  });
});

describe('sharePost', () => {
  const services = (overrides: Partial<ShareModule.ShareServices>): ShareModule.ShareServices => ({
    share: async () => ({ action: 'sharedAction', activityType: undefined }),
    platform: 'android',
    createUrl: (id) => `knightly://posts/${id}`,
    ...overrides,
  });

  it('opens the share sheet with the composed content', async () => {
    let received: { content: unknown; options: unknown } | undefined;
    const outcome = await sharePost(post, services({
      share: async (content, options) => { received = { content, options }; return { action: 'sharedAction', activityType: undefined }; },
    }));
    assert.equal(outcome, 'shared');
    assert.deepEqual(received?.content, {
      title: post.headline,
      message: `${post.headline}\nCalvin Esports · Sat, Dec 19 · 2:00 PM · Esports Arena, Spoelhof Fieldhouse\nknightly://posts/abc 123`,
      url: 'knightly://posts/abc 123',
    });
    assert.deepEqual(received?.options, { subject: post.headline, dialogTitle: 'Share post' });
  });

  it('reports a dismissed sheet', async () => {
    assert.equal(await sharePost(post, services({ share: async () => ({ action: 'dismissedAction', activityType: undefined }) })), 'dismissed');
  });

  it('copies to the clipboard on web when the browser has no share sheet', async () => {
    let copied = '';
    const outcome = await sharePost(post, services({
      platform: 'web',
      share: async () => { throw new Error('Share is not supported in this browser'); },
      copyText: async (text) => { copied = text; },
    }));
    assert.equal(outcome, 'copied');
    assert.match(copied, /^Rocket League Winter Showdown\n/);
  });

  it('never throws: native failures and clipboard failures report failed', async () => {
    const boom = async () => { throw new Error('boom'); };
    assert.equal(await sharePost(post, services({ share: boom })), 'failed');
    assert.equal(await sharePost(post, services({ platform: 'web', share: boom, copyText: boom })), 'failed');
    assert.equal(await sharePost(post, services({ platform: 'web', share: boom })), 'failed');
  });
});

describe('Share buttons are wired into the feed card and post page', () => {
  const read = (file: string) => readFileSync(join(__dirname, '..', 'src', file), 'utf8');

  it('feed cards show a share icon next to the save star', () => {
    assert.match(read('components/post-card.tsx'), /<SharePostButton post=\{post\} \/>\s*<SavePostButton/);
  });

  it('the post page has a labeled Share button using the shared hook', () => {
    const detail = read('components/post-detail-view.tsx');
    assert.match(detail, /useSharePost\(post\)/);
    assert.match(detail, /label=\{copied \? 'Copied' : 'Share'\}/);
  });
});
