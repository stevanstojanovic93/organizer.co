import type { ReactNode } from 'react';
import { Link, type Href } from 'expo-router';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { Button, Card, CardRows, CardTitle, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

export function NavigationCard({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <Card className="p-3 sm:p-4">
      {title ? <CardTitle divided>{title}</CardTitle> : null}
      <CardRows>{children}</CardRows>
    </Card>
  );
}

export function NavigationRow({ href, icon: Icon, leading, label, push, trailing }: {
  href: Href;
  icon?: LucideIcon;
  leading?: ReactNode;
  label: string;
  push?: boolean;
  trailing?: ReactNode;
}) {
  const { scheme } = useTheme();
  const colors = palette[scheme];

  return (
    <Link href={href} push={push} asChild>
      <Button role="link" variant="ghost" className="h-auto min-h-14 self-stretch rounded-md p-2" contentClassName="flex-1 gap-3">
        {leading ?? (Icon ? <View className="h-10 w-10 items-center justify-center rounded-full bg-muted" aria-hidden>
          <Icon size={18} color={colors.mutedForeground} />
        </View> : null)}
        <Text wrapLongWords className="min-w-0 flex-1 font-semibold">{label}</Text>
        {trailing}
        <ChevronRight size={18} color={colors.mutedForeground} aria-hidden />
      </Button>
    </Link>
  );
}
