import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ActivityForm } from '@/components/activity-form';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';

export default function NewActivity() {
  const { t } = useTranslation(['activities']);
  const { tribeId } = useLocalSearchParams<{ tribeId?: string }>();
  return (
    <ActivityForm
      tribeId={tribeId}
      renderLayout={(content, action, feedback) => (
        <Screen
          header={<SubHeader title={t('activities:create.title')} showProfile={false} />}
          footer={action ? <BottomActionBar feedback={feedback}>{action}</BottomActionBar> : undefined}
        >
          {content}
        </Screen>
      )}
    />
  );
}
