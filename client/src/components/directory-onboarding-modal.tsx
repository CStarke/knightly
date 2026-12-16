/**
 * FERPA Campus Directory Onboarding Modal
 *
 * ARCHITECTURAL CONTEXT & RATIONALE:
 * In compliance with the Family Educational Rights and Privacy Act (FERPA)
 * and Calvin University student data governance:
 * - Student information is NOT publicly listed by default.
 * - On first sign-in, students are presented this onboarding dialog to explicitly
 *   choose whether they wish to be listed in the campus-wide directory, and if so,
 *   which contact fields (email, phone) should be visible.
 *
 * TEMPLATE-LEVEL INHERITANCE INVARIANT:
 * Strictly inherits the centralized `ModalDialog` template from `@/components/ui/modal-dialog`,
 * gaining edge-to-edge translucent backdrop handling, accessibility boundaries, and fluid
 * keyboard avoidance automatically.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { ModalDialog, ModalHeader } from '@/components/ui/modal-dialog';
import { Checkbox, RadioDot } from '@/components/ui/selection-controls';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type DirectoryVisibleFields = {
  email: boolean;
  phone: boolean;
};

export type DirectoryOnboardingModalProps = {
  /** Whether the modal is currently visible */
  visible: boolean;
  /** Invoked when student saves their privacy preference */
  onComplete: (preferences: {
    directoryOptIn: boolean;
    directoryVisibleFields: DirectoryVisibleFields;
  }) => void;
};

// The two directory choices, in display order. Private comes first: it is the FERPA default.
const DIRECTORY_OPTIONS: ReadonlyArray<{ label: string; value: boolean }> = [
  { label: 'Keep Unlisted (Private)', value: false },
  { label: 'List in Campus Directory', value: true },
];

// Contact fields a listed student can expose, in display order.
const DIRECTORY_FIELDS: ReadonlyArray<{ key: keyof DirectoryVisibleFields; label: string }> = [
  { key: 'email', label: 'Calvin Email Address' },
  { key: 'phone', label: 'Phone Number' },
];

/**
 * WHY ONE TEXT INSET: every line of body text (description, option labels, field heading and
 * names, footer note) starts at this inset, which equals ModalHeader's horizontal padding, so
 * the body text shares one left edge with the header's shield icon. Filled rows use it as their
 * inner padding; free-standing text uses it as a margin.
 */
const TEXT_INSET = Spacing.three + 4;

/**
 * FERPA Directory Privacy Consent Dialog
 */
export function DirectoryOnboardingModal({
  visible,
  onComplete,
}: DirectoryOnboardingModalProps) {
  const theme = useTheme();

  // Step 1: State management for opt-in selection and field toggles
  // Default: opt-in is false (private) per FERPA strict compliance
  const [optIn, setOptIn] = useState<boolean>(false);
  const [visibleFields, setVisibleFields] = useState<DirectoryVisibleFields>({
    email: true,
    phone: false,
  });

  // Step 2: Field toggle helper
  const toggleField = (field: keyof DirectoryVisibleFields) => {
    setVisibleFields((prev) => ({
      ...prev,
      [field]: !prev[field],
    }));
  };

  // Step 3: Handle completion submission
  const handleSave = () => {
    onComplete({
      directoryOptIn: optIn,
      directoryVisibleFields: visibleFields,
    });
  };

  // The shared template routes Android Back and dismiss requests to onClose.
  // A privacy choice must be completed with Save Preferences, never dismissed implicitly.
  return (
    <ModalDialog
      visible={visible}
      onClose={() => {}}
      dismissOnBackdropPress={false}
      cardStyle={[styles.modalCard, { backgroundColor: theme.backgroundElement }]}
    >
      <ModalHeader
        title="Directory Privacy (FERPA)"
        icon={{ sf: 'lock.shield', md: 'security', color: Brand.gold }}
      />

      <View style={styles.body}>
        <ThemedText style={[styles.description, { color: theme.textSecondary }]}>
          Calvin respects student privacy under FERPA. Choose how you would like to appear in the
          campus directory.
        </ThemedText>

        {/* Step 4: Two filled option rows (no borders). The selected row switches to the soft gold
            surface and its radio fills in, so the choice reads at a glance without extra copy. */}
        <View style={styles.options}>
          {DIRECTORY_OPTIONS.map(({ label, value }) => {
            const selected = optIn === value;
            return (
              <Pressable
                key={label}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={[
                  styles.optionRow,
                  { backgroundColor: selected ? theme.accentSoft : theme.backgroundSelected },
                ]}
                onPress={() => setOptIn(value)}
              >
                <ThemedText style={[styles.optionTitle, { color: theme.text }]}>{label}</ThemedText>
                <RadioDot selected={selected} />
              </Pressable>
            );
          })}
        </View>

        {/* Step 5: Granular field toggles, shown only when listed. Same filled surface as the
            options so the dialog uses one visual language. */}
        {optIn && (
          <View style={[styles.fieldsContainer, { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText style={[styles.fieldsHeading, { color: theme.textMuted }]}>
              VISIBLE DIRECTORY FIELDS
            </ThemedText>

            {DIRECTORY_FIELDS.map(({ key, label }) => (
              <Pressable
                key={key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: visibleFields[key] }}
                style={styles.fieldRow}
                onPress={() => toggleField(key)}
              >
                <ThemedText style={[styles.fieldName, { color: theme.text }]}>{label}</ThemedText>
                <Checkbox selected={visibleFields[key]} />
              </Pressable>
            ))}
          </View>
        )}

        {/* Footer Note */}
        <ThemedText style={[styles.noteText, { color: theme.textMuted }]}>
          You can change these preferences at any time from your Account Settings.
        </ThemedText>

        {/* Action Button */}
        <View style={styles.buttonContainer}>
          <Button
            label="Save Preferences"
            variant="gold"
            onPress={handleSave}
            size="large"
          />
        </View>
      </View>
    </ModalDialog>
  );
}

const styles = StyleSheet.create({
  modalCard: {
    maxWidth: 480,
    width: '92%',
    borderRadius: Radius.lg,
    padding: Spacing.three,
  },
  body: {
    marginTop: Spacing.two,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: TEXT_INSET,
    marginBottom: Spacing.three,
  },
  options: {
    gap: Spacing.two,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderRadius: Radius.md,
    paddingHorizontal: TEXT_INSET,
    paddingVertical: Spacing.three,
  },
  optionTitle: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  fieldsContainer: {
    borderRadius: Radius.md,
    paddingHorizontal: TEXT_INSET,
    paddingVertical: Spacing.two + 4,
    marginTop: Spacing.two,
  },
  fieldsHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: Spacing.one,
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.two,
  },
  fieldName: {
    fontSize: 14,
  },
  noteText: {
    fontSize: 12,
    lineHeight: 16,
    paddingHorizontal: TEXT_INSET,
    marginTop: Spacing.three,
    marginBottom: Spacing.one,
  },
  buttonContainer: {
    marginTop: Spacing.two,
  },
});
