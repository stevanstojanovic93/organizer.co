import type { Enums, Tables } from '@organizer/schemas';

type Notification = Tables<'notifications'>;

export type NotificationChat = { kind: Enums<'conversation_kind'>; subjectId: string };

export function notificationChat(notification: Notification): NotificationChat | undefined {
  const payload = notification.payload as Record<string, unknown> | null;
  const kind = payload?.kind;
  const subjectId = payload?.subject_id;
  if (notification.type === 'chat_message' && (kind === 'tribe' || kind === 'activity' || kind === 'organization') && typeof subjectId === 'string' && subjectId) {
    return { kind, subjectId };
  }
}

export function groupNotifications(notifications: Notification[]) {
  const groups = new Map<string, {
    key: string;
    latest: Notification;
    chat?: NotificationChat;
    unreadCount: number;
  }>();

  for (const notification of notifications) {
    const chat = notificationChat(notification);
    const key = chat ? `chat:${chat.kind}:${chat.subjectId}` : notification.id;
    const group = groups.get(key);
    if (group) {
      if (!notification.read_at) group.unreadCount++;
    } else {
      groups.set(key, { key, latest: notification, chat, unreadCount: notification.read_at ? 0 : 1 });
    }
  }

  return [...groups.values()];
}

export function notificationBadge(count: number) {
  return count > 99 ? '99+' : String(count);
}
