import React from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTodayTR } from '../lib/format';
import { colors, radius, spacing } from '../theme/tokens';
import { AppIcon, AppIconName } from './Icon';

export function useSafeTopPadding(): number {
  const insets = useSafeAreaInsets();
  if (Platform.OS === 'android') {
    return Math.max(insets.top, 26);
  }
  if (Platform.OS === 'ios') {
    return insets.top;
  }
  return 0;
}

/**
 * On iPhone PWA with black-translucent status bar, renders a sleek dark charcoal bar
 * matching the floating bottom tab pill behind the notch so white clock/battery icons
 * stay crisp on light cream pages. On desktop/Android web (where env inset is 0px),
 * height collapses to 0px automatically.
 */
export function WebStatusBarSpacer({ color = '#1C1917' }: { color?: string }) {
  if (Platform.OS !== 'web') return null;
  return (
    <View
      style={{
        width: '100%',
        height: 'env(safe-area-inset-top, 0px)' as any,
        backgroundColor: color,
        flexShrink: 0,
      }}
    />
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (next: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.segmentWrap, style]}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[styles.segmentBtn, active && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
              {opt.label}
              {typeof opt.count === 'number' ? ` (${opt.count})` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function RatingPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number;
  onChange: (val: number | undefined) => void;
}) {
  const scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  return (
    <View style={styles.ratingWrap}>
      <View style={styles.ratingHeader}>
        <Text style={styles.fieldLabel}>{label}</Text>
        <Text style={styles.ratingValue}>
          {value ? `${value} / 10` : 'Puan verilmedi'}
        </Text>
      </View>
      <View style={styles.ratingRow}>
        {scores.map((num) => {
          const selected = value === num;
          return (
            <Pressable
              key={num}
              onPress={() => onChange(selected ? undefined : num)}
              style={[styles.ratingPill, selected && styles.ratingPillActive]}
            >
              <Text style={[styles.ratingPillText, selected && styles.ratingPillTextActive]}>
                {num}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function AppInput({
  label,
  helper,
  style,
  ...props
}: TextInputProps & { label?: string; helper?: string }) {
  return (
    <View style={styles.inputGroup}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          props.multiline && styles.inputMultiline,
          style,
        ]}
        {...props}
      />
      {helper ? <Text style={styles.helperText}>{helper}</Text> : null}
    </View>
  );
}

export function DateInput({
  label,
  value,
  onChangeText,
  placeholder = 'GG.AA.YYYY (Örn. 15.06.2026)',
  helper,
}: {
  label?: string;
  value: string;
  onChangeText: (val: string) => void;
  placeholder?: string;
  helper?: string;
}) {
  return (
    <View style={styles.inputGroup}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={styles.dateInputRow}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          keyboardType="numbers-and-punctuation"
          style={[styles.input, { flex: 1 }]}
        />
        <Pressable
          onPress={() => onChangeText(getTodayTR())}
          style={styles.todayBtn}
        >
          <Text style={styles.todayBtnText}>Bugün</Text>
        </Pressable>
      </View>
      {helper ? <Text style={styles.helperText}>{helper}</Text> : null}
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  icon,
  disabled,
  variant = 'primary',
  style,
}: {
  title: string;
  onPress: () => void;
  icon?: AppIconName;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  style?: StyleProp<ViewStyle>;
}) {
  const bg =
    variant === 'primary'
      ? colors.accent
      : variant === 'danger'
        ? colors.dangerSoft
        : colors.surface;
  const fg =
    variant === 'primary'
      ? colors.accentText
      : variant === 'danger'
        ? colors.danger
        : colors.text;
  const borderColor =
    variant === 'primary'
      ? colors.accent
      : variant === 'danger'
        ? colors.dangerSoft
        : colors.border;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {icon ? <AppIcon name={icon} size={16} color={fg} /> : null}
      <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: AppIconName;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyIcon}>
        <AppIcon name={icon} size={22} color={colors.textSecondary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDesc}>{description}</Text>
      {actionLabel && onAction ? (
        <PrimaryButton
          title={actionLabel}
          onPress={onAction}
          style={{ marginTop: spacing.md, paddingHorizontal: 20 }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.sm + 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.surface,
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.text,
    fontWeight: '600',
  },
  ratingWrap: {
    marginBottom: spacing.md,
  },
  ratingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  ratingValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.accent,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 5,
  },
  ratingPill: {
    flex: 1,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingPillActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  ratingPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  ratingPillTextActive: {
    color: colors.accentText,
  },
  inputGroup: {
    marginBottom: spacing.md,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text,
  },
  inputMultiline: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  helperText: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 5,
  },
  dateInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  todayBtn: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 13,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    paddingHorizontal: 24,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
});
