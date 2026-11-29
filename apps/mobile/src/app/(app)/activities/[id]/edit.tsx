import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Text } from '@organizer/ui';
import { ActivityForm } from '@/components/activity-form';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { useActivity } from '@/lib/activities';

export default function EditActivity() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['activities']);
  const query = useActivity(id);

  if (query.isLoading) return <LoadingScreen />;
  const header = <SubHeader title={t('activities:edit.title')} />;
  if (!query.data?.me.isHost) {
    return <Screen header={header}><Text>{t('activities:detail.notFound')}</Text></Screen>;
  }

  return (
    <ActivityForm
      existing={query.data}
      renderLayout={(content, action, feedback) => (
        <Screen header={header} footer={action ? <BottomActionBar feedback={feedback}>{action}</BottomActionBar> : undefined}>
          {content}
        </Screen>
      )}
    />
  );
}
