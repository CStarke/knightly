import { createTimedFetch } from '@/services/timed-fetch';

/**
 * Posts & Unified Feed API Client Service
 *
 * ARCHITECTURAL RATIONALE:
 * Provides client-side interface to the server's Unified Posts API (`/api/posts`),
 * synchronizing student-authored flyers and scraped campus announcements with Supabase.
 *
 * OFFLINE RESILIENCE & SPRINT 1 SLO (SC2):
 * Knightly must NEVER crash when the backend server is offline or unavailable.
 * Network failures preserve previously fetched API posts without introducing demo data.
 * Feed reads use a five-second deadline so offline requests finish predictably.
 */

import type { Post } from '@/data/feed';
import { API_BASE_URL } from '@/services/api-config';
import { loadCachedFeedPosts } from '@/services/feed-cache';
import { adaptDatabasePostToClientPost, type DatabasePostRow } from '@/utils/post-database-adapter';

export interface FetchPostsOptions {
  category?: string;
  search?: string;
  limit?: number;
  offset?: number;
  /** Optional callback invoked when the network request fails or times out. */
  onError?: (error: Error) => void;
}

export type FetchFeedPostsResult = {
  posts: Post[];
  isError: boolean;
  errorMessage?: string;
};

export interface CreatePostPayload {
  clubId?: string;
  authorStudentId?: string;
  orgName: string;
  mark?: string;
  headline: string;
  body: string;
  category: string;
  whenText?: string;
  whereText?: string;
  imageUrl?: string;
  campusWide?: boolean;
}

/**
 * Fetches published posts from the unified Supabase database via the REST API with detailed error reporting.
 * Preserves cached API posts on failure. A successful empty response clears the feed.
 *
 * @param options - Query filters, pagination, and error callback
 * @param fallbackPosts - Previously fetched API posts to preserve during offline state
 * @returns FetchFeedPostsResult containing posts, error flag, and optional error message
 */
export async function fetchFeedPostsDetailed(
  options: FetchPostsOptions = {},
  fallbackPosts?: Post[]
): Promise<FetchFeedPostsResult> {
  let isError = false;
  let errorMessage: string | undefined;

  try {
    const request = createTimedFetch(5000);

    const queryParams = new URLSearchParams();
    if (options.category && options.category.toLowerCase() !== 'all') {
      queryParams.set('category', options.category);
    }
    if (options.search) {
      queryParams.set('search', options.search);
    }
    if (options.limit) {
      queryParams.set('limit', String(options.limit));
    }
    if (options.offset) {
      queryParams.set('offset', String(options.offset));
    }

    const url = `${API_BASE_URL}/posts${queryParams.toString() ? `?${queryParams.toString()}` : ''}`;
    const res = await request(url, {});

    if (res.ok) {
      const rows: DatabasePostRow[] = await res.json();
      if (!Array.isArray(rows)) throw new Error('Server returned an invalid posts response');
      return {
        posts: rows.map(adaptDatabasePostToClientPost),
        isError: false,
      };
    } else {
      isError = true;
      errorMessage = `Server returned status ${res.status}`;
      options.onError?.(new Error(errorMessage));
    }
  } catch (err: any) {
    isError = true;
    errorMessage = err?.message || 'Network request failed';
    options.onError?.(err instanceof Error ? err : new Error(errorMessage));
  }

  // Preserve the exact cached records and timestamps; a first offline visit has no posts.
  return {
    posts: fallbackPosts ?? loadCachedFeedPosts(),
    isError,
    errorMessage,
  };
}

/**
 * Fetches published posts from the unified Supabase database via the REST API.
 * Returns cached API posts if unreachable, or an empty list without a cache.
 *
 * @param options - Query filters and pagination
 * @param fallbackPosts - Optional in-memory posts to preserve during offline state
 * @returns Array of Post objects ready for feed display
 */
export async function fetchFeedPosts(
  options: FetchPostsOptions = {},
  fallbackPosts?: Post[]
): Promise<Post[]> {
  const result = await fetchFeedPostsDetailed(options, fallbackPosts);
  return result.posts;
}

/**
 * Publishes a student flyer to Supabase via the backend API.
 * Guarantees server-authoritative timestamps and student author accountability.
 *
 * @param payload - Post details
 * @returns Newly created Post object with server-assigned UUID and timestamps
 */
export async function createPostApi(payload: CreatePostPayload): Promise<Post | null> {
  try {
    const request = createTimedFetch(8000);

    const res = await request(`${API_BASE_URL}/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const createdRow: DatabasePostRow = await res.json();
      return adaptDatabasePostToClientPost(createdRow);
    } else {
      const errorJson = await res.json().catch(() => ({}));
      console.warn('[posts-api.createPostApi] Server rejected post:', res.status, errorJson);
    }
  } catch (err: any) {
    // Return null so the composer can retain the draft without showing an unpublished post.
    console.warn('[posts-api.createPostApi] Network / offline error:', err?.message || err);
  }

  return null;
}

/** Result of a delete request, carrying the server's reason on failure. */
export type DeletePostResult = {
  deleted: boolean;
  /** Server-provided (or network) failure reason, suitable for display. */
  error?: string;
};

/**
 * Deletes a post via the REST API and reports why a failure happened.
 *
 * WHY DETAILED: The server distinguishes "not a leader" (403), "changed" (409)
 * and outages; surfacing its message lets the dialog tell the leader what to do
 * instead of a generic connectivity hint.
 *
 * @param id - Post UUID
 * @param studentId - Prototype identity, verified against club leadership or authorship on the server
 * @returns `deleted: true` if removed or already absent (404 POST_NOT_FOUND after a retry)
 */
export async function deletePostApiDetailed(id: string, studentId?: string): Promise<DeletePostResult> {
  if (!studentId?.trim()) return { deleted: false, error: 'Sign in before deleting a post.' };
  try {
    const request = createTimedFetch(5000);

    const res = await request(`${API_BASE_URL}/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId }),
    });

    const result = await res.json().catch(() => null);
    // Step 1: Success, or the post is already gone (the desired end state).
    if ((res.ok && result?.success === true)
        || (res.status === 404 && result?.code === 'POST_NOT_FOUND')) {
      return { deleted: true };
    }
    // Step 2: Prefer the server's explanation when it sent one.
    return {
      deleted: false,
      error: typeof result?.error === 'string' && result.error.trim()
        ? result.error
        : `Unable to delete the post (server returned ${res.status}).`,
    };
  } catch {
    return { deleted: false, error: 'Unable to reach the server. Check your connection and try again.' };
  }
}

/**
 * Deletes a post from the Supabase database via the REST API.
 *
 * @param id - Post UUID
 * @param studentId - Prototype identity, verified against club leadership on the server
 * @returns True if deleted or confirmed absent after a retry
 */
export async function deletePostApi(id: string, studentId?: string): Promise<boolean> {
  return (await deletePostApiDetailed(id, studentId)).deleted;
}
