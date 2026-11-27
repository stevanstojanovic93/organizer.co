import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function BottomActionBar({ children, feedback, leading }: { children: ReactNode; feedback?: ReactNode; leading?: ReactNode }) {
  const { bottom } = useSafeAreaInsets();

  return (
    <View className="shrink-0 border-t border-border bg-background pt-3" style={{ paddingBottom: bottom + 12 }}>
      <View className="w-full max-w-2xl self-center gap-2 px-5 sm:px-8">
        {feedback}
        <View className="flex-row flex-wrap items-start gap-2">
          {leading}
          <View className="min-w-0 grow basis-40 flex-row flex-wrap items-center justify-end gap-2">
            {children}
          </View>
        </View>
      </View>
    </View>
  );
}
