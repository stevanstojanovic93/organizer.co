import { Children, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassSurface } from '@/components/glass-surface';

export function BottomActionBar({ children, feedback, leading }: { children: ReactNode; feedback?: ReactNode; leading?: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const actions = Children.toArray(children);

  return (
    <View className="shrink-0 bg-background px-5 pt-3 web:bg-gradient-to-t web:from-accent web:to-background sm:px-8" style={{ paddingBottom: bottom + 16 }}>
      <GlassSurface className="w-full max-w-[38rem] self-center gap-3 p-3">
        {feedback}
        <View className="flex-row flex-wrap items-start gap-3">
          {leading}
          {actions.length > 0 ? (
            <View className="min-w-0 grow basis-36 flex-row flex-wrap items-center justify-end gap-3">
              {actions}
            </View>
          ) : null}
        </View>
      </GlassSurface>
    </View>
  );
}
