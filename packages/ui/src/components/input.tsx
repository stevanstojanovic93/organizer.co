import type { ComponentPropsWithRef } from 'react';
import { TextInput } from 'react-native';

import { cn } from '../lib/cn';

export type InputProps = ComponentPropsWithRef<typeof TextInput> & { className?: string; invalid?: boolean };

export function Input({ className, invalid, editable = true, multiline, ...props }: InputProps) {
  return (
    <TextInput
      editable={editable}
      multiline={multiline}
      maxFontSizeMultiplier={1.8}
      aria-invalid={invalid}
      className={cn(
        'min-h-11 border border-input bg-white px-4 dark:bg-muted text-base text-foreground placeholder:text-muted-foreground focus:border-ring',
        multiline ? 'rounded-xl py-2.5' : 'h-11 rounded-full',
        'web:focus-visible:outline-none web:focus-visible:ring-2 web:focus-visible:ring-ring',
        invalid && 'border-destructive',
        !editable && 'opacity-50',
        className,
      )}
      {...props}
    />
  );
}
