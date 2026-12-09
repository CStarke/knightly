import bold from 'expo-symbols/androidWeights/bold';
import { memo, useEffect, useRef } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon, type IconProps } from '@/components/ui/icon';
import { BottomTabBarSizing } from '@/constants/theme';
import type { TabMeta } from '@/context/tab-navigation-context';
import { useTheme } from '@/hooks/use-theme';

// A stable weight object lets unchanged selected glyphs reuse their font views.
const SELECTED_ICON_WEIGHT: IconProps['weight'] = { ios: 'bold', android: bold };

/**
 * Keeps the existing selection animation isolated from tab-controller updates.
 * Only a focus, icon metadata, or theme change rerenders this visual subtree;
 * shared-value transforms and crossfades continue on the UI thread as before.
 */
export const AnimatedTabIcon = memo(function AnimatedTabIcon({ meta, focused }: { meta: TabMeta; focused: boolean }) {
  const theme = useTheme();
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
    // Keep all icons on one baseline; a small scale change reinforces selection.
    const scale = interpolate(progress.value, [0, 1], [1, 1.04]);
    return { transform: [{ scale }] };
  });
  const activeIconStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const inactiveIconStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));

  return (
    <View style={styles.tabContent}>
      <Animated.View style={[styles.iconWrapper, iconContainerAnimatedStyle]}>
        <Animated.View style={[styles.iconLayer, inactiveIconStyle]}>
          <Icon sf={meta.sf} md={meta.md} size={BottomTabBarSizing.iconSize} color={theme.textMuted} weight="regular" />
        </Animated.View>
        <Animated.View style={[styles.iconLayer, activeIconStyle]}>
          <Icon
            sf={meta.sfActive ?? meta.sf}
            md={meta.mdActive ?? meta.md}
            size={BottomTabBarSizing.iconSize}
            color={theme.tint}
            weight={SELECTED_ICON_WEIGHT}
          />
        </Animated.View>
      </Animated.View>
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
});
