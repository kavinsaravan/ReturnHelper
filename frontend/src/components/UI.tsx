import React, {useState} from 'react';
import {
  Text,
  View,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {Icon} from './Icon';
import type {IconName} from './Icon.types';
export {Icon} from './Icon';
export type {IconName} from './Icon.types';

export const colors = {
  bg: '#F6F8F4',
  surface: '#FFFFFF',
  text: '#19382E',
  muted: '#63736A',
  primary: '#22654D',
  dark: '#173F32',
  soft: '#E9F0E8',
  accent: '#D9EFAC',
  border: '#E1E8DE',
};
export function Page({children}: React.PropsWithChildren) {
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  );
}
export function Eyebrow({children}: React.PropsWithChildren) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}
export function Title({children}: React.PropsWithChildren) {
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}
export function Copy({children}: React.PropsWithChildren) {
  return <Text style={styles.copy}>{children}</Text>;
}
export function SectionTitle({children}: React.PropsWithChildren) {
  return (
    <Text accessibilityRole="header" style={styles.sectionTitle}>
      {children}
    </Text>
  );
}
export function Card({
  children,
  style,
}: React.PropsWithChildren<{style?: StyleProp<ViewStyle>}>) {
  return <View style={[styles.card, style]}>{children}</View>;
}
export function Button({
  title,
  onPress,
  disabled = false,
  secondary = false,
  accent = false,
  icon,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  accent?: boolean;
  icon?: IconName;
}) {
  const foreground = secondary || accent ? colors.dark : colors.surface;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{disabled}}
      disabled={disabled}
      onPress={onPress}
      activeOpacity={0.8}
      style={[
        styles.button,
        secondary && styles.secondary,
        accent && styles.accent,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, {color: foreground}]}>{title}</Text>
      {icon && <Icon name={icon} size={18} color={foreground} />}
    </TouchableOpacity>
  );
}
export function Field({
  label,
  value,
  onChangeText,
  multiline = false,
  secureTextEntry = false,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
  secureTextEntry?: boolean;
  placeholder?: string;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        autoCapitalize="none"
        placeholder={placeholder}
        placeholderTextColor="#8A978F"
        selectionColor={colors.primary}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          multiline && styles.multiline,
          focused && styles.inputFocused,
        ]}
      />
    </View>
  );
}
export function Notice({
  message,
  onRetry,
  tone = 'warning',
}: {
  message: string;
  onRetry?: () => void;
  tone?: 'warning' | 'info';
}) {
  const info = tone === 'info';
  return (
    <View
      accessibilityRole="alert"
      style={[styles.notice, info && styles.infoNotice]}
    >
      <View style={styles.noticeRow}>
        <View style={styles.noticeIcon}>
          <Icon
            name={info ? 'info' : 'alert-circle'}
            size={18}
            color={info ? colors.primary : '#93602C'}
          />
        </View>
        <Text style={[styles.noticeText, info && styles.infoText]}>
          {message}
        </Text>
      </View>
      {onRetry && (
        <Button title="Retry" onPress={onRetry} secondary icon="refresh-cw" />
      )}
    </View>
  );
}
export function Loading({label = 'Loading…'}: {label?: string}) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.primary} />
      <Copy>{label}</Copy>
    </View>
  );
}
export function Status({status, mode}: {status: string; mode?: string}) {
  const labels: Record<string, string> = {
    pending: 'Awaiting confirmation',
    processing: 'Processing',
    completed: 'Ready to ship',
    failed: 'Failed',
    action_required: 'Needs attention',
  };
  const tone =
    status === 'completed'
      ? {bg: '#E9F3E5', ink: '#306345'}
      : status === 'failed'
        ? {bg: '#FBEDE8', ink: '#A24D36'}
        : status === 'action_required'
          ? {bg: '#FBF0DA', ink: '#886020'}
          : status === 'processing'
            ? {bg: '#E9EFFB', ink: '#45649A'}
            : {bg: '#F1EFE5', ink: '#726744'};
  return (
    <View style={[styles.status, {backgroundColor: tone.bg}]}>
      <View style={[styles.statusDot, {backgroundColor: tone.ink}]} />
      <Text style={[styles.statusText, {color: tone.ink}]}>
        {mode === 'demo' ? 'DEMO · ' : ''}
        {labels[status] || status}
      </Text>
    </View>
  );
}
export function RetailerMark({name}: {name: string}) {
  const palette: Record<string, {bg: string; text: string}> = {
    Amazon: {bg: '#FAEEDB', text: '#986623'},
    Target: {bg: '#FAE8E5', text: '#B3473D'},
    Walmart: {bg: '#E7EFF9', text: '#456C9A'},
  };
  const tone = palette[name] || {bg: colors.soft, text: colors.primary};
  return (
    <View style={[styles.retailer, {backgroundColor: tone.bg}]}>
      <Text
        accessible={false}
        style={[styles.retailerLetter, {color: tone.text}]}
      >
        {name.slice(0, 1)}
      </Text>
    </View>
  );
}
export function Detail({label, value}: {label: string; value: string}) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text selectable style={styles.detailValue}>
        {value}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  page: {flex: 1, backgroundColor: colors.bg},
  content: {
    padding: 22,
    paddingTop: 24,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 40,
    gap: 18,
  },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 1.8,
    fontWeight: '700',
    color: colors.muted,
    marginBottom: 8,
  },
  title: {
    fontSize: 29,
    lineHeight: 35,
    letterSpacing: -1,
    fontWeight: '700',
    color: colors.text,
  },
  sectionTitle: {
    fontSize: 17,
    lineHeight: 23,
    letterSpacing: -0.3,
    fontWeight: '700',
    color: colors.text,
  },
  copy: {fontSize: 14, lineHeight: 21, color: colors.muted},
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
  },
  button: {
    backgroundColor: colors.primary,
    minHeight: 50,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  buttonText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  secondary: {backgroundColor: colors.soft},
  accent: {backgroundColor: colors.accent},
  disabled: {opacity: 0.45},
  field: {gap: 8, marginVertical: 2},
  label: {fontSize: 12, lineHeight: 17, fontWeight: '600', color: colors.text},
  input: {
    backgroundColor: '#FAFBF9',
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  inputFocused: {borderColor: colors.primary, backgroundColor: colors.surface},
  multiline: {minHeight: 160, textAlignVertical: 'top'},
  notice: {
    backgroundColor: '#FBF3E5',
    borderWidth: 1,
    borderColor: '#F0E4CD',
    padding: 15,
    borderRadius: 14,
    gap: 12,
  },
  infoNotice: {backgroundColor: '#EDF3EC', borderColor: colors.border},
  noticeRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  noticeIcon: {paddingTop: 1},
  noticeText: {flex: 1, color: '#815A2C', fontSize: 12, lineHeight: 19},
  infoText: {color: colors.primary},
  loading: {
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  status: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  statusDot: {width: 5, height: 5, borderRadius: 3},
  statusText: {fontSize: 10, lineHeight: 15, fontWeight: '600', flexShrink: 1},
  retailer: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retailerLetter: {fontSize: 21, fontWeight: '700'},
  detail: {gap: 4},
  detailLabel: {fontSize: 11, lineHeight: 16, color: colors.muted},
  detailValue: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
    color: colors.text,
  },
});
