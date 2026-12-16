import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Badge, Button, Card, CardHeader, CardRows, CardTitle, Input, palette, Text } from '@organizer/ui';
import { CancelButton } from '@/components/cancel-button';
import { ConfirmButton } from '@/components/confirm-button';
import { SegmentedControl } from '@/components/segmented-control';
import type { BuildingApartment } from '@/lib/bill-model';
import { useBuildingApartments, useDeleteBuildingApartment, useSaveBuildingApartment } from '@/lib/building-billing';
import { errorMessageKey } from '@/lib/errors';
import { useTheme } from '@/providers/theme-provider';

type Draft = { id?: string; number: string; owner_name: string; area_m2: string; parking_area_m2: string;
  opening_debt: string; active: boolean };

const emptyDraft: Draft = { number: '', owner_name: '', area_m2: '', parking_area_m2: '', opening_debt: '', active: true };
const decimal = (value: string) => value.trim().replace(',', '.');
const isDecimal = (value: string) => /^\d+(\.\d{1,2})?$/.test(decimal(value));
const draftOf = (apartment: BuildingApartment): Draft => ({
  id: apartment.id,
  number: String(apartment.number),
  owner_name: apartment.owner_name,
  area_m2: String(apartment.area_m2),
  parking_area_m2: apartment.parking_area_m2 == null ? '' : String(apartment.parking_area_m2),
  opening_debt: apartment.opening_debt ? String(apartment.opening_debt) : '',
  active: apartment.active,
});

export function ApartmentRegister({ isOwner }: { isOwner: boolean }) {
  const { t } = useTranslation(['settings', 'errors']);
  const { scheme } = useTheme();
  const apartments = useBuildingApartments();
  const [draft, setDraft] = useState<Draft>();

  return (
    <>
      {draft ? <ApartmentForm key={draft.id ?? 'new'} draft={draft} onClose={() => setDraft(undefined)} /> : null}
      <Card>
        <CardHeader divided className="flex-row items-center justify-between gap-3">
          <CardTitle>{t('settings:bills.apartments')}</CardTitle>
          {isOwner && !draft ? (
            <Button size="sm" onPress={() => setDraft(emptyDraft)}>
              <Plus size={18} color={palette[scheme].primaryForeground} />
              <Text>{t('settings:bills.addApartment')}</Text>
            </Button>
          ) : null}
        </CardHeader>
        {apartments.error ? (
          <Text role="alert" className="text-destructive">{t(errorMessageKey(apartments.error))}</Text>
        ) : null}
        {apartments.data?.length === 0 ? <Text variant="muted">{t('settings:bills.noApartments')}</Text> : null}
        <CardRows>
          {apartments.data?.map((apartment) => (
            <Pressable key={apartment.id} disabled={!isOwner} onPress={() => setDraft(draftOf(apartment))}
              role={isOwner ? 'button' : undefined}
              aria-label={isOwner ? t('settings:bills.editApartment', { number: apartment.number }) : undefined}
              className="min-h-touch flex-row items-center gap-3 rounded-md active:opacity-75">
              <Text className="w-10 font-semibold">{apartment.number}</Text>
              <View className="min-w-0 flex-1 gap-1">
                <Text wrapLongWords>{apartment.owner_name}</Text>
                <Text variant="muted">
                  {t('settings:bills.apartmentSummary', { area: apartment.area_m2 })}
                  {apartment.parking_area_m2 ? ` · ${t('settings:bills.parkingSummary', { area: apartment.parking_area_m2 })}` : ''}
                  {apartment.opening_debt ? ` · ${t('settings:bills.openingDebtSummary', { amount: apartment.opening_debt })}` : ''}
                </Text>
              </View>
              {!apartment.active ? <Badge variant="secondary"><Text>{t('settings:bills.inactive')}</Text></Badge> : null}
            </Pressable>
          ))}
        </CardRows>
      </Card>
    </>
  );
}

function ApartmentForm({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { t } = useTranslation(['settings', 'errors']);
  const { scheme } = useTheme();
  const [form, setForm] = useState(draft);
  const save = useSaveBuildingApartment();
  const remove = useDeleteBuildingApartment();
  const error = save.error ?? remove.error;
  const change = (field: keyof Draft) => (value: string) => setForm((current) => ({ ...current, [field]: value }));

  const numberValid = /^\d{1,3}$/.test(form.number.trim()) && Number(form.number) >= 1;
  const valid = numberValid && !!form.owner_name.trim() && isDecimal(form.area_m2) && Number(decimal(form.area_m2)) > 0
    && (!form.parking_area_m2.trim() || (isDecimal(form.parking_area_m2) && Number(decimal(form.parking_area_m2)) > 0))
    && (!form.opening_debt.trim() || isDecimal(form.opening_debt));

  const submit = () => save.mutate({
    ...(form.id ? { id: form.id } : {}),
    number: Number(form.number),
    owner_name: form.owner_name.trim(),
    area_m2: Number(decimal(form.area_m2)),
    parking_area_m2: form.parking_area_m2.trim() ? Number(decimal(form.parking_area_m2)) : null,
    opening_debt: form.opening_debt.trim() ? Number(decimal(form.opening_debt)) : 0,
    active: form.active,
  }, { onSuccess: onClose });

  const fields: { key: keyof Draft; label: string; numeric?: boolean; maxLength: number }[] = [
    { key: 'number', label: t('settings:bills.number'), numeric: true, maxLength: 3 },
    { key: 'owner_name', label: t('settings:bills.ownerName'), maxLength: 200 },
    { key: 'area_m2', label: t('settings:bills.area'), numeric: true, maxLength: 10 },
    { key: 'parking_area_m2', label: t('settings:bills.parkingArea'), numeric: true, maxLength: 10 },
    { key: 'opening_debt', label: t('settings:bills.openingDebt'), numeric: true, maxLength: 12 },
  ];

  return (
    <Card className="gap-6">
      <CardTitle divided>{t(form.id ? 'settings:bills.editApartmentTitle' : 'settings:bills.addApartment')}</CardTitle>
      {fields.map(({ key, label, numeric, maxLength }) => (
        <View key={key} className="gap-2">
          <Text variant="label">{label}</Text>
          <Input value={String(form[key])} onChangeText={change(key)} accessibilityLabel={label} maxLength={maxLength}
            inputMode={numeric ? 'decimal' : undefined} keyboardType={numeric ? 'decimal-pad' : undefined}
            editable={!save.isPending} />
        </View>
      ))}
      <Text variant="muted">{t('settings:bills.openingDebtHint')}</Text>
      <SegmentedControl label={t('settings:bills.status')} value={form.active ? 'active' : 'inactive'}
        onChange={(value) => setForm((current) => ({ ...current, active: value === 'active' }))}
        options={[
          { value: 'active', label: t('settings:bills.active') },
          { value: 'inactive', label: t('settings:bills.inactive') },
        ]} />
      {error ? <Text role="alert" className="text-destructive">{t(errorMessageKey(error))}</Text> : null}
      <View className="flex-row flex-wrap gap-3">
        <Button className="flex-1" loading={save.isPending} disabled={!valid} onPress={submit}>
          <Text>{t('common:save')}</Text>
        </Button>
        <CancelButton onPress={onClose} />
        {form.id ? (
          <ConfirmButton triggerIconLabel={t('settings:bills.deleteApartment')} loading={remove.isPending}
            message={t('settings:bills.deleteApartmentConfirm', { number: form.number })}
            onConfirm={() => remove.mutate(form.id!, { onSuccess: onClose })}>
            <Trash2 size={18} color={palette[scheme].destructive} />
          </ConfirmButton>
        ) : null}
      </View>
    </Card>
  );
}
