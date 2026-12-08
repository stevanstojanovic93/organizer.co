import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Button, Card, Text } from '@organizer/ui';
import { ConfirmDialog } from '@/components/confirm-button';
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
          accept.error ? <>
            <Text role="alert" className="text-destructive">{t(errorMessageKey(accept.error))}</Text>
            <Button variant="outline" onPress={() => router.replace('/notifications')}><Text>OK</Text></Button>
          </> : <ConfirmDialog variant="default" message={t('settings:invite.confirm')}
            confirmLabel={t('settings:invite.accept')} loading={accept.isPending}
            onCancel={() => router.replace('/notifications')} onConfirm={() => accept.mutate(token)} />

        )}
      </Card>
    </Screen>
  );
}
