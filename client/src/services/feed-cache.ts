import { feedCategories, type Post } from '@/data/feed';

const FEED_CACHE_KEY = 'knightly_api_posts_v1';
const LEGACY_AUTHORED_KEY = 'knightly_local_authored_posts';
let memoryCache: Post[] = [];

/** Checks stored records before allowing malformed browser data into feed rendering. */
function isCachedPost(value: unknown): value is Post {
  if (!value || typeof value !== 'object') return false;
  const post = value as Post;
  return ['id', 'org', 'headline', 'body', 'postedAt'].every(key =>
    typeof post[key as keyof Post] === 'string'
  ) && feedCategories.includes(post.category)
    && typeof post.followed === 'boolean' && typeof post.campusWide === 'boolean';
}

/**
 * Loads only previously confirmed API posts, preserving their server timestamps.
 * Browser storage survives reloads; the memory cache covers this native app session.
 * Legacy authored records migrate only if they have a server UUID, excluding p-local drafts.
 * @returns Valid cached API posts, or an empty list when storage is missing or corrupt.
 */
export function loadCachedFeedPosts(): Post[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return memoryCache;
    const raw = window.localStorage.getItem(FEED_CACHE_KEY);
    const legacy = raw === null;
    const parsed: unknown = JSON.parse(raw ?? window.localStorage.getItem(LEGACY_AUTHORED_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    // Old authored caches mixed unsubmitted drafts with API-confirmed database UUIDs.
    return parsed.filter(isCachedPost).filter(post => !legacy
      || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(post.id));
  } catch {
    return memoryCache;
  }
}

/**
 * Caches the latest API-derived feed, including successful empty results and mutations.
 * @param posts - Server-confirmed posts only; never seed data or optimistic drafts.
 * Storage denial/quota errors keep the in-session cache usable without interrupting the feed.
 */
export function persistCachedFeedPosts(posts: Post[]): void {
  memoryCache = posts;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(FEED_CACHE_KEY, JSON.stringify(posts));
    }
  } catch {
    // The in-session cache remains available when persistent storage is unavailable.
  }
}
