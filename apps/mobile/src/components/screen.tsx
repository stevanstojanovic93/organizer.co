import type { ComponentRef, ReactNode, Ref } from 'react';
import { ActivityIndicator, Platform, RefreshControl, ScrollView, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cn, palette, Text } from '@organizer/ui';
import { GlassSurface } from '@/components/glass-surface';
import { useWebPullToRefresh } from '@/lib/web-pull-to-refresh';
import { useTheme } from '@/providers/theme-provider';

export function ScreenHeader({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <View className={cn('w-full max-w-2xl shrink-0 self-center gap-5 px-5 pt-6 sm:px-8 sm:pt-8', className)}>
      {children}
    </View>
  );
}

export function HeaderFrame({ children, className }: { children: ReactNode; className?: string }) {
  return <GlassSurface className={cn('gap-3 p-3 sm:gap-4 sm:p-4', className)}>{children}</GlassSurface>;
}

export function PageTitle({ children, className }: { children: string; className?: string }) {
  return <Text variant="h2" className={cn('text-[22px] leading-7', className)}>{children}</Text>;
}

/** Standard screen frame: safe area, background token, readable max width on web. */
export function Screen({
  children,
  header,
  footer,
  refreshing,
  onRefresh,
  scroll = true,
  hideWebScrollIndicator = false,
  customScroll = false,
  floatingAction,
  scrollRef,
  keyboardDismissMode,
  keyboardShouldPersistTaps,
  className,
}: {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  scroll?: boolean;
  hideWebScrollIndicator?: boolean;
  customScroll?: boolean;
  floatingAction?: ReactNode;
  keyboardDismissMode?: ScrollViewProps['keyboardDismissMode'];
  keyboardShouldPersistTaps?: ScrollViewProps['keyboardShouldPersistTaps'];
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  className?: string;
}) {
  const { scheme } = useTheme();
  const { foreground, card } = palette[scheme];
  const webPull = useWebPullToRefresh(onRefresh, refreshing);
  const isWeb = Platform.OS === 'web';
  const content = (
    <View className={cn('w-full max-w-2xl self-center gap-8 px-5 pb-10 sm:px-8', header ? 'pt-7' : 'pt-6 sm:pt-8', floatingAction && 'pb-24', className)}>
      {children}
    </View>
  );
  return (
    <SafeAreaView edges={footer ? ['top', 'left', 'right'] : undefined} className="min-h-0 flex-1 bg-background web:overflow-hidden">
      {header ? <ScreenHeader>{header}</ScreenHeader> : null}
      {customScroll ? children : scroll ? (
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={!(isWeb && hideWebScrollIndicator)}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          keyboardDismissMode={keyboardDismissMode}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          className="min-h-0 flex-1 web:overscroll-contain"
          contentContainerClassName="grow"
          {...webPull}
          refreshControl={!isWeb && onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={foreground} colors={[foreground]} progressBackgroundColor={card} /> : undefined}
        >
          {isWeb && onRefresh && refreshing ? <ActivityIndicator color={foreground} className="pt-3" /> : null}
          {content}
        </ScrollView>
      ) : content}
      {floatingAction && <View className="relative mb-4">{floatingAction}</View>}
      {footer}
    </SafeAreaView>
  );
}
