import { Children, type ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';

import { cn } from '../lib/cn';
import { Text, TextClassContext, type TextProps } from './text';

type Props = ViewProps & { className?: string };
const dividedHeader = 'border-b border-border pb-3';

export function Card({ className, ...props }: Props) {
  return <View className={cn('gap-6 rounded-lg border border-border bg-card p-5 sm:p-6', className)} {...props} />;
}

export function CardHeader({ className, divided, ...props }: Props & { divided?: boolean }) {
  return <View className={cn('gap-1', divided && dividedHeader, className)} {...props} />;
}

export function CardTitle({ className, divided, ...props }: TextProps & { divided?: boolean }) {
  return <Text role="heading" className={cn('text-lg font-semibold text-card-foreground', divided && dividedHeader, className)} {...props} />;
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

export function CardRows({ children, className }: { children: ReactNode; className?: string }) {
  const rows = Children.toArray(children);
  if (!rows.length) return null;

  return (
    <View className={cn("gap-3", className)}>
      {Children.map(rows, (row, index) => (
        <>
          {index > 0 ? <View className="border-t border-border" /> : null}
          {row}
        </>
      ))}
    </View>
  );
}
