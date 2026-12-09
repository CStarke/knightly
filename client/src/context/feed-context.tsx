/**
 * Campus Feed State & Post Publishing Context
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Knightly's home screen displays an aggregated campus life feed containing flyers, announcements,
 * and event invitations from university departments and registered student organizations.
 *
 * This context manages the live stream of posts, coordinating between:
 * 1. API posts and cached API records available during network failures.
 * 2. Newly authored posts published by student leaders in the `Create Post` composer.
 * 3. Follow state synchronization (ensuring published posts appear in the user's Following feed).
 * 4. Account-scoped saved posts bookmarking with O(1) Set lookups and local persistence.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { sortPostsByDate, type Post } from '@/data/feed';
import { useClubFollow } from '@/context/club-follow-context';
import { AuthContext } from '@/context/auth-context';
import type { Club } from '@/data/clubs';
import { loadCachedFeedPosts, persistCachedFeedPosts } from '@/services/feed-cache';

import { cancelPostApi } from '@/services/post-cancel-api';
import { editPostApi, type PostTextChanges } from '@/services/post-edit-api';
import { fetchFeedPostsDetailed, createPostApi, deletePostApi } from '@/services/posts-api';

export type CreatePostInput = {
  club: Club;
  title: string;
  description: string;
  image?: string;
  when?: string;
  where?: string;
};

type FeedContextType = {
  posts: Post[];
  createPost: (input: CreatePostInput) => Promise<Post>;
  deletePost: (id: string) => Promise<void>;
  cancelPost: (id: string) => Promise<void>;
  editPost: (id: string, changes: PostTextChanges) => Promise<void>;

  // Posts saved by the individual student (personal bookmarking)
  savedPosts: Post[];
  toggleSavePost: (id: string) => void;
  isPostSaved: (id: string) => boolean;

  // Backward-compatibility aliases for favorites
  favoritePosts: Post[];
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;

  // Manual and pull-to-refresh actions (US-N06)
  refreshFeed: () => Promise<void>;
  isRefreshing: boolean;

  // Loading, error, and retry states (US-N07)
  isLoading: boolean;
  error: string | null;
  retryFeed: () => Promise<void>;
  clearError: () => void;
};

const FeedContext = createContext<FeedContextType | null>(null);

/**
 * Builds a user-isolated storage key for saved posts.
 *
 * WHY NAMESPACING & STUDENT PRIVACY:
 * Saved posts are personal bookmarks for individual students, NOT a social liking system.
 * Namespacing storage keys prevents saved posts from leaking across accounts when multiple students
 * share a device or sign in successively.
 */
export function getSavedPostsStorageKey(
  user: { id?: string; username?: string } | null
): string {
  const accountId = user ? (user.username || user.id || 'default').toLowerCase() : 'guest';
  return `knightly_saved_posts_${accountId}`;
}

const inMemorySavedPostIds: Record<string, string[]> = {};

/**
 * Loads saved post IDs partitioned by student account.
 */
export function loadSavedPostIds(
  user: { id?: string; username?: string } | null
): string[] {
  const accountId = user ? (user.username || user.id || 'default').toLowerCase() : 'guest';
  if (inMemorySavedPostIds[accountId] !== undefined) {
    return inMemorySavedPostIds[accountId];
  }
  if (typeof window === 'undefined' || !window.localStorage) {
    inMemorySavedPostIds[accountId] = [];
    return [];
  }
  try {
    const raw = window.localStorage.getItem(getSavedPostsStorageKey(user));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        inMemorySavedPostIds[accountId] = parsed;
        return parsed;
      }
    }
  } catch {
    // In case of parsing errors or quota exceptions, fallback gracefully
  }
  inMemorySavedPostIds[accountId] = [];
  return [];
}

/**
 * Persists saved post IDs to localStorage and in-memory cache.
 */
export function persistSavedPostIds(
  user: { id?: string; username?: string } | null,
  ids: string[]
): void {
  const accountId = user ? (user.username || user.id || 'default').toLowerCase() : 'guest';
  inMemorySavedPostIds[accountId] = ids;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(getSavedPostsStorageKey(user), JSON.stringify(ids));
    } catch {
      // Ignore quota exceptions
    }
  }
}

export function FeedProvider({ children }: { children: React.ReactNode }) {
  const auth = useContext(AuthContext);
  const user = auth?.user ?? null;
  const savedAccountKey = getSavedPostsStorageKey(user);
  const savedAccountKeyRef = useRef(savedAccountKey);
  savedAccountKeyRef.current = savedAccountKey;

  // A successful post mutation invalidates older in-flight refresh snapshots.
  const postMutationRevision = useRef(0);
  const [feedPosts, setFeedPosts] = useState<Post[]>(loadCachedFeedPosts);
  // Maintain saved post IDs in a Set for guaranteed O(1) constant-time membership lookups
  // during fast 60fps scrolling (matching the ClubFollowContext architectural invariant).
  const [savedIds, setSavedIds] = useState<Set<string>>(() => {
    return new Set(loadSavedPostIds(user));
  });

  // Re-synchronize saved posts whenever the authenticated student changes
  useEffect(() => {
    setSavedIds(new Set(loadSavedPostIds(user)));
  }, [savedAccountKey]);

  // Toggle saving a post with persistent storage scoped to student account
  const toggleSavePost = useCallback(
    (id: string) => {
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }
        persistSavedPostIds(user, Array.from(next));
        return next;
      });
    },
    [savedAccountKey]
  );

  // O(1) membership check
  const isPostSaved = useCallback(
    (id: string) => savedIds.has(id),
    [savedIds]
  );

  // Memoized array of saved Post objects for the Saved feed view
  const savedPosts = useMemo(
    () => feedPosts.filter((post) => savedIds.has(post.id)),
    [feedPosts, savedIds]
  );

  const { isFollowing, toggleFollow } = useClubFollow();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Only cached API records and successful API responses enter feedPosts.
  // Persist the full feed so browsing still works after an offline reload.
  useEffect(() => {
    persistCachedFeedPosts(feedPosts);
  }, [feedPosts]);

  /**
   * Refreshes the feed by querying fresh posts from the backend API.
   *
   * Successful API snapshots replace cached data, including empty responses.
   *
   * OFFLINE RESILIENCE:
   * Wrapped in try/catch to ensure the app never crashes when the server is unreachable.
   */
  const refreshFeed = useCallback(async () => {
    const revision = postMutationRevision.current;
    setIsRefreshing(true);
    try {
      const result = await fetchFeedPostsDetailed({}, feedPosts);
      if (result.isError) {
        setError(result.errorMessage || 'Unable to connect to campus network');
      } else {
        setError(null);
        if (revision === postMutationRevision.current) {
          setFeedPosts(sortPostsByDate(result.posts));
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to connect to campus network');
    } finally {
      setIsRefreshing(false);
    }
  }, [feedPosts]);

  /**
   * Retries loading feed posts after a failure, clearing the error before refetching.
   */
  const retryFeed = useCallback(async () => {
    setError(null);
    await refreshFeed();
  }, [refreshFeed]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Load the unified posts API on mount; cached API records remain visible on errors.
  useEffect(() => {
    let mounted = true;
    const revision = postMutationRevision.current;
    setIsLoading(true);
    fetchFeedPostsDetailed({}, feedPosts).then((result) => {
      if (!mounted) return;
      setIsLoading(false);
      if (result.isError) {
        setError(result.errorMessage || 'Unable to connect to campus network');
      } else {
        setError(null);
        if (revision === postMutationRevision.current) {
          setFeedPosts(sortPostsByDate(result.posts));
        }
      }
    }).catch((err: any) => {
      if (mounted) {
        setIsLoading(false);
        setError(err?.message || 'Unable to connect to campus network');
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  /**
   * Publishes through the API before adding a card or reporting success.
   * Server UUIDs and publication timestamps remain authoritative; failed requests keep the draft.
   * @param input - Club identity and composer content, without client creation timestamps.
   * @returns The server-confirmed post, sorted into the feed newest-first.
   */
  const createPost = useCallback(
    async (input: CreatePostInput): Promise<Post> => {
      const { club, title, description, image, when, where } = input;
      // Step 1: Send the draft and await the server-assigned identity and timestamps.
      const serverPost = await createPostApi({
        clubId: club.id,
        authorStudentId: user?.id || user?.studentId || '',
        orgName: club.name,
        mark: club.mark,
        headline: title.trim(),
        body: description.trim(),
        category: club.category,
        whenText: when?.trim() || undefined,
        whereText: where?.trim() || undefined,
        imageUrl: image?.trim() || undefined,
        campusWide: Boolean(club.isDepartment),
      });
      if (!serverPost) throw new Error('Unable to publish the post. Check your connection and try again.');

      // Step 2: Protect the confirmed write from older refreshes and cache it through feed state.
      postMutationRevision.current += 1;
      setFeedPosts(previous => sortPostsByDate([
        serverPost, ...previous.filter(post => post.id !== serverPost.id),
      ]));

      // Step 3: Follow the organization only after publishing succeeds.
      if (!isFollowing(club.id)) toggleFollow(club.id);
      return serverPost;
    },
    [isFollowing, toggleFollow, user]
  );

  /** Save first, then update all feed/saved views and the API cache. */
  const editPost = useCallback(async (id: string, changes: PostTextChanges) => {
    const studentId = user?.id || user?.studentId;
    if (!studentId) throw new Error('Sign in before editing a post.');
    const updated = await editPostApi(id, studentId, changes);
    postMutationRevision.current += 1;
    // A delayed edit response must not undo a cancellation already confirmed locally.
    setFeedPosts((previous) => previous.map((post) =>
      post.id === id ? { ...updated, isCancelled: post.isCancelled || updated.isCancelled } : post
    ));
  }, [user]);

  /** Confirm server cancellation before marking cards and cached API posts. */
  const cancelPost = useCallback(async (id: string) => {
    const studentId = user?.id || user?.studentId;
    if (!studentId) throw new Error('Sign in before canceling a post.');
    await cancelPostApi(id, studentId);
    postMutationRevision.current += 1;
    // Merge only the cancellation flag so a concurrent text edit is preserved.
    setFeedPosts((previous) => previous.map((post) =>
      post.id === id ? { ...post, isCancelled: true } : post
    ));
  }, [user]);

  /** Remove the post and this account's bookmark only after the server confirms deletion. */
  const deletePost = useCallback(async (id: string) => {
    const studentId = user?.id || user?.studentId;
    if (!studentId) throw new Error('Sign in before deleting a post.');
    const deleted = await deletePostApi(id, studentId);
    if (!deleted) throw new Error('Unable to delete the post. Check your connection and club leadership, then retry.');

    // Invalidate older refreshes so they cannot reinsert the deleted card.
    postMutationRevision.current += 1;
    setFeedPosts((previous) => previous.filter((post) => post.id !== id));
    persistSavedPostIds(user, loadSavedPostIds(user).filter((savedId) => savedId !== id));
    // A user may sign out during the request. Only alter the originating account's saved list.
    if (savedAccountKeyRef.current === savedAccountKey) {
      setSavedIds((previous) => {
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
    }
  }, [user, savedAccountKey]);

  const value = useMemo(
    () => ({
      posts: feedPosts,
      createPost,
      editPost,
      cancelPost,
      deletePost,

      savedPosts,
      toggleSavePost,
      isPostSaved,

      // Backward compatibility aliases
      favoritePosts: savedPosts,
      toggleFavorite: toggleSavePost,
      isFavorite: isPostSaved,

      // Manual and pull-to-refresh actions (US-N06)
      refreshFeed,
      isRefreshing,

      // Loading, error, and retry states (US-N07)
      isLoading,
      error,
      retryFeed,
      clearError,
    }),
    [
      feedPosts,
      createPost,
      editPost,
      cancelPost,
      deletePost,
      savedPosts,
      toggleSavePost,
      isPostSaved,
      refreshFeed,
      isRefreshing,
      isLoading,
      error,
      retryFeed,
      clearError,
    ]
  );

  return <FeedContext.Provider value={value}>{children}</FeedContext.Provider>;
}

export function useFeed() {
  const context = useContext(FeedContext);
  if (!context) {
    throw new Error('useFeed must be used within a FeedProvider');
  }
  return context;
}

export function useOptionalFeed() {
  return useContext(FeedContext);
}
