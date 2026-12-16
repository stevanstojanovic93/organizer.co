import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, CardTitle, cn, Input, palette, Text } from '@organizer/ui';
import { SegmentedControl } from '@/components/segmented-control';
import {
  addDays, displayDate, parseDisplayDate, type ServiceBasis, type ServiceInput, STANDARD_SERVICES, today,
} from '@/lib/bill-model';
import { useBuildingApartments, useGenerateBuildingBills, useLatestBillServices } from '@/lib/building-billing';
import { errorMessageKey } from '@/lib/errors';
import { useTheme } from '@/providers/theme-provider';

type CustomLine = { key: number; label: string; unit: string; price: string; basis: ServiceBasis; apartmentIds: string[] | null };

const decimal = (value: string) => value.trim().replace(',', '.');
const validPrice = (value: string) => /^\d+(\.\d{1,2})?$/.test(decimal(value));
let nextKey = 1;

export function BillGenerator({ period, periodLabel, disabled }: { period: string; periodLabel: string; disabled: boolean }) {
  const { t } = useTranslation(['settings', 'errors']);
  const { scheme } = useTheme();
  const latest = useLatestBillServices();
  const apartments = useBuildingApartments();
  const generate = useGenerateBuildingBills();
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState<CustomLine[]>([]);
  const [issuedOn, setIssuedOn] = useState(displayDate(today()));
  const [dueOn, setDueOn] = useState(displayDate(addDays(today(), 11)));

  useEffect(() => {
    if (!latest.data) return;
    setPrices((current) => {
      const next = { ...current };
      for (const [label, price] of Object.entries(latest.data)) next[label] ??= String(price);
      return next;
    });
  }, [latest.data]);

  const issued = parseDisplayDate(issuedOn);
  const due = parseDisplayDate(dueOn);
  const standardValid = STANDARD_SERVICES.every(({ label }) => validPrice(prices[label] ?? ''));
  const customValid = custom.every((line) => line.label.trim() && validPrice(line.price)
    && (line.apartmentIds === null || line.apartmentIds.length > 0));
  const datesValid = !!issued && !!due && due >= issued;
  const hasApartments = (apartments.data ?? []).some((apartment) => apartment.active);
  const canGenerate = !disabled && standardValid && customValid && datesValid && hasApartments;

  const services: ServiceInput[] = [
    ...STANDARD_SERVICES.map((service) => ({
      ...service, price: Number(decimal(prices[service.label] ?? '0')), apartmentIds: null,
    })),
    ...custom.map(({ label, unit, price, basis, apartmentIds }) => ({
      label: label.trim(), unit: unit.trim() || 'KOM', price: Number(decimal(price)), basis, apartmentIds,
    })),
  ];
  const updateLine = (key: number, change: Partial<CustomLine>) =>
    setCustom((lines) => lines.map((line) => (line.key === key ? { ...line, ...change } : line)));

  return (
    <Card className="gap-6">
      <CardTitle divided>{t('settings:bills.servicesTitle', { period: periodLabel })}</CardTitle>
      {STANDARD_SERVICES.map(({ label, unit }) => (
        <View key={label} className="gap-2">
          <Text variant="label">{label}</Text>
          <Input value={prices[label] ?? ''} onChangeText={(value) => setPrices((current) => ({ ...current, [label]: value }))}
            accessibilityLabel={t('settings:bills.priceFor', { service: label, unit })} placeholder={t('settings:bills.pricePlaceholder', { unit })}
            inputMode="decimal" keyboardType="decimal-pad" maxLength={12} editable={!disabled} />
        </View>
      ))}

      {custom.map((line) => (
        <View key={line.key} className="gap-4 rounded-lg border border-border p-3">
          <View className="flex-row items-center justify-between gap-3">
            <Text className="font-semibold">{t('settings:bills.customService')}</Text>
            <Button variant="destructiveOutline" size="icon" aria-label={t('settings:bills.removeService')}
              onPress={() => setCustom((lines) => lines.filter(({ key }) => key !== line.key))}>
              <Trash2 size={18} color={palette[scheme].destructive} />
            </Button>
          </View>
          <View className="gap-2">
            <Text variant="label">{t('settings:bills.serviceName')}</Text>
            <Input value={line.label} onChangeText={(label) => updateLine(line.key, { label })} maxLength={120}
              accessibilityLabel={t('settings:bills.serviceName')} />
          </View>
          <View className="flex-row gap-3">
            <View className="flex-1 gap-2">
              <Text variant="label">{t('settings:bills.price')}</Text>
              <Input value={line.price} onChangeText={(price) => updateLine(line.key, { price })} inputMode="decimal"
                keyboardType="decimal-pad" maxLength={12} accessibilityLabel={t('settings:bills.price')} />
            </View>
            <View className="w-24 gap-2">
              <Text variant="label">{t('settings:bills.unit')}</Text>
              <Input value={line.unit} onChangeText={(unit) => updateLine(line.key, { unit })} maxLength={10}
                autoCapitalize="characters" accessibilityLabel={t('settings:bills.unit')} />
            </View>
          </View>
          <SegmentedControl label={t('settings:bills.quantity')} value={line.basis}
            onChange={(basis) => updateLine(line.key, { basis, unit: basis === 'one' ? line.unit : 'M2' })}
            options={[
              { value: 'one', label: t('settings:bills.basisOne') },
              { value: 'area', label: t('settings:bills.basisArea') },
              { value: 'parking', label: t('settings:bills.basisParking') },
            ]} />
          <SegmentedControl label={t('settings:bills.appliesTo')} value={line.apartmentIds === null ? 'all' : 'some'}
            onChange={(scope) => updateLine(line.key, { apartmentIds: scope === 'all' ? null : [] })}
            options={[
              { value: 'all', label: t('settings:bills.allApartments') },
              { value: 'some', label: t('settings:bills.selectedApartments') },
            ]} />
          {line.apartmentIds !== null ? (
            <View className="flex-row flex-wrap gap-2" role="group" aria-label={t('settings:bills.selectedApartments')}>
              {(apartments.data ?? []).filter(({ active }) => active).map((apartment) => {
                const selected = line.apartmentIds?.includes(apartment.id) ?? false;
                return (
                  <Pressable key={apartment.id} role="checkbox" aria-checked={selected}
                    aria-label={t('settings:bills.apartmentNumber', { number: apartment.number })}
                    onPress={() => updateLine(line.key, {
                      apartmentIds: selected
                        ? line.apartmentIds!.filter((id) => id !== apartment.id)
                        : [...line.apartmentIds!, apartment.id],
                    })}
                    className={cn('min-h-touch min-w-11 items-center justify-center rounded-full border px-3',
                      selected ? 'border-primary bg-primary' : 'border-input bg-card')}>
                    <Text className={cn('font-semibold', selected && 'text-primary-foreground')}>{apartment.number}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ))}

      <Button variant="outline" className="border-foreground/35" disabled={disabled}
        onPress={() => setCustom((lines) => [...lines, { key: nextKey++, label: '', unit: 'KOM', price: '', basis: 'one', apartmentIds: null }])}>
        <Plus size={18} color={palette[scheme].foreground} />
        <Text>{t('settings:bills.addService')}</Text>
      </Button>

      <View className="flex-row gap-3">
        <View className="flex-1 gap-2">
          <Text variant="label">{t('settings:bills.issuedOn')}</Text>
          <Input value={issuedOn} onChangeText={(value) => {
            setIssuedOn(value);
            const parsed = parseDisplayDate(value);
            if (parsed) setDueOn(displayDate(addDays(parsed, 11)));
          }} placeholder="DD.MM.YYYY" maxLength={10} inputMode="numeric" invalid={!issued}
            accessibilityLabel={t('settings:bills.issuedOn')} />
        </View>
        <View className="flex-1 gap-2">
          <Text variant="label">{t('settings:bills.dueOn')}</Text>
          <Input value={dueOn} onChangeText={setDueOn} placeholder="DD.MM.YYYY" maxLength={10} inputMode="numeric"
            invalid={!due || (!!issued && due < issued)} accessibilityLabel={t('settings:bills.dueOn')} />
        </View>
      </View>
      {!datesValid ? <Text role="alert" className="text-destructive">{t('settings:bills.invalidDates')}</Text> : null}
      {!hasApartments && apartments.isSuccess ? <Text variant="muted">{t('settings:bills.needApartments')}</Text> : null}
      {generate.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(generate.error))}</Text> : null}

      <Button size="lg" loading={generate.isPending} disabled={!canGenerate}
        onPress={() => issued && due && generate.mutate({ period, services, issuedOn: issued, dueOn: due })}>
        <Text>{t('settings:bills.generate', { period: periodLabel })}</Text>
      </Button>
    </Card>
  );
}
