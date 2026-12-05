const field = (label,name,type='text',attrs='') =>
 `<label>${label}<input name="${name}" type="${type}" ${attrs} required></label>`;
const form = (action,body,label) => `<form method="post" action="/api/members/${action}" data-member-form="${action}">${body}<button>${label}</button></form>`;
const name = field('이름','name','text','maxlength="60" autocomplete="name"');
const email = field('이메일','email','email','autocomplete="username"');
const password = field('비밀번호','password','password','autocomplete="current-password"');
const newPass = 'minlength="8" maxlength="128" autocomplete="new-password"';
const check = (key,label) => `<label class="member-check"><input name="${key}" type="checkbox" required> ${label}</label>`;

export const memberPages = [
 ['login','후원회원 로그인',form('login',email+password,'로그인')+'<p><a href="/members/signup/">후원회원 가입</a></p>'],
 ['signup','후원회원 가입',form('signup',name+email+field('비밀번호 (8자 이상)','password','password',newPass)+
   field('입금자명','depositor','text','maxlength="60"')+
   '<label>송금 예정 금액<span style="position:relative;display:block"><input name="amount" type="text" inputmode="numeric" pattern="[0-9]{1,10}" maxlength="10" style="padding-inline-end:56px" required><span aria-hidden="true" style="position:absolute;inset-inline-end:12px;top:50%;transform:translateY(-50%);pointer-events:none">(원)</span></span></label><div role="group" aria-label="송금 예정 금액 선택" style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" onclick="this.form.elements.amount.value=1000">1,000원</button><button type="button" onclick="this.form.elements.amount.value=3000">3,000원</button><button type="button" onclick="this.form.elements.amount.value=5000">5,000원</button><button type="button" onclick="this.form.elements.amount.value=10000">10,000원</button><button type="button" onclick="this.form.elements.amount.value=30000">30,000원</button></div>'+
   check('consent','<a href="/privacy/">개인정보처리방침</a>을 확인했고 후원회원 관리에 필요한 처리에 동의합니다.'),'가입 신청')+
   '<p><a href="/members/login/">로그인으로 돌아가기</a></p>'],
 ['remittance','후원금 송금 안내',`<div id="member-remittance"></div><p>입금 후 입금자명·입금일·금액을 이메일로 알려주세요. 정기이체는 첫 입금 때와 입금자명이 바뀔 때 알려주세요.</p><p><a href="mailto:dawnuri.nw@gmail.com">dawnuri.nw@gmail.com</a></p><p><a href="/members/me/">마이페이지</a></p>`],
 ['me','마이페이지',`<div id="member-profile" hidden><p id="member-email"></p><p id="member-state"></p><p id="member-payment-link" hidden><a href="/members/remittance/">송금 안내 보기</a></p><p><a href="/paper/">신문 아카이브</a></p>
   ${form('profile',name,'프로필 저장')}
   ${form('password','<h2>비밀번호 변경</h2>'+password+field('새 비밀번호','nextPassword','password',newPass),'비밀번호 변경')}
   ${form('logout','','로그아웃')}
   <details><summary>회원 탈퇴</summary>${form('withdraw',password+check('confirm','탈퇴하면 로그인과 지면 열람 권한이 종료됨을 확인합니다.'),'회원 탈퇴')}</details></div>`],
];
