import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { BadgeCheck, Building2, FileDigit, Hash, Landmark, MapPin, MapPinned, Mailbox, ReceiptText, Phone, UserRound } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, CardTitle, Input, palette, Text } from '@organizer/ui';

import { BuildingUtilityRateSettings } from '@/components/building-utility-rate-settings';
import { FeedbackToast } from '@/components/feedback-toast';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { buildingContacts, buildingOrgId, type BuildingDetails, useBuildingDetails, useSaveBuildingDetails } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';
import { useTheme } from '@/providers/theme-provider';

const buildingFields = [
  { key: 'legal_name', maxLength: 160, icon: Building2 },
  { key: 'pib', maxLength: 9, icon: Hash, numeric: true },
  { key: 'registration_number', maxLength: 8, icon: FileDigit, numeric: true },
  { key: 'identification_mark', maxLength: 120, icon: BadgeCheck },
  { key: 'street', maxLength: 160, icon: MapPin },
  { key: 'postal_code', maxLength: 5, icon: Mailbox, numeric: true },
  { key: 'city', maxLength: 80, icon: MapPinned },
  { key: 'manager', maxLength: 120, icon: UserRound },
  { key: 'bank_accounts', maxLength: 500, icon: Landmark },
  { key: 'payment_code', maxLength: 3, icon: ReceiptText, numeric: true },
] as const;

type SaveFeedback = { message: string; failed?: boolean };

export default function BuildingSettings() {
  const { t } = useTranslation(['common', 'errors']);
  const org = useMyOrg();
  const authorized = org.data?.id === buildingOrgId && (org.data.role === 'owner' || org.data.role === 'admin');
  const details = useBuildingDetails(authorized);
  const [feedback, setFeedback] = useState<SaveFeedback>();

  useEffect(() => {
    if (!feedback) return;
    const timeout = setTimeout(() => setFeedback(undefined), feedback.failed ? 5000 : 3500);
    return () => clearTimeout(timeout);
  }, [feedback]);

  if (org.isLoading || (authorized && details.isPending)) return <LoadingScreen />;
  if (!authorized) return <Redirect href="/profile" />;
  return (
    <View className="relative flex-1">
      <Screen header={<SubHeader title={t('common:building.settings')} fallback="/profile" />}>
        {details.data ? <DetailsForm details={details.data} onFeedback={setFeedback} /> : (
          <Text role="alert" className="text-destructive">{t(errorMessageKey(details.error))}</Text>
        )}
        {org.data?.role === 'owner' ? <BuildingUtilityRateSettings onFeedback={setFeedback} /> : null}
      </Screen>
      {feedback ? <FeedbackToast {...feedback} /> : null}
    </View>
  );
}

function normalizePhone(value: string) {
  return value.replace(/[\s()-]/g, '');
}

function DetailsForm({ details, onFeedback }: {
  details: BuildingDetails;
  onFeedback: (feedback: SaveFeedback) => void;
}) {
  const { t } = useTranslation(['common', 'errors']);
  const { scheme } = useTheme();
  const [form, setForm] = useState(details);
  const [saved, setSaved] = useState(details);
  const saveDetails = useSaveBuildingDetails();
  const saveContacts = useSaveBuildingDetails();
  const saveFeedback = {
    onSuccess: (_data: void, changes: Partial<BuildingDetails>) => {
      setSaved((current) => ({ ...current, ...changes }));
      onFeedback({ message: t('common:saved') });
    },
    onError: (error: unknown) => onFeedback({ message: t(errorMessageKey(error)), failed: true }),
  };

  const detailChanges: Partial<BuildingDetails> = {};
  for (const { key } of buildingFields) {
    const value = form[key].trim();
    if (value !== saved[key].trim()) detailChanges[key] = value;
  }

  const contactChanges: Partial<BuildingDetails> = {};
  const invalidPhones: (typeof buildingContacts)[number][] = [];
  for (const field of buildingContacts) {
    const value = normalizePhone(form[field]);
    if (value !== normalizePhone(saved[field])) contactChanges[field] = value;
    if (!/^(?:[+]?[0-9]{3,20})?$/.test(value)) invalidPhones.push(field);
  }

  const invalidDigits: Partial<Record<(typeof buildingFields)[number]['key'], string>> = {};
  if (!/^([0-9]{9})?$/.test(form.pib.trim())) invalidDigits.pib = 'invalidPib';
  if (!/^([0-9]{5})?$/.test(form.postal_code.trim())) invalidDigits.postal_code = 'invalidPostalCode';
  if (!/^([0-9]{8})?$/.test(form.registration_number.trim())) invalidDigits.registration_number = 'invalidRegistrationNumber';
  if (!/^[12][0-9]{2}$/.test(form.payment_code.trim())) invalidDigits.payment_code = 'invalidPaymentCode';
  const canSaveDetails = Object.keys(detailChanges).length > 0 && !!form.street.trim()
    && Object.keys(invalidDigits).length === 0;
  const canSaveContacts = Object.keys(contactChanges).length > 0 && invalidPhones.length === 0;
  const change = (field: keyof BuildingDetails, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  return (
    <>
      <Card className="gap-6">
        <CardTitle divided>{t('common:building.details')}</CardTitle>
        {buildingFields.map(({ key, maxLength, icon: Icon, ...field }) => {
          const label = t(`common:building.${key}`);
          const errorKey = invalidDigits[key];
          const invalid = !!errorKey;
          const errorId = `building-${key}-error`;
          const value = key === 'bank_accounts' ? form[key].replace(/[\r\n]+/g, ' ') : form[key];

          return (
            <View key={key} className="gap-2">
              <Text variant="label">{label}</Text>
              <View className="relative">
                <Input value={value} onChangeText={(next) => change(key, next)}
                  maxLength={maxLength} className="pl-11"
                  inputMode={'numeric' in field ? 'numeric' : undefined} keyboardType={'numeric' in field ? 'number-pad' : undefined}
                  accessibilityLabel={label} editable={!saveDetails.isPending} invalid={invalid}
                  aria-describedby={invalid ? errorId : undefined} />
                <View className="absolute inset-y-0 left-0 w-11 items-center justify-center"
                  pointerEvents="none" aria-hidden>
                  <Icon size={18} color={palette[scheme].mutedForeground} />
                </View>
              </View>
              {invalid ? (
                <Text nativeID={errorId} role="alert" className="text-destructive">
                  {t(`common:building.${errorKey}`)}
                </Text>
              ) : null}
            </View>
          );
        })}
        <Button loading={saveDetails.isPending} disabled={!canSaveDetails}
          onPress={() => saveDetails.mutate(detailChanges, saveFeedback)}>
          <Text>{t('common:save')}</Text>
        </Button>
      </Card>
      <Card className="gap-6">
        <CardTitle divided>{t('common:building.contacts')}</CardTitle>
        {buildingContacts.map((field) => {
          const label = t(`common:building.${field}`);
          const invalid = invalidPhones.includes(field);
          const errorId = `building-${field}-error`;

          return (
            <View key={field} className="gap-2">
              <Text variant="label">{label}</Text>
              <View className="relative">
                <Input value={form[field]} onChangeText={(value) => change(field, value)}
                  inputMode="tel" keyboardType="phone-pad" maxLength={32} className="pl-11"
                  accessibilityLabel={label} editable={!saveContacts.isPending} invalid={invalid}
                  aria-describedby={invalid ? errorId : undefined} />
                <View className="absolute inset-y-0 left-0 w-11 items-center justify-center"
                  pointerEvents="none" aria-hidden>
                  <Phone size={18} color={palette[scheme].mutedForeground} />
                </View>
              </View>
              {invalid ? (
                <Text nativeID={errorId} role="alert" className="text-destructive">
                  {t('common:building.invalidPhone')}
                </Text>
              ) : null}
            </View>
          );
        })}
        <Button loading={saveContacts.isPending} disabled={!canSaveContacts}
          onPress={() => saveContacts.mutate(contactChanges, saveFeedback)}>
          <Text>{t('common:save')}</Text>
        </Button>
      </Card>
    </>
  );
}
