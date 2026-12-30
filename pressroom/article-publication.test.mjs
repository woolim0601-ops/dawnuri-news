import assert from 'node:assert/strict';
import test from 'node:test';
import { writeArticleFiles } from './article-publication.mjs';

const articlePath = 'content/articles/pressroom-42.json';
const photoPath = 'public/media/pressroom/pressroom-42-photo-1.jpg';
const otherPath = 'content/articles/other.json';
const sha = number => number.toString(16).padStart(40, '0');
const original = sha(80);
const replacement = sha(81);

function gitFixture({ articleSha, beforePush = [], rejectPush, readStatus = 200 } = {}) {
  const accesses = [];
  const initialFiles = new Map(articleSha ? [[articlePath, articleSha]] : []);
  const commits = new Map();
  const trees = new Map();
  let sequence = 100;
  const objectId = () => sha(sequence++);
  const response = (status, data = {}) => ({ status, data });

  function commitFiles(files) {
    const tree = objectId();
    const commit = objectId();
    trees.set(tree, new Map(files));
    commits.set(commit, { tree });
    return commit;
  }

  const initialHead = commitFiles(initialFiles);
  let head = initialHead;
  const readFiles = commit => trees.get(commits.get(commit).tree);
  let pushCount = 0;

  async function requestGitHub(path, method = 'GET', payload) {
    accesses.push({ path, method, payload });
    if (path === '/git/ref/heads/main' && method === 'GET') {
      return response(readStatus, { object: { sha: head } });
    }
    if (method === 'GET' && path.startsWith('/contents/')) {
      const [filename, ref] = path.slice('/contents/'.length).split('?ref=');
      assert.ok(commits.has(ref), 'read article by parent commit, not the moving branch');
      const value = readFiles(ref).get(filename);
      return value ? response(200, { sha: value }) : response(404);
    }
    if (method === 'GET' && path.startsWith('/git/commits/')) {
      const { tree } = commits.get(path.slice('/git/commits/'.length));
      return response(200, { tree: { sha: tree } });
    }
    if (path === '/git/blobs' && method === 'POST') {
      assert.equal(payload.encoding, 'base64');
      return response(201, { sha: objectId() });
    }
    if (path === '/git/trees' && method === 'POST') {
      const files = new Map(trees.get(payload.base_tree));
      for (const entry of payload.tree) files.set(entry.path, entry.sha);
      const tree = objectId();
      trees.set(tree, files);
      return response(201, { sha: tree });
    }
    if (path === '/git/commits' && method === 'POST') {
      const current = objectId();
      commits.set(current, { tree: payload.tree, parent: payload.parents[0] });
      return response(201, { sha: current });
    }
    if (path === '/git/refs/heads/main' && method === 'PATCH') {
      assert.equal(payload.force, false);
      const concurrent = beforePush[pushCount++];
      if (concurrent) {
        const files = new Map(readFiles(head));
        concurrent(files);
        head = commitFiles(files);
      }
      if (rejectPush) return response(rejectPush);
      if (commits.get(payload.sha).parent !== head) return response(422);
      head = payload.sha;
      return response(200);
    }
    assert.fail('Unexpected GitHub request: ' + method + ' ' + path);
  }

  const files = [{ path: articlePath, content: 'e30K' }];
  return {
    publish: options => writeArticleFiles({ requestGitHub, branch: 'main', articlePath, files,
      expectedSha: null, message: 'fixture publish', ...options }),
    accesses,
    initialHead,
    published: () => readFiles(head),
    count: path => accesses.filter(entry => entry.path === path).length
  };
}

test('publishes text and pictures in the same non-forced commit', async () => {
  const git = gitFixture();
  const result = await git.publish({
    files: [{ path: articlePath, content: 'e30K' }, { path: photoPath, content: 'AA==' }]
  });
  assert.equal(result.ok, true);
  assert.equal(git.published().get(articlePath), result.sha);
  assert.ok(git.published().has(photoPath));
  assert.equal(git.count('/git/refs/heads/main'), 1);
});

test('retries after a concurrent unrelated publication and reuses the uploaded blobs', async () => {
  const git = gitFixture({ beforePush: [files => files.set(otherPath, original)] });
  const result = await git.publish({
    files: [{ path: articlePath, content: 'e30K' }, { path: photoPath, content: 'AA==' }]
  });
  assert.equal(result.ok, true);
  assert.equal(git.count('/git/blobs'), 2);
  assert.equal(git.count('/git/refs/heads/main'), 2);
  assert.equal(git.published().get(otherPath), original);
  assert.equal(git.published().get(articlePath), result.sha);
  assert.ok(git.published().has(photoPath));
});

test('an existing article address is protected before any write', async () => {
  const git = gitFixture({ articleSha: original });
  const result = await git.publish();
  assert.equal(result.status, 409);
  assert.equal(result.reason, 'already-published');
  assert.equal(git.published().get(articlePath), original);
  assert.ok(git.accesses.every(call => call.method === 'GET'));
});

test('rechecks the address after a concurrent publication of the same draft', async () => {
  const git = gitFixture({ beforePush: [files => files.set(articlePath, replacement)] });
  const result = await git.publish();
  assert.equal(result.reason, 'already-published');
  assert.equal(git.count('/git/refs/heads/main'), 1);
  assert.equal(git.published().get(articlePath), replacement);
});

test('revises an unchanged article after a concurrent change to a different file', async () => {
  const git = gitFixture({ articleSha: original, beforePush: [files => files.set(otherPath, replacement)] });
  const result = await git.publish({ expectedSha: original });
  assert.equal(result.ok, true);
  assert.equal(git.published().get(articlePath), result.sha);
  assert.equal(git.published().get(otherPath), replacement);
  assert.equal(git.count('/git/blobs'), 1);
});

test('preserves a newer revision of the same article', async () => {
  const git = gitFixture({ articleSha: original, beforePush: [files => files.set(articlePath, replacement)] });
  const result = await git.publish({ expectedSha: original });
  assert.equal(result.reason, 'source-changed');
  assert.equal(git.count('/git/refs/heads/main'), 1);
  assert.equal(git.published().get(articlePath), replacement);
});

test('restores a missing source only for a revision recorded as private', async () => {
  const ordinary = gitFixture();
  assert.equal((await ordinary.publish({ expectedSha: original })).reason, 'source-missing');
  assert.equal(ordinary.count('/git/blobs'), 0);

  const hidden = gitFixture();
  const result = await hidden.publish({ expectedSha: original, allowMissingSource: true });
  assert.equal(result.ok, true);
  assert.equal(hidden.published().get(articlePath), result.sha);
});

test('rejects a revision with an invalid saved source before writing', async () => {
  for (const expectedSha of ['', undefined]) {
    const git = gitFixture();
    const result = await git.publish({ expectedSha, allowMissingSource: true });
    assert.equal(result.reason, 'invalid-revision');
    assert.equal(git.accesses.length, 0);
  }
});

test('does not retry a validation rejection when the branch did not move', async () => {
  const git = gitFixture({ rejectPush: 422 });
  const result = await git.publish();
  assert.deepEqual(result, { ok: false, status: 422, stage: 'update-branch', reason: '' });
  assert.equal(git.count('/git/refs/heads/main'), 1);
  assert.equal(git.published().has(articlePath), false);
});

test('stops after three concurrent moves without losing any intervening updates', async () => {
  const git = gitFixture({ beforePush: [1, 2, 3].map(index =>
    files => files.set('content/articles/concurrent-' + index + '.json', sha(index))) });
  const result = await git.publish();
  assert.equal(result.reason, 'branch-busy');
  assert.equal(git.count('/git/refs/heads/main'), 3);
  assert.equal(git.count('/git/blobs'), 1);
  assert.equal(git.published().size, 3);
  assert.equal(git.published().has(articlePath), false);
});

test('preserves permission failures without making any GitHub writes', async () => {
  const git = gitFixture({ readStatus: 403 });
  const result = await git.publish();
  assert.equal(result.status, 403);
  assert.ok(git.accesses.every(access => access.method === 'GET'));
});
