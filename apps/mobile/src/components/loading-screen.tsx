import { ActivityIndicator, View } from 'react-native';
import { useTranslation } from 'react-i18next';

export function LoadingScreen() {
  const { t } = useTranslation();
  return (
    <View className="flex-1 items-center justify-center bg-background" aria-busy accessibilityLabel={t('states.loading')}>
      <ActivityIndicator />
    </View>
  );
}
