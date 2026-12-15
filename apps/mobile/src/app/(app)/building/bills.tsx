import { useTranslation } from 'react-i18next';
import { Badge, Card, Text } from '@organizer/ui';

import { MainScreen } from '@/components/main-screen';
import { NavigationCard, NavigationRow } from '@/components/navigation-card';
import { getBuildingBills } from '@/lib/building-bills';

export default function BuildingBills() {
  const { t, i18n } = useTranslation('common');
  const bills = getBuildingBills(i18n.language);

  return (
    <MainScreen title={t('building.myBills')} back>
      {bills.length ? (
        <NavigationCard>
          {bills.map(({ id, label, status }) => (
            <NavigationRow key={id} label={label} href={{ pathname: '/building/bills/[id]', params: { id } }}
              trailing={(
                <Badge className="shrink-0 self-center" variant={status === 'paid' ? 'secondary' : 'destructive'}>
                  <Text>{t(`building.${status}`)}</Text>
                </Badge>
              )} />
          ))}
        </NavigationCard>
      ) : (
        <Card><Text variant="muted">{t('building.noBills')}</Text></Card>
      )}
    </MainScreen>
  );
}
