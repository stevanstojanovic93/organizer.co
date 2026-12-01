import { useState } from 'react';
import { Link } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Badge, Card, CardTitle, Text } from '@organizer/ui';
import { ListControls, matchesListSearch, type SortDirection } from '@/components/list-controls';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { CoverImage } from '@/components/cover-image';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { CreateOrganizationCard } from '@/components/onboarding';
import { useOrganizationCategories, type OrganizationCategory } from '@/components/organization-category';
import { useOrganizationOnlineCounts, useOrganizations, type Organization } from '@/lib/organizations';
import { errorMessageKey } from '@/lib/errors';

export default function Organizations() {
  const [filter, setFilter] = useState<'all' | 'created' | 'mine' | 'others'>('all');
  const [category, setCategory] = useState<OrganizationCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortDirection>('asc');
  const { t, i18n } = useTranslation(['common', 'errors']);
  const categories = useOrganizationCategories();
  const organizations = useOrganizations();
  const onlineCounts = useOrganizationOnlineCounts(organizations.data);

  const ownership = (org: Organization) =>
    org.created_by_me ? 'created' : org.my_status === 'active' ? 'mine' : 'others';
  const visibleOrganizations = (organizations.data ?? [])
    .filter((org) => filter === 'all' || ownership(org) === filter)
    .filter((org) => category === 'all' || org.category === category)
    .filter((org) => matchesListSearch(org.name, search))
    .sort((a, b) => a.name.localeCompare(b.name, i18n.resolvedLanguage) * (sort === 'asc' ? 1 : -1));

  const sections = [
    { key: 'created', title: t('common:listControls.createdByMe') },
    { key: 'mine', title: t('common:listControls.myOrganizations') },
    { key: 'others', title: t('common:listControls.otherOrganizations') },
  ] as const;

  return (
    <MainScreen title={t('common:nav.organizations')}
      searchToolbar
      toolbar={<ListControls search={search} onSearch={setSearch} filter={filter} onFilter={setFilter} sort={sort} onSort={setSort} filterGroupLabel={t('common:organizationCategories.membership')} extraFilter={{
        label: t('common:organizationCategories.label'),
        value: category,
        options: [{ value: 'all', label: t('common:organizationCategories.all') }, ...categories],
        onChange: setCategory,
      }} filters={[
        { value: 'all', label: t('common:listControls.all') },
        ...sections.map(({ key, title }) => ({ value: key, label: title })),
      ]} />}
      refreshing={organizations.isFetching} onRefresh={() => void organizations.refetch()}>
      <CreateOrganizationCard />
      {organizations.isLoading ? <LoadingScreen /> : null}
      {organizations.error ? <Text role="alert">{t(errorMessageKey(organizations.error))}</Text> : null}
      {organizations.data?.length === 0 ? <Card><Text variant="muted">{t('common:orgs.empty')}</Text></Card> : null}
      {!!organizations.data?.length && !visibleOrganizations.length ? (
        <Card><Text variant="muted">{t('common:listControls.noResults')}</Text></Card>
      ) : null}
      {sections.map(({ key, title }) => {
        const items = visibleOrganizations.filter((org) => ownership(org) === key);
        if (!items.length) return null;

        return (
          <View key={key} className="gap-4">
            <CardTitle divided className="text-xl">{title}</CardTitle>
            {items.map((org) => {
              const categoryLabel = org.category ? t(`common:organizationCategories.${org.category}`) : undefined;
              const groups = t('common:orgs.groups', { count: org.group_count });
              const members = t('common:orgs.people', { count: org.member_count });
              const onlineCount = onlineCounts.get(org.id) ?? org.online_count;
              const online = t('common:orgs.online', { count: onlineCount });

              return (
                <Link key={org.id} href={{ pathname: '/organizations/[id]', params: { id: org.id } }} asChild>
                  <Pressable role="link" aria-label={[org.name, categoryLabel, groups, members, online].filter(Boolean).join(", ")} className="rounded-lg active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring">
                    <Card>
                      <CoverImage cover={org.logo_path} className="aspect-[2.4] rounded-2xl" />
                      <View className="flex-row items-center gap-3">
                        {!org.logo_path ? <SubjectThumbnail kind="organization" /> : null}
                        <View className="min-w-0 flex-1 gap-1">
                          <Text variant="h3" wrapLongWords>{org.name}</Text>
                          {categoryLabel ? <Badge variant="outline" className="self-start"><Text>{categoryLabel}</Text></Badge> : null}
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
          </View>
        );
      })}
    </MainScreen>
  );
}
