import { supportLinks } from '../../support/links.js';

const DAY = 86_400_000, KST = 9 * 3_600_000;
export const teaDay = (now) => new Date(now + KST).toISOString().slice(0, 10);
export const nextMidnight = (now) => (Math.floor((now + KST) / DAY) + 1) * DAY - KST;
const receipt = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/;

// Some browsers or proxies omit Content-Length. Keep the same cap on streams.
async function readReceipt(request) {
  const length = request.headers.get('Content-Length');
  if (!request.body || (length !== null && length !== '47')) return '';
  const bytes = new Uint8Array(47);
  let size = 0;
  for await (const chunk of request.body) {
    if (chunk.length > bytes.length - size) return '';
    bytes.set(chunk, size);
    size += chunk.length;
  }
  return size === bytes.length ? new TextDecoder().decode(bytes) : '';
}

// Independent of any room or saved character. No money, reward or arbitrary
// message is accepted. Only the total survives cleanup of the daily receipts.
export function addTea(storage, day, digest) {
  return storage.transactionSync(() => {
    // rowsWritten also counts writes to the primary-key index.
    const added = storage.sql.exec(
      'INSERT OR IGNORE INTO tea (day, digest) VALUES (?, ?) RETURNING 1', day, digest,
    ).toArray().length === 1;
    const total = (storage.kv.get('total') ?? 0) + Number(added);
    if (added) storage.kv.put('total', total);
    return { total, added };
  });
}

export async function supportRequest(request, env, headers, now = Date.now()) {
  const { pathname, search } = new URL(request.url);
  const write = pathname === '/support/tea';
  const method = write ? 'POST' : 'GET';
  const reply = (data, status = 200) => Response.json(data, { status, headers });
  if (search) return reply({ error: 'query' }, 400);
  if ((request.headers.has('Origin') || write) && !headers['Access-Control-Allow-Origin'])
    return reply({ error: 'origin' }, 403);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: {
      ...headers, 'Access-Control-Allow-Methods': method,
      'Access-Control-Allow-Headers': 'Content-Type',
    } });
  }
  if (request.method !== method) return reply({ error: 'method' }, 405);

  const day = teaDay(now);
  const book = () => env.SUPPORT_BOOK.get(env.SUPPORT_BOOK.idFromName('windknot'));
  try {
    if (!write) {
      return reply({
        day, total: await book().total().catch(() => null),
        links: supportLinks(env.SUPPORT_URLS).map(({ url }) => url),
      });
    }
    // Fixed length text: YYYY-MM-DD / random UUIDv4 (no identifying game data).
    if (!/^text\/plain(?:;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type') || ''))
      return reply({ error: 'format' }, 400);
    const body = await readReceipt(request);
    if (body.length !== 47 || body[10] !== '/' || !receipt.test(body.slice(11)))
      return reply({ error: 'format' }, 400);
    if (body.slice(0, 10) !== day) return reply({ error: 'day' }, 409);
    // Absorb bursts at the edge without collecting IPs or player credentials.
    if (!(await env.TEA_RATE.limit({ key: 'sigoku00:tea' })).success)
      return reply({ error: 'busy' }, 429);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
    const result = await book().sendTea(day, digest);
    return result ? reply({ day, ...result }) : reply({ error: 'day' }, 409);
  } catch {
    return reply({ error: 'unavailable' }, 503);
  }
}
