// FOOD+ shared navigation, home actions, account menu and cart indicator.
function initShared() {
  const inHtml = location.pathname.includes('/html/');
  const path = file => (inHtml ? '../' : '') + file;
  const mount = document.getElementById('site-header');
  if (mount && !mount.querySelector('.navbar')) {
    const header = document.createElement('header'); header.className = 'navbar';
    const brand = document.createElement('a'); brand.className = 'logo-link'; brand.href = path('index.html'); brand.setAttribute('aria-label','FOOD+ Home');
    const img = document.createElement('img'); img.className = 'logo'; img.src = path('assets/logo.jpg'); img.alt = 'FOOD+ Logo'; brand.append(img);
    const nav = document.createElement('nav'); nav.id = 'main-nav'; nav.className = 'nav-links'; nav.setAttribute('aria-label','Main navigation');
    const actions = document.createElement('div'); actions.style.cssText = 'display:flex;align-items:center;gap:10px';
    const db = document.createElement('span'); db.id='db-status'; db.className='status-pill'; db.textContent='Checking DB...';
    actions.append(db); header.append(brand,nav,actions); mount.append(header);
  }
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user = null; try { user = raw ? JSON.parse(raw) : null; } catch {}
  const roles = user ? (Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role]) : [];
  const has = role => roles.includes(role);
  const canManageShop = has('Vendor') || has('Administrator');
  const links = [{label:'Home',file:'index.html'}];
  const add = (label,file) => {if(!links.some(x=>x.file===file)) links.push({label,file});};
  if(has('Student')) {add('Search','html/search.html');add('Map','html/map.html');}
  if(canManageShop) {add('Shop','html/manage-vendor.html');add('Menu','html/manage-menu.html');}
  if(has('Administrator')) {add('Users','html/manage-users.html');add('Locations','html/manage-locations.html');}
  const nav = document.querySelector('.nav-links');
  if(nav && user) {
    if(nav.id==='main-nav') nav.replaceChildren();
    for(const {label,file} of links) {
      const filename=file.split('/').pop();
      if(nav.querySelector(`a[href$="${filename}"]`)) continue;
      const a=document.createElement('a'); a.href=path(file); a.textContent=label;
      const current=location.pathname.replace(/^\//,'');
      if(current===file||(file==='index.html'&&(current===''||current==='index.html'))) a.classList.add('active');
      nav.append(a);
    }
  }
  const home=document.getElementById('home-sections');
  if(home&&user) {
    home.replaceChildren(); const groups=[];
    if(has('Student')) groups.push(['Student',[['Search','search.html'],['Map','map.html'],['Cart','cart.html']]]);
    if(has('Vendor')) groups.push(['Vendor',[['Shop','manage-vendor.html'],['Menu','manage-menu.html']]]);
    if(has('Administrator')) groups.push(['Administration',[['Users','manage-users.html'],['Locations','manage-locations.html'],['Shop','manage-vendor.html'],['Menu','manage-menu.html']]]);
    const seen=new Set();
    for(const [heading,items] of groups){
      const section=document.createElement('section');section.className='home-group';
      const h=document.createElement('h2');h.textContent=heading;
      const actions=document.createElement('div');actions.className='home-actions';
      for(const [label,file] of items){if(seen.has(file))continue;seen.add(file);const a=document.createElement('a');a.className='btn';a.href='html/'+file;a.textContent=label;actions.append(a);}
      if(!actions.children.length)continue;
      section.append(h,actions);home.append(section);
    }
  }
  const signout=async()=>{try{await fetch('/api/login',{method:'DELETE'});}catch{}localStorage.removeItem('cfl_user');sessionStorage.removeItem('cfl_user');sessionStorage.removeItem('cfl_current_shop');location.href=inHtml?'signin.html':'html/signin.html';};
  const oldBadge=document.getElementById('user-badge'),oldSignout=document.getElementById('signout-btn');
  if(oldBadge){oldBadge.style.display='none';} if(oldSignout){oldSignout.style.display='none';oldSignout.addEventListener('click',signout);}
  if(!user)return;
  const db=document.getElementById('db-status');
  const host=(oldSignout||db||oldBadge)?.parentElement;
  if(!host||document.getElementById('account-avatar-button'))return;
  const style=document.createElement('style');style.textContent=`
    .cfl-avatar-wrap,.cfl-cart-wrap{position:relative;display:inline-flex;align-items:center}
    .cfl-avatar-wrap{margin-left:10px}
    .cfl-avatar-button,.cfl-cart-link{width:38px;height:38px;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;background:#153e29;color:white;border:2px solid #b9d8c3;cursor:pointer}
    .cfl-avatar-button{border-radius:50%;font-weight:700}.cfl-cart-link{border-radius:10px;text-decoration:none}
    .cfl-cart-link:hover,.cfl-avatar-button:hover{background:#226b42}
    .cfl-cart-count{position:absolute;right:-7px;top:-7px;background:#58ad45;color:white;border:2px solid white;border-radius:999px;min-width:20px;height:20px;padding:0 3px;box-sizing:border-box;text-align:center;font-size:12px;font-weight:700;line-height:16px}
    .cfl-cart-count[hidden],.cfl-avatar-menu[hidden]{display:none}
    .cfl-avatar-menu{position:absolute;right:0;top:calc(100% + 9px);z-index:1000;min-width:220px;max-width:min(300px,90vw);background:white;color:#163e2b;border:1px solid #d5e3d9;border-radius:12px;box-shadow:0 8px 25px #0002;padding:12px;text-align:left}
    .cfl-avatar-name{font-weight:700;overflow-wrap:anywhere}.cfl-avatar-roles{font-size:13px;color:#52665b;margin:3px 0 10px;overflow-wrap:anywhere}
    .cfl-avatar-menu a,.cfl-avatar-menu button{display:block;box-sizing:border-box;width:100%;padding:10px;border:0;border-radius:6px;background:transparent;color:inherit;text-align:left;text-decoration:none;font:inherit;cursor:pointer}
    .cfl-avatar-menu a:hover,.cfl-avatar-menu button:hover{background:#eaf4ec}
    .cfl-cart-link:focus-visible,.cfl-avatar-button:focus-visible,.cfl-avatar-menu a:focus-visible,.cfl-avatar-menu button:focus-visible{outline:3px solid #3a9b65;outline-offset:2px}
    @media(prefers-color-scheme:dark){.cfl-avatar-menu{background:#202c25;color:#f2fff5;border-color:#506458}.cfl-avatar-roles{color:#bed0c1}.cfl-avatar-menu a:hover,.cfl-avatar-menu button:hover{background:#354b3d}}
  `;document.head.append(style);
  if(has('Student')){
    const wrap=document.createElement('div');wrap.className='cfl-cart-wrap';
    const cart=document.createElement('a');cart.className='cfl-cart-link';cart.href=path('html/cart.html');cart.setAttribute('aria-label','Cart');
    cart.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>';
    const badge=document.createElement('span');badge.className='cfl-cart-count';badge.hidden=true;wrap.append(cart,badge);host.append(wrap);
    const refresh=async()=>{
      try{const response=await fetch('/api/cart?userId='+encodeURIComponent(user.id));if(!response.ok)return;const data=await response.json();if(!data.ok)return;
        const count=(data.orders||[]).reduce((n,o)=>n+(o.items||[]).reduce((m,i)=>m+(Number(i.quantity)||0),0),0);
        badge.hidden=count<=0;badge.textContent=count>99?'99+':String(count);cart.setAttribute('aria-label',`Cart, ${count} items`);
      }catch{};
    };
    refresh();window.addEventListener('focus',refresh);window.addEventListener('pageshow',refresh);
    document.addEventListener('cfl:cart-updated',refresh);
  }
  const wrap=document.createElement('div');wrap.className='cfl-avatar-wrap';
  const trigger=document.createElement('button');trigger.type='button';trigger.id='account-avatar-button';trigger.className='cfl-avatar-button';
  const first=String(user.firstName||'').trim(),last=String(user.lastName||'').trim();trigger.textContent=((first[0]||'')+(last[0]||'')).toUpperCase()||'?';trigger.setAttribute('aria-label','Account menu');trigger.setAttribute('aria-haspopup','true');trigger.setAttribute('aria-expanded','false');
  const menu=document.createElement('div');menu.className='cfl-avatar-menu';menu.hidden=true;
  const name=document.createElement('div');name.className='cfl-avatar-name';name.textContent=[first,last].filter(Boolean).join(' ')||'My Account';
  const roleText=document.createElement('div');roleText.className='cfl-avatar-roles';roleText.textContent=roles.filter(Boolean).join(' · ');
  const account=document.createElement('a');account.href=inHtml?'account.html':'html/account.html';account.textContent='My Account';
  const logout=document.createElement('button');logout.type='button';logout.textContent='Sign Out';logout.addEventListener('click',signout);
  menu.append(name,roleText,account,logout);wrap.append(trigger,menu);host.append(wrap);
  const close=()=>{menu.hidden=true;trigger.setAttribute('aria-expanded','false');};
  trigger.addEventListener('click',()=>{menu.hidden=!menu.hidden;trigger.setAttribute('aria-expanded',String(!menu.hidden));});
  document.addEventListener('click',event=>{if(!wrap.contains(event.target))close();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){close();trigger.focus();}});
}
async function checkDatabase() {
  const el = document.getElementById('db-status');
  if (!el) return;
  try {
    const response = await fetch('/api/menu', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.items)) throw new Error('Unexpected menu response');
    el.textContent = 'DB Connected';
    el.classList.add('connected');
  } catch {
    el.textContent = 'DB Offline';
    el.classList.remove('connected');
  }
}
initShared();checkDatabase();
