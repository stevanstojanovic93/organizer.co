import type { QueryClient, QueryFilters } from '@tanstack/react-query';

const profileConsumerKeys = [
  ['org-members'],
  ['admin-members'],
  ['building-issues'],
  ['tribe'],
  ['activity'],
  ['reports'],
  ['pending-types'],
  ['audit'],
  ['messages'],
  ['chat-subject', 'studio_direct'],
] as const;

export async function refreshProfileConsumers(client: QueryClient, userId: string | undefined) {
  if (!userId) return;

  // Messages cache author summaries separately. Invalidate them before messages refetch.
  const authorProfiles: QueryFilters = {
    queryKey: ['chat-author-profiles', userId],
    predicate: ({ queryKey: [, , authorIds] }) => Array.isArray(authorIds) && authorIds.includes(userId),
  };
  await client.cancelQueries(authorProfiles);
  await client.invalidateQueries({ ...authorProfiles, refetchType: 'none' });

  await Promise.all([
    client.invalidateQueries({ queryKey: ['my-profile', userId] }),
    client.invalidateQueries({ queryKey: ['my-conversations', userId] }),
    ...profileConsumerKeys.map((queryKey) => client.invalidateQueries({ queryKey })),
  ]);
}
