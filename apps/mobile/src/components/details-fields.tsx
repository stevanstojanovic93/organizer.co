import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ActivityTypeDefinition, Json, JsonSchemaProperty, UiField } from '@organizer/schemas';
import { Input, Text } from '@organizer/ui';
import { ChoiceDropdown } from '@/components/choice-dropdown';
import { DateTimeField } from '@/components/date-time-field';

/** "activityTypes.food_order.fields.x.label" → "activityTypes:food_order.fields.x.label" (i18next namespace syntax). */
export function nsKey(key: string) {
  const i = key.indexOf('.');
  return i < 0 ? key : `${key.slice(0, i)}:${key.slice(i + 1)}`;
}

export type DetailsValues = Record<string, Json | undefined>;

/**
 * Form fields for an activity type, generated from its uiSchema. Fields marked `private`
 * are stored separately and only shown to hosts and people going.
 */
export function DetailsFields({
  definition,
  values,
  onChange,
  errors,
}: {
  definition: ActivityTypeDefinition;
  values: DetailsValues;
  onChange: (name: string, value: Json | undefined) => void;
  errors: Record<string, string | undefined>;
}) {
  const { t } = useTranslation(['activities', 'activityTypes']);

  return (
    <View className="gap-4">
      {definition.uiSchema.fields.map((field) => {
        const label = t(nsKey(field.labelKey)) + (field.required ? ' *' : '');
        const error = errors[field.name];
        return (
          <View key={field.name} className="gap-2">
            <Text variant="label">{label}</Text>
            <FieldInput
              field={field}
              prop={definition.detailsSchema.properties[field.name]}
              value={values[field.name]}
              onChange={(v) => onChange(field.name, v)}
              label={label}
              invalid={!!error}
            />
            {field.private ? <Text variant="muted">{t('activities:create.privateField')}</Text> : null}
            {error ? (
              <Text role="alert" className="text-sm text-destructive">
                {error}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function FieldInput({
  field,
  prop,
  value,
  onChange,
  label,
  invalid,
}: {
  field: UiField;
  prop: JsonSchemaProperty | undefined;
  value: Json | undefined;
  onChange: (v: Json | undefined) => void;
  label: string;
  invalid: boolean;
}) {
  const { t } = useTranslation(['activityTypes']);

  switch (field.widget) {
    case 'select':
    case 'segmented': {
      const enumValues = (prop && 'enum' in prop ? prop.enum : undefined) ?? [];
      const options = enumValues.map((v) => ({
        value: v,
        label: field.optionsKeyPrefix ? t(`${nsKey(field.optionsKeyPrefix)}.${v}`, { defaultValue: String(v) }) : String(v),
      }));
      return (
        <ChoiceDropdown
          label={label}
          options={options}
          value={value as string | number | undefined}
          onChange={(v) => onChange(v)}
          required={field.required}
        />
      );
    }
    case 'switch':
      return (
        <ChoiceDropdown
          label={label}
          options={[
            { value: true, label: t('common:yes') },
            { value: false, label: t('common:no') },
          ]}
          value={value as boolean | undefined}
          onChange={(v) => onChange(v)}
        />
      );
    case 'datetime':
      return (
        <DateTimeField
          label={label}
          value={typeof value === 'string' ? new Date(value) : null}
          invalid={invalid}
          onChange={(d) => onChange(d ? d.toISOString() : undefined)}
        />
      );
    case 'list':
      return (
        <Input
          aria-label={label}
          value={Array.isArray(value) ? value.join(', ') : ''}
          invalid={invalid}
          onChangeText={(text) => {
            const items = text.split(',').map((s) => s.trim());
            onChange(items.some(Boolean) ? items : undefined);
          }}
        />
      );
    case 'url':
    case 'text':
    default:
      return (
        <Input
          aria-label={label}
          value={typeof value === 'string' ? value : ''}
          invalid={invalid}
          autoCapitalize={field.widget === 'url' ? 'none' : 'sentences'}
          keyboardType={field.widget === 'url' ? 'url' : 'default'}
          onChangeText={(text) => onChange(text === '' ? undefined : text)}
        />
      );
  }
}
