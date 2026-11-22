import type { ReactNode } from 'react';
import { View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useTranslation } from 'react-i18next';

import { Button, Text } from '@organizer/ui';

export function SwipeToDelete({ children, onDelete, busy }: {
  children: ReactNode;
  onDelete: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation('common');

  return (
    <Swipeable
      containerStyle={{ width: '100%' }}
      overshootRight={false}
      rightThreshold={40}
      enabled={!busy}
      renderRightActions={(_, __, swipe) => (
        <View className="w-24 justify-center pl-2">
          <Button
            variant="destructive"
            size="sm"
            disabled={busy}
            onFocus={() => swipe.openRight()}
            onPress={() => { swipe.close(); onDelete(); }}
          >
            <Text>{t('actions.delete')}</Text>
          </Button>
        </View>
      )}
    >
      {children}
    </Swipeable>
  );
}
