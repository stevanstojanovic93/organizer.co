import { CancelButton } from '@/components/cancel-button';
import { useState, type ReactNode } from 'react';
import { Modal, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Text, type ButtonProps } from '@organizer/ui';

/** Keep the trigger in place while confirmation opens in a modal. */
export function ConfirmButton({
  children,
  onConfirm,
  loading,
  disabled,
  variant = 'destructiveOutline',
  triggerIconLabel,
  triggerClassName,
  size,
  message,
  cancelLabel,
}: {
  children: ReactNode;
  onConfirm: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: ButtonProps['variant'];
  triggerIconLabel?: string;
  triggerClassName?: string;
  size?: ButtonProps['size'];
  message?: string;
  cancelLabel?: string;
}) {
  const [asking, setAsking] = useState(false);
  const close = () => setAsking(false);

  return (
    <>
      <Button
        variant={variant}
        aria-label={triggerIconLabel}
        className={triggerClassName}
        size={triggerIconLabel ? 'icon' : size}
        onPress={() => setAsking(true)}
        loading={loading}
        disabled={disabled}
      >
        {children}
      </Button>
      {asking ? (
        <ConfirmDialog
          message={message}
          cancelLabel={cancelLabel}
          variant={variant}
          loading={loading}
          disabled={disabled}
          onCancel={close}
          onConfirm={() => {
            close();
            onConfirm();
          }}
        />
      ) : null}
    </>
  );
}

export function ConfirmDialog({
  message,
  cancelLabel,
  confirmLabel,
  variant = 'destructiveOutline',
  loading,
  disabled,
  onCancel,
  onConfirm,
}: {
  message?: string;
  cancelLabel?: string;
  confirmLabel?: string;
  variant?: ButtonProps['variant'];
  loading?: boolean;
  disabled?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation('common');
  const prompt = message ?? t('confirmDelete');

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/50 p-5">
        <View
          role="alertdialog"
          aria-label={prompt}
          accessibilityViewIsModal
          className="w-full max-w-sm gap-5 rounded-xl border border-border bg-card p-5 shadow-lg"
        >
          <Text wrapLongWords>{prompt}</Text>
          <View className="flex-row flex-wrap justify-end gap-2">
            {cancelLabel ? (
              <Button variant="outline" onPress={onCancel}><Text>{cancelLabel}</Text></Button>
            ) : <CancelButton onPress={onCancel} />}
            <Button variant={variant} loading={loading} disabled={disabled} onPress={onConfirm}>
              <Text>{confirmLabel ?? t('actions.confirm')}</Text>
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}
