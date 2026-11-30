import { createContext, useContext, useRef, type ComponentProps, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { remapProps } from 'nativewind';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { Button, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

// Gesture Handler sets touch-action inline on web, so the row's CSS must take precedence.
const SwipeableRow = remapProps(Swipeable, { className: 'containerStyle' });

type SwipeAction = { label: string; run: () => void; destructive?: boolean };

const SwipePressContext = createContext<{
  onPressIn: () => void;
  canPress: () => boolean;
} | null>(null);

export function SwipePressable({ onPress, onPressIn, onLongPress, ...props }: ComponentProps<typeof Pressable>) {
  const guard = useContext(SwipePressContext);
  return (
    <Pressable {...props}
      onPressIn={(event) => { guard?.onPressIn(); onPressIn?.(event); }}
      onLongPress={onLongPress ? (event) => { if (!guard || guard.canPress()) onLongPress(event); } : undefined}
      onPress={(event) => { if (!guard || guard.canPress()) onPress?.(event); }}
    />
  );
}

export function SwipeActions({ children, actions, busy, direction = 'left', onOpen }: {
  children: ReactNode;
  actions: SwipeAction[];
  onOpen?: () => void;
  busy: boolean;
  direction?: 'left' | 'right';
}) {
  const { scheme } = useTheme();
  const swipeRef = useRef<SwipeableMethods>(null);
  const dragged = useRef(false);
  const open = useRef(false);
  const blockPress = () => { dragged.current = true; };
  const renderActions = (_: unknown, __: unknown, swipe: SwipeableMethods) => (
    <View className="flex-row items-center gap-1 px-1">
      {actions.map(({ label, run, destructive }) => {
        const showTrash = direction === 'left' && destructive;
        return (
          <Button key={label} variant={destructive ? 'destructiveOutline' : 'outline'}
            size={showTrash ? 'icon' : 'sm'} aria-label={label} disabled={busy}
            onFocus={onOpen ? undefined : () => direction === 'left' ? swipe.openRight() : swipe.openLeft()}
            onPress={() => { swipe.close(); run(); }}>
            {showTrash ? <Trash2 size={18} color={palette[scheme].destructive} /> : <Text>{label}</Text>}
          </Button>
        );
      })}
    </View>
  );

  return (
    <SwipeableRow
      ref={swipeRef}
      className="web:![touch-action:pan-y_pinch-zoom]"
      containerStyle={{ width: '100%' }}
      childrenContainerStyle={{ backgroundColor: palette[scheme].background }}
      overshootRight={false}
      overshootLeft={false}
      leftThreshold={40}
      rightThreshold={40}
      enabled={!busy}
      onSwipeableOpenStartDrag={blockPress}
      onSwipeableCloseStartDrag={blockPress}
      onSwipeableWillOpen={() => { open.current = true; }}
      onSwipeableOpen={onOpen ? () => {
        swipeRef.current?.close();
        onOpen();
      } : undefined}
      onSwipeableClose={() => { open.current = false; }}
      renderRightActions={direction === 'left' ? renderActions : undefined}
      renderLeftActions={direction === 'right' ? renderActions : undefined}
    >
      <SwipePressContext.Provider value={{
        onPressIn: () => { if (!open.current) dragged.current = false; },
        canPress: () => !dragged.current && !open.current,
      }}>
        {children}
      </SwipePressContext.Provider>
    </SwipeableRow>
  );
}
