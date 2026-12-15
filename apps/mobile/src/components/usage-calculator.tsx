import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Box, Zap } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, CardHeader, CardRows, CardTitle, Input, palette, Text } from '@organizer/ui';

import { ChoiceDropdown } from '@/components/choice-dropdown';
import { useBuildingUtilityRates } from '@/lib/building-utility-rates';
import { secureStorage } from '@/lib/secure-storage';
import { useTheme } from '@/providers/theme-provider';

export type UsageUtility = 'electricity' | 'water' | 'gas';

type Ledger = { baseline: number | null; readings: Record<string, number> };

// Store readings as thousandths to keep subtraction exact.
function parseReading(value: string) {
  return /^\d{1,9}(?:[.,]\d{1,3})?$/.test(value)
    ? Math.round(Number(value.replace(',', '.')) * 1000)
    : null;
}

export function UsageCalculator({ utility, userId }: { utility: UsageUtility; userId: string }) {
  const { t, i18n } = useTranslation('common');
  const { scheme } = useTheme();
  const UnitIcon = utility === 'electricity' ? Zap : Box;
  const locale = i18n.language === 'sr-Latn' ? 'sr-Latn-RS' : 'en-GB';
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  const readingFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const unit = utility === 'electricity' ? 'kWh' : 'm³';
  const rates = useBuildingUtilityRates(utility !== 'electricity');
  const rate = utility === 'electricity' ? null : rates.data?.[utility];
  const key = `building-usage.${userId}.${utility}`;
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - index - 1, 1);
    return {
      value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      label: monthFormat.format(date),
    };
  });
  const [month, setMonth] = useState(months[0]!.value);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [baselineText, setBaselineText] = useState('');
  const [readingText, setReadingText] = useState('');
  const [calculated, setCalculated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const raw = Platform.OS === 'web' ? globalThis.localStorage.getItem(key) : await secureStorage.getItem(key);
        const saved: Ledger = raw ? JSON.parse(raw) : { baseline: null, readings: {} };
        if (active) {
          setLedger(saved);
          setBaselineText(saved.baseline === null ? '' : String(saved.baseline / 1000));
        }
      } catch {
        if (active) setStorageError(true);
      }
    }
    void load();
    return () => { active = false; };
  }, [key]);

  async function save(next: Ledger) {
    setSaving(true);
    setStorageError(false);
    try {
      const serialized = JSON.stringify(next);
      if (Platform.OS === 'web') globalThis.localStorage.setItem(key, serialized);
      else await secureStorage.setItem(key, serialized);
      setLedger(next);
      setCalculated(false);
    } catch {
      setStorageError(true);
    } finally {
      setSaving(false);
    }
  }

  if (!ledger) {
    return <Text role={storageError ? 'alert' : 'status'}>{storageError ? t('building.consumption.storageError') : t('states.loading')}</Text>;
  }

  const readings = Object.entries(ledger.readings).sort(([left], [right]) => left.localeCompare(right));
  const baseline = parseReading(baselineText);
  const reading = parseReading(readingText);
  const firstReading = readings[0]?.[1];
  const baselineOutOfRange = baseline !== null && firstReading !== undefined && baseline > firstReading;
  const previousReading = [...readings].reverse().find(([period]) => period < month)?.[1] ?? ledger.baseline;
  const nextReading = readings.find(([period]) => period > month)?.[1];
  const readingOutOfRange = reading !== null && previousReading !== null
    && (reading < previousReading || (nextReading !== undefined && reading > nextReading));
  const usage = reading !== null && previousReading !== null && !readingOutOfRange ? reading - previousReading : null;
  const formatUsage = (value: number) => `${readingFormat.format(value / 1000)} ${unit}`;
  const baselineLabel = t('building.consumption.initialReading');
  const monthLabel = t('building.consumption.month');
  const readingLabel = t(`building.consumption.currentReading.${utility}`);
  const readingPattern = /^(?:\d{1,9}(?:[.,]\d{0,3})?)?$/;

  return (
    <>
      <Card>
        <View className="gap-2">
          <Text variant="label">{baselineLabel}</Text>
          <Input accessibilityLabel={baselineLabel} inputMode="decimal" value={baselineText} editable={!saving}
            invalid={baselineOutOfRange} onChangeText={(value) => { if (readingPattern.test(value)) setBaselineText(value); }} />
          {baselineOutOfRange ? <Text role="alert" className="text-destructive">{t('building.consumption.baselineRange')}</Text> : null}
        </View>
        <Button disabled={baseline === null || baseline === ledger.baseline || baselineOutOfRange || saving}
          onPress={() => { if (baseline !== null) void save({ ...ledger, baseline }); }}>
          <Text>{t('save')}</Text>
        </Button>
      </Card>

      <Card>
        <CardTitle divided>{t('building.consumption.calculateTitle')}</CardTitle>
        <View className="gap-2">
          <Text variant="label">{monthLabel}</Text>
          <ChoiceDropdown label={monthLabel} options={months} value={month} required
            onChange={(value) => { if (value) { setMonth(value); setCalculated(false); } }} />
        </View>
        <View className="gap-2">
          <Text variant="label">{readingLabel}</Text>
          <Input accessibilityLabel={readingLabel} inputMode="decimal" value={readingText} editable={!saving}
            invalid={readingOutOfRange} onChangeText={(value) => {
              if (readingPattern.test(value)) { setReadingText(value); setCalculated(false); }
            }} />
          {readingOutOfRange ? <Text role="alert" className="text-destructive">{t('building.consumption.readingRange')}</Text> : null}
        </View>
        <Button className="bg-accent" disabled={usage === null || saving} onPress={() => setCalculated(true)}>
          <Text className="text-accent-foreground">{t('building.consumption.calculate')}</Text>
        </Button>
        {calculated && usage !== null && reading !== null ? (
          <>
            <View className="gap-2">
              <Text variant="label">{t('building.consumption.result')}</Text>
              <View role="status" className="min-h-11 flex-row items-center gap-3 rounded-full border border-input bg-white px-4 dark:bg-muted">
                <View aria-hidden><UnitIcon size={18} color={palette[scheme].mutedForeground} /></View>
                <Text>{formatUsage(usage)}</Text>
              </View>
            </View>
            <Button disabled={saving || ledger.readings[month] === reading}
              onPress={() => void save({ ...ledger, readings: { ...ledger.readings, [month]: reading } })}>
              <Text>{t('building.consumption.record')}</Text>
            </Button>
          </>
        ) : null}
        {storageError ? <Text role="alert" className="text-destructive">{t('building.consumption.storageError')}</Text> : null}
      </Card>

      <Card>
        <CardHeader divided className="flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{t('building.consumption.history')}</CardTitle>
          {rate != null ? (
            <Text variant="muted" className="ml-auto">
              {readingFormat.format(rate)} {t('building.utilityRates.priceUnit')}
            </Text>
          ) : null}
        </CardHeader>
        {readings.length && ledger.baseline !== null ? (
          <CardRows>
            {readings.map(([period, value], index) => ({
              period,
              amount: value - (readings[index - 1]?.[1] ?? ledger.baseline ?? 0),
            })).reverse().map(({ period, amount }) => (
              <View key={period} className="flex-row flex-wrap items-center justify-between gap-2">
                <Text>{monthFormat.format(new Date(`${period}-01T12:00:00`))}</Text>
                <Text>{formatUsage(amount)}</Text>
              </View>
            ))}
          </CardRows>
        ) : <Text variant="muted">{t('building.consumption.empty')}</Text>}
      </Card>
    </>
  );
}
