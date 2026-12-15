import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cn, Text } from '@organizer/ui';

export function FeedbackToast({ message, failed, bottomOffset = 0 }: {
  message: string;
  failed?: boolean;
  bottomOffset?: number;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View className="absolute z-20 items-end" pointerEvents="none"
      style={{ bottom: insets.bottom + 16 + bottomOffset, right: insets.right + 16, left: insets.left + 16 }}>
      <View className={cn('max-w-sm shrink rounded-xl border px-4 py-3 shadow-lg dark:bg-white',
        failed ? 'border-destructive bg-destructive-soft' : 'border-border bg-feature')}>
        <Text role={failed ? 'alert' : 'status'} wrapLongWords
          accessibilityLiveRegion={failed ? 'assertive' : 'polite'}
          className={cn('font-semibold dark:text-neutral-950', failed ? 'text-destructive' : 'text-feature-foreground')}>
          {message}
        </Text>
      </View>
    </View>
  );
}
