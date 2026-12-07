import { CancelButton } from '@/components/cancel-button';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Input, Text } from '@organizer/ui';
import { errorMessageKey } from '@/lib/errors';

/** Shows a report reason form in a modal. */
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

  const close = () => {
    if (loading) return;
    setReason('');
    if (onCancel) onCancel();
    else setOpen(false);
  };

  if (!open) {
    return done ? (
      <Text variant="muted">{t('common:report.sent')}</Text>
    ) : (
      <Button variant="ghost" size="sm" className="self-start" onPress={() => setOpen(true)}>
        <Text className="text-muted-foreground">{label}</Text>
      </Button>
    );
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 items-center justify-center bg-black/50 p-5"
      >
        <View
          role="dialog"
          aria-label={label}
          accessibilityViewIsModal
          className="max-h-full w-full max-w-sm shrink gap-3 rounded-xl border border-border bg-card p-5 shadow-lg"
        >
          <Text variant="h3">{label}</Text>
          {done ? (
            <Text accessibilityLiveRegion="polite">{t('common:report.sent')}</Text>
          ) : (
            <ScrollView className="shrink" contentContainerClassName="gap-3" keyboardShouldPersistTaps="handled">
              <Text variant="label">{t('common:report.reason')}</Text>
              <Input
                value={reason}
                onChangeText={setReason}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                className="h-auto min-h-24 py-2 leading-6"
                maxLength={500}
                aria-label={t('common:report.reason')}
              />
              {error ? (
                <Text role="alert" className="text-sm text-destructive">
                  {t(errorMessageKey(error))}
                </Text>
              ) : null}
            </ScrollView>
          )}
          <View className="flex-row flex-wrap justify-end gap-2">
            {done ? (
              <Button variant="outline" onPress={close}><Text>{t('common:actions.done')}</Text></Button>
            ) : <CancelButton disabled={loading} onPress={close} />}
            {done ? null : (
              <Button disabled={!reason.trim()} loading={loading} onPress={() => onSubmit(reason)}>
                <Text>{t('common:report.send')}</Text>
              </Button>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
