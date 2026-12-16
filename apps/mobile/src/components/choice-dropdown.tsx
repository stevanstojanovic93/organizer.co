import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown } from 'lucide-react-native';

import { Button, CardRows, cn, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { useTheme } from '@/providers/theme-provider';

type ChoiceValue = string | number | boolean;

type Selection<T> =
  | { multiple?: false; value: T | null | undefined; onChange: (value: T | undefined) => void; required?: boolean }
  | { multiple: true; value: T[]; onChange: (value: T[]) => void };

export type ChoiceGroup<T extends ChoiceValue> = {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
};

export function ChoiceDropdown<T extends ChoiceValue, Extra extends ChoiceValue = never>(props: Selection<T> & {
  label: string;
  extraGroup?: ChoiceGroup<Extra>;
  groupLabel?: string;
  fitContent?: boolean;
  triggerIcon?: ReactNode;
  hitSlop?: number;
  menuWidth?: number;
  triggerClassName?: string;
  size?: 'sm';
  options: { value: T; label: string }[];
  emptyLabel?: string;
  placeholder?: string;
  loading?: boolean;
  errorMessage?: string;
}) {
  const { label, options, emptyLabel, placeholder, loading, errorMessage, fitContent, triggerClassName, size } = props;
  const { t } = useTranslation('common');
  const isSelected = (value: T) => props.multiple ? props.value.includes(value) : props.value === value;
  const summary = options.filter(({ value }) => isSelected(value)).map((option) => option.label).join(', ') || placeholder || label;
  const { scheme } = useTheme();
  const extra = props.extraGroup;
  const extraLabel = extra?.options.find((option) => option.value === extra.value)?.label;
  const renderOption = (value: ChoiceValue, optionLabel: string, selected: boolean, onPress: () => void, multiple = false) => (
    <Pressable
      key={String(value)}
      role={multiple ? 'checkbox' : 'radio'}
      aria-checked={selected}
      className={cn(
        'min-h-11 flex-row items-center gap-2 rounded-md px-3 py-2 web:focus-visible:ring-inset web:focus-visible:ring-2 web:focus-visible:ring-ring',
        selected ? 'bg-primary-soft' : 'active:bg-muted',
      )}
      onPress={onPress}
    >
      <Text wrapLongWords className={cn(fitContent ? 'shrink' : 'flex-1', selected && 'text-primary-soft-foreground')}>
        {optionLabel}
      </Text>
      {selected ? <Check size={18} color={palette[scheme].primarySoftForeground} aria-hidden /> : fitContent ? <View className="w-[18px]" /> : null}
    </Pressable>
  );

  return (
    <AnchoredMenu fitContent={fitContent} menuWidth={props.menuWidth} maxHeight={extra ? 360 : undefined} renderTrigger={({ open, onPress }) => (
      <Button
        variant="outline"
        size={size}
        className={cn(!props.triggerIcon && 'h-auto min-h-11 bg-white py-2 dark:bg-muted', triggerClassName)}
        contentClassName={props.triggerIcon ? undefined : 'flex-1 justify-between'}
        aria-label={[label, summary === label ? undefined : summary, extraLabel].filter(Boolean).join(', ')}
        aria-expanded={open}
        hitSlop={props.hitSlop}
        onPress={onPress}
      >
        {props.triggerIcon ?? (
          <>
            <Text wrapLongWords className="flex-1">{summary}</Text>
            <ChevronDown size={18} color={palette[scheme].foreground} />
          </>
        )}
      </Button>
    )}>
      {(closeMenu) => loading ? (
        <Text variant="muted" className="px-3 py-2">{t('states.loading')}</Text>
      ) : errorMessage ? (
        <Text role="alert" className="px-3 py-2 text-destructive">{errorMessage}</Text>
      ) : options.length ? (
        <>
          {props.groupLabel ? <Text variant="label" className="px-3 pb-1 pt-2">{props.groupLabel}</Text> : null}
          <View role={props.multiple ? 'group' : 'radiogroup'} aria-label={props.groupLabel ?? label}>
            <CardRows className="gap-0">
              {options.map((option) => {
                const selected = isSelected(option.value);
                return renderOption(option.value, option.label, selected, () => {
                  if (props.multiple) {
                    props.onChange(selected
                      ? props.value.filter((value) => value !== option.value)
                      : [...props.value, option.value]);
                  } else {
                    props.onChange(selected && !props.required ? undefined : option.value);
                    closeMenu();
                  }
                }, props.multiple);
              })}
            </CardRows>
          </View>
          {extra ? (
            <View className="mt-1 border-t border-border pt-2" role="radiogroup" aria-label={extra.label}>
              <Text variant="label" className="px-3 pb-1">{extra.label}</Text>
              <CardRows className="gap-0">
                {extra.options.map((option) => renderOption(option.value, option.label, extra.value === option.value, () => {
                  extra.onChange(option.value);
                  closeMenu();
                }))}
              </CardRows>
            </View>
          ) : null}
        </>
      ) : (
        <Text variant="muted" className="px-3 py-2">{emptyLabel ?? t('noOptions')}</Text>
      )}
    </AnchoredMenu>
  );
}
