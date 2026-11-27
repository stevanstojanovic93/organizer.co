import { UserAvatar } from '@/components/user-avatar';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Link, useFocusEffect } from 'expo-router';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, ChevronRight, Settings, Shield, Wrench } from 'lucide-react-native';

import { Button, Card, Input, palette, Text } from '@organizer/ui';
import { ChoiceChips } from '@/components/choice-chips';
import { EmailSignIn } from '@/components/email-sign-in';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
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
    <MainScreen title={t('settings:profile.title')} back>
      <Accounts onAdd={() => setAdding(true)} />
      <ProfilePhoto name={profile.data.profile.display_name} path={profile.data.profile.avatar_path} />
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
        {superowner.data ? <NavRow href="/(app)/platform" icon={Shield} label={t('settings:platform.title')} /> : null}
        {isModerator ? <NavRow href="/(app)/moderation" icon={Shield} label={t('settings:profile.moderation')} /> : null}
        {isAdmin ? <NavRow href="/(app)/admin" icon={Wrench} label={t('settings:profile.admin')} /> : null}
      </View>
    </MainScreen>
  );
}

function Accounts({ onAdd }: { onAdd: () => void }) {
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

  const select = async (id: string) => {
    if (switching) return;
    setSwitching(id);
    setError(false);
    try {
      await switchAccount(id);
    } catch {
      setError(true);
    } finally {
      setSwitching(null);
    }
  };

  return (
    <Card>
      <Text variant="label">{t('accounts')}</Text>
      {accounts.filter(({ id }) => id !== session?.user.id).map(({ id, email }) => (
        <Button key={id} variant="outline" disabled={!!switching} loading={switching === id} onPress={() => void select(id)}>
          <Text className="min-w-0 flex-1" numberOfLines={1}>{email}</Text>
          <ChevronRight size={18} color={palette[scheme].mutedForeground} />
        </Button>
      ))}
      {error ? <Text role="alert" className="text-destructive">{t('accountError')}</Text> : null}
      <Button variant="outline" disabled={!!switching} onPress={onAdd}>
        <Text>{t('addAccount')}</Text>
      </Button>
    </Card>
  );
}

function ProfilePhoto({ name, path }: { name: string; path: string | null }) {
  const { t } = useTranslation(['settings', 'errors']);
  const { session } = useAuth();
  const update = useUpdateAvatar();
  const [pickerError, setPickerError] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('').toUpperCase();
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
    <Card>
      <View className="flex-row items-center gap-4">
        <UserAvatar userId={session?.user.id ?? ''} path={path} size={72} presenceSize={18} label={t('settings:profile.photo')}
          fallback={<Text className="text-xl font-semibold">{initials}</Text>} />
        <Text variant="label" className="flex-1">{t('settings:profile.photo')}</Text>
      </View>
      <View className="flex-row gap-2">
        <Button className="flex-1" size="sm" variant="outline" loading={selecting || update.isPending} onPress={() => void choosePhoto()}>
          <Text>{t(path ? 'settings:profile.changePhoto' : 'settings:profile.addPhoto')}</Text>
        </Button>
        {path ? (
          <Button className="flex-1" size="sm" variant="ghost" disabled={selecting || update.isPending} onPress={() => {
            setPickerError(false);
            update.mutate(null);
          }}>
            <Text>{t('settings:profile.removePhoto')}</Text>
          </Button>
        ) : null}
      </View>
      {pickerError || update.error ? (
        <Text role="alert" className="text-sm text-destructive">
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
  const [occupation, setOccupation] = useState(props.department);
  const [officeId, setOfficeId] = useState<string | null>(props.officeId);
  const officeTrigger = useRef<ComponentRef<typeof View>>(null);
  const [officeAnchor, setOfficeAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { scheme } = useTheme();
  const officeLabel = t('settings:profile.office');
  const noOffice = t('settings:profile.noOffice');
  const officeOptions = offices.data ?? [];
  const currentOffice = officeOptions.find(({ id }) => id === officeId)?.name ?? noOffice;
  const closeOfficeMenu = () => setOfficeAnchor(null);
  const openOfficeMenu = () => {
    officeTrigger.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) setOfficeAnchor({ x, y, width, height });
    });
  };

  const menuGap = 6;
  const menuMaxHeight = 256;
  const anchorBottom = officeAnchor ? officeAnchor.y + officeAnchor.height : 0;
  const spaceAbove = (officeAnchor?.y ?? 0) - insets.top - menuGap;
  const spaceBelow = windowHeight - anchorBottom - insets.bottom - menuGap;
  const openAbove = spaceBelow < menuMaxHeight && spaceAbove > spaceBelow;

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
        <Text variant="label">{t('settings:profile.occupation')}</Text>
        <Input value={occupation} onChangeText={setOccupation} maxLength={80} aria-label={t('settings:profile.occupation')} />
      </View>
      <View className="gap-2">
        <Text variant="label">{officeLabel}</Text>
        <View ref={officeTrigger} collapsable={false}>
          <Button
            variant="outline"
            className="h-auto min-h-11 justify-between py-2"
            aria-label={`${officeLabel}: ${currentOffice}`}
            aria-expanded={!!officeAnchor}
            onPress={openOfficeMenu}
          >
            <Text wrapLongWords className="flex-1">{currentOffice}</Text>
            <ChevronDown size={18} color={palette[scheme].foreground} />
          </Button>
        </View>
        {officeAnchor ? (
          <Modal visible transparent statusBarTranslucent onRequestClose={closeOfficeMenu}>
            <View className="flex-1" accessibilityViewIsModal>
              <Pressable
                accessible={false}
                importantForAccessibility="no"
                tabIndex={-1}
                className="absolute inset-0"
                onPress={closeOfficeMenu}
              />
              <ScrollView
                className="absolute rounded-lg border border-border bg-card shadow-lg"
                contentContainerClassName="p-1"
                style={{
                  left: officeAnchor.x,
                  width: officeAnchor.width,
                  maxHeight: Math.min(menuMaxHeight, Math.max(0, openAbove ? spaceAbove : spaceBelow)),
                  ...(openAbove
                    ? { bottom: windowHeight - officeAnchor.y + menuGap }
                    : { top: anchorBottom + menuGap }),
                }}
              >
                {offices.isLoading ? (
                  <Text variant="muted" className="px-3 py-2">{t('common:states.loading')}</Text>
                ) : offices.error ? (
                  <Text role="alert" className="px-3 py-2 text-destructive">{t(errorMessageKey(offices.error))}</Text>
                ) : officeOptions.length ? (
                  <View role="radiogroup" aria-label={officeLabel}>
                    {[{ id: null, name: noOffice }, ...officeOptions].map(({ id, name }) => (
                      <Pressable
                        key={id ?? ''}
                        role="radio"
                        aria-checked={officeId === id}
                        className="min-h-11 flex-row items-center gap-2 rounded-md px-3 py-2 active:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring"
                        onPress={() => {
                          setOfficeId(id);
                          closeOfficeMenu();
                        }}
                      >
                        <Text wrapLongWords className="flex-1">{name}</Text>
                        {officeId === id ? <Check size={18} color={palette[scheme].foreground} /> : null}
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text variant="muted" className="px-3 py-2">{t('settings:profile.noOfficesYet')}</Text>
                )}
              </ScrollView>
            </View>
          </Modal>
        ) : null}
      </View>
      {update.error ? (
        <Text role="alert" className="text-destructive">
          {t(errorMessageKey(update.error))}
        </Text>
      ) : null}
      {update.isSuccess ? <Text variant="muted">{t('common:saved')}</Text> : null}
      <Button disabled={displayName.trim().length < 1} loading={update.isPending} onPress={() => update.mutate({ displayName, department: occupation, officeId })}>
        <Text>{t('common:save')}</Text>
      </Button>
    </Card>
  );
}
