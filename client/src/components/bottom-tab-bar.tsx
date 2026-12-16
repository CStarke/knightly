/**
 * Shared Mobile Bottom Navigation Bar & Tab Triggers
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Extracted from app-tabs.tsx to provide cross-platform code reuse between native mobile (iOS/Android)
 * and mobile web browsers (< 768px viewports in app-tabs.web.tsx).
 *
 * BRANDING & ERGONOMICS:
 * 1. Floating Surface: Solid Calvin maroon in both themes, matching the header bar.
 * 2. Safe-Area Docking: The floating surface sits above the system home indicator.
 * 3. Compact Icon Layout: Larger centered icons sit within comfortably sized touch targets.
 * 4. Brand-Colored Selection: Crossfade from a muted white icon to gold, with the selected page's title beneath.
 */

import type { TabListProps, TabTriggerSlotProps } from 'expo-router/ui';
import {
  GestureResponderEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedTabIcon } from '@/components/ui/animated-tab-icon';
import { navigationChromeStyles } from '@/components/ui/navigation-chrome';
import { NavigationSolidBackdrop } from '@/components/ui/navigation-solid-backdrop';
import { BottomTabBarSizing, Spacing } from '@/constants/theme';
import { useTabNavigation, type TabMeta } from '@/context/tab-navigation-context';

export interface BottomBarProps extends TabListProps {
  translateY?: SharedValue<number>;
}

/**
 * Compact floating bar with safe-area spacing shared by native and mobile web.
 */
export function BottomBar({
  children,
  style,
  translateY,
  ...props
}: BottomBarProps) {
  const insets = useSafeAreaInsets();

  const animatedStyle = useAnimatedStyle(() => {
    const ty = translateY ? translateY.value : 0;
    return {
      transform: [{ translateY: ty }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.bottomBarWrapper,
        navigationChromeStyles.bottomBar,
        {
          bottom: Math.max(insets.bottom, Spacing.two),
        },
        animatedStyle,
      ]}>

      {/* WHY SOLID: matches the header's maroon. To return to the light/dark glass material,
          swap in <NavigationGlassBackdrop /> from '@/components/ui/navigation-glass' (still wired:
          app-tabs keeps NavigationBlurProvider/Target) and its icon colors in animated-tab-icon. */}
      <NavigationSolidBackdrop />
      <View
        {...props}
        style={[
          styles.bar,
          style,
        ]}>
        {children}
      </View>
    </Animated.View>
  );
}

export interface TabButtonProps extends TabTriggerSlotProps {
  meta: TabMeta;
  index: number;
  activeTabIndex: number;
}

/**
 * Icon-only tab trigger with an accessible name and a subtle selection crossfade.
 *
 * The controller's activeTabIndex owns visual focus. Expo Router's injected isFocused
 * can temporarily point at the initial route after dismissing a native subpage or
 * resuming an external intent; using the controller keeps one tab selected.
 */
export function TabButton({
  meta,
  index,
  activeTabIndex,
  isFocused: _isFocused,
  ...props
}: TabButtonProps) {
  const tabNav = useTabNavigation();
  const effectivelyFocused = activeTabIndex === index;

  const handlePress = (e: GestureResponderEvent) => {
    e.preventDefault?.();
    // The pager/controller owns navigation; avoid a second route action from TabTrigger.
    if (tabNav) {
      tabNav.navigateToTab(index, meta.href);
    } else {
      props.onPress?.(e);
    }
  };

  return (
    <Pressable
      {...(props as any)}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!effectivelyFocused }}
      accessibilityLabel={meta.label}
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
      <AnimatedTabIcon meta={meta} focused={effectivelyFocused} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bottomBarWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  bar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.one,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: BottomTabBarSizing.height,
  },
  pressed: {
    opacity: 0.6,
  },
});
