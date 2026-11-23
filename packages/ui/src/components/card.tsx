import { View, type ViewProps } from 'react-native';

import { cn } from '../lib/cn';
import { Text, TextClassContext, type TextProps } from './text';

type Props = ViewProps & { className?: string };

export function Card({ className, ...props }: Props) {
  return <View className={cn('gap-3 rounded-lg border border-border bg-card p-4 sm:p-5', className)} {...props} />;
}

export function CardHeader({ className, ...props }: Props) {
  return <View className={cn('gap-1', className)} {...props} />;
}

export function CardTitle({ className, ...props }: TextProps) {
  return <Text role="heading" className={cn('text-lg font-semibold text-card-foreground', className)} {...props} />;
}

export function CardDescription({ className, ...props }: TextProps) {
  return <Text className={cn('text-sm text-muted-foreground', className)} {...props} />;
}

export function CardContent({ className, ...props }: Props) {
  return (
    <TextClassContext.Provider value="text-card-foreground">
      <View className={cn('gap-2', className)} {...props} />
    </TextClassContext.Provider>
  );
}

export function CardFooter({ className, ...props }: Props) {
  return <View className={cn('flex-row items-center gap-2', className)} {...props} />;
}
