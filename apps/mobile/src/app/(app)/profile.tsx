import { UserAvatar } from '@/components/user-avatar';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { Camera, Check, ChevronRight, Plus, Settings, Shield, Trash2, Wrench } from 'lucide-react-native';

import { Button, Card, Input, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { EmailSignIn } from '@/components/email-sign-in';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { ReadOnlyField } from '@/components/read-only-field';
import { savedAccounts, switchAccount } from '@/lib/accounts';
import { useAuth } from '@/providers/auth-provider';
import { useOffices } from '@/lib/admin';
import { errorMessageKey } from '@/lib/errors';
import { useMemberships, useMyOrg, useSwitchOrg } from '@/lib/org';
import { useSuperowner } from '@/lib/platform';
import { useMyProfile, useUpdateAvatar, useUpdateProfile } from '@/lib/profile';
import { useTheme } from '@/providers/theme-provider';

export default function Profile() {
  const { t } = useTranslation(['settings', 'common', 'errors']);
  const [adding, setAdding] = useState(false);
  const org = useMyOrg();
  const profile = useMyProfile(org.data?.id);
  const memberships = useMemberships();
  const switchOrg = useSwitchOrg();
  const superowner = useSuperowner();
  const activeOrgs = (memberships.data ?? []).filter((m) => m.status === 'active');

  if (adding) return <EmailSignIn onClose={() => setAdding(false)} />;
  if (org.isLoading || profile.isLoading || !profile.data?.profile) return <LoadingScreen />;

  const role = org.data?.role;
  const isModerator = role === 'owner' || role === 'admin' || role === 'moderator';
  const isAdmin = role === 'owner' || role === 'admin';

  return (
    <MainScreen
      title={t('settings:profile.title')}
      back
      compactAction={
        <Accounts
          email={profile.data.email}
          name={profile.data.profile.display_name}
          avatarPath={profile.data.profile.avatar_path}
          onAdd={() => setAdding(true)}
        />
      }
    >
      <ProfileIdentity name={profile.data.profile.display_name} email={profile.data.email} path={profile.data.profile.avatar_path} />
      <ProfileForm
        key={profile.dataUpdatedAt}
        orgId={org.data?.id}
        displayName={profile.data.profile?.display_name ?? ''}
        department={profile.data.membership?.department ?? ''}
        officeId={profile.data.membership?.office_id ?? null}
        organization={org.data ? {
          name: org.data.name,
          role: t(`settings:profile.roles.${org.data.role}`),
        } : undefined}
      />
      {activeOrgs.length > 1 && org.data ? (
        <Card>
          <Text variant="label">{t('settings:profile.organization')}</Text>
          <ChoiceDropdown
            label={t('settings:profile.organization')}
            options={activeOrgs.map((m) => ({ value: m.id, label: m.name }))}
            value={org.data.id}
            onChange={(id) => id && id !== org.data?.id && switchOrg(id)}
            required
          />
        </Card>
      ) : null}
      <Card className="gap-1 p-2 sm:p-2">
        <NavRow href="/(app)/settings" icon={Settings} label={t('settings:profile.settings')} />
        {superowner.data ? <NavRow href="/(app)/platform" icon={Shield} label={t('settings:platform.title')} /> : null}
        {isModerator ? <NavRow href="/(app)/moderation" icon={Shield} label={t('settings:profile.moderation')} /> : null}
        {isAdmin ? <NavRow href="/(app)/admin" icon={Wrench} label={t('settings:profile.admin')} /> : null}
      </Card>
    </MainScreen>
  );
}

function Accounts({ email, name, avatarPath, onAdd }: {
  email: string;
  name: string;
  avatarPath: string | null;
  onAdd: () => void;
}) {
  const { t } = useTranslation('auth');
  const { scheme } = useTheme();
  const { session } = useAuth();
  const [accounts, setAccounts] = useState<Awaited<ReturnType<typeof savedAccounts>>>([]);
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setError(false);
    void savedAccounts().then(
      (saved) => { if (active) setAccounts(saved); },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, []));

  const select = async (id: string, closeMenu: () => void) => {
    if (switching) return;
    setSwitching(id);
    setError(false);
    try {
      await switchAccount(id);
      closeMenu();
    } catch {
      setError(true);
    } finally {
      setSwitching(null);
    }
  };

  return (
    <AnchoredMenu
      menuWidth={320}
      renderTrigger={({ open, onPress }) => (
        <Button
          size="icon"
          variant="outline"
          className="rounded-full"
          aria-label={t('accounts')}
          aria-expanded={open}
          onPress={onPress}
        >
          <UserAvatar userId={session?.user.id ?? ''} path={avatarPath} name={name || email} size={40} presenceSize={10} />
        </Button>
      )}
      renderFooter={(closeMenu) => (
        <Button variant="ghost" disabled={!!switching} onPress={() => {
          closeMenu();
          onAdd();
        }}>
          <Plus size={18} color={palette[scheme].foreground} />
          <Text className="text-center">{t('addAccount')}</Text>
        </Button>
      )}
    >
      {(closeMenu) => (
        <View className="gap-1">
          <View className="min-h-11 flex-row items-center gap-2 rounded-md bg-accent px-3 py-2">
            <View className="min-w-0 flex-1">
              <Text wrapLongWords className="font-semibold">{email}</Text>
              <Text variant="muted">{t('currentAccount')}</Text>
            </View>
            <Check size={18} color={palette[scheme].foreground} />
          </View>
          {accounts.filter(({ id }) => id !== session?.user.id).map(({ id, email: accountEmail }) => (
            <Button key={id} variant="ghost" className="h-auto justify-start px-3 py-2" disabled={!!switching}
              loading={switching === id} onPress={() => void select(id, closeMenu)}>
              <Text wrapLongWords className="min-w-0 flex-1">{accountEmail}</Text>
            </Button>
          ))}
          {error ? <Text role="alert" className="px-3 text-destructive">{t('accountError')}</Text> : null}
        </View>
      )}
    </AnchoredMenu>
  );
}

function ProfileIdentity({ name, email, path }: { name: string; email: string; path: string | null }) {
  const { t } = useTranslation(['settings', 'errors']);
  const { session } = useAuth();
  const { scheme } = useTheme();
  const update = useUpdateAvatar();
  const [pickerError, setPickerError] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const photoBusy = selecting || update.isPending;
  const error = update.error instanceof Error ? update.error.message : '';

  const choosePhoto = async () => {
    update.reset();
    setPickerError(false);
    setSelecting(true);
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!result.canceled && result.assets[0]) update.mutate(result.assets[0]);
    } catch {
      setPickerError(true);
    } finally {
      setSelecting(false);
    }
  };

  return (
    <Card className="gap-4 border-transparent bg-feature p-5 sm:p-6">
      <View className="flex-row flex-wrap items-center gap-6">
        <View className="relative shrink-0">
          <UserAvatar
            userId={session?.user.id ?? ''}
            path={path}
            name={name || email}
            size={112}
            cornerRadius={24}
            presenceSize={0}
            label={t('settings:profile.photo')}
          />
          {path ? (
            <Button
              size="icon"
              variant="ghost"
              className="absolute -right-6 -top-2 rounded-full active:bg-transparent active:opacity-80"
              aria-label={t('settings:profile.removePhoto')}
              disabled={photoBusy}
              onPress={() => {
                setPickerError(false);
                update.mutate(null);
              }}
            >
              <View className="h-8 w-8 items-center justify-center rounded-full border border-destructive bg-card">
                <Trash2 size={15} color={palette[scheme].destructive} />
              </View>
            </Button>
          ) : null}
          <Button
            size="icon"
            variant="ghost"
            className="absolute -bottom-2 -right-6 rounded-full active:bg-transparent active:opacity-80"
            aria-label={t(path ? 'settings:profile.changePhoto' : 'settings:profile.addPhoto')}
            accessibilityState={{ disabled: photoBusy, busy: photoBusy }}
            disabled={photoBusy}
            onPress={() => void choosePhoto()}
          >
            <View className="h-8 w-8 items-center justify-center rounded-full border-2 border-feature bg-primary">
              {photoBusy ? <ActivityIndicator size="small" color={palette[scheme].primaryForeground} /> : (
                <Camera size={16} color={palette[scheme].primaryForeground} />
              )}
            </View>
          </Button>
        </View>
        <View className="min-w-0 flex-1 basis-24 gap-1 self-center">
          <Text variant="h2" className="text-feature-foreground">{name || email}</Text>
          {name ? <Text variant="muted" wrapLongWords>{email}</Text> : null}
        </View>
      </View>
      {pickerError || update.error ? (
        <Text role="alert" className="text-center text-sm text-destructive">
          {error === 'avatar_size' ? t('settings:profile.photoSizeError')
            : error === 'avatar_format' ? t('settings:profile.photoFormatError')
              : t('settings:profile.photoError')}
        </Text>
      ) : null}
    </Card>
  );
}

function NavRow({ href, icon: Icon, label }: { href: '/(app)/settings' | '/(app)/moderation' | '/(app)/admin' | '/(app)/platform'; icon: typeof Settings; label: string }) {
  const { scheme } = useTheme();
  return (
    <Link href={href} asChild>
      <Button variant="ghost" className="h-auto min-h-touch justify-start gap-3 rounded-2xl p-2">
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-feature">
          <Icon size={18} color={palette[scheme].featureForeground} />
        </View>
        <Text className="flex-1" wrapLongWords>{label}</Text>
        <ChevronRight size={18} color={palette[scheme].mutedForeground} />
      </Button>
    </Link>
  );
}

function ProfileForm(props: {
  orgId?: string;
  displayName: string;
  department: string;
  officeId: string | null;
  organization?: { name: string; role: string };
}) {
  const { t } = useTranslation(['settings', 'common', 'errors']);
  const offices = useOffices(props.orgId);
  const update = useUpdateProfile(props.orgId);
  const [displayName, setDisplayName] = useState(props.displayName);
  const [occupation, setOccupation] = useState(props.department);
  const [officeId, setOfficeId] = useState<string | null>(props.officeId);
  const officeLabel = t('settings:profile.office');
  const noOffice = t('settings:profile.noOffice');
  const officeOptions = offices.data ?? [];

  return (
    <Card className="gap-4">
      <View className="gap-3 sm:flex-row">
        <View className="min-w-0 gap-2 sm:flex-1">
          <Text variant="label">{t('settings:profile.displayName')}</Text>
          <Input value={displayName} onChangeText={setDisplayName} maxLength={80} aria-label={t('settings:profile.displayName')} />
        </View>
        <View className="min-w-0 gap-2 sm:flex-1">
          <Text variant="label">{t('settings:profile.occupation')}</Text>
          <Input value={occupation} onChangeText={setOccupation} maxLength={80} aria-label={t('settings:profile.occupation')} />
        </View>
      </View>
      <View className="gap-2">
        <Text variant="label">{officeLabel}</Text>
        <ChoiceDropdown
          label={officeLabel}
          options={officeOptions.length ? [{ value: '', label: noOffice }, ...officeOptions.map(({ id, name }) => ({ value: id, label: name }))] : []}
          value={officeId ?? ''}
          onChange={(value) => setOfficeId(value || null)}
          placeholder={noOffice}
          emptyLabel={t('settings:profile.noOfficesYet')}
          loading={offices.isLoading}
          errorMessage={offices.error ? t(errorMessageKey(offices.error)) : undefined}
          required
        />
      </View>
      {props.organization ? (
        <>
          <ReadOnlyField label={t('settings:profile.role')} value={props.organization.role} />
          <ReadOnlyField label={t('settings:profile.organization')} value={props.organization.name} />
        </>
      ) : null}
      <View className="mt-2 gap-2 border-t border-border pt-4">
        {update.error ? (
          <Text role="alert" className="text-destructive">
            {t(errorMessageKey(update.error))}
          </Text>
        ) : null}
        {update.isSuccess ? <Text variant="muted">{t('common:saved')}</Text> : null}
        <Button className="sm:self-end" disabled={displayName.trim().length < 1} loading={update.isPending} onPress={() => update.mutate({ displayName, department: occupation, officeId })}>
          <Text>{t('common:save')}</Text>
        </Button>
      </View>
    </Card>
  );
}
