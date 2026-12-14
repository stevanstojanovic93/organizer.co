import { Children, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function BottomActionBar({ children, feedback, leading, center }: { children?: ReactNode; feedback?: ReactNode; leading?: ReactNode; center?: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const actions = Children.toArray(children);

  return (
    <View className="shrink-0 border-t border-border bg-card px-4 pt-3" style={{ paddingBottom: bottom + 12 }}>
      <View className="w-full max-w-xl self-center gap-3">
        {feedback}
        {center ? (
          <View className="flex-row items-center gap-2">
            <View className="min-w-0 flex-1 basis-0 flex-row flex-wrap items-center gap-2">{leading}</View>
            {center}
            <View className="min-w-0 flex-1 basis-0 flex-row flex-wrap items-center justify-end gap-2">{actions}</View>
          </View>
        ) : (
          <View className="flex-row flex-wrap items-start gap-3">
            {leading}
            {actions.length > 0 ? (
              <View className="min-w-0 grow basis-36 flex-row flex-wrap items-center justify-end gap-3">
                {actions}
              </View>
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
}
