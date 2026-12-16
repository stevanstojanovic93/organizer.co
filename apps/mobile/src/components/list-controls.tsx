import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Filter, Search } from 'lucide-react-native';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { cn, Input, palette, Text } from '@organizer/ui';
import { useTheme } from '@/providers/theme-provider';
import { ChoiceDropdown, type ChoiceGroup } from '@/components/choice-dropdown';

export type SortDirection = 'asc' | 'desc';

export function matchesListSearch(value: string, query: string) {
  return value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

const searchDebounceMs = 250;
const controlHeight = '!h-9 !min-h-9 !max-h-9';
const compactButton = cn(controlHeight, 'w-9 shrink-0 rounded-full border-foreground/35 p-0');

export function ListControls<T extends string, Extra extends string = never>({ filters, sort, onSort, search, onSearch, searchLabel, extraFilter, filterGroupLabel, showFilterLabel, ...selection }: {
  search: string;
  onSearch: (value: string) => void;
  searchLabel?: string;
  showFilterLabel?: boolean;
  extraFilter?: ChoiceGroup<Extra>;
  filterGroupLabel?: string;
  filters: { value: T; label: string }[];
  sort?: SortDirection;
  onSort?: (value: SortDirection) => void;
} & ({ multiple: true; filter: T[]; onFilter: (value: T[]) => void }
  | { multiple?: false; filter: T; onFilter: (value: T) => void })) {
  const [searchInput, setSearchInput] = useState(search);
  const query = searchInput.trim();

  useEffect(() => {
    if (query === search) return;
    if (!query) {
      onSearch('');
      return;
    }
    const timeout = setTimeout(() => onSearch(query), searchDebounceMs);
    return () => clearTimeout(timeout);
  }, [query, search, onSearch]);

  const { t } = useTranslation('common');
  const { scheme } = useTheme();
  const colors = palette[scheme];
  const filterLabel = t('listControls.filter');
  const SortIcon = sort === 'asc' ? ArrowUp : ArrowDown;

  return (
    <View className="flex-row items-center gap-2">
      <View className="min-w-0 flex-1 justify-center">
        <Input
          className={cn(!showFilterLabel && controlHeight, 'rounded-full pl-9 pr-3 text-sm')}
          aria-label={searchLabel ?? t('search')}
          placeholder={searchLabel ?? t('search')}
          value={searchInput}
          onChangeText={setSearchInput}
          returnKeyType="search"
          submitBehavior="submit"
        />
        <View pointerEvents="none" className="absolute left-3">
          <Search size={16} color={colors.foreground} />
        </View>
      </View>
      {sort && onSort ? (
        <ChoiceDropdown<SortDirection>
          label={t('listControls.sort')}
          triggerIcon={<SortIcon size={16} color={colors.foreground} />}
          menuWidth={240}
          size="sm"
          triggerClassName={compactButton}
          hitSlop={4}
          required
          value={sort}
          options={[
            { value: 'asc', label: t('listControls.ascending') },
            { value: 'desc', label: t('listControls.descending') },
          ]}
          onChange={(value) => { if (value) onSort(value); }}
        />
      ) : null}
      <ChoiceDropdown<T, Extra>
        extraGroup={extraFilter}
        groupLabel={filterGroupLabel}
        label={filterLabel}
        triggerIcon={showFilterLabel ? (
          <>
            <Filter size={18} color={colors.foreground} aria-hidden />
            <Text>{filterLabel}</Text>
          </>
        ) : <Filter size={16} color={colors.foreground} />}
        menuWidth={240}
        size={showFilterLabel ? undefined : 'sm'}
        triggerClassName={cn(!showFilterLabel && compactButton, ((selection.multiple ? selection.filter.some((value) => value !== 'all') : selection.filter !== 'all') || (extraFilter && extraFilter.value !== 'all')) && 'border-foreground/60 bg-muted')}
        hitSlop={4}
        options={filters}
        {...(selection.multiple
          ? { multiple: true, value: selection.filter, onChange: selection.onFilter }
          : { required: true, value: selection.filter, onChange: (value: T | undefined) => { if (value) selection.onFilter(value); } })}
      />
    </View>
  );
}
