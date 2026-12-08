export const ADJECTIVES = Object.freeze([
  '고요한',
  '다정한',
  '작은',
  '느린',
  '맑은',
  '잔잔한',
  '따스한',
  '포근한',
  '담담한',
  '차분한',
  '은은한',
  '여린',
  '순한',
  '깊은',
  '푸른',
  '하얀',
  '조용한',
  '가벼운',
  '단정한',
  '소박한',
  '아늑한',
  '서늘한',
  '고운',
  '넉넉한',
  '투명한',
  '아련한',
  '묵묵한',
  '산뜻한',
  '평온한',
  '나직한',
  '보드라운',
  '해맑은',
]);

export const NOUNS = Object.freeze([
  '구름',
  '이끼',
  '솔잎',
  '발걸음',
  '바람',
  '산새',
  '물결',
  '돌담',
  '등불',
  '연꽃',
  '댓잎',
  '안개',
  '달빛',
  '노을',
  '조약돌',
  '샘물',
  '나뭇잎',
  '풀잎',
  '산들바람',
  '종소리',
  '여울',
  '산그림자',
  '별빛',
  '모래알',
  '솔방울',
  '산안개',
  '처마',
  '풍경',
  '이슬',
  '햇살',
  '숨결',
  '연기',
]);

const ADJECTIVE_SET = new Set(ADJECTIVES);
const NOUN_SET = new Set(NOUNS);
const TOTAL_COMBINATIONS = ADJECTIVES.length * NOUNS.length;

function hashSeed(input) {
  let h = 2166136261;
  const text = String(input || 'windknot');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isValidNoviceName(name) {
  if (typeof name !== 'string') return false;
  const parts = name.split(' ');
  return parts.length === 2 && ADJECTIVE_SET.has(parts[0]) && NOUN_SET.has(parts[1]);
}

export function pickNoviceName() {
  const random = new Uint16Array(2);
  crypto.getRandomValues(random);
  return `${ADJECTIVES[random[0] % ADJECTIVES.length]} ${NOUNS[random[1] % NOUNS.length]}`;
}

export function noviceNameFromId(id) {
  const hash = hashSeed(id);
  const adj = ADJECTIVES[hash % ADJECTIVES.length];
  const noun = NOUNS[Math.floor(hash / ADJECTIVES.length) % NOUNS.length];
  return `${adj} ${noun}`;
}

export function uniqueNoviceName(preferred, usedIterable, fallbackSeed = '') {
  const used = usedIterable instanceof Set ? usedIterable : new Set(usedIterable || []);
  const base = isValidNoviceName(preferred)
    ? preferred
    : noviceNameFromId(fallbackSeed || crypto.randomUUID());
  if (!used.has(base)) return base;

  const [baseAdj, baseNoun] = base.split(' ');
  const startAdj = ADJECTIVES.indexOf(baseAdj);
  const startNoun = NOUNS.indexOf(baseNoun);
  const startIndex = startAdj * NOUNS.length + startNoun;

  for (let offset = 1; offset < TOTAL_COMBINATIONS; offset++) {
    const idx = (startIndex + offset) % TOTAL_COMBINATIONS;
    const candidate = `${ADJECTIVES[Math.floor(idx / NOUNS.length)]} ${NOUNS[idx % NOUNS.length]}`;
    if (!used.has(candidate)) return candidate;
  }
  return base;
}

export function sanitizeRoomId(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  return /^[a-z0-9-]{1,24}$/.test(cleaned) ? cleaned : null;
}
