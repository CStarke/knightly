/**
 * Selection Control Templates: RadioDot & Checkbox
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * Pure visual indicators for single-choice (radio) and multi-choice (checkbox) rows. They hold no
 * state and handle no presses: the parent row's Pressable owns the tap target and accessibility
 * role, so the whole row is tappable and these stay reusable across dialogs and settings screens.
 *
 * WHY VIEWS INSTEAD OF ICON GLYPHS: a drawn ring + filled dot gives the "fills in" radio look
 * (no checkmark), and a drawn rounded box lets the checkbox use any brand color with a consistent
 * corner radius on iOS, Android and web, where SF Symbols / Material glyph shapes differ.
 */

import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Outer size (px) of both controls, so radios and checkboxes line up in mixed lists. */
const CONTROL_SIZE = 22;

export type SelectionControlProps = {
  /** Whether the option is selected / checked. */
  selected: boolean;
  /** Selected color. Defaults to Calvin gold. */
  color?: string;
};

/**
 * Radio indicator: an empty ring when unselected; a colored ring with a filled center dot when
 * selected.
 */
export function RadioDot({ selected, color = Brand.gold }: SelectionControlProps) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[styles.radio, { borderColor: selected ? color : theme.textMuted }]}>
      {selected ? <View style={[styles.radioDot, { backgroundColor: color }]} /> : null}
    </View>
  );
}

/**
 * Rounded checkbox: an outlined rounded square when unchecked; a solid rounded square with a
 * bold maroon checkmark when checked (maroon on gold matches the brand's gold buttons).
 */
export function Checkbox({ selected, color = Brand.gold }: SelectionControlProps) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        styles.checkbox,
        selected
          ? { backgroundColor: color, borderColor: color }
          : { borderColor: theme.textMuted },
      ]}>
      {selected ? <Icon sf="checkmark" md="check" size={14} color={Brand.maroon} weight="bold" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  radio: {
    width: CONTROL_SIZE,
    height: CONTROL_SIZE,
    borderRadius: CONTROL_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    // Leaves a 3px gap inside the 2px ring so the fill reads as a dot, not a solid disc.
    width: CONTROL_SIZE - 10,
    height: CONTROL_SIZE - 10,
    borderRadius: (CONTROL_SIZE - 10) / 2,
  },
  checkbox: {
    width: CONTROL_SIZE,
    height: CONTROL_SIZE,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
