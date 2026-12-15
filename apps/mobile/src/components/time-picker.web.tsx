import { useId } from 'react';
import { View } from 'react-native';
import { palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

export function TimePicker({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (time: string) => void;
}) {
  const id = useId();
  const { scheme } = useTheme();
  const colors = palette[scheme];
  return (
    <View className="gap-2">
      <label htmlFor={id}><Text variant="label">{label}</Text></label>
      <input className="bg-white dark:bg-muted" id={id} type="time" required value={value} onChange={event => onChange(event.currentTarget.value)}
        style={{
          boxSizing: 'border-box', width: '100%', minWidth: 0, height: 44, padding: '0 20px', font: 'inherit',
          colorScheme: scheme, color: colors.foreground,
          border: `1px solid ${colors.input}`, borderRadius: 24,
        }} />
    </View>
  );
}
