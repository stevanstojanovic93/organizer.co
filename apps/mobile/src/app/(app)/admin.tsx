import { buildingOrgId } from '@/lib/building';
import { useState } from 'react';
import { studioRemovalDetails, useStudio, type Client, type Studio } from '@/lib/studio';
import { supabase } from '@/lib/supabase';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import * as Linking from 'expo-linking';
import { useTranslation } from 'react-i18next';

import { Building2, Check, ClipboardList, CreditCard, Ellipsis, Globe, LayoutGrid, MailPlus, ReceiptText, Settings, Trash2, Users } from 'lucide-react-native';

import { Badge, Button, Card, CardRows, CardTitle, Input, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { CoverPicker } from '@/components/cover-image';
import { coverPath, type CoverInput } from '@/lib/cover-images';
import { useOrganizations } from '@/lib/organizations';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { ConfirmButton, ConfirmDialog } from '@/components/confirm-button';
import { NavigationCard, NavigationRow } from '@/components/navigation-card';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import {
  useAddDomain,
  useAddOffice,
  useAdminMembers,
  useAuditLog,
  useCreateInvitation,
  useDecideActivityType,
  useDeleteDomain,
  useDeleteInvitation,
  useDeleteOffice,
  useDomains,
  useInvitations,
  useOffices,
  usePendingActivityTypes,
  usePlan,
  useRemoveMember,
  useSendInviteEmail,
  useSetMemberRole,
  useSetMemberStatus,
  useVerifyDomain,
  type AdminMember,
  type OrgRole,
} from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useMyOrg } from '@/lib/org';
import { useSuperowner } from '@/lib/platform';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';

const sectionIcons = {
  members: Users,
  invites: MailPlus,
  offices: Building2,
  domains: Globe,
  types: LayoutGrid,
  plan: CreditCard,
  audit: ClipboardList,
  generateBills: ReceiptText,
  studio: Settings,
};
const sections = Object.keys(sectionIcons) as (keyof typeof sectionIcons)[];

function StudioSettings({ orgId, studio }: {
  orgId: string;
  studio: Studio;
}) {
  const { t } = useTranslation('settings');
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const organizations = useOrganizations();
  const organization = organizations.data?.find(({ id }) => id === orgId);
  const [draft, setDraft] = useState<CoverInput>();
  const image = draft === undefined ? organization?.logo_path ?? null : draft;
  const [capacity, setCapacity] = useState(String(studio.capacity));
  const [reminder, setReminder] = useState(studio.reminder_minutes ?? 30);
  const [discount, setDiscount] = useState(studio.discount);
  const save = useMutation({
    mutationFn: async () => {
      if (!session) throw new Error('Studio settings unavailable');
      const imageChanged = draft !== undefined && draft !== organization?.logo_path;
      const logo = imageChanged ? await coverPath(draft, session.user.id) : undefined;
      if (logo !== undefined) setDraft(logo);
      const { error } = await supabase.rpc('save_studio_settings', {
        p_org: orgId,
        p_args: { capacity: Number(capacity), discount, reminder_minutes: reminder, ...(logo !== undefined ? { logo_path: logo } : {}) },
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      setDraft(undefined);
    },
  });
  const validCapacity = /^\d+$/.test(capacity) && Number(capacity) >= 1 && Number(capacity) <= 100;

  return (
    <Card>
      <CardTitle divided>{t('studio.settings')}</CardTitle>
      <View className="gap-2">
        <Text variant="label">{t('studio.image')}</Text>
        {organizations.isPending ? <LoadingScreen /> : organization ? (
          <CoverPicker value={image} disabled={save.isPending} onChange={(value) => {
            setDraft(value);
            save.reset();
          }} />
        ) : <Text role="alert" className="text-destructive">{t('studio.failed')}</Text>}
      </View>
      <View className="gap-2">
        <Text variant="label">{t('studio.capacity')}</Text>
        <Input aria-label={t('studio.capacity')} editable={!save.isPending} keyboardType="number-pad" value={capacity}
          onChangeText={(value) => { setCapacity(value); save.reset(); }} />
      </View>
      <View className="gap-2">
        <Text variant="label">{t('studio.discount')}</Text>
        <ChoiceDropdown required label={t('studio.discount')} value={discount}
          options={[0, 10, 15].map((value) => ({ value, label: `${value}%` }))}
          onChange={(value) => { setDiscount(value ?? 0); save.reset(); }} />
      </View>
      <View className="gap-2">
        <Text variant="label">{t('studio.reminderLead')}</Text>
        <ChoiceDropdown required label={t('studio.reminderLead')} value={reminder}
          options={[5, 10, 15, 30, 60, 120].map(value => ({ value, label: `${value} min` }))}
          onChange={value => { setReminder(value ?? 30); save.reset(); }} />
      </View>
      {save.isError ? <Text role="alert" className="text-destructive">{t('studio.failed')}</Text> : null}
      {save.isSuccess ? <Text role="status">{t('studio.saved')}</Text> : null}
      <Button disabled={!validCapacity || !session} loading={save.isPending} onPress={() => save.mutate()}>
        <Text>{t('studio.save')}</Text>
      </Button>
    </Card>
  );
}

function ErrorText({ error }: { error: unknown }) {
  const { t } = useTranslation(['errors']);
  if (!error) return null;
  return (
    <Text role="alert" className="text-destructive">
      {t(errorMessageKey(error))}
    </Text>
  );
}

export default function Admin() {
  const { t } = useTranslation(['settings']);
  const { organizationId, section: sectionParam } = useLocalSearchParams<{ organizationId?: string; section?: string }>();
  const org = useMyOrg();
  const building = (organizationId ?? org.data?.id) === buildingOrgId;
  const availableSections = sections.filter((item) =>
    building ? !['offices', 'domains', 'types'].includes(item) : item !== 'generateBills',
  );
  const section = availableSections.find((item) => item === sectionParam);
  const superowner = useSuperowner();
  const studio = useStudio(!organizationId && org.data?.role === 'owner' ? org.data.id : undefined);
  const canManageStudio = studio.data?.manager === true;

  if (org.isLoading || (organizationId && superowner.isLoading)) return <LoadingScreen />;
  const platformAccess = !!organizationId && superowner.data === true;
  const orgId = organizationId ?? org.data?.id;
  const orgAdmin = org.data?.role === 'owner' || org.data?.role === 'admin';
  if (!orgId || (organizationId ? !platformAccess : !orgAdmin)) return <Redirect href="/(app)/profile" />;
  const isOwner = platformAccess || org.data?.role === 'owner';

  if (section === 'studio' && studio.isLoading) return <LoadingScreen />;
  if (section === 'studio' && !canManageStudio) return <Redirect href="/(app)/admin" />;

  return (
    <Screen
      key={section ?? 'overview'}
      header={
        <SubHeader
          title={section ? t(section === 'studio' ? 'settings:studio.settings' : `settings:admin.sections.${section}`) : t('settings:admin.title')}
          fallback={section
            ? { pathname: '/(app)/admin', params: { organizationId } }
            : platformAccess ? '/platform' : '/profile'}
        />
      }
    >
      {!section ? (
        <NavigationCard>
          {availableSections.filter((item) => item !== 'plan' && (item !== 'studio' || canManageStudio)).map((item) => (
            <NavigationRow
              key={item}
              push
              href={{ pathname: '/(app)/admin', params: { organizationId, section: item } }}
              icon={sectionIcons[item]}
              label={t(item === 'studio' ? 'settings:studio.settings' : `settings:admin.sections.${item}`)}
            />
          ))}
        </NavigationCard>
      ) : null}
      {section === 'studio' && studio.data ? (
        <StudioSettings key={orgId} orgId={orgId} studio={studio.data} />
      ) : null}
      {section === 'members' ? <Members orgId={orgId} isOwner={isOwner} studioQuery={studio} /> : null}
      {section === 'invites' ? <Invites orgId={orgId} isOwner={isOwner} /> : null}
      {section === 'offices' ? <Offices orgId={orgId} /> : null}
      {section === 'domains' ? <Domains orgId={orgId} /> : null}
      {section === 'types' ? <Types orgId={orgId} /> : null}
      {section === 'plan' ? <Plan orgId={orgId} /> : null}
      {section === 'audit' ? <Audit orgId={orgId} /> : null}
      {section === 'generateBills' ? (
        <Card>
          <Text variant="muted">{t('settings:admin.billGenerationUnavailable')}</Text>
        </Card>
      ) : null}
    </Screen>
  );
}

function roleOptions(isOwner: boolean, t: (k: string) => string, forInvitation = false) {
  const roles: OrgRole[] = isOwner
    ? ['owner', 'admin', 'moderator', 'member', 'guest']
    : forInvitation
      ? ['admin', 'moderator', 'member', 'guest']
      : ['moderator', 'member', 'guest'];
  return roles.map((r) => ({ value: r, label: t(`settings:profile.roles.${r}`) }));
}

function Members({ orgId, isOwner, studioQuery }: { orgId: string; isOwner: boolean; studioQuery: ReturnType<typeof useStudio> }) {
  const { t } = useTranslation(['settings', 'tribes']);
  const { session } = useAuth();
  const members = useAdminMembers(orgId);
  const setRole = useSetMemberRole(orgId);
  const remove = useRemoveMember(orgId);
  const setStatus = useSetMemberStatus(orgId);
  const { scheme } = useTheme();
  const [confirmation, setConfirmation] = useState<{ message?: string; onConfirm: () => void } | null>(null);

  const cache = useQueryClient();
  const studio = studioQuery.data?.manager ? studioQuery.data : undefined;
  const clients = studio?.clients.filter((client) => !client.archived) ?? [];
  const removeStudio = useMutation({
    mutationFn: async ({ id, confirmed }: { id: string; confirmed: boolean }) => {
      const { error } = await supabase.rpc('studio_member_action', {
        p_org: orgId, p_client: id, p_action: confirmed ? 'delete_confirmed' : 'delete',
      });
      if (error) throw error;
    },
    onSettled: () => {
      for (const key of ['studio', 'admin-members', 'org-members', 'invitations']) {
        void cache.invalidateQueries({ queryKey: [key, orgId] });
      }
    },
  });
  function confirmStudioRemoval(client: Client) {
    if (!studio) return;
    const { upcoming, paid } = studioRemovalDetails(studio, client.id);
    setConfirmation({
      message: [
        t('settings:studio.confirmDeleteMember'),
        upcoming ? t('settings:studio.removalBooked', { count: upcoming }) : '',
        ...paid.map((pack) => t('settings:studio.removalPaid', pack)),
      ].filter(Boolean).join('\n'),
      onConfirm: () => removeStudio.mutate({ id: client.id, confirmed: !!(upcoming || paid.length) }, {
        onError: (error) => {
          if ((error as { message?: string }).message === 'studio member has upcoming sessions') {
            void studioQuery.refetch();
          }
        },
      }),
    });
  }
  if (studioQuery.isLoading || members.isLoading) return <LoadingScreen />;

  const canManage = (m: AdminMember) => m.userId !== session?.user.id && (isOwner || (m.role !== 'owner' && m.role !== 'admin'));

  return (
    <Card>
      <ErrorText error={setRole.error ?? remove.error ?? setStatus.error ?? removeStudio.error ?? studioQuery.error} />
      <CardRows>
        {(members.data ?? []).map((m) => (
          <View key={m.userId} className="gap-2">
            <View className="flex-row flex-wrap items-center gap-2">
              <View className="flex-1">
                <Text wrapLongWords>{m.displayName}</Text>
                {m.department ? <Text variant="muted">{m.department}</Text> : null}
              </View>
              <Badge className="self-center" variant="secondary">
                <Text>{t(`settings:profile.roles.${m.role}`)}</Text>
              </Badge>
              {m.status !== 'active' ? (
                <Badge className="self-center" variant="outline">
                  <Text>{t(`settings:admin.${m.status}`)}</Text>
                </Badge>
              ) : null}
              {canManage(m) ? (
                <AnchoredMenu
                  sectionTitle={t('settings:admin.changeRole')}
                  fitContent
                  alignEnd
                  maxHeight={400}
                  renderTrigger={({ open, onPress }) => (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t('tribes:memberActions', { name: m.displayName })}
                      aria-expanded={open}
                      onPress={onPress}
                    >
                      <Ellipsis size={20} color={palette[scheme].foreground} />
                    </Button>
                  )}
                  renderFooter={(closeMenu) => (
                    <>
                      {m.status === 'active' ? (
                        <Button variant="destructiveOutline" onPress={() => {
                          closeMenu();
                          setConfirmation({
                            message: t('settings:admin.suspendHint'),
                            onConfirm: () => setStatus.mutate({ userId: m.userId, status: 'suspended' }),
                          });
                        }}>
                          <Text>{t('settings:admin.suspend')}</Text>
                        </Button>
                      ) : null}
                      {m.status === 'suspended' ? (
                        <Button variant="outline" onPress={() => {
                          closeMenu();
                          setStatus.mutate({ userId: m.userId, status: 'active' });
                        }}>
                          <Text>{t('settings:admin.restore')}</Text>
                        </Button>
                      ) : null}
                      <Button variant="destructiveOutline" onPress={() => {
                        closeMenu();
                        const client = clients.find((item) => item.account_id === m.userId);
                        if (client) confirmStudioRemoval(client);
                        else setConfirmation({ onConfirm: () => remove.mutate(m.userId) });
                      }}>
                        <Text wrapLongWords className="text-center">{t('settings:admin.removeMember')}</Text>
                      </Button>
                    </>
                  )}
                >
                  {(closeMenu) => (
                    <View role="radiogroup" aria-label={t('settings:admin.changeRole')}>
                      <CardRows className="gap-0">
                        {roleOptions(isOwner, t).map(({ value, label }) => (
                          <Button
                            key={value}
                            role="radio"
                            aria-checked={value === m.role}
                            variant={value === m.role ? 'secondary' : 'ghost'}
                            className={value === m.role ? "justify-start rounded-none bg-feature" : "justify-start rounded-none"}
                            onPress={() => {
                              closeMenu();
                              if (value !== m.role) setRole.mutate({ userId: m.userId, role: value });
                            }}
                          >
                            {value === m.role ? (
                              <Check size={18} color={palette[scheme].foreground} aria-hidden />
                            ) : <View className="w-[18px]" />}
                            <Text>{label}</Text>
                          </Button>
                        ))}
                      </CardRows>
                    </View>
                  )}
                </AnchoredMenu>
              ) : null}
            </View>
          </View>
        ))}
        {clients.filter((client) => !members.data?.some((member) => member.userId === client.account_id)).map((client) => (
          <View key={client.id} className="flex-row items-center gap-2">
            <View className="min-w-0 flex-1">
              <Text wrapLongWords>{client.name}</Text>
              {client.account_deleted && <Text variant="muted">{t('settings:studio.accountInactive')}</Text>}
            </View>
            <Badge variant="secondary"><Text>{t('settings:studio.studioClient')}</Text></Badge>
            <Button size="icon" variant="destructiveOutline" disabled={removeStudio.isPending}
              aria-label={t('settings:admin.removeMember')} onPress={() => confirmStudioRemoval(client)}>
              <Trash2 size={18} color={palette[scheme].destructive} />
            </Button>
          </View>
        ))}
      </CardRows>
      {confirmation ? (
        <ConfirmDialog
          message={confirmation.message}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => {
            setConfirmation(null);
            confirmation.onConfirm();
          }}
        />
      ) : null}
    </Card>
  );
}

function Invites({ orgId, isOwner }: { orgId: string; isOwner: boolean }) {
  const { t } = useTranslation(['settings']);
  const invitations = useInvitations(orgId);
  const create = useCreateInvitation(orgId);
  const revoke = useDeleteInvitation(orgId);
  const sendEmail = useSendInviteEmail();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgRole>('member');
  const [pendingInvite, setPendingInvite] = useState<{ email: string; role: OrgRole; token: string } | null>(null);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const sending = create.isPending || sendEmail.isPending;
  const options = roleOptions(isOwner, t, true).filter((o) => o.value !== 'owner');

  const sendInvitation = () => {
    const recipient = email.trim();
    setSentEmail(null);
    sendEmail.reset();

    const deliver = (token: string) => {
      sendEmail.mutate({ token, redirectBase: Linking.createURL('') }, {
        onSuccess: () => {
          setPendingInvite(null);
          setSentEmail(recipient);
          setEmail('');
        },
      });
    };

    if (pendingInvite?.email === recipient && pendingInvite.role === role) {
      deliver(pendingInvite.token);
      return;
    }

    create.mutate({ email: recipient, role }, {
      onSuccess: (token) => {
        setPendingInvite({ email: recipient, role, token });
        deliver(token);
      },
    });
  };

  return (
    <>
      <Card className="gap-6">
        <CardTitle divided className="text-xl">{t('settings:admin.newInvite')}</CardTitle>
        <View className="gap-2">
          <Text variant="label">{t('settings:admin.inviteEmail')}</Text>
          <Input editable={!sending} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" aria-label={t('settings:admin.inviteEmail')} />
        </View>
        <View className="gap-2">
          <Text variant="label">{t('settings:admin.inviteRole')}</Text>
          <ChoiceDropdown label={t('settings:admin.inviteRole')} options={options} value={role} onChange={(v) => {
            if (!sending) setRole(v ?? 'member');
          }} required />
        </View>
        <Button
          disabled={!/^\S+@\S+\.\S+$/.test(email.trim())}
          loading={sending}
          onPress={sendInvitation}
        >
          <Text>{t('settings:admin.createInvite')}</Text>
        </Button>
        <ErrorText error={sendEmail.error ?? create.error} />
        {sentEmail ? (
          <Text variant="small" accessibilityLiveRegion="polite">{t('settings:admin.emailSent', { email: sentEmail })}</Text>
        ) : null}
      </Card>
      <Card className="gap-5">
        <CardTitle divided className="text-xl">{t('settings:admin.pendingInvites')}</CardTitle>
        <ErrorText error={revoke.error} />
        <CardRows>
          {(invitations.data ?? []).map((i) => (
            <View key={i.id} className="flex-row items-center gap-2">
              <View className="flex-1">
                <Text>{i.email}</Text>
                <Text variant="muted">
                  {t(`settings:profile.roles.${i.role}`)} · {t('settings:admin.expires', { date: formatDateTime(i.expires_at) })}
                </Text>
              </View>
              <Button size="sm" variant="ghost" onPress={() => revoke.mutate(i.id)}>
                <Text>{t('settings:admin.revoke')}</Text>
              </Button>
            </View>
          ))}
        </CardRows>
      </Card>
    </>
  );
}

function Offices({ orgId }: { orgId: string }) {
  const { t } = useTranslation(['settings', 'common']);
  const { scheme } = useTheme();
  const offices = useOffices(orgId);
  const add = useAddOffice(orgId);
  const remove = useDeleteOffice(orgId);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');

  return (
    <>
      <Card className="gap-6">
        <CardTitle divided className="text-xl">{t('settings:admin.newOffice')}</CardTitle>
        <ErrorText error={add.error} />
        <View className="flex-row flex-wrap gap-6">
          <Input className="min-w-0 max-w-full grow basis-44" value={name} onChangeText={setName} placeholder={t('settings:admin.officeName')} aria-label={t('settings:admin.officeName')} />
          <Input className="min-w-0 max-w-full grow basis-40" value={city} onChangeText={setCity} placeholder={t('settings:admin.city')} aria-label={t('settings:admin.city')} />
        </View>
        <Button
          disabled={!name.trim()}
          loading={add.isPending}
          onPress={() =>
            add.mutate(
              { name, city },
              {
                onSuccess: () => {
                  setName('');
                  setCity('');
                },
              },
            )
          }
        >
          <Text>{t('settings:admin.addOffice')}</Text>
        </Button>
      </Card>
      <Card className="gap-5">
        <CardTitle divided className="text-xl">{t('settings:admin.officeList')}</CardTitle>
        <ErrorText error={remove.error} />
        <CardRows>
          {(offices.data ?? []).map((o) => (
            <View key={o.id} className="flex-row items-center gap-2">
              <Text className="flex-1" wrapLongWords>
                {o.name}
                {o.city ? ` · ${o.city}` : ''}
              </Text>
              <ConfirmButton triggerIconLabel={t('common:actions.delete')} onConfirm={() => remove.mutate(o.id)}>
                <Trash2 size={18} color={palette[scheme].destructive} />
              </ConfirmButton>
            </View>
          ))}
        </CardRows>
      </Card>
    </>
  );
}

function Domains({ orgId }: { orgId: string }) {
  const { t } = useTranslation(['settings', 'common']);
  const { scheme } = useTheme();
  const domains = useDomains(orgId);
  const add = useAddDomain(orgId);
  const remove = useDeleteDomain(orgId);
  const verify = useVerifyDomain(orgId);
  const [domain, setDomain] = useState('');

  return (
    <>
      <Card className="gap-6">
        <CardTitle divided className="text-xl">{t('settings:admin.newDomain')}</CardTitle>
        <ErrorText error={add.error} />
        <Input value={domain} onChangeText={setDomain} autoCapitalize="none" placeholder={t('settings:admin.domain')} aria-label={t('settings:admin.domain')} />
        <Button
          disabled={!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain.trim())}
          loading={add.isPending}
          onPress={() => add.mutate(domain, { onSuccess: () => setDomain('') })}
        >
          <Text>{t('settings:admin.addDomain')}</Text>
        </Button>
      </Card>
      <Card className="gap-5">
        <CardTitle divided className="text-xl">{t('settings:admin.domainList')}</CardTitle>
        <ErrorText error={remove.error ?? verify.error} />
        <CardRows>
          {(domains.data ?? []).map((d) => (
            <View key={d.id} className="gap-2">
              <View className="flex-row flex-wrap items-center gap-2">
                <Text className="min-w-0 flex-1" wrapLongWords>{d.domain}</Text>
                <Badge className="self-center" variant={d.verified_at ? 'default' : 'outline'}>
                  <Text>{d.verified_at ? t('settings:admin.verified') : t('settings:admin.unverified')}</Text>
                </Badge>
                <ConfirmButton triggerIconLabel={t('common:actions.delete')} onConfirm={() => remove.mutate(d.id)}>
                  <Trash2 size={18} color={palette[scheme].destructive} />
                </ConfirmButton>
              </View>
              {!d.verified_at ? (
                <>
                  <Text variant="muted" selectable>
                    {t('settings:admin.dnsHint', { record: `organizer-verification=${d.verification_token}` })}
                  </Text>
                  <Button size="sm" variant="outline" loading={verify.isPending} onPress={() => verify.mutate(d.id)}>
                    <Text>{t('settings:admin.verify')}</Text>
                  </Button>
                </>
              ) : null}
            </View>
          ))}
        </CardRows>
      </Card>
    </>
  );
}

function Types({ orgId }: { orgId: string }) {
  const { t } = useTranslation(['settings', 'tribes']);
  const types = usePendingActivityTypes(orgId);
  const decide = useDecideActivityType(orgId);
  return (
    <Card>
      <ErrorText error={decide.error} />
      {types.data?.length === 0 ? <Text variant="muted">{t('settings:admin.noPendingTypes')}</Text> : null}
      <CardRows>
        {(types.data ?? []).map((x) => (
          <View key={x.id} className="flex-row items-center gap-2">
            <View className="flex-1">
              <Text wrapLongWords>{x.name}</Text>
              <Text variant="muted" wrapLongWords>{t('settings:admin.proposedBy', { name: x.proposer })}</Text>
            </View>
            <Button size="sm" onPress={() => decide.mutate({ id: x.id, approve: true })}>
              <Text>{t('tribes:accept')}</Text>
            </Button>
            <Button size="sm" variant="outline" onPress={() => decide.mutate({ id: x.id, approve: false })}>
              <Text>{t('tribes:decline')}</Text>
            </Button>
          </View>
        ))}
      </CardRows>
    </Card>
  );
}

function Plan({ orgId }: { orgId: string }) {
  const { t } = useTranslation(['settings', 'plans']);
  const plan = usePlan(orgId);
  const current = plan.data?.subscription?.plan_key ?? 'free';
  return (
    <Card>
      <Text>{t('settings:admin.planCurrent', { plan: t(`plans:${current}.name`, { defaultValue: current }) })}</Text>
      <CardRows>
        {(plan.data?.plans ?? []).map((p) => (
          <View key={p.key} className="gap-1">
            <View className="flex-row items-center gap-2">
              <Text variant="small" className="flex-1">
                {t(`plans:${p.key}.name`, { defaultValue: p.key })}
              </Text>
              {p.key === current ? (
                <Badge className="self-center">
                  <Text>{t('settings:admin.planActive')}</Text>
                </Badge>
              ) : !p.is_active ? (
                <Badge className="self-center" variant="outline">
                  <Text>{t('settings:admin.planSoon')}</Text>
                </Badge>
              ) : null}
            </View>
            <Text variant="muted">{p.features.map((f) => t(`settings:admin.features.${f}`, { defaultValue: f })).join(' · ')}</Text>
          </View>
        ))}
      </CardRows>
      <Text variant="muted">{t('settings:admin.planHint')}</Text>
    </Card>
  );
}

function Audit({ orgId }: { orgId: string }) {
  const audit = useAuditLog(orgId);
  return (
    <Card>
      <CardRows>
        {(audit.data ?? []).map((a) => (
          <View key={a.id}>
            <Text variant="small">{a.action}</Text>
            <Text variant="muted" className="text-xs">
              {a.actorName} · {formatDateTime(a.created_at)}
            </Text>
          </View>
        ))}
      </CardRows>
    </Card>
  );
}
