import type { ReactNode } from 'react';
import { Keyboard, Platform, Pressable, View } from 'react-native';
import { Link, router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ArrowLeft } from 'lucide-react-native';

import { Button, cn, palette, Text } from '@organizer/ui';
import { BottomNav } from '@/components/bottom-nav';
import { FloatingAction } from '@/components/floating-action';
import { HeaderAccountActions, HeaderProfileAction } from '@/components/profile-link';
import { HeaderFrame, PageTitle, Screen } from '@/components/screen';
import { useTheme } from '@/providers/theme-provider';

/** A top-level screen: title, optional right-side action, scrollable content, bottom navigation. */
export function MainScreen({
  title,
  action,
  compactAction,
  floatingAction,
  toolbar,
  searchToolbar = false,
  customScroll = false,
  footer,
  back = false,
  showProfile = !back,
  children,
  refreshing,
  onRefresh,
}: {
  title: string;
  action?: ReactNode;
  compactAction?: ReactNode;
  floatingAction?: { href: Href; label: string };
  toolbar?: ReactNode;
  searchToolbar?: boolean;
  customScroll?: boolean;
  footer?: ReactNode;
  showProfile?: boolean;
  back?: boolean;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const nativeSearchToolbar = searchToolbar && Platform.OS !== 'web';
  const header = (
    <HeaderFrame className="flex-row items-center">
      {back ? <BackButton /> : showProfile ? <HeaderProfileAction /> : null}
      <View className="min-w-0 flex-1 flex-row flex-wrap content-center items-center gap-3">
        <PageTitle className="grow shrink">{title}</PageTitle>
        {action ? <View className="max-w-full items-start">{action}</View> : null}
      </View>
      {compactAction}
      {showProfile ? <HeaderAccountActions showProfile={back} /> : null}
    </HeaderFrame>
  );

  return (
    <Screen
      customScroll={customScroll}
      className={cn(floatingAction && !footer && 'pb-16', toolbar && !customScroll && 'pt-0')}
      refreshing={refreshing}
      onRefresh={onRefresh}
      keyboardDismissMode={nativeSearchToolbar ? 'on-drag' : undefined}
      keyboardShouldPersistTaps={nativeSearchToolbar ? 'always' : undefined}
      header={
        <>
          {nativeSearchToolbar ? <View onTouchStart={Keyboard.dismiss}>{header}</View> : header}
          {toolbar ? <View className="px-4 pb-4">{toolbar}</View> : null}
        </>
      }
      footer={footer ?? (
        <View className="relative z-10 shrink-0">
          {floatingAction ? <FloatingAction {...floatingAction} /> : null}
          <BottomNav />
        </View>
      )}
    >
      {children}
    </Screen>
  );
}

function BackButton({ fallback = '/', onBack }: { fallback?: Href; onBack?: () => void }) {
  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  return (
    <Button
      variant="outline"
      size="icon"
      className="rounded-md"
      aria-label={t('actions.back')}
      onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace(fallback)))}
    >
      <ArrowLeft size={18} color={palette[scheme].foreground} />
    </Button>
  );
}

/** A secondary screen with an accessible back arrow and profile shortcut. */
export function SubHeader({
  className,
  title,
  titleHref,
  subtitle,
  titleAccessory,
  startAction,
  actions,
  fallback,
  onBack,
  showBack = true,
  showProfile = true,
  alignTop = false,
}: {
  className?: string;
  title?: string;
  titleHref?: Href;
  subtitle?: string;
  titleAccessory?: ReactNode;
  startAction?: ReactNode;
  actions?: ReactNode;
  fallback?: Href;
  onBack?: () => void;
  showBack?: boolean;
  showProfile?: boolean;
  alignTop?: boolean;
}) {
  const titleClass = cn('min-w-0 flex-1 flex-row gap-3 sm:gap-4', alignTop ? 'items-start' : 'items-center');
  const titleContent = title ? (
    <>
      {titleAccessory}
      <View className={cn('min-w-0 flex-1 gap-1', alignTop && 'min-h-11 justify-center')}>
        <PageTitle>{title}</PageTitle>
        {subtitle ? <Text variant="muted" wrapLongWords>{subtitle}</Text> : null}
      </View>
    </>
  ) : null;

  return (
    <HeaderFrame className={cn('flex-row justify-between', alignTop ? 'items-start' : 'items-center', className)}>
      {showBack && <BackButton fallback={fallback} onBack={onBack} />}
      {startAction}
      {titleContent && (titleHref ? (
        <Link href={titleHref} asChild>
          <Pressable role="link" className={cn(titleClass, 'min-h-touch rounded-md active:opacity-75 web:focus-visible:ring-2 web:focus-visible:ring-ring')}>
            {titleContent}
          </Pressable>
        </Link>
      ) : <View className={titleClass}>{titleContent}</View>)}
      {actions ? <View className={cn('ml-auto flex-row items-center gap-3', alignTop && 'min-h-7')}>{actions}</View> : null}
      {showProfile ? <HeaderAccountActions /> : null}
    </HeaderFrame>
  );
}
