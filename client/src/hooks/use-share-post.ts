import { useCallback, useEffect, useRef, useState } from 'react';

import { sharePost, type ShareablePost, type ShareOutcome } from '@/utils/share-post';

/** How long the "copied" confirmation stays visible, in milliseconds. */
export const SHARE_COPIED_FEEDBACK_MS = 2000;

/**
 * Share action for a post, with brief "copied" feedback for the web clipboard fallback.
 *
 * WHY A HOOK: the feed card's icon button and the Extended Post page's labeled button need the
 * same behavior (single in-flight share, feedback timer, cleanup on unmount) with different looks.
 *
 * @param post - The post to share
 * @returns `share()` to open the sheet, and `copied`, true for 2 s after a clipboard copy
 */
export function useSharePost(post: ShareablePost): { share: () => Promise<ShareOutcome | null>; copied: boolean } {
  const [copied, setCopied] = useState(false);
  const busyRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const share = useCallback(async () => {
    // Ignore repeat taps while a share sheet is already open (Android throws on a second one).
    if (busyRef.current) return null;
    busyRef.current = true;
    try {
      const outcome = await sharePost(post);
      if (outcome === 'copied' && mountedRef.current) {
        setCopied(true);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          if (mountedRef.current) setCopied(false);
        }, SHARE_COPIED_FEEDBACK_MS);
      }
      return outcome;
    } finally {
      busyRef.current = false;
    }
  }, [post]);

  return { share, copied };
}
