import type { ReactNode } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ArrowLeft } from 'lucide-react-native';

import { Button, cn, palette, Text } from '@organizer/ui';
import { BottomNav } from '@/components/bottom-nav';
import { ProfileLink } from '@/components/profile-link';
import { HeaderFrame, PageTitle, Screen } from '@/components/screen';
import { useTheme } from '@/providers/theme-provider';

/** A top-level screen: title, optional right-side action, scrollable content, bottom navigation. */
export function MainScreen({
  title,
  action,
  compactAction,
  toolbar,
  footer,
  showProfile = true,
  back = false,
  children,
  refreshing,
  onRefresh,
}: {
  title: string;
  action?: ReactNode;
  compactAction?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  showProfile?: boolean;
  back?: boolean;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <Screen
      refreshing={refreshing}
      onRefresh={onRefresh}
      header={
        <>
          <HeaderFrame className="flex-row items-center">
            {back ? <BackButton /> : null}
            <View className={cn('min-w-0 flex-1 flex-row flex-wrap content-center items-center gap-3', !back && 'pl-2')}>
              <PageTitle className="grow shrink">{title}</PageTitle>
              {action ? <View className="max-w-full items-start">{action}</View> : null}
            </View>
            {compactAction}
            {!back && showProfile ? <ProfileLink /> : null}
          </HeaderFrame>
          {toolbar}
        </>
      }
      footer={footer ?? <BottomNav />}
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
      className="rounded-full bg-card"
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
    <HeaderFrame className="flex-row items-center justify-between">
      <BackButton fallback={fallback} />
      {title ? (
        <View className="min-w-0 flex-1 flex-row items-center gap-3 sm:gap-4">
          {titleAccessory}
          <View className="min-w-0 flex-1 gap-1">
            <PageTitle>{title}</PageTitle>
            {subtitle ? <Text variant="muted" wrapLongWords>{subtitle}</Text> : null}
          </View>
        </View>
      ) : null}
      {actions ? <View className="ml-auto flex-row items-center gap-3">{actions}</View> : null}
      {showProfile ? <ProfileLink /> : null}
    </HeaderFrame>
  );
}
