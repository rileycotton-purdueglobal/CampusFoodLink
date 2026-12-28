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
    add('Account','html/account.html');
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
    if (roles.includes('Student')) groups.push(['Student', [['Search','search.html'],['Map','map.html'],['Cart','cart.html'],['My Orders','orders.html'],['Account','account.html']]]);
    if (roles.includes('Vendor')) groups.push(['Vendor', [['Shop','manage-vendor.html'],['Account','account.html']]]);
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
