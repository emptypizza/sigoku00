// The Worker publishes only configured creator pages. Neither the game URL,
// room, WebSocket server nor any player message may supply a destination.
const providers = [
  ['postype', '포스타입', /^https:\/\/[\w-]+\.postype\.com\/post\/\d+\/?$/],
  ['postype', '포스타입', /^https:\/\/www\.postype\.com\/(?:@|%40)[\w-]+\/post\/\d+\/?$/],
  ['coffee', 'Buy Me a Coffee', /^https:\/\/(?:www\.)?buymeacoffee\.com\/[\w.-]+\/?$/],
  ['github', 'GitHub Sponsors', /^https:\/\/github\.com\/sponsors\/[\w-]+\/?$/],
  ['ko-fi', 'Ko-fi', /^https:\/\/ko-fi\.com\/[\w-]+\/?$/],
  ['toonation', '투네이션', /^https:\/\/toon\.at\/donate\/[\w-]+\/?$/],
];

export function supportLinks(raw) {
  if (typeof raw !== 'string') return [];
  const links = new Map();
  for (const url of raw.split(',').map((v) => v.trim())) {
    if (url.length > 240) continue;
    const provider = providers.find(([, , pattern]) => pattern.test(url));
    if (!provider || new URL(url).href !== url) continue;
    const [id, name] = provider;
    if (!links.has(id)) links.set(id, { id, name, url });
  }
  return [...links.values()];
}
