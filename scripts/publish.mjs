// Publish exactly the browser files from a committed revision. No worktree or
// credentials are copied into the publication, and pushes remain fast-forward only.
import { execFileSync } from 'node:child_process';

const git = (args, input) => execFileSync('git', args, { input, encoding: 'utf8' }).trimEnd();
const revision = git(['rev-parse', '--verify', (process.argv[2] || 'HEAD') + '^{commit}']);
const files = ['.nojekyll', 'assets', 'index.html', 'src', 'style.css', 'support', 'vendor'];
const entries = git(['ls-tree', revision, '--', ...files]);
if (entries.split('\n').length !== files.length)
  throw new Error('Missing browser files in the source revision.');
const tree = git(['mktree'], entries + '\n');
const target = 'refs/heads/gh-pages';
const head = git(['ls-remote', '--heads', 'origin', target]).split(/\s+/)[0];
if (head) {
  git(['fetch', '--quiet', 'origin', target]);
  if (git(['rev-parse', 'FETCH_HEAD']) !== head)
    throw new Error('Pages changed during publication. Run again.');
  if (git(['rev-parse', head + '^{tree}']) === tree) {
    console.log('Pages already contains this game:', head);
    process.exit(0);
  }
}
const parents = head ? ['-p', head] : [];
const commit = git(['commit-tree', tree, ...parents, '-m', 'Publish Windknot Island from ' + revision]);
git(['push', 'origin', commit + ':' + target]);
console.log('Game source:', revision, '\nPages branch:', commit);
