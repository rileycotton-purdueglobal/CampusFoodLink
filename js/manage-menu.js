// CampusFoodLink Manage Menu UI. Password stays only in page memory.
(() => {
  const $ = id => document.getElementById(id);
  const state = { userId: null, password: '', vendorId: null, items: [], categories: [], editing: null };
  const msg = (text, error = false) => { $('status').textContent = text; $('status').className = error ? 'error' : 'success'; };
  function currentUser() {
    for (const store of [sessionStorage, localStorage]) {
      try { const raw = store.getItem('cfl_user'); if (raw) { const u = JSON.parse(raw); if (u?.id) return u; } } catch {}
    }
    return null;
  }
  async function api(method, payload = {}) {
    const params = method === 'GET' ? `?userId=${encodeURIComponent(state.userId)}` : '';
    const response = await fetch(`/api/manage-menu${params}`, {
      method, headers: { 'x-vendor-password': state.password, ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }) },
      ...(method === 'GET' ? {} : { body: JSON.stringify({ userId: state.userId, ...payload }) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  }
  async function loadCuisines() {
    const host = $('cuisines');
    try {
      const response = await fetch(`/api/manage-cuisines?userId=${encodeURIComponent(state.userId)}`, {
        headers: { 'x-vendor-password': state.password }
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Unable to load cuisines');
      host.replaceChildren();
      const current = document.createElement('p');
      current.textContent = data.assigned.length ? data.assigned.map(c => c.name).join(', ') : 'No cuisines assigned.';
      host.append(current);
      const note = document.createElement('p'); note.className = 'manage-meta';
      note.textContent = 'Available classifications: ' + data.available.map(c => c.name).join(', ');
      host.append(note);
    } catch (e) { host.textContent = `Cuisine lookup: ${e.message}`; }
  }
  function render() {
    const host = $('items'); host.replaceChildren();
    if (!state.items.length) { const p = document.createElement('p'); p.textContent = 'No menu items yet.'; host.append(p); return; }
    for (const item of state.items) {
      const row = document.createElement('div'); row.className = 'manage-row';
      const info = document.createElement('div');
      const title = document.createElement('strong'); title.textContent = item.name;
      const detail = document.createElement('div'); detail.className = 'manage-meta';
      detail.textContent = `${item.categoryName} · $${Number(item.price).toFixed(2)} · ${item.isAvailable ? 'Available' : 'Unavailable'}`;
      info.append(title, detail);
      const actions = document.createElement('div');
      const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Edit'; edit.className = 'btn'; edit.addEventListener('click', () => showEditor(item));
      const toggle = document.createElement('button'); toggle.type = 'button'; toggle.textContent = item.isAvailable ? 'Disable' : 'Enable';
      toggle.addEventListener('click', async () => {
        toggle.disabled = true;
        try { await api('PATCH', { itemId: item.id, isAvailable: !item.isAvailable }); await load(false); msg(`${item.name} updated.`); }
        catch (e) { msg(e.message, true); toggle.disabled = false; }
      });
      actions.append(edit, document.createTextNode(' '), toggle); row.append(info, actions); host.append(row);
    }
  }
  function showEditor(item = null) {
    state.editing = item?.id || null;
    $('editorTitle').textContent = item ? 'Edit menu item' : 'Add menu item';
    $('name').value = item?.name || '';
    $('price').value = item?.price ?? '';
    $('available').value = String(item?.isAvailable ?? true);
    $('category').replaceChildren();
    const placeholder = new Option('Select a food category', ''); $('category').append(placeholder);
    for (const c of state.categories) $('category').append(new Option(c.name, c.id));
    $('category').value = item?.categoryId || '';
    $('editor').hidden = false; $('name').focus();
  }
  async function load(readPassword = true) {
    if (readPassword) state.password = $('password').value;
    if (!state.password) { msg('Enter your vendor password first.', true); return; }
    $('load').disabled = true; msg('Loading menu…');
    try {
      const data = await api('GET');
      state.items = data.items; state.categories = data.categories; state.vendorId = data.vendorId;
      $('vendorName').textContent = `${data.vendorName} · Manage Menu`;
      $('workspace').hidden = false; $('editor').hidden = true; render(); await loadCuisines(); msg('Menu loaded.');
    } catch (e) { $('workspace').hidden = true; msg(e.message, true); }
    finally { $('load').disabled = false; }
  }
  const user = currentUser();
  if (!user) { msg('Sign in to CampusFoodLink before managing a menu.', true); $('load').disabled = true; }
  else state.userId = user.id;
  $('load').addEventListener('click', () => load());
  $('new').addEventListener('click', () => showEditor());
  $('cancel').addEventListener('click', () => { $('editor').hidden = true; });
  $('itemForm').addEventListener('submit', async e => {
    e.preventDefault();
    const price = $('price').value;
    if (!/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(price)) { msg('Enter a nonnegative price with at most two decimal places.', true); return; }
    const payload = { name: $('name').value.trim(), categoryId: $('category').value, price, isAvailable: $('available').value === 'true' };
    if (!payload.name || !payload.categoryId) { msg('Name and food category are required.', true); return; }
    $('save').disabled = true;
    try { await api(state.editing ? 'PATCH' : 'POST', state.editing ? { itemId: state.editing, ...payload } : payload); await load(false); msg('Menu item saved.'); }
    catch (err) { msg(err.message, true); }
    finally { $('save').disabled = false; }
  });
})();