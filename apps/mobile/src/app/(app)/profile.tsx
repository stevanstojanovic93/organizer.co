import {
  buildingOrgId, type BuildingResidentProfile, useBuildingResidentProfile, useSaveBuildingResidentProfile,
} from '@/lib/building';
import { useStudio } from '@/lib/studio';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { useOrganizations } from '@/lib/organizations';
import { headerAvatarSize, UserAvatar } from '@/components/user-avatar';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { Camera, Check, CreditCard, DoorOpen, Droplet, Flame, Plus, Banknote, Ruler, Settings, Shield, SquareParking, Trash2, User, Wrench, Zap } from 'lucide-react-native';

import { Button, Card, CardRows, Input, palette, Text } from '@organizer/ui';
import { NavigationCard, NavigationRow } from '@/components/navigation-card';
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
  const { oauthError } = useLocalSearchParams<{ oauthError?: string }>();
  const [adding, setAdding] = useState(oauthError === '1');
  const org = useMyOrg();
  const profile = useMyProfile(org.data?.id);
  const building = org.data?.id === buildingOrgId;
  const resident = useBuildingResidentProfile(building);
  const studio = useStudio(building ? undefined : org.data?.id);
  const memberships = useMemberships();
  const switchOrg = useSwitchOrg();
  const superowner = useSuperowner();
  const directory = useOrganizations();
  const activeOrgs = (memberships.data ?? []).filter((m) => m.status === 'active');

  if (adding && !org.isLoading && !building) return <EmailSignIn onClose={() => setAdding(false)} />;
  if (org.isLoading || profile.isLoading || (building && resident.isPending) || !profile.data?.profile) return <LoadingScreen />;

  const role = org.data?.role;
  const isModerator = role === 'owner' || role === 'admin' || role === 'moderator';
  const isAdmin = role === 'owner' || role === 'admin';

  return (
    <MainScreen
      title={t('settings:profile.title')}
      back
      compactAction={!building ? (
        <Accounts
          email={profile.data.email}
          name={profile.data.profile.display_name}
          avatarPath={profile.data.profile.avatar_path}
          onAdd={() => setAdding(true)}
        />
      ) : undefined}
    >
      <ProfileIdentity name={profile.data.profile.display_name} email={profile.data.email} path={profile.data.profile.avatar_path} />
      {building ? resident.data ? (
        <ResidentProfileForm
          key={JSON.stringify([profile.data.profile.display_name, resident.data])}
          displayName={profile.data.profile.display_name}
          details={resident.data}
        />
      ) : (
        <Card><Text role="alert" className="text-destructive">{t(errorMessageKey(resident.error))}</Text></Card>
      ) : <ProfileForm
        key={`${org.data?.id}:${profile.dataUpdatedAt}`}
        orgId={org.data?.id}
        hideOffice={studio.isLoading || !!studio.data}
        displayName={profile.data.profile?.display_name ?? ''}
        department={profile.data.membership?.department ?? ''}
        officeId={profile.data.membership?.office_id ?? null}
        organization={org.data ? {
          name: org.data.name,
          role: t(`settings:profile.roles.${org.data.role}`),
        } : undefined}
      />}
      {!building && activeOrgs.length > 0 && org.data ? (
        <Card>
          <Text variant="label">{t('settings:profile.organization')}</Text>
          {activeOrgs.map((membership) => (
            <Pressable key={membership.id} role="radio" accessibilityState={{ checked: membership.id === org.data?.id }}
              onPress={() => switchOrg(membership.id)} className="min-h-touch flex-row items-center gap-3 rounded-lg border border-border py-2 pl-2 pr-5 active:bg-muted">
              <SubjectThumbnail kind="organization" coverPath={directory.data?.find((item) => item.id === membership.id)?.logo_path} />
              <Text className="flex-1">{membership.name}</Text>
              <Text aria-hidden>{membership.id === org.data?.id ? '◉' : '○'}</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      {building ? (
        <NavigationCard title={t('common:building.myThings')}>
          <NavigationRow href="/building/bills" icon={Banknote} label={t('common:building.myBills')} />
          <NavigationRow href={{ pathname: '/building/consumption/[utility]', params: { utility: 'electricity' } }}
            icon={Zap} label={t('common:building.consumption.electricity')} />
          <NavigationRow href={{ pathname: '/building/consumption/[utility]', params: { utility: 'water' } }}
            icon={Droplet} label={t('common:building.consumption.water')} />
          <NavigationRow href={{ pathname: '/building/consumption/[utility]', params: { utility: 'gas' } }}
            icon={Flame} label={t('common:building.consumption.gas')} />
        </NavigationCard>
      ) : null}
      <NavigationCard>
        <NavigationRow href="/(app)/settings" icon={Settings} label={t('settings:profile.settings')} />
        {building && isAdmin ? <NavigationRow href="/building/settings" icon={Wrench} label={t('common:building.settings')} /> : null}
        {superowner.data ? <NavigationRow href="/(app)/platform" icon={Shield} label={t('settings:platform.title')} /> : null}
        {isModerator && !building ? <NavigationRow href="/(app)/moderation" icon={Shield} label={t('settings:profile.moderation')} /> : null}
        {studio.data && !studio.data.manager ? (
          <NavigationRow href={{ pathname: '/studio', params: { section: 'members' } }} icon={CreditCard} label={t('settings:studio.paymentHistory')} />
        ) : null}
        {isAdmin ? <NavigationRow href="/(app)/admin" icon={Wrench} label={t('settings:profile.admin')} /> : null}
      </NavigationCard>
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
        <Pressable
          role="button"
          className="rounded-full active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
          aria-label={t('accounts')}
          aria-expanded={open}
          onPress={onPress}
        >
          <UserAvatar userId={session?.user.id ?? ''} path={avatarPath} name={name || email} size={headerAvatarSize} presenceSize={10} />
        </Pressable>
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
        <View>
          <CardRows className="gap-0">
            <View className="min-h-11 flex-row items-center gap-2 bg-feature px-3 py-2">
              <View className="min-w-0 flex-1">
                <Text wrapLongWords className="font-semibold">{email}</Text>
                <Text variant="muted">{t('currentAccount')}</Text>
              </View>
              <Check size={18} color={palette[scheme].foreground} />
            </View>
            {accounts.filter(({ id }) => id !== session?.user.id).map(({ id, email: accountEmail }) => (
              <Button key={id} variant="ghost" className="h-auto justify-start rounded-none px-3 py-2" disabled={!!switching}
                loading={switching === id} onPress={() => void select(id, closeMenu)}>
                <Text wrapLongWords className="min-w-0 flex-1">{accountEmail}</Text>
              </Button>
            ))}
          </CardRows>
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
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'] });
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

function ResidentProfileForm({ displayName, details }: { displayName: string; details: BuildingResidentProfile }) {
  const { t } = useTranslation(['settings', 'common', 'errors']);
  const save = useSaveBuildingResidentProfile();
  const { scheme } = useTheme();
  const initial = { displayName, ...details, apartment_area_m2: details.apartment_area_m2?.toString() ?? '' };
  const [form, setForm] = useState(initial);
  const fields = [
    { key: 'displayName', icon: User, label: t('common:building.residentFullName'), maxLength: 80 },
    { key: 'apartment_area_m2', inputMode: 'decimal', icon: Ruler, label: t('common:building.apartmentArea'), maxLength: 9 },
    { key: 'apartment_number', icon: DoorOpen, label: t('common:building.apartmentNumber'), maxLength: 40 },
    { key: 'parking_space_number', inputMode: 'numeric', icon: SquareParking, label: t('common:building.parkingSpaceNumber'), maxLength: 40 },
    { key: 'water_meter_number', inputMode: 'numeric', icon: Droplet, label: t('common:building.waterMeterNumber'), maxLength: 40 },
    { key: 'electricity_meter_number', inputMode: 'numeric', icon: Zap, label: t('common:building.electricityMeterNumber'), maxLength: 40 },
    { key: 'gas_meter_number', inputMode: 'numeric', icon: Flame, label: t('common:building.gasMeterNumber'), maxLength: 40 },
  ] as const;
  const areaText = form.apartment_area_m2.trim();
  const area = areaText ? Number(areaText.replace(',', '.')) : null;
  const areaInvalid = area !== null && (!/^\d{1,6}(?:[.,]\d{1,2})?$/.test(areaText) || area <= 0);
  const hasChanges = area !== details.apartment_area_m2
    || fields.some(({ key }) => key !== 'apartment_area_m2' && form[key].trim() !== initial[key].trim());

  return (
    <Card>
      {fields.map(({ key, icon: Icon, label, maxLength, ...input }) => (
        <View key={key} className="gap-2">
          <Text variant="label">{label}</Text>
          <View className="relative">
            <Input className="pl-11" value={form[key]} accessibilityLabel={label} maxLength={maxLength} editable={!save.isPending}
              inputMode={'inputMode' in input ? input.inputMode : undefined}
              invalid={key === 'apartment_area_m2' && areaInvalid}
              onChangeText={(value) => {
                if ('inputMode' in input) {
                  const pattern = input.inputMode === 'numeric' ? /^\d*$/ : /^\d{0,6}(?:[.,]\d{0,2})?$/;
                  if (!pattern.test(value)) return;
                }
                setForm((current) => ({ ...current, [key]: value }));
              }} />
            <View className="absolute inset-y-0 left-0 w-11 items-center justify-center" pointerEvents="none" aria-hidden>
              <Icon size={18} color={palette[scheme].mutedForeground} />
            </View>
          </View>
          {key === 'apartment_area_m2' && areaInvalid ? (
            <Text role="alert" className="text-destructive">{t('common:building.invalidApartmentArea')}</Text>
          ) : null}
        </View>
      ))}
      <View className="gap-2">
        {save.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(save.error))}</Text> : null}
        <Button className="sm:self-end" disabled={!hasChanges || !form.displayName.trim() || areaInvalid}
          loading={save.isPending} onPress={() => save.mutate({ ...form, apartment_area_m2: area })}>
          <Text>{t('common:save')}</Text>
        </Button>
      </View>
    </Card>
  );
}

function ProfileForm(props: {
  orgId?: string;
  displayName: string;
  department: string;
  officeId: string | null;
  hideOffice: boolean;
  organization?: { name: string; role: string };
}) {
  const { t } = useTranslation(['settings', 'common', 'errors']);
  const offices = useOffices(props.hideOffice ? undefined : props.orgId);
  const update = useUpdateProfile(props.orgId);
  const [displayName, setDisplayName] = useState(props.displayName);
  const [occupation, setOccupation] = useState(props.department);
  const [officeId, setOfficeId] = useState<string | null>(props.officeId);
  const officeLabel = t('settings:profile.office');
  const noOffice = t('settings:profile.noOffice');
  const officeOptions = offices.data ?? [];
  const hasChanges =
    displayName.trim() !== props.displayName.trim()
    || occupation.trim() !== props.department.trim()
    || (!props.hideOffice && officeId !== props.officeId);

  return (
    <Card>
      <View className="gap-6 sm:flex-row">
        <View className="min-w-0 gap-2 sm:flex-1">
          <Text variant="label">{t('settings:profile.displayName')}</Text>
          <Input value={displayName} onChangeText={setDisplayName} maxLength={80} aria-label={t('settings:profile.displayName')} />
        </View>
        <View className="min-w-0 gap-2 sm:flex-1">
          <Text variant="label">{t('settings:profile.occupation')}</Text>
          <Input value={occupation} onChangeText={setOccupation} maxLength={80} aria-label={t('settings:profile.occupation')} />
        </View>
      </View>
      {!props.hideOffice && (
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
      )}
      {props.organization ? (
        <>
          <ReadOnlyField label={t('settings:profile.role')} value={props.organization.role} />
          <ReadOnlyField label={t('settings:profile.organization')} value={props.organization.name} />
        </>
      ) : null}
      <View className="gap-2">
        {update.error ? (
          <Text role="alert" className="text-destructive">
            {t(errorMessageKey(update.error))}
          </Text>
        ) : null}
        {update.isSuccess ? <Text variant="muted">{t('common:saved')}</Text> : null}
        <Button className="sm:self-end" disabled={!hasChanges || !displayName.trim()} loading={update.isPending}
          onPress={() => update.mutate({ displayName, department: occupation, officeId })}>
          <Text>{t('common:save')}</Text>
        </Button>
      </View>
    </Card>
  );
}
