/**
 * Post Manage Menu (Club Leader Edit / Cancel / Restore / Delete)
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Club leaders previously saw three full-width buttons ("Edit post", "Mark as
 * canceled", "Delete post") stacked inside every card they manage, two of them
 * solid red. That pushed the footer down and made a leader's feed look like a
 * wall of warnings. This component collapses them into one compact "Manage"
 * pill in the card footer that opens an action sheet.
 *
 * WHY ONE MODAL WITH SWAPPED CONTENT:
 * The menu, edit form and confirmation panels all render inside a single
 * `ModalDialog`. Presenting a second native modal while the first is still
 * animating closed is unreliable on iOS, and one host also gives every step the
 * template's keyboard avoidance and backdrop behavior (AGENTS.md Rule 4.5).
 */

import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { PostConfirmAction } from '@/components/post-confirm-action';
import { PostEditForm } from '@/components/post-edit-form';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Icon, type MaterialSymbolName, type SfSymbolName } from '@/components/ui/icon';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { Radius, Spacing } from '@/constants/theme';
import { useClubLeadership } from '@/context/club-leadership-context';
import { useFeed } from '@/context/feed-context';
import type { Post } from '@/data/feed';
import { useTheme } from '@/hooks/use-theme';

/** Matches server-assigned UUIDs; local optimistic drafts cannot be managed yet. */
const SERVER_POST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whether the signed-in student may manage (edit, cancel, delete) a post.
 *
 * @param post - The feed post.
 * @param isLeaderOf - Leadership lookup from `useClubLeadership`.
 * @returns True only for server-backed posts of a club the student leads.
 */
export function canManagePost(post: Pick<Post, 'id' | 'clubId'>, isLeaderOf: (clubId: string) => boolean): boolean {
  return Boolean(post.clubId) && SERVER_POST_ID.test(post.id) && isLeaderOf(post.clubId as string);
}

/** Inner padding of the dialog card; rows use it to bleed to the card edges. */
const DIALOG_PADDING = Spacing.three + 4;

/** Which panel the shared dialog is showing; null means closed. */
export type PostManageStep = 'menu' | 'edit' | 'cancel' | 'restore' | 'delete' | null;

/** Renders the "Manage" footer pill and its action sheet for club leaders. */
export function PostManageMenu({ post }: { post: Post }) {
  const { isLeaderOf } = useClubLeadership();
  const { cancelPost, restorePost, deletePost } = useFeed();
  const theme = useTheme();
  const [step, setStep] = useState<PostManageStep>(null);
  // Shared with child panels so backdrop/back taps cannot close mid-request.
  const busyRef = useRef(false);

  if (!canManagePost(post, isLeaderOf)) return null;

  const close = () => {
    if (!busyRef.current) setStep(null);
  };
  const backToMenu = () => {
    if (!busyRef.current) setStep('menu');
  };

  return (
    <>
      <Pressable
        onPress={() => setStep('menu')}
        accessibilityRole="button"
        accessibilityLabel={`Manage post: ${post.headline}`}
        hitSlop={6}
        style={({ pressed }) => [
          styles.trigger,
          { backgroundColor: theme.backgroundSelected },
          pressed && styles.pressed,
        ]}
      >
        <Icon sf="slider.horizontal.3" md="tune" size={14} color={theme.textSecondary} />
        <ThemedText type="caption" style={[styles.triggerText, { color: theme.textSecondary }]}>
          Manage
        </ThemedText>
      </Pressable>

      <ModalDialog
        visible={step !== null}
        onClose={close}
        cardStyle={[styles.dialog, step === 'edit' && styles.editDialog]}
      >
        {step === 'menu' ? (
          <>
            <View style={styles.menuHeader}>
              <ThemedText type="sectionTitle">Manage post</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {post.headline}
              </ThemedText>
            </View>

            {/* Full-bleed rows separated by hairlines, like a native action sheet. */}
            <View style={[styles.menuList, { borderBottomColor: theme.border }]}>
              <ManageActionRow
                icon={{ sf: 'pencil', md: 'edit' }}
                label="Edit details"
                onPress={() => setStep('edit')}
              />
              {/* The status row toggles: active posts can be canceled, canceled posts restored. */}
              {post.isCancelled ? (
                <ManageActionRow
                  icon={{ sf: 'arrow.uturn.backward', md: 'undo' }}
                  label="Restore post"
                  onPress={() => setStep('restore')}
                />
              ) : (
                <ManageActionRow
                  icon={{ sf: 'calendar.badge.exclamationmark', md: 'event_busy' }}
                  label="Mark as canceled"
                  onPress={() => setStep('cancel')}
                />
              )}
              <ManageActionRow
                icon={{ sf: 'trash', md: 'delete' }}
                label="Delete post"
                onPress={() => setStep('delete')}
                destructive
              />
            </View>

            <Button label="Close" variant="secondary" onPress={close} />
          </>
        ) : null}

        {step === 'edit' ? (
          <PostEditForm post={post} busyRef={busyRef} onBack={backToMenu} onDone={() => setStep(null)} />
        ) : null}

        {step === 'cancel' ? (
          <PostConfirmAction
            title="Mark as canceled?"
            postHeadline={post.headline}
            message="will stay in the feed with a Canceled label. You can restore it later."
            confirmLabel="Mark canceled"
            busyLabel="Canceling…"
            keepLabel="Keep active"
            fallbackError="Unable to cancel the post. Please try again."
            onConfirm={() => cancelPost(post.id)}
            onDone={() => setStep(null)}
            onBack={backToMenu}
            busyRef={busyRef}
          />
        ) : null}

        {step === 'restore' ? (
          <PostConfirmAction
            title="Restore post?"
            postHeadline={post.headline}
            message="will lose its Canceled label and show as active again."
            confirmLabel="Restore"
            confirmVariant="primary"
            busyLabel="Restoring…"
            keepLabel="Keep canceled"
            fallbackError="Unable to restore the post. Please try again."
            onConfirm={() => restorePost(post.id)}
            onDone={() => setStep(null)}
            onBack={backToMenu}
            busyRef={busyRef}
          />
        ) : null}

        {step === 'delete' ? (
          <PostConfirmAction
            title="Delete post?"
            postHeadline={post.headline}
            message="will be removed from the feed, the club page and everyone's saved posts. This can't be undone."
            confirmLabel="Delete"
            busyLabel="Deleting…"
            keepLabel="Keep post"
            fallbackError="Unable to delete the post. Please try again."
            onConfirm={() => deletePost(post.id)}
            onDone={() => setStep(null)}
            onBack={backToMenu}
            busyRef={busyRef}
          />
        ) : null}
      </ModalDialog>
    </>
  );
}

/** One tappable row in the manage action sheet: leading icon and label. */
function ManageActionRow({
  icon,
  label,
  onPress,
  destructive = false,
}: {
  icon: { sf: SfSymbolName; md: MaterialSymbolName };
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  const theme = useTheme();
  // Destructive rows switch to the danger token; others use the muted icon + body text.
  const iconColor = destructive ? theme.danger : theme.textSecondary;
  const labelColor = destructive ? theme.danger : theme.text;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.row,
        { borderTopColor: theme.border },
        pressed && { backgroundColor: theme.backgroundSelected },
      ]}
    >
      <Icon sf={icon.sf} md={icon.md} size={20} color={iconColor} />
      <ThemedText style={[styles.rowLabel, { color: labelColor }]}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
    height: 28,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: Radius.pill,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as any } : {}),
  },
  triggerText: {
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
  // WHY EXPLICIT PADDING: ModalDialog's card has no inner padding by default
  // (each caller sets its own), so without this the content sits flush
  // against the card edges.
  dialog: {
    width: '100%',
    maxWidth: 400,
    gap: Spacing.three,
    padding: DIALOG_PADDING,
  },
  // The edit form needs more room and must scroll within the viewport.
  editDialog: { maxWidth: 560, maxHeight: '90%' },
  menuHeader: { gap: Spacing.half },
  // Negative margins let rows and their dividers run edge-to-edge in the card.
  menuList: { marginHorizontal: -DIALOG_PADDING, borderBottomWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 52,
    paddingHorizontal: DIALOG_PADDING,
    borderTopWidth: StyleSheet.hairlineWidth,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as any } : {}),
  },
  rowLabel: { fontSize: 16, fontWeight: '500' },
});
