// Save as js/manage-menu.js
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let user;
  for (const store of [localStorage, sessionStorage]) { try { user = JSON.parse(store.getItem('cfl_user') || 'null'); if (user?.id) break; } catch {} }
  if (!user?.id) { location.replace('signin.html'); return; }
  const roles = Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role];
  const isAdmin = roles.includes('Administrator');
  const urlShop = new URLSearchParams(location.search).get('shop');
  if (urlShop && isAdmin) sessionStorage.setItem('cfl_current_shop', urlShop);
  const shop = isAdmin ? (urlShop || sessionStorage.getItem('cfl_current_shop')) : null;
  if (isAdmin && !shop) {
    document.body.insertAdjacentHTML('beforeend', '<p role="status" style="padding:1rem">No shop selected. Choose Edit on a shop in Search.</p>');
    return;
  }
  const feedback = message => { $('menu-feedback').textContent = message; };
  let items = [], categories = [], editingId = null;
  const query = new URLSearchParams({ userId: user.id });
  if (shop) query.set('shop', shop);
  const context = () => ({ userId: user.id, ...(shop ? { shop } : {}) });
  async function request(method, body) {
    const response = await fetch(method === 'GET' ? `/api/manage-menu?${query}` : '/api/manage-menu', {
      method, ...(method === 'GET' ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...context(), ...body }) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw Error(data.error || 'Menu request failed');
    return data;
  }
  function render() {
    const text = $('search-items').value.trim().toLowerCase(), category = $('filter-category').value, availability = $('filter-availability').value;
    const filtered = items.filter(i => (!text || i.name.toLowerCase().includes(text)) && (category === 'ALL' || i.categoryId === category) && (availability === 'ALL' || String(i.isAvailable) === availability));
    $('items-body').replaceChildren();
    for (const item of filtered) {
      const tr = document.createElement('tr'), td = value => { const cell = document.createElement('td'); cell.textContent = value; tr.append(cell); return cell; };
      const action = td(''), button = document.createElement('button'); button.type = 'button'; button.className = 'btn'; button.textContent = 'Edit'; button.addEventListener('click', () => edit(item)); action.append(button);
      td(item.name); td(item.categoryName); td(Number(item.price).toFixed(2)); td(item.isAvailable ? 'Available' : 'Unavailable'); $('items-body').append(tr);
    }
    if (!filtered.length) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 5; td.textContent = 'No matching menu items.'; tr.append(td); $('items-body').append(tr); }
    $('item-count').textContent = `Showing ${filtered.length} of ${items.length} items`;
  }
  function fillCategories() {
    const selected = $('item-category').value, filter = $('filter-category').value;
    $('item-category').replaceChildren(); $('filter-category').replaceChildren(new Option('All Categories', 'ALL'));
    for (const c of categories) { $('item-category').add(new Option(c.name, c.id)); $('filter-category').add(new Option(c.name, c.id)); }
    $('item-category').value = selected; $('filter-category').value = filter;
  }
  function renderCategories() {
    $('category-table-body').replaceChildren();
    for (const c of categories) {
      const tr = document.createElement('tr');
      for (const value of ['Shared', c.name, 'Shared']) { const td = document.createElement('td'); td.textContent = value; tr.append(td); }
      $('category-table-body').append(tr);
    }
    $('category-count').textContent = `${categories.length} categories`;
  }
  async function load() {
    try { const data = await request('GET'); items = data.items || []; categories = data.categories || []; $('menu-heading').textContent = `Manage Menu: ${data.vendorName}`; fillCategories(); render(); renderCategories(); feedback(''); }
    catch (error) { feedback(error.message); }
  }
  function edit(item = null) {
    editingId = item?.id || null;
    $('editor-title').textContent = item ? 'Edit Menu Item' : 'Add Menu Item';
    $('item-name').value = item?.name || ''; $('item-category').value = item?.categoryId || categories[0]?.id || '';
    $('item-price').value = item?.price ?? ''; $('item-available').value = String(item?.isAvailable ?? true);
    $('item-password').value = ''; $('editor').hidden = false; $('editor').scrollIntoView({ block: 'nearest' });
  }
  $('add-item').addEventListener('click', () => edit());
  $('cancel-item').addEventListener('click', () => { $('editor').hidden = true; });
  $('item-form').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await request(editingId ? 'PATCH' : 'POST', { ...(editingId ? { itemId: editingId } : {}), name: $('item-name').value.trim(), categoryId: $('item-category').value, price: $('item-price').value, isAvailable: $('item-available').value === 'true', currentPassword: undefined });
      $('editor').hidden = true; await load(); feedback('Menu item saved.');
    } catch (error) { feedback(error.message); }
  });
  $('manage-categories').addEventListener('click', () => { $('category-panel').hidden = false; renderCategories(); });
  $('close-categories').addEventListener('click', () => { $('category-panel').hidden = true; });
  $('category-form').addEventListener('submit', async e => {
    e.preventDefault();
    try { await request('POST', { action: 'createCategory', categoryName: $('new-category-name').value.trim(), currentPassword: undefined }); $('new-category-name').value = ''; $('category-password').value = ''; await load(); feedback('Category added.'); }
    catch (error) { feedback(error.message); }
  });
  for (const id of ['search-items', 'filter-category', 'filter-availability']) $(id).addEventListener(id === 'search-items' ? 'input' : 'change', render);
  $('clear-filters').addEventListener('click', () => { $('search-items').value = ''; $('filter-category').value = 'ALL'; $('filter-availability').value = 'ALL'; render(); });
  for(const id of ['item-password','category-password']){const input=$(id);if(input){input.required=false;input.closest('label')?.setAttribute('hidden','');}}
  load();
})();
