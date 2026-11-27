import type { ReactNode } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ArrowLeft } from 'lucide-react-native';

import { Button, cn, palette, Text } from '@organizer/ui';
import { BottomNav } from '@/components/bottom-nav';
import { ProfileLink } from '@/components/profile-link';
import { Screen } from '@/components/screen';
import { useTheme } from '@/providers/theme-provider';

/** A top-level screen: title, optional right-side action, scrollable content, bottom navigation. */
export function MainScreen({
  title,
  action,
  compactAction,
  toolbar,
  back = false,
  children,
  refreshing,
  onRefresh,
}: {
  title: string;
  action?: ReactNode;
  compactAction?: ReactNode;
  toolbar?: ReactNode;
  back?: boolean;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <Screen
      className="gap-7"
      refreshing={refreshing}
      onRefresh={onRefresh}
      header={
        <>
          <View className={cn('flex-row items-start border-b border-border pb-4', back ? 'gap-5 sm:gap-8' : 'gap-3')}>
            {back ? <BackButton /> : null}
            <View className="min-h-11 min-w-0 flex-1 flex-row flex-wrap items-center gap-3">
              <Text variant="h1" className="min-w-0 max-w-full grow shrink web:flex web:min-h-11 web:items-center">
                {title}
              </Text>
              {action ? <View className="max-w-full items-start">{action}</View> : null}
            </View>
            {compactAction ? <View className="mr-1">{compactAction}</View> : null}
            {!back ? <ProfileLink /> : null}
          </View>
          {toolbar}
        </>
      }
      footer={<BottomNav />}
    >
      {children}
    </Screen>
  );
}

function BackButton({ fallback = '/' }: { fallback?: Href }) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  return (
    <Button
      variant="outline"
      size="icon"
      className="rounded-full"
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
  subtitle,
  titleAccessory,
  actions,
  fallback,
  showProfile = true,
}: {
  title?: string;
  subtitle?: string;
  titleAccessory?: ReactNode;
  actions?: ReactNode;
  fallback?: Href;
  showProfile?: boolean;
}) {
  return (
    <View className={cn('flex-row justify-between gap-2 border-b border-border pb-3', subtitle ? 'items-start' : 'items-center')}>
      <BackButton fallback={fallback} />
      {title ? (
        <View className="ml-3 min-w-0 flex-1 flex-row items-center gap-3 sm:ml-6">
          {titleAccessory}
          <View className="min-w-0 flex-1 gap-1">
            <Text variant="h2">{title}</Text>
            {subtitle ? <Text variant="muted" wrapLongWords>{subtitle}</Text> : null}
          </View>
        </View>
      ) : null}
      {actions ? <View className="ml-auto mr-2 flex-row items-center gap-2">{actions}</View> : null}
      {showProfile ? <ProfileLink /> : null}
    </View>
  );
}
