import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { Button, Text } from '@organizer/ui';
import { signOut } from '@/lib/accounts';
import { errorMessageKey } from '@/lib/errors';

export function SignOutButton({ variant, disabled }: { disabled?: boolean; variant: 'destructive' | 'ghost' }) {
  const { t } = useTranslation(['auth', 'errors']);
  const action = useMutation({ mutationFn: signOut });
  return (
    <>
      <Button variant={variant} loading={action.isPending} disabled={disabled} onPress={() => action.mutate()}>
        <Text>{t('auth:signOut')}</Text>
      </Button>
      {action.error ? <Text role="alert">{t(errorMessageKey(action.error))}</Text> : null}
    </>
  );
}
