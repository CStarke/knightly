import { Platform, StyleSheet } from 'react-native';

import { HeaderHorizontalInset, HeaderTopInset, Radius, Spacing } from '@/constants/theme';

/** Shared header geometry and the floating bottom navigation silhouette. */
export const navigationChromeStyles = StyleSheet.create({
  header: {
    borderRadius: Radius.xl,
    // Square native top corners to fill the status-bar region; retain rounded lower corners.
    borderTopLeftRadius: Platform.OS === 'web' ? Radius.xl : 0,
    borderTopRightRadius: Platform.OS === 'web' ? Radius.xl : 0,
    marginHorizontal: HeaderHorizontalInset,
    marginTop: HeaderTopInset,
    overflow: 'hidden',
  },
  bottomBar: {
    borderRadius: Radius.xl,
    left: Spacing.four,
    right: Spacing.four,
    bottom: Spacing.two,
    // Clip the borderless blur surface to the floating rounded shape.
    overflow: 'hidden',
  },
});
