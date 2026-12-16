import { Children, Fragment, isValidElement, type ComponentPropsWithRef, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { useColorScheme } from 'nativewind';

import { cn } from '../lib/cn';
import { palette } from '../tokens';
import { Text, TextClassContext } from './text';

export const buttonVariants = cva(
  'flex-row items-center justify-center gap-2 rounded-full border border-transparent min-h-touch web:transition-colors web:focus-visible:outline-none web:focus-visible:ring-2 web:focus-visible:ring-ring',
  {
    variants: {
      variant: {
        default: 'bg-primary active:opacity-90',
        secondary: 'bg-secondary active:opacity-90',
        outline: 'border-input bg-card active:bg-muted',
        ghost: 'active:bg-muted',
        destructive: 'bg-destructive active:opacity-90',
        destructiveOutline: 'border-destructive bg-card active:bg-destructive-soft',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 px-4',
        lg: 'h-12 px-8',
        icon: 'h-11 w-11',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export const buttonTextVariants = cva('text-base font-semibold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      secondary: 'text-secondary-foreground',
      outline: 'text-foreground',
      ghost: 'text-foreground',
      destructive: 'text-destructive-foreground',
      destructiveOutline: 'text-destructive',
    },
    size: { default: '', sm: 'text-sm', lg: 'text-lg', icon: '' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
});

export type ButtonProps = ComponentPropsWithRef<typeof Pressable> &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    contentClassName?: string;
    loading?: boolean;
  };

// Account for the whitespace inside an action icon's drawing box.
function opticalMargins(content: ReactNode) {
  const items = Children.toArray(content);
  if (items.length === 1 && isValidElement<{ children?: ReactNode }>(items[0]) && items[0].type === Fragment) {
    return opticalMargins(items[0].props.children);
  }
  if (!items.some(item => isValidElement(item) && item.type === Text)) return undefined;
  const isIcon = (item: ReactNode) => isValidElement<{ size?: number }>(item) && typeof item.props.size === 'number';
  return {
    marginStart: isIcon(items[0]) ? -2 : undefined,
    marginEnd: isIcon(items[items.length - 1]) ? -2 : undefined,
  };
}

export function Button({ className, contentClassName, variant, size, loading, disabled, children, ...props }: ButtonProps) {
  const isDisabled = disabled || loading;
  const { colorScheme } = useColorScheme();
  const colors = palette[colorScheme === 'dark' ? 'dark' : 'light'];
  const spinnerColor = variant === 'destructive' ? colors.destructiveForeground
    : variant === undefined || variant === 'default' ? colors.primaryForeground
    : variant === 'secondary' ? colors.secondaryForeground
    : variant === 'destructiveOutline' ? colors.destructive
    : colors.foreground;
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant, size })}>
      <Pressable
        role="button"
        accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
        disabled={isDisabled}
        className={cn(buttonVariants({ variant, size }), isDisabled && !loading && 'opacity-50', className)}
        {...props}
      >
        {(state) => {
          const content = typeof children === 'function' ? children(state) : children;
          return (
            <>
              <View style={size === 'icon' ? undefined : opticalMargins(content)} className={cn('min-w-0 shrink flex-row items-center gap-2', contentClassName, loading && 'opacity-0')}>
                {content}
              </View>
              {loading ? (
                <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
                  <ActivityIndicator size="small" color={spinnerColor} />
                </View>
              ) : null}
            </>
          );
        }}
      </Pressable>
    </TextClassContext.Provider>
  );
}
