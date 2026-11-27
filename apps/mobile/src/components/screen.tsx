import type { ComponentRef, ReactNode, Ref } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cn } from '@organizer/ui';

/** Standard screen frame: safe area, background token, readable max width on web. */
export function Screen({
  children,
  header,
  footer,
  refreshing,
  onRefresh,
  scroll = true,
  scrollRef,
  className,
}: {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  scroll?: boolean;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  className?: string;
}) {
  const content = (
    <View className={cn('w-full max-w-2xl self-center gap-6 px-5 pb-8 sm:px-8', header ? 'pt-6' : 'pt-5 sm:pt-8', className)}>
      {children}
    </View>
  );
  return (
    <SafeAreaView edges={footer ? ['top', 'left', 'right'] : undefined} className="min-h-0 flex-1 bg-background web:overflow-hidden">
      {header ? (
        <View className="w-full max-w-2xl shrink-0 self-center gap-4 px-5 pt-5 sm:px-8 sm:pt-8">{header}</View>
      ) : null}
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          className="min-h-0 flex-1 web:overscroll-contain"
          contentContainerClassName="grow"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
        >
          {content}
        </ScrollView>
      ) : content}
      {footer}
    </SafeAreaView>
  );
}
