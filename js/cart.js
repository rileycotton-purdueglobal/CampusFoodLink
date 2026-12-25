// CampusFoodLink+ shopping cart UI.
// API contract proposed here; api/cart.js must implement it before this page is functional.
(() => {
  'use strict';

  const rawUser = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let sessionUser = null;
  try { sessionUser = rawUser ? JSON.parse(rawUser) : null; } catch (_) { /* invalid session */ }
  if (!sessionUser?.id) {
    window.location.replace('signin.html');
    return;
  }

  const el = (id) => document.getElementById(id);
  const itemsEl = el('cart-items');
  const emptyEl = el('cart-empty');
  const summaryEl = el('cart-summary');
  const checkoutBtn = el('checkout-btn');
  const messageEl = el('cart-message');
  const money = (value) => new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD'
  }).format(Number(value));
  let busy = false;
  let cart = null;

  function showMessage(text, isError = false) {
    messageEl.textContent = text;
    messageEl.style.color = isError ? '#b91c1c' : '';
  }

  async function request(method, payload) {
    const url = method === 'GET'
      ? `/api/cart?userId=${encodeURIComponent(sessionUser.id)}`
      : '/api/cart';
    let response;
    try {
      response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(method === 'GET' ? {} : { body: JSON.stringify({ userId: sessionUser.id, ...payload }) })
      });
    } catch (_) {
      throw new Error('Unable to connect. Please try again.');
    }
    let data;
    try { data = await response.json(); } catch (_) {
      throw new Error('The server returned an invalid response.');
    }
    if (!response.ok || !data.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function actionButton(label, action, orderId, itemId, disabled = false) {
    const button = node('button', label, 'btn');
    button.type = 'button';
    button.dataset.action = action;
    button.dataset.orderId = orderId;
    button.dataset.itemId = itemId;
    button.disabled = disabled;
    button.setAttribute('aria-label', label);
    return button;
  }

  function render() {
    itemsEl.replaceChildren();
    const orders = cart?.orders || [];
    const hasItems = orders.some((order) => order.items?.length);
    emptyEl.hidden = hasItems;
    summaryEl.hidden = !hasItems;
    if (!hasItems) return;

    let itemCount = 0;
    for (const order of orders) {
      if (!order.items?.length) continue;
      const group = node('section', undefined, 'card');
      group.appendChild(node('h2', order.vendorName));
      for (const item of order.items) {
        itemCount += Number(item.quantity);
        const row = node('div', undefined, 'cart-item');
        row.appendChild(node('h3', item.itemName));
        row.appendChild(node('p', `${money(item.unitPrice)} each`));
        row.appendChild(node('p', `Line total: ${money(item.lineTotal)}`));
        const controls = node('div', undefined, 'cart-controls');
        controls.appendChild(actionButton('Decrease quantity', 'decrease', order.orderId, item.orderItemId, item.quantity <= 1));
        controls.appendChild(node('span', ` Quantity: ${item.quantity} `));
        controls.appendChild(actionButton('Increase quantity', 'increase', order.orderId, item.orderItemId));
        controls.appendChild(actionButton('Remove', 'remove', order.orderId, item.orderItemId));
        row.appendChild(controls);
        group.appendChild(row);
      }
      group.appendChild(node('p', `Vendor subtotal: ${money(order.subtotal)}`));
      itemsEl.appendChild(group);
    }

    el('cart-item-count').textContent = String(itemCount);
    el('cart-total').textContent = money(cart.total);
    el('cart-balance').textContent = cart.balance == null ? 'Unavailable' : money(cart.balance);
    const enough = cart.balance != null && Number(cart.balance) >= Number(cart.total);
    el('cart-balance-warning').hidden = enough;
    checkoutBtn.disabled = busy || !enough;
  }

  async function loadCart() {
    const data = await request('GET');
    // Expected response: { ok, orders: [{orderId, vendorId, vendorName,
    // subtotal, items: [{orderItemId, itemName, quantity, unitPrice, lineTotal}]}],
    // total, balance }.
    cart = data;
    render();
  }

  async function runAction(method, payload, successMessage) {
    if (busy) return;
    busy = true;
    checkoutBtn.disabled = true;
    showMessage('Updating cart...');
    try {
      await request(method, payload);
      await loadCart();
      showMessage(successMessage);
    } catch (error) {
      showMessage(error.message, true);
    } finally {
      busy = false;
      if (cart) render();
    }
  }

  itemsEl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || busy) return;
    const { action, orderId, itemId } = button.dataset;
    const order = cart?.orders?.find((o) => o.orderId === orderId);
    const item = order?.items?.find((i) => i.orderItemId === itemId);
    if (!item) return;
    if (action === 'remove') {
      runAction('DELETE', { orderId, orderItemId: itemId }, 'Item removed.');
    } else if (action === 'increase' || action === 'decrease') {
      const quantity = Number(item.quantity) + (action === 'increase' ? 1 : -1);
      if (quantity < 1) return;
      runAction('PATCH', { orderId, orderItemId: itemId, quantity }, 'Cart updated.');
    }
  });

  checkoutBtn.addEventListener('click', async () => {
    if (busy || !cart?.orders?.length) return;
    busy = true;
    checkoutBtn.disabled = true;
    showMessage('Processing checkout...');
    try {
      // One request: server validates and atomically transfers all vendor payments.
      const data = await request('POST', { action: 'checkout' });
      await loadCart();
      showMessage(data.message || 'Order submitted successfully.');
    } catch (error) {
      showMessage(error.message, true);
    } finally {
      busy = false;
      if (cart) render();
    }
  });

  loadCart().catch((error) => {
    itemsEl.replaceChildren();
    showMessage(error.message, true);
  });
})();
