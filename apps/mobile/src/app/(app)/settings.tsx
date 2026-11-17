import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { supportedLocales, type Locale } from '@organizer/i18n';
import { Button, Card, CardContent, Text } from '@organizer/ui';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { setLocale } from '@/lib/i18n';
import { openBugReport } from '@/lib/sentry';
import { supabase } from '@/lib/supabase';
import { useTheme, type ThemePreference } from '@/providers/theme-provider';

export default function SettingsScreen() {
  const { t, i18n } = useTranslation(['settings', 'common', 'auth']);
  const { preference, setPreference } = useTheme();

  return (
    <Screen>
      <View className="flex-row items-center gap-2">
        <Button variant="ghost" size="sm" onPress={() => router.back()}>
          <Text>{t('common:actions.back')}</Text>
        </Button>
        <Text variant="h2">{t('settings:title')}</Text>
      </View>

      <Card>
        <CardContent className="gap-3">
          <Text variant="label">{t('common:theme.label')}</Text>
          <SegmentedControl<ThemePreference>
            label={t('common:theme.label')}
            value={preference}
            onChange={setPreference}
            options={[
              { value: 'system', label: t('common:theme.system') },
              { value: 'light', label: t('common:theme.light') },
              { value: 'dark', label: t('common:theme.dark') },
            ]}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="gap-3">
          <Text variant="label">{t('common:language.label')}</Text>
          <SegmentedControl<Locale>
            label={t('common:language.label')}
            value={i18n.language as Locale}
            onChange={(l) => void setLocale(l)}
            options={supportedLocales.map((l) => ({ value: l, label: t(`common:language.${l}`) }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="gap-3">
          <Text variant="label">{t('settings:reportProblem')}</Text>
          <Text variant="muted">{t('settings:reportProblemHint')}</Text>
          <Button variant="outline" onPress={openBugReport}>
            <Text>{t('settings:reportProblem')}</Text>
          </Button>
        </CardContent>
      </Card>

      <Button variant="destructive" onPress={() => void supabase.auth.signOut()}>
        <Text>{t('auth:signOut')}</Text>
      </Button>
    </Screen>
  );
}
