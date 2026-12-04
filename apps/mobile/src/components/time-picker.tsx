import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Clock } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, palette, Text } from '@organizer/ui';

import { Dialog } from '@/components/dialog';
import { useTheme } from '@/providers/theme-provider';

const hours = options(24);
const minutes = options(60);

function options(count: number) {
  return Array.from({ length: count }, (_, index) => String(index).padStart(2, '0'));
}

export function TimePicker({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (time: string) => void;
}) {
  const { t } = useTranslation(['common', 'settings']);
  const { scheme } = useTheme();
  const [draft, setDraft] = useState<string>();
  const [hour = '00', minute = '00'] = (draft ?? value).split(':');

  const column = (title: string, values: string[], selected: string, choose: (part: string) => void) => (
    <View className="flex-1 gap-2">
      <Text variant="label">{title}</Text>
      <ScrollView className="h-40" nestedScrollEnabled>
        {values.map((part) => (
          <Button key={part} size="sm" variant={part === selected ? 'default' : 'ghost'}
            aria-pressed={part === selected} onPress={() => choose(part)}>
            <Text>{part}</Text>
          </Button>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View className="gap-2">
      <Text variant="label">{label}</Text>
      <Button variant="outline" aria-label={`${label}, ${value}`}
        aria-expanded={draft !== undefined} contentClassName="flex-1 justify-between"
        onPress={() => setDraft(value)}>
        <Text>{value}</Text>
        <Clock size={18} color={palette[scheme].foreground} aria-hidden />
      </Button>
      {draft !== undefined && (
        <Dialog title={label} closeLabel={t('common:actions.close')} onClose={() => setDraft(undefined)}
          contentClassName="p-4"
          footer={<Button onPress={() => { onChange(draft); setDraft(undefined); }}>
            <Text>{t('common:actions.confirm')}</Text>
          </Button>}>
          <View className="flex-row gap-3">
            {column(t('settings:studio.hour'), hours, hour, (part) => setDraft(`${part}:${minute}`))}
            {column(t('settings:studio.minute'), minutes, minute, (part) => setDraft(`${hour}:${part}`))}
          </View>
        </Dialog>
      )}
    </View>
  );
}
