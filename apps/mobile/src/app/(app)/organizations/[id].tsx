import { BottomNav } from '@/components/bottom-nav';
import { BuildingDetailsCards } from '@/components/building-details';
import { buildingOrgId, useBuildingDetails } from '@/lib/building';
import { useMyOrg } from '@/lib/org';
import { CancelButton } from '@/components/cancel-button';
import { FloatingAction } from '@/components/floating-action';
import { DetailActionMenu } from '@/components/detail-action-menu';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, LogOut, MessageCircle, Plus, Pencil, Trash2 } from 'lucide-react-native';
import { Badge, Button, Card, CardHeader, CardRows, Input, palette, Text } from '@organizer/ui';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { ConfirmButton } from '@/components/confirm-button';
import { Dialog } from '@/components/dialog';
import { OrganizationCategoryField, type OrganizationCategory } from '@/components/organization-category';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { coverPath, type CoverInput } from '@/lib/cover-images';
import { CoverImage, CoverPicker } from '@/components/cover-image';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { Screen } from '@/components/screen';
import { TribeCard } from '@/components/tribe-card';
import { UserAvatar } from '@/components/user-avatar';
import { useAdminMembers, useCreateInvitation, useSendInviteEmail, useDecideMember, useSetMemberRole, type OrgRole } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { useOrganizations, useOrganizationAction } from '@/lib/organizations';
import { supabase } from '@/lib/supabase';
import { useTribes } from '@/lib/tribes';
import { useAuth } from '@/providers/auth-provider';
import { useOnlineUsers } from '@/providers/presence-provider';
import { useTheme } from '@/providers/theme-provider';

const fieldFocus = 'focus:border-primary web:focus:ring-2 web:focus:ring-inset web:focus:ring-ring';
const textarea = 'h-28 py-3';

const editableRoles = ['admin', 'moderator', 'member', 'guest'] as const;
type OrganizationDialog = 'leave' | 'transfer' | 'edit' | 'report';

export default function OrganizationDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation(['common', 'settings', 'tribes', 'errors']);
  const { scheme } = useTheme();
  const { session } = useAuth();
  const onlineUsers = useOnlineUsers();
  const organizations = useOrganizations();
  const org = organizations.data?.find((item) => item.id === id);
  const member = org?.my_status === 'active';
  const building = id === buildingOrgId;
  const selected = useMyOrg();
  const details = useBuildingDetails(building && member);
  const owner = member && org.my_role === 'owner';
  const canApprove = member && (owner || org.my_role === 'admin' || org.my_role === 'moderator');
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState('');
  const [draft, setDraft] = useState<{ email: string; token: string }>();
  const [toast, setToast] = useState('');
  const createInvitation = useCreateInvitation(id);
  const deliverInvitation = useSendInviteEmail();
  const sending = createInvitation.isPending || deliverInvitation.isPending;
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  const send = async () => {
    const recipient = email.trim().toLowerCase();
    try {
      const token = draft?.email === recipient ? draft.token : await createInvitation.mutateAsync({ email: recipient, role: 'member' });
      setDraft({ email: recipient, token });
      await deliverInvitation.mutateAsync({ token, redirectBase: Linking.createURL('') });
      setDraft(undefined);
      setInviting(false);
      setEmail('');
      setToast(t('settings:admin.emailSent', { email: recipient }));
    } catch {
      // Mutation errors are displayed inside the sheet.
    }
  };
  const members = useAdminMembers(member ? id : undefined);
  const groups = useTribes(member && !building ? id : undefined, true);
  const setRole = useSetMemberRole(id);
  const decide = useDecideMember(id);
  const action = useOrganizationAction(id);
  const [dialog, setDialog] = useState<OrganizationDialog>();
  const [successor, setSuccessor] = useState<string>();
  const [successorSearch, setSuccessorSearch] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<OrganizationCategory>();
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
  const search = successorSearch.trim().toLocaleLowerCase();
  const filteredCandidates = candidates.filter((person) => person.displayName.toLocaleLowerCase().includes(search));
  const onlineCount = member && members.data ? active.filter((person) => onlineUsers.has(person.userId)).length : org?.online_count;

  const open = (next: OrganizationDialog) => {
    action.reset();
    setSuccessor(undefined);
    setSuccessorSearch('');
    setName(org?.name ?? '');
    setCategory(org?.category ?? undefined);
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
      p_category: dialog === 'edit' ? category : undefined,
      p_update_category: dialog === 'edit' || undefined,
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
          <OrganizationCategoryField value={category} onChange={setCategory} />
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
      header={
        <SubHeader
          title={org?.name ?? t('common:nav.organizations')}
          titleAccessory={org ? <SubjectThumbnail kind="organization" /> : undefined}
          actions={member && <DetailActionMenu actions={[
            owner && !building && { label: t('common:orgs.edit'), icon: Pencil, onPress: () => open('edit') },
            { label: t('common:actions.leave'), icon: LogOut, rotate: true, danger: true, onPress: () => open(owner && !candidates.some((person) => person.role === 'owner') ? 'transfer' : 'leave') },
            owner && { label: t('common:orgs.delete'), icon: Trash2, danger: true, onPress: () => open('transfer') },
          ]} />}
          fallback="/organizations"
          showProfile={false}
        />
      }
      footer={building && member && selected.data?.id === id ? <BottomNav /> : undefined}
      refreshing={organizations.isRefetching || members.isRefetching || groups.isRefetching || details.isRefetching}
      onRefresh={() => {
        void organizations.refetch();
        if (member) {
          void members.refetch();
          if (building) void details.refetch();
          else void groups.refetch();
        }
      }}
      floatingAction={<>{toast ? <View className="absolute bottom-24 right-4 rounded-xl bg-secondary px-4 py-3"><Text role="status" className="text-secondary-foreground">{toast}</Text></View> : null}{member && <FloatingAction icon={MessageCircle} label={t('common:orgs.chat')}
        loading={chatBusy} onPress={() => void openChat()} />}</>}
    >
      {!org ? <Card><Text role="alert">{organizations.error ? t(errorMessageKey(organizations.error)) : t('common:orgs.unavailable')}</Text></Card> : <>
        {building && member ? <BuildingDetailsCards name={org.name} details={details} /> : <Card>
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
              <Text>{onlineCount}</Text>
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
        </Card>}
        {member ? <>
          <Card>
            <CardHeader divided className="flex-row items-center justify-between gap-3">
              <Text variant="h3">{t('common:orgs.members')}</Text>
              {owner && <Button size="icon" aria-label={t('settings:invite.title')} onPress={() => {
                createInvitation.reset();
                deliverInvitation.reset();
                setInviting(true);
              }}><Plus size={18} color={palette[scheme].primaryForeground} /></Button>}
            </CardHeader>
            {owner && inviting && <Dialog presentation="bottom" title={t('settings:invite.title')}
              closeLabel={t('common:actions.close')} closePlacement="footer" closeDisabled={sending}
              onClose={() => { if (!sending) setInviting(false); }}
              contentClassName="gap-2 p-4" footer={<Button loading={sending}
                disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())} onPress={() => void send()}>
                <Text>{t('settings:invite.send')}</Text></Button>}>
              <Text variant="label">{t('settings:admin.inviteEmail')}</Text>
              <Input accessibilityLabel={t('settings:admin.inviteEmail')} keyboardType="email-address"
                autoCapitalize="none" autoCorrect={false} editable={!sending} value={email} onChangeText={setEmail} />
              {(createInvitation.error || deliverInvitation.error) && <Text role="alert" className="text-destructive">
                {t(errorMessageKey(createInvitation.error ?? deliverInvitation.error))}</Text>}
            </Dialog>}
            {active.map((person, index) => {
              const role = t(`settings:profile.roles.${person.role}`);
              const roleChip = <Badge variant="secondary" className="self-center"><Text>{role}</Text></Badge>;
              return (
                <View key={person.userId} className={`flex-row flex-wrap items-center gap-2 ${index > 0 ? 'border-t border-border pt-3' : ''}`}>
                  <UserAvatar path={person.avatarPath} userId={person.userId} name={person.displayName} size={36} presenceSize={8} />
                  <Text className="min-w-24 flex-1" wrapLongWords>{person.displayName}</Text>
                  {owner && person.role !== 'owner' ? (
                    <View className="ml-auto">
                      <ChoiceDropdown size="sm" triggerClassName="border-transparent bg-transparent px-0"
                        label={t('common:orgs.changeRole')} value={person.role} required
                        triggerIcon={<>{roleChip}<ChevronDown size={16} color={palette[scheme].foreground} /></>}
                        options={editableRoles.map((role) => ({ value: role, label: t(`settings:profile.roles.${role}`) }))}
                        onChange={(role) => { if (role && role !== person.role) setRole.mutate({ userId: person.userId, role: role as OrgRole }); }} />
                    </View>
                  ) : roleChip}
                </View>
              );
            })}
            {canApprove ? members.data?.filter((person) => person.status === 'pending').map((person, index) => (
              <View key={person.userId} className={`flex-row flex-wrap items-center gap-2 ${active.length > 0 || index > 0 ? 'border-t border-border pt-3' : ''}`}>
                <UserAvatar path={person.avatarPath} userId={person.userId} name={person.displayName} size={32} presenceSize={8} />
                <Text className="flex-1">{person.displayName === '?' ? t('common:orgs.pending') : person.displayName}</Text>
                <Button size="sm" variant="outline" disabled={decide.isPending} onPress={() => decide.mutate({ userId: person.userId, approve: false })}><Text>{t('common:orgs.reject')}</Text></Button>
                <Button size="sm" disabled={decide.isPending} onPress={() => decide.mutate({ userId: person.userId, approve: true })}><Text>{t('common:orgs.approve')}</Text></Button>
              </View>
            )) : null}
          </Card>
          {!building ? <>
            <Text variant="h3">{t('tribes:title')}</Text>
            {groups.data?.length === 0 ? <Card><Text variant="muted">{t('common:orgs.emptyGroups')}</Text></Card> : null}
            {groups.data?.map((tribe) => <TribeCard key={tribe.id} tribe={tribe} compact />)}
          </> : null}
        </> : null}
        {!building && !owner ? (
          <Button variant="outline" disabled={reported} onPress={() => open('report')}><Text>{t(reported ? 'common:orgs.reported' : 'common:orgs.report')}</Text></Button>
        ) : null}
      </>}
      {!!error && !dialog ? <Text role="alert" className="text-destructive">{t(errorMessageKey(error))}</Text> : null}
      {dialog === 'transfer' ? (
        <Dialog
          title={t('common:orgs.transfer')}
          closeLabel={t('common:actions.close')}
          onClose={() => { if (!action.isPending) setDialog(undefined); }}
          contentClassName="gap-3 p-4"
          footer={<>
            <CancelButton disabled={action.isPending} onPress={() => setDialog(undefined)} />
            <Button variant="destructiveOutline" disabled={!candidates.some((person) => person.userId === successor)}
              loading={action.isPending} onPress={() => void submit()}><Text>{t('common:actions.confirm')}</Text></Button>
          </>}
        >
          <Text variant="muted">{t(candidates.length ? 'common:orgs.transferHelp' : 'common:orgs.noSuccessor')}</Text>
          <View className="gap-2">
            <Text variant="label" nativeID="successor-search-label">{t('common:orgs.searchMembers')}</Text>
            <Input aria-labelledby="successor-search-label" accessibilityLabel={t('common:orgs.searchMembers')}
              autoCapitalize="none" className={fieldFocus} value={successorSearch} onChangeText={setSuccessorSearch} />
          </View>
          <View className="overflow-hidden rounded-lg border border-border">
            <ScrollView nestedScrollEnabled className="h-60" keyboardShouldPersistTaps="handled">
              <View role="radiogroup" aria-label={t('common:orgs.transfer')}>
                {filteredCandidates.map((person) => {
                  const selected = successor === person.userId;
                  return (
                    <Pressable key={person.userId} role="radio" accessibilityState={{ checked: selected }}
                      disabled={action.isPending} onPress={() => setSuccessor(person.userId)}
                      className={`h-12 flex-row items-center gap-3 pl-3 pr-5 active:bg-muted web:hover:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-inset web:focus-visible:ring-ring ${selected ? 'bg-feature' : ''}`}>
                      <UserAvatar path={person.avatarPath} userId={person.userId} name={person.displayName} size={32} presenceSize={8} />
                      <Text numberOfLines={1} className="min-w-0 flex-1">{person.displayName}</Text>
                      <View aria-hidden className={`h-5 w-5 items-center justify-center rounded-full border ${selected ? 'border-primary' : 'border-muted-foreground'}`}>
                        {selected ? <View className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                      </View>
                    </Pressable>
                  );
                })}
                {!filteredCandidates.length ? <Text variant="muted" className="px-3 py-2">{t('common:orgs.noMatchingMembers')}</Text> : null}
              </View>
            </ScrollView>
          </View>
          {action.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(action.error))}</Text> : null}
        </Dialog>
      ) : dialog && dialog !== 'edit' ? (
        <Modal transparent visible onRequestClose={() => setDialog(undefined)}>
          <View className="flex-1 justify-center bg-black/50 p-5" accessibilityViewIsModal>
            <Card className="max-h-[85%] w-full max-w-md self-center">
              <Text variant="h3">{t(`common:orgs.${dialog}`)}</Text>
              <ScrollView className="shrink" contentContainerClassName="gap-3" keyboardShouldPersistTaps="handled">
                {dialog === 'report' ? <Input aria-label={t('common:orgs.reason')} placeholder={t('common:orgs.reason')} value={reason} multiline maxLength={500} onChangeText={setReason} /> : null}
                {action.error || logoError ? <Text role="alert" className="text-destructive">{t(errorMessageKey(action.error ?? logoError))}</Text> : null}
              </ScrollView>
              <View className="flex-row justify-end gap-2">
                <Button variant="outline" disabled={action.isPending || savingLogo} onPress={() => setDialog(undefined)}><Text>{t('common:orgs.cancel')}</Text></Button>
                <Button loading={action.isPending || savingLogo} disabled={dialog === 'report' && !reason.trim()} onPress={() => void submit()}><Text>{t('common:orgs.confirm')}</Text></Button>
              </View>
            </Card>
          </View>
        </Modal>
      ) : null}
    </Screen>
  );
}
