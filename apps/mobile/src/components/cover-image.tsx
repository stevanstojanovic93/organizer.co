import { useState, type ReactNode } from 'react';
import { Image, Pressable, View } from 'react-native';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useTranslation } from 'react-i18next';

import { ImagePlus } from 'lucide-react-native';

import { Button, cn, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';
import { useCoverUrl, type CoverInput } from '@/lib/cover-images';

export function CoverImage({ cover, fallback = null, className }: { cover: CoverInput; fallback?: ReactNode; className?: string }) {
  const url = useCoverUrl(typeof cover === 'string' ? cover : null);
  const uri = typeof cover === 'string' ? url.data : cover?.uri;
  const frame = cn('aspect-video w-full overflow-hidden rounded-lg', className);

  if (uri) return <CoverPreview key={uri} uri={uri} frame={frame} fallback={fallback} />;
  if (typeof cover === 'string' && url.isPending) {
    return <View aria-hidden className={cn(frame, 'bg-muted web:motion-safe:animate-pulse')} />;
  }
  return fallback;
}

function CoverPreview({ uri, frame, fallback }: { uri: string; frame: string; fallback: ReactNode }) {
  const { t } = useTranslation('common');
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');

  if (status === 'failed') return fallback;
  return (
    <View className={cn(frame, status === 'loading' && 'bg-muted web:motion-safe:animate-pulse')}>
      <Image
        source={{ uri }}
        accessibilityLabel={t('cover.label')}
        className={cn('h-full w-full', status === 'loading' && 'opacity-0')}
        resizeMode="cover"
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('failed')}
      />
    </View>
  );
}

export function CoverPicker({ value, onChange, disabled }: {
  value: CoverInput;
  onChange: (cover: CoverInput) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation(['common', 'settings']);
  const { scheme } = useTheme();
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState(false);
  const select = async () => {
    setSelecting(true);
    setError(false);
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!result.canceled && result.assets[0]) onChange(result.assets[0]);
    } catch {
      setError(true);
    } finally {
      setSelecting(false);
    }
  };

  return (
    <View className="gap-2">
      <CoverImage cover={value} fallback={
        <Pressable
          role="button"
          disabled={disabled || selecting}
          onPress={() => void select()}
          className="aspect-video w-full items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
        >
          <ImagePlus size={24} color={palette[scheme].mutedForeground} />
          <Text>{t(value ? 'common:cover.change' : 'common:cover.add')}</Text>
        </Pressable>
      } />
      {value ? (
        <View className="flex-row gap-2">
          <Button className="flex-1" size="sm" variant="outline" disabled={disabled} loading={selecting} onPress={() => void select()}>
            <Text>{t('common:cover.change')}</Text>
          </Button>
          <Button className="flex-1" size="sm" variant="ghost" disabled={disabled || selecting} onPress={() => { setError(false); onChange(null); }}>
            <Text>{t('common:cover.remove')}</Text>
          </Button>
        </View>
      ) : null}
      {error ? <Text role="alert" className="text-destructive">{t('settings:profile.photoError')}</Text> : null}
    </View>
  );
}
