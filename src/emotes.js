// Keep ids stable across browser releases. Only ids cross the network.
export const EMOTES = Object.freeze([
  { id: 'wave', label: '반가움', text: '반가워요!' },
  { id: 'laugh', label: '웃음', text: '히히히!' },
  { id: 'cry', label: '슬픔', text: '훌쩍…' },
  { id: 'shy', label: '부끄러움', text: '헤헤…' },
  { id: 'wow', label: '놀람', text: '앗!' },
  { id: 'pout', label: '삐침', text: '흥!' },
  { id: 'sorry', label: '미안함', text: '미안해요' },
  { id: 'thanks', label: '감사', text: '고마워요!' },
]);
export const EMOTE_MS = 3000;
export const EMOTE_NEAR = 6;
export const EMOTE_RANGE = 12;
export const QUIET_MS = 1500;

const byId = new Map(EMOTES.map((e) => [e.id, e]));
export const emoteById = (id) => byId.get(id);
export const canEmote = (state) => ['idle', 'walk', 'sprint'].includes(state?.mode);
export const inPractice = (state) =>
  ['sit', 'meditate', 'bow', 'pray', 'chant'].includes(state?.mode);

// The landing and courtyard share open air. The hall walls isolate indoor practice.
export function emoteDistance(a, b) {
  if (!a || !b || (a.area === 'hall') !== (b.area === 'hall')) return Infinity;
  const distance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  return Number.isFinite(distance) ? distance : Infinity;
}
