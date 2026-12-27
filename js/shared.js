// Shared user identity, role-aware navigation, sign-out, and database status.
function initAuth() {
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  const userBadge = document.getElementById('user-badge');
  const signoutBtn = document.getElementById('signout-btn');
  let user = null;
  try { user = raw ? JSON.parse(raw) : null; } catch { user = null; }

  if (user) {
    if (userBadge) userBadge.textContent = `${user.firstName} (${user.role})`;
    const nav = document.querySelector('.nav-links');
    if (nav) {
      const inHtmlFolder = window.location.pathname.includes('/html/');
      const addLink = (text, filename) => {
        if (nav.querySelector(`a[href$="${filename}"]`)) return;
        const link = document.createElement('a');
        link.href = inHtmlFolder ? filename : `html/${filename}`;
        link.textContent = text;
        nav.appendChild(link);
      };
      if (user.role === 'Administrator') {
        addLink('Users', 'manage-users.html');
        addLink('Locations', 'manage-locations.html');
      }
      if (user.role === 'Vendor' || user.role === 'Administrator') {
        addLink('Shop', 'manage-vendor.html');
      }
    }
  }

  if (signoutBtn) {
    signoutBtn.addEventListener('click', () => {
      localStorage.removeItem('cfl_user');
      sessionStorage.removeItem('cfl_user');
      const inHtmlFolder = window.location.pathname.includes('/html/');
      window.location.href = inHtmlFolder ? 'signin.html' : 'html/signin.html';
    });
  }
}

async function checkDatabase() {
  const statusEl = document.getElementById('db-status');
  if (!statusEl) return;
  try {
    const response = await fetch('/api/test-db');
    const data = await response.json();
    if (data.connected) {
      statusEl.textContent = 'DB Connected';
      statusEl.classList.add('connected');
    } else {
      statusEl.textContent = 'DB Offline';
      statusEl.classList.remove('connected');
    }
  } catch (error) {
    statusEl.textContent = 'DB Offline';
    statusEl.classList.remove('connected');
  }
}

initAuth();
checkDatabase();
