import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckCheck, Send } from 'lucide-react-native';

import { Button, cn, Input, palette, Text } from '@organizer/ui';
import { BottomNav } from '@/components/bottom-nav';
import { LoadingScreen } from '@/components/loading-screen';
import { SubHeader } from '@/components/main-screen';
import { ReportForm } from '@/components/report-form';
import { useActivity } from '@/lib/activities';
import {
  useConversation,
  useChatView,
  useDeleteMessage,
  useEditMessage,
  useMessages,
  useReadReceipts,
  useReportMessage,
  useSendMessage,
  type ChatMessage,
  type ConversationKind,
} from '@/lib/chat';
import { errorMessageKey } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';
import { useTribe } from '@/lib/tribes';
import { useReport } from '@/lib/admin';
import { useAuth } from '@/providers/auth-provider';
import { useTheme } from '@/providers/theme-provider';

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
  const report = useReportMessage();
  const userReport = useReport();
  const tribe = useTribe(kind === 'tribe' ? id : undefined);
  const activity = useActivity(kind === 'activity' ? id : undefined);
  useChatView(conversationId, messages.data?.at(-1)?.id);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  const [reportingMessageId, setReportingMessageId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const composer = useRef<ComponentRef<typeof TextInput>>(null);

  const count = messages.data?.length ?? 0;
  useEffect(() => {
    scroll.current?.scrollToEnd({ animated: false });
  }, [count]);

  const title = kind === 'tribe' ? tribe.data?.tribe.name : activity.data?.activity.title;
  const byId = new Map((messages.data ?? []).map((m) => [m.id, m]));
  const seenThrough = receipts.data ? Date.parse(receipts.data) : -Infinity;

  const submit = () => {
    composer.current?.focus();
    const body = text.trim();
    if (!body || send.isPending || edit.isPending) return;
    if (editing) {
      edit.mutate({ id: editing.id, body }, { onSuccess: () => setEditing(null) });
    } else {
      send.mutate({ body, replyTo: replyTo?.id });
      setReplyTo(null);
    }
    setText('');
  };

  const error = send.error ?? edit.error ?? del.error;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="w-full max-w-2xl self-center px-5 pt-4">
          <SubHeader title={title ?? t('chat:title')} fallback="/chats" />
        </View>
        {conversation.isLoading ? <LoadingScreen /> : !conversationId ? (
          <View className="w-full max-w-2xl flex-1 self-center px-5 py-6">
            <Text variant="muted">{t('chat:notMember')}</Text>
          </View>
        ) : (
          <>
            <ScrollView ref={scroll} className="flex-1" keyboardShouldPersistTaps="handled" contentContainerClassName="w-full max-w-2xl self-center gap-3 px-5 py-4">
              {count === 0 ? <Text variant="muted">{t('chat:empty')}</Text> : null}
              {(messages.data ?? []).map((m) => {
                const mine = m.author_id === me;
                const deleted = !!m.deleted_at;
                const parent = m.reply_to_id ? byId.get(m.reply_to_id) : undefined;
                return (
                  <View key={m.id} className={cn('max-w-[85%] gap-1', mine ? 'self-end items-end' : 'self-start')}>
                    <Text variant="muted" className="text-xs">
                      {mine ? '' : `${m.authorName} · `}
                      {formatDateTime(m.created_at)}
                      {m.edited_at && !deleted ? ` · ${t('chat:edited')}` : ''}
                    </Text>
                    <Pressable
                      onPress={() => !deleted && setMenu(menu === m.id ? null : m.id)}
                      className={cn('rounded-lg px-3 py-2', mine ? 'bg-primary' : 'bg-muted')}
                    >
                      {parent ? (
                        <Text className={cn('mb-1 border-l-2 pl-2 text-xs', mine ? 'border-primary-foreground text-primary-foreground' : 'border-border text-muted-foreground')} numberOfLines={2}>
                          {parent.authorName}: {parent.deleted_at ? t('chat:deleted') : parent.body}
                        </Text>
                      ) : null}
                      <Text className={cn(mine ? 'text-primary-foreground' : 'text-foreground', deleted && 'italic opacity-70')}>
                        {deleted ? t('chat:deleted') : m.body}
                      </Text>
                    </Pressable>
                    {mine && !deleted && Date.parse(m.created_at) <= seenThrough ? (
                      <View className="flex-row items-center gap-1">
                        <CheckCheck size={14} color={palette[scheme].foreground} />
                        <Text className="text-xs text-accent-foreground">{t('chat:seen')}</Text>
                      </View>
                    ) : null}
                    {menu === m.id ? (
                      <View className="flex-row flex-wrap gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onPress={() => {
                            setReplyTo(m);
                            setEditing(null);
                            setMenu(null);
                            composer.current?.focus();
                          }}
                        >
                          <Text>{t('chat:reply')}</Text>
                        </Button>
                        {mine ? (
                          <Button size="sm" variant="ghost" onPress={() => { setEditing(m); setReplyTo(null); setText(m.body); setMenu(null); }}>
                            <Text>{t('chat:edit')}</Text>
                          </Button>
                        ) : null}
                        {mine ? (
                          <Button size="sm" variant="ghost" onPress={() => { del.mutate(m.id); setMenu(null); }}>
                            <Text className="text-destructive">{t('chat:delete')}</Text>
                          </Button>
                        ) : null}
                        {!mine ? (
                          <Button size="sm" variant="ghost" onPress={() => { setReporting(m); setMenu(null); }}>
                            <Text>{t('chat:reportMessage')}</Text>
                          </Button>
                        ) : null}
                        {!mine && organizationId ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onPress={() => {
                              userReport.reset();
                              setReportingMessageId(m.id);
                              setMenu(null);
                            }}
                          >
                            <Text>{t('common:report.person')}</Text>
                          </Button>
                        ) : null}
                      </View>
                    ) : null}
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
                  </View>
                );
              })}
            </ScrollView>

            <View className="w-full max-w-2xl self-center gap-2 border-t border-border px-5 py-3">
              {replyTo || editing ? (
                <View className="flex-row items-center gap-2">
                  <Text variant="muted" className="flex-1" numberOfLines={1}>
                    {editing ? t('chat:edit') : t('chat:replyingTo', { name: replyTo!.authorName })}
                  </Text>
                  <Button size="sm" variant="ghost" onPress={() => { setReplyTo(null); setEditing(null); setText(''); }}>
                    <Text>{t('chat:cancelReply')}</Text>
                  </Button>
                </View>
              ) : null}
              {error ? (
                <Text role="alert" className="text-sm text-destructive">
                  {t(errorMessageKey(error))}
                </Text>
              ) : null}
              <View className="flex-row items-end gap-2">
                <Input
                  ref={composer}
                  className="flex-1"
                  value={text}
                  onChangeText={setText}
                  placeholder={t('chat:placeholder')}
                  aria-label={t('chat:placeholder')}
                  maxLength={4000}
                  onSubmitEditing={submit}
                  submitBehavior="submit"
                  blurOnSubmit={false}
                  returnKeyType="send"
                />
                <Button size="icon" aria-label={t('chat:send')} disabled={!text.trim()} loading={send.isPending || edit.isPending} onPress={submit}>
                  <Send size={18} color={palette[scheme].primaryForeground} />
                </Button>
              </View>
            </View>
          </>
        )}
        <BottomNav />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
