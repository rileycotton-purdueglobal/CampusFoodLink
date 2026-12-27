// Shows the signed-in identity across pages and clears browser session storage on sign-out.
function initAuth() {
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  const userBadge = document.getElementById('user-badge');
  const signoutBtn = document.getElementById('signout-btn');

  if (raw && userBadge) {
    const user = JSON.parse(raw);
    userBadge.textContent = `${user.firstName} (${user.role})`;
  }

  // Add the shared Manage Shop link for signed-in vendors only.
  const nav = document.querySelector('.nav-links');
  if (nav) {
    let user = null;
    try { user = raw ? JSON.parse(raw) : null; } catch (_) { /* Ignore invalid login state. */ }
    const existing = document.getElementById('manage-shop-link');
    if (user?.role === 'Vendor') {
      const link = existing || document.createElement('a');
      link.id = 'manage-shop-link';
      link.textContent = 'Manage Shop';
      const inHtmlFolder = window.location.pathname.includes('/html/');
      link.href = inHtmlFolder ? 'manage-vendor.html' : 'html/manage-vendor.html';
      if (window.location.pathname.endsWith('/manage-vendor.html')) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      }
      if (!existing) nav.appendChild(link);
    } else if (existing) {
      existing.remove();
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
