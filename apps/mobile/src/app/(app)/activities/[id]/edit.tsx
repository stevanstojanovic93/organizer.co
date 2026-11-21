import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Text } from '@organizer/ui';
import { ActivityForm } from '@/components/activity-form';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { useActivity } from '@/lib/activities';

export default function EditActivity() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['activities']);
  const query = useActivity(id);

  if (query.isLoading) return <LoadingScreen />;
  return (
    <Screen header={<SubHeader title={t('activities:edit.title')} />}>
      {query.data?.me.isHost ? <ActivityForm existing={query.data} /> : <Text>{t('activities:detail.notFound')}</Text>}
    </Screen>
  );
}
