import { Link, type Href } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { Button, Text } from '@organizer/ui';

type FloatingActionProps = { label: string; icon?: LucideIcon; loading?: boolean } & (
  { href: Href; onPress?: never } | { href?: never; onPress: () => void }
);

export function FloatingAction({ href, label, icon: Icon, onPress, loading }: FloatingActionProps) {
  const button = (
    <Button size="sm" className="min-h-touch rounded-full bg-white px-4" onPress={onPress} loading={loading}
      style={{ boxShadow: '0px 6px 14px rgba(0, 0, 0, 0.28), 0px 2px 4px rgba(0, 0, 0, 0.16)' }}>
      {Icon && <Icon size={18} color="#09090b" />}
      <Text className="text-zinc-950">{label}</Text>
    </Button>
  );
  return (
    <View pointerEvents="box-none" className="absolute bottom-full left-0 right-0 z-10 items-center px-5">
      {href ? <Link href={href} asChild>{button}</Link> : button}
    </View>
  );
}
