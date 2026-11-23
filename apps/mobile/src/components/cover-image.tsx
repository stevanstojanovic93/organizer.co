import { useState } from 'react';
import { Image, View } from 'react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useTranslation } from 'react-i18next';

import { Button, Text } from '@organizer/ui';
import { useCoverUrl, type CoverInput } from '@/lib/cover-images';

export function CoverImage({ cover }: { cover: CoverInput }) {
  const { t } = useTranslation('common');
  const url = useCoverUrl(typeof cover === 'string' ? cover : null);
  const uri = typeof cover === 'string' ? url.data : cover?.uri;
  return uri ? (
    <Image
      source={{ uri }}
      accessibilityLabel={t('cover.label')}
      className="aspect-video w-full rounded-lg"
      resizeMode="cover"
    />
  ) : null;
}

export function CoverPicker({ value, onChange, disabled }: {
  value: CoverInput;
  onChange: (cover: CoverInput) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation(['common', 'settings']);
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState(false);
  const select = async () => {
    setSelecting(true);
    setError(false);
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!result.canceled && result.assets[0]) onChange(result.assets[0]);
    } catch {
      setError(true);
    } finally {
      setSelecting(false);
    }
  };

  return (
    <View className="gap-2">
      <CoverImage cover={value} />
      <View className="flex-row flex-wrap gap-2">
        <Button variant="outline" disabled={disabled} loading={selecting} onPress={() => void select()}>
          <Text>{t(value ? 'common:cover.change' : 'common:cover.add')}</Text>
        </Button>
        {value ? (
          <Button variant="ghost" disabled={disabled || selecting} onPress={() => { setError(false); onChange(null); }}>
            <Text>{t('common:cover.remove')}</Text>
          </Button>
        ) : null}
      </View>
      {error ? <Text role="alert" className="text-destructive">{t('settings:profile.photoError')}</Text> : null}
    </View>
  );
}
