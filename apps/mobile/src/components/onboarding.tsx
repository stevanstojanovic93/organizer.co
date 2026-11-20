import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, Input, Text } from '@organizer/ui';
import { Screen } from '@/components/screen';
import { errorMessageKey } from '@/lib/errors';
import { useCreateOrganization, type Membership } from '@/lib/org';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

/** Shown to signed-in people without an active organization. */
export function Onboarding({ memberships }: { memberships: Membership[] }) {
  const { t } = useTranslation(['settings', 'auth', 'errors']);
  const { session } = useAuth();
  const create = useCreateOrganization();
  const [name, setName] = useState('');
  const pending = memberships.filter((m) => m.status === 'pending');
  const suspended = memberships.filter((m) => m.status === 'suspended');

  return (
    <Screen className="flex-1 justify-center">
      <View className="gap-2">
        <Text variant="h1">{t('settings:onboarding.title')}</Text>
        <Text variant="muted">{session?.user.email}</Text>
      </View>

      {pending.map((m) => (
        <Card key={m.id}>
          <Text>{t('settings:onboarding.pending', { org: m.name })}</Text>
        </Card>
      ))}
      {suspended.map((m) => (
        <Card key={m.id}>
          <Text>{t('settings:onboarding.suspended', { org: m.name })}</Text>
        </Card>
      ))}

      {pending.length === 0 ? (
        <>
          <Card>
            <Text>{t('settings:onboarding.noOrg')}</Text>
            <Text variant="muted">{t('settings:onboarding.inviteHint')}</Text>
          </Card>
          <Card>
            <Text variant="h3">{t('settings:onboarding.createTitle')}</Text>
            <Text variant="muted">{t('settings:onboarding.createHint')}</Text>
            <Input value={name} onChangeText={setName} placeholder={t('settings:onboarding.orgName')} aria-label={t('settings:onboarding.orgName')} maxLength={120} />
            {create.error ? (
              <Text role="alert" className="text-destructive">
                {t(errorMessageKey(create.error))}
              </Text>
            ) : null}
            <Button disabled={name.trim().length < 2} loading={create.isPending} onPress={() => create.mutate({ name })}>
              <Text>{t('settings:onboarding.create')}</Text>
            </Button>
          </Card>
        </>
      ) : null}

      <Button variant="ghost" onPress={() => void supabase.auth.signOut()}>
        <Text>{t('auth:signOut')}</Text>
      </Button>
    </Screen>
  );
}
