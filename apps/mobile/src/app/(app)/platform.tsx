import { Link, Redirect } from 'expo-router';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Badge, Button, Card, Text } from '@organizer/ui';
import { ConfirmButton } from '@/components/confirm-button';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { errorMessageKey } from '@/lib/errors';
import { useDeleteOrganization, usePlatformOrganizations, useSuperowner } from '@/lib/platform';

export default function Platform() {
  const { t } = useTranslation(['settings', 'errors']);
  const access = useSuperowner();
  const organizations = usePlatformOrganizations(access.data === true);
  const remove = useDeleteOrganization();
  const error = access.error ?? organizations.error ?? remove.error;

  if (access.isLoading || organizations.isLoading) return <LoadingScreen />;
  if (!access.error && access.data !== true) return <Redirect href="/(app)/profile" />;

  return (
    <Screen header={<SubHeader title={t('settings:platform.title')} fallback="/profile" />}>
      {error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(error))}</Text> : null}
      {organizations.data?.length === 0 ? <Text variant="muted">{t('settings:platform.noOrganizations')}</Text> : null}
      {organizations.data?.map((org) => (
        <Card key={org.id}>
          <View className="flex-row flex-wrap items-center gap-2">
            <Text variant="h3" wrapLongWords>{org.name}</Text>
            {org.deleted_at ? <Badge variant="outline"><Text>{t('settings:platform.archived')}</Text></Badge> : null}
          </View>
          <Text variant="muted" wrapLongWords>{org.slug}</Text>
          {!org.deleted_at ? (
            <View className="flex-row flex-wrap gap-2">
              <Link href={{ pathname: '/(app)/admin', params: { organizationId: org.id } }} asChild>
                <Button size="sm" variant="outline"><Text>{t('settings:platform.manage')}</Text></Button>
              </Link>
              <Link href={{ pathname: '/(app)/moderation', params: { organizationId: org.id } }} asChild>
                <Button size="sm" variant="outline"><Text>{t('settings:platform.moderate')}</Text></Button>
              </Link>
            </View>
          ) : null}
          <ConfirmButton
            size="sm"
            disabled={remove.isPending}
            loading={remove.isPending && remove.variables === org.id}
            message={t('settings:platform.confirmDelete', { name: org.name })}
            onConfirm={() => remove.mutate(org.id)}
          >
            <Text>{t('settings:platform.delete')}</Text>
          </ConfirmButton>
        </Card>
      ))}
    </Screen>
  );
}
