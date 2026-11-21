import { useTranslation } from 'react-i18next';

import { supportedLocales, type Locale } from '@organizer/i18n';
import { Button, Card, CardContent, Text } from '@organizer/ui';
import { SubHeader } from '@/components/main-screen';
import { CreateOrganizationCard } from '@/components/onboarding';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { setLocale } from '@/lib/i18n';
import { openBugReport } from '@/lib/sentry';
import { WebInstallSettings } from '@/components/web-install';
import { WebPushSettings } from '@/components/web-push-settings';
import { signOut } from '@/lib/web-push';
import { useTheme, type ThemePreference } from '@/providers/theme-provider';

export default function SettingsScreen() {
  const { t, i18n } = useTranslation(['settings', 'common', 'auth']);
  const { preference, setPreference } = useTheme();

  return (
    <Screen header={<SubHeader title={t('settings:title')} fallback="/profile" showProfile={false} />}>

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

      <WebInstallSettings />
      <WebPushSettings />
      <CreateOrganizationCard />

      <Button variant="destructive" onPress={() => void signOut()}>
        <Text>{t('auth:signOut')}</Text>
      </Button>
    </Screen>
  );
}
