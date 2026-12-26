import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';

import type { Post } from '@/data/feed';

/** The post fields a share message is built from. */
export type ShareablePost = Pick<Post, 'id' | 'org' | 'headline' | 'when' | 'where' | 'isCancelled'>;

/** Text handed to the OS share sheet. */
export interface PostShareContent {
  /** Subject line (email, some Android targets). */
  title: string;
  /** Body text. Includes the link everywhere except iOS, which receives it via `url`. */
  message: string;
  /** Deep link to the post (e.g. `knightly://posts/<id>`, or the web URL on web). */
  url: string;
}

/** Outcome of {@link sharePost}, so buttons can give feedback. */
export type ShareOutcome = 'shared' | 'dismissed' | 'copied' | 'failed';

/**
 * Builds the post's link.
 *
 * WHY expo-linking: `createURL` returns the right form for each runtime: the `knightly://`
 * scheme in builds, `exp://` in Expo Go, and the current origin on web. The `/posts/[id]` route
 * exists on every platform, so the link always opens the Extended Post page.
 *
 * @param postId - The post's `id`
 * @returns An absolute URL to `/posts/<id>`
 */
export function buildPostUrl(postId: string): string {
  return Linking.createURL(`/posts/${encodeURIComponent(postId)}`);
}

/**
 * Composes the share text for a post.
 *
 * Format (blank parts are skipped):
 * ```
 * [Canceled] Headline
 * Org · When · Where
 * https://... (omitted on iOS, which attaches the link separately)
 * ```
 *
 * @param post - The post to share
 * @param url - The post link, usually from {@link buildPostUrl}
 * @param platform - Target OS; iOS gets the link in `url` so it isn't shown twice
 * @returns Title, message and url for `Share.share`
 */
export function buildPostShareContent(
  post: ShareablePost,
  url: string,
  platform: string = Platform.OS
): PostShareContent {
  // Step 1: Headline, flagged when the event is off so nobody shows up to a canceled event.
  const title = post.isCancelled ? `[Canceled] ${post.headline}` : post.headline;
  // Step 2: One context line of non-empty facts, joined with middots.
  const details = [post.org, post.when, post.where]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(' · ');
  // Step 3: iOS shows `message` and `url` side by side, so only other platforms inline the link.
  const lines = [title, details, platform === 'ios' ? '' : url].filter(Boolean);
  return { title, message: lines.join('\n'), url };
}

/** Platform services used by {@link sharePost}; injectable for tests. */
export interface ShareServices {
  share: typeof Share.share;
  platform: string;
  createUrl: (postId: string) => string;
  /** Web clipboard writer, used when the browser has no share sheet. */
  copyText?: (text: string) => Promise<void>;
}

const defaultServices = (): ShareServices => ({
  share: Share.share,
  platform: Platform.OS,
  createUrl: buildPostUrl,
  copyText:
    typeof navigator !== 'undefined' && navigator.clipboard?.writeText
      ? (text: string) => navigator.clipboard.writeText(text)
      : undefined,
});

/**
 * Opens the system share sheet for a post.
 *
 * Behavior:
 * - Native: opens the iOS/Android share sheet. Returns `dismissed` if the user closes it.
 * - Web: uses the browser share sheet when available. Browsers without one (most desktops)
 *   make `Share.share` throw, so the message is copied to the clipboard instead (`copied`).
 * - Never throws: unexpected failures return `failed`, keeping the feed crash-free.
 *
 * @param post - The post to share
 * @param services - Platform services (defaults to React Native + browser APIs)
 * @returns How the share ended
 */
export async function sharePost(
  post: ShareablePost,
  services: ShareServices = defaultServices()
): Promise<ShareOutcome> {
  const content = buildPostShareContent(post, services.createUrl(post.id), services.platform);
  try {
    const result = await services.share(
      { title: content.title, message: content.message, url: content.url },
      { subject: content.title, dialogTitle: 'Share post' }
    );
    // RN reports a closed sheet as 'dismissedAction' (iOS only; Android always reports shared).
    return result.action === 'dismissedAction' ? 'dismissed' : 'shared';
  } catch {
    // WHY CLIPBOARD FALLBACK (WEB ONLY): desktop browsers often lack navigator.share. Copying
    // the message still lets the student paste the post anywhere.
    if (services.platform === 'web' && services.copyText) {
      try {
        await services.copyText(content.message);
        return 'copied';
      } catch {
        return 'failed';
      }
    }
    return 'failed';
  }
}
