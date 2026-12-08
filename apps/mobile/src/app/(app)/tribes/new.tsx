import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react-native';
import { palette } from '@organizer/ui';

import { BottomActionBar } from '@/components/bottom-action-bar';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { TribeForm } from '@/components/tribe-form';
import { useMyOrg } from '@/lib/org';
import { useCreateTribe } from '@/lib/tribes';
import { useTheme } from '@/providers/theme-provider';

export default function NewTribe() {
  const { t } = useTranslation(['tribes']);
  const { scheme } = useTheme();
  const org = useMyOrg();
  const { organizationId: requestedOrgId } = useLocalSearchParams<{ organizationId?: string }>();
  const organizationId = requestedOrgId ?? org.data?.id;
  const create = useCreateTribe(organizationId);

  return (
    <TribeForm
      organizationId={organizationId}
      submitLabel={t('tribes:createButton')}
      submitIcon={<Plus size={18} color={palette[scheme].primaryForeground} />}
      loading={create.isPending}
      error={create.error}
      onSubmit={(input) =>
        create.mutate(input, {
          onSuccess: (id) => router.replace({ pathname: '/(app)/tribes/[id]', params: { id: id as string } }),
        })
      }
      renderLayout={(content, action, feedback) => (
        <Screen
          header={<SubHeader title={t('tribes:addTitle')} fallback="/tribes" />}
          footer={<BottomActionBar feedback={feedback}>{action}</BottomActionBar>}
        >
          {content}
        </Screen>
      )}
    />
  );
}
