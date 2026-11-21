import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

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
    <Screen header={<SubHeader title={t('tribes:create')} fallback="/tribes" />}>
      <TribeForm
        submitLabel={t('tribes:createButton')}
        loading={create.isPending}
        error={create.error}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: (id) => router.replace({ pathname: '/(app)/tribes/[id]', params: { id: id as string } }),
          })
        }
      />
    </Screen>
  );
}
