import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ActivityForm } from '@/components/activity-form';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';

export default function NewActivity() {
  const { t } = useTranslation(['activities']);
  const { tribeId } = useLocalSearchParams<{ tribeId?: string }>();
  return (
    <Screen header={<SubHeader title={t('activities:create.title')} />}>
      <ActivityForm tribeId={tribeId} />
    </Screen>
  );
}
