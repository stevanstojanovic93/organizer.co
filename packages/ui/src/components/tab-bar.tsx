import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { cn } from '../lib/cn';
import { Text } from './text';

interface TabBarItem {
  key: string;
  label: string;
  icon: ReactNode;
  active: boolean;
  badge?: string;
  wider?: boolean;
  onPress: () => void;
}

/** The visual tab bar. The app supplies its existing destinations and unread counts. */
export function TabBar({ items, bottomInset, labelLines = 1 }: {
  items: TabBarItem[];
  bottomInset: number;
  labelLines?: number;
}) {
  return (
    <View className="w-full shrink-0 items-center bg-background px-4 pt-2" style={{ paddingBottom: bottomInset + 12 }}>
      <View role="navigation" className="w-full max-w-lg flex-row gap-1 rounded-full border border-border bg-card p-1.5">
        {items.map(({ key, label, icon, active, badge, wider, onPress }) => (
          <View key={key} className={cn('relative min-w-0', wider ? 'flex-[1.35]' : 'flex-1')}>
            <Pressable
              role="link"
              aria-current={active ? 'page' : undefined}
              aria-label={badge ? `${label} (${badge})` : label}
              onPress={onPress}
              className={cn(
                'min-h-14 items-center justify-center gap-1 rounded-full px-1 py-1 active:bg-muted web:focus-visible:ring-2 web:focus-visible:ring-ring',
                active && 'bg-primary-soft',
              )}
            >
              {icon}
              <Text numberOfLines={labelLines} className={cn(
                'w-full min-w-0 text-center text-xs',
                active ? 'font-bold text-primary-soft-foreground' : 'font-semibold text-muted-foreground',
              )}>
                {label}
              </Text>
            </Pressable>
            {badge ? (
              <View aria-hidden pointerEvents="none" className="absolute left-1/2 top-1 ml-2 min-w-5 items-center rounded-full bg-destructive px-1">
                <Text className="text-[11px] font-bold leading-5 text-destructive-foreground">{badge}</Text>
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}
