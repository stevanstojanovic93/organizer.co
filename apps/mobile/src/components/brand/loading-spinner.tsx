import { useTranslation } from 'react-i18next';

import { useTheme } from '@/providers/theme-provider';
import AnimatedLogo, { DARK_COLORS, LIGHT_COLORS } from './animated-logo';

export function LoadingSpinner() {
  const { scheme } = useTheme();
  const { t } = useTranslation();

  return (
    <AnimatedLogo
      loop
      size={64}
      speed={1.25}
      colors={scheme === 'dark' ? DARK_COLORS : LIGHT_COLORS}
      accessibilityLabel={t('states.loading')}
    />
  );
}
