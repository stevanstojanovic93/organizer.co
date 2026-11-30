import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Check, LogOut, MessageCircle, Pencil, Trash2 } from 'lucide-react-native';
import { Badge, Button, Card, CardRows, Input, palette, Text } from '@organizer/ui';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { ConfirmButton } from '@/components/confirm-button';
import { FloatingAction } from '@/components/floating-action';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { coverPath, type CoverInput } from '@/lib/cover-images';
import { CoverImage, CoverPicker } from '@/components/cover-image';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { Screen } from '@/components/screen';
import { TribeCard } from '@/components/tribe-card';
import { UserAvatar } from '@/components/user-avatar';
import { useAdminMembers, useDecideMember, useSetMemberRole, type OrgRole } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { useOrganizations, useOrganizationAction } from '@/lib/organizations';
import { supabase } from '@/lib/supabase';
import { useTribes } from '@/lib/tribes';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';

const fieldFocus = 'focus:border-primary web:focus:ring-2 web:focus:ring-inset web:focus:ring-ring';
const textarea = 'h-28 py-3';

const editableRoles = ['admin', 'moderator', 'member', 'guest'] as const;
type Dialog = 'leave' | 'transfer' | 'edit' | 'report';

export default function OrganizationDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['common', 'settings', 'tribes', 'errors']);
  const { scheme } = useTheme();
  const { session } = useAuth();
  const organizations = useOrganizations();
  const org = organizations.data?.find((item) => item.id === id);
  const member = org?.my_status === 'active';
  const owner = member && org.my_role === 'owner';
  const canApprove = member && (owner || org.my_role === 'admin' || org.my_role === 'moderator');
  const members = useAdminMembers(member ? id : undefined);
  const groups = useTribes(member ? id : undefined, true);
  const setRole = useSetMemberRole(id);
  const decide = useDecideMember(id);
  const action = useOrganizationAction(id);
  const [dialog, setDialog] = useState<Dialog>();
  const [successor, setSuccessor] = useState<string>();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [listed, setListed] = useState(false);
  const [logo, setLogo] = useState<CoverInput>(null);
  const [savingLogo, setSavingLogo] = useState(false);
  const [logoError, setLogoError] = useState<unknown>();
  const [reason, setReason] = useState('');
  const [reported, setReported] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<unknown>();
  const error = action.error ?? members.error ?? groups.error ?? setRole.error ?? decide.error ?? chatError;
  const active = members.data?.filter((person) => person.status === 'active') ?? [];
  const candidates = active.filter((person) => person.userId !== session?.user.id);
  const canCreate = member && org.my_role !== 'guest';

  const open = (next: Dialog) => {
    action.reset();
    setSuccessor(undefined);
    setName(org?.name ?? '');
    setDescription(org?.description ?? '');
    setListed(org?.is_listed ?? false);
    setReason('');
    setLogo(org?.logo_path ?? null);
    setLogoError(undefined);
    setDialog(next);
  };
  const submit = async () => {
    if (!dialog) return;
    let logoPath: string | null = null;
    if (dialog === 'edit' && session) {
      setSavingLogo(true);
      setLogoError(undefined);
      try {
        logoPath = await coverPath(logo, session.user.id);
        if (logoPath !== logo) setLogo(logoPath);
      } catch (failure) {
        setLogoError(failure);
        return;
      } finally {
        setSavingLogo(false);
      }
    }
    action.mutate({
      p_action: dialog,
      p_successor: successor,
      p_name: name,
      p_description: description,
      p_listed: listed,
      p_reason: reason,
      p_logo_path: logoPath,
    }, {
      onSuccess: () => {
        setDialog(undefined);
        if (dialog === 'report') setReported(true);
        if (dialog === 'leave' || dialog === 'transfer') router.replace('/organizations');
      },
    });
  };
  const openChat = async () => {
    setChatBusy(true);
    setChatError(undefined);
    try {
      const { error: failure } = await supabase.rpc('open_organization_chat', { p_org: id });
      if (failure) throw failure;
      router.push({ pathname: '/chat/[kind]/[id]', params: { kind: 'organization', id } });
    } catch (failure) {
      setChatError(failure);
    } finally {
      setChatBusy(false);
    }
  };

  if (organizations.isLoading) return <LoadingScreen />;

  if (dialog === 'edit' && owner) {
    const saving = savingLogo || action.isPending;
    const saveError = action.error ?? logoError;
    return (
      <Screen
        header={<SubHeader title={t('common:orgs.editTitle')} onBack={() => { if (!saving) setDialog(undefined); }} showProfile={false} />}
        footer={<BottomActionBar
          feedback={saveError ? <Text role="alert" className="text-destructive">{t(errorMessageKey(saveError))}</Text> : null}
          center={
            <ConfirmButton variant="default" triggerIconLabel={t('common:actions.save')}
              message={t('common:orgs.confirmSaveChanges')} disabled={name.trim().length < 2}
              loading={saving} onConfirm={() => void submit()}>
              {!saving ? <Check size={18} color={palette[scheme].primaryForeground} /> : null}
            </ConfirmButton>
          }
        />}
      >
        <Card className="gap-6">
          <CoverPicker value={logo} onChange={setLogo} disabled={savingLogo || action.isPending} />
          <View className="gap-2">
            <Text variant="label" nativeID="organization-name-label">{t('common:orgs.name')}</Text>
            <Input aria-labelledby="organization-name-label" accessibilityLabel={t('common:orgs.name')}
              className={fieldFocus} value={name} maxLength={120} onChangeText={setName} />
          </View>
          <View className="gap-2">
            <Text variant="label" nativeID="organization-description-label">{t('common:orgs.description')}</Text>
            <Input aria-labelledby="organization-description-label" accessibilityLabel={t('common:orgs.description')}
              className={`${textarea} ${fieldFocus}`} multiline textAlignVertical="top"
              value={description} maxLength={1000} onChangeText={setDescription} />
          </View>
          <View className="gap-2">
            <Text variant="label">{t('common:orgs.visibility')}</Text>
            <ChoiceDropdown label={t('common:orgs.visibility')} triggerClassName={fieldFocus} required value={listed ? 'listed' : 'hidden'}
              options={['listed', 'hidden'].map((value) => ({ value, label: t(`common:orgs.${value}`) }))}
              onChange={(value) => setListed(value === 'listed')} />
          </View>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      className={canCreate ? 'pb-16' : undefined}
      header={
        <SubHeader
          title={org?.name ?? t('common:nav.organizations')}
          titleAccessory={org ? <SubjectThumbnail kind="organization" /> : undefined}
          fallback="/organizations"
          showProfile={false}
        />
      }
      refreshing={organizations.isRefetching || members.isRefetching || groups.isRefetching}
      onRefresh={() => {
        void organizations.refetch();
        if (member) { void members.refetch(); void groups.refetch(); }
      }}
      footer={member ? (
        <View className="relative z-10 shrink-0">
          {canCreate ? <FloatingAction href={{ pathname: '/tribes/new', params: { organizationId: id } }} label={t('tribes:addTitle')} /> : null}
          <BottomActionBar center={
            <Button variant="default" size="icon" className="rounded-full" aria-label={t('common:orgs.chat')}
              loading={chatBusy} onPress={() => void openChat()}>
              {!chatBusy ? <MessageCircle size={18} color={palette[scheme].primaryForeground} /> : null}
            </Button>
          } leading={<View className="flex-row flex-wrap gap-2">
            <Button variant="destructiveOutline" size="icon" aria-label={t('common:orgs.leave')} onPress={() => open(owner && !candidates.some((person) => person.role === 'owner') ? 'transfer' : 'leave')}>
              <LogOut size={18} color={palette[scheme].destructive} style={{ transform: [{ rotate: '180deg' }] }} />
            </Button>
            {owner ? <Button variant="destructiveOutline" size="icon" aria-label={t('common:orgs.delete')} onPress={() => open('transfer')}>
              <Trash2 size={18} color={palette[scheme].destructive} />
            </Button> : null}
          </View>}>
            {owner ? (
              <Button variant="outline" size="icon" className="border-foreground/35" aria-label={t('common:orgs.edit')} onPress={() => open('edit')}>
                <Pencil size={18} color={palette[scheme].foreground} />
              </Button>
            ) : null}
          </BottomActionBar>
        </View>
      ) : undefined}
    >
      {!org ? <Card><Text role="alert">{organizations.error ? t(errorMessageKey(organizations.error)) : t('common:orgs.unavailable')}</Text></Card> : <>
        <Card>
          <CoverImage cover={org.logo_path} className="aspect-[2.4] rounded-2xl" />
          <CardRows>
            {org.description ? (
              <View className="gap-1">
                <Text variant="muted">{t('common:orgs.description')}</Text>
                <Text wrapLongWords>{org.description}</Text>
              </View>
            ) : null}
            <View className="gap-1">
              <Text variant="muted">{t('common:orgs.totalMembers')}</Text>
              <Text>{org.member_count}</Text>
            </View>
            <View className="gap-1">
              <Text variant="muted">{t('common:presence.online')}</Text>
              <Text>{org.online_count}</Text>
            </View>
            {member && org.my_role ? (
              <View className="gap-1">
                <Text variant="muted">{t('common:orgs.visibility')}</Text>
                <Text>{t(org.is_listed ? 'common:orgs.listed' : 'common:orgs.hidden')}</Text>
              </View>
            ) : null}
            {member && org.my_role ? (
              <View className="gap-1">
                <Text variant="muted">{t('common:orgs.access')}</Text>
                <Text>{t(org.is_listed ? 'common:orgs.byRequest' : 'common:orgs.byInvitation')}</Text>
              </View>
            ) : null}
            {member && org.my_role ? (
              <View className="gap-1">
                <Text variant="muted">{t('common:orgs.myRole')}</Text>
                <Badge variant="secondary" className="bg-feature px-3 py-1">
                  <Text className="text-sm">{t(`settings:profile.roles.${org.my_role}`)}</Text>
                </Badge>
              </View>
            ) : null}
          </CardRows>
          {member && org.my_role ? null : <Button loading={action.isPending && !dialog} disabled={!org.is_listed || !!org.my_status} onPress={() => action.mutate({ p_action: 'join' })}>
            <Text>{t(org.my_status === 'pending' ? 'common:orgs.pending' : org.my_status === 'suspended' ? 'common:orgs.unavailable' : 'common:orgs.join')}</Text>
          </Button>}
        </Card>
        {member ? <>
          <Card>
            <Text variant="h3">{t('common:orgs.members')}</Text>
            {active.map((person) => (
              <View key={person.userId} className="flex-row flex-wrap items-center gap-2 border-t border-border pt-3">
                <UserAvatar path={person.avatarPath} userId={person.userId} name={person.displayName} size={36} />
                <Text className="min-w-24 flex-1" wrapLongWords>{person.displayName}</Text>
                <Badge variant="secondary"><Text>{t(`settings:profile.roles.${person.role}`)}</Text></Badge>
                {owner && person.role !== 'owner' ? <View className="min-w-32">
                  <ChoiceDropdown label={t('common:orgs.changeRole')} value={person.role} required
                    options={editableRoles.map((role) => ({ value: role, label: t(`settings:profile.roles.${role}`) }))}
                    onChange={(role) => { if (role && role !== person.role) setRole.mutate({ userId: person.userId, role: role as OrgRole }); }} />
                </View> : null}
              </View>
            ))}
            {canApprove ? members.data?.filter((person) => person.status === 'pending').map((person) => (
              <View key={person.userId} className="flex-row flex-wrap items-center gap-2 border-t border-border pt-3">
                <Text className="flex-1">{person.displayName === '?' ? t('common:orgs.pending') : person.displayName}</Text>
                <Button size="sm" variant="outline" disabled={decide.isPending} onPress={() => decide.mutate({ userId: person.userId, approve: false })}><Text>{t('common:orgs.reject')}</Text></Button>
                <Button size="sm" disabled={decide.isPending} onPress={() => decide.mutate({ userId: person.userId, approve: true })}><Text>{t('common:orgs.approve')}</Text></Button>
              </View>
            )) : null}
          </Card>
          <Text variant="h3">{t('tribes:title')}</Text>
          {groups.data?.length === 0 ? <Card><Text variant="muted">{t('common:orgs.emptyGroups')}</Text></Card> : null}
          {groups.data?.map((tribe) => <TribeCard key={tribe.id} tribe={tribe} compact />)}
        </> : null}
        {!owner ? (
          <Button variant="outline" disabled={reported} onPress={() => open('report')}><Text>{t(reported ? 'common:orgs.reported' : 'common:orgs.report')}</Text></Button>
        ) : null}
      </>}
      {!!error && !dialog ? <Text role="alert" className="text-destructive">{t(errorMessageKey(error))}</Text> : null}
      {dialog && dialog !== 'edit' ? (
        <Modal transparent visible onRequestClose={() => setDialog(undefined)}>
          <View className="flex-1 justify-center bg-black/50 p-5" accessibilityViewIsModal>
            <Card className="max-h-[85%] w-full max-w-md self-center">
              <Text variant="h3">{t(`common:orgs.${dialog}`)}</Text>
              <ScrollView className="shrink" contentContainerClassName="gap-3" keyboardShouldPersistTaps="handled">
                {dialog === 'transfer' ? <>
                  <Text variant="muted">{t(candidates.length ? 'common:orgs.transferHelp' : 'common:orgs.noSuccessor')}</Text>
                  {candidates.map((person) => (
                    <Pressable key={person.userId} role="radio" accessibilityState={{ checked: successor === person.userId }}
                      onPress={() => setSuccessor(person.userId)} className="min-h-touch flex-row items-center gap-3 rounded-lg border border-border px-3">
                      <Text className="flex-1">{person.displayName}</Text>
                      <Text aria-hidden>{successor === person.userId ? '◉' : '○'}</Text>
                    </Pressable>
                  ))}
                </> : null}
                {dialog === 'report' ? <Input aria-label={t('common:orgs.reason')} placeholder={t('common:orgs.reason')} value={reason} multiline maxLength={500} onChangeText={setReason} /> : null}
                {action.error || logoError ? <Text role="alert" className="text-destructive">{t(errorMessageKey(action.error ?? logoError))}</Text> : null}
              </ScrollView>
              <View className="flex-row justify-end gap-2">
                <Button variant="outline" disabled={action.isPending || savingLogo} onPress={() => setDialog(undefined)}><Text>{t('common:orgs.cancel')}</Text></Button>
                <Button loading={action.isPending || savingLogo} disabled={(dialog === 'transfer' && !successor) || (dialog === 'report' && !reason.trim())} onPress={() => void submit()}><Text>{t('common:orgs.confirm')}</Text></Button>
              </View>
            </Card>
          </View>
        </Modal>
      ) : null}
    </Screen>
  );
}
