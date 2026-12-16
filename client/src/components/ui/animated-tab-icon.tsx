import bold from 'expo-symbols/androidWeights/bold';
import { memo, useEffect, useRef } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon, type IconProps } from '@/components/ui/icon';
import { BottomTabBarSizing, NavigationBarColors } from '@/constants/theme';
import type { TabMeta } from '@/context/tab-navigation-context';

// A stable weight object lets unchanged selected glyphs reuse their font views.
const SELECTED_ICON_WEIGHT: IconProps['weight'] = { ios: 'bold', android: bold };

/**
 * Keeps the existing selection animation isolated from tab-controller updates.
 * Only a focus or icon metadata change rerenders this visual subtree (colors are fixed
 * because the bar is maroon in both themes);
 * shared-value transforms and crossfades continue on the UI thread as before.
 */
export const AnimatedTabIcon = memo(function AnimatedTabIcon({ meta, focused }: { meta: TabMeta; focused: boolean }) {
  const progress = useSharedValue(focused ? 1 : 0);
  const focusedRef = useRef(focused);
  focusedRef.current = focused;

  useEffect(() => {
    cancelAnimation(progress);
    if (AppState.currentState === 'active') {
      progress.value = withSpring(focused ? 1 : 0, {
        damping: 14,
        stiffness: 170,
        mass: 0.6,
      });
    } else {
      progress.value = focused ? 1 : 0;
    }
  }, [focused, progress]);

  // Read the latest selection on resume so a frozen spring cannot highlight an old tab.
  useEffect(() => {
    const sub = AppState.addEventListener('change', () => {
      cancelAnimation(progress);
      progress.value = focusedRef.current ? 1 : 0;
    });
    return () => sub.remove();
  }, [progress]);

  const iconContainerAnimatedStyle = useAnimatedStyle(() => {
    // WHY LIFT + SHRINK: the selected tab shows its title under the icon, so the icon rises and
    // eases down slightly to make room inside the fixed bar height; unselected icons stay centered.
    const translateY = interpolate(progress.value, [0, 1], [0, -BottomTabBarSizing.selectedIconLift]);
    const scale = interpolate(progress.value, [0, 1], [1, BottomTabBarSizing.selectedIconScale]);
    return { transform: [{ translateY }, { scale }] };
  });
  // The title fades and rises in with the same spring, so icon and label move as one.
  const labelAnimatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: interpolate(progress.value, [0, 1], [BottomTabBarSizing.selectedIconLift, 0]) }],
  }));
  const activeIconStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const inactiveIconStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));

  return (
    <View style={styles.tabContent}>
      <Animated.View style={[styles.iconWrapper, iconContainerAnimatedStyle]}>
        <Animated.View style={[styles.iconLayer, inactiveIconStyle]}>
          <Icon sf={meta.sf} md={meta.md} size={BottomTabBarSizing.iconSize} color={NavigationBarColors.icon} weight="regular" />
        </Animated.View>
        <Animated.View style={[styles.iconLayer, activeIconStyle]}>
          <Icon
            sf={meta.sfActive ?? meta.sf}
            md={meta.mdActive ?? meta.md}
            size={BottomTabBarSizing.iconSize}
            color={NavigationBarColors.iconSelected}
            weight={SELECTED_ICON_WEIGHT}
          />
        </Animated.View>
      </Animated.View>
      {/* Selected-page title. Hidden from screen readers: the parent Pressable already
          announces meta.label, so exposing this text would read the name twice. */}
      <Animated.Text
        pointerEvents="none"
        numberOfLines={1}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.label, { color: NavigationBarColors.iconSelected }, labelAnimatedStyle]}>
        {meta.label}
      </Animated.Text>
    </View>
  );
});

const styles = StyleSheet.create({
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
    height: BottomTabBarSizing.height,
  },
  iconWrapper: {
    width: BottomTabBarSizing.iconFrameSize,
    height: BottomTabBarSizing.iconFrameSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    position: 'absolute',
    bottom: BottomTabBarSizing.labelBottomOffset,
    fontSize: BottomTabBarSizing.labelFontSize,
    lineHeight: BottomTabBarSizing.labelLineHeight,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
