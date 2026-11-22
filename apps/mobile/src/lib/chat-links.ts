import type { Json } from '@organizer/schemas';
import { supabase } from '@/lib/supabase';

export function messageLinks(body: string) {
  return body.split(/(https?:\/\/[^\s<>"']+)/gi).flatMap<{ text: string; url?: string }>((text, index) => {
    if (index % 2 === 0) return [{ text }];
    const link = text.replace(/[.,!?;:)\]}]+$/, '');
    try {
      const url = new URL(link);
      if (url.username || url.password) return [{ text }];
      return [{ text: link, url: url.href }, { text: text.slice(link.length) }];
    } catch {
      return [{ text }];
    }
  });
}

export async function fetchChatLinkPreview(body: string): Promise<Json> {
  const url = messageLinks(body).find((part) => part.url)?.url;
  if (!url) return null;
  try {
    const { data, error } = await supabase.functions.invoke<Json>('chat-link-preview', {
      body: { url },
      timeout: 4500,
    });
    return error ? null : data;
  } catch {
    return null;
  }
}
