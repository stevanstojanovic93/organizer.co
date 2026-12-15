import { View } from 'react-native';

import { Text } from '@organizer/ui';

export function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-2">
      <Text variant="label" wrapLongWords>{label}</Text>
      <View className="min-h-11 justify-center rounded-lg border border-input bg-white px-3 py-2 dark:bg-muted">
        <Text wrapLongWords>{value}</Text>
      </View>
    </View>
  );
}
