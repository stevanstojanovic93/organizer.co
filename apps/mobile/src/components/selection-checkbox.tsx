import { View } from 'react-native';
import { Check } from 'lucide-react-native';

import { cn, palette } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

export function SelectionCheckbox({ checked }: { checked: boolean }) {
  const { scheme } = useTheme();
  return (
    <View aria-hidden className={cn('h-5 w-5 items-center justify-center rounded-lg border border-muted-foreground', checked && 'border-primary bg-primary')}>
      {checked ? <Check size={14} color={palette[scheme].primaryForeground} /> : null}
    </View>
  );
}
