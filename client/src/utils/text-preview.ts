/**
 * Word-limited text previews for feed cards.
 *
 * WHY WORD LIMITS (VS `numberOfLines`):
 * Line clamping depends on font metrics and card width, so the same post would show a
 * different amount of text on a phone, a tablet and the web grid. A word budget keeps the
 * preview identical everywhere, keeps scrolling feeds compact, and leaves the full
 * description to the Extended Post page (`/posts/[id]`).
 */

/** Maximum number of description words shown on a feed card before it is cut with an ellipsis. */
export const POST_PREVIEW_WORD_LIMIT = 20;

/** Result of {@link truncateToWordLimit}. */
export interface WordPreview {
  /** The preview text: the original text when it fits, otherwise the first words followed by "…". */
  text: string;
  /** True when words were removed, so callers can signal that more text is available. */
  truncated: boolean;
}

/**
 * Shortens text to at most `maxWords` words, appending an ellipsis when anything was cut.
 *
 * Rules:
 * - Words are runs of non-whitespace characters; newlines and repeated spaces count as one gap.
 * - Text within the limit is returned trimmed but otherwise unchanged (line breaks kept).
 * - Truncated text is joined with single spaces, and trailing punctuation such as `,` `;` `:`
 *   `.` or `-` on the last kept word is dropped before the ellipsis, so previews never end
 *   in ",…" or "-…".
 * - A non-positive or non-finite `maxWords` yields an empty, truncated preview when text exists.
 *
 * @param text - The full description to preview. `null`/`undefined` are treated as empty.
 * @param maxWords - Maximum words to keep. Defaults to {@link POST_PREVIEW_WORD_LIMIT}.
 * @returns The preview text and whether it was truncated.
 */
export function truncateToWordLimit(
  text: string | null | undefined,
  maxWords: number = POST_PREVIEW_WORD_LIMIT
): WordPreview {
  // Step 1: Normalize missing input and outer whitespace.
  const trimmed = (text ?? '').trim();
  if (!trimmed) return { text: '', truncated: false };

  // Step 2: Split on any whitespace run to count words independently of formatting.
  const words = trimmed.split(/\s+/);
  const limit = Number.isFinite(maxWords) ? Math.max(0, Math.floor(maxWords)) : 0;
  if (words.length <= limit) return { text: trimmed, truncated: false };
  if (limit === 0) return { text: '', truncated: true };

  // Step 3: Keep the first `limit` words and strip dangling punctuation before the ellipsis.
  const kept = words.slice(0, limit).join(' ').replace(/[\s,;:.\-–—]+$/u, '');
  return { text: `${kept}…`, truncated: true };
}
