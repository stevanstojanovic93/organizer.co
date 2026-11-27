import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Text, type ButtonProps } from '@organizer/ui';

/**
 * A destructive action that needs a second tap. Avoids system dialogs, which behave
 * differently on web and native.
 */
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

  if (!asking) {
    return (
      <Button variant={triggerVariant ?? (variant === 'destructive' ? 'outline' : variant)} aria-label={triggerIconLabel} size={triggerIconLabel ? 'icon' : size} onPress={() => setAsking(true)} loading={loading} disabled={disabled}>
        {children}
      </Button>
    );
  }
  return (
    <View className="gap-2">
      <Text variant="muted">{message ?? t('common:confirmDelete')}</Text>
      <View className="flex-row gap-2">
        <Button
          className="flex-1"
          variant={variant}
          size={size}
          loading={loading}
          disabled={disabled}
          onPress={() => {
            setAsking(false);
            onConfirm();
          }}
        >
          <Text>{t('common:actions.confirm')}</Text>
        </Button>
        <Button className="flex-1" variant="outline" size={size} onPress={() => setAsking(false)}>
          <Text>{t('common:actions.cancel')}</Text>
        </Button>
      </View>
    </View>
  );
}
