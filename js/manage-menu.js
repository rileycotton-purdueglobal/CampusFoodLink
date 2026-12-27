// Save as js/manage-menu.js. Read on page load; password only when saving.
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user;
  try { user = raw ? JSON.parse(raw) : null; } catch { user = null; }
  if (!user?.id || !['Vendor', 'Admin'].includes(user.role)) { location.replace('signin.html'); return; }
  const vendorId = user.role === 'Admin' ? new URLSearchParams(location.search).get('vendorId') : null;
  let items = [], categories = [], editingId = null, busy = false;
  const money = n => Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const feedback = message => { el('menu-feedback').textContent = message; };
  async function api(method = 'GET', payload = {}) {
    const params = new URLSearchParams({ userId: user.id });
    if (vendorId) params.set('vendorId', vendorId);
    const response = await fetch(method === 'GET' ? `/api/manage-menu?${params}` : '/api/manage-menu', {
      method,
      ...(method === 'GET' ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: user.id, ...(vendorId ? { vendorId } : {}), ...payload }) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.error || `Menu request failed (${response.status})`);
    return data;
  }
  function addCell(row, text) { const td = document.createElement('td'); td.textContent = text; row.append(td); return td; }
  function render() {
    const q = el('search-items').value.trim().toLowerCase();
    const category = el('filter-category').value;
    const availability = el('filter-availability').value;
    const visible = items.filter(i => i.name.toLowerCase().includes(q) &&
      (category === 'ALL' || i.categoryId === category) &&
      (availability === 'ALL' || String(i.isAvailable) === availability));
    const body = el('items-body'); body.replaceChildren();
    for (const item of visible) {
      const row = document.createElement('tr');
      const action = document.createElement('td');
      const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'btn'; edit.textContent = 'Edit';
      edit.addEventListener('click', () => openEditor(item)); action.append(edit); row.append(action);
      addCell(row, item.name); addCell(row, item.categoryName); addCell(row, money(item.price));
      addCell(row, item.isAvailable ? 'Available' : 'Unavailable'); body.append(row);
    }
    if (!visible.length) { const row = document.createElement('tr'); addCell(row, 'No menu items match these filters.').colSpan = 5; body.append(row); }
    el('item-count').textContent = `Showing ${visible.length} of ${items.length} items`;
  }
  async function load() {
    const data = await api();
    items = Array.isArray(data.items) ? data.items : [];
    categories = Array.isArray(data.categories) ? data.categories : [];
    el('menu-heading').textContent = `${data.vendorName} | Manage Menu`;
    const selected = el('filter-category').value;
    const filter = el('filter-category'); filter.replaceChildren(new Option('All Categories', 'ALL'));
    const used = new Set(items.map(i => i.categoryId));
    for (const c of categories.filter(c => used.has(c.id))) filter.append(new Option(c.name, c.id));
    filter.value = [...filter.options].some(o => o.value === selected) ? selected : 'ALL';
    render();
  }
  function openEditor(item = null) {
    editingId = item?.id || null;
    el('editor-title').textContent = item ? 'Edit Menu Item' : 'Add Menu Item';
    el('item-name').value = item?.name || '';
    el('item-price').value = item?.price ?? '';
    el('item-available').value = String(item?.isAvailable ?? true);
    const select = el('item-category'); select.replaceChildren(new Option('Select category', ''));
    for (const c of categories) select.append(new Option(c.name, c.id));
    select.value = item?.categoryId || '';
    el('item-password').value = '';
    el('editor').hidden = false; el('item-name').focus();
  }
  el('search-items').addEventListener('input', render);
  el('filter-category').addEventListener('change', render);
  el('filter-availability').addEventListener('change', render);
  el('clear-filters').addEventListener('click', () => { el('search-items').value = ''; el('filter-category').value = 'ALL'; el('filter-availability').value = 'ALL'; render(); });
  el('add-item').addEventListener('click', () => openEditor());
  el('cancel-item').addEventListener('click', () => { el('editor').hidden = true; el('item-password').value = ''; });
  el('item-form').addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    const price = el('item-price').value;
    if (!/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(price)) { feedback('Enter a nonnegative price with at most two decimal places.'); return; }
    const payload = { name: el('item-name').value.trim(), categoryId: el('item-category').value,
      price, isAvailable: el('item-available').value === 'true', currentPassword: el('item-password').value };
    if (!payload.name || !payload.categoryId) { feedback('Name and food category are required.'); return; }
    busy = true; el('save-item').disabled = true; feedback('Saving...');
    try {
      await api(editingId ? 'PATCH' : 'POST', editingId ? { itemId: editingId, ...payload } : payload);
      el('item-password').value = ''; el('editor').hidden = true;
      await load(); feedback('Menu item saved.');
    } catch (error) { feedback(error.message); }
    finally { busy = false; el('save-item').disabled = false; }
  });
  load().catch(error => { el('items-body').replaceChildren(); const row = document.createElement('tr'); addCell(row, error.message).colSpan = 5; el('items-body').append(row); feedback(error.message); });
})();
