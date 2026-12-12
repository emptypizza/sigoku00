// Original miniature portraits. All paths and copy are local, even for a remote sender.
const eyes = '<path d="M22 32v2m20-2v2" stroke-width="4"/>';
const smile = '<path d="M27 39q5 5 10 0"/>';
const joy = '<path d="M18 34q4-7 8 0m12 0q4-7 8 0"/>';
const down = '<path d="M18 32q4 5 8 0m12 0q4 5 8 0"/>';
const twinkle = '<path d="M54 6q0 6 5 7-5 0-5 7-1-7-6-7 5-1 6-7Z" fill="#ffdf83" stroke="none"/>';
const faces = {
  wave: joy + smile,
  laugh: joy + '<path d="M24 38q8 2 16 0-1 10-8 10t-8-10Z" fill="#773433"/><path d="M27 44q5-4 10 0-5 6-10 0" fill="#fc9186" stroke="none"/>',
  cry: down + '<path d="M17 29q6 0 8-3m14 0q2 3 8 3m-20 14q5-6 10 0"/><path d="M21 36v8m22-8v8" stroke="#65bbdf" stroke-width="5"/><path d="M20 38v3m22-3v3" stroke="#e5fbff" stroke-width="1.4"/>',
  shy: down + '<path d="M29 39q3 3 6 0"/><path d="M15 38l-1 2m5-2-1 2m27-2-1 2m5-2-1 2" stroke="#ce5b50" stroke-width="1.3"/>',
  wow: '<g fill="#422724"><circle cx="22" cy="33" r="3"/><circle cx="42" cy="33" r="3"/><ellipse cx="32" cy="42" rx="3" ry="4"/></g><path d="M21 32h.4m20 0h.4" stroke="white"/>',
  pout: '<path d="M17 29l8 3m14 0 8-3m-26 6h2m18 0h2m-12 6h3"/><path d="M14 38q-4 5 4 6m32-6q4 5-4 6" stroke="#df7d56" stroke-width="1.4"/>',
  sorry: eyes + '<path d="M17 28q6 0 8-3m14 0q2 3 8 3m-19 14q4-4 8 0"/><path d="M21 31h.5m19.5 0h.5" stroke="#fff" stroke-width="1.6"/>',
  thanks: down + smile,
};
const accessories = {
  wave: twinkle + '<path d="M45 53q-5-8-2-9l4 2q-1-10 2-9l2 5q0-9 3-7l1 7q4-7 5-4l-2 6q5-4 5-1-1 8-8 12" fill="#ffdaa2" stroke="#59322a" stroke-width="1.6"/><path d="M43 55l11-6 4 8-12 5" fill="#82b8aa" stroke="#36625e" stroke-width="1.6"/>',
  laugh: twinkle + '<path d="M6 19l-3-4m3 10-5-1m55-5 4-4" stroke="#ffce64"/>',
  cry: '<path d="M7 39q-7 8 0 8t0-8m51 4q-7 8 0 8t0-8" fill="#8bd7f6" stroke="none"/>',
  shy: '<path d="M55 21C41 12 53 7 55 13c6-8 12 0 0 8" fill="#ff9189" stroke="#853c3e" stroke-width="1"/>',
  wow: '<path d="M55 14l2-8m-1 15 6-5M7 23l-5-6" stroke="#ffe390" stroke-width="3"/>',
  pout: '<path d="M48 8v4q0 2-4 2m14 0q-4 0-4-2V8m0 15v-3q0-2 4-2m-14 0q4 0 4 2v3" stroke="#ff7860" stroke-width="2.6"/>',
  sorry: '<path d="M51 15q-9 13 0 13t0-13" fill="#89caed" stroke="#fffbdb" stroke-width="1"/>',
  thanks: twinkle + '<path d="M6 28v9m-4-5h8" stroke="#ffe38e"/>',
};
const palms = '<path d="M21 56q4-3 6-9 4-9 5-1 1-8 5 1 2 6 6 9l-7 5-4-3-4 3Z" fill="#ffdcaa" stroke="#8e5135" stroke-width="1.5"/><path d="M32 45v12" stroke="#bd744c" stroke-width="1.4"/>';

export const emoteGlyph = `<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M24.7 13.1c0 5.6-4.7 9.9-10.8 9.9-1.5 0-3-.3-4.3-.8L4 24l1.5-5.1a9.2 9.2 0 0 1-2.3-5.8c0-5.3 4.7-9.6 10.7-9.6s10.8 4.3 10.8 9.6Z"/>
  <path d="M8.6 12q1.5-3 3 0m4.6 0q1.5-3 3 0m-8.3 3.8q3.1 3.2 6.2 0"/>
</svg>`;

export function portrait(kind, girl) {
  const warm = kind === 'shy' || kind === 'pout';
  const hair = girl
    ? '<circle cx="35" cy="10" r="9" fill="#48312e"/><path d="M25 9q7-3 18 1l-1 4H26Z" fill="#d9693f" stroke="none"/>'
    : '<path d="M19 13Q10 0 33 8Q45 1 50 15Z" fill="#523831"/>';
  return `<svg class="emote-portrait" aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="#462921" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 59q2-14 20-14t20 14q-20 7-40 0Z" fill="#72a79c"/>
    <path d="M21 51l10 10 12-10" stroke="#ffb452" stroke-width="4"/>
    <g transform="rotate(${kind === 'shy' ? 9 : kind === 'wave' ? -6 : 0} 32 34)">
      ${hair}
      <path d="M9 37Q4 7 32 8q28 0 23 29l${girl ? '-2 10H11Z' : '-5 2H14Z'}" fill="#432c28"/>
      <path d="M14 32Q2 26 7 37q2 4 9 4m34-9q12-6 7 5-2 4-9 4" fill="#f4a572"/>
      <path d="M11 31Q12 13 32 14q20 0 21 17 2 20-21 21T11 31Z" fill="#f3b27d"/>
      <path d="M13 32Q14 16 32 16q17 0 19 16 1 16-19 17T13 32" fill="#ffdcac" stroke="none"/>
      <path d="M11 31Q7 8 32 9q20 0 21 20-6-3-9-10l-2 6q-5-1-9-8l-1 7q-5-1-8-6-4 9-13 13" fill="#50342d"/>
      <path d="M15 21q3-6 12-8m5 0 3 .5" stroke="#805047" stroke-width="2.7"/>
      <path d="M16 39h5m22 0h5" stroke="${warm ? '#f48b77' : '#f5a07f'}" stroke-width="${warm ? 7 : 4}"/>
      ${faces[kind]}
    </g>
    ${accessories[kind]}
    ${kind === 'thanks' || kind === 'sorry' ? palms : ''}
  </svg>`;
}
