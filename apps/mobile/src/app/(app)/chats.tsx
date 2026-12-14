import { useMemberships, useMyOrg } from "@/lib/org";
import { useStudio } from "@/lib/studio";
import { supabase } from "@/lib/supabase";
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { CheckCheck, ListChecks, MailCheck, Minus, Trash2, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, cn, palette, Text } from '@organizer/ui';
import { BottomActionBar } from '@/components/bottom-action-bar';
import { ConfirmButton } from '@/components/confirm-button';
import { MainScreen } from '@/components/main-screen';
import { SwipeActions, SwipePressable } from '@/components/swipe-actions';
import { SelectionCheckbox } from '@/components/selection-checkbox';
import { LoadingScreen } from '@/components/loading-screen';
import { useChatSubject, useDismissConversation, useMarkConversationRead, useMyConversations } from '@/lib/chat';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { useTheme } from '@/providers/theme-provider';

export default function ChatsScreen() {
  const { t } = useTranslation(['chat', 'common', 'errors', 'settings']);
  const { scheme } = useTheme();
  const colors = palette[scheme];
  const org = useMyOrg();
  const memberships = useMemberships();
  const studio = useStudio(org.data?.id);
  const studioChannel = useChatSubject("organization", studio.data ? org.data?.id : undefined);
  const [channelError, setChannelError] = useState(false);
  const [openingChannel, setOpeningChannel] = useState(false);
  async function openStudioChannel() {
    if (!org.data || openingChannel) return;
    setOpeningChannel(true);
    setChannelError(false);
    try {
      const { error } = await supabase.rpc('open_organization_chat', { p_org: org.data.id });
      if (error) throw error;
      router.push({ pathname: '/(app)/chat/[kind]/[id]', params: { kind: 'organization', id: org.data.id } });
    } catch {
      setChannelError(true);
    } finally {
      setOpeningChannel(false);
    }
  }
  const conversations = useMyConversations();
  const dismiss = useDismissConversation();
  const markRead = useMarkConversationRead();
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const rows = conversations.data?.pages.flatMap((page) => page.items) ?? [];
  const items = [...new Map(rows.map((chat) => [chat.id, chat])).values()];

  const selected = items.filter(({ id }) => selectedIds.includes(id));
  const canDismiss = (chat: (typeof items)[number]) => !chat.studioChannel || !!memberships.data?.some(
    ({ id, role, status }) => id === chat.subjectId && role === 'owner' && status === 'active',
  );
  const dismissibleSelected = selected.filter(canDismiss);
  const selectedUnread = selected.flatMap(({ id, unread, lastMessage }) => unread && lastMessage
    ? [{ id, messageId: lastMessage.id }] : []);
  const allSelected = items.length > 0 && selected.length === items.length;
  const pending = markRead.isPending || dismiss.isPending;

  const toggleSelection = () => {
    setSelecting(!selecting);
    setSelectedIds([]);
  };

  return (
    <MainScreen
      title={selecting ? t('settings:inbox.selectedCount', { count: selected.length }) : t('common:nav.chats')}
      showProfile={!selecting}
      onRefresh={() => void conversations.refetch()}
      refreshing={conversations.isRefetching}
      compactAction={selecting ? (
        <View className="flex-row items-center gap-1">
          <Button size="icon" disabled={!items.length || pending}
            aria-label={t(allSelected ? 'settings:inbox.clearSelection' : 'settings:inbox.selectAll')}
            onPress={() => setSelectedIds(allSelected ? [] : items.map(({ id }) => id))}>
            {allSelected
              ? <Minus size={18} color={colors.primaryForeground} aria-hidden />
              : <CheckCheck size={18} color={colors.primaryForeground} aria-hidden />}
          </Button>
          <Button size="icon" variant="outline" className="rounded-full" disabled={pending}
            aria-label={t('common:actions.cancel')} onPress={toggleSelection}>
            <X size={20} color={colors.foreground} />
          </Button>
        </View>
      ) : items.length ? (
        <Button size="icon" disabled={pending} aria-label={t('settings:inbox.select')} onPress={toggleSelection}>
          <ListChecks size={18} color={colors.primaryForeground} aria-hidden />
        </Button>
      ) : undefined}
      footer={selecting ? (
        <BottomActionBar>
          <ConfirmButton size="sm" triggerClassName="grow" disabled={!dismissibleSelected.length || pending} loading={dismiss.isPending}
            onConfirm={() => dismiss.mutate(dismissibleSelected.map(({ id, lastMessageAt }) => ({ id, through: lastMessageAt })), { onSuccess: toggleSelection })}>
            <Trash2 size={18} color={colors.destructive} />
            <Text>{t('settings:inbox.deleteSelected')}</Text>
          </ConfirmButton>
          <Button size="sm" className="grow" loading={markRead.isPending} disabled={!selectedUnread.length || pending}
            onPress={() => markRead.mutate(selectedUnread, { onSuccess: toggleSelection })}>
            <MailCheck size={18} color={colors.primaryForeground} />
            <Text>{t('settings:inbox.markRead')}</Text>
          </Button>
        </BottomActionBar>
      ) : undefined}
    >
      {studio.data && !selecting && (
        <Button variant="outline" loading={openingChannel} onPress={() => void openStudioChannel()}>
          <SubjectThumbnail kind="organization" coverPath={studioChannel.data?.coverPath} name={org.data?.name} className="h-7 w-7 rounded-full" />
          <Text>{org.data?.name}</Text>
        </Button>
      )}
      {channelError && <Text role="alert">{t('errors:generic')}</Text>}
      {conversations.isLoading ? <LoadingScreen /> : null}
      {markRead.error || dismiss.error ? <Text role="alert">{t(errorMessageKey(markRead.error ?? dismiss.error))}</Text> : null}
      {conversations.error ? <Text role="alert">{t(errorMessageKey(conversations.error))}</Text> : null}
      {conversations.isSuccess && items.length === 0 && !conversations.hasNextPage ? (
        <Card><Text variant="muted">{t('chat:list.empty')}</Text></Card>
      ) : null}
      <View className="gap-4">
        {items.map((chat) => {
          const group = chat.kind === 'tribe';
          const kind = chat.kind === 'studio_direct' ? t('chat:list.direct') : t(chat.kind === 'organization' ? 'chat:list.organization' : group ? 'chat:list.group' : 'chat:list.activity');
          const preview = chat.lastMessage
            ? chat.lastMessage.deleted_at ? t('chat:deleted') : chat.lastMessage.body
            : t('chat:list.noMessages');
          const label = [chat.title, kind, chat.unread ? t('chat:list.unread') : null].filter(Boolean).join(', ');
          const checked = selectedIds.includes(chat.id);
          const card = (
            <Card className={cn('min-h-20 flex-row items-center gap-4 p-4 sm:p-5', chat.unread && 'border-primary', selecting && checked && 'border-primary bg-feature')}>
              {!selecting && chat.unread ? <View className="mt-2 h-2 w-2 self-start rounded-full bg-primary" /> : null}
              <SubjectThumbnail kind={chat.kind} coverPath={chat.coverPath} avatarPath={chat.avatarPath} name={chat.title} className="self-start rounded-full" />
              <View className="min-w-0 flex-1 gap-1.5">
                <View className="flex-row items-center gap-2">
                  <Text wrapLongWords numberOfLines={2} className="min-w-0 shrink font-semibold">{chat.title}</Text>
                </View>
                <Text variant="muted" numberOfLines={1}>{preview}</Text>
                <View className="flex-row flex-wrap items-center justify-between gap-x-2">
                  <Text variant="muted" className="text-xs">{kind}</Text>
                  {chat.lastMessageAt ? (
                    <Text variant="muted" className="text-xs">{formatDateTime(chat.lastMessageAt)}</Text>
                  ) : null}
                </View>
              </View>
              {selecting ? <View className="self-center"><SelectionCheckbox checked={checked} /></View> : null}
            </Card>
          );
          const row = (
            <SwipePressable
              role={selecting ? 'checkbox' : 'link'}
              aria-label={label}
              aria-checked={selecting ? checked : undefined}
              disabled={selecting && pending}
              className="rounded-lg active:opacity-80 web:focus-visible:ring-2 web:focus-visible:ring-ring"
              onPress={() => {
                if (selecting) {
                  setSelectedIds((ids) => ids.includes(chat.id) ? ids.filter((id) => id !== chat.id) : [...ids, chat.id]);
                  return;
                }
                router.push({ pathname: '/(app)/chat/[kind]/[id]', params: { kind: chat.kind, id: chat.subjectId } });
              }}
            >
              {card}
            </SwipePressable>
          );
          const messageId = chat.lastMessage?.id;
          return selecting ? <View key={chat.id}>{row}</View> : (
            <SwipeActions key={chat.id} busy={pending} actions={[
              ...(chat.unread && messageId ? [{
                label: t('settings:inbox.markRead'),
                run: () => markRead.mutate([{ id: chat.id, messageId }]),
              }] : []),
              ...(canDismiss(chat) ? [{
                label: t('common:actions.delete'),
                destructive: true,
                run: () => dismiss.mutate([{ id: chat.id, through: chat.lastMessageAt }]),
              }] : []),
            ]}>
              {row}
            </SwipeActions>
          );
        })}
      </View>
      {conversations.hasNextPage ? (
        <Button variant="outline" onPress={() => void conversations.fetchNextPage()} loading={conversations.isFetchingNextPage} disabled={conversations.isRefetching}>
          <Text>{t('chat:list.showMore')}</Text>
        </Button>
      ) : null}
    </MainScreen>
  );
}
