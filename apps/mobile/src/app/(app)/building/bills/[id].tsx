import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Badge, Card, CardHeader, CardTitle, Text } from '@organizer/ui';

import { BottomNav } from '@/components/bottom-nav';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { getBuildingBills } from '@/lib/building-bills';

export default function BuildingBillDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation('common');
  const bill = getBuildingBills(i18n.language).find((item) => item.id === id);

  return (
    <Screen header={<SubHeader title={t('building.billDetails')} fallback="/building/bills" />} footer={<BottomNav />}>
      <Card>
        {bill ? (
          <>
            <CardHeader divided className="flex-row items-center justify-between gap-3">
              <CardTitle className="min-w-0 flex-1">{bill.dateLabel}</CardTitle>
              <Badge className="shrink-0 self-center" variant={bill.status === 'paid' ? 'secondary' : 'destructive'}>
                <Text>{t(`building.${bill.status}`)}</Text>
              </Badge>
            </CardHeader>
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text>{t('building.sampleMaintenanceBill')}</Text>
              <Text variant="muted">{bill.amount}</Text>
            </View>
          </>
        ) : (
          <Text variant="muted">{t('building.billNotFound')}</Text>
        )}
      </Card>
    </Screen>
  );
}
