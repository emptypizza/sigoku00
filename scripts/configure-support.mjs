// Use the Worker's deployment credential only. No write API is exposed to players.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { supportLinks } from '../support/links.js';

const [mode, ...urls] = process.argv.slice(2);
const configured = supportLinks(urls.join(',')).map(({ url }) => url);
if (!['--check', '--apply'].includes(mode) || !urls.length ||
    urls.length !== configured.length || urls.some((url, i) => url !== configured[i])) {
  console.error('사용법: npm run support -- --check 공개후원URL [두번째URL]');
  console.error('서비스별로 한 개의 HTTPS 후원 주소를 사용하세요. 추적 매개변수는 제외해 주세요.');
  process.exit(1);
}
console.log('후원 주소 형식 확인 완료. 실제 수령인의 소유 여부는 별도로 확인하세요.');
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
