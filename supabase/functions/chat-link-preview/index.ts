import ipaddr from 'npm:ipaddr.js@2.2.0';
import htmlParser from 'npm:node-html-parser@7.0.1';
import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';

const maxHtmlBytes = 256 * 1024;

async function readPage(url: URL, address: string, signal: AbortSignal) {
  const secure = url.protocol === 'https:';
  const socket = await Deno.connect({ hostname: address, port: secure ? 443 : 80 });
  let connection: Deno.Conn = socket;
  const close = () => {
    try {
      connection.close();
    } catch {
      // Closing an already closed socket is harmless.
    }
  };
  signal.addEventListener('abort', close, { once: true });

  try {
    signal.throwIfAborted();
    // The validated address stays pinned. TLS verifies the original hostname.
    if (secure) connection = await Deno.startTls(socket, { hostname: url.hostname });
    signal.throwIfAborted();

    // HTTP/1.0 with connection close lets us bound the raw HTML without negotiating compression or chunked transfer.
    const headers = new TextEncoder().encode(
      `GET ${url.pathname}${url.search} HTTP/1.0\r\nHost: ${url.host}\r\nAccept: text/html\r\nAccept-Encoding: identity\r\nConnection: close\r\n\r\n`,
    );
    for (let offset = 0; offset < headers.length;) {
      offset += await connection.write(headers.subarray(offset));
    }

    const buffer = new Uint8Array(8192);
    const decoder = new TextDecoder();
    let content = '';
    let bytes = 0;
    while (bytes < maxHtmlBytes) {
      const count = await connection.read(buffer);
      if (count === null) break;
      bytes += count;
      content += decoder.decode(buffer.subarray(0, count), { stream: true });
      if (/<\/head\s*>/i.test(content)) break;
    }
    content += decoder.decode();
    const boundary = content.indexOf('\r\n\r\n');
    if (boundary < 0) return null;

    const [statusLine, ...headerLines] = content.slice(0, boundary).split('\r\n');
    const responseHeaders = new Headers();
    for (const line of headerLines) {
      const separator = line.indexOf(':');
      if (separator > 0) responseHeaders.append(line.slice(0, separator), line.slice(separator + 1).trim());
    }
    return {
      status: Number(statusLine.split(' ')[1]),
      headers: responseHeaders,
      body: content.slice(boundary + 4),
    };
  } finally {
    signal.removeEventListener('abort', close);
    close();
  }
}

async function fetchHtml(url: URL, signal: AbortSignal, redirects = 0): Promise<string | null> {
  signal.throwIfAborted();
  if (!['http:', 'https:'].includes(url.protocol) || url.port || url.username || url.password ||
    !/\.[a-z][a-z0-9-]*$/i.test(url.hostname)) return null;

  const addresses = await Deno.resolveDns(url.hostname, 'A');
  const address = addresses[0];
  if (!address || addresses.some((ip) => ipaddr.parse(ip).range() !== 'unicast')) return null;
  const page = await readPage(url, address, signal);
  if (!page) return null;
  const location = page.headers.get('location');
  if (location && redirects < 3 && [301, 302, 303, 307, 308].includes(page.status)) {
    return fetchHtml(new URL(location, url), signal, redirects + 1);
  }
  return page.status === 200 && /^text\/html\b/i.test(page.headers.get('content-type') ?? '')
    ? page.body
    : null;
}

Deno.serve(async (req) => {
  const respond = (value: unknown, status = 200) => Response.json(value, { status, headers: corsHeaders });
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return respond(null, 405);
  const authorization = req.headers.get('Authorization');
  if (!authorization) return respond(null, 401);
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: { user } } = await client.auth.getUser();
  if (!user || user.is_anonymous) return respond(null, 401);

  try {
    const { url: value } = await req.json();
    if (typeof value !== 'string' || value.length > 2048) return respond(null);
    const url = new URL(value);
    const signal = AbortSignal.timeout(3000);
    const html = await Promise.race([
      fetchHtml(url, signal),
      new Promise<null>((resolve) => signal.addEventListener('abort', () => resolve(null), { once: true })),
    ]);
    if (!html) return respond(null);
    const head = htmlParser.parse(html).querySelector('head');
    const property = (name: string) => head?.querySelector(`meta[property="${name}"]`)?.getAttribute('content')?.trim();
    const title = property('og:title') || head?.querySelector('title')?.text.trim();
    if (!title) return respond(null);
    const site = property('og:site_name');
    return respond({
      title: title.slice(0, 160),
      description: property('og:description')?.slice(0, 400),
      site: (site && site !== title ? site : url.hostname).slice(0, 100),
    });
  } catch {
    return respond(null);
  }
});
