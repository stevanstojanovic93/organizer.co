import { useState } from 'react';
import { View } from 'react-native';
import { Printer, Trash2, TriangleAlert } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Badge, Button, Card, CardHeader, CardRows, CardTitle, palette, Text } from '@organizer/ui';
import { ConfirmButton } from '@/components/confirm-button';
import { SegmentedControl } from '@/components/segmented-control';
import { renderBillsHtml } from '@/lib/bill-document';
import type { BuildingBill } from '@/lib/bill-model';
import { useBuildingDetails } from '@/lib/building';
import { useBuildingApartments, useBuildingBills, useDeleteBuildingBills, useSetBuildingBillPaid } from '@/lib/building-billing';
import { errorMessageKey } from '@/lib/errors';
import { printBills } from '@/lib/print-bills';
import { useTheme } from '@/providers/theme-provider';

const money = (value: number) =>
  Number(value).toLocaleString('sr-Latn-RS', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function MonthBills({ period, periodLabel, isOwner, isLatest }: {
  period: string; periodLabel: string; isOwner: boolean; isLatest: boolean;
}) {
  const { t } = useTranslation(['settings', 'errors']);
  const { scheme } = useTheme();
  const colors = palette[scheme];
  const bills = useBuildingBills(period);
  const apartments = useBuildingApartments();
  const details = useBuildingDetails();
  const setPaid = useSetBuildingBillPaid();
  const remove = useDeleteBuildingBills();
  const [printing, setPrinting] = useState<string>();
  const [printError, setPrintError] = useState(false);
  const numbers = new Map(apartments.data?.map(({ id, number }) => [id, number]));
  const list = [...(bills.data?.bills ?? [])].sort((a, b) => (numbers.get(a.apartment_id) ?? 0) - (numbers.get(b.apartment_id) ?? 0));
  const error = bills.error ?? setPaid.error ?? remove.error;

  const print = async (key: string, items: BuildingBill[]) => {
    if (!details.data || items.length === 0) return;
    setPrinting(key);
    setPrintError(false);
    try {
      await printBills(await renderBillsHtml(items, details.data),
        items.length === 1 ? `Racun ${items[0]!.invoice_number}` : `Racuni ${periodLabel}`);
    } catch {
      setPrintError(true);
    } finally {
      setPrinting(undefined);
    }
  };

  if (bills.isSuccess && list.length === 0) return null;

  return (
    <Card>
      <CardHeader divided className="flex-row items-center justify-between gap-3">
        <CardTitle className="shrink">{t('settings:bills.monthBills', { period: periodLabel })}</CardTitle>
        <Button variant="outline" size="sm" className="border-foreground/35" loading={printing === 'all'}
          disabled={!details.data || list.length === 0} onPress={() => void print('all', list)}>
          <Printer size={18} color={colors.foreground} />
          <Text>{t('settings:bills.printAll')}</Text>
        </Button>
      </CardHeader>
      {error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(error))}</Text> : null}
      {printError ? <Text role="alert" className="text-destructive">{t('settings:bills.printError')}</Text> : null}
      <Text variant="muted">
        {t('settings:bills.monthSummary', {
          count: list.length,
          paid: list.filter((bill) => bill.paid_at).length,
          total: money(list.reduce((sum, bill) => sum + Number(bill.total), 0)),
        })}
      </Text>
      <CardRows>
        {list.map((bill) => {
          const previous = bills.data?.previous.get(bill.apartment_id);
          const staleDebt = Number(bill.previous_debt) > 0 && !!previous?.paid_at;
          return (
            <View key={bill.id} className="gap-3">
              <View className="flex-row items-start gap-3">
                <Text className="w-10 font-semibold">{numbers.get(bill.apartment_id) ?? '–'}</Text>
                <View className="min-w-0 flex-1 gap-1">
                  <Text wrapLongWords>{bill.recipient_name}</Text>
                  <Text variant="muted">{bill.payment_reference}</Text>
                  <Text className="font-semibold">{money(bill.total)} RSD</Text>
                  {Number(bill.previous_debt) > 0 ? (
                    <Text variant="muted">{t('settings:bills.includesDebt', { amount: money(bill.previous_debt) })}</Text>
                  ) : null}
                </View>
                <Button variant="outline" size="icon" className="border-foreground/35" loading={printing === bill.id}
                  aria-label={t('settings:bills.printBill', { number: numbers.get(bill.apartment_id) ?? '' })}
                  disabled={!details.data} onPress={() => void print(bill.id, [bill])}>
                  <Printer size={18} color={colors.foreground} />
                </Button>
              </View>
              {staleDebt ? (
                <View className="flex-row items-center gap-2">
                  <TriangleAlert size={18} color={colors.destructive} />
                  <Badge variant="destructive"><Text>{t('settings:bills.staleDebt')}</Text></Badge>
                </View>
              ) : null}
              {isOwner ? (
                <SegmentedControl label={t('settings:bills.paymentStatus', { number: numbers.get(bill.apartment_id) ?? '' })}
                  value={bill.paid_at ? 'paid' : 'unpaid'}
                  onChange={(value) => setPaid.mutate({ id: bill.id, paid: value === 'paid' })}
                  options={[
                    { value: 'unpaid', label: t('settings:bills.unpaid') },
                    { value: 'paid', label: t('settings:bills.paid') },
                  ]} />
              ) : (
                <Badge variant={bill.paid_at ? 'secondary' : 'destructive'} className="self-start">
                  <Text>{t(bill.paid_at ? 'settings:bills.paid' : 'settings:bills.unpaid')}</Text>
                </Badge>
              )}
            </View>
          );
        })}
      </CardRows>
      {isOwner && isLatest ? (
        <ConfirmButton loading={remove.isPending} message={t('settings:bills.deleteMonthConfirm', { period: periodLabel })}
          onConfirm={() => remove.mutate(period)}>
          <Trash2 size={18} color={colors.destructive} />
          <Text>{t('settings:bills.deleteMonth', { period: periodLabel })}</Text>
        </ConfirmButton>
      ) : null}
    </Card>
  );
}
