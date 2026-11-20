import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Text } from '@organizer/ui';
import { BottomNav } from '@/components/bottom-nav';

/** A top-level screen: title, optional right-side action, scrollable content, bottom navigation. */
export function MainScreen({
  title,
  action,
  children,
  refreshing,
  onRefresh,
}: {
  title: string;
  action?: ReactNode;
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
            <Text variant="h1" className="flex-1">
              {title}
            </Text>
            {action}
          </View>
          {children}
        </View>
      </ScrollView>
      <BottomNav />
    </SafeAreaView>
  );
}

/** A secondary screen: back button and title. */
export function SubHeader({ title, fallback = '/' }: { title?: string; fallback?: string }) {
  const { t } = useTranslation(['common']);
  return (
    <View className="flex-row items-center gap-2">
      <Button variant="ghost" size="sm" onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}>
        <Text>{t('common:actions.back')}</Text>
      </Button>
      {title ? (
        <Text variant="h2" className="flex-1">
          {title}
        </Text>
      ) : null}
    </View>
  );
}
