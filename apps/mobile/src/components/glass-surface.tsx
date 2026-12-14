import { View, type ViewProps } from 'react-native';

import { cn } from '@organizer/ui';

export function GlassSurface({ className, ...props }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn(
        'rounded-lg border border-border bg-card',
        className,
      )}
      {...props}
    />
  );
}
