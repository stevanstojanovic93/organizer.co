import { CoverImage } from '@/components/cover-image';
import { Pressable, View } from 'react-native';
import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ChevronRight, EyeOff, Plus, Users } from 'lucide-react-native';

import { Badge, Button, Card, palette, Text } from '@organizer/ui';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { CreateOrganizationCard } from '@/components/onboarding';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';
import { useTribes, type TribeListItem } from '@/lib/tribes';
import { useTheme } from '@/providers/theme-provider';

export default function Tribes() {
  const { t } = useTranslation(['tribes', 'common', 'errors']);
  const { scheme } = useTheme();
  const org = useMyOrg();
  const tribes = useTribes(org.data?.id);

  if (org.isLoading || tribes.isLoading) return <LoadingScreen />;

  const mine = (tribes.data ?? []).filter((x) => x.myRole);
  const others = (tribes.data ?? []).filter((x) => !x.myRole);
  const canCreate = org.data && org.data.role !== 'guest';

  return (
    <MainScreen
      title={t('tribes:title')}
      refreshing={tribes.isRefetching}
      onRefresh={() => void tribes.refetch()}
      compactAction={canCreate ? (
        <Link href="/(app)/tribes/new" asChild>
          <Button size="icon" className="rounded-full" aria-label={t('tribes:create')}>
            <Plus color={palette[scheme].primaryForeground} size={22} />
          </Button>
        </Link>
      ) : undefined}
    >
      <CreateOrganizationCard />
      {tribes.error ? <Text role="alert">{t(errorMessageKey(tribes.error))}</Text> : null}
      {tribes.data?.length === 0 ? (
        <Card><Text variant="muted">{t('tribes:empty')}</Text></Card>
      ) : null}
      {mine.length ? (
        <View className="gap-4">
          <Text variant="h3">{t('tribes:mine')}</Text>
          {mine.map((x) => (
            <TribeCard key={x.id} tribe={x} />
          ))}
        </View>
      ) : null}
      {others.length ? (
        <View className="gap-4">
          <Text variant="h3">{t('tribes:discover')}</Text>
          {others.map((x) => (
            <TribeCard key={x.id} tribe={x} />
          ))}
        </View>
      ) : null}
    </MainScreen>
  );
}

function TribeCard({ tribe }: { tribe: TribeListItem }) {
  const { t } = useTranslation(['tribes']);
  const { scheme } = useTheme();
  return (
    <Link href={{ pathname: '/(app)/tribes/[id]', params: { id: tribe.id } }} asChild>
      <Pressable role="link" aria-label={tribe.name} className="rounded-lg active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring">
        <Card>
          <CoverImage cover={tribe.coverPath} className="aspect-[2.4] rounded-2xl" />
          <View className="flex-row items-center gap-3">
            {!tribe.coverPath ? <SubjectThumbnail kind="tribe" /> : null}
            <View className="min-w-0 flex-1 gap-0.5">
              <View className="flex-row items-center gap-2">
                <Text variant="h3" className="min-w-0 shrink tracking-tight">{tribe.name}</Text>
                {!tribe.isListed ? <EyeOff size={16} color={palette[scheme].mutedForeground} /> : null}
              </View>
              {tribe.description ? (
                <Text variant="muted" wrapLongWords numberOfLines={2}>{tribe.description}</Text>
              ) : null}
            </View>
            <ChevronRight size={18} color={palette[scheme].mutedForeground} />
          </View>
          <View className="flex-row flex-wrap items-center gap-2 border-t border-border pt-3">
            {tribe.members !== null ? (
              <View className="flex-row items-center gap-2">
                <Users size={16} color={palette[scheme].mutedForeground} />
                <Text variant="small">{t('tribes:members', { count: tribe.members })}</Text>
              </View>
            ) : null}
            <Badge variant="outline"><Text>{t(`tribes:joinPolicy.${tribe.joinPolicy}`)}</Text></Badge>
            {tribe.myRole ? (
              <Badge variant="secondary" className="bg-feature">
                <Text>{t(`tribes:roles.${tribe.myRole}`)}</Text>
              </Badge>
            ) : tribe.myStatus === 'requested' ? (
              <Badge variant="outline">
                <Text>{t('tribes:requested')}</Text>
              </Badge>
            ) : null}
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}
