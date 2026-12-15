import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleFile = new URL('./notice-admin.mjs', import.meta.url);
const staffAnchor = "const staffPrefix='/api/members/staff';";
const roleAnchor = "const canPublish=user=>!!user&&['editor','review_manager'].includes(user.role);";
const userAnchor = '  const user=await loggedIn(req,db);\n  const supporter=await supporterLoggedIn(req,db);';
const accountCard = '<a class="dashboard-card" href="/account">';

function replaceOne(source, target, replacement) {
  if (source.split(target).length !== 2) throw Error('The source does not match the newsroom version verified for this update.');
  return source.replace(target, () => replacement);
}

// Pass the saved production Worker source. Existing accounts, bindings, and routes are not copied or recreated.
export function integrateNoticeAdmin(worker, implementation = readFileSync(moduleFile, 'utf8')) {
  const originGuard = worker.indexOf('if(!allowed){');
  if (worker.includes('const manageSiteNotices =') || worker.split(roleAnchor).length !== 2 ||
      originGuard < 0 || originGuard > worker.indexOf(userAnchor)) {
    throw Error('The newsroom role or request-origin check differs from the verified source.');
  }

  const factory = replaceOne(implementation, 'export function createNoticeAdmin(', 'function createNoticeAdmin(');
  let result = replaceOne(worker, staffAnchor, `${factory.trimEnd()}

widePages.add('공지사항 관리');
const manageSiteNotices = createNoticeAdmin({
  canPublish, page, error, go, esc, linkButton, githubRead, githubDecodedContent,
  utf8Base64, dateKST, repository: GH_REPO, branch: GH_BRANCH
});
${staffAnchor}`);
  result = replaceOne(result, userAnchor, `  const user=await loggedIn(req,db);
  if (p === '/admin/notices' || p.startsWith('/admin/notices/')) {
    diagnosticStage = 'manage-site-notices';
    return await manageSiteNotices(req, user, env.GITHUB_TOKEN);
  }
  const supporter=await supporterLoggedIn(req,db);`);
  const noticeCard = `\${canPublish(user)?'<a class="dashboard-card" href="/admin/notices"><span class="card-arrow">↗</span><strong>공지사항 관리</strong><span>공지를 작성하고 중요 공지를 지정해요.</span></a>':''}`;
  return replaceOne(result, accountCard, noticeCard + accountCard);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [, , existingPath, outputPath] = process.argv;
  if (!existingPath || !outputPath || resolve(existingPath) === resolve(outputPath)) {
    throw Error('Usage: node pressroom/integrate-notice-admin.mjs <existing-worker.js> <updated-worker.mjs>');
  }
  const updated = integrateNoticeAdmin(readFileSync(existingPath, 'utf8'));
  writeFileSync(outputPath, updated, { flag: 'wx' });
}
