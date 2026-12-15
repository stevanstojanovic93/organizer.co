import { useTranslation } from 'react-i18next';
import { Button, Text, type ButtonProps } from '@organizer/ui';

type CancelButtonProps = Pick<ButtonProps, 'onPress' | 'disabled' | 'loading' | 'className' | 'ref' | 'aria-label'>;

export function CancelButton(props: CancelButtonProps) {
  const { t } = useTranslation('common');

  return (
    <Button {...props} variant="destructiveOutline">
      <Text>{t('actions.close')}</Text>
    </Button>
  );
}
