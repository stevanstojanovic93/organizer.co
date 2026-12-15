import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { refreshProfileConsumers } from './profile-cache';

it('refreshes visible messages with the new author name and leaves unrelated cached queries alone', async () => {
  const client = new QueryClient();
  const userId = 'resident';
  const authorKey = ['chat-author-profiles', userId, ['another-resident', userId]];
  const otherAuthorKey = ['chat-author-profiles', userId, ['another-resident']];
  const messageKey = ['messages', 'building-chat'];
  const rosterKey = ['org-members', 'building'];
  const issueKey = ['building-issues', 'building', 'list', userId];
  const unrelatedKey = ['building-details', 'building'];
  let name = 'Previous name';

  const messages = new QueryObserver(client, {
    queryKey: messageKey,
    queryFn: () => client.fetchQuery({ queryKey: authorKey, queryFn: async () => name, staleTime: Infinity }),
    staleTime: Infinity,
  });
  const unsubscribe = messages.subscribe(() => {});

  try {
    await messages.refetch();
    client.setQueryData(otherAuthorKey, 'Another name');
    client.setQueryData(rosterKey, [{ displayName: name }]);
    client.setQueryData(issueKey, ['an issue']);
    client.setQueryData(unrelatedKey, { street: 'Building street' });
    expect(client.getQueryData(messageKey)).toBe('Previous name');

    name = 'Updated name';
    await refreshProfileConsumers(client, userId);

    expect(client.getQueryData(messageKey)).toBe('Updated name');
    expect(client.getQueryState(rosterKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(otherAuthorKey)?.isInvalidated).toBe(false);
    expect(client.getQueryState(issueKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(unrelatedKey)?.isInvalidated).toBe(false);
  } finally {
    unsubscribe();
    client.clear();
  }
});
