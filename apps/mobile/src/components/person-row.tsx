import type { ReactNode } from 'react';
import { View } from 'react-native';

import { cn, Text } from '@organizer/ui';
import { UserAvatar } from '@/components/user-avatar';

export function PersonRow({
  userId,
  displayName,
  avatarPath = null,
  nameAccessory,
}: {
  userId: string;
  displayName: string;
  avatarPath?: string | null;
  nameAccessory?: ReactNode;
}) {
  return (
    <View className="min-h-touch flex-1 flex-row flex-wrap content-center items-center gap-2">
      <View className={cn('min-w-0 grow flex-row items-center gap-2', nameAccessory ? 'basis-24' : 'basis-36')}>
        <UserAvatar userId={userId} path={avatarPath} name={displayName} size={32} presenceSize={8} />
        <Text wrapLongWords className="min-w-0 flex-1">{displayName}</Text>
      </View>
      {nameAccessory}
    </View>
  );
}
