import { Pressable, View } from 'react-native';

import { cn, Text } from '@organizer/ui';

interface Option<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <View role="radiogroup" aria-label={label} className="flex-row rounded-lg bg-muted p-1">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            role="radio"
            aria-checked={selected}
            onPress={() => onChange(o.value)}
            className={cn('min-h-touch flex-1 items-center justify-center rounded-lg px-3', selected && 'bg-primary')}
          >
            <Text className={cn('text-sm', selected ? 'font-semibold text-primary-foreground' : 'text-muted-foreground')}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
