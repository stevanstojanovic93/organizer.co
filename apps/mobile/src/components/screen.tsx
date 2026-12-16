import type { ComponentRef, ReactNode, Ref } from 'react';
import { ActivityIndicator, Platform, RefreshControl, ScrollView, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn, palette, Text } from '@organizer/ui';
import { useWebPullToRefresh } from '@/lib/web-pull-to-refresh';
import { useTheme } from '@/providers/theme-provider';

export function ScreenHeader({ children, className }: { children: ReactNode; className?: string }) {
  const { left, right } = useSafeAreaInsets();

  return (
    <View
      className={cn('mb-4 shrink-0 self-stretch rounded-b-[32px] bg-card', className)}
      style={{ marginLeft: -left, marginRight: -right, paddingLeft: left, paddingRight: right }}
    >
      <View className="w-full max-w-2xl self-center">{children}</View>
    </View>
  );
}

export function HeaderFrame({ children, className }: { children: ReactNode; className?: string }) {
  return <View className={cn('min-h-16 gap-3 px-4 py-2', className)}>{children}</View>;
}

export function PageTitle({ children, className }: { children: string; className?: string }) {
  return <Text variant="h2" className={cn('text-xl font-semibold tracking-normal', className)}>{children}</Text>;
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
    <View className={cn('w-full max-w-2xl self-center gap-6 px-4 pb-8', !header && 'pt-6', floatingAction && 'pb-24', className)}>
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
