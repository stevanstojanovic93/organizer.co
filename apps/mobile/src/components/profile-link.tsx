import { CancelButton } from '@/components/cancel-button';
import { useStudio } from '@/lib/studio';
import { useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react-native';
import { Button, CardRows, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { Dialog } from '@/components/dialog';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { headerAvatarSize, UserAvatar } from '@/components/user-avatar';
import { buildingOrgId } from '@/lib/building';
import { notificationBadge } from '@/lib/notification-groups';
import { useUnreadCount } from '@/lib/notifications';
import { useMemberships, useMyOrg, useSwitchOrg } from '@/lib/org';
import { useOrganizations } from '@/lib/organizations';
import { useMyProfile } from '@/lib/profile';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';

export function HeaderAccountActions({ leadingAction, showProfile = true }: { leadingAction?: ReactNode; showProfile?: boolean } = {}) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  const unread = useUnreadCount();
  const pathname = usePathname();

  return (
    <View className="flex-row items-center gap-1">
      {leadingAction}
      {pathname !== '/notifications' ? <Button size="icon" variant="ghost" className="relative overflow-visible rounded-full"
        aria-label={unread ? `${t('nav.inbox')} (${unread})` : t('nav.inbox')}
        onPress={() => router.navigate('/notifications')}>
        <Bell size={21} color={palette[scheme].foreground} />
        {unread > 0 ? (
          <View pointerEvents="none" aria-hidden
            className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full border-2 border-card bg-destructive px-1">
            <Text allowFontScaling={false} numberOfLines={1}
              className="text-center text-[10px] font-bold leading-3 text-destructive-foreground">
              {notificationBadge(unread)}
            </Text>
          </View>
        ) : null}
      </Button> : null}
      {showProfile ? <HeaderProfileAction /> : null}
    </View>
  );
}

export function HeaderProfileAction() {
  const { t } = useTranslation('common');
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const profile = useMyProfile(undefined);
  const organization = useMyOrg();
  const organizations = useOrganizations();
  const switchOrg = useSwitchOrg();
  const [showOrganizations, setShowOrganizations] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const optionRefs = useRef(new Map<string, ComponentRef<typeof Pressable>>());
  const profileTrigger = useRef<ComponentRef<typeof Pressable>>(null);
  const memberships = useMemberships();
  const mine = memberships.data?.filter(({ status }) => status === 'active') ?? [];
  const current = organization.data;
  const studio = useStudio(current?.role === 'owner' ? current.id : undefined);
  const canSwitch = mine.length > 1 && !studio.isLoading && !studio.data?.manager;
  const selected = mine.find(({ id }) => id === selectedId) ?? current;
  const logos = new Map(organizations.data?.map(({ id, logo_path }) => [id, logo_path]));

  function closeOrganizations() {
    setShowOrganizations(false);
    if (Platform.OS === 'web') requestAnimationFrame(() => profileTrigger.current?.focus());
  }

  function handleOptionKey(event: Parameters<NonNullable<ComponentProps<typeof Pressable>['onKeyDown']>>[0], index: number) {
    const arrowSteps: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    const step = 'key' in event && typeof event.key === 'string' ? arrowSteps[event.key] : undefined;
    if (!step) return;
    event.preventDefault();
    const next = mine[(index + step + mine.length) % mine.length];
    if (next) {
      setSelectedId(next.id);
      optionRefs.current.get(next.id)?.focus();
    }
  }

  const avatar = <UserAvatar userId={userId} path={profile.data?.profile?.avatar_path ?? null}
    name={profile.data?.profile?.display_name || session?.user.email} size={headerAvatarSize} presenceSize={10} />;

  if (current?.id === buildingOrgId) {
    return (
      <Pressable role="button" aria-label={t('nav.profile')} onPress={() => router.navigate('/profile')}
        className="rounded-full active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring">
        {avatar}
      </Pressable>
    );
  }

  return (
    <>
      <AnchoredMenu menuWidth={260} renderTrigger={({ onPress, open }) => (
        <Pressable ref={profileTrigger} aria-label={t('nav.profile')} aria-expanded={open} role="button" onPress={onPress}
          className="rounded-full active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring">
          {avatar}
        </Pressable>
      )}>
        {(close) => <CardRows className="gap-0">
          <Button variant="ghost" className="justify-start rounded-none" onPress={() => { close(); router.push('/profile'); }}>
            <Text>{t('orgs.goToProfile')}</Text>
          </Button>
          {current ? (canSwitch ? <Pressable
              role="button"
              aria-haspopup="dialog"
              aria-label={`${t('orgs.switchOrganization')}, ${current.name}`}
              onPress={() => { close(); setSelectedId(current.id); setShowOrganizations(true); }}
              className="flex-row items-center gap-2 px-3 py-2 active:bg-muted web:hover:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring"
            >
              <SubjectThumbnail kind="organization" coverPath={logos.get(current.id)} />
              <View className="min-w-0 flex-1 gap-0.5">
                <Text className="font-semibold" wrapLongWords>{current.name}</Text>
                <Text variant="muted" className="text-xs">{t('orgs.current')}</Text>
              </View>
            </Pressable> : (
              <View className="flex-row items-center gap-2 px-3 py-2">
                <SubjectThumbnail kind="organization" coverPath={logos.get(current.id)} />
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="font-semibold" wrapLongWords>{current.name}</Text>
                  <Text variant="muted" className="text-xs">{t('orgs.current')}</Text>
                </View>
              </View>
            )) : null}
        </CardRows>}
      </AnchoredMenu>
      {showOrganizations ? (
        <Dialog
          title={t('orgs.switchOrganization')}
          closeLabel={t('orgs.closeSwitcher')}
          onClose={closeOrganizations}
          initialFocus={() => optionRefs.current.get(selected?.id ?? '')}
          footer={<>
            <CancelButton onPress={closeOrganizations} />
            <Button
              disabled={!selected || selected.id === current?.id}
              onPress={() => { if (selected && selected.id !== current?.id) switchOrg(selected.id); closeOrganizations(); }}
            >
              <Text>{t('orgs.applySwitch')}</Text>
            </Button>
          </>}
        >
          <View role="radiogroup" aria-label={t('orgs.switchOrganization')} className="gap-1">
            {mine.map(({ id, name }, index) => {
              const active = id === current?.id;
              const checked = id === selected?.id;
              return (
                <Pressable
                  key={id}
                  ref={(element) => { if (element) optionRefs.current.set(id, element); else optionRefs.current.delete(id); }}
                  role="radio"
                  accessibilityState={{ checked }}
                  {...(Platform.OS === 'web' ? { tabIndex: checked ? 0 as const : -1 as const, onKeyDown: (event: Parameters<typeof handleOptionKey>[0]) => handleOptionKey(event, index) } : {})}
                  className={`flex-row items-center gap-3 rounded-lg py-2.5 pl-2.5 pr-5 active:bg-muted web:hover:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring ${checked ? 'bg-feature' : ''}`}
                  onPress={() => setSelectedId(id)}
                >
                  <SubjectThumbnail kind="organization" coverPath={logos.get(id)} />
                  <View className="min-w-0 flex-1">
                    <Text className="font-semibold" wrapLongWords>{name}</Text>
                    {active ? <Text variant="muted" className="text-xs">{t('orgs.current')}</Text> : null}
                  </View>
                  <View className={`h-5 w-5 items-center justify-center rounded-full border ${checked ? 'border-primary' : 'border-muted-foreground'}`}>
                    {checked ? <View className="h-2.5 w-2.5 rounded-full bg-primary" /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Dialog>
      ) : null}
    </>
  );
}
