import type { Tables } from '@organizer/schemas';

import { groupNotifications, notificationBadge } from './notification-groups';

function notification(id: string, overrides: Partial<Tables<'notifications'>> = {}): Tables<'notifications'> {
  return {
    id,
    user_id: 'user',
    organization_id: null,
    type: 'chat_message',
    payload: { kind: 'activity', subject_id: 'shared-id' },
    created_at: '2026-11-21T12:00:00Z',
    read_at: null,
    ...overrides,
  };
}

test('groups chat messages by kind and subject and counts only unread messages', () => {
  const latest = notification('latest');
  const groups = groupNotifications([
    latest,
    notification('older'),
    notification('read', { read_at: '2026-11-21T12:00:00Z' }),
    notification('group-chat', { payload: { kind: 'tribe', subject_id: 'shared-id' } }),
    notification('other-activity', { payload: { kind: 'activity', subject_id: 'other-id' } }),
  ]);

  expect(groups.map(({ latest, unreadCount }) => [latest.id, unreadCount])).toEqual([
    ['latest', 2],
    ['group-chat', 1],
    ['other-activity', 1],
  ]);
});

test('leaves non-chat notifications and chat notifications without a target separate', () => {
  const rows = [
    notification('join', { type: 'activity_joined' }),
    notification('another-join', { type: 'activity_joined' }),
    notification('missing-target', { payload: {} }),
    notification('another-missing-target', { payload: {} }),
  ];

  expect(groupNotifications(rows).map(({ latest }) => latest.id)).toEqual(rows.map(({ id }) => id));
});

test('displays 99+ only above 99 unread notifications', () => {
  const [group] = groupNotifications(Array.from({ length: 105 }, (_, i) => notification(String(i))));
  expect(notificationBadge(99)).toBe('99');
  expect(group?.unreadCount).toBe(105);
  expect(notificationBadge(group!.unreadCount)).toBe('99+');
});
