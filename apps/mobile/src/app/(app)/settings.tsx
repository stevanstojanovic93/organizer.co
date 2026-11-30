import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { supportedLocales, type Locale } from '@organizer/i18n';
import { Button, Card, CardContent, Text } from '@organizer/ui';
import { SubHeader } from '@/components/main-screen';
import { CreateOrganizationCard } from '@/components/onboarding';
import { ConfirmButton } from '@/components/confirm-button';
import { deleteCurrentAccount } from '@/lib/accounts';
import { useAuth } from '@/providers/auth-provider';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { setLocale } from '@/lib/i18n';
import { openBugReport } from '@/lib/sentry';
import { WebInstallSettings } from '@/components/web-install';
import { PushSettings } from '@/components/push-settings';
import { SignOutButton } from '@/components/sign-out-button';
import { useTheme, type ThemePreference } from '@/providers/theme-provider';

export default function SettingsScreen() {
  const { t, i18n } = useTranslation(['settings', 'common']);
  const { preference, setPreference } = useTheme();

  const { session } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [deletionError, setDeletionError] = useState<'deleteAccountError' | 'deleteAccountRequiresOwner' | null>(null);

  const deleteAccount = async () => {
    if (!session || deleting) return;
    setDeleting(true);
    setDeletionError(null);
    try {
      const result = await deleteCurrentAccount(session.user.id);
      if (result !== 'deleted') {
        setDeletionError(result === 'requires_owner' ? 'deleteAccountRequiresOwner' : 'deleteAccountError');
      }
    } catch {
      setDeletionError('deleteAccountError');
    } finally {
      setDeleting(false);
    }
  };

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
      <PushSettings />
      <CreateOrganizationCard />

      <SignOutButton variant="destructive" disabled={deleting} />
      <Card>
        <CardContent className="gap-3">
          <Text variant="label">{t('settings:deleteAccount')}</Text>
          <Text variant="muted">{t('settings:deleteAccountHint')}</Text>
          {deletionError ? <Text role="alert" className="text-destructive">{t(deletionError)}</Text> : null}
          <ConfirmButton
            message={t('settings:deleteAccountConfirm')}
            onConfirm={() => void deleteAccount()}
            loading={deleting}
            disabled={deleting}
          >
            <Text>{t('settings:deleteAccount')}</Text>
          </ConfirmButton>
        </CardContent>
      </Card>
    </Screen>
  );
}
