import { View, type ViewProps } from 'react-native';

import { cn } from '@organizer/ui';

export function GlassSurface({ className, ...props }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn(
        'rounded-3xl border border-border bg-card shadow-sm',
        'web:bg-[hsl(var(--card)_/_var(--glass-opacity))] web:backdrop-blur-[var(--glass-blur)]',
        className,
      )}
      {...props}
    />
  );
}
