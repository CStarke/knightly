import { Platform } from 'react-native';

import type { MaterialSymbolName, SfSymbolName } from '@/components/ui/icon';

export type FeedCategory =
  | 'Academics'
  | 'Athletics'
  | 'Career'
  | 'Culture'
  | 'Faith'
  | 'Gaming'
  | 'Music'
  | 'Official'
  | 'Outdoors'
  | 'Service'
  | 'Social'
  | 'The Arts'
  | 'Wellness';

export const feedCategories: FeedCategory[] = [
  'Academics',
  'Athletics',
  'Career',
  'Culture',
  'Faith',
  'Gaming',
  'Music',
  'Official',
  'Outdoors',
  'Service',
  'Social',
  'The Arts',
  'Wellness',
];

export type Post = {
  /** Canceled posts remain visible. Missing values on older cached posts mean false. */
  isCancelled?: boolean;
  id: string;
  /** Primary club or department ID matching CALVIN_CLUBS. */
  clubId?: string;
  /** Club, department, or office that posted. */
  org: string;
  /** Monogram shown in the post avatar. */
  mark?: string;
  postedAt: string;
  category: FeedCategory;
  /** UTC Epoch timestamp (ms) when post was published */
  createdAt?: number;
  /** Monotonic timestamp (ms) for clock-tamper immunity during active session */
  monotonicCreatedAt?: number;
  headline: string;
  body: string;
  when?: string;
  where?: string;
  /** Hero stock photo URL */
  image?: string;
  /** Student follows this org, so it shows up in For You. */
  followed: boolean;
  /** Open to all of campus, so it shows up in For You regardless of follows. */
  campusWide: boolean;
  /** Poster gradient fallback colors. */
  colors?: [string, string];
  sf?: SfSymbolName;
  md?: MaterialSymbolName;
};



/**
 * Resolves a reliable numeric timestamp (UTC ms) for sorting posts.
 * Checks the numeric createdAt epoch first, falling back to parsing the postedAt ISO string.
 * Returns 0 if unparseable to safely place invalid records at the bottom of the feed.
 */
export function getPostTimestamp(post: Post): number {
  // Use numeric epoch ms if already stored on the post object
  if (typeof post.createdAt === 'number' && !isNaN(post.createdAt) && post.createdAt > 0) {
    return post.createdAt;
  }
  // Otherwise parse the ISO 8601 date string to epoch milliseconds
  const parsed = new Date(post.postedAt).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Sorts posts in descending chronological order (newest at the top).
 * Copies the array with spread syntax to avoid in-place mutation of the input list.
 */
export function sortPostsByDate(postList: Post[]): Post[] {
  // Parse legacy ISO timestamps once per post, rather than during every sort comparison.
  // Descending timestamp retains the original order for ties and never mutates the source list.
  return postList.map((post) => ({ post, timestamp: getPostTimestamp(post) }))
    .sort((a, b) => b.timestamp - a.timestamp)
    .map(({ post }) => post);
}

/**
 * Filters the feed for the "Following" view, always including campus-wide announcements.
 * Returns the filtered posts sorted in descending chronological order (newest at the top).
 */
export function forYouPosts(
  isFollowing?: (clubId: string) => boolean,
  postList: Post[] = []
) {
  let list: Post[];
  if (!isFollowing) {
    // If no follower state callback is provided, show followed posts and campus-wide alerts
    list = postList.filter((post) => post.followed || post.campusWide);
  } else {
    // Check if post is campus-wide or belongs to a club followed by the student
    list = postList.filter((post) => {
      if (post.campusWide) return true;
      const clubId = post.clubId ?? post.org.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return isFollowing(clubId);
    });
  }
  // Ensure the filtered following feed is sorted newest-first
  return sortPostsByDate(list);
}

/**
 * Filters posts by search query text across title, body, organization, and location,
 * optionally constrained to a specific category. Returns matching posts sorted newest-first.
 */
export function searchPosts(
  query: string,
  category: FeedCategory | 'All',
  postList: Post[] = []
) {
  // Normalize search needle to lowercase for case-insensitive matching
  const needle = query.trim().toLowerCase();

  const filtered = postList.filter((post) => {
    // Check category match (or pass everything if "All" is selected)
    const matchesCategory = category === 'All' || post.category === category;
    // Check if query matches headline, body text, organization, category, or location
    const matchesQuery =
      needle.length === 0 ||
      post.headline.toLowerCase().includes(needle) ||
      post.body.toLowerCase().includes(needle) ||
      post.org.toLowerCase().includes(needle) ||
      post.category.toLowerCase().includes(needle) ||
      (post.where ?? '').toLowerCase().includes(needle);

    return matchesCategory && matchesQuery;
  });

  // Ensure matching search results are presented newest-first
  return sortPostsByDate(filtered);
}

/**
 * Retrieves all announcements published by a specific student organization or club.
 * Matches by explicit clubId or fallback org slug, sorted newest-first.
 */
export function getPostsByClubId(clubId: string, postList: Post[] = []): Post[] {
  const cleanId = clubId.trim().toLowerCase();
  // Filter for posts whose clubId or slugified org name matches the requested club ID
  const filtered = postList.filter(
    (post) =>
      (post.clubId && post.clubId.toLowerCase() === cleanId) ||
      post.org.toLowerCase().replace(/[^a-z0-9]+/g, '-') === cleanId
  );
  // Guarantee reverse-chronological order on the club's profile announcement feed
  return sortPostsByDate(filtered);
}


/**
 * Resolves the responsive column count for the Knightly Campus Feed.
 *
 * ARCHITECTURAL INVARIANT & MOBILE ERGONOMICS:
 * - Mobile Phones (< 768px): Strictly 1 singular column (`numColumns = 1`) on both native app and mobile web.
 *   Guarantees full-width readability on handheld phone displays (iOS and Android), ensuring
 *   announcement flyers, event dates, venues, and headlines are unconstrained by cramped horizontal columns.
 * - Tablet / Responsive Web (768px - 899px): 2 uniform columns.
 * - Standard Desktop (900px - 1399px): 3 uniform columns.
 * - Wide Desktop (1400px - 1799px): 4 uniform columns.
 * - Extra-Wide / Ultrawide Monitors (>= 1800px): 5 uniform columns (strictly capped at 5).
 *
 * @param width - The current window or viewport width in logical pixels.
 * @param platform - Platform operating system string (defaults to Platform.OS).
 * @returns 1 for mobile viewports, or 2 to 5 for web displays depending on width.
 */
export function resolveFeedColumnCount(
  width: number,
  platform: string = Platform.OS
): number {
  // Mobile phones on both native app and mobile web strictly use 1 singular column
  if (platform !== 'web' || width < 768) {
    return 1;
  }

  // Extra-wide / ultrawide monitors (capped at 5)
  if (width >= 1800) return 5;
  // Wide desktop monitors
  if (width >= 1400) return 4;
  // Standard desktop / laptop screens
  if (width >= 900) return 3;
  // Tablet and narrow split-screen web
  return 2;
}

/**
 * Criteria for filtering posts in the Knightly Campus Feed.
 */
export interface FeedFilterCriteria {
  /** Feed scope: 'All' / 'ALL CLUBS' / 'All Campus' / 'ALL CAMPUS' includes all campus announcements and clubs; 'Following' / 'FOLLOWING' filters to followed clubs + campus-wide. */
  scope: 'All' | 'Following' | 'ALL CLUBS' | 'FOLLOWING' | 'All Campus' | 'ALL CAMPUS';
  /** Optional array of active categories. When empty or omitted, all categories are included. */
  categories?: (FeedCategory | 'All')[];
  /** Optional search query needle matched against title, body, organization, category, and venue. */
  query?: string;
  /** Optional callback returning whether the current user follows a given club ID. */
  isFollowing?: (clubId: string) => boolean;
}

/**
 * Filters and chronologically sorts posts according to audience scope, topic categories, and search query.
 *
 * ARCHITECTURAL SPECIFICATION & RATIONALE:
 * - Scope Independence: Decouples the primary audience scope ("All" / "All Campus" vs "Following")
 *   from topical interest filtering. A student can browse "All Campus" events with "Athletics", or switch to
 *   "Following" events with "Athletics".
 * - Union Category Matching: When multiple categories are active, posts matching ANY of the active
 *   categories pass through (set union). When no categories are selected or 'All' is present, all categories are included.
 * - Essential Campus-Wide Invariant: Crucial university notifications (weather alerts, student senate elections)
 *   are marked `campusWide = true` and are always delivered even in "Following" scope.
 * - Server-Authoritative Timestamps: All results are guaranteed to return sorted newest-first using
 *   server-assigned timestamps.
 *
 * @param postList - Raw list of posts to filter.
 * @param criteria - Filtering criteria containing scope, categories, search text, and follow checker.
 * @returns Filtered, sorted list of posts.
 */
export function filterFeedPosts(
  postList: Post[],
  criteria: FeedFilterCriteria
): Post[] {
  const { scope, categories = [], query = '', isFollowing } = criteria;
  const needle = query.trim().toLowerCase();
  const hasFollowing = scope === 'Following' || scope === 'FOLLOWING';
  // Strip out the 'All' pseudo-category if present so it doesn't restrict specific categories
  const cleanedCategories = categories.filter((c): c is FeedCategory => c !== 'All');
  const hasCategoryFilter = cleanedCategories.length > 0;

  // Step 1: Filter posts matching scope, categories, and keyword query
  const filtered = postList.filter((post) => {
    // Sub-step A: Check audience scope (Following requires followed club affiliation or campus-wide flag)
    if (hasFollowing && isFollowing) {
      const clubId = post.clubId ?? post.org.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const matchesFollow = post.campusWide || isFollowing(clubId);
      if (!matchesFollow) return false;
    }

    // Sub-step B: Check category match (OR union across all active categories)
    if (hasCategoryFilter) {
      if (!cleanedCategories.includes(post.category)) return false;
    }

    // Sub-step C: Check keyword query across title, body, org, category, and location
    if (needle.length > 0) {
      const matchesQuery =
        post.headline.toLowerCase().includes(needle) ||
        post.body.toLowerCase().includes(needle) ||
        post.org.toLowerCase().includes(needle) ||
        post.category.toLowerCase().includes(needle) ||
        (post.where ?? '').toLowerCase().includes(needle);
      if (!matchesQuery) return false;
    }

    return true;
  });

  // Step 2: Return reverse-chronologically sorted posts
  return sortPostsByDate(filtered);
}


