import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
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
      const notice = payload.content ? JSON.parse(Buffer.from(payload.content, 'base64')) : undefined;
      calls.push({ url, req, payload, notice });
      return new Response(null, { status: writeStatus });
    }
  });
  return { handle, calls };
}

test('all notice routes reject anonymous visitors and other newsroom roles', async () => {
  const { handle, calls } = fixture();
  const others = [null, ...['trainee', 'reporter', 'chief', 'secretary', 'desk', 'support_manager'].map(role => ({ role }))];
  for (const user of others) {
    const routes = [root, `${root}/new`, `${root}/${slug}/edit`, `${root}/${slug}/delete`];
    const requests = routes.flatMap(url => [new Request(url), submit(url, { sha, confirm: 'yes', title: '공지', body: '본문' })]);
    requests.push(new Request(`${root}/editor.js`));
    for (const req of requests) {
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
  assert.match(html, /href="\/admin\/notices\/reporter-recruitment\/delete"/);
});

test('the editor previews typed text and the important flag', async () => {
  const { handle, calls } = fixture();
  const html = await (await handle(new Request(`${root}/new`), editor, 'test')).text();
  assert.match(html, /data-notice-editor/);
  assert.match(html, /src="\/admin\/notices\/editor.js" defer/);
  const script = await handle(new Request(`${root}/editor.js`), editor, 'test');
  assert.equal(script.status, 200);
  assert.match(script.headers.get('content-type'), /javascript/);

  const nodes = new Map(['title', 'summary', 'body', 'priority'].map(field => [`[data-notice-preview-${field}]`, {}]));
  let onInput;
  const elements = { title: { value: '공지 제목' }, summary: { value: '' }, body: { value: '<본문>' }, important: { checked: false } };
  const form = { elements, addEventListener: (_event, listener) => { onInput = listener; } };
  const preview = { querySelector: selector => nodes.get(selector) };
  runInNewContext(await script.text(), { document: { querySelector: selector => selector.includes('editor') ? form : preview } });
  assert.equal(nodes.get('[data-notice-preview-body]').textContent, '<본문>');
  assert.equal(nodes.get('[data-notice-preview-summary]').hidden, true);
  assert.equal(nodes.get('[data-notice-preview-priority]').hidden, true);
  elements.title.value = '수정된 제목';
  elements.important.checked = true;
  onInput();
  assert.equal(nodes.get('[data-notice-preview-title]').textContent, '수정된 제목');
  assert.equal(nodes.get('[data-notice-preview-priority]').hidden, false);
  assert.deepEqual(calls, []);
});

test('both managers can confirm and then delete a specific displayed notice', async () => {
  const deleteUrl = `${root}/${slug}/delete`;
  for (const user of [editor, reviewer]) {
    const { handle, calls } = fixture({ writeStatus: 200 });
    const form = await handle(new Request(deleteUrl), user, 'test');
    assert.equal(form.status, 200);
    const html = await form.text();
    assert.match(html, /기자 모집/);
    assert.match(html, /name="confirm" value="yes" required/);
    assert.match(html, new RegExp(`name="sha" value="${sha}"`));
    assert.equal(calls.length, 1);
    assert.ok(calls[0].read);

    const response = await handle(submit(deleteUrl, { sha, confirm: 'yes' }), user, 'test');
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), '/admin/notices?deleted=1');
    const write = calls.at(-1);
    assert.equal(write.req.method, 'DELETE');
    assert.equal(write.url, `https://api.github.com/repos/test-owner/test-site/contents/content/notices/${slug}.json`);
    assert.deepEqual(write.payload, { message: `notice: delete ${slug}`, sha, branch: 'main' });
  }
});

test('deleting requires explicit confirmation and the displayed revision', async () => {
  const deleteUrl = `${root}/${slug}/delete`;
  const { handle, calls } = fixture();
  const unconfirmed = await handle(submit(deleteUrl, { sha }), editor, 'test');
  assert.equal(unconfirmed.status, 400);
  const stale = await handle(submit(deleteUrl, { sha: 'b'.repeat(40), confirm: 'yes' }), editor, 'test');
  assert.equal(stale.status, 409);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.read));

  const conflicting = fixture({ writeStatus: 409 });
  const conflict = await conflicting.handle(submit(deleteUrl, { sha, confirm: 'yes' }), editor, 'test');
  assert.equal(conflict.status, 409);
  assert.equal(conflicting.calls.at(-1).payload.sha, sha);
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
