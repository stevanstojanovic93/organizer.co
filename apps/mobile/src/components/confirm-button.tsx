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
  variant = 'destructive',
  triggerVariant,
  triggerIconLabel,
  size,
  message,
}: {
  children: ReactNode;
  onConfirm: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: ButtonProps['variant'];
  triggerVariant?: ButtonProps['variant'];
  triggerIconLabel?: string;
  size?: ButtonProps['size'];
  message?: string;
}) {
  const { t } = useTranslation(['common']);
  const [asking, setAsking] = useState(false);

  const prompt = message ?? t('common:confirmDelete');
  const close = () => setAsking(false);

  return (
    <>
      <Button
        variant={triggerVariant ?? (variant === 'destructive' ? 'outline' : variant)}
        aria-label={triggerIconLabel}
        size={triggerIconLabel ? 'icon' : size}
        onPress={() => setAsking(true)}
        loading={loading}
        disabled={disabled}
      >
        {children}
      </Button>
      {asking ? (
        <Modal visible transparent animationType="fade" onRequestClose={close}>
          <View className="flex-1 items-center justify-center bg-black/50 p-5">
            <View
              role="alertdialog"
              aria-label={prompt}
              accessibilityViewIsModal
              className="w-full max-w-sm gap-5 rounded-xl border border-border bg-card p-5 shadow-lg"
            >
              <Text wrapLongWords>{prompt}</Text>
              <View className="flex-row flex-wrap justify-end gap-2">
                <Button variant="outline" onPress={close}>
                  <Text>{t('common:actions.cancel')}</Text>
                </Button>
                <Button
                  variant={variant}
                  loading={loading}
                  disabled={disabled}
                  onPress={() => {
                    close();
                    onConfirm();
                  }}
                >
                  <Text>{t('common:actions.confirm')}</Text>
                </Button>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}
