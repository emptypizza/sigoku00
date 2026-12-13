// Only the operator can enable donations. The client and Worker both resolve
// titles from this catalogue, never from a room, query parameter or server text.
export const GGHF_PROFILE = 'https://gghf.itch.io/';
export const WINDKNOT = 'windknot-island';
const games = [
  [WINDKNOT, '바람매듭'],
  ['nomadgirls', '길건너용사들'],
  ['cakedebate', '도쫀쿠 배틀'],
  ['airport-girl-momo', 'ICN Airport Girl'],
];
const itch = new Map(games.map(([project, name]) => {
  const url = GGHF_PROFILE + project + '/donate';
  return [url, { id: 'itch', project, name, url }];
}));

const providers = [
  ['postype', '포스타입', /^https:\/\/[\w-]+\.postype\.com\/post\/\d+\/?$/],
  ['postype', '포스타입', /^https:\/\/www\.postype\.com\/(?:@|%40)[\w-]+\/post\/\d+\/?$/],
  ['coffee', 'Buy Me a Coffee', /^https:\/\/(?:www\.)?buymeacoffee\.com\/[\w.-]+\/?$/],
  ['github', 'GitHub Sponsors', /^https:\/\/github\.com\/sponsors\/[\w-]+\/?$/],
  ['ko-fi', 'Ko-fi', /^https:\/\/ko-fi\.com\/[\w-]+\/?$/],
  ['toonation', '투네이션', /^https:\/\/toon\.at\/donate\/[\w-]+\/?$/],
];

export function publicLinks(urls) {
  if (!Array.isArray(urls)) return [];
  const links = new Map();
  for (const url of urls) {
    if (typeof url !== 'string' || url.length > 240) continue;
    const game = itch.get(url);
    if (game) {
      links.set(game.project, { ...game });
      continue;
    }
    const provider = providers.find(([, , pattern]) => pattern.test(url));
    if (!provider || new URL(url).href !== url) continue;
    const [id, name] = provider;
    if (!links.has(id)) links.set(id, { id, name, url });
  }
  // The dedicated Windknot checkout replaces the other-project chooser.
  return [...links.values()].filter(({ id, project }) =>
    id !== 'itch' || !links.has(WINDKNOT) || project === WINDKNOT);
}

export function supportLinks(raw) {
  return typeof raw === 'string' ? publicLinks(raw.split(',').map((v) => v.trim())) : [];
}
