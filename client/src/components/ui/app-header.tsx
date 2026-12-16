import type { PropsWithChildren, ReactNode, Ref } from "react";
import { type LayoutChangeEvent, type StyleProp, StyleSheet, View, type ViewStyle, type ViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { navigationChromeStyles } from "@/components/ui/navigation-chrome";
import { Brand, Fonts, MaxContentWidth, Spacing } from "@/constants/theme";

type AppHeaderProps = PropsWithChildren<{
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
  onLayout?: (event: LayoutChangeEvent) => void;
  /** Measurement anchor for a continuous login-to-header wordmark handoff. */
  wordmarkRef?: Ref<ViewInstance>;
}>;

/**
 * Line height of the masthead title, and the fixed height of the optional `left` slot.
 *
 * WHY THE LEFT SLOT IS PINNED TO THE TITLE LINE:
 * The back button is 32px tall (24px icon + 4px padding each side). It previously also carried
 * a 4px bottom margin, making the wordmark row 36px instead of 34px, so every page with a back
 * arrow had a 2px taller header than the tab pages. Locking the slot to the title's line height
 * means any `left` content is centered on the title and can never change the header height.
 */
const TITLE_LINE_HEIGHT = 34;

export function getAppHeaderHeight(insetsTop: number): number {
  const paddingTop = insetsTop > 0 ? insetsTop + Spacing.one : Spacing.three;
  // Title line (34), group gap (2), caption line (16), then bottom padding.
  return paddingTop + TITLE_LINE_HEIGHT + 2 + 16 + Spacing.three;
}

/**
 * Rounded Calvin Maroon masthead with the title and gold period.
 */
export function AppHeader({
  title,
  subtitle,
  left,
  right,
  style,
  children,
  onLayout,
  wordmarkRef,
}: AppHeaderProps) {
  const insets = useSafeAreaInsets();
  const paddingTop = insets.top > 0 ? insets.top + Spacing.one : Spacing.three;

  return (
    <View
      onLayout={onLayout}
      style={[styles.header, navigationChromeStyles.header, { paddingTop, backgroundColor: Brand.maroon }, style]}
    >
      <View style={styles.inner}>
        <View style={styles.titleRow}>
          <View style={styles.titleGroup}>
            <View ref={wordmarkRef} collapsable={false} style={styles.wordmarkRow}>
              {left ? <View style={styles.leftContainer}>{left}</View> : null}
              <ThemedText type="title" style={styles.title} numberOfLines={1} ellipsizeMode="tail">
                {title}
              </ThemedText>
              <View style={styles.dot} />
            </View>
            {subtitle ? (
              <ThemedText type="caption" style={styles.subtitle} numberOfLines={1} ellipsizeMode="tail">
                {subtitle}
              </ThemedText>
            ) : null}
          </View>

          {right}
        </View>

        {children}
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    position: "relative",
    overflow: "hidden",
    backgroundColor: Brand.maroon,
  },
  inner: {
    width: "100%",
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
    zIndex: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.three,
  },
  titleGroup: {
    flexShrink: 1,
    gap: 2,
  },
  wordmarkRow: {
    flexDirection: "row",
    // Measure the wordmark itself rather than the potentially wider subtitle beneath it.
    alignSelf: "flex-start",
    alignItems: "flex-end",
    gap: Spacing.one,
  },
  leftContainer: {
    // Same height as the title line, so a back arrow never grows the header (see TITLE_LINE_HEIGHT).
    height: TITLE_LINE_HEIGHT,
    marginRight: Spacing.two,
    justifyContent: "center",
    alignItems: "center",
  },
  title: {
    color: "#FFFFFF",
    fontFamily: Fonts.serif,
    fontSize: 28,
    lineHeight: TITLE_LINE_HEIGHT,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Brand.gold,
    marginBottom: 6,
  },
  subtitle: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
});
