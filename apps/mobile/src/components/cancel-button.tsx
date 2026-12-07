import { X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, palette, type ButtonProps } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

type CancelButtonProps = Pick<ButtonProps, 'onPress' | 'disabled' | 'loading' | 'className'> & {
  variant?: 'outline' | 'ghost';
};

export function CancelButton({ variant = 'outline', ...props }: CancelButtonProps) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();

  return (
    <Button {...props} size="icon" variant={variant} aria-label={t('actions.cancel')}>
      <X size={18} color={palette[scheme].foreground} aria-hidden />
    </Button>
  );
}
