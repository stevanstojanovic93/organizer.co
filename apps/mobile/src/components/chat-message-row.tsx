import { memo, type ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import type { TFunction } from 'i18next';
import { Check, CheckCheck } from 'lucide-react-native';

import { cn, palette, Text, type ColorScheme } from '@organizer/ui';
import { ChatMessageContent, ChatPhoto, isChatPhoto } from '@/components/chat-message-content';
import { SwipeActions, SwipePressable } from '@/components/swipe-actions';
import { UserAvatar } from '@/components/user-avatar';
import type { ChatMessage } from '@/lib/chat';
import { formatChatDay, formatTime } from '@/lib/format';

type MessageRowProps = {
  message: ChatMessage;
  parent?: ChatMessage;
  dayStart?: Date;
  today: number;
  mine: boolean;
  scheme: ColorScheme;
  t: TFunction<'chat'>;
  status: 'sent' | 'delivered' | 'read';
  busy: boolean;
  onOpenMenu: (id: string) => void;
  onReply: (message: ChatMessage) => void;
  onDelete: (id: string) => void;
  onHide: (id: string) => void;
  onLayout?: ViewProps['onLayout'];
  children?: ReactNode;
};

export const ChatMessageRow = memo(function ChatMessageRow({
  message,
  parent,
  dayStart,
  today,
  mine,
  scheme,
  t,
  status,
  busy,
  onOpenMenu,
  onReply,
  onDelete,
  onHide,
  onLayout,
  children,
}: MessageRowProps) {
  const deleted = !!message.deleted_at;
  const photo = isChatPhoto(message);
  const read = status === 'read';
  const StatusIcon = status === 'sent' ? Check : CheckCheck;
  const openMessageMenu = () => onOpenMenu(message.id);
  const bubble = (
    <View className="gap-1">
      {photo ? <ChatPhoto message={message} onLongPress={openMessageMenu} /> : null}
      {!photo || parent || message.body !== message.attachment_name ? (
        <View
          className={cn(
            'relative min-w-0 max-w-full rounded-lg px-4 py-2.5',
            mine ? 'mr-2 bg-primary' : 'ml-2 bg-muted',
          )}
        >
          <View
            pointerEvents="none"
            aria-hidden
            className={cn(
              'absolute bottom-4 h-3 w-3 rotate-45 rounded-sm',
              mine ? '-right-1 bg-primary' : '-left-1 bg-muted',
            )}
          />
          {parent ? (
            <View className={cn('mb-1 flex-row items-center gap-2 border-l-2 pl-2', mine ? 'border-primary-foreground' : 'border-border')}>
              {isChatPhoto(parent) ? <ChatPhoto message={parent} thumbnail /> : null}
              <Text className={cn('min-w-0 shrink text-xs web:[overflow-wrap:anywhere]', mine ? 'text-primary-foreground' : 'text-muted-foreground')} numberOfLines={2}>
                {parent.authorName}: {parent.deleted_at ? t('deleted') : parent.body}
              </Text>
            </View>
          ) : null}
          {deleted ? (
            <Text className={cn('italic opacity-70', mine ? 'text-primary-foreground' : 'text-foreground')}>
              {t('deleted')}
            </Text>
          ) : <ChatMessageContent message={message} mine={mine} onLongPress={openMessageMenu} />}
        </View>
      ) : null}
    </View>
  );
  const interactiveBubble = (
    <SwipePressable
      className={cn('max-w-[85%]', mine ? 'self-end' : 'self-start')}
      onLongPress={openMessageMenu}
      accessibilityActions={[{ name: 'longpress', label: t('messageActions') }]}
      onAccessibilityAction={openMessageMenu}
    >
      {bubble}
    </SwipePressable>
  );

  return (
    <>
      {dayStart ? (
        <View className="my-1 flex-row items-center gap-3">
          <View className="h-px flex-1 bg-border" />
          <Text role="heading" variant="muted" className="text-xs font-medium">
            {formatChatDay(dayStart, today)}
          </Text>
          <View className="h-px flex-1 bg-border" />
        </View>
      ) : null}
      <View onLayout={onLayout} className={cn('w-full min-w-0 gap-1', mine ? 'items-end' : 'items-start')}>
        <View className="max-w-full flex-row items-center gap-1.5">
          <UserAvatar userId={message.author_id} path={message.authorAvatarPath} size={28} presenceSize={7} label={message.authorName} />
          {!mine ? <Text variant="muted" className="min-w-0 shrink text-xs" wrapLongWords>{message.authorName}</Text> : null}
        </View>
        {deleted ? (
          <SwipeActions busy={busy} actions={[{
            label: t('hideDeleted'),
            destructive: true,
            run: () => onHide(message.id),
          }]}>
            <View className={cn('max-w-[85%]', mine ? 'self-end' : 'self-start')}>{bubble}</View>
          </SwipeActions>
        ) : mine ? (
          <SwipeActions busy={busy} actions={[
            { label: t('delete'), destructive: true, run: () => onDelete(message.id) },
          ]}>
            {interactiveBubble}
          </SwipeActions>
        ) : (
          <SwipeActions direction="right" busy={false} onOpen={() => onReply(message)}
            actions={[{ label: t('reply'), run: () => onReply(message) }]}>
            {interactiveBubble}
          </SwipeActions>
        )}
        <View className="flex-row items-center gap-1">
          <Text variant="muted" className={mine ? 'text-xs' : 'text-[11px]'}>
            {formatTime(message.created_at)}
            {message.edited_at && !deleted ? ` · ${t('edited')}` : ''}
          </Text>
          {mine && !deleted ? (
            <View accessible accessibilityLabel={t(`status.${status}`)}>
              <StatusIcon size={14} color={read ? (scheme === 'dark' ? '#60a5fa' : '#2563eb') : palette[scheme].foreground} />
            </View>
          ) : null}
        </View>
        {children}
      </View>
    </>
  );
});
