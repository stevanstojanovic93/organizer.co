import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, Input, Text } from '@organizer/ui';
import { CoverPicker } from '@/components/cover-image';
import type { CoverInput } from '@/lib/cover-images';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { LoadingScreen } from '@/components/loading-screen';
import { MemberPicker } from '@/components/member-picker';
import { errorMessageKey } from '@/lib/errors';
import { useOrgMembers } from '@/lib/org';
import type { TribeInput } from '@/lib/tribes';
import { useAuth } from '@/providers/auth-provider';

/** Name, description, join policy and listing of a tribe (create and edit). */
export function TribeForm({
  initial,
  organizationId,
  submitLabel,
  submitIcon,
  onSubmit,
  loading,
  error,
  renderLayout,
  renderSubmit,
}: {
  initial?: TribeInput;
  organizationId?: string;
  submitLabel: string;
  submitIcon?: ReactNode;
  onSubmit: (input: TribeInput) => void;
  loading?: boolean;
  error?: unknown;
  renderSubmit?: (submit: () => void, disabled: boolean) => ReactNode;
  renderLayout?: (content: ReactNode, action: ReactNode, feedback: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation(['tribes', 'common', 'errors']);
  const [cover, setCover] = useState<CoverInput>(initial?.cover ?? null);
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [joinPolicy, setJoinPolicy] = useState<TribeInput['joinPolicy']>(initial?.joinPolicy ?? 'open');
  const [isListed, setIsListed] = useState(initial?.isListed ?? true);
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const { session } = useAuth();
  const showMemberPicker = !initial && !!organizationId && joinPolicy === 'invite';
  const members = useOrgMembers(showMemberPicker ? organizationId : undefined);
  const valid = name.trim().length >= 2;

  const feedback = error ? (
    <Text role="alert" className="text-destructive">
      {t(errorMessageKey(error))}
    </Text>
  ) : null;
  const submit = () => onSubmit({
    name, description, joinPolicy, isListed, cover, memberIds: showMemberPicker ? memberIds : [],
  });
  const action = renderSubmit ? renderSubmit(submit, !valid) : (
    <Button disabled={!valid} loading={loading} onPress={submit}>
      {!loading ? submitIcon : null}
      <Text>{submitLabel}</Text>
    </Button>
  );

  const content = (
    <Card className="gap-6">
      <CoverPicker value={cover} onChange={setCover} disabled={loading} />
      <View className="gap-2">
        <Text variant="label">{t('tribes:name')} *</Text>
        <Input value={name} onChangeText={setName} maxLength={60} aria-label={t('tribes:name')} aria-describedby="group-name-hint" />
        <Text variant="muted" nativeID="group-name-hint">{t('tribes:nameHint')}</Text>
      </View>
      <View className="gap-2">
        <Text variant="label">{t('tribes:description')}</Text>
        <Input
          value={description}
          onChangeText={setDescription}
          multiline
          className="h-24 py-2"
          textAlignVertical="top"
          maxLength={2000}
          aria-label={t('tribes:description')}
        />
      </View>
      <View className="gap-2">
        <Text variant="label">{t('tribes:joinPolicyLabel')}</Text>
        <ChoiceDropdown
          label={t('tribes:joinPolicyLabel')}
          options={(['open', 'approval', 'invite'] as const).map((k) => ({ value: k, label: t(`tribes:joinPolicy.${k}`) }))}
          value={joinPolicy}
          onChange={(v) => setJoinPolicy(v ?? 'open')}
          required
        />
      </View>
      {showMemberPicker ? (
        <View className="gap-2">
          <Text variant="label">{t('tribes:addMembers')} ({memberIds.length})</Text>
          {members.isLoading ? <LoadingScreen /> : members.isError ? (
            <>
              <Text role="alert" className="text-destructive">{t(errorMessageKey(members.error))}</Text>
              <Button variant="outline" onPress={() => void members.refetch()}>
                <Text>{t('common:actions.retry')}</Text>
              </Button>
            </>
          ) : (
            <MemberPicker
              members={members.data ?? []}
              selected={memberIds}
              onChange={setMemberIds}
              exclude={session ? [session.user.id] : []}
            />
          )}
        </View>
      ) : null}
      <View className="gap-2">
        <Text variant="label">{t('tribes:visibilityLabel')}</Text>
        <ChoiceDropdown
          label={t('tribes:visibilityLabel')}
          options={[
            { value: true, label: t('tribes:listed') },
            { value: false, label: t('tribes:unlisted') },
          ]}
          value={isListed}
          onChange={(v) => setIsListed(v ?? true)}
          required
        />
        <Text variant="muted">{t('tribes:listedHint')}</Text>
      </View>
      {renderLayout ? null : <>{feedback}{action}</>}
    </Card>
  );
  return renderLayout ? renderLayout(content, action, feedback) : content;
}
