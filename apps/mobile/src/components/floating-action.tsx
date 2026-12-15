import { Link, type Href } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { Button, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';

type FloatingActionProps = { label: string; icon?: LucideIcon; loading?: boolean } & (
  { href: Href; onPress?: never } | { href?: never; onPress: () => void }
);

export function FloatingAction({ href, label, icon: Icon, onPress, loading }: FloatingActionProps) {
  const { scheme } = useTheme();
  const button = (
    <Button className="min-h-12 rounded-full bg-accent px-5 shadow-lg" onPress={onPress} loading={loading}>
      {Icon && <Icon size={18} color={palette[scheme].accentForeground} />}
      <Text className="text-accent-foreground">{label}</Text>
    </Button>
  );
  return (
    <View pointerEvents="box-none" className="absolute bottom-full left-0 right-0 z-10 items-center px-5">
      {href ? <Link href={href} asChild>{button}</Link> : button}
    </View>
  );
}
