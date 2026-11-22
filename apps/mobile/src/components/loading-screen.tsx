import { View } from 'react-native';

import { LoadingSpinner } from '@/components/brand/loading-spinner';

export function LoadingScreen() {
  return (
    <View className="min-h-24 flex-1 items-center justify-center bg-background" aria-busy>
      <LoadingSpinner />
    </View>
  );
}
