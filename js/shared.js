// Check if the Neon database is connected on every page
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

checkDatabase();
