import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, Card, Text } from '@organizer/ui';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { useAcceptInvitation } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';

export default function AcceptInvite() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { t } = useTranslation(['settings', 'errors']);
  const accept = useAcceptInvitation();

  return (
    <Screen header={<SubHeader title={t('settings:invite.title')} />}>
      <Card>
        {accept.isSuccess ? (
          <>
            <Text>{t('settings:invite.accepted')}</Text>
            <Button onPress={() => router.replace('/')}>
              <Text>OK</Text>
            </Button>
          </>
        ) : (
          <>
            <Text variant="muted">{t('settings:invite.signInFirst')}</Text>
            {accept.error ? (
              <Text role="alert" className="text-destructive">
                {t(errorMessageKey(accept.error))}
              </Text>
            ) : null}
            <Button loading={accept.isPending} onPress={() => accept.mutate(token)}>
              <Text>{t('settings:invite.accept')}</Text>
            </Button>
          </>
        )}
      </Card>
    </Screen>
  );
}
