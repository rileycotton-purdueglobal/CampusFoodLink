// Save as js/manage-users.js. User listing and basic profile editing.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user;
  try { user = JSON.parse(raw || 'null'); } catch { user = null; }
  if (!user?.id || user.role !== 'Administrator') { location.replace('signin.html'); return; }
  let users = [], vendors = [], password = '';
  const selectedRoles = () => [['role-student','Student'], ['role-vendor','Vendor'], ['role-admin','Administrator']].filter(([id]) => el(id).checked).map(([,role]) => role);
  function updateVendorVisibility() { el('vendor-association').hidden = !el('role-vendor').checked; }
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
      edit.addEventListener('click', () => openEditor(u));
      action.append(edit); row.append(action);
      cell(row, `${u.firstName || ''} ${u.lastName || ''}`.trim());
      cell(row, u.email || ''); cell(row, (u.roles || []).join(', '));
      cell(row, u.active ? 'Active' : 'Inactive'); cell(row, u.shopName || '');
      body.append(row);
    }
    if (!visible.length) { const row = document.createElement('tr'); cell(row, 'No users match these filters.').colSpan = 6; body.append(row); }
    el('users-count').textContent = `Showing ${visible.length} of ${users.length} users (up to 500 loaded)`;
  }
  function openEditor(u) {
    el('edit-id').value = u.id;
    el('edit-first').value = u.firstName || '';
    el('edit-last').value = u.lastName || '';
    el('edit-email').value = u.email || '';
    el('edit-phone').value = u.phone || '';
    el('edit-active').checked = Boolean(u.active);
    for (const [id, role] of [['role-student','Student'], ['role-vendor','Vendor'], ['role-admin','Administrator']]) el(id).checked = (u.roles || []).includes(role);
    el('edit-feedback').textContent = '';
    const select = el('edit-vendor'); select.replaceChildren();
    select.add(new Option('Please choose a Vendor', ''));
    for (const v of vendors) select.add(new Option(v.name, v.id));
    if (u.vendorId && !vendors.some(v => v.id === u.vendorId)) {
      select.add(new Option('Previously assigned vendor (inactive)', u.vendorId));
      el('vendor-help').textContent = 'This vendor is inactive. Choose an active Vendor before saving.';
    } else el('vendor-help').textContent = '';
    select.value = u.vendorId || '';
    updateVendorVisibility();
    el('user-editor').hidden = false;
    el('user-editor').style.display = 'block';
    el('user-editor').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function closeEditor() { el('user-editor').hidden = true; el('user-editor').style.display = 'none'; }
  el('role-vendor').addEventListener('change', updateVendorVisibility);
  el('cancel-edit').addEventListener('click', closeEditor);
  el('user-editor').addEventListener('submit', async event => {
    event.preventDefault();
    if (el('role-vendor').checked && !el('edit-vendor').value) {
      el('edit-feedback').textContent = 'Please choose a Vendor.'; el('edit-vendor').focus(); return;
    }
    const save = el('user-editor').querySelector('[type="submit"]'); save.disabled = true;
    try {
      const response = await fetch('/api/manage-users', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({
        action: 'update', userId: user.id, password, targetId: el('edit-id').value,
        firstName: el('edit-first').value.trim(), lastName: el('edit-last').value.trim(),
        email: el('edit-email').value.trim(), phone: el('edit-phone').value.trim(), active: el('edit-active').checked,
        roles: selectedRoles(), vendorId: el('role-vendor').checked ? el('edit-vendor').value : null
      }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || 'Update failed');
      closeEditor(); await load(); feedback('User updated successfully.');
    } catch (error) { feedback(error.message); el('edit-feedback').textContent = 'Unable to save: ' + error.message; }
    finally { save.disabled = false; }
  });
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
      vendors = Array.isArray(data.vendors) ? data.vendors : [];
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
