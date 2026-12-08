import en from '../_shared/i18n/en/notifications.json' with { type: 'json' };
import srLatn from '../_shared/i18n/sr-Latn/notifications.json' with { type: 'json' };

type Catalog = Record<string, { title: string; body: string; namedTitle?: string }>;
const catalogs: Record<string, Catalog> = { en, 'sr-Latn': srLatn };

export interface PushText {
  title: string;
  body: string;
}

export interface PushContext {
  subject?: string;
  group?: string;
  chat?: { sender?: string; body: string; attachment?: string };
}

export function renderPush(locale: string, type: string, payload: Record<string, unknown>, context: PushContext) {
  const entry = catalogs[locale]?.[type] ?? catalogs.en[type];
  if (!entry) return null;

  const fill = (template: string) => template.replace(/\{(\w+)\}/g, (_, key) => String(payload[key] ?? ''));
  const subject = typeof payload.subject_name === 'string' ? payload.subject_name : context.subject;
  const conversation = typeof payload.conversation_name === 'string' ? payload.conversation_name : undefined;
  const actor = typeof payload.actor_name === 'string' ? payload.actor_name : undefined;

  if (type === 'organization_invitation' || type === 'organization_member_removed') return { title: fill(entry.title), body: fill(entry.body) };
  if (context.chat) {
    const { sender, body, attachment } = context.chat;
    return {
      title: [sender, conversation].filter(Boolean).join(' · ') || entry.title,
      body: [body, attachment === body ? undefined : attachment].filter(Boolean).join('\n') || entry.body,
    };
  }
  if (entry.namedTitle && subject) {
    return { title: entry.namedTitle.replace('{subject_name}', () => subject), body: [actor, fill(entry.body)].filter(Boolean).join('\n') };
  }
  if (type === 'tribe_activity_published') {
    return { title: [entry.title, context.group].filter(Boolean).join(' · '), body: [subject, entry.body].filter(Boolean).join('\n') };
  }
  if (type === 'activity_reported' || type === 'tribe_reported') {
    return { title: entry.title, body: fill(entry.body) };
  }
  return { title: [entry.title, subject || conversation].filter(Boolean).join(' · '), body: fill(entry.body) };
}

const encoder = new TextEncoder();

// Measure the serialized payload so escaping and multibyte characters count toward the limit.
export function fitPush<T>(pushText: PushText, byteLimit: number, envelope: (text: PushText) => T): T {
  const fits = (candidate: T) => encoder.encode(JSON.stringify(candidate)).byteLength <= byteLimit;
  const full = envelope(pushText);
  if (fits(full)) return full;

  function shorten(value: string, candidate: (value: string) => T) {
    const characters = Array.from(value);
    let low = 0;
    let high = characters.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (fits(candidate(characters.slice(0, mid).join('') + '…'))) low = mid;
      else high = mid - 1;
    }
    return candidate(characters.slice(0, low).join('') + '…');
  }

  if (!fits(envelope({ ...pushText, body: '…' })) && fits(envelope({ ...pushText, title: '…' }))) {
    return shorten(pushText.title, (title) => envelope({ ...pushText, title }));
  }
  return shorten(pushText.body, (body) => envelope({ ...pushText, body }));
}
