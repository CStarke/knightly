import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getAppHeaderHeight } from '@/components/ui/app-header';
import { HeaderBackButton } from '@/components/ui/header-back-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Diameter of the floating back button's circular surface. */
const FLOATING_BACK_SIZE = 40;

/**
 * Distance from the top of the screen to just below the floating back button.
 *
 * Pages using {@link FloatingBackHeader} pass this to `Screen`'s `topInset`, so content starts
 * right under the button instead of under the (invisible) full masthead height.
 *
 * @param insetsTop - Top safe-area inset (status bar / notch), in px
 * @returns Content top offset in px
 */
export function getFloatingBackHeaderInset(insetsTop: number): number {
  return insetsTop + Spacing.two + FLOATING_BACK_SIZE + Spacing.two;
}

/**
 * Chrome-free header: just a round back button floating over the page, top-left.
 *
 * WHY KEEP THE FULL MASTHEAD HEIGHT (TRANSPARENT):
 * In the native pager, one `HeaderOverlay` serves every page and measures its header to inset
 * them all. If this header were shorter, the feed sliding underneath would jump while a post
 * opens or closes. So the container keeps `AppHeader`'s exact height but is transparent and
 * `box-none`, and pages using it offset their own content with
 * {@link getFloatingBackHeaderInset} instead.
 *
 * @param props.onPress - Back action
 * @param props.accessibilityLabel - Screen reader label for the button
 */
export function FloatingBackHeader({ onPress, accessibilityLabel = 'Go back' }: {
  onPress: () => void;
  accessibilityLabel?: string;
}): ReactElement {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  return (
    <View pointerEvents="box-none" style={{ height: getAppHeaderHeight(insets.top) }}>
      <View
        style={[
          styles.button,
          { top: insets.top + Spacing.two, backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}
      >
        <HeaderBackButton onPress={onPress} accessibilityLabel={accessibilityLabel} color={theme.text} size={22} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    left: Spacing.three,
    width: FLOATING_BACK_SIZE,
    height: FLOATING_BACK_SIZE,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    // Soft lift so the button reads against busy starfield and text scrolling beneath it.
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3,
  },
});
