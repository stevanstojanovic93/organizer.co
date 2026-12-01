import { ActivityIndicator, Pressable, type PressableProps, View } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { useColorScheme } from 'nativewind';

import { cn } from '../lib/cn';
import { palette } from '../tokens';
import { TextClassContext } from './text';

export const buttonVariants = cva(
  'flex-row items-center justify-center gap-2 rounded-lg min-h-touch web:transition-colors web:focus-visible:outline-none web:focus-visible:ring-2 web:focus-visible:ring-ring',
  {
    variants: {
      variant: {
        default: 'bg-primary active:opacity-90',
        secondary: 'bg-secondary active:opacity-80',
        outline: 'border border-border bg-background active:bg-muted',
        ghost: 'active:bg-muted',
        destructive: 'bg-destructive active:opacity-90',
        destructiveOutline: 'border border-destructive bg-background active:bg-destructive/10',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 px-3',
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

export type ButtonProps = PressableProps &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    contentClassName?: string;
    loading?: boolean;
  };

export function Button({ className, contentClassName, variant, size, loading, disabled, children, ...props }: ButtonProps) {
  const isDisabled = disabled || loading;
  const { colorScheme } = useColorScheme();
  const colors = palette[colorScheme === 'dark' ? 'dark' : 'light'];
  const spinnerColor = variant === 'destructive' ? colors.destructiveForeground
    : variant === undefined || variant === 'default' ? colors.primaryForeground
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
        {(state) => (
          <>
            <View className={cn('min-w-0 shrink flex-row items-center gap-2', contentClassName, loading && 'opacity-0')}>
              {typeof children === 'function' ? children(state) : children}
            </View>
            {loading ? (
              <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
                <ActivityIndicator size="small" color={spinnerColor} />
              </View>
            ) : null}
          </>
        )}
      </Pressable>
    </TextClassContext.Provider>
  );
}
