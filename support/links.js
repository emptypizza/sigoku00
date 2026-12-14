// The journal, game-over screen, standalone page and Worker share the exact
// published checkout. Do not derive it from a room, a query or a player name.
export const GGHF_PROFILE = 'https://gghf.itch.io/';
const project = 'meditation-online';
export const CHECKOUT = Object.freeze({
  id: 'itch', project, name: 'Meditation Online', url: GGHF_PROFILE + project + '/donate',
});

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
    if (url === CHECKOUT.url) {
      links.set(CHECKOUT.id, CHECKOUT);
      continue;
    }
    const provider = providers.find(([, , pattern]) => pattern.test(url));
    if (!provider || new URL(url).href !== url) continue;
    const [id, name] = provider;
    if (!links.has(id)) links.set(id, { id, name, url });
  }
  return [...links.values()];
}

export function supportLinks(raw) {
  return typeof raw === 'string' ? publicLinks(raw.split(',').map((v) => v.trim())) : [];
}
