import { Link } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Card, Text } from '@organizer/ui';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { CoverImage } from '@/components/cover-image';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { CreateOrganizationCard } from '@/components/onboarding';
import { useOrganizationOnlineCounts, useOrganizations } from '@/lib/organizations';
import { errorMessageKey } from '@/lib/errors';

export default function Organizations() {
  const { t } = useTranslation(['common', 'errors']);
  const organizations = useOrganizations();
  const onlineCounts = useOrganizationOnlineCounts(organizations.data);

  return (
    <MainScreen title={t('common:nav.organizations')} refreshing={organizations.isFetching} onRefresh={() => void organizations.refetch()}>
      <CreateOrganizationCard />
      {organizations.isLoading ? <LoadingScreen /> : null}
      {organizations.error ? <Text role="alert">{t(errorMessageKey(organizations.error))}</Text> : null}
      {organizations.data?.length === 0 ? <Card><Text variant="muted">{t('common:orgs.empty')}</Text></Card> : null}
      {organizations.data?.map((org) => {
        const groups = t('common:orgs.groups', { count: org.group_count });
        const members = t('common:orgs.people', { count: org.member_count });
        const onlineCount = onlineCounts.get(org.id) ?? org.online_count;
        const online = t('common:orgs.online', { count: onlineCount });

        return (
          <Link key={org.id} href={{ pathname: '/organizations/[id]', params: { id: org.id } }} asChild>
            <Pressable role="link" aria-label={[org.name, groups, members, online].join(", ")} className="rounded-lg active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring">
              <Card>
                <CoverImage cover={org.logo_path} className="aspect-[2.4] rounded-2xl" />
                <View className="flex-row items-center gap-3">
                  {!org.logo_path ? <SubjectThumbnail kind="organization" /> : null}
                  <View className="min-w-0 flex-1 gap-1">
                    <Text variant="h3" wrapLongWords>{org.name}</Text>
                    {org.description ? <Text variant="muted" numberOfLines={2} wrapLongWords>{org.description}</Text> : null}
                  </View>
                </View>
                <View className="flex-row flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3">
                  <Text variant="small">{groups}</Text>
                  <Text variant="small">{members}</Text>
                  <View className="flex-row items-center gap-1.5">
                    <View aria-hidden className={`h-2 w-2 rounded-full ${onlineCount > 0 ? 'bg-green-500' : 'bg-muted-foreground'}`} />
                    <Text variant="small">{online}</Text>
                  </View>
                </View>
              </Card>
            </Pressable>
          </Link>
        );
      })}
    </MainScreen>
  );
}
