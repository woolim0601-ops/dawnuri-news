import { memberPages } from './member-pages.mjs';
import { reporterRole, articleCommunity } from './article-community.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const base=process.cwd(), out=path.join(base,'dist');
const stylesheetVersion = createHash('sha256')
  .update(fs.readFileSync(path.join(base, 'public', 'assets', 'style.css')))
  .digest('hex')
  .slice(0, 12);
const scriptVersion = createHash('sha256')
  .update(fs.readFileSync(path.join(base, 'public', 'assets', 'main.js')))
  .update(fs.readFileSync(path.join(base, 'public', 'assets', 'members.js')))
  .digest('hex')
  .slice(0, 12);
const readJSON=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const articlesDir=path.join(base,'content/articles');
const site=readJSON(path.join(base,'content/site.json'));
// 새벽누리 공식 기사 분야 8개 (나열 순서 유지)
const cats={all:'전체',society:'사회',politics:'정치',sports:'스포츠',culture:'문화',world:'국제',local:'지역',education:'교육·청소년',feature:'기획'};
const categoryKeys=Object.keys(cats).filter(k=>k!=='all');
// 이전 CMS로 작성된 기사들이 배포 때 사라지지 않도록 파일 자체는 유지하며 표시 분야만 정리합니다.
const legacyCategories={school:'education',economy:'society',environment:'society',science:'feature',opinion:'feature'};
const normalizeCategory=k=>cats[k]&&k!=='all'?k:(legacyCategories[k]||'feature');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeJSONLD=value=>JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,c=>({'<':'\\u003c','>':'\\u003e','&':'\\u0026','\u2028':'\\u2028','\u2029':'\\u2029'}[c]));
const articleInstant=value=>{const raw=String(value||'').trim();if(!raw)return null;const normalized=/^\d{4}-\d{2}-\d{2}$/.test(raw)?`${raw}T00:00:00+09:00`:raw;const d=new Date(normalized);return Number.isNaN(d.getTime())?null:d};
const articleDateISO=value=>{const raw=String(value||'').trim();if(/^\d{4}-\d{2}-\d{2}$/.test(raw))return raw;const d=articleInstant(raw);return d?d.toISOString():''};
const articleDateDisplay=a=>{const published=String(a.published_at||'');const instant=articleInstant(a.published_at||a.date);const hasTime=/T\d{2}:\d{2}/.test(published);return `입력 ${fmtDate(a.date)}${hasTime&&instant?' '+new Intl.DateTimeFormat('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Seoul'}).format(instant):''}`};
const absoluteURL=value=>{const raw=safeURL(value);if(!raw)return '';try{return new URL(raw,site.site_url||'https://dawnuri.com').href}catch{return ''}};
function publisherSchema(){const base=String(site.site_url||'https://dawnuri.com').replace(/\/$/,'');return {'@type':'NewsMediaOrganization','@id':base+'/#publisher','name':site.name||'새벽누리','url':base+'/','logo':{'@type':'ImageObject','url':base+'/assets/dawnuri-symbol.png'}}}
function articleSchema(a){const base=String(site.site_url||'https://dawnuri.com').replace(/\/$/,'');const url=base+aURL(a);const reporter=assignedReporter(a);const author=reporter?{'@type':'Person','name':reporter.display_name,'url':base+`/reporter/${encodeURIComponent(reporter.slug)}/`}:{'@type':'Organization','name':a.author||'새벽누리 편집부','url':base+'/about/'};const published=articleDateISO(a.published_at||a.date);const modified=articleDateISO(a.modified_at||a.updated_at);const image=a.cover&&safeURL(a.cover)?absoluteURL(a.cover):'';return {'@context':'https://schema.org','@type':'NewsArticle','mainEntityOfPage':{'@type':'WebPage','@id':url},'url':url,'headline':a.title,'description':a.summary||undefined,'image':image?[image]:undefined,'datePublished':published||undefined,'dateModified':modified||undefined,'author':[author],'publisher':publisherSchema(),'articleSection':cats[a.category]||undefined,'inLanguage':'ko-KR'}}
function publisherGraph(){const org=publisherSchema(),base=String(site.site_url||'https://dawnuri.com').replace(/\/$/,'');return {'@context':'https://schema.org','@graph':[org,{'@type':'WebSite','@id':base+'/#website','url':base+'/','name':site.name||'새벽누리','publisher':{'@id':org['@id']},'inLanguage':'ko-KR'}]}}
const safeURL=u=>{const s=String(u||'');return (/^(https?:\/\/|mailto:|\/)/i).test(s)&&!/["<>]/.test(s)?s:''};
const img=(src,alt,cl='')=>src?`<img class="${cl}" src="${escape(safeURL(src))}" alt="${escape(alt)}" loading="lazy">`:'';
const aURL=x=>`/article/${encodeURIComponent(x.slug)}/`;
const fmtDate=s=>{if(!s)return '';const d=new Date(s+'T12:00:00+09:00');return Number.isNaN(d.getTime())?escape(s):new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Seoul'}).format(d)};
const inline=s=>{let t=escape(s);t=t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g,(_m,alt,u)=>{const v=safeURL(u);return v?`<img class="article-inline-image" src="${escape(v)}" alt="${alt}" loading="lazy">`:alt});t=t.replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_m,lab,u)=>{const v=safeURL(u);return v?`<a href="${escape(v)}" rel="noopener noreferrer">${lab}</a>`:lab});t=t.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*(.+?)\*/g,'<em>$1</em>');return t};
function markdown(txt){const lines=String(txt||'').replace(/\r\n/g,'\n').split('\n');let res='',para=[],list=[],q=[];const fl=()=>{if(list.length){res+='<ul>'+list.map(x=>`<li>${inline(x)}</li>`).join('')+'</ul>';list=[]}};const fp=()=>{if(para.length){res+='<p>'+inline(para.join(' '))+'</p>';para=[]}};const fq=()=>{if(q.length){res+='<blockquote>'+inline(q.join(' '))+'</blockquote>';q=[]}};for(let ln of lines){ln=ln.trim();if(!ln){fp();fl();fq();continue}const photoLine=ln.match(/^!\[([^\]]*)\]\((\/[^\s)]+|https?:\/\/[^\s)]+)(?:\s+\"([^\"]+)\")?\)$/);if(photoLine){fp();fl();fq();const src=safeURL(photoLine[2]);if(src){res+=`<figure class=\"inline-photo\">${img(src,photoLine[1], 'article-inline-image')}${photoLine[3]?`<figcaption>${escape(photoLine[3])}</figcaption>`:''}</figure>`;}continue;}if(/^#{1,4} /.test(ln)){fp();fl();fq();const lev=ln.match(/^#+/)[0].length;res+=`<h${lev}>${inline(ln.replace(/^#{1,4} /,''))}</h${lev}>`;continue}if(/^[-*] /.test(ln)){fp();fq();list.push(ln.slice(2));continue}if(/^> /.test(ln)){fp();fl();q.push(ln.slice(2));continue}fl();fq();para.push(ln)}fp();fl();fq();return res}
const A=fs.readdirSync(articlesDir).filter(f=>f.endsWith('.json')).map(f=>{const d=readJSON(path.join(articlesDir,f));return {...d,slug:d.slug||path.basename(f,'.json')}});
const articles=A.filter(a=>a.status==='published'&&a.title&&a.slug).map(a=>({...a,category:normalizeCategory(a.category)})).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
// 공개 기자 소개는 로그인 계정과 분리합니다. Public GitHub 저장소에 비공개 정보를 넣지 마세요.
const reportersDir=path.join(base,'content/reporters');
const reporterRaw=fs.existsSync(reportersDir)?fs.readdirSync(reportersDir).filter(f=>f.endsWith('.json')).map(f=>{const d=readJSON(path.join(reportersDir,f));return {...d,slug:d.slug||path.basename(f,'.json')}}):[];
const reporters=reporterRaw.filter(r=>r.visible===true&&/^[a-z0-9-]+$/.test(String(r.slug||''))&&r.display_name);
const reporterBySlug=new Map(reporters.map(r=>[r.slug,r]));
function assignedReporter(a){if(a.reporter_slug&&reporterBySlug.has(a.reporter_slug))return reporterBySlug.get(a.reporter_slug);const matches=reporters.filter(r=>r.display_name===a.author);return matches.length===1?matches[0]:null}
function byline(a){const r=assignedReporter(a);const name=escape(a.author||r?.display_name||'새벽누리 편집부');return r?`<a href="/reporter/${encodeURIComponent(r.slug)}/" class="byline-link">${name}</a>`:name}
function authorMeta(a){const r=assignedReporter(a);return r?`<a class="byline-link" href="/reporter/${encodeURIComponent(r.slug)}/">${escape(a.author||r.display_name)}</a>`:escape(a.author||'새벽누리 편집부')}
const issues=fs.readdirSync(path.join(base,'content/issues')).filter(f=>f.endsWith('.json')).map(f=>readJSON(path.join(base,'content/issues',f))).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
const noticesDir = path.join(base, 'content/notices');
const notices = fs.existsSync(noticesDir) ? fs.readdirSync(noticesDir)
  .filter(file => file.endsWith('.json'))
  .map(file => readJSON(path.join(noticesDir, file)))
  .filter(notice => notice.status === 'published' && /^[a-z0-9-]+$/.test(notice.slug || '') &&
    notice.title && notice.body && /^\d{4}-\d{2}-\d{2}$/.test(notice.date || ''))
  .sort((a, b) => b.date.localeCompare(a.date) || String(b.updated_at || '').localeCompare(String(a.updated_at || ''))) : [];
const noticeURL = notice => `/notices/${notice.slug}/`;
const recruitmentNotice = notices.find(notice => notice.slug === 'reporter-recruitment');
const noticePublisher = '새벽누리 편집국';
const demo=articles.some(x=>x.demo);
const footYear=new Date().getFullYear();
const icon=(name,size=20)=>{const attrs=`width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;const paths={search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',chevron:'<path d="m9 18 6-6-6-6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>',share:'<path d="M15 8 9 12l6 4"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',external:'<path d="M13 5h6v6M19 5l-9 9"/><path d="M18 14v5H5V6h6"/>',book:'<path d="M4 5c4-1 6 0 8 2 2-2 4-3 8-2v14c-4-1-6 0-8 2-2-2-4-3-8-2zM12 7v14"/>'};return `<svg ${attrs}>${paths[name]||paths.arrow}</svg>`};
function nav(current='all'){
  const item=k=>`<a class="nav-item ${current===k?'selected':''}" href="/category/${k}/">${cats[k]}</a>`;
  return `<nav class="main-nav" id="main-nav" aria-label="주요 메뉴"><div class="shell nav-inner"><div class="nav-items"><a class="nav-item ${current==='all'?'selected':''}" href="/">종합</a>${categoryKeys.map(item).join('')}<a class="nav-item ${current==='paper'?'selected':''}" href="/paper/">신문보기</a><a class="nav-item ${current==='reporters'?'selected':''}" href="/reporters/">기자 소개</a><a class="nav-item ${current==='about'?'selected':''}" href="/about/">새벽누리 소개</a><a class="nav-item ${current==='notices'?'selected':''}" href="/notices/"${current==='notices'?' aria-current="page"':''}>공지사항</a><a class="nav-item ${current==='support'?'selected':''}" href="/support/"${current==='support'?' aria-current="page"':''}>후원 안내</a><a class="nav-item" data-staff-nav hidden href="/api/members/staff/">기자실</a></div></div></nav>`;
}
function shell(content,{title='',current='all',description='',ogImage='',canonical='',isHome=false,jsonLd=null}={}){const name=escape(site.name||'새벽누리'),tt=title?`${escape(title)} | ${name}`:`${name} | 청소년들을 위한 언론`;const now=fmtDate(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()));const canonicalURL=site.site_url&&canonical?`<link rel="canonical" href="${escape(String(site.site_url).replace(/\/$/,'')+canonical)}">`:'';const socials=ogImage?`<meta property="og:image" content="${escape(site.site_url||'')}${escape(ogImage)}">`:'';
return `<!doctype html><html lang="ko"><head><link rel="icon" type="image/png" href="/assets/dawnuri-symbol.png">
<link rel="shortcut icon" href="/assets/dawnuri-symbol.png">
<link rel="apple-touch-icon" href="/assets/dawnuri-symbol.png"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#0F2747"><meta name="description" content="${escape(description||site.about||'청소년 독립 언론 새벽누리')}"><meta property="og:title" content="${tt}"><meta property="og:description" content="${escape(description||site.about)}">${socials}${canonicalURL}${jsonLd?`<script type="application/ld+json">${safeJSONLD(jsonLd)}</script>`:''}<link rel="stylesheet" href="/assets/style.css?v=${stylesheetVersion}"><title>${tt}</title><!-- Google Analytics -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-VL36JEE5QZ"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-VL36JEE5QZ');
</script></head><body><a class="skip" href="#main">본문 바로가기</a><div class="utility"><div class="shell utility-in"><span>청소년의 시선으로 세상을 기록하다</span><div class="utility-right"><span class="live-dot"></span><span>새벽누리 디지털 뉴스</span><span class="utility-sep">|</span><a href="/about/">신문사 소개</a><span class="utility-sep">|</span><a href="/members/login/" data-member-nav>후원회원</a>${/^https:\/\/[^<>"\s]+$/.test(String(site.reporter_portal_url||''))?`<span class="utility-sep">|</span><a href="${escape(site.reporter_portal_url)}" target="_blank" rel="noopener noreferrer" data-staff-login>기자실 로그인</a>`:''}</div></div></div><header class="masthead shell"><button class="icon-button hamburger" type="button" aria-label="전체 메뉴 열기" aria-expanded="false" data-menu>${icon('menu',24)}</button><a href="/" class="brand" aria-label="새벽누리 홈"><div class="brand-copy"><span class="brand-name">새벽누리</span><span class="brand-tag">${escape(site.tagline||'청소년들을 위한 언론, 새벽누리')}</span></div></a><div class="masthead-tools"><span class="masthead-motto">우리가 마주한 세상,<br>우리가 전하는 이야기</span><button class="search-trigger" type="button" aria-label="기사 검색" data-open-search>${icon('search',22)}</button></div></header>${nav(current)}${demo?`<div class="demo-banner"><div class="shell"><strong>사이트 시연판</strong> 현재 보이는 기사와 일러스트는 디자인 확인용 예시입니다. 정식 공개 전 실제 취재 원고와 사진으로 교체해 주세요.</div></div>`:''}<main id="main">${content}</main><footer class="footer"><div class="shell"><div class="footer-grid"><div><a class="footer-brand" href="/">새벽누리</a><p>${escape(site.tagline||'청소년들을 위한 언론, 새벽누리')}</p><p class="foot-desc">우리 곁의 이야기에서 세계의 뉴스까지, 청소년의 시선으로 기록합니다.</p></div><div class="footer-links"><h3>새벽누리</h3><a href="/about/">언론 소개</a><a href="/notices/">공지사항</a><a href="/reporters/">기자 소개</a><a href="/support/">후원 안내</a><a href="/search/">기사 검색</a><a href="/members/login/">후원회원</a><a href="/privacy/">개인정보처리방침</a><a href="https://dawnuri-pressroom.maskstage-festival-2026.workers.dev/" target="_blank" rel="noopener noreferrer" data-staff-login>기자실 로그인</a></div><div class="footer-links"><h3>기사 분야</h3>${categoryKeys.map(k=>`<a href="/category/${k}/">${cats[k]}</a>`).join('')}</div></div><div class="footer-lower"><div class="footer-cta footer-contact-card"><h3>새로운 시선, 더 넓은 이야기</h3><p>청소년의 목소리로 더 나은 언론을 만들어 갑니다.</p>${site.contact_email?`<a href="mailto:${escape(safeURL('mailto:'+site.contact_email).replace(/^mailto:/,''))}" class="light-link">제보·문의 보내기 ${icon('arrow',14)}</a>`:`<span class="contact-soon">제보 이메일은 준비 중입니다.</span>`}</div>${(() => {const raw=String(site.registration_number||'').replace(/[^0-9]/g,'');const kind=site.registration_type==='사업자등록번호'?'사업자등록번호':'고유번호';return raw.length===10?`<div class="footer-registration-info"><strong class="footer-registration-info-heading">단체정보</strong><span class="footer-registration-info-details"><span>단체명 : ${escape(site.name||'새벽누리')}</span><span>고유번호 : ${raw.slice(0,3)}-${raw.slice(3,5)}-${raw.slice(5)}</span></span></div>`:''})()}<div class="footer-lower-tagline"><span>청소년 언론 · DAWNURI NEWS</span><small class="footer-copyright">© <span data-seoul-year>${footYear}</span> ${name}. All rights reserved.</small></div></div></div></footer><div class="search-modal" id="search-modal" aria-hidden="true"><div class="search-backdrop" data-close-search></div><div class="search-dialog" role="dialog" aria-modal="true" aria-label="기사 검색"><div class="search-dialog-head"><strong>새벽누리 기사 검색</strong><button class="close-modal" data-close-search aria-label="닫기">×</button></div><form action="/search/" method="get"><label for="search-input">찾고 싶은 기사를 입력해 주세요</label><div class="search-input-wrap">${icon('search',20)}<input id="search-input" type="search" name="q" placeholder="검색어 입력" required><button type="submit">검색 ${icon('arrow',16)}</button></div></form><p>${categoryKeys.map(key => cats[key]).join(' · ')}</p></div></div><script>(()=>{const dateFormat=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long',timeZone:'Asia/Seoul'});const yearFormat=new Intl.DateTimeFormat('en-US',{year:'numeric',timeZone:'Asia/Seoul'});const update=()=>{const now=new Date();document.querySelectorAll('[data-seoul-today]').forEach(node=>node.textContent=dateFormat.format(now));document.querySelectorAll('[data-seoul-year]').forEach(node=>node.textContent=yearFormat.format(now));};update();setInterval(update,60000);})();</script><script defer src="/assets/main.js?v=${scriptVersion}"></script><script defer src="/assets/community-config.js?v=20261206-v2"></script><script defer src="/assets/article-community.js?v=20261206-v2"></script><link rel="stylesheet" href="/assets/members.css"><link rel="stylesheet" href="/assets/article-community.css?v=20261206-v2"><script defer src="/assets/members.js?v=${scriptVersion}"></script><script>(async function(){const entry=document.querySelector('[data-staff-nav]');if(!entry)return;entry.style.setProperty('display','none','important');try{const response=await fetch('/api/members/staff/session',{cache:'no-store'});if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))return;const session=await response.json();if(typeof session.staff!=='boolean')return;for(const link of document.querySelectorAll('[data-staff-login]')){link.href=session.staff?entry.href:'/staff/login/';link.target='_self';if(session.staff)link.textContent='기자실';}if(session.staff){entry.hidden=false;entry.style.removeProperty('display')}else{entry.hidden=true;entry.style.setProperty('display','none','important')}if(session.staff&&location.pathname==='/staff/login/')location.replace(entry.href);}catch{}})();</script></body></html>`}
function section(k, pickLabel = '') {
  return `<span class="eyebrow"><i></i>${escape(cats[k] || k)}${pickLabel ? `<small class="lead-pick-label">${escape(pickLabel)}</small>` : ''}</span>`;
}
function cover(a,cls=''){const pic=a.cover&&safeURL(a.cover)?img(a.cover,a.cover_alt||`${a.title}${a.demo?' - 시연용 표지 일러스트':' - 기사 대표 이미지'}`,'cover-image'):'';return `<div class="cover-wrap ${cls}">${pic||`<div class="cover-fallback" aria-hidden="true">${escape(cats[a.category])}</div>`}</div>`}
const hasArticleImage=a=>{const src=safeURL(a?.cover);return /^(https?:\/\/|\/(?!\/))/i.test(src)};
function articleCard(a,mode='tile'){return `<a class="news-card news-card--${mode}" href="${aURL(a)}">${mode!=='row-min'?cover(a):''}<div class="news-card-copy">${section(a.category)}<h3>${escape(a.title)}</h3>${mode!=='row-min'?`<p>${escape(a.summary)}</p>`:''}<div class="news-meta"><span>${escape(a.author||'새벽누리 편집부')}</span><span>${fmtDate(a.date)}</span></div></div></a>`}
function blockTitle(k,title,desc='',url=''){return `<div class="block-head"><div><span class="overline">${escape(k)}</span><h2>${escape(title)}</h2>${desc?`<p>${escape(desc)}</p>`:''}</div>${url?`<a class="more-link" href="${url}">더 보기 ${icon('arrow',16)}</a>`:''}</div>`}
const editorialArticles=articles.filter(a=>a.category!=='sports');
async function readEditorialViews(candidates) {
  const views = new Map();
  const api = process.env.DAWNURI_VIEWS_API_URL;
  if (!api || !site.site_url) return views;

  const origin = new URL(site.site_url).origin;
  const slugs = candidates.map(article => article.slug).filter(slug => /^[a-z0-9-]{1,120}$/i.test(slug));
  const deadline = AbortSignal.timeout(15_000);
  let next = 0;
  // Fetch totals concurrently under one deadline so the build can finish if the API stalls.
  await Promise.all(Array.from({ length: Math.min(slugs.length, 6) }, async () => {
    while (next < slugs.length && !deadline.aborted) {
      const slug = slugs[next++];
      try {
        const endpoint = new URL(`/api/articles/${encodeURIComponent(slug)}`, api);
        const response = await fetch(endpoint, { headers: { Origin: origin }, signal: deadline, redirect: 'error' });
        if (!response.ok) continue;
        const { views: total } = await response.json();
        if (Number.isSafeInteger(total) && total >= 0) views.set(slug, total);
      } catch {
        // The homepage can still use the articles with available data and the latest articles.
      }
    }
  }));
  if (views.size !== slugs.length) console.warn(`Read ${views.size} of ${slugs.length} editorial view totals.`);
  return views;
}

function selectEditorialPicks(candidates, views) {
  const publishedAt = article => articleInstant(article.published_at || article.date)?.getTime() ?? 0;
  const newest = [...candidates].sort((a, b) => publishedAt(b) - publishedAt(a));
  const popular = newest.filter(article => (views.get(article.slug) ?? 0) > 0)
    .sort((a, b) => views.get(b.slug) - views.get(a.slug))
    .slice(0, Math.min(2, Math.max(0, newest.length - 1)));
  const popularSlugs = new Set(popular.map(article => article.slug));
  const latest = newest.filter(article => !popularSlugs.has(article.slug));
  const maxPicks = hasArticleImage(popular[0] || latest[0]) ? 3 : 4;
  return [
    ...popular.map(article => ({ article, label: '많이 본 기사' })),
    ...latest.slice(0, maxPicks - popular.length).map(article => ({ article, label: '최신 기사' }))
  ];
}

function homeSideCard({ article, label }, index) {
  const withImage = hasArticleImage(article);
  return `<a class="side-top${withImage ? '' : ' side-top--text'}" href="${aURL(article)}">
    ${withImage ? cover(article) : ''}<span class="story-index">${String(index + 1).padStart(2, '0')}</span>
    ${section(article.category, label)}<h3>${escape(article.title)}</h3><p>${escape(article.summary)}</p>
  </a>`;
}

function homeTextCard({ article, label }, index) {
  const tag = index === 0 ? 'h1' : 'h3';
  return `<a class="lead-text-card${index === 0 ? ' lead-text-card--primary' : ''}" href="${aURL(article)}">
    <span class="lead-text-number">${String(index + 1).padStart(2, '0')}</span>
    ${section(article.category, label)}<${tag}>${escape(article.title)}</${tag}><p>${escape(article.summary)}</p>
    <span class="lead-text-meta">${fmtDate(article.date)} &nbsp;·&nbsp; ${escape(article.author || '새벽누리 편집부')}</span>
  </a>`;
}

function homeLead(picks) {
  if (!picks.length) return '';
  const [{ article: hero, label }, ...featured] = picks;
  const badge = `<span class="red-label">EDITOR'S PICK</span>`;
  if (!hasArticleImage(hero)) {
    return `<div class="lead-grid lead-grid--text"><section class="lead-text-section">
      <div class="lead-label lead-label--text"><span>${badge}<i>새벽누리가 전하는 오늘의 이야기</i></span></div>
      <div class="lead-text-list">${picks.map(homeTextCard).join('')}</div>
    </section></div>`;
  }
  return `<div class="lead-grid"><section class="lead-main">
    <div class="lead-label">${badge}<span>새벽누리가 전하는 오늘의 이야기</span></div>
    <a href="${aURL(hero)}" class="hero-article">${cover(hero, 'hero-cover')}<div class="hero-copy">
      ${section(hero.category, label)}<h1>${escape(hero.title)}</h1><p>${escape(hero.summary)}</p>
      <div class="hero-meta">${fmtDate(hero.date)} &nbsp;·&nbsp; ${escape(hero.author || '새벽누리 편집부')}</div>
    </div></a>
  </section><aside class="lead-aside"><div class="lead-label lead-label--side">주목할 기사</div>${featured.map(homeSideCard).join('')}</aside></div>`;
}
function dawnuriPaper() {
  return `<div class="about-paper">
  <div class="about-paper-brand">
    <img src="/assets/dawnuri-symbol.png" alt="" width="35" height="35">
    <div class="about-paper-head">새벽누리</div>
  </div>
  <div class="about-paper-rule"></div>
  <div class="about-paper-photo">
    <div class="about-paper-sun"></div>
    <div class="about-paper-horizon"></div>
  </div>
  <strong>오늘의 시선으로<br>내일을 기록합니다.</strong>
  <span>DAWNURI NEWS · YOUTH PRESS</span>
</div>`;
}
function home(picks){const latest=articles.slice(0,6),more=editorialArticles.slice(3,7),catSpot=['society','sports','local','education'].map(k=>{const arr=articles.filter(a=>a.category===k);if(!arr.length)return '';return `<section class="cat-strip">${blockTitle('SECTION / '+k.toUpperCase(),cats[k],'',`/category/${k}/`)}<div class="strip-list">${arr.map(a=>articleCard(a,'small')).join('')}</div></section>`}).join('');return shell(`<div class="shell home"><div class="dayline"><div><span class="dayline-bullet"></span>오늘의 새벽누리 <strong data-seoul-today>${nowText()}</strong></div><span>청소년이 기록하는 오늘의 뉴스</span></div>${homeLead(picks)}<div class="news-ticker"><span>NEWS DESK</span><p>사회와 지역, 청소년의 시선으로 세상을 바라봅니다.</p><a href="/about/">편집 방향 알아보기 ${icon('arrow',16)}</a></div><div class="content-grid"><section class="latest">${blockTitle('LATEST NEWS','최신 뉴스','새벽누리의 새로운 기록들을 만나보세요.','/search/')}<div class="latest-list">${latest.map((a,i)=>`<a class="latest-item" href="${aURL(a)}"><span class="latest-num">${String(i+1).padStart(2,'0')}</span><div class="latest-body">${section(a.category)}<h3>${escape(a.title)}</h3><p>${escape(a.summary)}</p><span class="latest-date">${fmtDate(a.date)}</span></div>${cover(a)}</a>`).join('')}</div></section>
<aside class="home-sidebar">
  <div class="home-sidebar-news">
    <div class="sidebar-title"><span>DAWNURI-NEWS</span><h3>새벽누리를 소개합니다</h3></div>
    <div class="about-snippet"><span class="about-snippet-label">ABOUT DAWNURI NEWS</span><p>${escape(site.about)}</p><a href="/about/">새벽누리 더 알아보기 ${icon('arrow',16)}</a></div>
    <div class="sidebar-title sidebar-title-second"><span>EDITORS' CHOICE</span><h3>함께 읽는 기사</h3></div>
    <div class="editor-picks">${more.slice(0,4).map((a,i)=>`<a href="${aURL(a)}"><span class="pick-number">${String(i+1).padStart(2,'0')}</span><div><small>${escape(cats[a.category])}</small><b>${escape(a.title)}</b></div></a>`).join('')}</div>
  </div>
  <a class="home-support-banner" href="/support/" aria-labelledby="home-support-title home-support-action">
    <div class="about-feature-orbit" aria-hidden="true"></div>
    <div class="home-support-copy">
      <h2 id="home-support-title">새벽누리를 후원해주세요!</h2>
      <p>청소년 기자들의 취재와 신문 발행을 이어갈 후원 계획을 살펴보세요.</p>
    </div>
    <div class="home-support-activities">
      <h3>새벽누리가 하는 일</h3>
      <ul>
        <li>청소년의 관점으로 취재합니다.</li>
        <li>학교와 지역 소식을 보도합니다.</li>
        <li>청소년의 목소리를 기사로 전합니다.</li>
      </ul>
    </div>
    <span class="home-support-action" id="home-support-action">후원 안내 보기</span>
  </a>
</aside></div><section class="archive-promo"><div class="archive-promo-copy"><span>ARCHIVE / PRINT EDITION</span><h2>한 장의 기록이<br>다음 세대의 이야기가 됩니다.</h2><p>새벽누리가 기록한 순간들을 신문 아카이브에서 만나보세요.</p><a href="/paper/">지난 신문 보기 ${icon('arrow',18)}</a></div>
<div class="paper-deco" aria-hidden="true">
  <span class="archive-paper-brand"><img src="/assets/dawnuri-symbol.png" alt="" width="28" height="28">새벽누리</span>
  <div class="archive-paper-photo">
    <span class="about-paper-sun"></span>
    <span class="about-paper-horizon"></span>
  </div>
  <b>청소년의 오늘을<br>기록합니다.</b>
  <i>NEWSPAPER ARCHIVE</i>
</div>
</section><div class="spotlight">${catSpot}</div>${homeNoticeDialog()}</div>`,{current:'all',canonical:'/',isHome:true,jsonLd:publisherGraph()})}
function nowText(){return new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long',timeZone:'Asia/Seoul'}).format(new Date())}
function articlePage(a){const related=articles.filter(x=>x.slug!==a.slug&&(x.category===a.category)).slice(0,3);if(related.length<3)related.push(...articles.filter(x=>x.slug!==a.slug&&!related.some(y=>y.slug===x.slug)).slice(0,3-related.length));return shell(`<div class="shell article-shell"><div class="breadcrumb"><a href="/">홈</a>${icon('chevron',13)}<a href="/category/${a.category}/">${escape(cats[a.category])}</a>${icon('chevron',13)}<span>기사 읽기</span></div><header class="article-title-area">${section(a.category)}<h1>${escape(a.title)}</h1><p class="article-deck">${escape(a.summary)}</p><div class="article-byline"><div><span class="author-avatar">SN</span><div><strong>${byline(a)}</strong><span>${articleDateDisplay(a)}</span><span data-community-views>조회수 —</span></div></div><button type="button" class="share-article" data-share data-share-title="${escape(a.title)}">${icon('share',17)} 공유하기</button></div>${a.demo?'<div class="article-demo-notice">시연용 기사입니다. 실제 취재를 통해 검증한 원고로 교체해 주세요.</div>':''}</header><div class="article-layout"><article class="article-main">${a.cover&&safeURL(a.cover)?cover(a,'article-cover'):''}${a.cover&&safeURL(a.cover)&&(a.cover_caption||a.cover_credit||a.demo)?`<p class="caption-img">${escape(a.cover_caption||(a.demo?'시연용 일러스트':''))}${a.cover_credit?` <span class="photo-credit">ⓒ ${escape(a.cover_credit)}</span>`:''}</p>`:''}<div class="article-prose">${markdown(a.body)}</div><div class="article-end"><span>ⓒ 새벽누리</span><button type="button" data-copy-link>기사 링크 복사 ${icon('share',15)}</button></div>${articleCommunity(a,assignedReporter(a),escape,safeURL)}<div class="back-news"><a href="/category/${a.category}/">${icon('arrow',16)} ${escape(cats[a.category])} 기사 더 보기</a></div></article><aside class="article-sidebar"><div class="article-sidebar-sticky"><div class="sidebar-title"><span>RELATED NEWS</span><h3>함께 읽으면 좋은 기사</h3></div>${related.map((x,i)=>`<a class="related-item" href="${aURL(x)}"><b>${String(i+1).padStart(2,'0')}</b><div>${section(x.category)}<h4>${escape(x.title)}</h4></div></a>`).join('')}<div class="related-about"><strong>새벽누리</strong><p>청소년의 시선으로<br>세상의 변화를 기록합니다.</p><a href="/about/">소개 보기 ${icon('arrow',14)}</a></div></div></aside></div></div>`,{title:a.title,current:a.category,description:a.summary,ogImage:a.cover,canonical:aURL(a),jsonLd:a.demo?null:articleSchema(a)})}
function categoryPage(k){const arr=articles.filter(x=>x.category===k);return shell(`<div class="shell listing-page"><div class="page-hero"><span>NEWS / ${k.toUpperCase()}</span><h1>${escape(cats[k])}</h1><p>${{society:'사회 현안을 사실과 다양한 관점으로 전합니다',politics:'정부와 국회, 지방의회의 결정이 우리 삶에 미치는 영향을 살펴봅니다',sports:'스포츠 현장의 열정을 기록합니다',culture:'문화와 예술의 새로운 시선을 소개합니다',world:'세계 곳곳의 주요 소식을 전합니다',local:'우리 곁의 지역 현장을 기록합니다',education:'교육과 청소년의 다양한 목소리를 전합니다',feature:'한 걸음 더 깊이 들여다보는 기획 이야기'}[k]}</p></div><div class="listing-toolbar"><b>${arr.length}개의 기사</b><span>최신순</span></div><div class="listing-grid">${arr.map(a=>articleCard(a,'tile')).join('')||'<p class="empty-state">아직 등록된 기사가 없습니다.</p>'}</div></div>`,{title:`${cats[k]} 뉴스`,current:k})}
function searchPage(){const searchable=articles.map(a=>({title:a.title,summary:a.summary,category:a.category,author:a.author,date:a.date,href:aURL(a),cover:a.cover}));return shell(`<div class="shell listing-page"><div class="page-hero"><span>SEARCH / ARCHIVE</span><h1>기사 검색</h1><p>새벽누리의 기사를 찾아보세요.</p></div><form class="full-search" id="full-search"><label class="sr-only" for="query">검색어</label>${icon('search',20)}<input id="query" name="q" type="search" placeholder="궁금한 주제를 입력하세요" autocomplete="off"><button>검색</button></form><div class="search-filters"><button class="filter-button active" data-category="all">전체</button>${Object.keys(cats).filter(k=>k!=='all').map(k=>`<button class="filter-button" data-category="${k}">${cats[k]}</button>`).join('')}</div><div id="search-count" class="listing-toolbar"><b>모든 기사</b></div><div id="search-results" class="listing-grid"></div><script id="search-data" type="application/json">${JSON.stringify(searchable).replace(/</g,'\\u003c')}</script></div>`,{title:'기사 검색'})}
function paperPage(){return shell(`<div class="shell listing-page"><div class="page-hero"><span>ARCHIVE / PRINT EDITION</span><h1>신문 아카이브</h1><p>종이 위에 남겨 온 새벽누리의 기록을 모았습니다.</p></div><div id="member-archive-status" role="status"></div><div class="issue-grid" id="member-issue-grid"></div></div>`,{title:'신문 아카이브',current:'paper'})}
function supportPage() {
  return shell(`<div class="support-page">
  <div class="shell about-feature-shell">
    <section class="about-feature" aria-labelledby="support-title">
      <div class="about-feature-orbit" aria-hidden="true"></div>
      <div class="about-feature-copy">
        <span class="about-feature-kicker">SUPPORT / DAWNURI NEWS</span>
        <h1 id="support-title">새벽누리 후원 안내</h1>
        <p>청소년 기자들이 취재한 학교와 지역의 이야기가<br>
        매달 새벽누리 신문으로 독자를 만날 수 있도록 함께해 주세요.</p>
      </div>
      <div class="about-feature-art" aria-hidden="true">${dawnuriPaper()}</div>
      <div class="about-feature-actions support-intro-actions">
        <a class="about-feature-cta" href="#support-status">후원회원 안내 보기 ${icon('arrow',19)}</a>
        <a class="about-feature-link" href="/about/">새벽누리 소개 ${icon('chevron',16)}</a>
      </div>
    </section><div id="support-status" class="support-member-guide" role="region" aria-labelledby="support-status-title"><h2 id="support-status-title" style="color:white;margin:0 0 18px;text-align:left">후원회원 안내</h2><p style="color:#e3f3f7;margin:0 0 24px"><strong>첫 신문은 현재 발간을 준비 중입니다.</strong><br>지금 후원해 주신 분께는 첫 신문이 발간된 뒤 지면을 보내드립니다.</p><ol style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px;padding:0;margin:0 0 var(--support-guide-gap);list-style:none"><li style="border-top:1px solid #91c2cf;padding-top:12px;color:#e3f3f7"><strong style="display:block;color:#a5e8ef">1. 가입 신청</strong>후원회원 가입 양식을 작성해 주세요.</li><li style="border-top:1px solid #91c2cf;padding-top:12px;color:#e3f3f7"><strong style="display:block;color:#a5e8ef">2. 후원금 송금</strong>신청을 마치면 송금 안내가 열려요.</li><li style="border-top:1px solid #91c2cf;padding-top:12px;color:#e3f3f7"><strong style="display:block;color:#a5e8ef">3. 로그인</strong>가입할 때 정한 비밀번호로 로그인하세요. 입금 확인 후 지면을 열람할 수 있어요.</li></ol><div style="display:flex;flex-wrap:wrap;gap:12px"><a class="about-feature-cta" style="background:#e4f5f8;color:#102744" href="/members/signup/">후원회원 가입 →</a><a class="about-feature-cta" style="color:white" href="/members/login/">후원회원 →</a></div></div></div><style>
.support-page .about-feature-shell{--support-guide-gap:clamp(24px,3vw,36px);--support-inset:6.2%;background:radial-gradient(ellipse at 88% 46%,#60cfdc26,transparent 48%),linear-gradient(112deg,#102747 2%,#11476a 62%,#1b7594 100%);background-clip:content-box}
.support-page .about-feature{background:transparent;grid-template-areas:"copy art" "actions art";grid-template-rows:1fr auto;row-gap:0;align-items:end;padding-inline:var(--support-inset);padding-bottom:calc(var(--support-guide-gap) / 2)}
.support-page .about-feature::after{content:none}
.support-page .about-feature-copy{grid-area:copy;align-self:end}
.support-page .about-feature-art{grid-area:art;align-self:center}
.support-page .support-intro-actions{grid-area:actions;align-self:end;margin-top:34px}
.support-page .support-member-guide{padding:calc(var(--support-guide-gap) / 2) var(--support-inset) clamp(28px,4vw,52px)}
.support-member-guide .about-feature-cta{display:inline-flex;align-items:center;justify-content:center}
.support-page .support-deposit-section{padding-top:28px}
@media(max-width:900px){.support-page .about-feature-shell{--support-inset:5%}}
@media(max-width:660px){
  .support-page .about-feature-shell{--support-inset:28px;--support-guide-gap:24px}
  .support-page .about-feature{display:flex;flex-direction:column;align-items:stretch;gap:28px;min-height:0}
  .support-page .about-feature-copy,.support-page .about-feature-art,.support-page .support-intro-actions{align-self:stretch}
  .support-page .about-feature-art{min-height:0}
  .support-page .about-feature-art .about-paper{transform:rotate(6deg)}
  .support-page .support-intro-actions{margin-top:0}
}
@media(max-width:360px){.support-page .about-feature-shell{--support-inset:18px}}
</style><section class="shell about-body support-deposit-section" aria-label="입금 안내"><div class="about-body-content">
      <p>접수는 이 안내를 게시하는 즉시 시작하며, 모금 상황에 따라 조기 마감될 수 있습니다.</p>
    </div>
  </section>
  <section class="shell" aria-labelledby="support-plan-title">
    <header class="about-body support-section-heading">
      <h2 id="support-plan-title">후원금 사용처</h2>
      <p>보내주신 후원금은 새벽누리 신문의 편집·인쇄·배포에 사용합니다.</p>
    </header>
    <div class="values">
      <div>
        <h3>편집과 디자인</h3>
        <p>기사를 교정하고 읽기 쉬운 지면으로 편집합니다.</p>
      </div>
      <div>
        <h3>인쇄와 지면 제작</h3>
        <p>신문을 인쇄하고 디지털 지면을 제작합니다.</p>
      </div>
      <div>
        <h3>신문 배포</h3>
        <p>발행한 신문을 독자에게 전달하는 데 사용합니다.</p>
      </div>
    </div>
  </section>
  <section class="shell about-reporters-teaser" aria-labelledby="support-member-title">
    <div>
      <h2 id="support-member-title">후원회원 전용 PDF 지면</h2>
      <p>후원회원이 PDF 지면을 열람할 수 있는 공간을 준비하고 있습니다. 열람이 시작되면 이용 방법을 이곳에서 안내하겠습니다.</p>
    </div>
    <a href="/paper/">공개 신문 아카이브 보기 ${icon('arrow',16)}</a>
  </section>
  <section class="shell about-contact" aria-labelledby="support-contact-title">
    <div><h2 id="support-contact-title">후원 문의</h2></div>
    <div>
      <p>입금 확인이나 후원금 사용 내역에 대해 문의할 수 있습니다.</p>
      ${site.contact_email ? `<a href="mailto:${escape(site.contact_email)}">${icon('mail',18)} ${escape(site.contact_email)}</a>` : '<a href="/about/">새벽누리 공식 연락처 보기</a>'}
    </div>
  </section>
</div>`, { title: '후원 안내', current: 'support', description: '새벽누리 후원 계좌, 월간 신문 제작을 위한 후원금 사용처와 문의 방법을 안내합니다.', canonical: '/support/' });
}
function aboutPage(){return shell(`<div class="shell about-feature-shell"><section class="about-feature" aria-labelledby="about-feature-title"><div class="about-feature-orbit" aria-hidden="true"></div><div class="about-feature-copy"><span class="about-feature-kicker">ABOUT / DAWNURI NEWS</span><h1 id="about-feature-title">청소년의 시선이<br>세상의 이야기가 됩니다.</h1><p>우리가 살아가는 학교와 지역, 그 안의 작은 목소리까지.<br>새벽누리는 청소년의 눈으로 오늘을 기록합니다.</p><div class="about-feature-actions"><a class="about-feature-cta" href="#about-story">새벽누리 알아보기 ${icon('arrow',19)}</a><a class="about-feature-link" href="/paper/">지난 신문 보기 ${icon('chevron',16)}</a></div></div><div class="about-feature-art" aria-label="새벽누리 신문을 표현한 디자인 일러스트">${dawnuriPaper()}</div></section></div><div class="shell about-body" id="about-story"><div class="about-kicker">WHO WE ARE</div><div class="about-body-content"><h2>우리의 시선이 뉴스의 시작이 됩니다.</h2><p>${escape(site.about)}</p><p>새벽누리는 학교 현장의 소식부터 지역과 문화, 사회적 이슈까지 다양한 이야기를 담아내고자 합니다. 취재 현장에서 사실을 확인하고, 서로 다른 목소리에 귀를 기울이는 언론을 지향합니다.</p></div></div><div class="shell values"><div><span>01 / TRUTH</span><h3>사실 확인</h3><p>확인된 사실과 출처에 기반해 보도합니다.</p></div><div><span>02 / BALANCE</span><h3>균형과 존중</h3><p>다양한 관점을 존중하고 편견 없는 표현을 추구합니다.</p></div><div><span>03 / YOUTH</span><h3>청소년의 관점</h3><p>청소년의 경험과 목소리가 보도의 출발점입니다.</p></div></div><section class="shell identity-section" aria-labelledby="identity-title"><div class="identity-intro"><span>OFFICIAL IDENTITY</span><h2 id="identity-title">새벽누리의 이름과 상징</h2><p>떠오르는 빛을 형상화한 공식 로고를 사용합니다. 익숙한 우리의 이름을 중심에 두고, 청소년의 관점과 새로운 시작을 담아냈습니다.</p></div><div class="identity-card"><img src="/assets/dawnuri-official-horizontal.png" alt="새벽누리 공식 가로형 로고: 일출 심벌과 새벽누리 제호, 청소년들을 위한 언론 새벽누리라는 표기" loading="lazy"></div></section>${aboutLinks()}<div class="shell about-contact"><div><span>CONTACT</span><h2>새로운 이야기를 기다립니다.</h2></div><div><p>취재 제보와 협력 문의는 새벽누리의 공식 채널을 통해 받습니다.</p>${site.contact_email?`<a href="mailto:${escape(site.contact_email)}">${icon('mail',18)} ${escape(site.contact_email)}</a>`:`<span class="pending-contact">공식 이메일을 준비하고 있어요.</span>`}<small>※ 개인정보나 민감한 제보 내용은 공개 게시판에 적지 마세요.</small></div></div>`,{title:'새벽누리 소개',current:'about'})}
function reporterIndex(){const cards=reporters.map(r=>{const count=articles.filter(a=>assignedReporter(a)?.slug===r.slug).length;return `<a class="reporter-card" href="/reporter/${encodeURIComponent(r.slug)}/"><div class="reporter-photo">${r.photo&&safeURL(r.photo)?img(r.photo,r.display_name+' 기자 프로필 사진'): `<span aria-hidden="true">${escape(String(r.display_name).slice(0,1))}</span>`}</div><div class="reporter-card-body"><span class="reporter-role">${escape(reporterRole(r.role))}</span><h2>${escape(r.display_name)}</h2>${r.beat?`<p class="reporter-beat">${escape(r.beat)}</p>`:''}<p>${escape(r.bio||'새벽누리 기자')}</p><span class="reporter-count">발행 기사 ${count}건 ${icon('arrow',14)}</span></div></a>`}).join('');return shell(`<div class="shell listing-page reporters-page"><div class="page-hero"><span>PEOPLE / DAWNURI</span><h1>새벽누리 기자 소개</h1><p>새벽누리의 소식을 취재하고 기록하는 사람들입니다.</p></div>${reporters.length?`<div class="reporter-grid">${cards}</div>`:'<div class="reporter-empty"><h2>공개된 기자 소개를 준비하고 있습니다.</h2><p>기자 프로필은 본인의 공개 동의를 받은 후 등록합니다. 계정 정보와 개인 연락처는 게시하지 않습니다.</p></div>'}</div>`,{title:'기자 소개',current:'reporters'})}
function reporterPage(r){const list=articles.filter(a=>assignedReporter(a)?.slug===r.slug);return shell(`<div class="shell listing-page reporter-detail"><div class="breadcrumb"><a href="/">홈</a>${icon('chevron',13)}<a href="/reporters/">기자 소개</a></div><div class="reporter-profile"><div class="reporter-photo reporter-photo-large">${r.photo&&safeURL(r.photo)?img(r.photo,r.display_name+' 기자 프로필 사진'): `<span aria-hidden="true">${escape(String(r.display_name).slice(0,1))}</span>`}</div><div><span class="reporter-role">${escape(reporterRole(r.role))}</span><h1>${escape(r.display_name)}</h1>${r.beat?`<p class="reporter-beat">담당 분야: ${escape(r.beat)}</p>`:''}<p class="reporter-bio">${escape(r.bio||'새벽누리 기자')}</p></div></div><div class="listing-toolbar"><b>${escape(r.display_name)}의 발행 기사 ${list.length}건</b></div><div class="listing-grid">${list.map(a=>articleCard(a,'tile')).join('')||'<p class="empty-state">아직 발행한 기사가 없습니다.</p>'}</div></div>`,{title:r.display_name+' 기자',current:'reporters',description:r.bio||'새벽누리 기자 소개'})}
function aboutLinks() {
  const teaser = ({ id, label, title, summary, href, action }) => `<section class="about-reporters-teaser" aria-labelledby="${id}">
    <span class="eyebrow">${label}</span>
    <div><h2 id="${id}">${escape(title)}</h2><p>${escape(summary)}</p></div>
    <a href="${escape(href)}">${action} ${icon('arrow', 16)}</a>
  </section>`;
  return `<div class="shell about-links">
    ${teaser({ id: 'about-reporters-title', label: 'OUR REPORTERS', title: '이야기를 기록하는 사람들',
      summary: '새벽누리를 만들어가는 기자들을 만나보세요. 공개에 동의한 기자의 프로필과 기사만 소개합니다.',
      href: '/reporters/', action: '기자 소개 보기' })}
    ${recruitmentNotice ? teaser({ id: 'about-recruitment-title', label: 'RECRUITMENT', title: recruitmentNotice.title,
      summary: recruitmentNotice.summary, href: noticeURL(recruitmentNotice), action: '기자 모집 안내' }) : ''}
    ${teaser({ id: 'about-support-title', label: 'SUPPORT', title: '새벽누리 후원 안내',
      summary: '청소년 기자들의 취재와 신문 발행을 이어가기 위한 후원 계획과 준비 상황을 안내합니다.',
      href: '/support/', action: '후원 안내 보기' })}
  </div>`;
}

function noticeIndex() {
  const ordered = [...notices].sort((a, b) => Number(b.important === true) - Number(a.important === true));
  const items = ordered.map(notice => {
    const important = notice.important === true;
    return `<li><a class="notice-link${important ? ' notice-link--important' : ''}" href="${noticeURL(notice)}">
      <span class="notice-kind${important ? ' notice-priority' : ''}">${important ? '중요' : '공지'}</span>
      <h2>${escape(notice.title)}</h2>
      <span class="notice-writer">${noticePublisher}</span>
      <time datetime="${notice.date}">${fmtDate(notice.date)}</time>
    </a></li>`;
  }).join('');
  return shell(`<div class="shell listing-page notices-page">
    <header class="notice-board-heading"><h1>공지사항</h1><p>새벽누리의 운영 소식과 기자 모집 안내를 전합니다.</p></header>
    ${items ? `<div class="notice-board">
      <div class="notice-board-labels" aria-hidden="true"><span>구분</span><span>제목</span><span>작성자</span><span>작성일</span></div>
      <ul class="notice-list">${items}</ul>
    </div>` : '<p class="empty-state">아직 등록된 공지사항이 없습니다.</p>'}
  </div>`, { title: '공지사항', current: 'notices', canonical: '/notices/' });
}

function noticePage(notice) {
  return shell(`<article class="shell listing-page notices-page">
    <nav class="breadcrumb notice-breadcrumb" aria-label="현재 위치"><a href="/notices/">공지사항</a>${icon('chevron', 13)}<span aria-current="page">공지 상세</span></nav>
    <div class="notice-post">
      <header class="notice-post-heading">
        ${notice.important === true ? '<span class="notice-priority">중요 공지</span>' : ''}
        <h1>${escape(notice.title)}</h1>
        <div class="notice-byline">
          <img src="/assets/dawnuri-symbol.png" width="42" height="42" alt="">
          <div><strong>${noticePublisher}</strong><time datetime="${notice.date}">${fmtDate(notice.date)}</time></div>
        </div>
      </header>
      <div class="article-prose notice-prose">${markdown(notice.body)}</div>
    </div>
    <div class="notice-post-actions"><a href="/notices/">${icon('arrow', 16)} 목록으로</a></div>
  </article>`, { title: notice.title, current: 'notices', description: notice.summary, canonical: noticeURL(notice) });
}

function homeNoticeDialog() {
  const notice = notices.find(item => item.important === true);
  if (!notice) return '';
  const version = createHash('sha256').update(JSON.stringify(notice)).digest('hex').slice(0, 16);
  return `<dialog class="home-notice" data-notice-version="${version}" aria-labelledby="home-notice-title"${notice.summary ? ' aria-describedby="home-notice-summary"' : ''}>
    <span class="notice-priority">중요 공지</span>
    <h2 id="home-notice-title">${escape(notice.title)}</h2>
    ${notice.summary ? `<p id="home-notice-summary">${escape(notice.summary)}</p>` : ''}
    <div class="home-notice-actions">
      <a href="${noticeURL(notice)}" data-notice-link>공지 읽기 ${icon('arrow', 16)}</a>
      <form method="dialog"><button type="submit" autofocus>닫기</button></form>
    </div>
  </dialog>`;
}

function notfound(){return shell(`<div class="shell missing"><span>404 / PAGE NOT FOUND</span><h1>요청한 페이지를<br>찾지 못했어요.</h1><p>주소를 확인하거나 새벽누리 메인으로 돌아가 주세요.</p><a href="/">홈으로 돌아가기 ${icon('arrow',16)}</a></div>`,{title:'페이지를 찾을 수 없습니다'})}
function writePage(url,html){const dirname=path.join(out,url);fs.mkdirSync(dirname,{recursive:true});fs.writeFileSync(path.join(dirname,'index.html'),html)}
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});fs.cpSync(path.join(base,'public'),out,{recursive:true});
writePage('staff/login',shell('<section class="member-panel"><h1>기자실 로그인</h1><p>기존 기자 계정으로 로그인해 주세요.</p><form action="/api/members/staff/login" method="post"><label>아이디<input name="username" autocomplete="username" maxlength="24" required></label><label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label><button type="submit">로그인</button></form></section>',{title:'기자실 로그인',current:'member'}));
for(const [slug,title,body] of memberPages)writePage('members/'+slug,shell(`<section class="member-panel"><h1>${title}</h1><p id="member-message" role="status"></p>${body}</section>`,{title,current:'member'}));
const editorialViews = await readEditorialViews(editorialArticles);
writePage('', home(selectEditorialPicks(editorialArticles, editorialViews)));
for (const article of articles) writePage(`article/${encodeURIComponent(article.slug)}`, articlePage(article));
for (const key of categoryKeys) writePage(`category/${key}`, categoryPage(key));
writePage('search', searchPage());
writePage('paper', paperPage());
writePage('support', supportPage());
writePage('about', aboutPage());
writePage('notices', noticeIndex());
for (const notice of notices) writePage(`notices/${notice.slug}`, noticePage(notice));
writePage('reporters', reporterIndex());
for (const reporter of reporters) writePage(`reporter/${encodeURIComponent(reporter.slug)}`, reporterPage(reporter));
writePage('404', notfound());
fs.copyFileSync(path.join(out, '404', 'index.html'), path.join(out, '404.html'));
const siteBase=String(site.site_url||'').replace(/\/$/,'');
const links = [
  { url: '/', pri: '1.0' },
  ...articles.map(a => ({ url: aURL(a), pri: '.7' })),
  ...categoryKeys.map(key => ({ url: `/category/${key}/`, pri: '.8' })),
  ...['paper', 'support', 'about', 'notices', 'reporters', 'privacy'].map(slug => ({ url: `/${slug}/`, pri: '.6' })),
  ...notices.map(notice => ({ url: noticeURL(notice), pri: '.5' })),
  ...reporters.map(r => ({ url: `/reporter/${encodeURIComponent(r.slug)}/`, pri: '.4' }))
];
if(siteBase){
  fs.writeFileSync(path.join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${links.map(x=>`<url><loc>${escape(siteBase+x.url)}</loc><priority>${x.pri}</priority></url>`).join('')}</urlset>`);
  const newsCutoff=Date.now()-48*60*60*1000;
  const newsArticles=articles.filter(a=>!a.demo).map(a=>({article:a,date:articleInstant(a.published_at||a.date)})).filter(x=>x.date&&x.date.getTime()<=Date.now()&&x.date.getTime()>=newsCutoff).sort((a,b)=>b.date-a.date).slice(0,1000);
  const newsXML=`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${newsArticles.map(({article:a,date})=>`<url><loc>${escape(siteBase+aURL(a))}</loc><news:news><news:publication><news:name>새벽누리</news:name><news:language>ko</news:language></news:publication><news:publication_date>${date.toISOString()}</news:publication_date><news:title>${escape(a.title)}</news:title></news:news></url>`).join('')}</urlset>`;
  fs.writeFileSync(path.join(out,'news-sitemap.xml'),newsXML);
  const robotsPath=path.join(out,'robots.txt');const existingRobots=fs.existsSync(robotsPath)?fs.readFileSync(robotsPath,'utf8').trim(): 'User-agent: *\nAllow: /';const robotsLines=existingRobots.split(/\r?\n/);for(const sitemapURL of [`Sitemap: ${siteBase}/sitemap.xml`,`Sitemap: ${siteBase}/news-sitemap.xml`])if(!robotsLines.some(line=>line.trim().toLowerCase()===sitemapURL.toLowerCase()))robotsLines.push(sitemapURL);fs.writeFileSync(robotsPath,robotsLines.join('\n')+'\n');
}
console.log(`Built ${articles.length} published articles, ${issues.length} paper issues and category pages into dist/`);




