// Preflight on the operator's machine. Opening the game never contacts itch.io.
// Only read public donation pages. Do not follow redirects, submit a form or
// store the HTML (it can include a short-lived checkout token).
import { GGHF_PROFILE, publicLinks } from '../support/links.js';

export async function verifyItch(url, read = fetch) {
  const [game] = publicLinks([url]);
  if (game?.id !== 'itch') throw new Error('등록된 GGHF 작품 후원 주소만 확인할 수 있습니다.');
  const response = await read(game.url, {
    redirect: 'manual', signal: AbortSignal.timeout(10000), credentials: 'omit',
    headers: { Accept: 'text/html' },
  });
  if (response.status !== 200 || response.url !== game.url ||
      !/^text\/html\b/i.test(response.headers.get('content-type'))) {
    throw new Error(game.name + ' 후원 주소가 공개 결제창을 반환하지 않았습니다. HTTP ' + response.status);
  }
  const html = (await response.text()).replace(/<!--[^]*?-->|<script\b[^>]*>[^]*?<\/script>/gi, '');
  const heading = html.match(/<h1>\s*<a\b[^>]*\bhref="([^"]+)"[^>]*>([^<]+)<\/a>/i);
  const author = html.match(/<div class="author">[^]*?<\/div>/i)?.[0] ?? '';
  const title = heading?.[2].replace(/\s+/g, ' ').trim();
  const target = GGHF_PROFILE + game.project;
  if (!html.includes('data-page_name="game_donate"') ||
      !/<a\b[^>]*\bhref="https:\/\/gghf\.itch\.io\/?"[^>]*>\s*GGHF\s*<\/a>/i.test(author) ||
      heading?.[1] !== target || !title.includes(game.name) ||
      !html.includes('action="' + target.slice('https:'.length) + '/purchase"') ||
      !/<button\b[^>]*class="[^"]*\bcheckout_btn\b[^"]*"/i.test(html)) {
    throw new Error(game.name + ' 후원창의 작품명, GGHF 제작자 또는 결제수단을 확인할 수 없습니다.');
  }
  return title;
}
