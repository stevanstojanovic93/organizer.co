import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cn } from '@organizer/ui';

/** Standard screen frame: safe area, background token, readable max width on web. */
export function Screen({ children, scroll = true, className }: { children: ReactNode; scroll?: boolean; className?: string }) {
  const content = <View className={cn('w-full max-w-2xl self-center gap-6 px-5 py-6', className)}>{children}</View>;
  return (
    <SafeAreaView className="flex-1 bg-background">
      {scroll ? <ScrollView contentContainerClassName="grow">{content}</ScrollView> : content}
    </SafeAreaView>
  );
}
