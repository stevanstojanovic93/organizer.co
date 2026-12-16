import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button, Card, Input, Text } from '@organizer/ui';
import { OrganizationCategoryField, type OrganizationCategory } from '@/components/organization-category';
import { HeaderFrame, PageTitle, Screen } from '@/components/screen';
import { errorMessageKey } from '@/lib/errors';
import { useCreateOrganization, useMemberships, type Membership } from '@/lib/org';
import { SignOutButton } from '@/components/sign-out-button';
import { useAuth } from '@/providers/auth-provider';

/** Shown to signed-in people without an active organization. */
export function Onboarding({ memberships }: { memberships: Membership[] }) {
  const { t } = useTranslation(['settings']);
  const { session } = useAuth();

  return (
    <Screen
      className="flex-1"
      header={
        <HeaderFrame className="p-5 sm:p-6">
          <PageTitle>{t('settings:onboarding.title')}</PageTitle>
          <Text variant="muted" wrapLongWords>{session?.user.email}</Text>
        </HeaderFrame>
      }
    >
      {memberships.length === 0 ? (
        <Card>
          <Text>{t('settings:onboarding.noOrg')}</Text>
          <Text variant="muted">{t('settings:onboarding.inviteHint')}</Text>
        </Card>
      ) : null}
      <CreateOrganizationCard />

      <SignOutButton variant="ghost" />
    </Screen>
  );
}

export function CreateOrganizationCard() {
  const { t } = useTranslation(['settings', 'errors']);
  const memberships = useMemberships();
  const create = useCreateOrganization();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<OrganizationCategory>();

  if (!memberships.isSuccess || memberships.data.some((m) => m.status === 'active')) return null;
  if (memberships.data.length > 0) {
    return memberships.data.map((m) => (
      <Card key={m.id}>
        <Text>{t(m.status === 'pending' ? 'settings:onboarding.pending' : 'settings:onboarding.suspended', { org: m.name })}</Text>
      </Card>
    ));
  }

  function changeName(value: string) {
    setName(value);
    if (create.error) create.reset();
  }

  return (
    <Card>
      <Text variant="h3">{t('settings:onboarding.createTitle')}</Text>
      <Text variant="muted">{t('settings:onboarding.createHint')}</Text>
      <Input value={name} onChangeText={changeName} placeholder={t('settings:onboarding.orgName')} aria-label={t('settings:onboarding.orgName')} maxLength={120} />
      <OrganizationCategoryField value={category} onChange={setCategory} />
      {create.error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(create.error))}
        </Text>
      ) : null}
      <Button disabled={create.isPending || name.trim().length < 2} loading={create.isPending} onPress={() => create.mutate({ name, category }, { onSuccess: () => { setName(''); setCategory(undefined); } })}>
        <Text>{t('settings:onboarding.create')}</Text>
      </Button>
    </Card>
  );
}
