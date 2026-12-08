import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { remapProps } from 'nativewind';
import { cn, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

const DialogPanel = remapProps(Animated.View, { className: 'style' });

/** Standard layout for forms and pickers. Use ConfirmDialog for confirmations. */
export function Dialog({ title, closeLabel, onClose, initialFocus, children, footer, headerAction, contentClassName, presentation = "center" }: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  initialFocus?: () => ComponentRef<typeof Pressable> | null | undefined;
  children: ReactNode;
  footer?: ReactNode;
  headerAction?: ReactNode;
  contentClassName?: string;
  presentation?: "center" | "bottom";
}) {
  const { bottom } = useSafeAreaInsets();
  const bottomSheet = presentation === "bottom";
  const { scheme } = useTheme();
  const closeButton = useRef<ComponentRef<typeof Pressable>>(null);
  const [dragOffset] = useState(() => new Animated.Value(0));
  const drag = usePanGesture({
    enabled: bottomSheet,
    activeOffsetY: 8,
    failOffsetX: [-20, 20],
    runOnJS: true,
    onUpdate: ({ translationY }) => dragOffset.setValue(Math.max(0, translationY)),
    onDeactivate: ({ canceled, translationY, velocityY }) => {
      if (!canceled && (translationY >= 90 || (translationY >= 28 && velocityY > 600))) {
        dragOffset.setValue(0);
        onClose();
      } else {
        Animated.spring(dragOffset, {
          toValue: 0,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      }
    },
  });
  const header = (
    <View className="border-b border-border">
      {bottomSheet && (
        <View pointerEvents="none" aria-hidden className="mt-2 h-1 w-10 self-center rounded-full bg-muted-foreground/50" />
      )}
      <View className={cn("flex-row items-center gap-3 px-4 pb-3", bottomSheet ? "pt-1" : "pt-3")}>
        <Text variant="h3" role="heading" className="min-w-0 flex-1">{title}</Text>
        {headerAction}
        <Pressable ref={closeButton} role="button" aria-label={closeLabel} onPress={onClose}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-muted web:hover:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring">
          <X size={20} color={palette[scheme].foreground} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <Modal visible transparent animationType="fade" aria-label={title}
      onShow={() => { if (Platform.OS === 'web') (initialFocus?.() ?? closeButton.current)?.focus(); }}
      onRequestClose={onClose}>
      <GestureHandlerRootView>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className={cn("flex-1 items-center bg-black/50", bottomSheet ? "justify-end pt-8" : "justify-center px-4 py-8")}>
          <Pressable accessible={false} tabIndex={-1} className="absolute inset-0" onPress={onClose} />
          <DialogPanel accessibilityViewIsModal
            style={bottomSheet ? { paddingBottom: bottom, transform: [{ translateY: dragOffset }] } : undefined}
            className={cn("max-h-full w-full shrink border border-border bg-card shadow-xl", bottomSheet ? "max-w-2xl rounded-t-3xl" : "max-w-md rounded-2xl")}>
            {bottomSheet ? (
              <GestureDetector gesture={drag} touchAction="none">{header}</GestureDetector>
            ) : header}
            <ScrollView className="shrink" contentContainerClassName={cn('p-2', contentClassName)} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
            {footer ? <View className="flex-row flex-wrap justify-end gap-2 border-t border-border p-4">{footer}</View> : null}
          </DialogPanel>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}
