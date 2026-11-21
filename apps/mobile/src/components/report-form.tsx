import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Input, Text } from '@organizer/ui';
import { errorMessageKey } from '@/lib/errors';

export function ReportablePerson({
  userId,
  displayName,
  currentUserId,
  selectedUserId,
  onSelect,
  onSubmit,
  onCancel,
  loading,
  error,
  done,
}: {
  userId: string;
  displayName: string;
  currentUserId?: string;
  selectedUserId?: string | null;
  onSelect?: (userId: string) => void;
  onSubmit?: (userId: string, reason: string) => void;
  onCancel?: () => void;
  loading?: boolean;
  error?: unknown;
  done?: boolean;
}) {
  const { t } = useTranslation(['common']);
  const reportable = userId !== currentUserId && onSelect && onSubmit && onCancel;

  return (
    <View className="flex-1 gap-1">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text wrapLongWords className="min-w-0 grow basis-32">{displayName}</Text>
        {reportable && selectedUserId !== userId ? (
          <Button size="sm" variant="ghost" onPress={() => onSelect(userId)}>
            <Text className="text-muted-foreground">{t('common:report.person')}</Text>
          </Button>
        ) : null}
      </View>
      {reportable && selectedUserId === userId ? (
        <ReportForm
          label={t('common:report.person')}
          loading={loading}
          error={error}
          done={done}
          onSubmit={(reason) => onSubmit(userId, reason)}
          onCancel={onCancel}
        />
      ) : null}
    </View>
  );
}

/** Collapsed "Report" link that expands into a short reason form. */
export function ReportForm({
  label,
  onSubmit,
  onCancel,
  loading,
  error,
  done,
}: {
  label: string;
  onSubmit: (reason: string) => void;
  onCancel?: () => void;
  loading?: boolean;
  error?: unknown;
  done?: boolean;
}) {
  const { t } = useTranslation(['common', 'errors']);
  const [open, setOpen] = useState(Boolean(onCancel));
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
        <Button className="flex-1" variant="outline" onPress={onCancel ?? (() => setOpen(false))}>
          <Text>{t('common:actions.cancel')}</Text>
        </Button>
      </View>
    </View>
  );
}
