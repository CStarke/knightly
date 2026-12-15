/**
 * Post Edit Form (Club Leader Post Management)
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Renders the text-edit form for a claimed club's server-backed post. It is
 * content only: `PostManageMenu` hosts it inside its single `ModalDialog`, so the
 * form inherits keyboard avoidance, backdrop and edge-to-edge behavior from the
 * template (AGENTS.md Rule 4.5) instead of wrapping its own `<Modal>`.
 *
 * DRAFT SAFETY:
 * The form mounts fresh each time it is opened and snapshots the original post,
 * so feed refreshes cannot overwrite in-progress typing, and only changed fields
 * are sent to the server.
 */

import { useRef, useState, type MutableRefObject } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { PostActionError } from '@/components/post-confirm-action';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { FieldLabel } from '@/components/ui/field-label';
import { FormTextInput } from '@/components/ui/form-text-input';
import { Spacing } from '@/constants/theme';
import { useFeed } from '@/context/feed-context';
import type { Post } from '@/data/feed';
import type { PostTextChanges } from '@/services/post-edit-api';

/** Server-side length limits mirrored on the client so counters match validation. */
export const POST_EDIT_LIMITS = {
  headline: 50,
  body: 280,
  whenText: 160,
  whereText: 25,
} as const;

/**
 * Builds the minimal change set between the original post and the current draft.
 *
 * WHY ONLY CHANGED FIELDS: Sending untouched fields would overwrite edits a
 * co-leader saved while this form was open.
 *
 * @param original - The post as it was when the form opened.
 * @param draft - Current (untrimmed) field values.
 * @returns Trimmed values for fields that differ from the original.
 */
export function buildPostTextChanges(
  original: Pick<Post, 'headline' | 'body' | 'when' | 'where'>,
  draft: { headline: string; body: string; whenText: string; whereText: string }
): PostTextChanges {
  const changes: PostTextChanges = {};
  if (draft.headline !== original.headline) changes.headline = draft.headline.trim();
  if (draft.body !== original.body) changes.body = draft.body.trim();
  if (draft.whenText !== (original.when || '')) changes.whenText = draft.whenText.trim();
  if (draft.whereText !== (original.where || '')) changes.whereText = draft.whereText.trim();
  return changes;
}

export type PostEditFormProps = {
  post: Post;
  /** Called after a successful save; the host closes the dialog. */
  onDone: () => void;
  /** Called by "Back"; the host returns to the action menu. */
  onBack: () => void;
  /** Shared with the host so the dialog cannot be dismissed mid-request. */
  busyRef: MutableRefObject<boolean>;
};

/** Prefills a text-edit draft and retains it after validation or network failures. */
export function PostEditForm({ post, onDone, onBack, busyRef }: PostEditFormProps) {
  const { editPost } = useFeed();
  const original = useRef(post).current;
  const [headline, setHeadline] = useState(post.headline);
  const [body, setBody] = useState(post.body);
  const [whenText, setWhenText] = useState(post.when || '');
  const [whereText, setWhereText] = useState(post.where || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changes = buildPostTextChanges(original, { headline, body, whenText, whereText });
  const hasChanges = Object.keys(changes).length > 0;

  const save = async () => {
    // Step 1: A synchronous guard also prevents double clicks before React rerenders.
    if (busyRef.current || !hasChanges) return;
    // Step 2: Client-side validation mirrors the server's required fields.
    if (!headline.trim() || !body.trim()) {
      setError('Title and description are required.');
      return;
    }
    // Step 3: Lock the dialog, send only the changed fields, and keep the draft on failure.
    busyRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await editPost(post.id, changes);
      busyRef.current = false;
      onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save changes. Please try again.');
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <View style={styles.header}>
        <ThemedText type="sectionTitle">Edit post</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{post.org}</ThemedText>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.fields}
        style={styles.scroll}
      >
        <View>
          <FieldLabel label="TITLE" required currentLength={headline.length} maxLength={POST_EDIT_LIMITS.headline} />
          <FormTextInput accessibilityLabel="Post title" value={headline} onChangeText={setHeadline}
            maxLength={POST_EDIT_LIMITS.headline} editable={!saving} />
        </View>
        <View>
          <FieldLabel label="DESCRIPTION" required currentLength={body.length} maxLength={POST_EDIT_LIMITS.body} />
          <FormTextInput accessibilityLabel="Post description" value={body} onChangeText={setBody}
            maxLength={POST_EDIT_LIMITS.body} multiline variant="multiline" editable={!saving} />
        </View>
        <View>
          <FieldLabel label="DATE AND TIME" currentLength={whenText.length} maxLength={POST_EDIT_LIMITS.whenText} />
          <FormTextInput accessibilityLabel="Post date and time" value={whenText} onChangeText={setWhenText}
            maxLength={POST_EDIT_LIMITS.whenText} placeholder="Fri, Nov 20 · 6:00 PM–8:00 PM" editable={!saving} />
        </View>
        <View>
          <FieldLabel label="LOCATION" currentLength={whereText.length} maxLength={POST_EDIT_LIMITS.whereText} />
          <FormTextInput accessibilityLabel="Post location" value={whereText} onChangeText={setWhereText}
            maxLength={POST_EDIT_LIMITS.whereText} placeholder="Commons Lawn" editable={!saving} />
        </View>
      </ScrollView>

      {error ? <PostActionError message={error} /> : null}

      {/* Equal-width actions: neutral "Back" on the left, primary save on the right. */}
      <View style={styles.actions}>
        <Button label="Back" variant="secondary" disabled={saving} onPress={onBack} style={styles.action} />
        <Button label={saving ? 'Saving…' : 'Save changes'} disabled={saving || !hasChanges}
          onPress={save} style={styles.action} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.half },
  // flexShrink lets the field list scroll inside the dialog's max height.
  scroll: { flexShrink: 1 },
  fields: { gap: Spacing.three },
  actions: { flexDirection: 'row', gap: Spacing.two },
  action: { flex: 1 },
});
