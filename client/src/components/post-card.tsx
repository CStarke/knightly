import { memo } from 'react';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import {
  categoryBadgeTone,
  MetaBadge,
  OrgBadge,
  PostBannerImage,
  PostTimestamp,
  resolvePostClubId,
  SavePostButton,
  SharePostButton,
} from '@/components/post-card-parts';
import { PostManageMenu } from '@/components/post-manage-menu';
import { ThemedText } from '@/components/themed-text';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useClubFollow } from '@/context/club-follow-context';
import { usePostDetailNavigation } from '@/context/post-detail-navigation-context';
import type { Post } from '@/data/feed';
import { useTheme } from '@/hooks/use-theme';
import { truncateToWordLimit } from '@/utils/text-preview';

// Re-exported so existing imports of the tone helper from the card keep working.
export { categoryBadgeTone } from '@/components/post-card-parts';

/**
 * Modern post card component for announcements, flyers, and campus updates.
 *
 * FEATURES & ARCHITECTURE:
 * - Edge-to-edge stock imagery with overlaid organization pill tag
 * - Sleek follow checkmark icon replacing verbose "Following" text
 * - Prominent display headline as the largest text on the card
 * - Graceful layout for non-image posts with an editorial header strip
 * - High-contrast event metadata & a short, word-limited description preview
 * - Tapping anywhere on the card opens the Extended Post page with every detail: a phantom page
 *   inside the native pager, or the `/posts/[id]` route on web and standalone screens
 * - Tap on club name navigates directly to that club's short page
 * - Dynamic relative timestamp footer with past/future handling and timezone support
 *
 * @param props.post - The post model to render
 * @param props.onPressOrg - Optional callback when organization tag is tapped (defaults to navigating to `/clubs/[id]`)
 */
export interface PostCardProps {
  post: Post;
  /**
   * Layout presentation variant:
   * - 'editorial': Full-width card with 22px serif headline (mobile & single-column layouts).
   * - 'grid': Multi-column balanced card with 18px headline, clamped lines, and flex-1 height (desktop grids).
   * Defaults to 'editorial'. Both variants share the same word-limited description preview.
   */
  variant?: 'editorial' | 'grid';
  /**
   * Optional custom callback when the organization pill/badge is pressed.
   * If provided, receives the post's canonical clubId.
   * If omitted, defaults to navigating to the club's detail screen (`/clubs/[id]`).
   */
  onPressOrg?: (clubId: string) => void;
}

export const PostCard = memo(function PostCard({ post, variant = 'editorial', onPressOrg }: PostCardProps) {
  const theme = useTheme();
  const { isFollowing } = useClubFollow();
  const { openPostDetail } = usePostDetailNavigation();
  const isGrid = variant === 'grid';

  // Relative time updates live in the footer, leaving banners and card content untouched on clock ticks.

  // Step 1: Derive canonical club ID (see resolvePostClubId for the legacy slug fallback)
  const clubId = resolvePostClubId(post);
  const followed = isFollowing(clubId);

  // Step 2: Club page navigation handler
  // WHY CUSTOM ORG HANDLER:
  // When viewed inside `ClubDetailView`, tapping the organization badge should NOT push a duplicate
  // instance of the same club page onto the navigation stack. Supplying `onPressOrg` allows the parent
  // view to intercept the tap and smoothly scroll the user to the top of the page instead.
  const handlePressOrg = () => {
    if (onPressOrg) {
      onPressOrg(clubId);
      return;
    }
    router.push({
      pathname: '/clubs/[id]',
      params: { id: clubId },
    });
  };

  // Step 3: Word-limited description preview; the full text lives on the Extended Post page.
  const preview = truncateToWordLimit(post.body);
  const handleOpen = () => openPostDetail(post);

  return (
    // WHY A NON-ACCESSIBLE WRAPPER:
    // The whole card is a touch target for sighted users, but marking it accessible would merge
    // the org, Manage and Save buttons into one screen-reader element on iOS. Instead the headline
    // is exposed as the card's link, and nested buttons keep their own taps (inner Pressables win).
    <Pressable
      onPress={handleOpen}
      accessible={false}
      style={({ pressed }) => [isGrid && styles.webPressable, pressed && styles.pressedCard]}
    >
      <Card flush style={[styles.card, isGrid && styles.webCard]}>
        {/* Step 4: Top Banner Image Container (when image is present) */}
        {post.image ? (
          <View style={styles.imageContainer}>
            <PostBannerImage image={post.image} />
            {/* Subtle top scrim ensuring overlay badges contrast cleanly against bright photos */}
            <View style={[styles.scrim, isGrid && styles.webScrim]} />

            <View style={styles.overlayBar}>
              <OrgBadge org={post.org} followed={followed} isOverlay isGrid={isGrid} onPress={handlePressOrg} />

              <View style={styles.badgeWrapper}>
                <Badge label={post.category} tone={categoryBadgeTone(post.category)} />
              </View>
            </View>
          </View>
        ) : null}

        <View style={[styles.content, isGrid && styles.webContent]}>
          {/* Step 5: Editorial header strip for posts without an image */}
          {!post.image ? (
            <View style={styles.noImageHeader}>
              <OrgBadge org={post.org} followed={followed} isOverlay={false} isGrid={isGrid} onPress={handlePressOrg} />
              <Badge label={post.category} tone={categoryBadgeTone(post.category)} />
            </View>
          ) : null}

          {post.isCancelled ? <Badge label="Canceled" tone="danger" /> : null}

          {/* Step 6: Headline typography (largest, most commanding text in serif font).
              It doubles as the card's accessible link to the Extended Post page. */}
          <ThemedText
            style={[styles.title, isGrid && styles.webTitle]}
            numberOfLines={isGrid ? 3 : undefined}
            onPress={handleOpen}
            accessibilityRole="link"
            accessibilityHint="Opens the full post"
          >
            {post.headline}
          </ThemedText>

          {/* Step 7: Event logistics metadata (When & Where badges) */}
          {post.when || post.where ? (
            <View style={styles.metaSection}>
              {post.when ? (
                <MetaBadge
                  icon={{ sf: 'calendar', md: 'event' }}
                  text={post.when}
                  bold
                  tintSoft={theme.tintSoft}
                />
              ) : null}

              {post.where ? (
                <MetaBadge
                  icon={{ sf: 'mappin.and.ellipse', md: 'place' }}
                  text={post.where}
                  tintSoft={theme.tintSoft}
                />
              ) : null}
            </View>
          ) : null}

          {/* Step 8: Short body preview, with a "Read more" cue when words were cut */}
          {preview.text ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.body}>
              {preview.text}
              {preview.truncated ? (
                <ThemedText type="smallBold" style={{ color: theme.tint }}>
                  {' '}Read more
                </ThemedText>
              ) : null}
            </ThemedText>
          ) : null}

          {/* Step 9: Card footer with dynamic relative timestamp & campus-wide badge */}
          <View style={styles.footer}>
            {/* Group quiet metadata on the left, keeping the compact save action separate. */}
            <View style={styles.footerMetadata}>
              <PostTimestamp post={post} />
              {post.campusWide ? (
                <ThemedText type="caption" themeColor="textMuted">
                  Campus-wide
                </ThemedText>
              ) : null}
            </View>
            {/* WHY IN THE FOOTER: Leader actions live in one compact pill beside the save
                star instead of three full-width buttons inside the card body. */}
            <PostManageMenu post={post} />
            <SharePostButton post={post} />
            <SavePostButton postId={post.id} />
          </View>
        </View>
      </Card>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  webPressable: {
    flex: 1,
    height: '100%',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as any } : {}),
  },
  pressedCard: {
    opacity: 0.92,
  },
  webCard: {
    flex: 1,
    height: '100%',
  },
  imageContainer: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
    backgroundColor: '#1C1D21',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 72,
    experimental_backgroundImage:
      'linear-gradient(180deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0) 100%)',
  },
  webScrim: {
    height: 60,
  },
  overlayBar: {
    position: 'absolute',
    top: Spacing.two,
    left: Spacing.two,
    right: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.one,
  },
  badgeWrapper: {
    flexShrink: 0,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  noImageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 2,
    gap: Spacing.two,
  },
  content: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
  webContent: {
    flex: 1,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  webTitle: {
    fontSize: 18,
    lineHeight: 23,
    minHeight: 46,
  },
  metaSection: {
    gap: 6,
    paddingVertical: 2,
  },
  body: {
    lineHeight: 21,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: 'auto',
    paddingTop: Spacing.one,
  },
  footerMetadata: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.two,
    rowGap: Spacing.half,
  },
});
