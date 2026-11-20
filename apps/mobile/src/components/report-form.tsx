import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Input, Text } from '@organizer/ui';
import { errorMessageKey } from '@/lib/errors';

/** Collapsed "Report" link that expands into a short reason form. */
export function ReportForm({
  label,
  onSubmit,
  loading,
  error,
  done,
}: {
  label: string;
  onSubmit: (reason: string) => void;
  loading?: boolean;
  error?: unknown;
  done?: boolean;
}) {
  const { t } = useTranslation(['common', 'errors']);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  if (done) return <Text variant="muted">{t('common:report.sent')}</Text>;
  if (!open) {
    return (
      <Button variant="ghost" size="sm" className="self-start" onPress={() => setOpen(true)}>
        <Text className="text-muted-foreground">{label}</Text>
      </Button>
    );
  }
  return (
    <View className="gap-2">
      <Text variant="label">{t('common:report.reason')}</Text>
      <Input value={reason} onChangeText={setReason} maxLength={500} aria-label={t('common:report.reason')} />
      {error ? (
        <Text role="alert" className="text-sm text-destructive">
          {t(errorMessageKey(error))}
        </Text>
      ) : null}
      <View className="flex-row gap-2">
        <Button className="flex-1" disabled={!reason.trim()} loading={loading} onPress={() => onSubmit(reason)}>
          <Text>{t('common:report.send')}</Text>
        </Button>
        <Button className="flex-1" variant="outline" onPress={() => setOpen(false)}>
          <Text>{t('common:actions.cancel')}</Text>
        </Button>
      </View>
    </View>
  );
}
