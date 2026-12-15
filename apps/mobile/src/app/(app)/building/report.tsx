import { useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Card, CardTitle, Input, Text } from '@organizer/ui';

import { ChoiceDropdown } from '@/components/choice-dropdown';
import { MainScreen } from '@/components/main-screen';
import { buildingPriorities, type BuildingPriority, useReportBuildingIssue } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';

const lineHeight = 24;
const minHeight = 5 * lineHeight + 18;
const maxHeight = 8 * lineHeight + 18;

export default function ReportIssue() {
  const { t } = useTranslation(['common', 'errors']);
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<BuildingPriority>('medium');
  const [contentHeight, setContentHeight] = useState(0);
  const report = useReportBuildingIssue();
  const web = Platform.OS === 'web';
  const height = Math.min(maxHeight, Math.max(minHeight, contentHeight));

  return (
    <MainScreen title={t('common:building.report')}>
      <Card className="gap-6">
        <CardTitle divided>{t('common:building.report')}</CardTitle>
        <Button variant="outline" onPress={() => router.navigate('/building/issues')}>
          <Text>{t('common:building.checkIssues')}</Text>
        </Button>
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
        {report.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(report.error))}</Text> : null}
        <Button disabled={!description.trim()} loading={report.isPending} onPress={() => report.mutate(
          { description: description.trim(), priority },
          { onSuccess: () => {
            setDescription('');
            setContentHeight(0);
            setPriority('medium');
            router.replace({ pathname: '/building/issues', params: { submitted: '1' } });
          } },
        )}>
          <Text>{t('common:building.submit')}</Text>
        </Button>
      </Card>
    </MainScreen>
  );
}
