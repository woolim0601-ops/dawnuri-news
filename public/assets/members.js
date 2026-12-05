'use strict';

async function memberRequest(route, data) {
  const options = data === undefined ? {} : {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(data),
  };
  const response = await fetch('/api/members/' + route, {...options, cache:'no-store'});
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw Error('회원 서비스 연결을 확인해 주세요.');
  }
  const result = await response.json();
  if (!response.ok) throw Error(result.message || '잠시 후 다시 시도해 주세요.');
  return result;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showArchiveMessage(status, text, label, href) {
  status.textContent = text;
  if (!href) return;
  const link = element('a', label);
  link.href = href;
  status.append(' ', link);
}

function showIssue(grid, issue) {
  const card = element('article', '', 'issue');
  const cover = element('div', '', 'issue-cover');
  cover.append(element('span','DAWNURI NEWS'), element('b','새벽누리'), element('hr'),
    element('i','청소년의 시선으로 세상을 기록하다'),
    element('div','VOL. ' + String(issue.id).padStart(2,'0'),'issue-number'));
  const info = element('div', '', 'issue-info');
  const pdf = element('a','PDF 열람 ↗');
  pdf.href = '/api/members/pdf/' + encodeURIComponent(issue.id);
  pdf.target = '_blank';
  pdf.rel = 'noopener';
  info.append(element('span', issue.issue_date),element('h3', issue.title),pdf);
  card.append(cover,info);
  grid.append(card);
}

const message = document.querySelector('#member-message');
const archiveStatus = document.querySelector('#member-archive-status');
const profile = document.querySelector('#member-profile');
const remittance = document.querySelector('#member-remittance');
const navLinks = document.querySelectorAll('[data-member-nav]'); const transferForm = document.querySelector('#transfer-plan'); if (transferForm) { const account = document.querySelector('#transfer-account'); const panel = transferForm.closest('.member-panel'); const accountTitle = element('h2', '1. 받을 계좌 확인'); const formTitle = element('h2', '2. 보낼 금액 기록'); account.before(accountTitle); account.style.cssText = 'background:#edf7fa;padding:14px;border-radius:8px;overflow-wrap:anywhere'; transferForm.before(formTitle); const hint = element('p', '은행 앱에 표시될 이름과 보낼 금액을 적어 주세요. 아래 버튼을 누르면 금액이 더해져요.'); formTitle.after(hint); transferForm.querySelector('[name=depositor]').placeholder = '예: 홍길동'; transferForm.querySelector('[name=amount]').placeholder = '예: 5000'; for (const button of transferForm.querySelectorAll('button[type=button]')) button.style.cssText = 'background:#edf7fa;color:#102747;padding:6px 10px'; transferForm.querySelector('button[type=submit]').textContent = '보낼 금액 저장'; transferForm.after(element('h2', '3. 입금 후 알려주세요')); const note = [...panel.querySelectorAll('p')].find(p => p.textContent.startsWith('입금 후 입금자명')); if (note) note.textContent = '은행 앱에서 이체한 뒤 입금자명·입금일·금액을 아래 이메일로 보내 주세요. 정기이체는 첫 입금 때와 입금자명이 바뀔 때 알려 주세요.'; }

for (const form of document.querySelectorAll('[data-member-form]')) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    message.textContent = '';
    const route = form.dataset.memberForm;
    const data = Object.fromEntries(new FormData(form));
    if (route === 'signup') data.consent = form.elements.consent.checked;
    if (route === 'withdraw') data.confirm = form.elements.confirm.checked;
    try {
      await memberRequest(route, data);
      if (route === 'profile') message.textContent = '프로필을 저장했어요.';
      else location.assign(({signup:'/members/remittance/',login:'/members/me/',
        password:'/members/login/'})[route] || '/');
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

async function initializeMembership() {
  if (!navLinks.length && !archiveStatus && !profile && !remittance) return;
  const {member} = await memberRequest('session');
  if (member) for (const link of navLinks) {
    link.textContent = '마이페이지';
    link.href = '/members/me/'; if (link.closest('.utility-right') && member.name) { const greeting = document.createElement('span'); greeting.textContent = member.name + '님 안녕하세요!'; greeting.style.cssText = 'color:#a5e8ef;overflow-wrap:anywhere'; link.after(greeting); }
  }
  if (archiveStatus) {
    if (!member) return showArchiveMessage(archiveStatus,'승인된 후원회원은 신문 PDF를 열람할 수 있어요.','후원회원 로그인','/members/login/');
    if (member.status !== 'approved') return showArchiveMessage(archiveStatus,'입금 확인과 승인이 끝나면 지면을 볼 수 있어요.','마이페이지','/members/me/');
    const {issues} = await memberRequest('issues');
    if (!issues.length) showArchiveMessage(archiveStatus,'아직 등록된 지면이 없어요.');
    const grid = document.querySelector('#member-issue-grid');
    for (const issue of issues) showIssue(grid,issue);
  }
  if (profile || remittance) {
    if (!member) return location.replace('/members/login/');
    if (profile) {
      profile.querySelector('[name=name]').value = member.name;
      profile.querySelector('#member-email').textContent = member.email;
      profile.querySelector('#member-state').textContent = member.status === 'approved' ? '후원회원 승인 완료' : '승인 대기';
      profile.querySelector('#member-payment-link').hidden = member.status !== 'pending';
      profile.hidden = false;
    }
    if (remittance) {
      if (member.status !== 'pending') return location.replace('/members/me/');
      const info = await memberRequest('remittance', {});
      remittance.textContent = info.bank + ' ' + info.account + ' · 예금주 ' + info.holder;
      remittance.append(element('p', info.depositor + ' 이름으로 ' + Number(info.amount).toLocaleString('ko-KR') + '원을 보내 주세요.'));
    }
  }
}

initializeMembership().catch(error => {
  const status = message || archiveStatus;
  if (status) status.textContent = error.message;
});
