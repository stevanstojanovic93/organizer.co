import { Pressable, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, CalendarDays, MessageCircle, Users } from 'lucide-react-native';

import { cn, palette, Text } from '@organizer/ui';
import { notificationBadge } from '@/lib/notification-groups';
import { useUnreadCount } from '@/lib/notifications';
import { useTheme } from '@/providers/theme-provider';

const items = [
  { href: '/', match: (p: string) => p === '/' || p.startsWith('/activities'), icon: CalendarDays, label: 'common:nav.activities' },
  { href: '/tribes', match: (p: string) => p.startsWith('/tribes'), icon: Users, label: 'common:nav.tribes' },
  { href: '/notifications', match: (p: string) => p.startsWith('/notifications'), icon: Bell, label: 'common:nav.inbox' },
  { href: '/chats', match: (p: string) => p === '/chats' || p.startsWith('/chat/'), icon: MessageCircle, label: 'common:nav.chats' },
] as const;

/** Bottom navigation shown on the four main screens. */
export function BottomNav() {
  const { t } = useTranslation(['common']);
  const { scheme } = useTheme();
  const pathname = usePathname();
  const unread = useUnreadCount();
  const insets = useSafeAreaInsets();

  return (
    <View className="w-full items-center bg-background px-3 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
      <View role="navigation" className="w-full max-w-lg flex-row gap-0.5 rounded-full border border-border bg-card p-1 shadow-sm sm:gap-1 sm:px-2">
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
              className={cn(
                "min-h-touch min-w-0 flex-1 items-center justify-center gap-0.5 rounded-full py-2 active:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring",
                active && "bg-muted",
              )}
            >
              <View>
                <Icon size={22} color={color} />
                {item.href === '/notifications' && unread > 0 ? (
                  <View className="absolute -right-2 -top-1 min-w-4 items-center rounded-full bg-destructive px-1">
                    <Text className="text-[10px] font-bold text-destructive-foreground">{notificationBadge(unread)}</Text>
                  </View>
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                className={cn('max-w-full text-center text-[11px] sm:text-xs', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}
              >
                {t(item.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
