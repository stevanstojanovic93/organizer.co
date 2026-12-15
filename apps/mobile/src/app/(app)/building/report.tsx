import { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { ImagePlus } from 'lucide-react-native';
import { launchImageLibraryAsync, type ImagePickerAsset } from 'expo-image-picker';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Card, Input, palette, Text } from '@organizer/ui';

import { ChoiceDropdown } from '@/components/choice-dropdown';
import { MainScreen } from '@/components/main-screen';
import { buildingPriorities, type BuildingPriority, useReportBuildingIssue } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { useTheme } from '@/providers/theme-provider';

const lineHeight = 24;
const minHeight = 5 * lineHeight + 18;
const maxHeight = 8 * lineHeight + 18;

export default function ReportIssue() {
  const { t } = useTranslation(['common', 'errors']);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<BuildingPriority>('medium');
  const [contentHeight, setContentHeight] = useState(0);
  const [photo, setPhoto] = useState<ImagePickerAsset | null>(null);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const { scheme } = useTheme();
  const report = useReportBuildingIssue();
  const web = Platform.OS === 'web';
  const height = Math.min(maxHeight, Math.max(minHeight, contentHeight));

  async function choosePhoto() {
    setPickingPhoto(true);
    setPhotoError(false);
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'] });
      if (!result.canceled) setPhoto(result.assets[0] ?? null);
    } catch {
      setPhotoError(true);
    } finally {
      setPickingPhoto(false);
    }
  }

  return (
    <MainScreen title={t('common:building.report')}>
      <Card className="gap-6">
        <View className="gap-2">
          <Text variant="label">{t('common:building.issueTitle')}</Text>
          <Input value={title} onChangeText={setTitle} maxLength={120}
            accessibilityLabel={t('common:building.issueTitle')} editable={!report.isPending} />
        </View>
        <View className="gap-2">
          <Text variant="label">{t('common:building.description')}</Text>
          <Input multiline textAlignVertical="top" maxLength={4000} value={description}
            accessibilityLabel={t('common:building.description')} editable={!report.isPending}
            className="py-2 web:h-auto web:resize-none web:[field-sizing:content]"
            style={{ height: web ? undefined : height, minHeight, maxHeight, lineHeight }}
            scrollEnabled={web || height === maxHeight}
            onContentSizeChange={(event) => setContentHeight(event.nativeEvent.contentSize.height)}
            onChangeText={setDescription} />
        </View>
        <View className="gap-2">
          <Text variant="label">{t('common:building.priority')}</Text>
          <ChoiceDropdown label={t('common:building.priority')} required value={priority} fitContent
            options={buildingPriorities.map((value) => ({ value, label: t(`common:building.${value}`) }))}
            onChange={(value) => { if (value) setPriority(value); }} />
          {priority === 'critical' ? <Text variant="muted">{t('common:building.urgent')}</Text> : null}
        </View>
        <View className="gap-2">
          <Text variant="label">{t('common:building.attachPhoto')}</Text>
          {photo ? (
            <View className="flex-row flex-wrap items-center gap-3">
              <Image source={{ uri: photo.uri }} accessibilityLabel={t('common:building.issuePhoto')}
                className="h-20 w-20 rounded-md bg-muted" />
              <Button variant="outline" disabled={report.isPending} onPress={() => setPhoto(null)}>
                <Text>{t('common:building.removePhoto')}</Text>
              </Button>
            </View>
          ) : (
            <Button variant="outline" className="self-start" disabled={report.isPending}
              loading={pickingPhoto} onPress={() => void choosePhoto()}>
              <ImagePlus size={18} color={palette[scheme].foreground} />
              <Text>{t('common:building.choosePhoto')}</Text>
            </Button>
          )}
          {photoError ? <Text role="alert" className="text-destructive">{t('errors:generic')}</Text> : null}
        </View>
        {report.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(report.error))}</Text> : null}
        <Button disabled={!title.trim() || !description.trim() || pickingPhoto} loading={report.isPending} onPress={() => report.mutate(
          { title: title.trim(), description: description.trim(), priority, photo },
          { onSuccess: () => {
            setTitle('');
            setDescription('');
            setContentHeight(0);
            setPriority('medium');
            setPhoto(null);
            router.replace({ pathname: '/building/issues', params: { submitted: '1' } });
          } },
        )}>
          <Text>{t('common:building.submit')}</Text>
        </Button>
      </Card>
    </MainScreen>
  );
}
