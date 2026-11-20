import { useState } from 'react';
import { View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Settings, Shield, Wrench } from 'lucide-react-native';

import { Button, Card, Input, palette, Text } from '@organizer/ui';
import { ChoiceChips } from '@/components/choice-chips';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { useOffices } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { useMemberships, useMyOrg, useSwitchOrg } from '@/lib/org';
import { useMyProfile, useUpdateProfile } from '@/lib/profile';
import { useTheme } from '@/providers/theme-provider';

export default function Profile() {
  const { t } = useTranslation(['settings', 'common', 'errors']);
  const org = useMyOrg();
  const profile = useMyProfile(org.data?.id);
  const memberships = useMemberships();
  const switchOrg = useSwitchOrg();
  const activeOrgs = (memberships.data ?? []).filter((m) => m.status === 'active');

  if (org.isLoading || profile.isLoading || !profile.data) return <LoadingScreen />;

  const role = org.data?.role;
  const isModerator = role === 'owner' || role === 'admin' || role === 'moderator';
  const isAdmin = role === 'owner' || role === 'admin';

  return (
    <MainScreen title={t('settings:profile.title')}>
      <ProfileForm
        key={profile.dataUpdatedAt}
        orgId={org.data?.id}
        displayName={profile.data.profile?.display_name ?? ''}
        department={profile.data.membership?.department ?? ''}
        officeId={profile.data.membership?.office_id ?? null}
        email={profile.data.email}
      />
      {org.data ? (
        <Text variant="muted">
          {t('settings:profile.role', { org: org.data.name })}: {t(`settings:profile.roles.${org.data.role}`)}
        </Text>
      ) : null}
      {activeOrgs.length > 1 && org.data ? (
        <Card>
          <Text variant="label">{t('settings:profile.organization')}</Text>
          <ChoiceChips
            label={t('settings:profile.organization')}
            options={activeOrgs.map((m) => ({ value: m.id, label: m.name }))}
            value={org.data.id}
            onChange={(id) => id && id !== org.data?.id && switchOrg(id)}
            required
          />
        </Card>
      ) : null}
      <View className="gap-2">
        <NavRow href="/(app)/settings" icon={Settings} label={t('settings:profile.settings')} />
        {isModerator ? <NavRow href="/(app)/moderation" icon={Shield} label={t('settings:profile.moderation')} /> : null}
        {isAdmin ? <NavRow href="/(app)/admin" icon={Wrench} label={t('settings:profile.admin')} /> : null}
      </View>
    </MainScreen>
  );
}

function NavRow({ href, icon: Icon, label }: { href: '/(app)/settings' | '/(app)/moderation' | '/(app)/admin'; icon: typeof Settings; label: string }) {
  const { scheme } = useTheme();
  return (
    <Link href={href} asChild>
      <Button variant="outline" className="justify-start">
        <Icon size={18} color={palette[scheme].foreground} />
        <Text className="flex-1">{label}</Text>
        <ChevronRight size={18} color={palette[scheme].mutedForeground} />
      </Button>
    </Link>
  );
}

function ProfileForm(props: { orgId?: string; displayName: string; department: string; officeId: string | null; email: string }) {
  const { t } = useTranslation(['settings', 'common', 'errors']);
  const offices = useOffices(props.orgId);
  const update = useUpdateProfile(props.orgId);
  const [displayName, setDisplayName] = useState(props.displayName);
  const [department, setDepartment] = useState(props.department);
  const [officeId, setOfficeId] = useState<string | null>(props.officeId);

  return (
    <Card>
      <View className="gap-2">
        <Text variant="label">{t('settings:profile.email')}</Text>
        <Text variant="muted">{props.email}</Text>
      </View>
      <View className="gap-2">
        <Text variant="label">{t('settings:profile.displayName')}</Text>
        <Input value={displayName} onChangeText={setDisplayName} maxLength={80} aria-label={t('settings:profile.displayName')} />
      </View>
      <View className="gap-2">
        <Text variant="label">{t('settings:profile.department')}</Text>
        <Input value={department} onChangeText={setDepartment} maxLength={80} aria-label={t('settings:profile.department')} />
      </View>
      {offices.data?.length ? (
        <View className="gap-2">
          <Text variant="label">{t('settings:profile.office')}</Text>
          <ChoiceChips
            label={t('settings:profile.office')}
            options={[{ value: '', label: t('settings:profile.noOffice') }, ...offices.data.map((o) => ({ value: o.id, label: o.name }))]}
            value={officeId ?? ''}
            onChange={(v) => setOfficeId(v ? v : null)}
            required
          />
        </View>
      ) : null}
      {update.error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(update.error))}
        </Text>
      ) : null}
      {update.isSuccess ? <Text variant="muted">{t('common:saved')}</Text> : null}
      <Button disabled={displayName.trim().length < 1} loading={update.isPending} onPress={() => update.mutate({ displayName, department, officeId })}>
        <Text>{t('common:save')}</Text>
      </Button>
    </Card>
  );
}
