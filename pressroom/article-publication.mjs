import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function writeArticleFiles({
  requestGitHub,
  branch,
  articlePath,
  files,
  expectedSha,
  allowMissingSource = false,
  message
}) {
  const validSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
  const failed = (stage, status, reason = '') => ({ ok: false, stage, status, reason });
  const branchName = encodeURIComponent(branch);
  const readHead = () => requestGitHub('/git/ref/heads/' + branchName);
  const isNew = expectedSha === null;
  if (!isNew && !validSha(expectedSha)) {
    return failed('read-revision', 422, 'invalid-revision');
  }

  let head = await readHead();
  const entries = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    if (head.status !== 200) return failed('read-branch', head.status);
    const parent = head.data?.object?.sha;
    if (!validSha(parent)) return failed('read-branch', 502);

    // Validate the article against the same commit used as the parent below.
    const current = await requestGitHub('/contents/' + articlePath + '?ref=' + parent);
    if (current.status === 200) {
      if (isNew) return failed('read-article', 409, 'already-published');
      if (current.data?.sha !== expectedSha) return failed('read-article', 409, 'source-changed');
    } else if (current.status === 404) {
      if (!isNew && !allowMissingSource) {
        return failed('read-article', 409, 'source-missing');
      }
    } else {
      return failed('read-article', current.status);
    }

    const base = await requestGitHub('/git/commits/' + parent);
    if (base.status !== 200) return failed('read-parent', base.status);
    const baseTree = base.data?.tree?.sha;
    if (!validSha(baseTree)) return failed('read-parent', 502);

    // Git blobs are immutable, so a retry can reuse them all.
    if (entries.length === 0) {
      for (const file of files) {
        const blob = await requestGitHub('/git/blobs', 'POST', {
          content: file.content, encoding: 'base64'
        });
        if (blob.status !== 201) return failed('create-blob', blob.status);
        if (!validSha(blob.data?.sha)) return failed('create-blob', 502);
        entries.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.data.sha });
      }
    }

    const articleSha = entries.find(entry => entry.path === articlePath)?.sha;
    if (!articleSha) return failed('prepare-article', 500);
    const tree = await requestGitHub('/git/trees', 'POST', { base_tree: baseTree, tree: entries });
    if (tree.status !== 201) return failed('create-tree', tree.status);
    if (!validSha(tree.data?.sha)) return failed('create-tree', 502);

    const commit = await requestGitHub('/git/commits', 'POST', {
      message, tree: tree.data.sha, parents: [parent]
    });
    if (commit.status !== 201) return failed('create-commit', commit.status);
    if (!validSha(commit.data?.sha)) return failed('create-commit', 502);

    const pushed = await requestGitHub('/git/refs/heads/' + branchName, 'PATCH', {
      sha: commit.data.sha, force: false
    });
    if (pushed.status === 200) return { ok: true, sha: articleSha };
    if (pushed.status !== 409 && pushed.status !== 422) {
      return failed('update-branch', pushed.status);
    }

    const latest = await readHead();
    if (latest.status !== 200) return failed('read-branch', latest.status);
    const latestSha = latest.data?.object?.sha;
    if (!validSha(latestSha)) return failed('read-branch', 502);
    if (latestSha === commit.data.sha) return { ok: true, sha: articleSha };
    if (latestSha === parent) return failed('update-branch', pushed.status);
    head = latest;
  }
  return failed('update-branch', 409, 'branch-busy');
}

const noticeModuleFile = new URL('./notice-admin.mjs', import.meta.url);
const noticeStart = '// Mount after the newsroom authenticates the active staff session and checks the request origin.';
const noticeEnd = 'const manageSiteNotices = createNoticeAdmin({';

function replaceOnce(source, original, replacement) {
  if (source.split(original).length !== 2) {
    throw Error('Expected exactly one Worker source anchor: ' + original.split('\n')[0]);
  }
  return source.replace(original, () => replacement);
}

function replaceSection(source, start, end, replacement) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first + start.length);
  if (first < 0 || last < first || source.lastIndexOf(start) !== first ||
      source.lastIndexOf(end) !== last) {
    throw Error('Unexpected Worker source around: ' + start.split('\n')[0]);
  }
  return source.slice(0, first) + replacement + source.slice(last);
}

const publishNewArticle = [
  'async function publishNewArticle(article, author, reporterSlug, photos, token, coverId = 0) {',
  ' const slug = publicSlug(article.id);',
  ' const articlePath = "content/articles/" + slug + ".json";',
  ' const json = preparedPublishedArticle(article, author, reporterSlug, photos, coverId);',
  ' const files = photos.map(photo => ({',
  '  path: "public" + publicPhotoPath(article.id, photo.id), content: b64Bytes(photo.data)',
  ' }));',
  ' files.push({ path: articlePath, content: utf8Base64(JSON.stringify(json, null, 2) + "\\n") });',
  ' const prefix = photos.length ? "publish: 새벽누리 사진 기사 " : "publish: 새벽누리 기자실 기사 ";',
  ' const written = await writeArticleFiles({',
  '  requestGitHub: (path, method, payload) => githubRequest(path, token, method, payload),',
  '  branch: GH_BRANCH, articlePath, files, expectedSha: null, message: prefix + slug',
  ' });',
  ' return written.ok ? { ...written, slug } : written;',
  '}',
  '',
  ''
].join('\n');

const githubRequest = [
  '/**',
  ' * @param {string} path',
  ' * @param {string} token',
  ' * @param {string} [method]',
  ' * @param {object} [payload]',
  ' */',
  'async function githubRequest(path, token, method = "GET", payload) {',
  ' const response = await fetch("https://api.github.com/repos/" + GH_REPO + path, {',
  '  method, headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + token,',
  '   "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", "User-Agent": "Dawnuri-Pressroom" },',
  '  ...(payload ? { body: JSON.stringify(payload) } : {})',
  ' });',
  ' let data = {};',
  ' try { data = await response.json(); } catch {}',
  ' return { status: response.status, data };',
  '}',
  'const githubRead = (path, token) => githubRequest(path, token);',
  ''
].join('\n');

const reviseArticle = [
  ' const articlePath = "content/articles/" + slug + ".json";',
  ' const files = photos.map(photo => ({',
  '  path: "public" + publicPhotoPath(article.id, photo.id), content: b64Bytes(photo.data)',
  ' }));',
  ' files.push({ path: articlePath, content: utf8Base64(JSON.stringify(next, null, 2) + "\\n") });',
  ' const written = await writeArticleFiles({',
  '  requestGitHub: (path, method, payload) => githubRequest(path, token, method, payload),',
  '  branch: GH_BRANCH, articlePath, files, expectedSha: revision.base_sha || "",',
  '  allowMissingSource: wasPrivate, message: "revise: 새벽누리 기사 " + slug',
  ' });',
  ' return written.ok ? { ...written, slug, newArticle: next } : written;',
  '}',
  ''
].join('\n');

const publishRoute = [
  '    if(a.revision_slug&&!revision)return error("이 기사의 수정 기록을 찾지 못했어요. 발행 기사 관리에서 원본을 확인해 주세요.",409);',
  '    const published=revision',
  '      ? await updatePublishedArticle(a,revision,photos,coverId,env.GITHUB_TOKEN)',
  '      : await publishNewArticle(a,publicAuthor,reporterSlug,photos,env.GITHUB_TOKEN,coverId);',
  '    if(!published.ok){',
  '     console.error("DAWNURI_PUBLISH","stage="+published.stage,"github_http_status="+published.status);',
  '     if(published.status===401||published.status===403)return error("GitHub 발행 권한을 확인해 주세요. 토큰 권한 또는 만료일을 점검하세요.",502);',
  '     if(published.reason==="already-published")return error("이 주소의 기사가 이미 공개되어 있어요. 발행 기사 관리에서 확인해 주세요.",409);',
  '     if(published.reason==="source-changed")return error("공개 기사 원본이 바뀌었어요. 발행 기사 관리에서 최신 원본을 확인해 주세요.",409);',
  '     if(published.reason==="source-missing")return error("공개 기사 원본을 찾지 못했어요. 발행 기사 관리에서 상태를 확인해 주세요.",409);',
  '     if(published.reason==="invalid-revision")return error("저장된 수정 기록을 확인해 주세요. 발행 기사 관리에서 원본을 확인할 수 있어요.",409);',
  '     if(published.reason==="branch-busy")return error("다른 발행이 진행 중이에요. 잠시 후 같은 원고에서 다시 발행해 주세요.",409);',
  '     if(published.status===422)return error("GitHub가 발행 요청을 거절했어요. 관리자에게 오류 코드 422를 알려주세요.",502);',
  '     if(published.status===409)return error("GitHub에서 발행 작업이 충돌했어요. 원고에서 다시 시도해 주세요.",409);',
  '     return error("GitHub에 파일을 저장하지 못했어요. 잠시 후 발행 설정을 확인해 주세요.",502);',
  '    }',
  ''
].join('\n');

export function integrateArticlePublication(worker, noticeModule = readFileSync(noticeModuleFile, 'utf8')) {
  const role = "const canPublish=user=>!!user&&['editor','review_manager'].includes(user.role);";
  const guard = "    if(!canPublish(user)||a.status!=='approved')";
  if (!worker.includes(role) || !worker.includes(guard) || worker.includes('async function writeArticleFiles(')) {
    throw Error('Unexpected newsroom access checks or publication update already installed.');
  }

  const noticeFactory = replaceOnce(noticeModule, 'export function createNoticeAdmin(', 'function createNoticeAdmin(');
  let result = replaceSection(worker, noticeStart, noticeEnd,
    noticeFactory.trimEnd() + "\n\nwidePages.add('공지사항 관리');\n");
  result = replaceSection(result, 'async function publishToGitHub(', 'function b64Bytes(',
    writeArticleFiles.toString() + '\n\n');
  result = replaceSection(result, 'async function publishWithPhotos(', 'const publicArticleSlugOK=', publishNewArticle);
  result = replaceSection(result, 'async function githubRead(', 'function githubDecodedContent(', githubRequest);
  const originalRevisionStart = ' let original;try{original=JSON.parse(revision.original_json)}catch{return {ok:false,status:422}}';
  const revisionRead = [
    ' if(!publicArticleSlugOK(slug))return {ok:false,status:422,stage:"read-revision",reason:"invalid-revision"};',
    ' let original;',
    ' try { original = JSON.parse(revision.original_json); } catch {}',
    ' if(!original||typeof original!=="object"||Array.isArray(original)){',
    '  return {ok:false,status:422,stage:"read-revision",reason:"invalid-revision"};',
    ' }',
    ' const wasPrivate = original.__dawnuri_private === true;',
    ''
  ].join('\n');
  result = replaceSection(result, originalRevisionStart, ' delete original.__dawnuri_private;', revisionRead);
  const revisionIndex = result.indexOf('async function updatePublishedArticle(');
  const revisionEnd = result.indexOf('const profileNameOK=', revisionIndex);
  if (revisionIndex < 0 || revisionEnd < revisionIndex) throw Error('Published revision route not found.');
  const revision = result.slice(revisionIndex, revisionEnd);
  const endpoint = ' const endpoint=';
  if (revision.split(endpoint).length !== 2) throw Error('Unexpected published revision write code.');
  result = replaceOnce(result, revision, revision.split(endpoint)[0] + reviseArticle);
  return replaceSection(result, '    const published=revision?await updatePublishedArticle(',
    "    if(revision){\n     diagnosticStage='revision-record';", publishRoute);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , input, output] = process.argv;
  if (!input || !output || resolve(input) === resolve(output)) {
    throw Error('Usage: node pressroom/article-publication.mjs <current-worker> <updated-worker.mjs>');
  }
  const updated = integrateArticlePublication(readFileSync(input, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'));
  writeFileSync(output, updated, { flag: 'wx' });
}
