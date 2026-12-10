import assert from 'node:assert/strict';
import test from 'node:test';
import { createNoticeAdmin } from './notice-admin.mjs';
import { integrateNoticeAdmin } from './integrate-notice-admin.mjs';

const sha = 'a'.repeat(40);
const slug = 'reporter-recruitment';
const root = 'https://dawnuri.com/admin/notices';
const prior = { slug, title: '기자 모집', summary: '지원 안내', body: '모집합니다.', date: '2026-12-10', status: 'published', important: true };
const submit = (url, fields) => new Request(url, { method: 'POST', body: new URLSearchParams(fields) });
const existing = () => ({ status: 200, data: { sha, content: JSON.stringify(prior) } });
const editor = { role: 'editor' };
const reviewer = { role: 'review_manager' };

function fixture({ read, writeStatus = 201 } = {}) {
  const calls = [];
  const handle = createNoticeAdmin({
    canPublish: user => ['editor', 'review_manager'].includes(user.role),
    page: (_title, body, code = 200) => new Response(body, { status: code }),
    error: (msg, status) => new Response(msg, { status }),
    go: location => new Response(null, { status: 303, headers: { location } }),
    esc: value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    linkButton: () => '',
    githubRead: async (...args) => { calls.push({ read: args[0] }); return read?.(...args) ?? existing(); },
    githubDecodedContent: item => item.content,
    utf8Base64: source => Buffer.from(source, 'utf8').toString('base64'),
    dateKST: () => '2026-12-10',
    repository: 'test-owner/test-site', branch: 'main',
    requestGitHub: async (url, req) => {
      const payload = JSON.parse(req.body);
      calls.push({ url, req, payload, notice: JSON.parse(Buffer.from(payload.content, 'base64')) });
      return new Response(null, { status: writeStatus });
    }
  });
  return { handle, calls };
}

test('anonymous visitors and other newsroom roles cannot read or save notices', async () => {
  const { handle, calls } = fixture();
  const others = [null, { role: 'reporter' }, { role: 'chief' }, { role: 'support_manager' }];
  for (const user of others) {
    for (const req of [new Request(root), submit(`${root}/new`, { title: '공지', body: '본문' })]) {
      const response = await handle(req, user, 'test');
      assert.equal(response.status, user ? 403 : 401);
    }
  }
  assert.deepEqual(calls, []);
});

test('editors can publish from the newsroom and mark a notice important', async () => {
  const { handle, calls } = fixture();
  const response = await handle(submit(`${root}/new`, { title: '공지', summary: '안내', body: '내용', important: 'yes' }), editor, 'test');
  assert.equal(response.status, 303);
  const [write] = calls;
  assert.equal(write.req.method, 'PUT');
  assert.match(write.url, /^https:\/\/api\.github\.com\/repos\/test-owner\/test-site\/contents\/content\/notices\/notice-2026-12-10-[a-f0-9-]+\.json$/);
  assert.equal(write.notice.important, true);
  assert.equal(write.notice.status, 'published');
  assert.equal(write.notice.title, '공지');
});

test('review managers can change an existing notice and turn off importance', async () => {
  const { handle, calls } = fixture({ writeStatus: 200 });
  const editUrl = `${root}/${slug}/edit`;
  const form = await handle(new Request(editUrl), reviewer, 'test');
  assert.equal(form.status, 200);
  assert.match(await form.text(), /name="important" value="yes" checked/);
  const response = await handle(submit(editUrl, { title: '새 제목', body: '변경 내용', sha }), reviewer, 'test');
  assert.equal(response.status, 303);
  const write = calls.at(-1);
  assert.equal(write.notice.slug, slug);
  assert.equal(write.notice.date, prior.date);
  assert.equal(write.notice.important, false);
  assert.equal(write.payload.sha, sha);
});

test('the newsroom list shows the published notice and its importance', async () => {
  const { handle } = fixture({ read: path => path.startsWith('/contents/content/notices?')
    ? { status: 200, data: [{ type: 'file', name: `${slug}.json` }] } : existing() });
  const response = await handle(new Request(root), reviewer, 'test');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /class="notice-admin-priority">중요<\/span>/);
  assert.match(html, /href="\/admin\/notices\/reporter-recruitment\/edit">기자 모집<\/a>/);
});

test('a stale edit cannot overwrite a newer notice', async () => {
  const { handle, calls } = fixture();
  const response = await handle(submit(`${root}/${slug}/edit`, { title: '수정', body: '내용', sha: 'b'.repeat(40) }), editor, 'test');
  assert.equal(response.status, 409);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].read);
});

test('an empty notice stays in the form and does not reach GitHub', async () => {
  const { handle, calls } = fixture();
  const response = await handle(submit(`${root}/new`, { title: ' ', body: '본문' }), editor, 'test');
  assert.equal(response.status, 400);
  assert.match(await response.text(), /name="body"[^>]*>본문<\/textarea>/);
  assert.deepEqual(calls, []);
});

test('the production integration uses the authenticated route and the existing role guard', () => {
  const worker = [
    "const canPublish=user=>!!user&&['editor','review_manager'].includes(user.role);",
    "const staffPrefix='/api/members/staff';",
    'function dashboard(user) { return `<a class="dashboard-card" href="/account">내 계정</a>`; }',
    'async function pressroom(req,env) {',
    '  if(!allowed){return null;}',
    '  const user=await loggedIn(req,db);',
    '  const supporter=await supporterLoggedIn(req,db);',
    '}'
  ].join('\n');
  const updated = integrateNoticeAdmin(worker);
  assert.ok(updated.indexOf('return await manageSiteNotices(req, user, env.GITHUB_TOKEN)') > updated.indexOf('const user=await loggedIn(req,db);'));
  assert.match(updated, /\$\{canPublish\(user\)\?'<a class="dashboard-card" href="\/admin\/notices">/);
  assert.throws(() => integrateNoticeAdmin(worker.replace("'review_manager'", "'chief'")), /role/);
  assert.throws(() => integrateNoticeAdmin(updated), /verified source/);
});
