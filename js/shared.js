// Shared user identity, navigation, sign-out, and database status.
function getCurrentUser() {
  try { return JSON.parse(localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user') || 'null'); }
  catch { return null; }
}
function navigationItems(role) {
  const home = [{ text:'Home', file:'index.html' }];
  const student = [
    { text:'Search', file:'html/search.html' },
    { text:'Map', file:'html/map.html' },
    { text:'Cart', file:'html/cart.html' },
    { text:'Account', file:'html/account.html' }
  ];
  const vendor = [
    { text:'Shop', file:'html/manage-vendor.html' },
    { text:'Account', file:'html/account.html' }
  ];
  const admin = [
    { text:'Users', file:'html/manage-users.html' },
    { text:'Locations', file:'html/manage-locations.html' },
    { text:'Shop', file:'html/manage-vendor.html' },
    { text:'Account', file:'html/account.html' }
  ];
  const links = role === 'Administrator' ? admin : role === 'Vendor' ? vendor : student;
  return [...home, ...links];
}
function initAuth() {
  const user = getCurrentUser();
  const badge = document.getElementById('user-badge');
  if (badge && user) badge.textContent = `${user.firstName} (${user.role})`;
  const nav = document.querySelector('.nav-links');
  if (nav && user) {
    if (nav.id === 'main-nav') {
      // Home is the first page to use fully centralized navigation.
      nav.replaceChildren();
      for (const item of navigationItems(user.role)) {
        const link = document.createElement('a');
        link.href = item.file;
        link.textContent = item.text;
        if (location.pathname === '/' + item.file || (item.file === 'index.html' && (location.pathname === '/' || location.pathname.endsWith('/index.html')))) link.classList.add('active');
        nav.appendChild(link);
      }
    } else {
      // Leave existing page navigation intact until each page is migrated.
      const inHtml = location.pathname.includes('/html/');
      const addLink = (text, file) => {
        if (nav.querySelector(`a[href$="${file}"]`)) return;
        const link = document.createElement('a');
        link.href = inHtml ? file : `html/${file}`;
        link.textContent = text;
        nav.appendChild(link);
      };
      if (user.role === 'Administrator') {
        addLink('Users', 'manage-users.html');
        addLink('Locations', 'manage-locations.html');
      }
      if (user.role === 'Vendor' || user.role === 'Administrator') addLink('Shop', 'manage-vendor.html');
    }
  }
  const home = document.getElementById('home-sections');
  if (home && user) {
    home.replaceChildren();
    const sections = user.role === 'Administrator'
      ? [{title:'Administration', items:navigationItems('Administrator').slice(1)}]
      : [{title:user.role === 'Vendor'?'Shop tools':'Student tools',items:navigationItems(user.role).slice(1)}];
    for (const section of sections) {
      const card = document.createElement('section'); card.className='home-group';
      const title = document.createElement('h2'); title.textContent=section.title; card.append(title);
      const actions = document.createElement('div'); actions.className='home-actions';
      for (const item of section.items) {
        if (actions.querySelector(`a[href="${item.file}"]`)) continue;
        const link = document.createElement('a'); link.className='btn';link.href=item.file;link.textContent=item.text;actions.append(link);
      }
      card.append(actions);home.append(card);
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
  } catch { el.textContent='DB Offline'; el.classList.remove('connected'); }
}
initAuth();
checkDatabase();
