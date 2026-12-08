import { useRef } from 'react';
import { Platform, type ScrollViewProps } from 'react-native';

const pullDistance = 64;

export function useWebPullToRefresh(onRefresh?: () => void, refreshing?: boolean): Pick<
  ScrollViewProps, 'onTouchStart' | 'onTouchMove' | 'onTouchEnd' | 'onTouchCancel'
> {
  const start = useRef<{ x: number; y: number } | null>(null);
  if (Platform.OS !== 'web' || !onRefresh) return {};

  return {
    onTouchStart: ({ currentTarget, nativeEvent }) => {
      start.current = null;
      const { touches } = nativeEvent;
      const target: unknown = nativeEvent.target;
      const container: unknown = currentTarget;
      if (refreshing || touches.length !== 1 || !(container instanceof HTMLElement) || container.scrollTop > 1) return;
      if (!(target instanceof Element) || target.closest('input, textarea, select, [contenteditable="true"]')) return;

      for (let element: Element | null = target; element && element !== container; element = element.parentElement) {
        if (element.scrollTop > 1) return;
      }
      const touch = touches[0]!;
      start.current = { x: touch.pageX, y: touch.pageY };
    },
    onTouchMove: ({ nativeEvent: { touches } }) => {
      if (!start.current) return;
      const touch = touches[0];
      if (touches.length !== 1 || !touch || touch.pageY - start.current.y < -8) start.current = null;
    },
    onTouchEnd: ({ nativeEvent: { changedTouches, touches } }) => {
      const origin = start.current;
      start.current = null;
      const touch = changedTouches[0];
      if (refreshing || !origin || !touch || touches.length) return;
      const distance = touch.pageY - origin.y;
      if (distance >= pullDistance && distance > Math.abs(touch.pageX - origin.x)) onRefresh();
    },
    onTouchCancel: () => { start.current = null; },
  };
}
