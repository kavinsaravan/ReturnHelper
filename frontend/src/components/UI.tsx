import React from 'react';
import {
  Text,
  View,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
export const colors = {
  bg: '#f1f5f9',
  text: '#0f172a',
  muted: '#475569',
  primary: '#4338ca',
  border: '#cbd5e1',
};
export function Page({children}: React.PropsWithChildren) {
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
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
export function Card({children}: React.PropsWithChildren) {
  return <View style={styles.card}>{children}</View>;
}
export function Button({
  title,
  onPress,
  disabled = false,
  secondary = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{disabled}}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        secondary && styles.secondary,
        disabled && {opacity: 0.5},
      ]}
    >
      <Text
        style={{
          color: secondary ? colors.primary : '#fff',
          fontWeight: '700',
          textAlign: 'center',
        }}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}
export function Field({
  label,
  value,
  onChangeText,
  multiline = false,
  secureTextEntry = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
  secureTextEntry?: boolean;
}) {
  return (
    <View style={{marginVertical: 8}}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        autoCapitalize="none"
        style={[
          styles.input,
          multiline && {minHeight: 130, textAlignVertical: 'top'},
        ]}
      />
    </View>
  );
}
export function Notice({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View accessibilityRole="alert" style={styles.notice}>
      <Text style={styles.noticeText}>{message}</Text>
      {onRetry && <Button title="Retry" onPress={onRetry} secondary />}
    </View>
  );
}
export function Loading({label = 'Loading…'}: {label?: string}) {
  return (
    <View style={{padding: 20}}>
      <ActivityIndicator />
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
  return (
    <Text style={styles.status}>
      {mode === 'demo' ? 'DEMO · ' : ''}
      {labels[status] || status}
    </Text>
  );
}
const styles = StyleSheet.create({
  page: {flex: 1, backgroundColor: colors.bg},
  content: {
    padding: 20,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 48,
    gap: 12,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.text,
    marginVertical: 12,
  },
  copy: {
    fontSize: 16,
    lineHeight: 24,
    color: colors.muted,
    marginVertical: 5,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  button: {
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 10,
    marginVertical: 5,
  },
  secondary: {backgroundColor: '#e0e7ff'},
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#fff',
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    fontSize: 16,
    color: colors.text,
  },
  notice: {backgroundColor: '#fff7ed', padding: 16, borderRadius: 10},
  noticeText: {color: '#9a3412', fontSize: 15, lineHeight: 22},
  status: {color: colors.primary, fontWeight: '700', marginVertical: 5},
});
