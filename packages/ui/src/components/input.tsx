import type { ComponentPropsWithRef } from 'react';
import { TextInput } from 'react-native';

import { cn } from '../lib/cn';

export type InputProps = ComponentPropsWithRef<typeof TextInput> & { className?: string; invalid?: boolean };

export function Input({ className, invalid, editable = true, ...props }: InputProps) {
  return (
    <TextInput
      editable={editable}
      maxFontSizeMultiplier={1.8}
      aria-invalid={invalid}
      className={cn(
        'h-11 rounded-[16px] border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground',
        'web:focus-visible:outline-none web:focus-visible:ring-2 web:focus-visible:ring-ring',
        invalid && 'border-destructive',
        !editable && 'opacity-50',
        className,
      )}
      {...props}
    />
  );
}
