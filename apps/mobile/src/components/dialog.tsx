import { useRef, type ComponentRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { X } from 'lucide-react-native';
import { cn, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

/** Standard layout for forms and pickers. Use ConfirmDialog for confirmations. */
export function Dialog({ title, closeLabel, onClose, initialFocus, children, footer, contentClassName }: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  initialFocus?: () => ComponentRef<typeof Pressable> | null | undefined;
  children: ReactNode;
  footer?: ReactNode;
  contentClassName?: string;
}) {
  const { scheme } = useTheme();
  const closeButton = useRef<ComponentRef<typeof Pressable>>(null);

  return (
    <Modal visible transparent animationType="fade" aria-label={title}
      onShow={() => { if (Platform.OS === 'web') (initialFocus?.() ?? closeButton.current)?.focus(); }}
      onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 items-center justify-center bg-black/50 px-4 py-8">
        <Pressable accessible={false} tabIndex={-1} className="absolute inset-0" onPress={onClose} />
        <View accessibilityViewIsModal className="max-h-full w-full max-w-md shrink rounded-2xl border border-border bg-card shadow-xl">
          <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
            <Text variant="h3" role="heading" className="min-w-0 flex-1">{title}</Text>
            <Pressable ref={closeButton} role="button" aria-label={closeLabel} onPress={onClose}
              className="h-11 w-11 items-center justify-center rounded-full active:bg-muted web:hover:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring">
              <X size={20} color={palette[scheme].foreground} />
            </Pressable>
          </View>
          <ScrollView className="shrink" contentContainerClassName={cn('p-2', contentClassName)} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View className="flex-row flex-wrap justify-end gap-2 border-t border-border p-4">{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
