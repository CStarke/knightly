import { useCallback, useEffect, useRef, useState } from 'react';

/** Shortest pause between simulated keystrokes, in milliseconds. */
export const TYPEWRITER_MIN_DELAY_MS = 300;
/** Longest pause between simulated keystrokes, in milliseconds. */
export const TYPEWRITER_MAX_DELAY_MS = 600;

/**
 * Picks a random pause before the next simulated keystroke.
 *
 * WHY RANDOM (VS A FIXED INTERVAL):
 * A metronome-steady cadence reads as a progress bar. Jittering each gap between 300 and
 * 600 ms mimics a person reading a code off a slip of paper and typing it in.
 *
 * @param random - Source of uniform values in [0, 1). Injectable so tests are deterministic.
 * @returns A whole number of milliseconds in [TYPEWRITER_MIN_DELAY_MS, TYPEWRITER_MAX_DELAY_MS].
 *   Out-of-range random values are clamped, so the bounds always hold.
 */
export function randomTypingDelay(random: () => number = Math.random): number {
  const unit = Math.min(1, Math.max(0, random()));
  return Math.round(TYPEWRITER_MIN_DELAY_MS + unit * (TYPEWRITER_MAX_DELAY_MS - TYPEWRITER_MIN_DELAY_MS));
}

/** Controls returned by {@link useTypewriter}. */
export type TypewriterControls = {
  /**
   * Types `text` one character at a time, calling `onText` with each growing prefix.
   * The first character appears immediately; each later one waits a random 300-600 ms.
   * Starting again cancels any run already in progress.
   */
  type: (text: string, onText: (prefix: string) => void, onDone?: () => void) => void;
  /** Stops the current run, leaving whatever was already typed in place. */
  cancel: () => void;
  /** True while characters are still being typed. */
  isTyping: boolean;
};

/**
 * Simulated typing for auto-filled fields (e.g. the demo club claim codes).
 *
 * Lifecycle rules:
 * - One run at a time: `type` cancels the previous run before starting.
 * - `cancel` and unmount clear the pending timer, so no state update fires after the field
 *   is reset, edited by hand, or the screen goes away.
 *
 * @param random - Optional random source passed to {@link randomTypingDelay} (for tests).
 * @returns `type`, `cancel` and `isTyping`.
 */
export function useTypewriter(random: () => number = Math.random): TypewriterControls {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isTyping, setIsTyping] = useState(false);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsTyping(false);
  }, []);

  const type = useCallback(
    (text: string, onText: (prefix: string) => void, onDone?: () => void) => {
      cancel();
      if (!text) {
        onText('');
        onDone?.();
        return;
      }

      setIsTyping(true);
      // Step 1: Reveal characters by growing prefix length; each step schedules the next.
      const step = (length: number) => {
        onText(text.slice(0, length));
        if (length >= text.length) {
          // Step 2: Finished. Clear the timer handle and report completion.
          timerRef.current = null;
          setIsTyping(false);
          onDone?.();
          return;
        }
        timerRef.current = setTimeout(() => step(length + 1), randomTypingDelay(random));
      };
      step(1);
    },
    [cancel, random]
  );

  // Never leave a pending keystroke behind after unmount.
  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return { type, cancel, isTyping };
}
