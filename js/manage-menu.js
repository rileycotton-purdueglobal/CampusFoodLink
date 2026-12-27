// Save as js/manage-menu.js
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user;
  try { user = JSON.parse(raw || 'null'); } catch { user = null; }
  if (!user?.id || !['Vendor', 'Admin'].includes(user.role)) { location.replace('signin.html'); return; }
  const vendorId = user.role === 'Admin' ? new URLSearchParams(location.search).get('vendorId') : null;
  let items = [], categories = [], editingId = null, busy = false;
  const feedback = text => { el('menu-feedback').textContent = text; };
  const money = value => Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

  async function api(method = 'GET', payload = {}) {
    const params = new URLSearchParams({ userId: user.id });
    if (vendorId) params.set('vendorId', vendorId);
    const response = await fetch(method === 'GET' ? `/api/manage-menu?${params}` : '/api/manage-menu', {
      method,
      ...(method === 'GET' ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, ...(vendorId ? { vendorId } : {}), ...payload })
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.error || `Menu request failed (${response.status})`);
    return data;
  }

  function cell(row, text) {
    const td = document.createElement('td'); td.textContent = text; row.append(td); return td;
  }

  function render() {
    const search = el('search-items').value.trim().toLowerCase();
    const category = el('filter-category').value;
    const availability = el('filter-availability').value;
    const visible = items.filter(i => i.name.toLowerCase().includes(search) &&
      (category === 'ALL' || i.categoryId === category) &&
      (availability === 'ALL' || String(i.isAvailable) === availability));
    const body = el('items-body'); body.replaceChildren();
    for (const item of visible) {
      const row = document.createElement('tr');
      const action = document.createElement('td');
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'btn'; edit.textContent = 'Edit';
      edit.addEventListener('click', () => openEditor(item));
      action.append(edit); row.append(action);
      cell(row, item.name); cell(row, item.categoryName); cell(row, money(item.price));
      cell(row, item.isAvailable ? 'Available' : 'Unavailable'); body.append(row);
    }
    if (!visible.length) { const row = document.createElement('tr'); cell(row, 'No matching items.').colSpan = 5; body.append(row); }
    el('item-count').textContent = `Showing ${visible.length} of ${items.length} items`;
  }

  function renderCategories() {
    const body = el('category-table-body'); body.replaceChildren();
    for (const category of categories) {
      const row = document.createElement('tr');
      const action = document.createElement('td');
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'btn'; edit.textContent = 'Edit';
      // MenuCategories has no shop ownership field, so no row can safely be treated as shop-owned.
      edit.disabled = true;
      edit.style.backgroundColor = '#e2e8f0';
      edit.style.color = '#94a3b8';
      edit.style.cursor = 'not-allowed';
      edit.title = 'Shared category: editing unavailable until shop ownership is supported';
      action.append(edit); row.append(action);
      cell(row, category.name); cell(row, 'Shared'); body.append(row);
    }
    if (!categories.length) { const row = document.createElement('tr'); cell(row, 'No categories available.').colSpan = 3; body.append(row); }
    el('category-count').textContent = `Showing ${categories.length} categories`;
  }

  function categoryOptions() {
    const selected = el('item-category').value;
    const choice = el('item-category'); choice.replaceChildren(new Option('Select category', ''));
    for (const category of categories) choice.append(new Option(category.name, category.id));
    choice.value = categories.some(c => c.id === selected) ? selected : '';
    const filter = el('filter-category'), previous = filter.value;
    filter.replaceChildren(new Option('All Categories', 'ALL'));
    const used = new Set(items.map(i => i.categoryId));
    for (const category of categories.filter(c => used.has(c.id))) filter.append(new Option(category.name, category.id));
    filter.value = [...filter.options].some(o => o.value === previous) ? previous : 'ALL';
    renderCategories();
  }

  async function load() {
    const data = await api();
    items = Array.isArray(data.items) ? data.items : [];
    categories = Array.isArray(data.categories) ? data.categories : [];
    el('menu-heading').textContent = `${data.vendorName} | Manage Menu`;
    categoryOptions(); render();
  }

  function openEditor(item = null) {
    editingId = item?.id || null;
    el('editor-title').textContent = item ? 'Edit Menu Item' : 'Add Menu Item';
    el('item-name').value = item?.name || '';
    el('item-price').value = item?.price ?? '';
    el('item-available').value = String(item?.isAvailable ?? true);
    el('item-category').value = item?.categoryId || '';
    el('item-password').value = '';
    el('category-panel').hidden = true;
    el('editor').hidden = false;
    el('item-name').focus();
  }

  el('search-items').addEventListener('input', render);
  el('filter-category').addEventListener('change', render);
  el('filter-availability').addEventListener('change', render);
  el('clear-filters').addEventListener('click', () => {
    el('search-items').value = ''; el('filter-category').value = 'ALL';
    el('filter-availability').value = 'ALL'; render();
  });
  el('add-item').addEventListener('click', () => openEditor());
  el('cancel-item').addEventListener('click', () => {
    el('editor').hidden = true; el('category-panel').hidden = true;
  });
  el('manage-categories').addEventListener('click', () => {
    el('category-panel').hidden = false; renderCategories(); el('new-category-name').focus();
  });
  el('close-categories').addEventListener('click', () => { el('category-panel').hidden = true; });

  el('category-form').addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    busy = true; el('save-category').disabled = true;
    try {
      const result = await api('POST', {
        action: 'createCategory', categoryName: el('new-category-name').value.trim(),
        currentPassword: el('category-password').value
      });
      await load();
      if (result.createdCategoryId) el('item-category').value = result.createdCategoryId;
      el('new-category-name').value = ''; el('category-password').value = '';
      el('category-panel').hidden = true; feedback('Category added.');
    } catch (error) { feedback(error.message); }
    finally { busy = false; el('save-category').disabled = false; }
  });

  el('item-form').addEventListener('submit', async event => {
    event.preventDefault(); if (busy) return;
    const price = el('item-price').value;
    if (!/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/.test(price)) {
      feedback('Price must be nonnegative with at most two decimal places.'); return;
    }
    busy = true; el('save-item').disabled = true;
    try {
      await api(editingId ? 'PATCH' : 'POST', {
        ...(editingId ? { itemId: editingId } : {}),
        name: el('item-name').value.trim(), categoryId: el('item-category').value,
        price, isAvailable: el('item-available').value === 'true',
        currentPassword: el('item-password').value
      });
      el('item-password').value = ''; el('editor').hidden = true;
      await load(); feedback('Menu item saved.');
    } catch (error) { feedback(error.message); }
    finally { busy = false; el('save-item').disabled = false; }
  });

  load().catch(error => {
    const row = document.createElement('tr'); cell(row, error.message).colSpan = 5;
    el('items-body').replaceChildren(row); feedback(error.message);
  });
})();
