// 1. Show signed-in user and handle Sign Out
function initAuth() {
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  const userBadge = document.getElementById('user-badge');
  const signoutBtn = document.getElementById('signout-btn');

  if (raw && userBadge) {
    const user = JSON.parse(raw);
    userBadge.textContent = `${user.firstName} (${user.role})`;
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

// 2. Check if the Neon database is connected on every page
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
