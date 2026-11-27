import { Children, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function BottomActionBar({ children, feedback, leading }: { children: ReactNode; feedback?: ReactNode; leading?: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const actions = Children.toArray(children);

  return (
    <View className="shrink-0 border-t border-border bg-background pt-4" style={{ paddingBottom: bottom + 16 }}>
      <View className="w-full max-w-2xl self-center gap-2 px-5 sm:px-8">
        {feedback}
        <View className="flex-row flex-wrap items-start gap-3">
          {leading ? (
            <View className="relative min-h-11 justify-center">
              {leading}
              {actions.length > 0 ? (
                <View className="absolute -right-2 top-3 h-5 w-px bg-border" />
              ) : null}
            </View>
          ) : null}
          {actions.length > 0 ? (
            <View className="min-w-0 grow basis-40 flex-row flex-wrap items-center justify-end gap-y-3">
              {Children.map(actions, (action, index) => (
                <View className="flex-row items-center gap-2">
                  {index > 0 ? <View className="ml-2 h-5 w-px bg-border" /> : null}
                  {action}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
