// Shows the signed-in identity across pages and clears browser session storage on sign-out.
function initAuth() {
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  const userBadge = document.getElementById('user-badge');
  const signoutBtn = document.getElementById('signout-btn');

if (raw && userBadge) {
  const user = JSON.parse(raw);
  userBadge.textContent = `${user.firstName} (${user.role})`;

  const nav = document.querySelector('.nav-links');

  if (nav && user.role === 'Administrator') {
    const inHtmlFolder = window.location.pathname.includes('/html/');

    const adminLinks = [
      { text: 'Users', href: 'manage-users.html' },
      { text: 'Locations', href: 'manage-locations.html' }
    ];

    adminLinks.forEach(link => {
      if (!nav.querySelector(`a[href$="${link.href}"]`)) {
        const a = document.createElement('a');
        a.href = inHtmlFolder ? link.href : `html/${link.href}`;
        a.textContent = link.text;
        nav.appendChild(a);
      }
    });
  }
}
if (nav && ['Vendor', 'Administrator'].includes(user.role)) {
  if (!nav.querySelector('a[href$="manage-vendor.html"]')) {
    const shopLink = document.createElement('a');

    shopLink.href = window.location.pathname.includes('/html/')
      ? 'manage-vendor.html'
      : 'html/manage-vendor.html';

    shopLink.textContent = 'Shop';
    nav.appendChild(shopLink);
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

// Checks Neon connectivity on each page without changing the existing visual fallback.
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
    }
  } catch (error) {
    statusEl.textContent = 'DB Offline';
  }
}

initAuth();
checkDatabase();
