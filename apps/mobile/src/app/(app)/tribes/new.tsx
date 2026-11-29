import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { BottomActionBar } from '@/components/bottom-action-bar';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { TribeForm } from '@/components/tribe-form';
import { useMyOrg } from '@/lib/org';
import { useCreateTribe } from '@/lib/tribes';

export default function NewTribe() {
  const { t } = useTranslation(['tribes']);
  const org = useMyOrg();
  const create = useCreateTribe(org.data?.id);

  return (
    <TribeForm
      submitLabel={t('tribes:createButton')}
      loading={create.isPending}
      error={create.error}
      onSubmit={(input) =>
        create.mutate(input, {
          onSuccess: (id) => router.replace({ pathname: '/(app)/tribes/[id]', params: { id: id as string } }),
        })
      }
      renderLayout={(content, action, feedback) => (
        <Screen
          header={<SubHeader title={t('tribes:create')} fallback="/tribes" />}
          footer={<BottomActionBar feedback={feedback}>{action}</BottomActionBar>}
        >
          {content}
        </Screen>
      )}
    />
  );
}
