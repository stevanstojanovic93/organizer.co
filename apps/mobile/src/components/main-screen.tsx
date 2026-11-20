import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArrowLeft } from 'lucide-react-native';

import { Button, palette, Text } from '@organizer/ui';
import { BottomNav } from '@/components/bottom-nav';
import { ProfileLink } from '@/components/profile-link';
import { useTheme } from '@/providers/theme-provider';

/** A top-level screen: title, optional right-side action, scrollable content, bottom navigation. */
export function MainScreen({
  title,
  action,
  back = false,
  children,
  refreshing,
  onRefresh,
}: {
  title: string;
  action?: ReactNode;
  back?: boolean;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background">
      <ScrollView
        contentContainerClassName="grow"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
      >
        <View className="w-full max-w-2xl self-center gap-6 px-5 py-6">
          <View className="flex-row items-center justify-between gap-3">
            {back ? <BackButton /> : null}
            <Text variant="h1" className="flex-1">
              {title}
            </Text>
            {action}
            {!back ? <ProfileLink /> : null}
          </View>
          {children}
        </View>
      </ScrollView>
      <BottomNav />
    </SafeAreaView>
  );
}

function BackButton({ fallback = '/' }: { fallback?: Href }) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t('actions.back')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
    >
      <ArrowLeft size={22} color={palette[scheme].foreground} />
    </Button>
  );
}

/** A secondary screen with an accessible back arrow and profile shortcut. */
export function SubHeader({
  title,
  fallback,
  showProfile = true,
}: {
  title?: string;
  fallback?: Href;
  showProfile?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between gap-2">
      <BackButton fallback={fallback} />
      {title ? (
        <Text variant="h2" className="flex-1">
          {title}
        </Text>
      ) : null}
      {showProfile ? <ProfileLink /> : null}
    </View>
  );
}
