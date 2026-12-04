import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AppState, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ListRenderItem, type ViewProps } from 'react-native';
import { randomUUID } from '@/lib/random-uuid';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ImagePlus, KeyboardOff, Paperclip, Plus, Send, Smile, X } from 'lucide-react-native';

import { Button, cn, Input, palette, Text } from '@organizer/ui';
import { ChatPhoto, isChatPhoto } from '@/components/chat-message-content';
import { ChatMessageRow } from '@/components/chat-message-row';
import { GlassSurface } from '@/components/glass-surface';
import { LoadingScreen } from '@/components/loading-screen';
import { PushChatOffer } from '@/components/push-settings';
import { SubHeader } from '@/components/main-screen';
import { ScreenHeader } from '@/components/screen';
import { SubjectThumbnail } from '@/components/subject-thumbnail';
import { ReportForm } from '@/components/report-form';
import { pickChatDocument, pickChatPhoto, type ChatAttachment } from '@/lib/chat-attachments';
import {
  useConversation,
  useChatSubject,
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
import { localCalendarDay } from '@/lib/format';
import { useReport } from '@/lib/admin';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';

const chatSubjectRoutes = {
  studio_direct: undefined,
  tribe: '/(app)/tribes/[id]',
  activity: '/(app)/activities/[id]',
  organization: '/(app)/organizations/[id]',
} as const satisfies Record<ConversationKind, string | undefined>;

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
  if (target instanceof Element && target.closest('[role="button"], [role="radio"], button')) event.preventDefault();
};

function resizeWebComposer(textarea: HTMLTextAreaElement) {
  textarea.style.height = '0px';
  const height = textarea.scrollHeight + 2;
  textarea.style.height = `${Math.max(composerMinHeight, Math.min(height, composerMaxHeight))}px`;
  textarea.style.overflowY = height > composerMaxHeight ? 'auto' : 'hidden';
}

type ChatRow = {
  message: ChatMessage;
  parent?: ChatMessage;
  createdAt: number;
  dayStart?: Date;
};

const messageKey = (row: ChatRow) => row.message.id;
const messageSpacing = () => <View className="h-5" />;

export default function ChatScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: ConversationKind; id: string }>();
  return <ConversationScreen key={kind + '/' + id} kind={kind} id={id} />;
}

function ConversationScreen({ kind, id }: { kind: ConversationKind; id: string }) {
  const { t } = useTranslation(['chat', 'common', 'errors']);
  const { scheme } = useTheme();
  const { session } = useAuth();
  const me = session?.user.id;
  const conversation = useConversation(kind, id);
  const subject = useChatSubject(kind, id);
  const conversationId = conversation.data?.id;
  const organizationId = conversation.data?.organization_id;
  const messages = useMessages(conversationId);
  const receipts = useReadReceipts(conversationId);
  const isLoading = conversation.isLoading || messages.isLoading;
  const showComposer = !isLoading && !!conversationId;
  const send = useSendMessage(conversationId);
  const edit = useEditMessage(conversationId);
  const del = useDeleteMessage(conversationId);
  const hide = useHideDeletedMessage(conversationId);
  const report = useReportMessage();
  const userReport = useReport();
  useChatView(conversationId, messages.data?.at(-1)?.id);

  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<ChatAttachment | null>(null);
  const [attachmentError, setAttachmentError] = useState(false);
  const [picking, setPicking] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);
  const [keyboardAvoidancePaused, setKeyboardAvoidancePaused] = useState(false);
  const [composerHeight, setComposerHeight] = useState(composerMinHeight);
  const [composerPanel, setComposerPanel] = useState<'actions' | 'emoji' | null>(null);
  const [emojiCategory, setEmojiCategory] = useState<keyof typeof composerEmojis>('faces');
  const [messageMenuId, setMessageMenuId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const [reportingMessageId, setReportingMessageId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const scroll = useRef<FlatList<ChatRow>>(null);
  const nearLatest = useRef(true);
  const composer = useRef<ComponentRef<typeof TextInput>>(null);

  useFocusEffect(useCallback(() => {
    const dismissComposer = () => {
      composer.current?.blur();
      setComposerFocused(false);
    };

    if (isWeb) {
      const onVisibilityChange = () => {
        if (document.hidden) dismissComposer();
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('pagehide', dismissComposer);
      return () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('pagehide', dismissComposer);
      };
    }

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      dismissComposer();
      Keyboard.dismiss();
      setKeyboardAvoidancePaused(true);
    });
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => {
        if (AppState.currentState === 'active') setKeyboardAvoidancePaused(false);
      },
    );
    return () => {
      appState.remove();
      show.remove();
    };
  }, []));

  useLayoutEffect(() => {
    if (isWeb && showComposer && composer.current) {
      resizeWebComposer(composer.current as unknown as HTMLTextAreaElement);
    }
  }, [text, showComposer]);

  useLayoutEffect(() => {
    if (!isWeb || !showComposer || !composer.current || typeof ResizeObserver === 'undefined') return;
    const textarea = composer.current as unknown as HTMLTextAreaElement;
    let width = textarea.clientWidth;
    const observer = new ResizeObserver(() => {
      const nextWidth = textarea.clientWidth;
      if (nextWidth === width) return;
      width = nextWidth;
      resizeWebComposer(textarea);
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [showComposer]);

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

  const { rows, byId } = useMemo(() => {
    const all = messages.data ?? [];
    const byId = new Map(all.map((message) => [message.id, message]));
    const rows: ChatRow[] = [];
    let previousDay: number | undefined;

    for (const message of all) {
      if (message.deleted_at && message.hiddenForMe) continue;
      const date = new Date(message.created_at);
      const day = localCalendarDay(date);
      const dayStart = day === previousDay ? undefined : date;
      previousDay = day;
      rows.push({
        message,
        parent: message.reply_to_id ? byId.get(message.reply_to_id) : undefined,
        createdAt: date.getTime(),
        dayStart,
      });
    }

    return { rows: rows.reverse(), byId };
  }, [messages.data]);
  const today = localCalendarDay(new Date());
  const latestVisibleMessageId = rows[0]?.message.id;
  const scrollToLatest = useCallback(() => {
    nearLatest.current = true;
    scroll.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  useEffect(() => {
    nearLatest.current = true;
  }, [conversationId]);

  useEffect(() => {
    if (!latestVisibleMessageId || !nearLatest.current) return;
    const frame = requestAnimationFrame(() => {
      if (nearLatest.current) scrollToLatest();
    });
    return () => cancelAnimationFrame(frame);
  }, [latestVisibleMessageId, scrollToLatest]);

  const { title, coverPath, avatarPath, groupName } = subject.data ?? {};
  const subjectRoute = chatSubjectRoutes[kind];
  const subtitle = kind === 'activity' && groupName
    ? t('chat:activityInGroup', { group: groupName })
    : undefined;
  const seenThrough = receipts.data?.read ? Date.parse(receipts.data.read) : -Infinity;
  const deliveredThrough = receipts.data?.delivered ? Date.parse(receipts.data.delivered) : -Infinity;

  type Outgoing = Parameters<typeof send.mutate>[0] & { status?: 'failed' | 'sent' };
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  useEffect(() => {
    setOutgoing((items) => items.some((item) => byId.has(item.id))
      ? items.filter((item) => !byId.has(item.id))
      : items);
  }, [byId]);
  const pending = outgoing.filter((item) => !byId.has(item.id));
  const transmit = (item: Outgoing) => {
    setOutgoing((items) => [...items.filter((entry) => entry.id !== item.id), { ...item, status: undefined }]);
    const mark = (status: 'failed' | 'sent') => setOutgoing((items) =>
      items.map((entry) => entry.id === item.id ? { ...entry, status } : entry));
    void send.mutateAsync(item).then(() => mark('sent'), () => mark('failed'));
  };
  const isSubmitting = edit.isPending;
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
      setAttachment((current) => current === attachment ? null : current);
      setAttachmentError(false);
    };
    if (editing) {
      edit.mutate({ id: editing.id, body }, { onSuccess: clear });
    } else {
      // Mobile browsers need focus to be restored during the Send gesture.
      composer.current?.focus();
      clear();
      scrollToLatest();
      transmit({ id: randomUUID(), body, replyTo: replyTo?.id, attachment });
    }
    setComposerPanel(null);
  };

  const error = edit.error ?? del.error ?? hide.error;

  const replyToMessage = useCallback((message: ChatMessage) => {
    setReplyTo(message);
    setEditing(null);
    composer.current?.focus();
  }, []);

  const openMessageMenu = useCallback((id: string) => {
    setComposerPanel(null);
    setMessageMenuId(id);
  }, []);

  const { mutate: deleteMessage } = del;
  const editingId = editing?.id;
  const deleteFromChat = useCallback((id: string) => {
    deleteMessage(id, {
      onSuccess: () => {
        if (editingId === id) {
          setEditing(null);
          setText('');
        }
        setReplyTo((current) => current?.id === id ? null : current);
      },
    });
  }, [deleteMessage, editingId]);

  const selectedMessage = messageMenuId ? byId.get(messageMenuId) : undefined;
  const messageMenu = selectedMessage?.deleted_at ? undefined : selectedMessage;
  const renderMessage = useCallback<ListRenderItem<ChatRow>>(({ item: { message, parent, createdAt, dayStart } }) => {
    const mine = message.author_id === me;
    const status = mine && createdAt <= seenThrough ? 'read'
      : mine && createdAt <= deliveredThrough ? 'delivered' : 'sent';

    return (
      <ChatMessageRow
        message={message}
        parent={parent}
        dayStart={dayStart}
        today={today}
        mine={mine}
        scheme={scheme}
        t={t}
        status={status}
        busy={message.deleted_at ? hide.isPending : mine && del.isPending}
        onOpenMenu={openMessageMenu}
        onReply={replyToMessage}
        onDelete={deleteFromChat}
        onHide={hide.mutate}
      >
        {reporting?.id === message.id ? (
          report.isSuccess ? (
            <Text variant="muted">{t('common:report.sent')}</Text>
          ) : (
            <View className="w-72 gap-2">
              <Input value={reason} onChangeText={setReason} placeholder={t('chat:reportReason')} aria-label={t('chat:reportReason')} maxLength={500} />
              <View className="flex-row gap-2">
                <Button size="sm" className="flex-1" disabled={!reason.trim()} loading={report.isPending} onPress={() => report.mutate({ message, reason })}>
                  <Text>{t('common:report.send')}</Text>
                </Button>
                <Button size="sm" variant="outline" className="flex-1" onPress={() => setReporting(null)}>
                  <Text>{t('common:actions.cancel')}</Text>
                </Button>
              </View>
            </View>
          )
        ) : reportingMessageId === message.id && organizationId ? (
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
                subjectId: message.author_id,
                reason,
              })
            }
          />
        ) : null}
      </ChatMessageRow>
    );
  }, [me, seenThrough, deliveredThrough, today, scheme, t, hide.isPending, hide.mutate,
    del.isPending, openMessageMenu, replyToMessage, deleteFromChat, reporting, report.isSuccess,
    report.isPending, report.mutate, reason, reportingMessageId, organizationId,
    userReport.isPending, userReport.error, userReport.isSuccess, userReport.mutate]);

  return (
    <SafeAreaView className="min-h-0 flex-1 bg-background web:overflow-hidden">
      <ScreenHeader className="pb-5">
        <SubHeader
          title={title ?? t('chat:title')}
          titleHref={title && id && subjectRoute ? { pathname: subjectRoute, params: { id } } : undefined}
          subtitle={subtitle}
          titleAccessory={<SubjectThumbnail kind={kind} coverPath={coverPath} avatarPath={avatarPath} name={title} />}
          fallback="/chats"
          showProfile={false}
        />
      </ScreenHeader>
      <KeyboardAvoidingView className="min-h-0 flex-1 justify-end overflow-hidden" behavior={isWeb ? undefined : 'padding'} enabled={!keyboardAvoidancePaused}>
        {isLoading ? <LoadingScreen /> : !showComposer ? (
          <View className="w-full max-w-2xl flex-1 self-center px-5 py-6">
            <Text variant="muted">{t('chat:notMember')}</Text>
          </View>
        ) : (
          <>
            <PushChatOffer />
            <View className="relative z-10 min-h-0 flex-1 overflow-hidden">
              <FlatList
                key={conversationId}
                ref={scroll}
                inverted
                data={rows}
                renderItem={renderMessage}
                keyExtractor={messageKey}
                ItemSeparatorComponent={messageSpacing}
                initialNumToRender={16}
                maxToRenderPerBatch={12}
                windowSize={7}
                maintainVisibleContentPosition={isWeb ? undefined : { minIndexForVisible: 0 }}
                className="min-h-0 flex-1 web:overscroll-none"
                contentContainerClassName="w-full max-w-2xl self-center px-5 py-5 sm:px-8"
                keyboardShouldPersistTaps="always"
                keyboardDismissMode="none"
                onTouchStart={composerPanel ? () => setComposerPanel(null) : undefined}
                onPointerDown={isWeb && composerPanel ? () => setComposerPanel(null) : undefined}
                onScroll={({ nativeEvent }) => { nearLatest.current = nativeEvent.contentOffset.y <= 80; }}
                scrollEventThrottle={16}
                ListHeaderComponent={pending.length ? (
                  <View>
                    {pending.map((item) => (
                      <View key={item.id} accessibilityLiveRegion="polite" className="mb-5 max-w-[85%] self-end gap-1 rounded-xl border border-border bg-card px-3 py-2">
                        {item.body ? <Text wrapLongWords>{item.body}</Text> : null}
                        {item.attachment ? <Text wrapLongWords>{item.attachment.name}</Text> : null}
                        {item.status === 'failed' ? (
                          <Button size="sm" variant="outline" onPress={() => transmit(item)}>
                            <Text>{t('chat:retrySend')}</Text>
                          </Button>
                        ) : item.status !== 'sent' && <Text variant="muted">{t('chat:sendingAttachment')}</Text>}
                      </View>
                    ))}
                  </View>
                ) : undefined}
                ListEmptyComponent={!messages.error && !pending.length ? <Text variant="muted">{t('chat:empty')}</Text> : undefined}
                ListFooterComponent={messages.error ? (
                  <Text role="alert" className="text-destructive">{t(errorMessageKey(messages.error))}</Text>
                ) : undefined}
              />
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
                  <View pointerEvents="box-none" className="w-full max-w-2xl max-h-full px-3">
                    <ScrollView
                      className="w-60 min-h-0 max-w-full rounded-lg border border-border bg-popover shadow-lg web:overscroll-contain"
                      contentContainerClassName="gap-1 p-1"
                      keyboardShouldPersistTaps="always"
                    >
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
                    </ScrollView>
                  </View>
                </View>
              ) : null}
              {composerPanel === 'emoji' ? (
                <View pointerEvents="box-none" className="absolute inset-0 z-10 items-center justify-end px-3 pb-2"
                  onPointerDown={isWeb && composerFocused ? keepComposerFocused : undefined}
                >
                  <View className="w-full max-w-2xl min-h-0 max-h-full">
                    <ScrollView
                      className="min-h-0 max-h-56 rounded-lg border border-border bg-background web:overscroll-contain"
                      contentContainerClassName="gap-2 p-2"
                      keyboardShouldPersistTaps="always"
                    >
                      <View className="shrink-0 flex-row items-center gap-1">
                        <ScrollView className="min-w-0 flex-1" horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false}>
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
                      <View key={emojiCategory} className="flex-row flex-wrap gap-1">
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
                      </View>
                    </ScrollView>
                  </View>
                </View>
              ) : null}
            </View>

            <View className="w-full max-w-2xl shrink-0 self-center px-5 pb-4 pt-2 sm:px-8">
              <GlassSurface
                className="gap-3 p-2.5"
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
                <View className="flex-row items-end gap-2.5">
                  <Button
                    variant="outline"
                    size="icon"
                    className="rounded-full bg-card"
                    aria-label={t('chat:composerActions')}
                    aria-expanded={composerPanel === 'actions'}
                    onPress={() => setComposerPanel((panel) => panel === 'actions' ? null : 'actions')}
                  >
                    <Plus size={22} color={palette[scheme].foreground} />
                  </Button>
                  <Input
                    ref={composer}
                    className="min-w-0 flex-1 rounded-[20px] web:resize-none web:[overflow-wrap:anywhere]"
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
                    onFocus={() => {
                      setComposerFocused(true);
                    }}
                    onBlur={() => setComposerFocused(false)}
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
                  <Button size="icon" className="rounded-full" aria-label={t('chat:send')} disabled={!canSubmit || picking} loading={isSubmitting} onPress={submit}>
                    {isSubmitting ? null : <Send size={18} color={palette[scheme].primaryForeground} />}
                  </Button>
                </View>
              </GlassSurface>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
