import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, palette, Text } from '@organizer/ui';
import { notificationSubject, notificationTarget, type Notification } from '@/lib/notifications';
import { useTheme } from '@/providers/theme-provider';

export function ChatNotificationBanner({ notification, pathname }: { notification: Notification; pathname: string }) {
  const { t } = useTranslation('notifications');
  const { scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(true);
  const target = notificationTarget(notification);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 6_000);
    return () => clearTimeout(timer);
  }, []);

  if (!visible || !target || pathname === `/chat/${target.params.kind}/${target.params.id}`) return null;

  return (
    <View className="absolute inset-x-0 z-20 items-center px-4" style={{ top: insets.top + 8 }} pointerEvents="box-none">
      <Card className="w-full max-w-sm border-border p-0 shadow-lg">
        <Button
          variant="ghost"
          className="h-auto justify-start px-3 py-2"
          onPress={() => {
            setVisible(false);
            router.push(target as never);
          }}
        >
          <MessageCircle size={20} color={palette[scheme].foreground} />
          <View className="flex-1" accessibilityLiveRegion="polite">
            <Text variant="small">{t('chat_message.title')}</Text>
            <Text variant="muted" wrapLongWords className="font-normal text-muted-foreground" numberOfLines={2}>
              {notificationSubject(notification) ?? t('chat_message.body')}
            </Text>
          </View>
        </Button>
      </Card>
    </View>
  );
}
