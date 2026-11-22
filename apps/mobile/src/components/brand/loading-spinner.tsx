import { ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';

import { palette } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

export function LoadingSpinner() {
  const { scheme } = useTheme();
  const { t } = useTranslation();
  return (
    <ActivityIndicator size="large" color={palette[scheme].foreground} accessibilityLabel={t('states.loading')} />
  );
}
