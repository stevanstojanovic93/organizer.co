import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, cn, Input, Text } from '@organizer/ui';
import { UserAvatar } from '@/components/user-avatar';
import { errorMessageKey } from '@/lib/errors';

export function ReportablePerson({
  userId,
  displayName,
  avatarPath = null,
  nameAccessory,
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
  avatarPath?: string | null;
  nameAccessory?: ReactNode;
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
      <View className="min-h-touch flex-row flex-wrap content-center items-center gap-2">
        <View className={cn('min-w-0 grow flex-row items-center gap-2', nameAccessory ? 'basis-24' : 'basis-36')}>
          <UserAvatar userId={userId} path={avatarPath} name={displayName} size={32} presenceSize={8} />
          <Text wrapLongWords className="min-w-0 flex-1">{displayName}</Text>
        </View>
        {nameAccessory}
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
          className="w-full max-w-sm gap-3 rounded-xl border border-border bg-card p-5 shadow-lg"
        >
          <Text variant="h3">{label}</Text>
          {done ? (
            <Text accessibilityLiveRegion="polite">{t('common:report.sent')}</Text>
          ) : (
            <>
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
            </>
          )}
          <View className="flex-row flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={loading} onPress={close}>
              <Text>{t(done ? 'common:actions.done' : 'common:actions.cancel')}</Text>
            </Button>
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
