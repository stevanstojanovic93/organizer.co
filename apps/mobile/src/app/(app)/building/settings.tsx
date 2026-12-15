import { useState } from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Card, CardTitle, Input, Text } from '@organizer/ui';

import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { buildingContacts, buildingOrgId, type BuildingDetails, useBuildingDetails, useSaveBuildingDetails } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';

const buildingFields = [
  { key: 'street', maxLength: 160 },
  { key: 'manager', maxLength: 120 },
  { key: 'bank_accounts', maxLength: 500 },
] as const;

export default function BuildingSettings() {
  const { t } = useTranslation(['common', 'errors']);
  const org = useMyOrg();
  const authorized = org.data?.id === buildingOrgId && (org.data.role === 'owner' || org.data.role === 'admin');
  const details = useBuildingDetails(authorized);
  if (org.isLoading || (authorized && details.isPending)) return <LoadingScreen />;
  if (!authorized) return <Redirect href="/profile" />;
  return (
    <Screen header={<SubHeader title={t('common:building.settings')} fallback="/profile" />}>
      {details.data ? <DetailsForm details={details.data} /> : (
        <Text role="alert" className="text-destructive">{t(errorMessageKey(details.error))}</Text>
      )}
    </Screen>
  );
}

function normalizePhone(value: string) {
  return value.replace(/[\s()-]/g, '');
}

function DetailsForm({ details }: { details: BuildingDetails }) {
  const { t } = useTranslation(['common', 'errors']);
  const [form, setForm] = useState(details);
  const save = useSaveBuildingDetails();
  const validPhones = buildingContacts.every((field) => /^(?:[+]?[0-9]{3,20})?$/.test(normalizePhone(form[field])));
  const change = (field: keyof BuildingDetails, value: string) => {
    save.reset();
    setForm((current) => ({ ...current, [field]: value }));
  };

  return (
    <>
      <Card className="gap-6">
        <CardTitle divided>{t('common:building.details')}</CardTitle>
        {buildingFields.map(({ key, maxLength }) => (
          <View key={key} className="gap-2">
            <Text variant="label">{t(`common:building.${key}`)}</Text>
            <Input value={form[key]} onChangeText={(value) => change(key, value)}
              multiline={key === 'bank_accounts'} className={key === 'bank_accounts' ? 'h-24 py-2' : undefined}
              maxLength={maxLength} accessibilityLabel={t(`common:building.${key}`)} editable={!save.isPending} />
          </View>
        ))}
      </Card>
      <Card className="gap-6">
        <CardTitle divided>{t('common:building.contacts')}</CardTitle>
        {buildingContacts.map((field) => (
          <View key={field} className="gap-2">
            <Text variant="label">{t(`common:building.${field}`)}</Text>
            <Input value={form[field]} onChangeText={(value) => change(field, value)}
              keyboardType="phone-pad" maxLength={32} accessibilityLabel={t(`common:building.${field}`)} editable={!save.isPending} />
          </View>
        ))}
        <View className="gap-2">
          {!validPhones ? <Text role="alert">{t('common:building.invalidPhone')}</Text> : null}
          {save.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(save.error))}</Text> : null}
          {save.isSuccess ? <Text role="status">{t('common:saved')}</Text> : null}
          <Button loading={save.isPending} disabled={!validPhones || !form.street.trim()} onPress={() => save.mutate({
            street: form.street.trim(),
            manager: form.manager.trim(),
            bank_accounts: form.bank_accounts.trim(),
            manager_phone: normalizePhone(form.manager_phone),
            electrician_phone: normalizePhone(form.electrician_phone),
            plumber_phone: normalizePhone(form.plumber_phone),
            maintenance_phone: normalizePhone(form.maintenance_phone),
          })}>
            <Text>{t('common:save')}</Text>
          </Button>
        </View>
      </Card>
    </>
  );
}
