/**
 * Feed Shared Controls & Filtering Templates
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Consolidated template-level controls for both FeedMobileView and FeedWebView
 * (AGENTS.md Rule 4.5). Unifies search inputs, category filter strips/chips,
 * scope toggles, following banners, and empty state cards.
 *
 * CONSOLIDATION GUARANTEES:
 * 1. Single Source of Truth for Feed Search placeholder copy and styling.
 * 2. Unified Category Filter layout supporting horizontal scrolling (mobile)
 *    and fluid wrapping rows (desktop web).
 * 3. Consistent Filter Reset pill ("Clear filters") with a gold reset badge.
 * 4. Zero duplicate styling or markup drift between mobile and desktop views.
 */

import {
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { Icon } from '@/components/ui/icon';
import { SearchField } from '@/components/ui/search-field';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// ============================================================================
// 1. Feed Search Placeholder Constants & Helper
// ============================================================================

export const DEFAULT_FEED_SEARCH_PLACEHOLDER =
  'Search all events, clubs, locations...';

export const FOLLOWING_FEED_SEARCH_PLACEHOLDER =
  'Search your followed clubs & campus alerts...';

/**
 * Returns the contextual placeholder string based on active feed scope.
 */
export function getFeedSearchPlaceholder(isFollowingScope: boolean = false): string {
  return isFollowingScope
    ? FOLLOWING_FEED_SEARCH_PLACEHOLDER
    : DEFAULT_FEED_SEARCH_PLACEHOLDER;
}

// ============================================================================
// 2. Feed Search Field Component
// ============================================================================

export interface FeedSearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  /** When true, adapts the placeholder to emphasize followed clubs & campus alerts */
  isFollowingScope?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
}

/**
 * Standardized search input for the Campus Feed with context-aware placeholder.
 */
export function FeedSearchField({
  value,
  onChangeText,
  isFollowingScope = false,
  placeholder,
  autoFocus = false,
}: FeedSearchFieldProps) {
  const resolvedPlaceholder =
    placeholder ?? getFeedSearchPlaceholder(isFollowingScope);

  return (
    <SearchField
      value={value}
      onChangeText={onChangeText}
      placeholder={resolvedPlaceholder}
      autoFocus={autoFocus}
    />
  );
}

// ============================================================================
// 3. Feed Clear Pill Component
// ============================================================================

export interface FeedClearPillProps {
  onClear: () => void;
  label?: string;
}

/**
 * Active filter reset pill: a soft gold-tinted capsule with a solid gold
 * "reset" badge on its leading edge.
 *
 * WHY GOLD INSTEAD OF BRIGHT RED: The previous red "cancel" styling read as a
 * destructive error action. Resetting filters is a neutral, recoverable action,
 * so the pill now shares the gold accent language of the selected category
 * chips it sits beside, and uses theme-aware surface tokens (`accentSoft`,
 * `border`, `text`) so it stays legible in both light and dark modes.
 *
 * @param onClear - Invoked on press; callers decide what "reset" means for
 *   their screen (e.g. query, categories, and audience scope).
 * @param label - Visible button copy. Defaults to "Clear filters".
 */
export function FeedClearPill({
  onClear,
  label = 'Clear filters',
}: FeedClearPillProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onClear}
      accessibilityRole="button"
      accessibilityLabel="Clear active filters"
      // Small pill target: extend the touch area to a comfortable ~44px height.
      hitSlop={8}
      style={({ pressed }) => [
        styles.resetPill,
        { backgroundColor: theme.accentSoft, borderColor: theme.border },
        pressed && styles.resetPillPressed,
      ]}
    >
      {/* Leading circular badge: gold fill with a charcoal "reset" arrow glyph */}
      <View style={styles.resetBadge}>
        <Icon
          sf="arrow.counterclockwise"
          md="restart_alt"
          size={11}
          weight="bold"
          color={Brand.charcoal}
        />
      </View>
      <ThemedText style={[styles.resetPillText, { color: theme.text }]}>{label}</ThemedText>
    </Pressable>
  );
}

// ============================================================================
// 5. Feed Filter Chips Section Component
// ============================================================================

export interface FeedChipOptionItem {
  key: string;
  label: string;
  selected: boolean;
}

export interface FeedFilterChipsProps {
  options: FeedChipOptionItem[];
  onSelectOption: (key: string) => void;
  isFilterActive: boolean;
  onClear: () => void;
  /** When true, wraps chips into fluid rows for desktop web; otherwise scrolls horizontally */
  wrap?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Unified category & scope chip strip with integrated filter reset pill.
 */
export function FeedFilterChips({
  options,
  onSelectOption,
  isFilterActive,
  onClear,
  wrap = false,
  containerStyle,
}: FeedFilterChipsProps) {
  if (wrap) {
    return (
      <View style={[styles.desktopWrapRow, containerStyle]}>
        {options.map((opt) => (
          <Chip
            key={opt.key}
            label={opt.label}
            selected={opt.selected}
            onPress={() => onSelectOption(opt.key)}
            tone="gold"
          />
        ))}

        {isFilterActive && <FeedClearPill onClear={onClear} />}
      </View>
    );
  }

  return (
    <View style={[styles.mobileScrollContainer, containerStyle]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.mobileScrollContent}
      >
        {options.map((opt) => (
          <Chip
            key={opt.key}
            label={opt.label}
            selected={opt.selected}
            onPress={() => onSelectOption(opt.key)}
            tone="gold"
          />
        ))}

        {isFilterActive && <FeedClearPill onClear={onClear} />}
      </ScrollView>
    </View>
  );
}

// ============================================================================
// 6. Feed Following Banner Component
// ============================================================================

export interface FeedFollowingBannerProps {
  followedCount: number;
  onPress: () => void;
  showStar?: boolean;
  interactiveHint?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Explanatory status banner indicating followed clubs count and campus inclusion.
 */
export function FeedFollowingBanner({
  followedCount,
  onPress,
  showStar = false,
  interactiveHint = false,
  style,
}: FeedFollowingBannerProps) {
  const clubNoun = followedCount === 1 ? 'club' : 'clubs';
  const accessibilityLabel = `Following ${followedCount} ${clubNoun}. ${
    interactiveHint
      ? 'Tap to view and explore campus clubs.'
      : 'Campus-wide events included.'
  }`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.followingBar, pressed && styles.pressed, style]}
    >
      {showStar && <Icon sf="star.fill" md="star" size={13} color={Brand.gold} />}
      <ThemedText
        type="caption"
        themeColor="textMuted"
        numberOfLines={1}
        style={styles.followingCaption}
      >
        Following {followedCount} {clubNoun} · campus-wide events included
        {interactiveHint ? ' (tap to browse clubs)' : ''}
      </ThemedText>
    </Pressable>
  );
}

// ============================================================================
// 7. Feed Empty State Component
// ============================================================================

export type FeedEmptyStateType =
  | 'no-following-posts'
  | 'no-filter-matches'
  | 'no-saved-posts'
  | 'no-posts';

export interface FeedEmptyStateProps {
  type: FeedEmptyStateType;
  title?: string;
  subtitle?: string;
  buttonLabel?: string;
  onBrowseClubs?: () => void;
  onClearFilters?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Standardized empty state card for campus feed views.
 */
export function FeedEmptyState({
  type,
  title,
  subtitle,
  buttonLabel,
  onBrowseClubs,
  onClearFilters,
  style,
}: FeedEmptyStateProps) {
  if (type === 'no-saved-posts') {
    return (
      <Card style={[styles.emptyCard, style]}>
        <Icon sf="star" md="star_border" size={28} color={Brand.gold} />
        <ThemedText type="smallBold">{title ?? 'No saved posts yet'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.emptySub}>
          {subtitle ?? 'Tap the star on any announcement or event to save it here for quick reference.'}
        </ThemedText>
      </Card>
    );
  }

  if (type === 'no-following-posts') {
    return (
      <Card style={[styles.emptyCard, style]}>
        <Icon sf="sparkles" md="auto_awesome" size={28} color={Brand.gold} />
        <ThemedText type="smallBold">{title ?? 'No posts from your followed clubs'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.emptySub}>
          {subtitle ?? 'Follow campus clubs to see their upcoming events, workshops, and announcements here.'}
        </ThemedText>
        {onBrowseClubs && (
          <Pressable onPress={onBrowseClubs} style={styles.emptyCta}>
            <ThemedText style={styles.emptyCtaText}>{buttonLabel ?? 'Browse Campus Clubs'}</ThemedText>
          </Pressable>
        )}
      </Card>
    );
  }

  if (type === 'no-posts') {
    return (
      <Card style={[styles.emptyCard, style]}>
        <Icon sf="newspaper" md="article" size={28} color={Brand.gold} />
        <ThemedText type="smallBold">{title ?? 'No campus announcements yet'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.emptySub}>
          {subtitle ?? 'Check back soon for upcoming university events and student club activities.'}
        </ThemedText>
        {onBrowseClubs && (
          <Pressable onPress={onBrowseClubs} style={styles.emptyCta}>
            <ThemedText style={styles.emptyCtaText}>{buttonLabel ?? 'Browse Campus Clubs'}</ThemedText>
          </Pressable>
        )}
      </Card>
    );
  }

  return (
    <Card style={[styles.emptyCard, style]}>
      <Icon sf="magnifyingglass" md="search" size={26} color={Brand.gold} />
      <ThemedText type="smallBold">{title ?? 'Nothing matches those filters'}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.emptySub}>
        {subtitle ?? 'Try searching for a different keyword or select another category.'}
      </ThemedText>
      {onClearFilters && (
        <Pressable onPress={onClearFilters} style={styles.emptyCta}>
          <ThemedText style={styles.emptyCtaText}>{buttonLabel ?? 'Clear Filters'}</ThemedText>
        </Pressable>
      )}
    </Card>
  );
}

// Re-export error banner and skeleton templates for single-source feed controls (AGENTS.md Rule 4.5)
export { ErrorBanner, type ErrorBannerProps } from '@/components/ui/error-banner';
export {
  FeedLoadingSkeleton,
  PostCardSkeleton,
  Skeleton,
  SkeletonCard,
  SkeletonLine,
  type FeedLoadingSkeletonProps,
  type PostCardSkeletonProps,
} from '@/components/ui/skeleton';

// ============================================================================
// 8. Shared Styles
// ============================================================================

const styles = StyleSheet.create({
  desktopWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one + 3,
    alignItems: 'center',
    paddingVertical: Spacing.half,
  },
  mobileScrollContainer: {
    marginHorizontal: -Spacing.three,
  },
  mobileScrollContent: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.one + 2,
    alignItems: 'center',
    paddingVertical: Spacing.half,
  },
  // Surface/border colors are applied inline from theme tokens (light/dark aware).
  resetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    // Tighter leading padding so the circular badge visually hugs the capsule edge.
    paddingLeft: 4,
    paddingRight: Spacing.two + 2,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  resetPillPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.97 }],
  },
  resetBadge: {
    width: 20,
    height: 20,
    borderRadius: Radius.pill,
    backgroundColor: Brand.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetPillText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  followingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  followingCaption: {
    fontSize: 12,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.five,
    gap: Spacing.two,
  },
  emptySub: {
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 18,
  },
  emptyCta: {
    marginTop: Spacing.two,
    backgroundColor: Brand.gold,
    paddingHorizontal: Spacing.three,
    paddingVertical: 9,
    borderRadius: Radius.pill,
  },
  emptyCtaText: {
    color: '#0B0C0E',
    fontWeight: '700',
    fontSize: 13,
  },
  pressed: {
    opacity: 0.75,
  },
});
