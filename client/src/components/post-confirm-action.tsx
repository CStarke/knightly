/**
 * Post Confirm Action Panel (Cancel / Restore / Delete Confirmation)
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Cancel and delete previously lived in two near-identical button + modal
 * files. They now share this single confirmation panel (AGENTS.md Rule 4.5),
 * rendered inside `PostManageMenu`'s one `ModalDialog`, so copy, spacing,
 * busy-state locking and error styling cannot drift between the two actions.
 *
 * WHY A PLAIN ALERT LAYOUT:
 * Follows the standard platform alert pattern (left-aligned title, one
 * consequence sentence, paired actions) rather than a decorative hero icon,
 * so it reads like a system confirmation students already recognize.
 */

import { useState, type MutableRefObject } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type PostConfirmActionProps = {
  /** Dialog headline, phrased as a question (e.g. "Delete post?"). */
  title: string;
  /** Post headline, shown in bold at the start of the consequence sentence. */
  postHeadline: string;
  /** Consequence copy that follows the headline (e.g. "will be removed from…"). */
  message: string;
  confirmLabel: string;
  /**
   * Confirm button style. 'danger' (default) for cancel/delete; 'primary' for
   * non-destructive actions such as restoring a canceled post.
   */
  confirmVariant?: 'danger' | 'primary';
  /** Label shown while the request is in flight (e.g. "Deleting…"). */
  busyLabel: string;
  /** Neutral escape label (e.g. "Keep post"). */
  keepLabel: string;
  /** Fallback error copy when the request rejects with a non-Error value. */
  fallbackError: string;
  /** Performs the server request; rejection keeps the panel open with the error. */
  onConfirm: () => Promise<void>;
  /** Called after a successful request; the host closes the dialog. */
  onDone: () => void;
  /** Returns to the action menu without doing anything. */
  onBack: () => void;
  /** Shared with the host so the dialog cannot be dismissed mid-request. */
  busyRef: MutableRefObject<boolean>;
};

/** Confirms a club-leader status action (cancel, restore, delete) against a single post. */
export function PostConfirmAction({
  title,
  postHeadline,
  message,
  confirmLabel,
  confirmVariant = 'danger',
  busyLabel,
  keepLabel,
  fallbackError,
  onConfirm,
  onDone,
  onBack,
  busyRef,
}: PostConfirmActionProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    // Step 1: Guard synchronously against repeated clicks before the disabled state renders.
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    // Step 2: Run the request; on failure stay open and surface the reason.
    try {
      await onConfirm();
      busyRef.current = false;
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : fallbackError);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <View style={styles.copy}>
        <ThemedText type="sectionTitle">{title}</ThemedText>
        {/* The headline is inline bold text so the sentence names the exact post. */}
        <ThemedText type="small" themeColor="textSecondary">
          <ThemedText type="smallBold">{postHeadline}</ThemedText> {message}
        </ThemedText>
      </View>

      {error ? <PostActionError message={error} /> : null}

      <View style={styles.actions}>
        <Button label={keepLabel} variant="secondary" disabled={busy} onPress={onBack} style={styles.action} />
        <Button label={busy ? busyLabel : confirmLabel} variant={confirmVariant} disabled={busy}
          onPress={confirm} style={styles.action} />
      </View>
    </>
  );
}

/**
 * Inline request-failure message shared by the edit form and confirm panel.
 * Uses theme danger tokens so it reads as an error in both light and dark mode.
 */
export function PostActionError({ message }: { message: string }) {
  const theme = useTheme();
  return (
    <View accessibilityRole="alert" style={[styles.error, { backgroundColor: theme.dangerSoft }]}>
      <Icon sf="exclamationmark.circle.fill" md="error" size={16} color={theme.danger} />
      <ThemedText type="small" style={[styles.errorText, { color: theme.danger }]}>{message}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  copy: { gap: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.one },
  action: { flex: 1 },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.md,
  },
  errorText: { flex: 1 },
});
