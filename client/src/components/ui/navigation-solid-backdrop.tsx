import { BlurView } from 'expo-blur';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useNavigationBlurTarget, useReduceTransparency } from '@/components/ui/navigation-glass';
import { NavigationBarBlur, NavigationBarColors } from '@/constants/theme';

/**
 * Decorative bottom navigation backdrop: the header's Calvin maroon, translucent, over a live blur.
 *
 * Layers (bottom to top):
 * 1. BlurView: frosts the page content behind the bar. On Android it samples the scene registered
 *    by NavigationBlurTarget (outside the bar, so the bar never blurs itself).
 * 2. Maroon tint at `NavigationBarColors.background` (60% alpha), the same hue as `AppHeader`.
 *
 * ACCESSIBILITY: with iOS Reduce Transparency on, both layers are replaced by one opaque
 * maroon fill (`NavigationBarColors.backgroundOpaque`), matching the header exactly.
 *
 * WHY BLUR UNDER THE MAROON: a translucent tint alone lets busy content show through sharp and
 * fight the white/gold icons; frosting it keeps the see-through feel while the icons stay legible.
 *
 * WHY A SEPARATE FILE: the light/dark glass material (`NavigationGlassBackdrop` in
 * `navigation-glass.tsx`) is kept intact so the bar can switch back with a one-line change.
 *
 * Memoized: tab selection never changes this surface, so switching tabs skips it entirely.
 */
export const NavigationSolidBackdrop = memo(function NavigationSolidBackdrop() {
  const target = useNavigationBlurTarget();
  const reduceTransparency = useReduceTransparency();

  // Reduce Transparency: skip the blur entirely and draw the header's opaque maroon.
  if (reduceTransparency) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: NavigationBarColors.backgroundOpaque }]} />;
  }

  return (
    <BlurView
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      blurTarget={target ?? undefined}
      // Same efficient Android path as the glass backdrop (translucent fallback on API 30 and below).
      blurMethod="dimezisBlurViewSdk31Plus"
      // Deep, dark frost in both themes (see NavigationBarBlur): a light frost washes out the maroon.
      intensity={NavigationBarBlur.intensity}
      tint={NavigationBarBlur.tint}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: NavigationBarColors.background }]} />
    </BlurView>
  );
});
