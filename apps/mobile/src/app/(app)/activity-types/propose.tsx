import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, Input, Text } from '@organizer/ui';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { SubHeader } from '@/components/main-screen';
import { Screen } from '@/components/screen';
import { useProposeActivityType } from '@/lib/activities';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';

/** Members propose a new activity type (an admin approves it); admins add it directly. */
export default function ProposeActivityType() {
  const { t } = useTranslation(['activities', 'common', 'errors']);
  const org = useMyOrg();
  const isAdmin = org.data?.role === 'owner' || org.data?.role === 'admin';
  const propose = useProposeActivityType(org.data?.id, isAdmin);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [orders, setOrders] = useState(false);
  const [min, setMin] = useState('2');
  const [max, setMax] = useState('');

  const minN = Number(min);
  const maxN = max.trim() === '' ? null : Number(max);
  const valid = name.trim().length >= 2 && Number.isInteger(minN) && minN >= 1 && (maxN === null || (Number.isInteger(maxN) && maxN >= minN));

  return (
    <Screen header={<SubHeader title={t('activities:propose.title')} />}>
      {propose.isSuccess ? (
        <Card>
          <Text>{isAdmin ? t('activities:propose.added') : t('activities:propose.sent')}</Text>
        </Card>
      ) : (
        <Card>
          <Text variant="muted">{isAdmin ? t('activities:propose.adminHint') : t('activities:propose.hint')}</Text>
          <View className="gap-2">
            <Text variant="label">{t('activities:propose.name')} *</Text>
            <Input value={name} onChangeText={setName} maxLength={60} aria-label={t('activities:propose.name')} />
          </View>
          <View className="gap-2">
            <Text variant="label">{t('activities:fields.description')}</Text>
            <Input value={description} onChangeText={setDescription} maxLength={300} aria-label={t('activities:fields.description')} />
          </View>
          <Text variant="label">{t('activities:propose.orders')}</Text>
          <ChoiceDropdown
            label={t('activities:propose.orders')}
            options={[
              { value: true, label: t('common:yes') },
              { value: false, label: t('common:no') },
            ]}
            value={orders}
            onChange={(v) => setOrders(v ?? false)}
            required
          />
          <View className="flex-row gap-3">
            <View className="flex-1 gap-2">
              <Text variant="label">{t('activities:fields.minParticipants')}</Text>
              <Input value={min} onChangeText={setMin} keyboardType="number-pad" aria-label={t('activities:fields.minParticipants')} />
            </View>
            <View className="flex-1 gap-2">
              <Text variant="label">{t('activities:fields.maxParticipants')}</Text>
              <Input value={max} onChangeText={setMax} keyboardType="number-pad" placeholder={t('activities:create.unlimited')} aria-label={t('activities:fields.maxParticipants')} />
            </View>
          </View>
          {propose.error ? (
            <Text role="alert" className="text-destructive">
              {t(errorMessageKey(propose.error))}
            </Text>
          ) : null}
          <Button
            disabled={!valid}
            loading={propose.isPending}
            onPress={() => propose.mutate({ name, description, modules: orders ? ['orders'] : [], min: minN, max: maxN })}
          >
            <Text>{isAdmin ? t('activities:propose.add') : t('activities:propose.submit')}</Text>
          </Button>
        </Card>
      )}
    </Screen>
  );
}
