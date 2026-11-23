import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ViewProps } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, CheckCheck, ImagePlus, KeyboardOff, Paperclip, Plus, Send, Smile, X } from 'lucide-react-native';

import { Button, cn, Input, palette, Text } from '@organizer/ui';
import { UserAvatar } from '@/components/user-avatar';
import { SwipeActions, SwipePressable } from '@/components/swipe-actions';
import { ChatMessageContent, ChatPhoto, isChatPhoto } from '@/components/chat-message-content';
import { BottomNav } from '@/components/bottom-nav';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { ReportForm } from '@/components/report-form';
import { pickChatDocument, pickChatPhoto, type ChatAttachment } from '@/lib/chat-attachments';
import { useActivity } from '@/lib/activities';
import {
  useConversation,
  useChatView,
  useDeleteMessage,
  useEditMessage,
  useHideDeletedMessage,
  useMessages,
  useReadReceipts,
  useReportMessage,
  useSendMessage,
  type ChatMessage,
  type ConversationKind,
} from '@/lib/chat';
import { errorMessageKey } from '@/lib/errors';
import { formatChatDay, formatTime, localCalendarDay } from '@/lib/format';
import { useTribe } from '@/lib/tribes';
import { useReport } from '@/lib/admin';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';

const composerEmojis = {
  faces: '😀 😃 😄 😁 😆 😅 😂 🤣 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤔 🤭 🫢 🤫 🤨 😐 😏 😬 🙄 😴 😎 🤓 🥳 😮 😱 😳 🥹 😢 😭 😤 😡 🤯 🤗 🫠'.split(' '),
  gestures: '👍 👎 👏 🙌 👐 🤝 🙏 ✌️ 🤞 🤟 👌 🤌 🤏 👊 ✊ 💪 👋 ✋ 🖐️ 🫶 👈 👉 👆 👇 🫡 👀'.split(' '),
  food: '☕ 🍵 🧋 🥤 🍺 🍻 🍷 🍕 🍔 🍟 🌭 🥪 🌮 🍜 🍣 🍝 🥗 🍿 🍩 🍪 🎂 🍰 🍫 🍎 🍓 🍉 🍌 🥑'.split(' '),
  activities: '⚽ 🏀 🏐 🏈 🎾 🏓 🏸 🎯 🎱 🎳 🏆 🥇 🎮 🎲 ♟️ 🧩 🎸 🎤 🎧 🎨 🎬 🏃 🚴 🏊 🧘 🏕️'.split(' '),
  nature: '🐶 🐱 🐭 🦊 🐻 🐼 🐸 🐵 🐝 🦋 🐢 🐙 🦄 🌱 🌿 🌵 🌷 🌻 🌴 🍀 🍂 ☀️ 🌙 ⭐ 🌈 ⛈️ ❄️ 🌊'.split(' '),
  symbols: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💕 💯 ✅ ❌ ⚠️ ❗ ❓ 🔥 ✨ 💫 🎉 🎊 🎈 🎁 💡 📌 📣 🚀 ⏰'.split(' '),
};
const emojiCategories = Object.keys(composerEmojis) as (keyof typeof composerEmojis)[];
const messageLimit = 4000;
const composerLineHeight = 24;
const composerMinHeight = 44;
const composerMaxHeight = composerMinHeight + composerLineHeight * 3;
const isWeb = Platform.OS === 'web';

const keepComposerFocused: NonNullable<ViewProps['onPointerDown']> = (event) => {
  const target: unknown = event.target;
  if (target instanceof Element && target.closest('[role="button"], button')) event.preventDefault();
};

export default function ChatScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: ConversationKind; id: string }>();
  const { t } = useTranslation(['chat', 'common', 'errors']);
  const { scheme } = useTheme();
  const { session } = useAuth();
  const me = session?.user.id;
  const conversation = useConversation(kind, id);
  const conversationId = conversation.data?.id;
  const organizationId = conversation.data?.organization_id;
  const messages = useMessages(conversationId);
  const receipts = useReadReceipts(conversationId);
  const send = useSendMessage(conversationId);
  const edit = useEditMessage(conversationId);
  const del = useDeleteMessage(conversationId);
  const hide = useHideDeletedMessage(conversationId);
  const report = useReportMessage();
  const userReport = useReport();
  const activity = useActivity(kind === 'activity' ? id : undefined);
  const groupId = activity.data?.activity.tribe_id;
  const tribe = useTribe(kind === 'tribe' ? id : groupId ?? undefined);
  useChatView(conversationId, messages.data?.at(-1)?.id);

  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [attachmentError, setAttachmentError] = useState(false);
  const [picking, setPicking] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const [webKeyboardInset, setWebKeyboardInset] = useState(0);
  const [composerHeight, setComposerHeight] = useState(composerMinHeight);
  const [composerPanel, setComposerPanel] = useState<'actions' | 'emoji' | null>(null);
  const [emojiCategory, setEmojiCategory] = useState<keyof typeof composerEmojis>('faces');
  const [messageMenuId, setMessageMenuId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const [reportingMessageId, setReportingMessageId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const composer = useRef<ComponentRef<typeof TextInput>>(null);

  useLayoutEffect(() => {
    if (!isWeb || !composer.current) return;
    const textarea = composer.current as unknown as HTMLTextAreaElement;
    const resize = () => {
      textarea.style.height = '0px';
      const height = textarea.scrollHeight + 2;
      textarea.style.height = `${Math.max(composerMinHeight, Math.min(height, composerMaxHeight))}px`;
      textarea.style.overflowY = height > composerMaxHeight ? 'auto' : 'hidden';
    };
    resize();

    let width = textarea.clientWidth;
    const observer = new ResizeObserver(() => {
      const nextWidth = textarea.clientWidth;
      if (nextWidth === width) return;
      width = nextWidth;
      resize();
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [text, conversationId, messages.isLoading]);

  useEffect(() => {
    if (!isWeb || !composerFocused || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const resize = () => {
      const inset = window.innerHeight - viewport.height - viewport.offsetTop;
      setWebKeyboardInset(viewport.scale === 1 ? Math.max(0, inset) : 0);
    };
    resize();
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
    };
  }, [composerFocused]);

  useEffect(() => {
    if (!isWeb || (composerPanel !== 'actions' && !messageMenuId)) return;
    const dismissActions = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (messageMenuId) setMessageMenuId(null);
        else setComposerPanel(null);
      }
    };
    window.addEventListener('keydown', dismissActions);
    return () => window.removeEventListener('keydown', dismissActions);
  }, [composerPanel, messageMenuId]);

  const visibleMessages = (messages.data ?? []).filter((m) => !m.deleted_at || !m.hiddenForMe);
  const today = localCalendarDay(new Date());
  const latestVisibleMessageId = visibleMessages.at(-1)?.id;
  const scrollToLatest = useCallback(() => {
    scroll.current?.scrollToEnd({ animated: false });
  }, []);

  useEffect(() => {
    if (!latestVisibleMessageId) return;
    const frame = requestAnimationFrame(scrollToLatest);
    return () => cancelAnimationFrame(frame);
  }, [latestVisibleMessageId, scrollToLatest]);

  const groupName = tribe.data?.tribe.name;
  const title = kind === 'tribe' ? groupName : activity.data?.activity.title;
  const subtitle = kind === 'tribe'
    ? t('chat:list.group')
    : groupName
      ? t('chat:activityInGroup', { group: groupName })
      : groupId === null
        ? t('chat:activityWithoutGroup')
        : t('chat:list.activity');
  const byId = new Map((messages.data ?? []).map((m) => [m.id, m]));
  const seenThrough = receipts.data?.read ? Date.parse(receipts.data.read) : -Infinity;
  const deliveredThrough = receipts.data?.delivered ? Date.parse(receipts.data.delivered) : -Infinity;

  const isSubmitting = send.isPending || edit.isPending;
  const canSubmit = !!text.trim() || (!editing && !!attachment);
  const chooseAttachment = async (pick: () => Promise<ChatAttachment | null>) => {
    setComposerPanel(null);
    setPicking(true);
    setAttachmentError(false);
    try {
      const selected = await pick();
      if (selected) setAttachment(selected);
    } catch {
      setAttachmentError(true);
    } finally {
      setPicking(false);
    }
  };

  const submit = () => {
    if (!canSubmit || isSubmitting || picking) return;
    const body = text.trim();
    const originalText = text;
    const clear = () => {
      setText((draft) => draft === originalText ? '' : draft);
      setEditing(null);
      setReplyTo(null);
      setAttachment(null);
      setAttachmentError(false);
    };
    if (editing) {
      edit.mutate({ id: editing.id, body }, { onSuccess: clear });
    } else {
      send.mutate({ body, replyTo: replyTo?.id, attachment }, { onSuccess: clear });
    }
    setComposerPanel(null);
  };

  const error = send.error ?? edit.error ?? del.error ?? hide.error;

  const replyToMessage = (message: ChatMessage) => {
    setReplyTo(message);
    setEditing(null);
    composer.current?.focus();
  };

  const messageMenu = visibleMessages.find((message) => message.id === messageMenuId && !message.deleted_at);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={isWeb && composerFocused ? { paddingBottom: webKeyboardInset } : undefined}
      >
        <View className="w-full max-w-2xl self-center px-5 pt-4 sm:px-8">
          <SubHeader title={title ?? t('chat:title')} subtitle={subtitle} fallback="/chats" showProfile={false} />
        </View>
        {(conversation.isLoading || messages.isLoading) ? <LoadingScreen /> : !conversationId ? (
          <View className="w-full max-w-2xl flex-1 self-center px-5 py-6">
            <Text variant="muted">{t('chat:notMember')}</Text>
          </View>
        ) : (
          <>
            <View className="relative z-10 flex-1">
              <ScrollView
                ref={scroll}
                className="flex-1"
                keyboardShouldPersistTaps="always"
                keyboardDismissMode="none"
                onTouchStart={composerPanel === 'actions' ? () => setComposerPanel(null) : undefined}
                onPointerDown={isWeb && composerPanel === 'actions' ? () => setComposerPanel(null) : undefined}
                onLayout={scrollToLatest}
                contentContainerClassName="w-full max-w-2xl self-center gap-3 px-5 py-4"
              >
                {messages.error ? (
                  <Text role="alert" className="text-destructive">{t(errorMessageKey(messages.error))}</Text>
                ) : visibleMessages.length === 0 ? <Text variant="muted">{t('chat:empty')}</Text> : null}
                {visibleMessages.flatMap((m, index) => {
                  const messageDate = new Date(m.created_at);
                  const day = localCalendarDay(messageDate);
                  const previous = visibleMessages[index - 1];
                  const startsDay = !previous || day !== localCalendarDay(new Date(previous.created_at));
                  const mine = m.author_id === me;
                  const deleted = !!m.deleted_at;
                  const parent = m.reply_to_id ? byId.get(m.reply_to_id) : undefined;
                  const photo = isChatPhoto(m);
                  const createdAt = messageDate.getTime();
                  const read = createdAt <= seenThrough;
                  const delivered = read || createdAt <= deliveredThrough;
                  const StatusIcon = delivered ? CheckCheck : Check;
                  const status = read ? 'read' : delivered ? 'delivered' : 'sent';
                  const openMessageMenu = () => {
                    setComposerPanel(null);
                    setMessageMenuId(m.id);
                  };
                  const bubble = (
                    <View className="gap-1">
                      {photo ? <ChatPhoto message={m} onLongPress={openMessageMenu} /> : null}
                      {!photo || parent || m.body !== m.attachment_name ? (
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
                                {parent.authorName}: {parent.deleted_at ? t('chat:deleted') : parent.body}
                              </Text>
                            </View>
                          ) : null}
                          {deleted ? (
                            <Text className={cn('italic opacity-70', mine ? 'text-primary-foreground' : 'text-foreground')}>
                              {t('chat:deleted')}
                            </Text>
                          ) : <ChatMessageContent message={m} mine={mine} onLongPress={openMessageMenu} />}
                        </View>
                      ) : null}
                    </View>
                  );
                  const interactiveBubble = (
                    <SwipePressable
                      className={cn('max-w-[85%]', mine ? 'self-end' : 'self-start')}
                      onLongPress={openMessageMenu}
                      accessibilityActions={[{ name: 'longpress', label: t('chat:messageActions') }]}
                      onAccessibilityAction={openMessageMenu}
                    >
                      {bubble}
                    </SwipePressable>
                  );
                  return [
                    startsDay ? (
                      <View key={`day-${day}`} className="my-1 flex-row items-center gap-3">
                        <View className="h-px flex-1 bg-border" />
                        <Text role="heading" variant="muted" className="text-xs font-medium">
                          {formatChatDay(messageDate, today)}
                        </Text>
                        <View className="h-px flex-1 bg-border" />
                      </View>
                    ) : null,
                    <View key={m.id} onLayout={m.id === latestVisibleMessageId ? scrollToLatest : undefined}
                      className={cn('w-full min-w-0 gap-1', mine ? 'items-end' : 'items-start')}>
                      <View className="max-w-full flex-row items-center gap-1.5">
                        <UserAvatar userId={m.author_id} path={m.authorAvatarPath} size={28} presenceSize={7} label={m.authorName} />
                        {!mine ? <Text variant="muted" className="min-w-0 shrink text-xs" wrapLongWords>{m.authorName}</Text> : null}
                      </View>
                      {deleted ? (
                        <SwipeActions busy={hide.isPending} actions={[{
                          label: t('chat:hideDeleted'),
                          destructive: true,
                          run: () => hide.mutate(m.id),
                        }]}>
                          <View className={cn('max-w-[85%]', mine ? 'self-end' : 'self-start')}>{bubble}</View>
                        </SwipeActions>
                      ) : mine ? (
                        <SwipeActions busy={del.isPending} actions={[
                          { label: t('chat:delete'), destructive: true, run: () => del.mutate(m.id, {
                            onSuccess: () => {
                              if (editing?.id === m.id) {
                                setEditing(null);
                                setText('');
                              }
                              if (replyTo?.id === m.id) setReplyTo(null);
                            },
                          }) },
                        ]}>
                          {interactiveBubble}
                        </SwipeActions>
                      ) : (
                        <SwipeActions direction="right" busy={false} onOpen={() => replyToMessage(m)}
                          actions={[{ label: t('chat:reply'), run: () => replyToMessage(m) }]}>
                          {interactiveBubble}
                        </SwipeActions>
                      )}
                      <View className="flex-row items-center gap-1">
                        <Text variant="muted" className={mine ? 'text-xs' : 'text-[11px]'}>
                          {formatTime(m.created_at)}
                          {m.edited_at && !deleted ? ` · ${t('chat:edited')}` : ''}
                        </Text>
                        {mine && !deleted ? (
                          <View accessible accessibilityLabel={t(`chat:status.${status}`)}>
                            <StatusIcon size={14} color={read ? (scheme === 'dark' ? '#60a5fa' : '#2563eb') : palette[scheme].foreground} />
                          </View>
                        ) : null}
                      </View>
                      {reporting?.id === m.id ? (
                        report.isSuccess ? (
                          <Text variant="muted">{t('common:report.sent')}</Text>
                        ) : (
                          <View className="w-72 gap-2">
                            <Input value={reason} onChangeText={setReason} placeholder={t('chat:reportReason')} aria-label={t('chat:reportReason')} maxLength={500} />
                            <View className="flex-row gap-2">
                              <Button size="sm" className="flex-1" disabled={!reason.trim()} loading={report.isPending} onPress={() => report.mutate({ message: m, reason })}>
                                <Text>{t('common:report.send')}</Text>
                              </Button>
                              <Button size="sm" variant="outline" className="flex-1" onPress={() => setReporting(null)}>
                                <Text>{t('common:actions.cancel')}</Text>
                              </Button>
                            </View>
                          </View>
                        )
                      ) : null}
                      {reportingMessageId === m.id && organizationId ? (
                        <ReportForm
                          label={t('common:report.person')}
                          loading={userReport.isPending}
                          error={userReport.error}
                          done={userReport.isSuccess}
                          onCancel={() => setReportingMessageId(null)}
                          onSubmit={(reason) =>
                            userReport.mutate({
                              orgId: organizationId,
                              subjectType: 'user',
                              subjectId: m.author_id,
                              reason,
                            })
                          }
                        />
                      ) : null}
                    </View>,
                  ];
                })}
              </ScrollView>
              {messageMenu ? (
                <View className="absolute inset-0 z-20 items-center justify-center px-5">
                  <Pressable className="absolute inset-0 bg-black/20" accessible={false}
                    onPointerDown={isWeb ? () => setMessageMenuId(null) : undefined}
                    onPress={isWeb ? undefined : () => setMessageMenuId(null)} />
                  <View className="w-60 max-w-full gap-1 rounded-lg border border-border bg-popover p-1 shadow-lg"
                    accessibilityViewIsModal>
                    {messageMenu.author_id === me ? (
                      <>
                        <Button variant="ghost" className="h-auto justify-start px-3 py-2" onPress={() => {
                          setMessageMenuId(null);
                          replyToMessage(messageMenu);
                        }}>
                          <Text>{t('chat:reply')}</Text>
                        </Button>
                        <Button variant="ghost" className="h-auto justify-start px-3 py-2" onPress={() => {
                          setMessageMenuId(null);
                          setEditing(messageMenu);
                          setAttachment(null);
                          setAttachmentError(false);
                          setReplyTo(null);
                          setText(messageMenu.body);
                          composer.current?.focus();
                        }}>
                          <Text>{t('chat:edit')}</Text>
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button variant="ghost" className="h-auto justify-start px-3 py-2" disabled={report.isPending}
                          onPress={() => {
                            setMessageMenuId(null);
                            report.reset();
                            setReason('');
                            setReporting(messageMenu);
                            setReportingMessageId(null);
                          }}>
                          <Text>{t('chat:reportMessage')}</Text>
                        </Button>
                        {organizationId ? (
                          <Button variant="ghost" className="h-auto justify-start px-3 py-2" disabled={userReport.isPending}
                            onPress={() => {
                              setMessageMenuId(null);
                              userReport.reset();
                              setReporting(null);
                              setReportingMessageId(messageMenu.id);
                            }}>
                            <Text>{t('common:report.person')}</Text>
                          </Button>
                        ) : null}
                      </>
                    )}
                    <Button variant="ghost" className="h-auto justify-start px-3 py-2"
                      onPress={() => setMessageMenuId(null)}>
                      <Text>{t('common:actions.cancel')}</Text>
                    </Button>
                  </View>
                </View>
              ) : null}
              {composerPanel === 'actions' ? (
                <View pointerEvents="box-none" className="absolute inset-0 z-10 items-center justify-end pb-2"
                  onPointerDown={isWeb && composerFocused ? keepComposerFocused : undefined}
                >
                  <View pointerEvents="box-none" className="w-full max-w-2xl px-3">
                    <View className="w-60 max-w-full gap-1 rounded-lg border border-border bg-popover p-1 shadow-lg">
                      {!editing ? (
                        <>
                          <Button variant="ghost" className="h-auto justify-start px-3 py-2" disabled={isSubmitting || picking}
                            onPress={() => void chooseAttachment(pickChatPhoto)}>
                            <ImagePlus size={20} color={palette[scheme].foreground} />
                            <Text className="min-w-0 flex-1">{t('chat:attachPhoto')}</Text>
                          </Button>
                          <Button variant="ghost" className="h-auto justify-start px-3 py-2" disabled={isSubmitting || picking}
                            onPress={() => void chooseAttachment(pickChatDocument)}>
                            <Paperclip size={20} color={palette[scheme].foreground} />
                            <Text className="min-w-0 flex-1">{t('chat:attachDocument')}</Text>
                          </Button>
                        </>
                      ) : null}
                      <Button variant="ghost" className="h-auto justify-start px-3 py-2" onPress={() => setComposerPanel('emoji')}>
                        <Smile size={20} color={palette[scheme].foreground} />
                        <Text className="min-w-0 flex-1">{t('chat:emojiPicker')}</Text>
                      </Button>
                      {composerFocused ? (
                        <Button variant="ghost" className="h-auto justify-start px-3 py-2" onPress={() => {
                          setComposerPanel(null);
                          composer.current?.blur();
                        }}>
                          <KeyboardOff size={20} color={palette[scheme].foreground} />
                          <Text className="min-w-0 flex-1">{t('chat:dismissKeyboard')}</Text>
                        </Button>
                      ) : null}
                    </View>
                  </View>
                </View>
              ) : null}
            </View>

            <View
              className="w-full max-w-2xl self-center gap-2 border-t border-border bg-card px-3 py-3"
              onPointerDown={isWeb && composerFocused ? keepComposerFocused : undefined}
            >
              {replyTo || editing ? (
                <View className="flex-row items-center gap-2">
                  {replyTo && isChatPhoto(replyTo) ? <ChatPhoto message={replyTo} thumbnail /> : null}
                  <Text variant="muted" className="flex-1" numberOfLines={1}>
                    {editing ? t('chat:edit') : t('chat:replyingTo', { name: replyTo!.authorName })}
                  </Text>
                  <Button size="sm" variant="ghost" onPress={() => { setReplyTo(null); setEditing(null); setText(''); }}>
                    <Text>{t('chat:cancelReply')}</Text>
                  </Button>
                </View>
              ) : null}
              {attachment && !editing ? (
                <View className="flex-row items-center gap-2">
                  <Text className="min-w-0 flex-1" numberOfLines={1}>{attachment.name}</Text>
                  <Button size="icon" variant="ghost" aria-label={t('chat:removeAttachment')} disabled={isSubmitting || picking}
                    onPress={() => { setAttachment(null); setAttachmentError(false); }}>
                    <X size={18} color={palette[scheme].foreground} />
                  </Button>
                </View>
              ) : null}
              {attachmentError ? <Text role="alert" className="text-sm text-destructive">{t('chat:attachmentError')}</Text> : null}
              {error ? (
                <Text role="alert" className="text-sm text-destructive">
                  {t(errorMessageKey(error))}
                </Text>
              ) : null}
              {composerPanel === 'emoji' ? (
                <View
                  className="gap-2 rounded-lg border border-border bg-background p-2"
                >
                  <View className="flex-row items-center gap-1">
                    <ScrollView className="min-w-0 flex-1" horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
                      <View role="radiogroup" aria-label={t('chat:emojiPicker')} className="flex-row gap-1">
                        {emojiCategories.map((category) => {
                          const selected = emojiCategory === category;
                          return (
                            <Pressable
                              key={category}
                              role="radio"
                              aria-checked={selected}
                              onPress={() => setEmojiCategory(category)}
                              className={cn(
                                'min-h-7 justify-center rounded-full px-2 web:focus-visible:ring-2 web:focus-visible:ring-ring',
                                selected ? 'bg-primary' : 'bg-muted',
                              )}
                            >
                              <Text className={cn('text-xs font-medium', selected && 'text-primary-foreground')}>
                                {t(`chat:emojiCategories.${category}`)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
                    <Button size="icon" variant="ghost" aria-label={t('chat:closeEmojiPicker')} onPress={() => setComposerPanel(null)}>
                      <X size={18} color={palette[scheme].foreground} />
                    </Button>
                  </View>
                  <ScrollView
                    key={emojiCategory}
                    className="max-h-40"
                    contentContainerClassName="flex-row flex-wrap gap-1"
                    keyboardShouldPersistTaps="handled"
                  >
                    {composerEmojis[emojiCategory].map((emoji) => (
                      <Button
                        key={emoji}
                        variant="ghost"
                        size="icon"
                        aria-label={emoji}
                        disabled={text.length + emoji.length > messageLimit}
                        onPress={() => {
                          setText((draft) => draft + emoji);
                          setComposerPanel(null);
                          composer.current?.focus();
                        }}
                      >
                        <Text className="text-xl">{emoji}</Text>
                      </Button>
                    ))}
                  </ScrollView>
                </View>
              ) : null}
              <View className="flex-row items-end gap-1.5">
                <Button
                  variant="outline"
                  size="icon"
                  className="rounded-lg"
                  aria-label={t('chat:composerActions')}
                  aria-expanded={composerPanel === 'actions'}
                  onPress={() => setComposerPanel((panel) => panel === 'actions' ? null : 'actions')}
                >
                  <Plus size={22} color={palette[scheme].foreground} />
                </Button>
                <Input
                  ref={composer}
                  className="min-w-0 flex-1 web:resize-none web:[overflow-wrap:anywhere]"
                  style={{ height: isWeb ? composerMinHeight : text ? composerHeight : composerMinHeight, lineHeight: composerLineHeight, paddingVertical: 9 }}
                  multiline
                  textAlignVertical="top"
                  scrollEnabled={isWeb || composerHeight === composerMaxHeight}
                  onContentSizeChange={isWeb ? undefined : ({ nativeEvent }) => {
                    setComposerHeight(Math.max(composerMinHeight, Math.min(nativeEvent.contentSize.height, composerMaxHeight)));
                  }}
                  value={text}
                  onChangeText={setText}
                  onPressIn={() => setComposerPanel(null)}
                  onFocus={() => setComposerFocused(true)}
                  onBlur={() => {
                    setComposerFocused(false);
                    setWebKeyboardInset(0);
                  }}
                  placeholder={t('chat:placeholder')}
                  aria-label={t('chat:placeholder')}
                  maxLength={messageLimit}
                  onKeyPress={isWeb ? (event) => {
                    const key = event.nativeEvent as unknown as KeyboardEvent;
                    if (key.key === 'Enter' && !key.shiftKey && !key.isComposing && key.keyCode !== 229) {
                      event.preventDefault();
                      submit();
                    }
                  } : undefined}
                  submitBehavior="newline"
                />
                <Button size="icon" className="rounded-lg" aria-label={t('chat:send')} disabled={!canSubmit || picking} loading={isSubmitting} onPress={submit}>
                  {isSubmitting ? null : <Send size={18} color={palette[scheme].primaryForeground} />}
                </Button>
              </View>
            </View>
          </>
        )}
        {composerFocused ? null : <BottomNav />}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
