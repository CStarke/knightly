import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  PHANTOM_TABS,
  getActivePhantomTab,
  getBlankAfterSlot,
  type PhantomTabState,
} from '../src/constants/phantom-tabs';
import { POST_PREVIEW_WORD_LIMIT, truncateToWordLimit } from '../src/utils/text-preview';

/** Reads a client source file so wiring invariants can be checked without rendering native views. */
const source = (relative: string) => readFileSync(join(__dirname, '..', 'src', relative), 'utf8');

describe('truncateToWordLimit (feed description previews)', () => {
  it('keeps short text unchanged, including line breaks', () => {
    assert.deepEqual(truncateToWordLimit('  Free pizza.\nBring a friend!  ', 20), {
      text: 'Free pizza.\nBring a friend!',
      truncated: false,
    });
  });

  it('keeps text that is exactly at the limit', () => {
    assert.deepEqual(truncateToWordLimit('one two three', 3), { text: 'one two three', truncated: false });
  });

  it('cuts long text to the word limit and appends an ellipsis', () => {
    assert.deepEqual(truncateToWordLimit('one two three four five', 3), { text: 'one two three…', truncated: true });
  });

  it('counts any whitespace run as one gap and collapses it in the preview', () => {
    assert.deepEqual(truncateToWordLimit('one\n\ntwo   three\tfour', 3), { text: 'one two three…', truncated: true });
  });

  it('drops dangling punctuation before the ellipsis', () => {
    assert.equal(truncateToWordLimit('Join us, friends; later today', 2).text, 'Join us…');
    assert.equal(truncateToWordLimit('Doors open - bring snacks', 2).text, 'Doors open…');
  });

  it('handles empty, missing and degenerate limits safely', () => {
    assert.deepEqual(truncateToWordLimit(undefined), { text: '', truncated: false });
    assert.deepEqual(truncateToWordLimit('   '), { text: '', truncated: false });
    assert.deepEqual(truncateToWordLimit('hello world', 0), { text: '', truncated: true });
    assert.deepEqual(truncateToWordLimit('hello world', Number.NaN), { text: '', truncated: true });
    assert.deepEqual(truncateToWordLimit('a b c', 2.9), { text: 'a b…', truncated: true });
  });

  it('defaults to a small preview budget', () => {
    assert.ok(POST_PREVIEW_WORD_LIMIT > 0 && POST_PREVIEW_WORD_LIMIT <= 30);
    const long = Array.from({ length: 60 }, (_, i) => `w${i}`).join(' ');
    const preview = truncateToWordLimit(long);
    assert.equal(preview.truncated, true);
    assert.equal(preview.text.replace('…', '').split(' ').length, POST_PREVIEW_WORD_LIMIT);
  });
});

describe('Extended Post page wiring', () => {
  it('post cards preview the body by word count and open the post through the navigation context', () => {
    const card = source('components/post-card.tsx');
    assert.match(card, /truncateToWordLimit\(post\.body\)/);
    assert.match(card, /usePostDetailNavigation\(\)/);
    assert.match(card, /openPostDetail\(post\)/);
    assert.match(card, /onPress=\{handleOpen\}/);
    // Outside the native pager (web, standalone screens) the context falls back to the route.
    assert.match(source('context/post-detail-navigation-context.tsx'), /pathname: '\/posts\/\[id\]'/);
    // The old per-variant line clamp on the body is replaced by the word budget.
    assert.doesNotMatch(card, /numberOfLines=\{isGrid \? 4/);
  });

  it('the root stack registers the posts/[id] route', () => {
    assert.match(source('app/_layout.tsx'), /name="posts\/\[id\]"/);
  });

  it('the detail page renders the full, untruncated body from live feed state', () => {
    const detail = source('components/post-detail-view.tsx');
    assert.match(detail, /useFeed\(\)/);
    assert.match(detail, /\{post\.body\.trim\(\)\}/);
    assert.doesNotMatch(detail, /truncateToWordLimit/);
    assert.match(detail, /Post not found/);
  });

  it('the detail page uses a social post layout with no cards, banner or details list', () => {
    const detail = source('components/post-detail-view.tsx');
    assert.doesNotMatch(detail, /<Card/);
    assert.doesNotMatch(detail, /components\/ui\/card/);
    assert.doesNotMatch(detail, /PostBannerImage/);
    assert.doesNotMatch(detail, /SectionHeader/);
    // Author row: club monogram and follow shortcut.
    assert.match(detail, /<Avatar /);
    assert.match(detail, /<FollowButton/);
    // Facts as pills; headline left-aligned (no centered masthead).
    assert.match(detail, /<InfoPill /);
    assert.doesNotMatch(detail, /textAlign: 'center',\s*\},\s*body/);
    assert.doesNotMatch(detail, /title: \{[^}]*textAlign/);
  });

  it('the post page shows only a floating back button, with no maroon masthead', () => {
    const route = source('app/posts/[id].tsx');
    assert.match(route, /header=\{<FloatingBackHeader /);
    assert.match(route, /fadeOnScroll=\{false\}/);
    assert.doesNotMatch(route, /<AppHeader/);

    const tabs = source('components/app-tabs.tsx');
    assert.match(tabs, /header=\{isPostOpen \? \(\s*\/\/[^\n]*\n[^\n]*\n\s*<FloatingBackHeader /);
    assert.match(tabs, /fadeOnScroll=\{!isPostOpen\}/);
    assert.doesNotMatch(tabs, /title: postMeta\.defaultTitle/, 'the "Post" masthead branch is gone');

    // Content starts just below the button, and the transparent header keeps the masthead height
    // so pages sliding underneath never jump.
    assert.match(source('components/post-detail-view.tsx'), /topInset=\{topInset\}/);
    const floating = source('components/ui/floating-back-header.tsx');
    assert.match(floating, /height: getAppHeaderHeight\(insets\.top\)/);
    assert.match(floating, /pointerEvents="box-none"/);
  });

  it('card and detail page share banner, badge and timestamp parts instead of duplicating them', () => {
    for (const file of ['components/post-card.tsx', 'components/post-detail-view.tsx']) {
      const text = source(file);
      assert.match(text, /from '@\/components\/post-card-parts'/, `${file} should use shared post parts`);
      assert.doesNotMatch(text, /from 'expo-image'/, `${file} should render banners via PostBannerImage`);
    }
  });
});

describe('Extended Post phantom tabs', () => {
  const feedState: PhantomTabState = {
    pathname: '/',
    activeIndex: 0,
    isClaimSetupOpen: false,
    clubsLevel: 0,
    showClubsDirectory: false,
    showClubDetail: false,
    isActivityOpen: false,
    showActivity: false,
    hasActiveClubId: false,
  };
  const clubState: PhantomTabState = {
    ...feedState,
    clubsLevel: 2,
    showClubsDirectory: true,
    showClubDetail: true,
    hasActiveClubId: true,
  };

  it('registers a feed post page beside the feed and a club post page beside Club Detail', () => {
    const feed = PHANTOM_TABS['post-detail'];
    const club = PHANTOM_TABS['club-post-detail'];
    assert.deepEqual([feed.rootPath, feed.parentSlotIndex, feed.slotIndex], ['/', 0, 1]);
    assert.deepEqual([club.rootPath, club.parentSlotIndex, club.slotIndex], ['/', PHANTOM_TABS['club-detail'].slotIndex, 3]);
    assert.ok(feed.backA11yLabel && club.backA11yLabel);
  });

  it('reports the open post page above the page that opened it', () => {
    assert.equal(getActivePhantomTab({ ...feedState, isPostOpen: true, postSlot: 1 })?.id, 'post-detail');
    assert.equal(getActivePhantomTab({ ...clubState, isPostOpen: true, postSlot: 3 })?.id, 'club-post-detail');
    // Once closing starts, the parent page is active again.
    assert.equal(getActivePhantomTab({ ...clubState, isPostOpen: false, postSlot: 3 })?.id, 'club-detail');
    assert.equal(getActivePhantomTab({ ...feedState, isPostOpen: false, postSlot: 1 }), null);
  });

  it('keeps the post slot through its exit slide and blanks every slot after it', () => {
    assert.equal(getBlankAfterSlot({ ...feedState, isPostOpen: true, postSlot: 1 }), 1);
    assert.equal(getBlankAfterSlot({ ...feedState, isPostOpen: false, postSlot: 1 }), 1);
    // From Club Detail the post needs slot 3, which Club Detail alone would blank.
    assert.equal(getBlankAfterSlot(clubState), 2);
    assert.equal(getBlankAfterSlot({ ...clubState, isPostOpen: true, postSlot: 3 }), 3);
    assert.equal(getBlankAfterSlot({ ...feedState, postSlot: null }), null);
  });

  it('the native pager hosts post pages with their own swipe-back and Back handling', () => {
    const tabs = source('components/app-tabs.tsx');
    assert.match(tabs, /PHANTOM_TABS\['post-detail'\]/);
    assert.match(tabs, /PHANTOM_TABS\['club-post-detail'\]/);
    assert.match(tabs, /parentBottomBarOffset: 120/, 'Club Detail keeps the bottom bar hidden on return');
    assert.match(tabs, /<PostDetailNavigationProvider value=\{postNavigationValue\}>/);
    assert.match(tabs, /gesture=\{postPage\.contentGesture\}/);
    assert.match(tabs, /\.enabled\(!campusMap\.mounted && !isPostMounted\)/);
    assert.match(tabs, /if \(isClubPostMountedShared\.value\) \{\s*closeClubPost\(\);/);
  });
});
