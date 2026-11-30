import { Link, type Href } from 'expo-router';
import { View } from 'react-native';
import { Button, Text } from '@organizer/ui';

export function FloatingAction({ href, label }: { href: Href; label: string }) {
  return (
    <View pointerEvents="box-none" className="absolute bottom-full left-0 right-0 z-10 items-center px-5">
      <Link href={href} asChild>
        <Button
          size="sm"
          className="min-h-touch rounded-full bg-white px-4"
          style={{ boxShadow: '0px 6px 14px rgba(0, 0, 0, 0.28), 0px 2px 4px rgba(0, 0, 0, 0.16)' }}
        >
          <Text className="text-zinc-950">{label}</Text>
        </Button>
      </Link>
    </View>
  );
}
