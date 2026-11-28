import { useState } from 'react';
import { Link, Redirect, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import * as Linking from 'expo-linking';
import { useTranslation } from 'react-i18next';

import { ChevronRight, Ellipsis, Trash2 } from 'lucide-react-native';

import { Badge, Button, Card, Input, palette, Text } from '@organizer/ui';
import { AdminList } from '@/components/admin-list';
import { AnchoredMenu } from '@/components/anchored-menu';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { ConfirmButton, ConfirmDialog } from '@/components/confirm-button';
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

type Section = 'members' | 'invites' | 'offices' | 'domains' | 'types' | 'plan' | 'audit';
const sections: Section[] = ['members', 'invites', 'offices', 'domains', 'types', 'plan', 'audit'];

function AdminCardTitle({ children }: { children: string }) {
  return <Text variant="h3" className="border-b border-border pb-3">{children}</Text>;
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
  const { scheme } = useTheme();
  const section = sections.find((item) => item === sectionParam);
  const org = useMyOrg();
  const superowner = useSuperowner();

  if (org.isLoading || (organizationId && superowner.isLoading)) return <LoadingScreen />;
  const platformAccess = !!organizationId && superowner.data === true;
  const orgId = organizationId ?? org.data?.id;
  const orgAdmin = org.data?.role === 'owner' || org.data?.role === 'admin';
  if (!orgId || (organizationId ? !platformAccess : !orgAdmin)) return <Redirect href="/(app)/profile" />;
  const isOwner = platformAccess || org.data?.role === 'owner';

  return (
    <Screen
      key={section ?? 'overview'}
      header={
        <SubHeader
          title={section ? t(`settings:admin.sections.${section}`) : t('settings:admin.title')}
          fallback={section
            ? { pathname: '/(app)/admin', params: { organizationId } }
            : platformAccess ? '/platform' : '/profile'}
        />
      }
    >
      {!section ? (
        <View className="gap-3">
          {sections.map((item) => (
            <Link key={item} push href={{ pathname: '/(app)/admin', params: { organizationId, section: item } }} asChild>
              <Button variant="outline" className="h-auto min-h-14 justify-between rounded-lg px-4 py-3">
                <Text wrapLongWords className="flex-1">{t(`settings:admin.sections.${item}`)}</Text>
                <ChevronRight size={20} color={palette[scheme].foreground} />
              </Button>
            </Link>
          ))}
        </View>
      ) : null}
      {section === 'members' ? <Members orgId={orgId} isOwner={isOwner} /> : null}
      {section === 'invites' ? <Invites orgId={orgId} isOwner={isOwner} /> : null}
      {section === 'offices' ? <Offices orgId={orgId} /> : null}
      {section === 'domains' ? <Domains orgId={orgId} /> : null}
      {section === 'types' ? <Types orgId={orgId} /> : null}
      {section === 'plan' ? <Plan orgId={orgId} /> : null}
      {section === 'audit' ? <Audit orgId={orgId} /> : null}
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

function Members({ orgId, isOwner }: { orgId: string; isOwner: boolean }) {
  const { t } = useTranslation(['settings', 'tribes']);
  const { session } = useAuth();
  const members = useAdminMembers(orgId);
  const setRole = useSetMemberRole(orgId);
  const remove = useRemoveMember(orgId);
  const setStatus = useSetMemberStatus(orgId);
  const { scheme } = useTheme();
  const [confirmation, setConfirmation] = useState<{ message?: string; onConfirm: () => void } | null>(null);

  const canManage = (m: AdminMember) => m.userId !== session?.user.id && (isOwner || (m.role !== 'owner' && m.role !== 'admin'));

  return (
    <Card>
      <ErrorText error={setRole.error ?? remove.error ?? setStatus.error} />
      <AdminList>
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
                  menuWidth={260}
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
                        setConfirmation({ onConfirm: () => remove.mutate(m.userId) });
                      }}>
                        <Text wrapLongWords className="text-center">{t('settings:admin.removeMember')}</Text>
                      </Button>
                    </>
                  )}
                >
                  {(closeMenu) => (
                    <View role="radiogroup" aria-label={t('settings:admin.changeRole')}>
                      {roleOptions(isOwner, t).map(({ value, label }) => (
                        <Button
                          key={value}
                          role="radio"
                          aria-checked={value === m.role}
                          variant={value === m.role ? 'secondary' : 'ghost'}
                          className="justify-start"
                          onPress={() => {
                            closeMenu();
                            if (value !== m.role) setRole.mutate({ userId: m.userId, role: value });
                          }}
                        >
                          <Text>{label}</Text>
                        </Button>
                      ))}
                    </View>
                  )}
                </AnchoredMenu>
              ) : null}
            </View>
          </View>
        ))}
      </AdminList>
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
  const [link, setLink] = useState<{ email: string; url: string; token: string } | null>(null);
  const options = roleOptions(isOwner, t, true).filter((o) => o.value !== 'owner');

  return (
    <>
      <Card className="gap-6">
        <AdminCardTitle>{t('settings:admin.newInvite')}</AdminCardTitle>
        <View className="gap-2">
          <Text variant="label">{t('settings:admin.inviteEmail')}</Text>
          <Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" aria-label={t('settings:admin.inviteEmail')} />
        </View>
        <View className="gap-2">
          <Text variant="label">{t('settings:admin.inviteRole')}</Text>
          <ChoiceDropdown label={t('settings:admin.inviteRole')} options={options} value={role} onChange={(v) => setRole(v ?? 'member')} required />
          <ErrorText error={create.error} />
        </View>
        <Button
          disabled={!/^\S+@\S+\.\S+$/.test(email.trim())}
          loading={create.isPending}
          onPress={() =>
            create.mutate(
              { email, role },
              {
                onSuccess: (token) => {
                  setLink({ email: email.trim(), url: Linking.createURL(`invite/${token as string}`), token: token as string });
                  sendEmail.reset();
                  setEmail('');
                },
              },
            )
          }
        >
          <Text>{t('settings:admin.createInvite')}</Text>
        </Button>
        {link ? (
          <View className="gap-1 rounded-lg bg-muted p-3">
            <Text variant="small" wrapLongWords>{t('settings:admin.inviteLink', { email: link.email })}</Text>
            <Text variant="small">{t('settings:admin.inviteLinkExpiry')}</Text>
            <Text selectable wrapLongWords className="text-sm web:[overflow-wrap:anywhere]">
              {link.url}
            </Text>
            {sendEmail.isSuccess ? (
              <Text variant="small">{t('settings:admin.emailSent', { email: link.email })}</Text>
            ) : (
              <Button size="sm" variant="outline" loading={sendEmail.isPending} onPress={() => sendEmail.mutate({ token: link.token, redirectBase: Linking.createURL('') })}>
                <Text>{t('settings:admin.sendEmail')}</Text>
              </Button>
            )}
            <ErrorText error={sendEmail.error} />
          </View>
        ) : null}
      </Card>
      <Card className="gap-5">
        <AdminCardTitle>{t('settings:admin.pendingInvites')}</AdminCardTitle>
        <ErrorText error={revoke.error} />
        <AdminList>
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
        </AdminList>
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
        <AdminCardTitle>{t('settings:admin.newOffice')}</AdminCardTitle>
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
        <AdminCardTitle>{t('settings:admin.officeList')}</AdminCardTitle>
        <ErrorText error={remove.error} />
        <AdminList>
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
        </AdminList>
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
        <AdminCardTitle>{t('settings:admin.newDomain')}</AdminCardTitle>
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
        <AdminCardTitle>{t('settings:admin.domainList')}</AdminCardTitle>
        <ErrorText error={remove.error ?? verify.error} />
        <AdminList>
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
        </AdminList>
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
      <AdminList>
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
      </AdminList>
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
      <AdminList>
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
      </AdminList>
      <Text variant="muted">{t('settings:admin.planHint')}</Text>
    </Card>
  );
}

function Audit({ orgId }: { orgId: string }) {
  const audit = useAuditLog(orgId);
  return (
    <Card>
      <AdminList>
        {(audit.data ?? []).map((a) => (
          <View key={a.id}>
            <Text variant="small">{a.action}</Text>
            <Text variant="muted" className="text-xs">
              {a.actorName} · {formatDateTime(a.created_at)}
            </Text>
          </View>
        ))}
      </AdminList>
    </Card>
  );
}
