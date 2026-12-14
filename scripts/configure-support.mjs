// Use the Worker's deployment credential only. No write API is exposed to players.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { supportLinks } from '../support/links.js';
import { verifyItch } from './verify-itch.mjs';

const [mode, ...urls] = process.argv.slice(2);
const entries = supportLinks(urls.join(','));
const configured = entries.map(({ url }) => url);
if (!['--check', '--apply'].includes(mode) || !urls.length ||
    urls.length !== configured.length || urls.some((url, i) => url !== configured[i])) {
  console.error('사용법: npm run support -- --check 공개후원URL [추가URL ...]');
  console.error('GGHF는 Meditation Online 전용 후원 주소만 허용합니다. 그 외 서비스는 한 개씩 사용하세요.');
  process.exit(1);
}
for (const entry of entries) {
  if (entry.id !== 'itch') continue;
  try {
    console.log('GGHF 후원창 확인', await verifyItch(entry.url), entry.url);
  } catch (error) {
    console.error(error.message, '운영 설정을 변경하지 않았습니다.');
    process.exit(1);
  }
}
console.log('후원 주소 확인 완료. 실제 수령인과 정산 상태는 별도로 확인하세요.');
if (mode === '--apply') {
  const worker = fileURLToPath(new URL('../worker/', import.meta.url));
  const put = spawnSync('npx', ['wrangler', 'secret', 'put', 'SUPPORT_URLS'], {
    cwd: worker, input: configured.join(',') + '\n', stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (put.error) throw put.error;
  if (put.status !== 0) process.exit(put.status || 1);
  const endpoint = 'https://sigoku00-sanctuary.sigoku00-sanctuary-worker.workers.dev/support';
  for (let i = 0; i < 12; i++) {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(8000), redirect: 'error' });
    if (response.ok && JSON.stringify((await response.json()).links) === JSON.stringify(configured)) {
      console.log('공개 서버에서 변경된 후원 주소를 확인했습니다.');
      process.exit(0);
    }
    await wait(2500);
  }
  throw new Error('설정 후 공개 서버의 후원 주소가 아직 일치하지 않습니다.');
}
