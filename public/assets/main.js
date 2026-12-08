(() => {
  const homePickNode=document.getElementById('home-pick-data');
  if(homePickNode){
    let items=[];
    try{items=JSON.parse(homePickNode.textContent||'[]').filter(article=>article.category!=='sports')}catch{}
    if(items.length){
      const shuffle=values=>{const copy=[...values];for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]]}return copy};
      document.querySelectorAll('.cat-strip .strip-list').forEach(list=>{const cards=shuffle(Array.from(list.children));cards.forEach((card,index)=>{if(index>=3){card.remove();return}list.append(card);if(!card.querySelector('.cover-wrap .cover-image')){card.querySelector('.cover-wrap')?.remove();const copy=card.querySelector('.news-card-copy');const title=copy?.querySelector('h3');if(copy&&title){copy.replaceChildren(title);card.style.display='block'}}})});
      const chosen=shuffle(items)[0];
      const categories={society:'사회',economy:'경제',sports:'스포츠',culture:'문화',world:'국제',local:'지역',education:'교육·청소년',feature:'기획'};
      const categoryNode=article=>{const el=document.createElement('span');el.className='eyebrow';const dot=document.createElement('i');dot.setAttribute('aria-hidden','true');el.append(dot,document.createTextNode(categories[article.category]||article.category||''));return el};
      const hasCover=article=>{const src=String(article.cover||'');return !!(src&&/^(https?:\/\/|\/(?!\/))/i.test(src)&&!/[<>"']/.test(src))};
      const coverNode=(article,className='')=>{if(!hasCover(article))return null;const wrap=document.createElement('div');wrap.className=`cover-wrap ${className}`.trim();const img=document.createElement('img');img.className='cover-image';img.src=String(article.cover);img.alt=article.cover_alt||`${article.title}${article.demo?' - 시연용 표지 일러스트':' - 기사 대표 이미지'}`;img.loading='lazy';wrap.append(img);return wrap};
      const leadLabel=(side=false,count='')=>{const label=document.createElement('div');label.className=side?'lead-label lead-label--side':'lead-label';if(side){label.append(document.createTextNode('주목할 기사 '));const total=document.createElement('span');total.textContent=count;label.append(total)}else{const badge=document.createElement('span');badge.className='red-label';badge.textContent="EDITOR'S PICK";label.append(badge,document.createTextNode('새벽누리가 전하는 오늘의 이야기'))}return label};
      const articleLink=article=>{const link=document.createElement('a');link.href=`/article/${encodeURIComponent(article.slug)}/`;return link};
      const appendStory=(link,article,{titleTag='h3',metaClass='',withMeta=false}={})=>{link.append(categoryNode(article));const title=document.createElement(titleTag);title.textContent=article.title||'';link.append(title);const summary=document.createElement('p');summary.textContent=article.summary||'';link.append(summary);if(withMeta){const meta=document.createElement('span');meta.className=metaClass;meta.textContent=`${article.dateLabel||''} · ${article.author||'새벽누리 편집부'}`;link.append(meta)}};
      const leadGrid=document.querySelector('.lead-grid');
      if(leadGrid&&hasCover(chosen)){
        leadGrid.className='lead-grid';
        const main=document.createElement('section');main.className='lead-main';main.append(leadLabel());
        const hero=articleLink(chosen);hero.className='hero-article';hero.append(coverNode(chosen,'hero-cover'));
        const copy=document.createElement('div');copy.className='hero-copy';appendStory(copy,chosen,{titleTag:'h1'});const meta=document.createElement('div');meta.className='hero-meta';meta.textContent=`${chosen.dateLabel||''} · ${chosen.author||'새벽누리 편집부'}`;copy.append(meta);hero.append(copy);main.append(hero);
        const sideArticles=shuffle(items.filter(article=>article.slug!==chosen.slug)).slice(0,2);
        const aside=document.createElement('aside');aside.className='lead-aside';aside.append(leadLabel(true,`01 / ${String(sideArticles.length).padStart(2,'0')}`));
        sideArticles.forEach((article,index)=>{const link=articleLink(article);link.className=`side-top${hasCover(article)?'':' side-top--text'}`;const image=coverNode(article);if(image)link.append(image);const number=document.createElement('span');number.className='story-index';number.textContent=String(index+1).padStart(2,'0');link.append(number);appendStory(link,article);aside.append(link)});
        leadGrid.replaceChildren(main,aside);
      }else if(leadGrid){
        const picks=[chosen,...shuffle(items.filter(article=>article.slug!==chosen.slug)).slice(0,3)];
        leadGrid.className='lead-grid lead-grid--text';
        const section=document.createElement('section');section.className='lead-text-section';
        const label=document.createElement('div');label.className='lead-label lead-label--text';const left=document.createElement('span');const badge=document.createElement('b');badge.className='red-label';badge.textContent="EDITOR'S PICK";const description=document.createElement('i');description.textContent='새벽누리가 전하는 오늘의 이야기';left.append(badge,description);const count=document.createElement('strong');count.textContent=`01 / ${String(picks.length).padStart(2,'0')}`;label.append(left,count);
        const list=document.createElement('div');list.className='lead-text-list';
        picks.forEach((article,index)=>{const link=articleLink(article);link.className=`lead-text-card${index===0?' lead-text-card--primary':''}`;const number=document.createElement('span');number.className='lead-text-number';number.textContent=String(index+1).padStart(2,'0');link.append(number);appendStory(link,article,{titleTag:index===0?'h1':'h3',metaClass:'lead-text-meta',withMeta:true});list.append(link)});
        section.append(label,list);leadGrid.replaceChildren(section);
      }
    }
  }
  const menu=document.querySelector('[data-menu]'),nav=document.querySelector('#main-nav');
  if(menu&&nav)menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
  const modal=document.getElementById('search-modal');let prevFocus;
  function toggle(show){if(!modal)return;modal.classList.toggle('show',show);modal.setAttribute('aria-hidden',String(!show));document.body.style.overflow=show?'hidden':'';if(show){prevFocus=document.activeElement;setTimeout(()=>modal.querySelector('input')?.focus(),50)}else prevFocus?.focus?.()}
  document.querySelectorAll('[data-open-search]').forEach(el=>el.addEventListener('click',()=>toggle(true)));
  document.querySelectorAll('[data-close-search]').forEach(el=>el.addEventListener('click',()=>toggle(false)));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
  document.querySelectorAll('[data-copy-link], [data-share]').forEach(b=>b.addEventListener('click',async()=>{const url=location.href;try{if(b.matches('[data-share]')&&navigator.share){await navigator.share({title:b.dataset.shareTitle||document.title,url});return}await navigator.clipboard.writeText(url);const before=b.innerHTML;b.textContent='링크 복사 완료';setTimeout(()=>b.innerHTML=before,1500)}catch{}}));
  const dataNode=document.getElementById('search-data');if(dataNode){const news=JSON.parse(dataNode.textContent);const results=document.getElementById('search-results'),count=document.getElementById('search-count'),query=document.getElementById('query'),form=document.getElementById('full-search');const params=new URLSearchParams(location.search);query.value=params.get('q')||'';let current='all';const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const labels={school:'학교',local:'지역',society:'사회',culture:'문화',feature:'기획',economy:'경제',sports:'스포츠',world:'국제',education:'교육·청소년'};
    function draw(){const q=query.value.trim().toLocaleLowerCase('ko-KR');const filtered=news.filter(x=>(current==='all'||x.category===current)&&[x.title,x.summary,x.author,labels[x.category]].join(' ').toLocaleLowerCase('ko-KR').includes(q));count.innerHTML=`<b>${q?`‘${esc(query.value.trim())}’ 검색 결과`:'전체 기사'} · ${filtered.length}건</b><span>최신순</span>`;results.innerHTML=filtered.length?filtered.map(x=>`<a class="news-card news-card--tile" href="${encodeURI(x.href)}"><div class="cover-wrap">${x.cover?`<img class="cover-image" src="${esc(x.cover)}" alt="시연용 일러스트" loading="lazy">`:''}</div><div class="news-card-copy"><span class="eyebrow"><i></i>${esc(labels[x.category])}</span><h3>${esc(x.title)}</h3><p>${esc(x.summary)}</p><div class="news-meta">${esc(x.author)} · ${esc(x.date)}</div></div></a>`).join(''):'<p class="empty-state">검색 결과가 없습니다. 다른 검색어로 다시 찾아보세요.</p>'}
    form.addEventListener('submit',e=>{e.preventDefault();history.replaceState(null,'','/search/'+(query.value.trim()?`?q=${encodeURIComponent(query.value.trim())}`:''));draw()});document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{current=b.dataset.category;document.querySelectorAll('[data-category]').forEach(x=>x.classList.toggle('active',x===b));draw()}));draw();
  }
})();

/* 새벽누리 하단 푸터: 분야, 기자실, 안내 링크와 단체 정보 */
(() => {
  const footer=document.querySelector('.footer');
  const grid=footer?.querySelector('.footer-grid');
  if(!footer||!grid||footer.querySelector('.footer-category-nav'))return;
  const groups=Array.from(grid.querySelectorAll(':scope > .footer-links'));
  const pages=groups[0];
  const categories=groups.find(group=>group.querySelector('h3')?.textContent.trim()==='기사 분야')||groups[1];
  const categoryLinks=Array.from(categories?.querySelectorAll('a')||[]).map(a=>a.cloneNode(true));
  const pageLinks=Array.from(pages?.querySelectorAll('a')||[]).filter(a=>a.textContent.trim()!=='기사 제보').map(a=>a.cloneNode(true));
  const categoryNav=document.createElement('nav');
  categoryNav.className='footer-category-nav';
  categoryNav.setAttribute('aria-label','기사 분야 바로가기');
  categoryLinks.forEach(link=>categoryNav.append(link));
  const account=document.createElement('div');
  account.className='footer-account-row';
  account.setAttribute('aria-label','기자실 계정');
  const pressroom=grid.querySelector('.footer-pressroom');
  const login=pressroom?.querySelector('a');
  if(login)account.append(login.cloneNode(true));
  const utility=document.createElement('nav');
  utility.className='footer-utility-nav';
  utility.setAttribute('aria-label','새벽누리 안내');
  pageLinks.forEach(link=>utility.append(link));
  groups.forEach(group=>group.remove());
  pressroom?.remove();
  const footerNavLayout=document.createElement('div');
  footerNavLayout.className='footer-nav-layout';
  footerNavLayout.append(categoryNav);
  if(account.childElementCount)footerNavLayout.append(account);
  footerNavLayout.append(utility);
  grid.insertAdjacentElement('afterend',footerNavLayout);
  const meta=footer.querySelector('.footer-registration-info');
  const details=meta?.querySelector('.footer-registration-info-details');
  if(meta&&details){
    const oldValues=Array.from(details.querySelectorAll('span')).map(n=>n.textContent.trim());
    const number=oldValues.find(s=>/\d{3}-\d{2}-\d{5}/.test(s))?.match(/\d{3}-\d{2}-\d{5}/)?.[0]||'104-82-79386';
    meta.querySelector('.footer-registration-info-heading')?.remove();
    details.replaceChildren();
    const rows=[
      [['법인명','새벽누리'],['발행인','김우림']],
      [['고유번호',number],['문의','dawnuri.nw@gmail.com']]
    ];
    rows.forEach(items=>{
      const row=document.createElement('div');
      row.className='footer-registration-line';
      items.forEach(([label,value])=>{
        const span=document.createElement('span');
        span.textContent=label+': '+value;
        row.append(span);
      });
      details.append(row);
    });
  }
  const style=document.createElement('style');
  style.textContent = `
.footer .footer-grid{display:block!important;grid-template-columns:1fr!important;gap:0!important}
.footer .footer-grid>div:first-child{display:grid!important;grid-template-columns:max-content minmax(0,1fr)!important;grid-template-rows:auto auto!important;align-items:center!important;column-gap:clamp(14px,2.5vw,30px)!important;row-gap:4px!important;width:100%!important;max-width:none!important;margin:0 auto 30px!important;text-align:left!important}
.footer .footer-grid>div:first-child .footer-brand{grid-column:1!important;grid-row:1/3!important;display:block!important;align-self:center!important;margin:0!important;white-space:nowrap!important}
.footer .footer-grid>div:first-child>p:not(.foot-desc){grid-column:2!important;grid-row:1!important;margin:0!important}
.footer .footer-grid>div:first-child .foot-desc{grid-column:2!important;grid-row:2!important;margin:0!important}
.footer-nav-layout{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:clamp(16px,3vw,38px);margin:0 auto 24px;width:100%}
.footer-category-nav{display:grid;grid-column:1;width:100%;grid-template-columns:repeat(4,minmax(0,1fr));justify-content:stretch;align-items:start;gap:8px 16px;margin:0;padding:0}
.footer-category-nav a{display:flex;align-items:center;justify-content:flex-start;min-height:30px;padding:3px 0;border:0;border-radius:0;background:transparent;color:#e4f2f8;font-family:inherit;font-size:12px;font-weight:600;letter-spacing:inherit;line-height:1.4;white-space:nowrap;transition:color .18s}
.footer-category-nav a:hover,.footer-category-nav a:focus-visible{color:#fff;text-decoration:underline;text-underline-offset:4px}
.footer-account-row{grid-column:2;display:flex;justify-content:center;margin:0}
.footer-account-row a{display:inline-flex;align-items:center;justify-content:center;min-width:220px;min-height:48px;padding:9px 25px;border:1px solid rgba(235,247,252,.8);border-radius:999px;color:#fff;font-family:inherit;font-size:13px;font-weight:600;letter-spacing:inherit;line-height:1.5}
.footer-account-row a:hover,.footer-account-row a:focus-visible{background:rgba(255,255,255,.1);color:#fff}
.footer-utility-nav{grid-column:3;display:grid;width:100%;grid-template-columns:repeat(2,minmax(0,1fr));justify-content:stretch;justify-items:end;align-items:start;gap:8px 16px;margin:0;padding:0}
.footer-utility-nav a{padding:4px 0;color:#c8dbe4;font-family:inherit;font-size:13px;font-weight:400;letter-spacing:inherit;line-height:1.5;white-space:nowrap}
.footer-utility-nav a:hover,.footer-utility-nav a:focus-visible{color:#fff;text-decoration:underline;text-underline-offset:4px}
.footer-lower .footer-registration-info{display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:6px!important;grid-column:2!important;grid-row:1!important;padding:0!important;margin:0!important;border:0!important;text-align:center!important;opacity:1!important}
.footer-registration-info-heading{display:none!important}
.footer-lower .footer-registration-info-details{display:grid!important;gap:5px!important;width:100%!important;font-size:13px!important;line-height:1.7!important;color:#a9bdc6!important}
.footer-registration-info-details .footer-registration-line{display:flex!important;flex-wrap:wrap!important;justify-content:center!important;gap:4px 12px!important;width:100%!important;text-align:center!important}
.footer-registration-info-details .footer-registration-line>span{display:inline-block!important;width:auto!important;text-align:center!important}
.footer-registration-line>span+span:before{content:"|";margin-right:12px;color:rgba(220,237,244,.4)}
.footer-lower-tagline{text-align:right}
@media(max-width:760px){
 .footer .footer-grid>div:first-child{grid-template-columns:max-content minmax(0,1fr)!important;column-gap:12px!important;row-gap:3px!important;margin-bottom:24px!important}
 .footer .footer-grid>div:first-child .footer-brand{font-size:clamp(20px,5vw,28px)!important}
 .footer .footer-grid>div:first-child>p:not(.foot-desc),.footer .footer-grid>div:first-child .foot-desc{font-size:clamp(10px,2.7vw,13px)!important;line-height:1.5!important}
 .footer-nav-layout{grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start;gap:20px 12px;margin-bottom:20px}
 .footer-category-nav{grid-column:1;grid-row:1;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px 12px}
 .footer-category-nav a{min-height:36px;padding:4px 0;font-size:11px}
 .footer-account-row{grid-column:1/-1;grid-row:2;justify-content:center;margin:0}
 .footer-utility-nav{grid-column:2;grid-row:1;grid-template-columns:repeat(2,minmax(0,max-content));justify-content:end;gap:7px 12px}
 .footer-utility-nav a{padding:5px 0;font-size:12px}
 .footer-lower .footer-registration-info{grid-column:1!important;grid-row:auto!important;align-items:flex-start!important;text-align:left!important}
 .footer-registration-info-details .footer-registration-line{justify-content:flex-start!important;text-align:left!important}
 .footer-registration-info-details .footer-registration-line>span{text-align:left!important}
 .footer-lower-tagline{text-align:left}
}
@media(max-width:420px){
 .footer-nav-layout{gap:16px 8px}
 .footer-category-nav{gap:6px 8px}
 .footer-utility-nav{gap:6px 8px}
 .footer-utility-nav a{font-size:11px}
}`;
  document.head.appendChild(style);
})();

