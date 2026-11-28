import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

export function AdminList({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children);
  if (!rows.length) return null;

  return (
    <View className="gap-3">
      {Children.map(rows, (row, index) => (
        <>
          {index > 0 ? <View className="border-t border-border" /> : null}
          {row}
        </>
      ))}
    </View>
  );
}
