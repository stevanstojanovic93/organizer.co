export const directoryList = {
  pageSize: 10,
  initialRenderCount: 10,
  windowSize: 7,
  loadMoreThreshold: 0.5,
};

export type DirectoryQuery = {
  search: string;
  sort: 'asc' | 'desc';
};

export function containsPattern(search: string) {
  return `%${search.replace(/[\\%_]/g, '\\$&')}%`;
}

export function mergeDirectoryPages<T extends { id: string }>(pages: { items: T[] }[]) {
  const byId = new Map<string, T>();
  for (const { items } of pages) {
    for (const item of items) byId.set(item.id, item);
  }
  return [...byId.values()];
}
