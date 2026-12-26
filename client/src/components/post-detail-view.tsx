import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import {
  categoryBadgeTone,
  InfoPill,
  PostTimestamp,
  resolvePostClubId,
} from '@/components/post-card-parts';
import { PostManageMenu } from '@/components/post-manage-menu';
import { ThemedText } from '@/components/themed-text';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getFloatingBackHeaderInset } from '@/components/ui/floating-back-header';
import { FollowButton } from '@/components/ui/follow-button';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Brand, Fonts, Spacing } from '@/constants/theme';
import { useClubFollow } from '@/context/club-follow-context';
import { useFeed } from '@/context/feed-context';
import { getClubById } from '@/data/clubs';
import { getPostTimestamp, type Post } from '@/data/feed';
import { useSharePost } from '@/hooks/use-share-post';
import { useTheme } from '@/hooks/use-theme';
import { formatPostedDate } from '@/utils/date-format';

/** Widest the post column grows on tablets and desktop web, keeping lines readable. */
const DETAIL_MAX_WIDTH = 680;

/**
 * Derives up to two monogram letters from an organization name.
 *
 * Takes the first letter of the first two words ("Knights Robotics" -> "KR"); a single-word
 * name uses its first two letters ("Abstraction" -> "AB"). Falls back to "?" for empty names.
 *
 * @param name - Organization display name
 * @returns Uppercase initials, 1-2 characters
 */
function initialsFromName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const letters = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Extended Post page body: every detail of a single post.
 *
 * WHY A SOCIAL POST LAYOUT:
 * The feed already presents posts as image cards. Opening one should feel like opening a post
 * in a social app: who posted it first, then what they said, then the facts as small tags and
 * the actions. Every fact (time, place, category, audience, date) appears once, inline, so no
 * separate details list or card containers are needed.
 *
 * WHAT IT SHOWS (top to bottom):
 * - Author row: club monogram, name (gold seal when followed), live relative time and audience,
 *   and a Follow button. Tapping the monogram or name opens the club.
 * - Canceled label, full headline, and the complete description (selectable for copying)
 * - When / Where pills and the category badge
 * - Save / Share / View club actions, plus the leader Manage pill when the student can manage the post
 * - The absolute posted date
 *
 * WHY READ FROM FEED CONTEXT (VS ROUTE PARAMS):
 * Only the post ID travels in the URL. Reading the live record from `FeedContext` means edits,
 * cancellations and restores made from the Manage menu appear here immediately, deep links
 * stay short, and stale copies of the post never linger in navigation state.
 *
 * @param props.postId - The `id` of the post to display (route param or phantom page state)
 * @param props.onBack - Called by the not-found state's return button
 * @param props.onOpenClub - Optional club handler. Defaults to pushing `/clubs/[id]`; the native
 *   pager passes one that slides back when the post was opened from that same club's page.
 */
export function PostDetailView({ postId, onBack, onOpenClub }: {
  postId: string;
  onBack: () => void;
  onOpenClub?: (clubId: string) => void;
}) {
  const { posts } = useFeed();
  const post = posts.find((candidate) => candidate.id === postId);
  // WHY A CUSTOM TOP INSET: this page sits under FloatingBackHeader (a back button only), whose
  // transparent container keeps the full masthead height. Start content just below the button.
  const topInset = getFloatingBackHeaderInset(useSafeAreaInsets().top);

  // Step 1: Not-found guard. Covers stale links and posts deleted while this page is open.
  if (!post) {
    return (
      <Screen style={styles.column} topInset={topInset}>
        {/* Plain centered empty state, matching the open layout (no card). */}
        <View style={styles.notFound}>
          <Icon sf="exclamationmark.triangle" md="warning" size={32} color={Brand.gold} />
          <ThemedText type="subtitle">Post not found</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            This post may have been deleted or is no longer available.
          </ThemedText>
          <Button label="Back to feed" onPress={onBack} />
        </View>
      </Screen>
    );
  }

  return <PostDetailContent post={post} onOpenClub={onOpenClub} topInset={topInset} />;
}

/** Renders a post that exists; split out so hooks below never run conditionally. */
function PostDetailContent({ post, onOpenClub, topInset }: {
  post: Post;
  onOpenClub?: (clubId: string) => void;
  topInset: number;
}) {
  const theme = useTheme();
  const { isFollowing, toggleFollow } = useClubFollow();
  const { toggleSavePost, isPostSaved } = useFeed();
  const { share, copied } = useSharePost(post);

  // Step 2: Resolve club identity and follow/save state.
  const clubId = resolvePostClubId(post);
  // WHY DIRECTORY LOOKUP: only directory clubs can be followed; scraped or legacy orgs without
  // an entry hide the Follow button rather than following a club page that doesn't exist.
  const club = getClubById(clubId);
  const followed = isFollowing(clubId);
  const saved = isPostSaved(post.id);
  const initials = post.mark ?? club?.mark ?? initialsFromName(post.org);
  const openClub = () => {
    if (onOpenClub) {
      onOpenClub(clubId);
      return;
    }
    router.push({ pathname: '/clubs/[id]', params: { id: clubId } });
  };

  // Step 3: Absolute posted date for the footer. getPostTimestamp returns 0 for unparseable
  // records, in which case the footer is omitted (the author row still shows relative time).
  const timestamp = getPostTimestamp(post);
  const postedDate = timestamp > 0 ? formatPostedDate(new Date(timestamp)) : undefined;

  return (
    <Screen style={styles.column} topInset={topInset}>
      {/* Step 4: Author row: who posted, when, and a follow shortcut */}
      <View style={styles.authorRow}>
        <Pressable
          onPress={openClub}
          accessibilityRole="button"
          accessibilityLabel={`View ${post.org} club page`}
          style={({ pressed }) => [styles.author, pressed && styles.pressed]}
        >
          <Avatar name={post.org} initials={initials} size={44} />
          <View style={styles.authorText}>
            <View style={styles.authorNameRow}>
              <ThemedText type="smallBold" style={styles.authorName} numberOfLines={1}>
                {post.org}
              </ThemedText>
              {followed ? (
                <Icon sf="checkmark.seal.fill" md="verified" size={15} color={Brand.goldDark} />
              ) : null}
            </View>
            <View style={styles.authorMeta}>
              {/* Live relative time ("3 hours ago"), ticking with the shared clock */}
              <PostTimestamp post={post} />
              {post.campusWide ? (
                <ThemedText type="caption" themeColor="textMuted">· Campus-wide</ThemedText>
              ) : null}
            </View>
          </View>
        </Pressable>
        {club ? (
          <FollowButton
            following={followed}
            onPress={() => toggleFollow(clubId)}
            clubName={post.org}
            variant="compact"
          />
        ) : null}
      </View>

      {/* Step 5: Post content */}
      <View style={styles.content}>
        {post.isCancelled ? <Badge label="Canceled" tone="danger" style={styles.startAligned} /> : null}

        <ThemedText style={styles.title} accessibilityRole="header">
          {post.headline}
        </ThemedText>

        {/* Complete description, preserving the author's line breaks */}
        {post.body.trim() ? (
          <ThemedText themeColor="textSecondary" style={styles.body} selectable>
            {post.body.trim()}
          </ThemedText>
        ) : null}

        {/* Step 6: Facts as wrapping pills */}
        <View style={styles.pills}>
          {post.when ? <InfoPill icon={{ sf: 'calendar', md: 'event' }} text={post.when} /> : null}
          {post.where ? <InfoPill icon={{ sf: 'mappin.and.ellipse', md: 'place' }} text={post.where} /> : null}
          <Badge label={post.category} tone={categoryBadgeTone(post.category)} />
        </View>
      </View>

      {/* Step 7: Actions. Manage only renders for leaders/authors of this post. */}
      <View style={[styles.divider, { backgroundColor: theme.border }]} />
      <View style={styles.actions}>
        <Button
          label={saved ? 'Saved' : 'Save'}
          variant={saved ? 'gold' : 'secondary'}
          sf={saved ? 'star.fill' : 'star'}
          md="star"
          onPress={() => toggleSavePost(post.id)}
          style={styles.actionButton}
        />
        {/* Opens the OS share sheet; on web without one, copies the text and confirms. */}
        <Button
          label={copied ? 'Copied' : 'Share'}
          variant="secondary"
          sf={copied ? 'checkmark' : 'square.and.arrow.up'}
          md={copied ? 'check' : 'share'}
          onPress={share}
          style={styles.actionButton}
        />
        <Button
          label="View club"
          variant="secondary"
          sf="person.2"
          md="groups"
          onPress={openClub}
          style={styles.actionButton}
        />
        <PostManageMenu post={post} />
      </View>

      {/* Step 8: Absolute posted date ("Posted 24 October 2026") */}
      {postedDate ? (
        <ThemedText type="caption" themeColor="textMuted">
          {postedDate}
        </ThemedText>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: {
    width: '100%',
    maxWidth: DETAIL_MAX_WIDTH,
    alignSelf: 'center',
    gap: Spacing.three,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingTop: Spacing.one,
  },
  author: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
  },
  authorText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  authorNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  authorName: {
    flexShrink: 1,
    fontSize: 15,
  },
  authorMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
  content: {
    gap: Spacing.three,
  },
  startAligned: {
    alignSelf: 'flex-start',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  body: {
    fontSize: 16,
    lineHeight: 25,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  actionButton: {
    // Grow to share the row evenly, but wrap the Manage pill onto its own line on narrow phones.
    flexGrow: 1,
    flexBasis: 96,
  },
  notFound: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.five,
  },
  centerText: {
    textAlign: 'center',
  },
});
