import { memo } from 'react';
import { Image } from 'expo-image';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { type BadgeTone } from '@/components/ui/badge';
import { FavoriteStar } from '@/components/ui/favorite-star';
import { Icon } from '@/components/ui/icon';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { getPresetBannerDetails, isPresetBanner } from '@/constants/preset-banners';
import { useFeed } from '@/context/feed-context';
import type { Post } from '@/data/feed';
import { useRelativeClock } from '@/hooks/use-relative-clock';
import { useSharePost } from '@/hooks/use-share-post';
import { useTheme } from '@/hooks/use-theme';
import { formatRelativeTime } from '@/utils/date-format';

/**
 * Shared building blocks for post presentation.
 *
 * WHY A SHARED MODULE:
 * The feed `PostCard` and the Extended Post page (`PostDetailView`) render the same banner,
 * organization badge, category tone, logistics rows, timestamp and save star. Keeping them
 * here (AGENTS.md §4.5 consolidation) means a visual fix lands on both surfaces at once.
 */

/**
 * Determines the visual tone/color for a post's category badge.
 *
 * WHY CATEGORY TONES:
 * Color-coding categories provides instant peripheral visual recognition as students scroll
 * rapidly through the feed, letting them distinguish athletic games from academic colloquia at a glance.
 *
 * @param category - The post category name (e.g. 'Academics', 'Outdoors', 'Athletics', 'Faith')
 * @returns The semantic BadgeTone matching the category
 */
export function categoryBadgeTone(category: string): BadgeTone {
  switch (category) {
    case 'Academics':
      return 'info';
    case 'Outdoors':
      return 'success';
    case 'Athletics':
      return 'danger';
    case 'Faith':
      return 'brand';
    case 'Official':
      return 'gold';
    default:
      return 'gold';
  }
}

/**
 * Derives a post's canonical club ID.
 *
 * WHY SLUGIFY FALLBACK:
 * Older demo seed posts or mock feeds might not specify post.clubId explicitly. Slugifying
 * post.org ensures navigation to `/clubs/[id]` and follow state lookups work seamlessly.
 *
 * @param post - The post whose club is needed (only `clubId` and `org` are read)
 * @returns `post.clubId`, or the lowercase hyphenated slug of `post.org`
 */
export function resolvePostClubId(post: Pick<Post, 'clubId' | 'org'>): string {
  return post.clubId ?? post.org.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

/**
 * Organization affiliation badge component.
 *
 * WHAT IT DOES:
 * - When `isOverlay` is true (post has a banner image), renders a translucent frosted glass pill
 *   floating in the top-left of the image with a subtle border.
 * - When `isOverlay` is false (post has no image), renders an inline horizontal header strip.
 * - If the student follows this organization (`followed: true`), renders a verified checkmark seal.
 * - Clicking the badge triggers `onPress` to navigate to that organization's detail subpage.
 *
 * WHY VERIFIED SEAL:
 * Instead of displaying verbose text like "Following", a gold checkmark seal icon provides
 * an elegant, high-status visual confirmation of the student's personal subscriptions.
 */
export function OrgBadge({
  org,
  followed,
  isOverlay,
  isGrid = false,
  onPress,
  style,
}: {
  org: string;
  followed: boolean;
  isOverlay: boolean;
  isGrid?: boolean;
  onPress: () => void;
  /** Extra layout overrides, e.g. to stop the inline row stretching inside a centered line. */
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`View ${org} club page`}
      style={({ pressed }) => [
        isOverlay ? (isGrid ? [styles.orgPill, styles.webOrgPill] : styles.orgPill) : styles.noImageOrgRow,
        style,
        pressed && styles.pressed,
      ]}
    >
      {/* Verified seal indicator when the student is following this club */}
      {followed ? (
        <Icon
          sf="checkmark.seal.fill"
          md="verified"
          size={isOverlay ? 14 : 15}
          color={isOverlay ? Brand.gold : Brand.goldDark}
        />
      ) : null}
      <ThemedText
        type={isOverlay ? undefined : 'smallBold'}
        style={isOverlay ? (isGrid ? [styles.overlayOrgText, styles.webOverlayOrgText] : styles.overlayOrgText) : styles.noImageOrgText}
        numberOfLines={isOverlay ? 1 : undefined}
      >
        {org}
      </ThemedText>
    </Pressable>
  );
}

/**
 * Fills its parent with a post's banner: a preset pattern or an uploaded/stock photo.
 *
 * WHY LAYERED PRESET BANNERS:
 * Preset banners decouple collegiate background colors from vector patterns.
 * A solid View provides the background color and an absolute-positioned Image
 * renders the transparent SVG pattern overlay tinted by the background's accent.
 *
 * @param props.image - The post's `image` value (preset key or remote URI)
 */
export function PostBannerImage({ image }: { image: string }) {
  const presetDetails = isPresetBanner(image) ? getPresetBannerDetails(image) : null;

  if (presetDetails) {
    return (
      <View style={[styles.fill, { backgroundColor: presetDetails.colorHex }]}>
        {presetDetails.patternAsset ? (
          <Image
            source={presetDetails.patternAsset}
            tintColor={presetDetails.accentColor}
            contentFit="cover"
            style={StyleSheet.absoluteFill}
            transition={250}
            cachePolicy="memory-disk"
            recyclingKey={image}
          />
        ) : null}
      </View>
    );
  }

  return (
    <Image
      source={{ uri: image }}
      style={styles.fill}
      contentFit="cover"
      transition={250}
      cachePolicy="memory-disk"
      recyclingKey={image}
    />
  );
}

/**
 * Event logistics metadata badge (date or location).
 *
 * WHAT IT DOES:
 * Renders a small tinted circular icon with accompanying text for event timing (calendar icon)
 * or physical location (map pin icon).
 *
 * @param props.icon - Platform-specific icon names (SF Symbols for iOS, Material Symbols for Android/Web)
 * @param props.text - The formatted date/time string or location name
 * @param props.bold - When true, applies smallBold weight (typically used for event dates to emphasize timing)
 * @param props.tintSoft - The soft brand background color for the circular icon container
 */
export function MetaBadge({
  icon,
  text,
  bold = false,
  tintSoft,
}: {
  icon: { sf: 'calendar' | 'mappin.and.ellipse'; md: 'event' | 'place' };
  text: string;
  bold?: boolean;
  tintSoft: string;
}) {
  return (
    <View style={styles.metaRow}>
      <View style={[styles.metaIconWrap, { backgroundColor: tintSoft }]}>
        <Icon sf={icon.sf} md={icon.md} size={13} color={Brand.maroon} />
      </View>
      <ThemedText
        type={bold ? 'smallBold' : 'small'}
        themeColor={bold ? undefined : 'textSecondary'}
        style={styles.metaText}
      >
        {text}
      </ThemedText>
    </View>
  );
}

/**
 * Compact fact pill (event date or location) used on the Extended Post page.
 *
 * WHAT IT DOES:
 * Renders an icon and short text inside a soft-tinted capsule, so logistics read as scannable
 * tags beneath the description instead of a separate details list.
 *
 * @param props.icon - Platform-specific icon names (SF Symbols for iOS, Material Symbols for Android/Web)
 * @param props.text - The formatted date/time string or location name
 */
export function InfoPill({
  icon,
  text,
}: {
  icon: { sf: 'calendar' | 'mappin.and.ellipse'; md: 'event' | 'place' };
  text: string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.infoPill, { backgroundColor: theme.tintSoft }]}>
      <Icon sf={icon.sf} md={icon.md} size={13} color={Brand.maroon} />
      <ThemedText type="smallBold" style={styles.infoPillText}>
        {text}
      </ThemedText>
    </View>
  );
}

/**
 * Isolates periodic timestamp rendering from the image-heavy parent card.
 *
 * WHY DYNAMIC RELATIVE TIME:
 * Computes human-friendly relative age ("Just now", "45 minutes ago", "3 hours ago",
 * "In 2 days", or exact date) dynamically based on current client clock and server timestamp.
 */
export const PostTimestamp = memo(function PostTimestamp({ post }: { post: Post }) {
  const now = useRelativeClock();
  return <ThemedText type="caption" themeColor="textMuted" style={styles.timestamp}>
    {formatRelativeTime(post.postedAt, post.createdAt, post.monotonicCreatedAt, { now })}
  </ThemedText>;
});

/** Bookmark context changes repaint the small button instead of every banner and paragraph. */
export const SavePostButton = memo(function SavePostButton({ postId }: { postId: string }) {
  const theme = useTheme();
  const { toggleSavePost, isPostSaved } = useFeed();
  const isSaved = isPostSaved(postId);
  return <Pressable onPress={() => toggleSavePost(postId)} accessibilityRole="button"
    accessibilityLabel={isSaved ? 'Remove saved post' : 'Save post'} accessibilityState={{ selected: isSaved }}
    hitSlop={6} style={({ pressed }) => [styles.favoriteButton, pressed && styles.pressed]}>
    <FavoriteStar saved={isSaved} size={16}
      color={isSaved ? Brand.gold : theme.textMuted} />
  </Pressable>;
});

/**
 * Compact share icon for post cards, sized to match {@link SavePostButton}.
 *
 * Opens the OS share sheet with the post's headline, details and link. On web without a share
 * sheet, the text is copied and the icon briefly turns into a checkmark to confirm it.
 */
export const SharePostButton = memo(function SharePostButton({ post }: { post: Post }) {
  const theme = useTheme();
  const { share, copied } = useSharePost(post);
  return <Pressable onPress={share} accessibilityRole="button"
    accessibilityLabel={copied ? 'Post link copied' : 'Share post'}
    hitSlop={6} style={({ pressed }) => [styles.favoriteButton, pressed && styles.pressed]}>
    {copied
      ? <Icon sf="checkmark" md="check" size={16} color={theme.tint} />
      : <Icon sf="square.and.arrow.up" md="share" size={16} color={theme.textMuted} />}
  </Pressable>;
});

const styles = StyleSheet.create({
  fill: {
    width: '100%',
    height: '100%',
  },
  orgPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(17, 24, 28, 0.75)',
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    maxWidth: '70%',
    flexShrink: 1,
  },
  webOrgPill: {
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    maxWidth: '68%',
  },
  overlayOrgText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  webOverlayOrgText: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
  noImageOrgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  noImageOrgText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 3,
  },
  metaIconWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaText: {
    fontSize: 13,
    flexShrink: 1,
  },
  timestamp: {
    flexShrink: 1,
  },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  infoPillText: {
    fontSize: 13,
    flexShrink: 1,
  },
  favoriteButton: {
    width: 32,
    height: 32,
    flexShrink: 0,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as any } : {}),
  },
  pressed: {
    opacity: 0.75,
  },
});
