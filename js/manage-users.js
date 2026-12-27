// Save as js/manage-users.js. Listing only; CRUD follows after verification.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user;
  try { user = JSON.parse(raw || 'null'); } catch { user = null; }
  if (!user?.id || user.role !== 'Administrator') { location.replace('signin.html'); return; }
  let users = [], password = '';
  const feedback = text => { el('users-feedback').textContent = text; };
  function cell(row, text) { const td = document.createElement('td'); td.textContent = text; row.append(td); return td; }
  function render() {
    const search = el('search-users').value.trim().toLowerCase();
    const role = el('filter-role').value, status = el('filter-status').value;
    const visible = users.filter(u => {
      const fullName = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
      return (!search || fullName.includes(search) || String(u.email || '').toLowerCase().includes(search)) &&
        (role === 'ALL' || (u.roles || []).includes(role)) &&
        (status === 'ALL' || String(u.active) === status);
    });
    const body = el('users-body'); body.replaceChildren();
    for (const u of visible) {
      const row = document.createElement('tr');
      const action = document.createElement('td');
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'btn'; edit.textContent = 'Edit';
      edit.disabled = true; edit.title = 'User editing will be added in the next phase';
      edit.style.backgroundColor = '#e2e8f0'; edit.style.color = '#64748b'; edit.style.cursor = 'not-allowed';
      action.append(edit); row.append(action);
      cell(row, `${u.firstName || ''} ${u.lastName || ''}`.trim());
      cell(row, u.email || ''); cell(row, (u.roles || []).join(', '));
      cell(row, u.active ? 'Active' : 'Inactive'); cell(row, u.shopName || '');
      body.append(row);
    }
    if (!visible.length) { const row = document.createElement('tr'); cell(row, 'No users match these filters.').colSpan = 6; body.append(row); }
    el('users-count').textContent = `Showing ${visible.length} of ${users.length} users (up to 500 loaded)`;
  }
  async function load() {
    if (!password) { feedback('Enter your Administrator password first.'); return; }
    el('load-users').disabled = true; feedback('Loading users...');
    try {
      const response = await fetch('/api/manage-users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, password })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || `User request failed (${response.status})`);
      users = Array.isArray(data.users) ? data.users : [];
      el('users-workspace').hidden = false; render(); feedback('Users loaded.');
    } catch (error) { el('users-workspace').hidden = true; feedback(error.message); }
    finally { el('load-users').disabled = false; }
  }
  el('load-users').addEventListener('click', () => { password = el('admin-password').value; el('admin-password').value = ''; load(); });
  el('refresh-users').addEventListener('click', load);
  el('search-users').addEventListener('input', render);
  el('filter-role').addEventListener('change', render);
  el('filter-status').addEventListener('change', render);
  el('clear-users').addEventListener('click', () => {
    el('search-users').value = ''; el('filter-role').value = 'ALL'; el('filter-status').value = 'ALL'; render();
  });
})();
