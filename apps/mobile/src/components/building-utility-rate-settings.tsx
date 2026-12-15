import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, CardTitle, Input, Text } from '@organizer/ui';

import { rateUtilities, type UtilityRates, useBuildingUtilityRates, useSaveBuildingUtilityRates } from '@/lib/building-utility-rates';
import { errorMessageKey } from '@/lib/errors';

type Feedback = { message: string; failed?: boolean };

export function BuildingUtilityRateSettings({ onFeedback }: { onFeedback: (feedback: Feedback) => void }) {
  const { t } = useTranslation(['common', 'errors']);
  const rates = useBuildingUtilityRates();

  return (
    <Card>
      <CardTitle divided>{t('common:building.utilityRates.title')}</CardTitle>
      {rates.data ? <RateFields key={JSON.stringify(rates.data)} rates={rates.data} onFeedback={onFeedback} />
        : rates.isError ? <Text role="alert" className="text-destructive">{t(errorMessageKey(rates.error))}</Text>
          : <Text role="status">{t('common:states.loading')}</Text>}
    </Card>
  );
}

function RateFields({ rates, onFeedback }: { rates: UtilityRates; onFeedback: (feedback: Feedback) => void }) {
  const { t } = useTranslation(['common', 'errors']);
  const save = useSaveBuildingUtilityRates();
  const [form, setForm] = useState(() => ({
    water: rates.water?.toString() ?? '',
    gas: rates.gas?.toString() ?? '',
  }));
  const values: UtilityRates = { ...rates };
  let invalid = false;
  for (const utility of rateUtilities) {
    const value = form[utility];
    invalid ||= /[.,]$/.test(value);
    values[utility] = value ? Number(value.replace(',', '.')) : null;
  }
  const changed = rateUtilities.some((utility) => values[utility] !== rates[utility]);

  return (
    <>
      {rateUtilities.map((utility) => {
        const label = t(`common:building.utilityRates.${utility}`);
        const invalidValue = /[.,]$/.test(form[utility]);
        return (
          <View key={utility} className="gap-2">
            <Text variant="label">{label}</Text>
            <Input accessibilityLabel={label} inputMode="decimal" value={form[utility]} invalid={invalidValue}
              editable={!save.isPending} onChangeText={(value) => {
                if (/^(?:\d{1,6}(?:[.,]\d{0,2})?)?$/.test(value)) setForm((current) => ({ ...current, [utility]: value }));
              }} />
            {invalidValue ? <Text role="alert" className="text-destructive">{t('common:building.utilityRates.invalid')}</Text> : null}
          </View>
        );
      })}
      <Button disabled={!changed || invalid} loading={save.isPending} onPress={() => save.mutate(values, {
        onSuccess: () => onFeedback({ message: t('common:saved') }),
        onError: (error) => onFeedback({ message: t(errorMessageKey(error)), failed: true }),
      })}>
        <Text>{t('common:save')}</Text>
      </Button>
    </>
  );
}
