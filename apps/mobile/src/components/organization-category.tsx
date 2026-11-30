import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { DatabaseConstants, type Enums } from '@organizer/schemas';
import { Text } from '@organizer/ui';
import { ChoiceDropdown } from '@/components/choice-dropdown';

export type OrganizationCategory = Enums<'organization_category'>;

export function useOrganizationCategories() {
  const { t } = useTranslation('common');
  return DatabaseConstants.public.Enums.organization_category.map((value) => ({
    value,
    label: t(`organizationCategories.${value}`),
  }));
}

export function OrganizationCategoryField({ value, onChange }: {
  value?: OrganizationCategory;
  onChange: (value?: OrganizationCategory) => void;
}) {
  const { t } = useTranslation('common');
  const options = useOrganizationCategories();

  return (
    <View className="gap-2">
      <Text variant="label">{t('organizationCategories.label')}</Text>
      <ChoiceDropdown<OrganizationCategory | 'none'>
        label={t('organizationCategories.label')}
        value={value ?? 'none'}
        required
        options={[{ value: 'none', label: t('organizationCategories.none') }, ...options]}
        onChange={(next) => onChange(next === 'none' ? undefined : next)}
      />
    </View>
  );
}
