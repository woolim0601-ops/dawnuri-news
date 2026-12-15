// Mount after the newsroom authenticates the active staff session and checks the request origin.
export function createNoticeAdmin({
  canPublish, page, error, go, esc, linkButton, githubRead, githubDecodedContent,
  utf8Base64, dateKST, repository, branch, requestGitHub = fetch
}) {
  const root = '/admin/notices';
  const directory = '/contents/content/notices';
  const slugPattern = /^[a-z0-9][a-z0-9-]{0,79}$/;
  const shaPattern = /^[a-f0-9]{40}$/;
  const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
  const ref = encodeURIComponent(branch);
  const maxFormSize = 90_000;
  const style = `<style>
    .notice-admin-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin:0 0 18px}
    .notice-admin-bar h2{margin:0}
    .notice-admin-actions{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px}
    .notice-admin-list{list-style:none;margin:0 0 18px;padding:0}
    .notice-admin-list li{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 20px;padding:14px 0;border-bottom:1px solid var(--border)}
    .notice-admin-list h3{margin:0;overflow-wrap:anywhere}
    .notice-admin-list .notice-admin-actions{margin:0}
    .notice-admin-priority{display:inline-block;color:#155681;background:#e7f4f9;padding:3px 8px;border-radius:4px;font-size:.86em;font-weight:700}
    .notice-admin-editor{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start;gap:18px}
    .notice-admin-form,.notice-admin-preview{padding:18px;border:1px solid var(--border);border-radius:10px;background:var(--paper,#fff)}
    .notice-admin-form{display:grid;gap:14px;margin:0}
    .notice-admin-form label{display:grid;gap:6px;margin:0}
    .notice-admin-form :is(input,textarea){min-width:0;width:100%;margin:0}
    .notice-admin-form textarea{min-height:260px;resize:vertical}
    .notice-admin-check{display:flex!important;align-items:center;gap:8px;cursor:pointer}
    .notice-admin-check input{flex:none;width:18px;height:18px;margin:0}
    .notice-admin-delete{color:#923438}
    .notice-admin-help{margin:0;color:#526b7b;font-size:.92em}
    .notice-admin-preview{background:#f5f9fc;overflow-wrap:anywhere}
    .notice-admin-preview [hidden]{display:none}
    .notice-admin-preview > h3{margin:0 0 12px;color:#526b7b;font-size:.92em}
    .notice-admin-preview article{padding:16px;border:1px solid var(--border);border-radius:6px;background:var(--paper,#fff)}
    .notice-admin-preview h4{margin:6px 0;font-size:1.2em}
    .notice-admin-preview p{margin:8px 0}
    .notice-admin-preview [data-notice-preview-body]{padding-top:12px;border-top:1px solid var(--border);white-space:pre-wrap}
    @media(max-width:760px){.notice-admin-editor{grid-template-columns:1fr}}
  </style>`;
  const previewScript = `(() => {
    const editor = document.querySelector('[data-notice-editor]');
    const preview = document.querySelector('[data-notice-preview]');
    if (!editor || !preview) return;
    const render = () => {
      const title = editor.elements.title.value.trim();
      const summary = editor.elements.summary.value.trim();
      const body = editor.elements.body.value;
      preview.querySelector('[data-notice-preview-title]').textContent = title || '제목을 입력해 주세요.';
      const summaryNode = preview.querySelector('[data-notice-preview-summary]');
      summaryNode.textContent = summary;
      summaryNode.hidden = !summary;
      preview.querySelector('[data-notice-preview-body]').textContent = body || '본문을 입력하면 여기에 표시돼요.';
      preview.querySelector('[data-notice-preview-priority]').hidden = !editor.elements.important.checked;
    };
    editor.addEventListener('input', render);
    render();
  })();`;

  const noticePath = slug => `${directory}/${slug}.json`;
  const editPath = slug => `${root}/${slug}/edit`;
  const deletePath = slug => `${root}/${slug}/delete`;

  async function readNotice(slug, token) {
    const result = await githubRead(`${noticePath(slug)}?ref=${ref}`, token);
    if (result.status !== 200) return { status: result.status };
    try {
      const notice = JSON.parse(githubDecodedContent(result.data));
      if (notice.slug !== slug || typeof notice.title !== 'string' ||
          typeof notice.body !== 'string' || !shaPattern.test(result.data.sha)) return { status: 422 };
      return { status: 200, notice, sha: result.data.sha };
    } catch {
      return { status: 422 };
    }
  }

  async function listNotices(url, token) {
    const listing = await githubRead(`${directory}?ref=${ref}`, token);
    if (!(listing.status === 200 && Array.isArray(listing.data)) && listing.status !== 404) {
      return error('공지 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 502);
    }
    const slugs = (listing.status === 200 ? listing.data : [])
      .filter(file => file?.type === 'file' && file.name?.endsWith('.json'))
      .map(file => file.name.slice(0, -5))
      .filter(slug => slugPattern.test(slug))
      .sort((a, b) => b.localeCompare(a));
    const perPage = 15;
    const pages = Math.max(1, Math.ceil(slugs.length / perPage));
    const index = Math.min(Math.max(1, Number.parseInt(url.searchParams.get('page'), 10) || 1), pages);
    const visible = slugs.slice((index - 1) * perPage, index * perPage);
    const rows = [];
    for (let start = 0; start < visible.length; start += 5) {
      const batch = visible.slice(start, start + 5);
      rows.push(...await Promise.all(batch.map(async slug => {
        const { notice } = await readNotice(slug, token);
        return { slug, notice };
      })));
    }
    const items = rows.map(({ slug, notice }) => `<li><div>
      ${notice?.important === true ? '<span class="notice-admin-priority">중요</span>' : ''}
      <h3><a href="${editPath(slug)}">${esc(notice?.title || slug)}</a></h3>
      ${notice ? `<small>${esc(notice.date || '')} · ${notice.status === 'published' ? '공개' : '미공개'}</small>` : ''}
    </div><div class="notice-admin-actions">
      <a href="${editPath(slug)}" aria-label="${esc(notice?.title || slug)} 수정">수정</a>
      ${notice ? `<a class="notice-admin-delete" href="${deletePath(slug)}" aria-label="${esc(notice.title)} 삭제">삭제</a>` : ''}
    </div></li>`).join('');
    return page('공지사항 관리', `${style}<header class="notice-admin-bar"><h2>공지사항 관리</h2>
      <a class="button-link" href="${root}/new">새 공지 작성</a></header>
      ${url.searchParams.get('saved') === '1' ? '<p class="notice" role="status">공지를 저장했어요. 홈페이지 배포가 끝나면 반영됩니다.</p>' : ''}
      ${url.searchParams.get('deleted') === '1' ? '<p class="notice" role="status">공지를 삭제했어요. 홈페이지 배포가 끝나면 목록에서 내려갑니다.</p>' : ''}
      <p><a href="https://dawnuri.com/notices/">홈페이지 공지사항 보기</a></p>
      ${items ? `<ul class="notice-admin-list">${items}</ul>` : '<p>등록된 공지가 없어요.</p>'}
      ${pages > 1 ? `<nav class="notice-admin-bar" aria-label="공지 목록 페이지">
        ${index > 1 ? `<a href="${root}?page=${index - 1}">이전</a>` : ''}
        <span>${index} / ${pages}</span>${index < pages ? `<a href="${root}?page=${index + 1}">다음</a>` : ''}
      </nav>` : ''}${linkButton('/', '기자실 홈으로')}`);
  }

  /**
   * @param {{slug?: string, notice?: {title?: string, summary?: string, body?: string,
   * important?: boolean, status?: string}, sha?: string, warning?: string, status?: number}} options
   */
  function noticeForm({ slug, notice = {}, sha, warning, status = 200 } = {}) {
    const title = slug ? '공지 수정' : '새 공지 작성';
    const button = slug && notice.status === 'published' ? '변경 사항 발행' : '공지 발행';
    return page(title, `${style}<header class="notice-admin-bar"><h2>${title}</h2><a href="${root}">공지 목록</a></header>
      ${warning ? `<p class="warning" role="alert">${esc(warning)}</p>` : ''}
      <div class="notice-admin-editor"><form class="notice-admin-form" data-notice-editor method="post" action="${slug ? editPath(slug) : `${root}/new`}">
        ${sha ? `<input type="hidden" name="sha" value="${esc(sha)}">` : ''}
        <label>제목 <input name="title" required maxlength="120" value="${esc(notice.title || '')}"></label>
        <label>요약 <input name="summary" maxlength="200" value="${esc(notice.summary || '')}" placeholder="홈페이지 팝업에 보이는 짧은 안내"></label>
        <label>본문 <textarea name="body" rows="10" required maxlength="8000">${esc(notice.body || '')}</textarea></label>
        <label class="notice-admin-check"><input type="checkbox" name="important" value="yes"${notice.important === true ? ' checked' : ''}> 중요 공지</label>
        <p class="notice-admin-help">가장 최근에 올라온 중요 공지는 홈페이지 첫 화면에 팝업으로 표시됩니다.</p>
        <div class="notice-admin-actions"><button type="submit">${button}</button>
          ${slug ? `<a class="notice-admin-delete" href="${deletePath(slug)}">공지 삭제</a>` : ''}</div>
      </form>
      <aside class="notice-admin-preview" data-notice-preview aria-labelledby="notice-preview-heading">
        <h3 id="notice-preview-heading">미리보기</h3>
        <article><span class="notice-admin-priority" data-notice-preview-priority${notice.important === true ? '' : ' hidden'}>중요 공지</span>
          <h4 data-notice-preview-title>${esc(notice.title || '제목을 입력해 주세요.')}</h4>
          <p class="notice-admin-help">새벽누리 편집국</p>
          <p data-notice-preview-summary${notice.summary ? '' : ' hidden'}>${esc(notice.summary || '')}</p>
          <p data-notice-preview-body>${esc(notice.body || '본문을 입력하면 여기에 표시돼요.')}</p></article>
      </aside></div><script src="${root}/editor.js" defer></script>`, status);
  }

  function confirmDelete(slug, title, sha) {
    return page('공지 삭제', `${style}<h2>공지 삭제</h2>
      <p class="warning">삭제할 공지 <strong>${esc(title)}</strong></p>
      <p>홈페이지 배포가 끝나면 이 공지가 목록과 상세 페이지에서 내려갑니다.</p>
      <form class="notice-admin-form" method="post" action="${deletePath(slug)}">
        <input type="hidden" name="sha" value="${esc(sha)}">
        <label class="notice-admin-check"><input type="checkbox" name="confirm" value="yes" required> 이 공지를 삭제합니다.</label>
        <div class="notice-admin-actions"><button class="button-link button-link--danger" type="submit">삭제</button>
          <a href="${editPath(slug)}">취소</a></div>
      </form>`);
  }

  function changeNoticeFile(slug, token, method, fields) {
    return requestGitHub(`https://api.github.com/repos/${repository}${noticePath(slug)}`, {
      method,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'User-Agent': 'Dawnuri-Pressroom' },
      body: JSON.stringify({ ...fields, branch })
    });
  }

  async function saveNotice(form, token, slug, current) {
    const title = (form.get('title') || '').trim();
    const summary = (form.get('summary') || '').trim();
    const body = (form.get('body') || '').trim();
    const important = form.get('important') === 'yes';
    if (!title || title.length > 120 || /[\r\n]/.test(title) || summary.length > 200 || !body || body.length > 8000) {
      return noticeForm({ slug, sha: current?.sha, status: 400,
        warning: '제목은 120자, 요약은 200자, 본문은 8,000자까지 입력할 수 있어요.',
        notice: { title, summary, body, important, status: current?.notice.status } });
    }

    const date = dayPattern.test(current?.notice.date || '') ? current.notice.date : dateKST();
    const noticeSlug = slug || `notice-${date}-${crypto.randomUUID()}`;
    const notice = { title, slug: noticeSlug, date, status: 'published', important, summary, body, updated_at: new Date().toISOString() };
    const response = await changeNoticeFile(noticeSlug, token, 'PUT', {
      message: `notice: ${slug ? 'update' : 'publish'} ${noticeSlug}`,
      content: utf8Base64(`${JSON.stringify(notice, null, 2)}\n`), ...(current ? { sha: current.sha } : {})
    });
    if (response.status === 409 || response.status === 422) {
      return error('공지 저장 중 충돌이 생겼어요. 목록으로 돌아가 다시 시도해 주세요.', 409);
    }
    if (!response.ok) return error('공지를 발행하지 못했어요. 기자실의 발행 연결을 확인해 주세요.', 502);
    return go(`${root}?saved=1`);
  }

  async function removeNotice(form, token, slug, current) {
    if (form.get('confirm') !== 'yes') return error('삭제할 공지를 확인하고 체크해 주세요.', 400);
    const response = await changeNoticeFile(slug, token, 'DELETE', { message: `notice: delete ${slug}`, sha: current.sha });
    if (response.status === 404) return error('공지를 찾을 수 없어요.', 404);
    if (response.status === 409 || response.status === 422) {
      return error('공지 삭제 중 충돌이 생겼어요. 목록으로 돌아가 다시 시도해 주세요.', 409);
    }
    if (!response.ok) return error('공지를 삭제하지 못했어요. 기자실의 발행 연결을 확인해 주세요.', 502);
    return go(`${root}?deleted=1`);
  }

  return async function manageNotices(req, user, token) {
    if (!user) return error('기자실에 로그인해 주세요.', 401);
    if (!canPublish(user)) return error('편집장과 검토 관리자만 공지사항을 관리할 수 있어요.', 403);
    if (!token) return error('공지 발행 연결을 확인해 주세요.', 503);

    const url = new URL(req.url);
    const { pathname } = url;
    const { method } = req;
    if (method !== 'GET' && method !== 'POST') return error('지원하지 않는 요청입니다.', 405);
    if (pathname === root) return method === 'GET' ? listNotices(url, token) : error('지원하지 않는 요청입니다.', 405);
    if (pathname === `${root}/editor.js`) return method === 'GET'
      ? new Response(previewScript, { headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'private, no-store' } })
      : error('지원하지 않는 요청입니다.', 405);

    const create = pathname === `${root}/new`;
    const match = /^\/admin\/notices\/([a-z0-9-]+)\/(edit|delete)$/.exec(pathname);
    const slug = match?.[1];
    const deleting = match?.[2] === 'delete';
    if (!create && (!slug || !slugPattern.test(slug))) return error('공지 페이지를 찾을 수 없어요.', 404);
    const current = slug ? await readNotice(slug, token) : undefined;
    if (current?.status === 404) return error('공지를 찾을 수 없어요.', 404);
    if (current && current.status !== 200) return error('공지 내용을 불러오지 못했어요.', 502);
    if (method === 'GET') return deleting
      ? confirmDelete(slug, current.notice.title, current.sha)
      : noticeForm({ slug, ...current });

    const contentType = req.headers.get('content-type') || '';
    if (!contentType.startsWith('application/x-www-form-urlencoded')) return error('공지 양식을 다시 열어 주세요.', 415);
    if (Number(req.headers.get('content-length')) > maxFormSize) return error('공지 입력이 너무 길어요.', 413);
    const encoded = await req.text();
    if (encoded.length > maxFormSize) return error('공지 입력이 너무 길어요.', 413);
    const form = new URLSearchParams(encoded);
    if (current && form.get('sha') !== current.sha) {
      return error('공지가 다른 곳에서 변경됐어요. 목록에서 공지를 다시 열어 주세요.', 409);
    }
    return deleting ? removeNotice(form, token, slug, current) : saveNotice(form, token, slug, current);
  };
}
