import { buildingOrgId } from '@/lib/building';
import { useMyOrg } from '@/lib/org';
import { useStudio } from '@/lib/studio';
import { Pressable, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Building2, CalendarDays, ClipboardList, FilePlus2, MessageCircle, Users } from 'lucide-react-native';

import { cn, palette, Text } from '@organizer/ui';
import { GlassSurface } from '@/components/glass-surface';
import { notificationBadge } from '@/lib/notification-groups';
import { useUnreadChatCount } from '@/lib/notifications';
import { useTheme } from '@/providers/theme-provider';

const standardItems = [
  { href: '/', match: (p: string) => p === '/' || p.startsWith('/activities'), icon: CalendarDays, label: 'common:nav.activities' },
  { href: '/tribes', match: (p: string) => p.startsWith('/tribes'), icon: Users, label: 'common:nav.tribes' },
  { href: '/organizations', match: (p: string) => p.startsWith('/organizations'), icon: Building2, label: 'common:nav.organizations' },
  { href: '/chats', match: (p: string) => p === '/chats' || p.startsWith('/chat/'), icon: MessageCircle, label: 'common:nav.chats' },
] as const;

const buildingItems = [
  { href: '/building/report', match: (p: string) => p === '/building/report', icon: FilePlus2, label: 'common:building.report' },
  { href: '/building/issues', match: (p: string) => p === '/building/issues', icon: ClipboardList, label: 'common:building.issues' },
  {
    href: { pathname: '/organizations/[id]', params: { id: buildingOrgId } },
    match: (p: string) => p === `/organizations/${buildingOrgId}`,
    icon: Building2,
    label: 'common:building.name',
  },
  standardItems[3],
] as const;

export function BottomNav({ onNavigate }: { onNavigate?: (navigate: () => void) => void }) {
  const { t } = useTranslation(['common']);
  const { scheme } = useTheme();
  const pathname = usePathname();
  const org = useMyOrg();
  const studio = useStudio(org.data?.role === 'owner' ? org.data.id : undefined);
  const building = org.data?.id === buildingOrgId;
  const items = building ? buildingItems : studio.data?.manager ? [
    { href: '/studio', match: (p: string) => p === '/studio', icon: CalendarDays, label: 'common:nav.calendar' },
    { href: '/studio/members', match: (p: string) => p.startsWith('/studio/members'), icon: Users, label: 'common:nav.members' },
    standardItems[3],
  ] as const : standardItems;
  const unreadChats = useUnreadChatCount();
  const insets = useSafeAreaInsets();

  return (
    <View className="w-full shrink-0 items-center bg-background px-4 pt-3 web:bg-gradient-to-t web:from-accent web:to-background web:dark:from-zinc-950/80" style={{ paddingBottom: insets.bottom + 16 }}>
      <GlassSurface role="navigation" className="w-full max-w-lg flex-row gap-1 rounded-full px-1.5 py-2 dark:bg-zinc-900 web:dark:bg-zinc-900/95">
        {items.map((item) => {
          const active = item.match(pathname);
          const color = active ? palette[scheme].featureForeground : palette[scheme].mutedForeground;
          const Icon = item.icon;
          const unread = item.href === '/chats' ? unreadChats : 0;
          const label = t(item.label);
          const badge = notificationBadge(unread);
          return (
            <Pressable
              key={item.label}
              role="link"
              aria-current={active ? 'page' : undefined}
              aria-label={unread > 0 ? `${label} (${badge})` : label}
              onPress={() => {
                const navigate = () => router.navigate(item.href);
                if (onNavigate) onNavigate(navigate);
                else navigate();
              }}
              className={cn(
                "min-h-touch min-w-0 items-center justify-center gap-0.5 rounded-full px-1 py-2 active:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring",
                (item.href === '/organizations' || item.label === 'common:building.name') ? 'flex-[1.35]' : 'flex-1',
                active && "bg-feature",
              )}
            >
              <View>
                <Icon size={21} color={color} strokeWidth={active ? 2.4 : 1.8} />
                {unread > 0 ? (
                  <View className="absolute -right-2 -top-1 min-w-4 items-center rounded-full bg-destructive px-1">
                    <Text className="text-[10px] font-bold text-destructive-foreground">{badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text
                numberOfLines={building ? 2 : 1}
                className={cn('w-full min-w-0 text-center text-[11px] font-semibold sm:text-xs', active ? 'font-bold text-feature-foreground' : 'text-muted-foreground')}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </GlassSurface>
    </View>
  );
}
