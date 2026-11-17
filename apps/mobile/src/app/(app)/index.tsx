import { View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Settings } from 'lucide-react-native';

import { platformActivityTypes } from '@organizer/schemas';
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, palette, Text } from '@organizer/ui';
import { Screen } from '@/components/screen';
import { useTheme } from '@/providers/theme-provider';

// Home shell. The feed (Happening now / Today / This week / Open invitations) is built
// on top of this in the next pass.
export default function Home() {
  const { t } = useTranslation(['home', 'common', 'activityTypes', 'settings']);
  const { scheme } = useTheme();

  return (
    <Screen>
      <View className="flex-row items-center justify-between">
        <Text variant="h1">{t('home:title')}</Text>
        <Link href="/(app)/settings" asChild>
          <Button variant="ghost" size="icon" aria-label={t('settings:title')}>
            <Settings color={palette[scheme].foreground} size={22} />
          </Button>
        </Link>
      </View>

      <Card>
        <CardHeader>
          <CardTitle>{t('home:emptyTitle')}</CardTitle>
          <CardDescription>{t('home:emptyBody')}</CardDescription>
        </CardHeader>
        <View className="flex-row flex-wrap gap-2">
          {platformActivityTypes.map((type) => (
            <Badge key={type.key} variant="outline">
              <Text>{t(`activityTypes:${type.key}.name`)}</Text>
            </Badge>
          ))}
        </View>
        <Button disabled>
          <Text>{t('home:createActivity')}</Text>
        </Button>
      </Card>
    </Screen>
  );
}
