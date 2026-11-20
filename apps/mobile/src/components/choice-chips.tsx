import { Pressable, View } from 'react-native';

import { cn, Text } from '@organizer/ui';

export interface Choice<T> {
  value: T;
  label: string;
}

/** A wrapping row of selectable chips (single choice). Tapping the selected chip again clears it unless required. */
export function ChoiceChips<T extends string | number | boolean>({
  options,
  value,
  onChange,
  label,
  required,
}: {
  options: Choice<T>[];
  value: T | undefined | null;
  onChange: (v: T | undefined) => void;
  label: string;
  required?: boolean;
}) {
  return (
    <View role="radiogroup" aria-label={label} className="flex-row flex-wrap gap-2">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            role="radio"
            aria-checked={selected}
            onPress={() => onChange(selected && !required ? undefined : o.value)}
            className={cn(
              'min-h-touch justify-center rounded-full border px-4',
              selected ? 'border-primary bg-primary' : 'border-border bg-background active:bg-muted',
            )}
          >
            <Text className={cn('text-sm', selected ? 'font-semibold text-primary-foreground' : 'text-foreground')}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
