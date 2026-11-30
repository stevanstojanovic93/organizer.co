import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react-native';

import { cn, Input, palette, Text } from '@organizer/ui';
import { UserAvatar } from '@/components/user-avatar';
import type { Member } from '@/lib/org';
import { useTheme } from '@/providers/theme-provider';

/** Searchable checkbox list of colleagues. `exclude` hides people (yourself, already invited). */
export function MemberPicker({
  members,
  selected,
  onChange,
  exclude = [],
  officeNames,
}: {
  members: Member[];
  selected: string[];
  onChange: (ids: string[]) => void;
  exclude?: string[];
  officeNames?: ReadonlyMap<string, string>;
}) {
  const { t } = useTranslation(['common', 'settings']);
  const { scheme } = useTheme();
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter(
      (m) =>
        !exclude.includes(m.userId) &&
        (!q || m.displayName.toLowerCase().includes(q) || (m.department ?? '').toLowerCase().includes(q) ||
          (officeNames?.get(m.officeId ?? '') ?? '').toLowerCase().includes(q)),
    );
  }, [members, exclude, officeNames, query]);

  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);

  return (
    <View className="gap-2">
      <Input value={query} onChangeText={setQuery} placeholder={t('common:search')} aria-label={t('common:search')} autoCapitalize="none" />
      <View className="overflow-hidden rounded-lg border border-border">
        {visible.length === 0 ? (
          <Text variant="muted" className="p-3">
            {t('common:noResults')}
          </Text>
        ) : (
          visible.map((m, i) => {
            const checked = selected.includes(m.userId);
            const secondary = officeNames
              ? officeNames.get(m.officeId ?? '') ?? t('settings:profile.noOffice')
              : m.department;
            return (
              <Pressable
                key={m.userId}
                role="checkbox"
                aria-checked={checked}
                onPress={() => toggle(m.userId)}
                className={cn('min-h-touch flex-row items-center gap-3 px-3 py-2 active:bg-muted', i > 0 && 'border-t border-border')}
              >
                <View
                  className={cn(
                    'h-5 w-5 items-center justify-center rounded-lg border',
                    checked ? 'border-primary bg-primary' : 'border-input bg-background',
                  )}
                >
                  {checked ? <Check size={14} color={palette[scheme].primaryForeground} /> : null}
                </View>
                <UserAvatar userId={m.userId} path={m.avatarPath} name={m.displayName} size={32} presenceSize={8} />
                <View className="min-w-0 flex-1">
                  <Text wrapLongWords>{m.displayName}</Text>
                  {secondary ? <Text variant="muted" wrapLongWords>{secondary}</Text> : null}
                </View>
              </Pressable>
            );
          })
        )}
      </View>
    </View>
  );
}
