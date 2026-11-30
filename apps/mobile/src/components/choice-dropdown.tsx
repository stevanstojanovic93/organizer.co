import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown } from 'lucide-react-native';

import { Button, cn, palette, Text } from '@organizer/ui';
import { AnchoredMenu } from '@/components/anchored-menu';
import { useTheme } from '@/providers/theme-provider';

type ChoiceValue = string | number | boolean;

type Selection<T> =
  | { multiple?: false; value: T | null | undefined; onChange: (value: T | undefined) => void; required?: boolean }
  | { multiple: true; value: T[]; onChange: (value: T[]) => void };

export function ChoiceDropdown<T extends ChoiceValue>(props: Selection<T> & {
  label: string;
  fitContent?: boolean;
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

  return (
    <AnchoredMenu fitContent={fitContent} renderTrigger={({ open, onPress }) => (
      <Button
        variant="outline"
        size={size}
        className={cn("h-auto min-h-11 justify-between py-2", triggerClassName)}
        aria-label={summary === label ? label : `${label}: ${summary}`}
        aria-expanded={open}
        onPress={onPress}
      >
        <Text wrapLongWords className="flex-1">{summary}</Text>
        <ChevronDown size={18} color={palette[scheme].foreground} />
      </Button>
    )}>
      {(closeMenu) => loading ? (
        <Text variant="muted" className="px-3 py-2">{t('states.loading')}</Text>
      ) : errorMessage ? (
        <Text role="alert" className="px-3 py-2 text-destructive">{errorMessage}</Text>
      ) : options.length ? (
        <View role={props.multiple ? 'group' : 'radiogroup'} aria-label={label}>
          {options.map((option) => {
            const selected = isSelected(option.value);
            return (
              <Pressable
                key={String(option.value)}
                role={props.multiple ? 'checkbox' : 'radio'}
                aria-checked={selected}
                className="min-h-11 flex-row items-center gap-2 rounded-md px-3 py-2 active:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring"
                onPress={() => {
                  if (props.multiple) {
                    props.onChange(selected
                      ? props.value.filter((value) => value !== option.value)
                      : [...props.value, option.value]);
                  } else {
                    props.onChange(selected && !props.required ? undefined : option.value);
                    closeMenu();
                  }
                }}
              >
                <Text wrapLongWords className={fitContent ? "shrink" : "flex-1"}>{option.label}</Text>
                {selected ? <Check size={18} color={palette[scheme].foreground} /> : fitContent ? <View className="w-[18px]" /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text variant="muted" className="px-3 py-2">{emptyLabel ?? t('noOptions')}</Text>
      )}
    </AnchoredMenu>
  );
}
