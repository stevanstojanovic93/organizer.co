import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Card, Text } from '@organizer/ui';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { CreateOrganizationCard } from '@/components/onboarding';
import { TribeCard } from '@/components/tribe-card';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';
import { useTribes } from '@/lib/tribes';

export default function Tribes() {
  const { t } = useTranslation(['tribes', 'common', 'errors']);
  const org = useMyOrg();
  const tribes = useTribes(org.data?.id);

  if (org.isLoading || tribes.isLoading) return <LoadingScreen />;

  const mine = (tribes.data ?? []).filter((x) => x.myRole);
  const others = (tribes.data ?? []).filter((x) => !x.myRole);
  const canCreate = org.data && org.data.role !== 'guest';

  return (
    <MainScreen
      title={t('tribes:title')}
      refreshing={tribes.isRefetching}
      onRefresh={() => void tribes.refetch()}
      floatingAction={canCreate ? { href: '/(app)/tribes/new', label: t('tribes:addTitle') } : undefined}
    >
      <CreateOrganizationCard />
      {tribes.error ? <Text role="alert">{t(errorMessageKey(tribes.error))}</Text> : null}
      {tribes.data?.length === 0 ? (
        <Card><Text variant="muted">{t('tribes:empty')}</Text></Card>
      ) : null}
      {mine.length ? (
        <View className="gap-4">
          <Text variant="h3">{t('tribes:mine')}</Text>
          {mine.map((x) => (
            <TribeCard key={x.id} tribe={x} />
          ))}
        </View>
      ) : null}
      {others.length ? (
        <View className="gap-4">
          <Text variant="h3">{t('tribes:discover')}</Text>
          {others.map((x) => (
            <TribeCard key={x.id} tribe={x} />
          ))}
        </View>
      ) : null}
    </MainScreen>
  );
}
