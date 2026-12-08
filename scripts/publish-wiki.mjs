// Sync curated markdown pages in docs/wiki/ into the GitHub Wiki repository.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const wikiDir = path.join(root, 'docs', 'wiki');
const remote = 'https://github.com/emptypizza/sigoku00.wiki.git';

const run = (cmd, args, cwd = root) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

try {
  run('git', ['ls-remote', remote]);
} catch {
  console.log(
    'GitHub Wiki 저장소가 아직 초기화되지 않았습니다. https://github.com/emptypizza/sigoku00/wiki 에서 첫 페이지를 한 번 생성한 뒤 다시 실행하세요.',
  );
  process.exit(0);
}

const work = mkdtempSync(path.join(tmpdir(), 'sigoku00-wiki-'));
try {
  run('git', ['clone', '--quiet', remote, work], root);
  for (const name of readdirSync(wikiDir)) {
    if (name.endsWith('.md')) copyFileSync(path.join(wikiDir, name), path.join(work, name));
  }
  run('git', ['add', '-A'], work);
  const status = run('git', ['status', '--porcelain'], work);
  if (!status) {
    console.log('Wiki is already up to date.');
    process.exit(0);
  }
  run('git', ['commit', '-m', 'Sync wiki documentation from main/docs/wiki'], work);
  run('git', ['push', 'origin', 'HEAD'], work);
  console.log('Published wiki pages to', remote);
} finally {
  rmSync(work, { recursive: true, force: true });
}
