import { Redirect, useLocalSearchParams } from 'expo-router';
import { Droplet, Flame, Zap } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { palette } from '@organizer/ui';

import { BottomNav } from '@/components/bottom-nav';
import { SubHeader } from '@/components/main-screen';
import { HeaderAccountActions } from '@/components/profile-link';
import { Screen } from '@/components/screen';
import { UsageCalculator } from '@/components/usage-calculator';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';

export default function BuildingConsumption() {
  const { utility } = useLocalSearchParams<{ utility: string }>();
  const { session } = useAuth();
  const { scheme } = useTheme();
  const { t } = useTranslation('common');
  if (utility !== 'electricity' && utility !== 'water' && utility !== 'gas') {
    return <Redirect href="/profile" />;
  }

  const icons = { electricity: Zap, water: Droplet, gas: Flame };
  const Icon = icons[utility];
  const titleIcon = (
    <View aria-hidden className="shrink-0">
      <Icon size={20} color={palette[scheme].foreground} />
    </View>
  );

  return (
    <Screen header={<SubHeader title={t(`building.consumption.${utility}`)} titleAccessory={titleIcon} fallback="/profile"
      showProfile={false} actions={<HeaderAccountActions showProfile={false} />} />}
      footer={<BottomNav />}>
      {session ? (
        <UsageCalculator key={`${session.user.id}:${utility}`} userId={session.user.id} utility={utility} />
      ) : null}
    </Screen>
  );
}
