import { buildingOrgId } from '@/lib/building';
import { useMyOrg } from '@/lib/org';
import { useStudio } from '@/lib/studio';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Building2, CalendarDays, ClipboardList, FilePlus2, MessageCircle, Users } from 'lucide-react-native';

import { palette, TabBar } from '@organizer/ui';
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
    <TabBar
      bottomInset={insets.bottom}
      labelLines={building ? 2 : 1}
      items={items.map((item) => {
        const active = item.match(pathname);
        const color = active ? palette[scheme].featureForeground : palette[scheme].mutedForeground;
        const Icon = item.icon;
        const unread = item.href === '/chats' ? unreadChats : 0;
        return {
          key: item.label,
          label: t(item.label),
          active,
          badge: unread > 0 ? notificationBadge(unread) : undefined,
          wider: item.href === '/organizations' || item.label === 'common:building.name',
          icon: <Icon size={22} color={color} strokeWidth={active ? 2.4 : 2} />,
          onPress: () => {
            const navigate = () => router.navigate(item.href);
            if (onNavigate) onNavigate(navigate);
            else navigate();
          },
        };
      })}
    />
  );
}
