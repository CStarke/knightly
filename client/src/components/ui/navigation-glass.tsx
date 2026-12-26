import { BlurTargetView, BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { createContext, memo, useContext, useEffect, useRef, useState, type ComponentRef, type PropsWithChildren, type RefObject } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type ViewProps } from 'react-native';

import { NavigationGlass } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';

const NavigationBlurContext = createContext<RefObject<ComponentRef<typeof View> | null> | null>(null);

/** Provides one stable Android blur target for the tab scene and its floating bar. */
export function NavigationBlurProvider({ children }: PropsWithChildren) {
  const target = useRef<ComponentRef<typeof View> | null>(null);
  return <NavigationBlurContext.Provider value={target}>{children}</NavigationBlurContext.Provider>;
}

/**
 * The registered page-content capture ref, for other nav backdrops (e.g. NavigationSolidBackdrop)
 * that blur the same scene. Null outside NavigationBlurProvider.
 */
export function useNavigationBlurTarget() {
  return useContext(NavigationBlurContext);
}

/**
 * Whether iOS "Reduce Transparency" is on. Nav backdrops render fully opaque when true.
 * Always false elsewhere: Android and web expose no equivalent setting.
 * Updates live while the app stays open.
 */
export function useReduceTransparency() {
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let mounted = true;
    // Respect changes while the app stays open; ignore an initial response after unmount.
    void AccessibilityInfo.isReduceTransparencyEnabled().then(value => {
      if (mounted) setReduceTransparency(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => { mounted = false; subscription.remove(); };
  }, []);

  return reduceTransparency;
}

/** Captures page content separately from the bar to avoid recursive self-blurring on Android. */
export function NavigationBlurTarget({ children, ...props }: ViewProps) {
  const target = useContext(NavigationBlurContext);
  return <BlurTargetView {...props} ref={target}>{children}</BlurTargetView>;
}

/**
 * Decorative navigation backdrop: opaque in light mode and glass in dark mode.
 * Dark mode uses native Liquid Glass on supported iOS builds, otherwise live
 * backdrop blur. Android API 30 and below use Expo's translucent
 * fallback to avoid the expensive software blur path on older phones.
 */
// Tab selection does not change this material. Its own theme/accessibility state
// and blur-target context still update normally; native backdrop sampling stays live.
export const NavigationGlassBackdrop = memo(function NavigationGlassBackdrop() {
  const target = useContext(NavigationBlurContext);
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const theme = useTheme();
  const reduceTransparency = useReduceTransparency();

  // A real solid view guarantees light mode stays opaque on every platform.
  if (scheme === 'light' || reduceTransparency) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: theme.backgroundElement }]} />;
  }

  // Check both the compiled feature and runtime API before creating a native glass view.
  if (Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable()) {
    return (
      <GlassView
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        glassEffectStyle="regular"
        colorScheme={scheme}
        tintColor={NavigationGlass[scheme].tint}
      />
    );
  }

  return (
    <BlurView
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      blurTarget={target ?? undefined}
      blurMethod="dimezisBlurViewSdk31Plus"
      intensity={55}
      tint={scheme === 'dark' ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: NavigationGlass[scheme].tint }]} />
    </BlurView>
  );
});
