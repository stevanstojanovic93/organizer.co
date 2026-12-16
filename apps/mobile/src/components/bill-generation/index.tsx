import { useState } from 'react';
import { View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, palette, Text } from '@organizer/ui';
import { periodLabel } from '@/lib/bill-document';
import { previousMonth, shiftMonth } from '@/lib/bill-model';
import { useBuildingBills, useLatestBillPeriod } from '@/lib/building-billing';
import { useTheme } from '@/providers/theme-provider';
import { ApartmentRegister } from './apartment-register';
import { BillGenerator } from './bill-generator';
import { MonthBills } from './month-bills';

/** Admin section for monthly building bills: month, generation, payment status and the apartment register. */
export function BillGeneration({ isOwner }: { isOwner: boolean }) {
  const { t } = useTranslation('settings');
  const { scheme } = useTheme();
  const [period, setPeriod] = useState(previousMonth);
  const label = periodLabel(period);
  const bills = useBuildingBills(period);
  const latest = useLatestBillPeriod();
  const monthHasBills = (bills.data?.bills.length ?? 0) > 0;
  const laterExists = !!latest.data && latest.data > period;

  return (
    <>
      <Card>
        <View className="flex-row items-center justify-between gap-3">
          <Button variant="outline" size="icon" className="border-foreground/35" aria-label={t('bills.previousMonth')}
            onPress={() => setPeriod((current) => shiftMonth(current, -1))}>
            <ChevronLeft size={18} color={palette[scheme].foreground} />
          </Button>
          <View className="min-w-0 flex-1 items-center gap-1">
            <Text variant="muted">{t('bills.billingMonth')}</Text>
            <Text role="heading" className="text-lg font-semibold">{label}</Text>
          </View>
          <Button variant="outline" size="icon" className="border-foreground/35" aria-label={t('bills.nextMonth')}
            onPress={() => setPeriod((current) => shiftMonth(current, 1))}>
            <ChevronRight size={18} color={palette[scheme].foreground} />
          </Button>
        </View>
      </Card>
      <MonthBills period={period} periodLabel={label} isOwner={isOwner} isLatest={latest.data === period} />
      {isOwner && bills.isSuccess && !monthHasBills ? (
        laterExists ? (
          <Card><Text variant="muted">{t('bills.laterMonthExists', { period: periodLabel(latest.data!) })}</Text></Card>
        ) : <BillGenerator period={period} periodLabel={label} disabled={false} />
      ) : null}
      <ApartmentRegister isOwner={isOwner} />
    </>
  );
}
