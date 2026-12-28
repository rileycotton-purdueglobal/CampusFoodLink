// Shared FOOD+ header, navigation, account menu and database status.
function ensureSharedHeader() {
  const mount = document.getElementById('site-header');
  if (!mount || mount.querySelector('.navbar')) return;
  const inHtml = location.pathname.includes('/html/');
  const header = document.createElement('header'); header.className = 'navbar';
  const brand = document.createElement('a'); brand.className = 'logo-link';
  brand.href = inHtml ? '../index.html' : 'index.html';
  const logo = document.createElement('img'); logo.className = 'logo';
  logo.src = inHtml ? '../assets/logo.jpg' : 'assets/logo.jpg'; logo.alt = 'FOOD+ Logo';
  const title = document.createElement('span'); title.textContent = 'FOOD+ CampusFoodLink';
  brand.append(logo,title);
  const nav = document.createElement('nav'); nav.id = 'main-nav'; nav.className = 'nav-links';
  nav.setAttribute('aria-label','Main navigation');
  const actions = document.createElement('div'); actions.style.cssText = 'display:flex;align-items:center;gap:10px';
  const badge = document.createElement('span'); badge.id = 'user-badge'; badge.className = 'status-pill connected';
  const db = document.createElement('span'); db.id = 'db-status'; db.className = 'status-pill'; db.textContent = 'Checking DB...';
  const signout = document.createElement('button'); signout.id = 'signout-btn'; signout.type = 'button'; signout.className = 'btn'; signout.textContent = 'Sign Out';
  actions.append(badge,db,signout); header.append(brand,nav,actions); mount.append(header);
}
function initAuth() {
  ensureSharedHeader();
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user; try { user = raw ? JSON.parse(raw) : null; } catch { user = null; }
  const roles = user ? (Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role]) : [];
  const has = role => roles.includes(role);
  const inHtml = location.pathname.includes('/html/');
  const url = path => (inHtml ? '../' : '') + path;
  const links = [{text:'Home',path:'index.html'}];
  const add = (text,path) => { if (!links.some(x=>x.path===path)) links.push({text,path}); };
  if (has('Student')) { add('Search','html/search.html'); add('Map','html/map.html'); add('Cart','html/cart.html'); }
  if (has('Vendor') || has('Administrator')) add('Shop','html/manage-vendor.html');
  if (has('Administrator')) { add('Users','html/manage-users.html'); add('Locations','html/manage-locations.html'); }
  const nav = document.querySelector('.nav-links');
  if (nav && user) {
    if (nav.id === 'main-nav') nav.replaceChildren();
    for (const entry of links) {
      const filename = entry.path.split('/').pop();
      if (nav.querySelector(`a[href$="${filename}"]`)) continue;
      const a = document.createElement('a'); a.href = url(entry.path); a.textContent = entry.text;
      const current = location.pathname.replace(/^\//,'');
      if (current === entry.path || (entry.path==='index.html' && (current==='' || current==='index.html'))) a.classList.add('active');
      nav.append(a);
    }
  }
  const home = document.getElementById('home-sections');
  if (home && user) {
    home.replaceChildren(); const groups=[];
    if (has('Student')) groups.push(['Student',[['Search','search.html'],['Map','map.html'],['Cart','cart.html']]]);
    if (has('Vendor')) groups.push(['Vendor',[['Shop','manage-vendor.html']]]);
    if (has('Administrator')) groups.push(['Administration',[['Users','manage-users.html'],['Locations','manage-locations.html'],['Shop','manage-vendor.html']]]);
    const seen = new Set();
    for (const [heading,items] of groups) {
      const section=document.createElement('section'); section.className='home-group';
      const h=document.createElement('h2'); h.textContent=heading;
      const actions=document.createElement('div'); actions.className='home-actions';
      for (const [text,path] of items) {
        if (seen.has(path)) continue; seen.add(path);
        const a=document.createElement('a'); a.href='html/'+path; a.textContent=text; a.className='btn'; actions.append(a);
      }
      section.append(h,actions); home.append(section);
    }
  }
  const signout = document.getElementById('signout-btn');
  const doSignout = () => { localStorage.removeItem('cfl_user'); sessionStorage.removeItem('cfl_user'); location.href = inHtml ? 'signin.html' : 'html/signin.html'; };
  if (signout) signout.addEventListener('click',doSignout);
  if (!user) return;
  const badge = document.getElementById('user-badge');
  if (badge) { badge.textContent = `${user.firstName} (${user.role})`; badge.hidden=true; badge.style.display='none'; }
  if (signout) { signout.hidden=true; signout.style.display='none'; }
  const host=(signout || document.getElementById('db-status') || badge)?.parentElement;
  if (!host || document.getElementById('account-avatar-button')) return;
  const style=document.createElement('style'); style.textContent=`
    .cfl-avatar-wrap{position:relative;display:inline-flex;align-items:center;margin-left:10px}
    .cfl-avatar-button{width:38px;height:38px;border-radius:50%;background:#153e29;color:white;border:2px solid #b9d8c3;font-weight:700;cursor:pointer}
    .cfl-avatar-menu{position:absolute;right:0;top:calc(100% + 9px);z-index:1000;min-width:220px;max-width:min(300px,90vw);background:white;color:#163e2b;border:1px solid #d5e3d9;border-radius:12px;box-shadow:0 8px 25px #0002;padding:12px;text-align:left}
    .cfl-avatar-menu[hidden]{display:none}
    .cfl-avatar-name{font-weight:700;overflow-wrap:anywhere}.cfl-avatar-roles{font-size:13px;color:#52665b;margin:3px 0 10px;overflow-wrap:anywhere}
    .cfl-avatar-menu a,.cfl-avatar-menu button{display:block;box-sizing:border-box;width:100%;padding:10px;border:0;border-radius:6px;background:transparent;color:inherit;text-align:left;text-decoration:none;font:inherit;cursor:pointer}
    .cfl-avatar-menu a:hover,.cfl-avatar-menu button:hover{background:#eaf4ec}
    .cfl-avatar-button:focus-visible,.cfl-avatar-menu a:focus-visible,.cfl-avatar-menu button:focus-visible{outline:3px solid #3a9b65;outline-offset:2px}
    @media(prefers-color-scheme:dark){.cfl-avatar-menu{background:#202c25;color:#f2fff5;border-color:#506458}.cfl-avatar-roles{color:#bed0c1}.cfl-avatar-menu a:hover,.cfl-avatar-menu button:hover{background:#354b3d}}
  `; document.head.append(style);
  const wrap=document.createElement('div'); wrap.className='cfl-avatar-wrap';
  const trigger=document.createElement('button'); trigger.id='account-avatar-button'; trigger.type='button'; trigger.className='cfl-avatar-button';
  const first=String(user.firstName||'').trim(),last=String(user.lastName||'').trim();
  trigger.textContent=((first[0]||'')+(last[0]||'')).toUpperCase()||'?'; trigger.setAttribute('aria-label','Account menu'); trigger.setAttribute('aria-haspopup','true'); trigger.setAttribute('aria-expanded','false');
  const menu=document.createElement('div'); menu.className='cfl-avatar-menu'; menu.hidden=true;
  const name=document.createElement('div'); name.className='cfl-avatar-name'; name.textContent=[first,last].filter(Boolean).join(' ')||'My Account';
  const roleText=document.createElement('div'); roleText.className='cfl-avatar-roles'; roleText.textContent=roles.filter(Boolean).join(' · ');
  const account=document.createElement('a'); account.href=inHtml?'account.html':'html/account.html'; account.textContent='My Account';
  const logout=document.createElement('button'); logout.type='button'; logout.textContent='Sign Out'; logout.addEventListener('click',doSignout);
  menu.append(name,roleText,account,logout); wrap.append(trigger,menu); host.append(wrap);
  const close=()=>{menu.hidden=true;trigger.setAttribute('aria-expanded','false');};
  trigger.addEventListener('click',()=>{menu.hidden=!menu.hidden;trigger.setAttribute('aria-expanded',String(!menu.hidden));});
  document.addEventListener('click',event=>{if(!wrap.contains(event.target))close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){close();trigger.focus();}});
}
async function checkDatabase(){
  const el=document.getElementById('db-status'); if(!el)return;
  try {const response=await fetch('/api/test-db');const data=await response.json();el.textContent=data.connected?'DB Connected':'DB Offline';el.classList.toggle('connected',Boolean(data.connected));}
  catch {el.textContent='DB Offline';el.classList.remove('connected');}
}
initAuth();
checkDatabase();
