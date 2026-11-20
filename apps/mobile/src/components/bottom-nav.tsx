import { Pressable, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, CalendarDays, User, Users } from 'lucide-react-native';

import { cn, palette, Text } from '@organizer/ui';
import { useUnreadCount } from '@/lib/notifications';
import { useTheme } from '@/providers/theme-provider';

const items = [
  { href: '/', match: (p: string) => p === '/' || p.startsWith('/activities') || p.startsWith('/chat/activity/'), icon: CalendarDays, label: 'common:nav.activities' },
  { href: '/tribes', match: (p: string) => p.startsWith('/tribes') || p.startsWith('/chat/tribe/'), icon: Users, label: 'common:nav.tribes' },
  { href: '/notifications', match: (p: string) => p.startsWith('/notifications'), icon: Bell, label: 'common:nav.inbox' },
  { href: '/profile', match: (p: string) => ['/profile', '/settings', '/moderation', '/admin'].some((x) => p.startsWith(x)), icon: User, label: 'common:nav.profile' },
] as const;

/** Bottom navigation shown on the four main screens. */
export function BottomNav() {
  const { t } = useTranslation(['common']);
  const { scheme } = useTheme();
  const pathname = usePathname();
  const unread = useUnreadCount();
  const insets = useSafeAreaInsets();

  return (
    <View role="navigation" className="border-t border-border bg-background" style={{ paddingBottom: insets.bottom }}>
      <View className="w-full max-w-2xl flex-row self-center">
        {items.map((item) => {
          const active = item.match(pathname);
          const color = active ? palette[scheme].foreground : palette[scheme].mutedForeground;
          const Icon = item.icon;
          return (
            <Pressable
              key={item.href}
              role="link"
              aria-current={active ? 'page' : undefined}
              aria-label={t(item.label)}
              onPress={() => router.navigate(item.href)}
              className="min-h-touch flex-1 items-center justify-center gap-0.5 py-2 active:bg-muted"
            >
              <View>
                <Icon size={22} color={color} />
                {item.href === '/notifications' && unread > 0 ? (
                  <View className="absolute -right-2 -top-1 min-w-4 items-center rounded-full bg-destructive px-1">
                    <Text className="text-[10px] font-bold text-destructive-foreground">{unread > 9 ? '9+' : unread}</Text>
                  </View>
                ) : null}
              </View>
              <Text className={cn('text-xs', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{t(item.label)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
