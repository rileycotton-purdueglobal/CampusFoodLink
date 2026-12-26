// Cart page: quantities are edited directly. Enter 0 to remove an item.
(() => {
  'use strict';
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user;
  try { user = raw ? JSON.parse(raw) : null; } catch (_) { user = null; }
  if (!user?.id) { window.location.replace('signin.html'); return; }

  const el = id => document.getElementById(id);
  const itemsEl = el('cart-items');
  const emptyEl = el('cart-empty');
  const summaryEl = el('cart-summary');
  const checkoutBtn = el('checkout-btn');
  const messageEl = el('cart-message');
  const money = value => Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  let cart = null;
  let busy = false;

  function message(text, error = false) {
    messageEl.textContent = text;
    messageEl.style.color = error ? '#b91c1c' : '';
  }
  async function request(method, payload) {
    const url = method === 'GET' ? `/api/cart?userId=${encodeURIComponent(user.id)}` : '/api/cart';
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(method === 'GET' ? {} : { body: JSON.stringify({ userId: user.id, ...payload }) })
      });
    } catch (_) { throw new Error('Unable to connect. Please try again.'); }
    let data;
    try { data = await response.json(); } catch (_) { throw new Error('Invalid server response.'); }
    if (!response.ok || !data.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }
  function node(tag, text, className) {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    if (className) n.className = className;
    return n;
  }
  function render() {
    itemsEl.replaceChildren();
    const orders = cart?.orders || [];
    const hasItems = orders.some(o => o.items?.length);
    emptyEl.hidden = hasItems;
    summaryEl.hidden = !hasItems;
    if (!hasItems) return;

    let count = 0;
    for (const order of orders) {
      if (!order.items?.length) continue;
      const group = node('section', undefined, 'card');
      group.appendChild(node('h2', order.vendorName));
      for (const item of order.items) {
        count += Number(item.quantity);
        const row = node('div', undefined, 'cart-item');
        row.appendChild(node('h3', item.itemName));
        row.appendChild(node('p', `${money(item.unitPrice)} each`));
        row.appendChild(node('p', `Line total: ${money(item.lineTotal)}`));

        const controls = node('div', undefined, 'cart-controls');
        const label = node('label', 'Quantity: ');
        const input = document.createElement('input');
        input.type = 'number';
        input.min = '0';
        input.max = '99';
        input.step = '1';
        input.value = String(item.quantity);
        input.dataset.orderId = order.orderId;
        input.dataset.itemId = item.orderItemId;
        input.setAttribute('aria-label', `Quantity for ${item.itemName} from ${order.vendorName}`);
        input.style.cssText = 'width:5rem;padding:.4rem;border:1px solid #94a3b8;border-radius:6px;margin-left:.5rem;';
        label.appendChild(input);
        controls.appendChild(label);
        controls.appendChild(node('small', ' Set to 0 to remove.'));
        row.appendChild(controls);
        group.appendChild(row);
      }
      group.appendChild(node('p', `Vendor subtotal: ${money(order.subtotal)}`));
      itemsEl.appendChild(group);
    }
    el('cart-item-count').textContent = String(count);
    el('cart-total').textContent = money(cart.total);
    el('cart-balance').textContent = cart.balance == null ? 'Unavailable' : money(cart.balance);
    const enough = cart.balance != null && Number(cart.balance) >= Number(cart.total);
    el('cart-balance-warning').hidden = enough;
    checkoutBtn.disabled = busy || !enough;
  }
  async function loadCart() {
    cart = await request('GET');
    render();
  }
  async function changeQuantity(input) {
    if (busy) return;
    const orderId = input.dataset.orderId;
    const orderItemId = input.dataset.itemId;
    const item = cart?.orders?.find(o => o.orderId === orderId)?.items?.find(i => i.orderItemId === orderItemId);
    if (!item) return;
    const rawValue = input.value.trim();
    const quantity = Number(rawValue);
    if (rawValue === '' || !Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
      message('Enter a whole-number quantity from 0 to 99.', true);
      input.value = String(item.quantity);
      return;
    }
    if (quantity === Number(item.quantity)) return;
    busy = true;
    checkoutBtn.disabled = true;
    input.disabled = true;
    message('Updating cart...');
    try {
      if (quantity === 0) {
        await request('DELETE', { orderId, orderItemId });
      } else {
        await request('PATCH', { orderId, orderItemId, quantity });
      }
      await loadCart();
      message(quantity === 0 ? 'Item removed.' : 'Quantity updated.');
    } catch (error) {
      message(error.message, true);
      input.disabled = false;
      input.value = String(item.quantity);
    } finally {
      busy = false;
      if (cart) render();
    }
  }
  // Change commits on blur or Enter. No API request on every keystroke.
  itemsEl.addEventListener('change', event => {
    if (event.target.matches('input[data-item-id]')) changeQuantity(event.target);
  });
  itemsEl.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target.matches('input[data-item-id]')) {
      event.preventDefault();
      event.target.blur();
    }
  });
  checkoutBtn.addEventListener('click', async () => {
    if (busy || !cart?.orders?.length) return;
    busy = true;
    checkoutBtn.disabled = true;
    message('Processing checkout...');
    try {
      const data = await request('POST', { action: 'checkout' });
      await loadCart();
      message(data.message || 'Order submitted successfully.');
    } catch (error) { message(error.message, true); }
    finally { busy = false; if (cart) render(); }
  });
  loadCart().catch(error => {
    itemsEl.replaceChildren();
    message(error.message, true);
  });
})();
