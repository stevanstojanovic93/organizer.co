import { createContext, useContext } from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../lib/cn';

/** Lets a parent (e.g. Button) set the text classes of every Text inside it. */
export const TextClassContext = createContext<string | undefined>(undefined);

export const textVariants = cva('text-base text-foreground', {
  variants: {
    variant: {
      default: '',
      h1: 'text-3xl font-bold tracking-tight',
      h2: 'text-2xl font-semibold tracking-tight',
      h3: 'text-xl font-semibold',
      lead: 'text-lg text-muted-foreground',
      muted: 'text-sm text-muted-foreground',
      small: 'text-sm font-medium',
      label: 'text-sm font-medium',
    },
  },
  defaultVariants: { variant: 'default' },
});

export type TextProps = RNTextProps & VariantProps<typeof textVariants> & { className?: string };

const roleByVariant: Partial<Record<NonNullable<TextProps['variant']>, RNTextProps['role']>> = {
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
};

export function Text({ className, variant, ...props }: TextProps) {
  const contextClass = useContext(TextClassContext);
  return (
    <RNText
      role={variant ? roleByVariant[variant] : undefined}
      maxFontSizeMultiplier={1.8}
      className={cn(textVariants({ variant }), 'web:[overflow-wrap:normal]', contextClass, className)}
      {...props}
    />
  );
}
