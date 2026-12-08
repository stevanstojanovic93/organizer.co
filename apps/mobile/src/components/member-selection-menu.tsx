import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react-native';

import { Button, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { MemberPicker } from '@/components/member-picker';
import { useOffices } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { useOrgMembers } from '@/lib/org';
import { useTheme } from '@/providers/theme-provider';

export function MemberSelectionMenu({ orgId, label, submitLabel, triggerClassName, exclude, pending, error, onSubmit }: {
  orgId: string;
  label: string;
  submitLabel?: string;
  triggerClassName?: string;
  exclude: string[];
  pending: boolean;
  error: unknown;
  onSubmit: (userIds: string[], onSuccess: () => void) => void;
}) {
  const { t } = useTranslation(['common', 'errors']);
  const { scheme } = useTheme();
  const members = useOrgMembers(orgId);
  const offices = useOffices(orgId);
  const [selected, setSelected] = useState<string[]>([]);
  const officeNames = new Map(offices.data?.map(({ id, name }) => [id, name]));
  const eligible = (members.data ?? []).filter(({ userId }) => !exclude.includes(userId));
  const selectedMembers = eligible.filter(({ userId }) => selected.includes(userId));
  const recipients = selectedMembers.map(({ userId }) => userId);

  return (
    <>
      <AnchoredMenu
        maxHeight={400}
        renderTrigger={({ open, onPress }) => (
          <Button variant="outline" className={triggerClassName} contentClassName="flex-1 justify-between" aria-expanded={open} disabled={pending} onPress={onPress}>
            <Text>{label}</Text>
            <ChevronDown size={18} color={palette[scheme].foreground} />
          </Button>
        )}
        renderFooter={(closeMenu) => (
          <>
            {error ? <Text role="alert" className="text-destructive" wrapLongWords>{t(errorMessageKey(error))}</Text> : null}
            <Button disabled={!recipients.length} loading={pending} onPress={() => onSubmit(recipients, () => {
              setSelected([]);
              closeMenu();
            })}>
              <Text>{submitLabel ?? t('common:actions.invite')}</Text>
            </Button>
          </>
        )}
      >
        {() => (
          <View className="p-2">
            {members.isLoading ? (
              <Text variant="muted">{t('common:states.loading')}</Text>
            ) : members.error ? (
              <Text role="alert" className="text-destructive">{t(errorMessageKey(members.error))}</Text>
            ) : (
              <MemberPicker members={eligible} selected={recipients} onChange={setSelected} officeNames={officeNames} />
            )}
          </View>
        )}
      </AnchoredMenu>
      {selectedMembers.length ? (
        <View className="gap-1">
          <Text variant="label">{t('common:selectedMembers')}</Text>
          {selectedMembers.map(({ userId, displayName }) => (
            <Text key={userId} wrapLongWords>{displayName}</Text>
          ))}
        </View>
      ) : null}
    </>
  );
}
