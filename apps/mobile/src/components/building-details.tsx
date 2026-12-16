import { useState } from 'react';
import { View } from 'react-native';
import * as Linking from 'expo-linking';
import { useTranslation } from 'react-i18next';
import { Phone } from 'lucide-react-native';
import { Button, Card, CardRows, CardTitle, palette, Text } from '@organizer/ui';

import { buildingContacts, type useBuildingDetails } from '@/lib/building';
import { errorMessageKey } from '@/lib/errors';
import { useTheme } from '@/providers/theme-provider';

export function BuildingDetailsCards({ name, details }: {
  name: string;
  details: ReturnType<typeof useBuildingDetails>;
}) {
  const { t } = useTranslation(['common', 'errors']);
  const { scheme } = useTheme();
  const [callFailed, setCallFailed] = useState(false);
  const empty = t(details.isPending ? 'common:states.loading' : 'common:building.unset');

  return (
    <>
      <Card>
        <CardTitle divided>{t('common:building.details')}</CardTitle>
        {details.error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(details.error))}</Text> : null}
        <CardRows>
          {[
            [t('common:building.buildingName'), name],
            [t('common:building.legal_name'), details.data?.legal_name],
            [t('common:building.pib'), details.data?.pib],
            [t('common:building.street'), details.data?.street],
            [t('common:building.postal_code'), details.data?.postal_code],
            [t('common:building.city'), details.data?.city],
            [t('common:building.manager'), details.data?.manager],
            [t('common:building.bank_accounts'), details.data?.bank_accounts],
          ].map(([label, value]) => (
            <View key={label} className="gap-1">
              <Text variant="muted">{label}</Text>
              <Text wrapLongWords>{value || empty}</Text>
            </View>
          ))}
        </CardRows>
      </Card>
      <Card>
        <CardTitle divided>{t('common:building.contacts')}</CardTitle>
        <CardRows>
          {buildingContacts.map((contact) => {
            const phone = details.data?.[contact];
            const label = t(`common:building.${contact}`);
            return (
              <View key={contact} className="min-h-touch flex-row items-center justify-between gap-3">
                <View className="min-w-0 flex-1 gap-1">
                  <Text>{label}</Text>
                  <Text variant="muted">{phone || empty}</Text>
                </View>
                {phone ? (
                  <Button variant="default" size="icon" aria-label={t('common:building.call', { name: label })} onPress={() => {
                    setCallFailed(false);
                    void Linking.openURL(`tel:${phone}`).catch(() => setCallFailed(true));
                  }}>
                    <Phone size={18} color={palette[scheme].primaryForeground} />
                  </Button>
                ) : null}
              </View>
            );
          })}
        </CardRows>
        {callFailed ? <Text role="alert" className="text-destructive">{t('common:building.callError')}</Text> : null}
      </Card>
    </>
  );
}
