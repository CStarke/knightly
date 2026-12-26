import { createContext, useContext, type ReactElement, type ReactNode } from 'react';
import { router } from 'expo-router';

import type { Post } from '@/data/feed';

/** The post fields needed to open the Extended Post page and title its header. */
export type PostDetailTarget = Pick<Post, 'id' | 'org'>;

/** Opens the Extended Post page as a native phantom page, or through its route elsewhere. */
export type PostDetailNavigation = { openPostDetail: (post: PostDetailTarget) => void };

/**
 * Routed fallback: pushes `/posts/[id]`.
 *
 * WHY A ROUTE FALLBACK:
 * Web (`app-tabs.web.tsx`) navigates subpages through browser history, and standalone stack
 * screens such as `/clubs/[id]` sit outside the native pager. Neither mounts the provider below,
 * so their post cards keep working through the shared route.
 *
 * @param post - The post to open; only its `id` is used
 */
export function openPostDetailRoute(post: PostDetailTarget): void {
  router.push({ pathname: '/posts/[id]', params: { id: post.id } });
}

const PostDetailNavigationContext = createContext<PostDetailNavigation>({
  openPostDetail: openPostDetailRoute,
});

/** @returns A provider whose post cards open the Extended Post page inside the native pager. */
export function PostDetailNavigationProvider({ children, value }: {
  children: ReactNode;
  value: PostDetailNavigation;
}): ReactElement {
  return <PostDetailNavigationContext.Provider value={value}>{children}</PostDetailNavigationContext.Provider>;
}

/** @returns The platform's post entry action; defaults to routed navigation. */
export function usePostDetailNavigation(): PostDetailNavigation {
  return useContext(PostDetailNavigationContext);
}
