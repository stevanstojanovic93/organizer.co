import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Card, Text } from '@organizer/ui';
import { ListControls, type SortDirection } from '@/components/list-controls';
import { DirectoryList } from '@/components/directory-list';
import { LoadingScreen } from '@/components/loading-screen';
import { MainScreen } from '@/components/main-screen';
import { CreateOrganizationCard } from '@/components/onboarding';
import { TribeCard } from '@/components/tribe-card';
import { errorMessageKey } from '@/lib/errors';
import { useMyOrg } from '@/lib/org';
import { useTribes } from '@/lib/tribes';

export default function Tribes() {
  const [filter, setFilter] = useState<'all' | 'created' | 'mine' | 'others'>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortDirection>('asc');
  const { t } = useTranslation(['tribes', 'common', 'errors']);
  const org = useMyOrg();
  const tribes = useTribes(org.data?.id, false, { search, filter, sort });

  if (org.isLoading) return <LoadingScreen />;

  const groups = tribes.data ?? [];
  const created = groups.filter((group) => group.createdByMe);
  const mine = groups.filter((group) => !group.createdByMe && group.myRole);
  const others = groups.filter((group) => !group.createdByMe && !group.myRole);
  const canCreate = !!org.data && org.data.role !== 'guest';
  const loadMore = tribes.hasNextPage && !tribes.isFetching
    ? () => void tribes.fetchNextPage({ cancelRefetch: false })
    : undefined;

  return (
    <MainScreen
      title={t('tribes:title')}
      customScroll
      searchToolbar
      toolbar={<ListControls search={search} onSearch={setSearch} filter={filter} onFilter={setFilter} sort={sort} onSort={setSort} filters={[
        { value: 'all', label: t('common:listControls.all') },
        { value: 'created', label: t('common:listControls.createdByMe') },
        { value: 'mine', label: t('tribes:mine') },
        { value: 'others', label: t('tribes:discover') },
      ]} />}
      floatingAction={canCreate ? { href: '/(app)/tribes/new', label: t('tribes:addTitle') } : undefined}
    >
      <DirectoryList
        key={JSON.stringify([org.data?.id, filter, sort, search])}
        sections={[
          { key: 'created', title: t('common:listControls.createdByMe'), data: created },
          { key: 'mine', title: t('tribes:mine'), data: mine },
          { key: 'others', title: t('tribes:discover'), data: others },
        ].filter((section) => section.data.length > 0)}
        renderItem={(group) => <TribeCard tribe={group} />}
        header={org.data ? undefined : <CreateOrganizationCard />}
        refreshing={tribes.isRefetching}
        onRefresh={() => void tribes.refetch()}
        onLoadMore={loadMore}
        loadingMore={tribes.isFetchingNextPage}
        loadMoreFailed={tribes.isFetchNextPageError}
        hasFloatingAction={canCreate}
        empty={tribes.isLoading ? <LoadingScreen /> : tribes.error ? (
          <Card><Text role="alert">{t(errorMessageKey(tribes.error))}</Text></Card>
        ) : (
          <Card><Text variant="muted">{t(search || filter !== 'all' ? 'common:listControls.noResults' : 'tribes:empty')}</Text></Card>
        )}
      />
    </MainScreen>
  );
}
