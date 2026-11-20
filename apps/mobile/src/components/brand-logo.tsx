import { Image, View } from 'react-native';

import { Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

const wordmark = 'organizer.co';

export function BrandLogo() {
  const { scheme } = useTheme();

  return (
    <View className="items-center gap-1 self-center">
      <Image
        source={
          scheme === 'dark'
            ? require('../../assets/branding/full-circle-dark.png')
            : require('../../assets/branding/full-circle-light.png')
        }
        style={{ width: 80, height: 80 }}
        resizeMode="contain"
        accessible={false}
      />
      <Text className="text-center text-2xl font-semibold tracking-tight">{wordmark}</Text>
    </View>
  );
}
