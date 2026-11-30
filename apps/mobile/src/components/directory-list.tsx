import type { ReactElement } from 'react';
import { ActivityIndicator, Platform, SectionList, View } from 'react-native';
import { remapProps } from 'nativewind';
import { useTranslation } from 'react-i18next';

import { Button, cn, Text } from '@organizer/ui';
import { directoryList } from '@/lib/list-pagination';

remapProps(SectionList, {
  className: 'style',
  contentContainerClassName: 'contentContainerStyle',
});

export function DirectoryList<T extends { id: string }>({
  sections, renderItem, header, empty, refreshing, onRefresh, onLoadMore, loadingMore, loadMoreFailed, hasFloatingAction,
  stickySectionHeaders = false,
}: {
  sections: { key: string; title: string; data: T[] }[];
  renderItem: (item: T) => ReactElement;
  header?: ReactElement;
  empty?: ReactElement;
  refreshing: boolean;
  onRefresh?: () => void;
  onLoadMore?: () => void;
  loadingMore: boolean;
  loadMoreFailed: boolean;
  hasFloatingAction: boolean;
  stickySectionHeaders?: boolean;
}) {
  const { t } = useTranslation('common');

  return (
    <SectionList
      className="min-h-0 flex-1 web:overscroll-contain"
      contentContainerClassName={cn(
        'w-full max-w-2xl self-center px-5 sm:px-8',
        hasFloatingAction ? 'pb-24' : 'pb-10',
      )}
      sections={sections}
      renderItem={({ item }) => renderItem(item)}
      renderSectionHeader={({ section }) => (
        <View className={cn('gap-2 py-4', stickySectionHeaders && 'bg-background')}>
          <Text variant="h3" numberOfLines={stickySectionHeaders ? 1 : undefined}>{section.title}</Text>
          <View className="border-b border-border" />
        </View>
      )}
      ItemSeparatorComponent={() => <View className="h-4" />}
      SectionSeparatorComponent={() => <View className="h-4" />}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={loadingMore ? <ActivityIndicator className="py-4" /> : loadMoreFailed ? (
        <Button variant="outline" onPress={onLoadMore}><Text>{t('actions.retry')}</Text></Button>
      ) : undefined}
      keyExtractor={(item) => item.id}
      stickySectionHeadersEnabled={stickySectionHeaders}
      initialNumToRender={directoryList.initialRenderCount}
      windowSize={directoryList.windowSize}
      onEndReached={loadMoreFailed ? undefined : onLoadMore}
      onEndReachedThreshold={directoryList.loadMoreThreshold}
      keyboardShouldPersistTaps="always"
      keyboardDismissMode={Platform.OS === 'web' ? 'none' : 'on-drag'}
      refreshing={refreshing}
      onRefresh={onRefresh}
    />
  );
}
