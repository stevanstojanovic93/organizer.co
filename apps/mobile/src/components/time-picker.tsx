import { useState } from 'react';
import { Platform, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Clock } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, palette, Text } from '@organizer/ui';
import { Dialog } from '@/components/dialog';
import { useTheme } from '@/providers/theme-provider';

type TimePickerProps = { label: string; value: string; onChange: (time: string) => void };

export function TimePicker({ label, value, onChange }: TimePickerProps) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  const [draft, setDraft] = useState<Date>();
  const [hour = 0, minute = 0] = value.split(':').map(Number);
  const selected = new Date(2000, 0, 1, hour, minute);
  const commit = (date: Date) => {
    onChange([date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, '0')).join(':'));
    setDraft(undefined);
  };
  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      <Button variant="outline" aria-label={`${label}, ${value}`} aria-expanded={!!draft}
        className="w-full justify-start bg-white dark:bg-muted" contentClassName="grow shrink-0 justify-between" onPress={() => {
          if (Platform.OS === 'android') {
            DateTimePickerAndroid.open({ mode: 'time', is24Hour: true, value: selected, onValueChange: (_, date) => commit(date) });
          } else {
            setDraft(selected);
          }
        }}>
        <Text className="font-normal">{value}</Text>
        <Clock size={18} color={palette[scheme].foreground} aria-hidden />
      </Button>
      {draft && <Dialog title={label} closeLabel={t('actions.close')} onClose={() => setDraft(undefined)}
        footer={<Button onPress={() => commit(draft)}><Text>{t('actions.confirm')}</Text></Button>}>
        <DateTimePicker mode="time" display="spinner" value={draft} themeVariant={scheme}
          style={{ width: '100%', height: 216 }}
          onValueChange={(_, date) => setDraft(date)} />
      </Dialog>}
    </View>
  );
}
