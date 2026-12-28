// Creates the shared header only on pages using the new placeholder.
function ensureSharedHeader() {
  const mount = document.getElementById('site-header');
  if (!mount || mount.querySelector('.navbar')) return;
  const insideHtml = location.pathname.includes('/html/');
  const header = document.createElement('header');
  header.className = 'navbar';
  const brand = document.createElement('a');
  brand.className = 'logo-link';
  brand.href = insideHtml ? '../index.html' : 'index.html';
  brand.textContent = 'FOOD+ CampusFoodLink';
  const nav = document.createElement('nav');
  nav.className = 'nav-links';
  nav.id = 'main-nav';
  nav.setAttribute('aria-label', 'Main navigation');
  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;align-items:center;gap:10px';
  const badge = document.createElement('span');
  badge.id = 'user-badge'; badge.className = 'status-pill connected';
  const db = document.createElement('span');
  db.id = 'db-status'; db.className = 'status-pill';
  db.textContent = 'Checking DB...';
  const signout = document.createElement('button');
  signout.id = 'signout-btn'; signout.type = 'button';
  signout.className = 'btn'; signout.textContent = 'Sign Out';
  actions.append(badge, db, signout);
  header.append(brand, nav, actions);
  mount.append(header);
}
ensureSharedHeader();

// Shared user identity, role-aware navigation, sign-out, and database status.
function initAuth() {
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user = null;
  try { user = raw ? JSON.parse(raw) : null; } catch { user = null; }
  const badge = document.getElementById('user-badge');
  if (badge && user) badge.textContent = `${user.firstName} (${user.role})`;
  const nav = document.querySelector('.nav-links');
  if (nav && user) {
    // Use assigned roles; legacy sessions fall back to the selected login role.
    const roles = Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role];
    const has = role => roles.includes(role);
    const entries = [{text:'Home',path:'index.html'}];
    const add = (text,path) => {
      if (!entries.some(e => e.path === path)) entries.push({text,path});
    };
    if (has('Student')) {
      add('Search','html/search.html'); add('Map','html/map.html');
      add('Cart','html/cart.html'); add('My Orders','html/orders.html');
    }
    if (has('Vendor') || has('Administrator')) add('Shop','html/manage-vendor.html');
    if (has('Administrator')) {
      add('Users','html/manage-users.html'); add('Locations','html/manage-locations.html');
    }
    // Account is now in the avatar menu.
    if (nav.id === 'main-nav') {
      nav.replaceChildren();
      for (const entry of entries) {
        const link = document.createElement('a');
        link.href = (location.pathname.includes('/html/') ? '../' : '') + entry.path;
        link.textContent = entry.text;
        const current = location.pathname.replace(/^\//,'');
        if (current === entry.path || (entry.path === 'index.html' && (current === '' || current === 'index.html'))) link.classList.add('active');
        nav.append(link);
      }
    } else {
      // Existing pages keep their hardcoded links until migrated.
      for (const entry of entries) {
        const filename = entry.path.split('/').pop();
        if (nav.querySelector(`a[href$="${filename}"]`)) continue;
        const link = document.createElement('a');
        link.href = (location.pathname.includes('/html/') ? '../' : '') + entry.path;
        link.textContent = entry.text;
        nav.append(link);
      }
    }
  }
  const home = document.getElementById('home-sections');
  if (home && user) {
    home.replaceChildren();
    const roles = Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role];
    const groups = [];
    if (roles.includes('Student')) groups.push(['Student', [['Search','search.html'],['Map','map.html'],['Cart','cart.html'],['My Orders','orders.html']]]);
    if (roles.includes('Vendor')) groups.push(['Vendor', [['Shop','manage-vendor.html']]]);
    if (roles.includes('Administrator')) groups.push(['Administration', [['Users','manage-users.html'],['Locations','manage-locations.html'],['Shop','manage-vendor.html']]]);
    const seen = new Set();
    for (const [heading, links] of groups) {
      const card = document.createElement('section'); card.className = 'home-group';
      const h = document.createElement('h2'); h.textContent = heading; card.append(h);
      const actions = document.createElement('div'); actions.className = 'home-actions';
      for (const [label,file] of links) {
        if (seen.has(file)) continue;
        seen.add(file);
        const a = document.createElement('a'); a.href = 'html/' + file;
        a.textContent = label; a.className = 'btn'; actions.append(a);
      }
      card.append(actions); home.append(card);
    }
  }
  // Keep existing sign-out handler; expose it through the avatar menu.
  if (user) {
    const oldBadge = document.getElementById('user-badge');
    const oldSignout = document.getElementById('signout-btn');
    const db = document.getElementById('db-status');
    const host = (oldSignout || db || oldBadge)?.parentElement;
    if (host && !document.getElementById('account-avatar-button')) {
      if (oldBadge) oldBadge.style.display = 'none';
      if (oldSignout) oldSignout.style.display = 'none';
      const css = document.createElement('style');
      css.textContent = `
        .cfl-avatar-wrap{position:relative;display:inline-flex;align-items:center;margin-left:10px;font-family:inherit}
        .cfl-avatar-button{width:38px;height:38px;border-radius:50%;background:#153e29;color:white;border:2px solid #b9d8c3;font-weight:700;cursor:pointer}
        .cfl-avatar-button:focus-visible,.cfl-avatar-menu a:focus-visible,.cfl-avatar-menu button:focus-visible{outline:3px solid #3a9b65;outline-offset:2px}
        .cfl-avatar-menu{position:absolute;right:0;top:calc(100% + 9px);z-index:1000;min-width:220px;max-width:min(300px,90vw);background:white;color:#163e2b;border:1px solid #d5e3d9;border-radius:12px;box-shadow:0 8px 25px #0002;padding:12px;text-align:left}
        .cfl-avatar-menu[hidden]{display:none}
        .cfl-avatar-name{font-weight:700;overflow-wrap:anywhere}
        .cfl-avatar-roles{font-size:13px;color:#52665b;margin:3px 0 10px;overflow-wrap:anywhere}
        .cfl-avatar-menu a,.cfl-avatar-menu button{display:block;box-sizing:border-box;width:100%;padding:10px;border:0;border-radius:6px;background:transparent;color:#153e29;text-align:left;text-decoration:none;font:inherit;cursor:pointer}
        .cfl-avatar-menu a:hover,.cfl-avatar-menu button:hover{background:#eaf4ec}
        @media(prefers-color-scheme:dark){.cfl-avatar-menu{background:#202c25;color:#f2fff5;border-color:#506458}.cfl-avatar-roles{color:#bed0c1}.cfl-avatar-menu a,.cfl-avatar-menu button{color:#f2fff5}.cfl-avatar-menu a:hover,.cfl-avatar-menu button:hover{background:#354b3d}}
      `;
      document.head.append(css);
      const wrap = document.createElement('div'); wrap.className = 'cfl-avatar-wrap';
      const trigger = document.createElement('button'); trigger.type = 'button';
      trigger.id = 'account-avatar-button'; trigger.className = 'cfl-avatar-button';
      const first = String(user.firstName || '').trim();
      const last = String(user.lastName || '').trim();
      trigger.textContent = ((first[0] || '') + (last[0] || '')).toUpperCase() || '?';
      trigger.setAttribute('aria-label', 'Account menu');
      trigger.setAttribute('aria-haspopup', 'true'); trigger.setAttribute('aria-expanded', 'false');
      const menu = document.createElement('div'); menu.className = 'cfl-avatar-menu'; menu.hidden = true;
      const name = document.createElement('div'); name.className = 'cfl-avatar-name';
      name.textContent = [first,last].filter(Boolean).join(' ') || 'My Account';
      const roles = document.createElement('div'); roles.className = 'cfl-avatar-roles';
      roles.textContent = (Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role]).filter(Boolean).join(' · ');
      const account = document.createElement('a'); account.textContent = 'My Account';
      account.href = location.pathname.includes('/html/') ? 'account.html' : 'html/account.html';
      const logout = document.createElement('button'); logout.type = 'button'; logout.textContent = 'Sign Out';
      logout.addEventListener('click', () => {
        if (oldSignout) oldSignout.click();
        else {
          localStorage.removeItem('cfl_user'); sessionStorage.removeItem('cfl_user');
          location.href = location.pathname.includes('/html/') ? 'signin.html' : 'html/signin.html';
        }
      });
      menu.append(name,roles,account,logout); wrap.append(trigger,menu); host.append(wrap);
      const close = () => { menu.hidden = true; trigger.setAttribute('aria-expanded','false'); };
      trigger.addEventListener('click', () => { menu.hidden = !menu.hidden; trigger.setAttribute('aria-expanded',String(!menu.hidden)); });
      document.addEventListener('click', event => { if (!wrap.contains(event.target)) close(); });
      document.addEventListener('keydown', event => { if (event.key === 'Escape') { close(); trigger.focus(); } });
    }
  }
  const signout = document.getElementById('signout-btn');
  if (signout) signout.addEventListener('click', () => {
    localStorage.removeItem('cfl_user'); sessionStorage.removeItem('cfl_user');
    location.href = location.pathname.includes('/html/') ? 'signin.html' : 'html/signin.html';
  });
}
async function checkDatabase() {
  const el = document.getElementById('db-status'); if (!el) return;
  try {
    const response = await fetch('/api/test-db'); const data = await response.json();
    el.textContent = data.connected ? 'DB Connected' : 'DB Offline';
    el.classList.toggle('connected', Boolean(data.connected));
  } catch { el.textContent = 'DB Offline'; el.classList.remove('connected'); }
}
initAuth();
checkDatabase();
