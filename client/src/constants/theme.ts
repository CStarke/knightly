/**
 * Design Tokens & Brand System
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Knightly adheres to Calvin University's official brand guidelines (Maroon & Gold) while adapting
 * them specifically for modern high-DPI OLED and LCD displays.
 *
 * WHY COLOR TUNING (CALVIN MAROON #5E1A24 VS #8C2131):
 * Calvin University's official print spot color is Pantone 201 C (#8C2131).
 * On printed cardstock and fabric, ink absorbs ambient light to produce a dark, regal wine tone.
 * However, on backlit mobile OLED displays, emitting raw #8C2131 appears bright saturated red/magenta,
 * which looks like a critical error alert rather than collegiate maroon.
 * Tuning `Brand.maroon` to `#5E1A24` restores the rich, stately visual depth on digital screens.
 *
 * WHY GOLD COLOR TUNING (CALVIN GOLD #E8B019 VS #F3CD00 & #D4A017):
 * Pure canary yellow (#F3CD00) emits high green light on backlit mobile screens, appearing
 * harsh and highlighter-like, while darker golds can lose their vibrant punch on dark surfaces.
 * Tuning `Brand.gold` to `#E8B019` maintains genuine collegiate gold warmth and luster while
 * preserving radiant luminosity and high contrast alongside Calvin Maroon (#5E1A24).
 *
 * WHY DUAL-MODE SEMANTIC TOKENS (Colors.light & Colors.dark):
 * Every UI element references semantic tokens (`text`, `textSecondary`, `background`, `border`)
 * rather than hardcoded hex values, enabling seamless system appearance switching and WCAG AA
 * contrast compliance in both dark and light modes.
 */

import "@/global.css";

import { Platform } from "react-native";

export const Brand = {
  // Primary Palette
  maroon: '#5E1A24',
  maroonClassic: '#8C2131',
  maroonDark: '#450F18',
  maroonLight: '#8C2131',
  gold: '#E8B019',
  goldDark: '#B38410',
  goldSoft: '#FFFBEA',

  // Secondary Palette (Pantone 200 U, 7458 U, 359 U)
  brightRed: '#C2002F',
  renewBlue: '#71B1C8',
  renewBlueSoft: '#EEF6F9',
  trueGreen: '#A2D683',
  renewGreen: '#A2D683',
  trueGreenSoft: '#F2F9EE',
  renewGreenSoft: '#F2F9EE',
  /**
   * Standard high-contrast foreground color for text/icons on Renew Green (`#A2D683`).
   *
   * ARCHITECTURAL RATIONALE:
   * Renew Green is a pastel color with high relative luminance (~0.57). White text (#FFFFFF)
   * produces an illegible ~1.3:1 contrast ratio (failing WCAG AA). Dark Forest Slate (#142912)
   * delivers an exceptional ~9.2:1 contrast ratio (exceeding WCAG AAA 7:1), ensuring crystal-clear
   * readability, visual punch, and natural harmony with the organic Renew Green palette.
   */
  onRenewGreen: '#142912',

  // Official Neutrals
  charcoal: '#1C1D21',
  pureBlack: '#000000',
  pureWhite: '#FFFFFF',
} as const;

export const Colors = {
  light: {
    text: '#11181C',
    textSecondary: '#545F68',
    textMuted: '#838D95',
    background: '#F6F6F8',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#ECECEF',
    border: '#E0E2E7',
    tint: Brand.maroon,
    tintSoft: '#F7E9EB',
    onTint: '#FFFFFF',
    onRenewGreen: Brand.onRenewGreen,
    accent: Brand.gold,
    accentDark: Brand.goldDark,
    accentSoft: Brand.goldSoft,
    danger: Brand.brightRed,
    dangerSoft: '#FDE8EC',
    success: '#2E7D32',
    successSoft: Brand.trueGreenSoft,
    warning: '#D97706',
    warningSoft: '#FEF3C7',
    info: Brand.renewBlue,
    infoSoft: Brand.renewBlueSoft,
  },
  dark: {
    text: '#F1F2F4',
    textSecondary: '#9CA3AF',
    textMuted: '#6B7280',
    background: '#0B0C0E',
    backgroundElement: '#141619',
    backgroundSelected: '#1F2328',
    border: '#2A2E35',
    tint: '#D94D60',
    tintSoft: '#291216',
    onTint: '#FFFFFF',
    onRenewGreen: Brand.onRenewGreen,
    accent: Brand.gold,
    accentDark: Brand.goldDark,
    accentSoft: '#2A2408',
    danger: Brand.brightRed,
    dangerSoft: '#301217',
    success: Brand.trueGreen,
    successSoft: '#182914',
    warning: '#F59E0B',
    warningSoft: '#2C1F0A',
    info: '#8AC3D8',
    infoSoft: '#132832',
  },
} as const;

/** Navigation materials: opaque white in light mode, translucent glass in dark mode. */
// Used by NavigationGlassBackdrop, kept for switching the bar back to glass.
export const NavigationGlass = {
  light: {
    tint: Brand.pureWhite,
  },
  dark: {
    tint: 'rgba(20, 22, 25, 0.42)',
  },
} as const;

/**
 * Bottom navigation bar colors. The bar shares the header's solid maroon in both themes, so its
 * icons use the header's contrast pairing (white text, gold accent) instead of the page tint.
 */
export const NavigationBarColors = {
  /**
   * Header maroon (`Brand.maroon` #5E1A24 = rgb 94, 26, 36) at 60% opacity, layered over a
   * live blur so page content shows through the floating bar frosted. Raise the alpha toward 1
   * for a more solid bar.
   */
  background: 'rgba(94, 26, 36, 0.6)',
  /** Fully opaque header maroon, used instead of tint + blur when iOS Reduce Transparency is on. */
  backgroundOpaque: Brand.maroon,
  /** Unselected tab icons: muted white, like the header subtitle. */
  icon: 'rgba(255,255,255,0.72)',
  /** Selected tab icon and title: Calvin gold, like the header's wordmark dot. */
  iconSelected: Brand.gold,
} as const;

/**
 * Frosted blur under the nav bar's maroon tint (NavigationSolidBackdrop).
 *
 * WHY THICK + DARK: a thin material let too much light through and the bar read bright and
 * washed out; the thick dark material at a higher intensity gives a deeper frost so the maroon
 * stays rich and the white/gold icons keep contrast. Lower `intensity` for a lighter frost.
 */
export const NavigationBarBlur = {
  intensity: 80,
  tint: 'systemThickMaterialDark',
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;
export type Theme = (typeof Colors)['light'];

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'Georgia',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  android: {
    sans: 'Roboto',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'Gotham, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Constantia, "Century Schoolbook", Georgia, serif',
    rounded: 'var(--font-rounded)',
    mono: 'ui-monospace, monospace',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 26,
  pill: 999,
} as const;

/** Space reserved for the fixed top bar on web. */
export const WebHeaderInset = 72;
/** Native mastheads reach the screen edges; web retains its floating gutters. */
export const HeaderHorizontalInset = Platform.OS === 'web' ? Spacing.two : 0;
/** Native mastheads extend behind the status bar with safe-area padding inside. */
export const HeaderTopInset = Platform.OS === 'web' ? Spacing.two : 0;
export const MaxContentWidth = 800;

/** Standard bottom content inset to provide generous breathing room above the floating tab bar across all tab screens. */
export const BottomTabContentInset = 96;

/** Compact dock dimensions shared by both icon layers and every tab's touch target. */
export const BottomTabBarSizing = {
  height: 56,
  iconSize: 30,
  iconFrameSize: Spacing.five + Spacing.one,
  /** Upward shift (px) of the selected icon so its title fits underneath. */
  selectedIconLift: 7,
  /** Selected icon scale; slightly smaller so icon + title fit the 56px bar. */
  selectedIconScale: 0.9,
  /** Selected-page title typography and its distance from the bar's bottom edge. */
  labelFontSize: 11,
  labelLineHeight: 13,
  labelBottomOffset: Spacing.one,
} as const;
