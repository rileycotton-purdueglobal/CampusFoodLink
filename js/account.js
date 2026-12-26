// Account dashboard. Uses existing /api/account response; vendor/status fields require API enrichment.
(() => {
  'use strict';
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user;
  try { user = raw ? JSON.parse(raw) : null; } catch (_) { user = null; }
  if (!user?.id) return;
  const el = id => document.getElementById(id);
  const money = value => Number(value).toLocaleString('en-US', { style:'currency', currency:'USD' });
  let transactions = [];
  let activeVendor = 'ALL';
  el('account-heading').textContent = `${user.role || ''} Account`;
  el('profile-name').textContent = `${user.firstName || ''} ${user.lastName || ''}`.trim();
  el('profile-email').textContent = user.email || '';
  el('profile-role').textContent = user.role || '';
  el('profile-id').textContent = String(user.id).slice(0,8).toUpperCase();
  el('profile-avatar').textContent = `${(user.firstName || '?')[0]}${(user.lastName || '')[0] || ''}`.toUpperCase();
  // Preserve the current deposit feature for students only.
  el('add-funds-btn').hidden = user.role !== 'Student';

  function vendorOf(tx) { return tx.vendorName || tx.vendor_name || tx.vendor || null; }
  function renderTabs() {
    const names = [...new Set(transactions.map(vendorOf).filter(Boolean))].sort();
    const tabs = el('vendor-tabs'); tabs.replaceChildren();
    if (activeVendor !== 'ALL' && !names.includes(activeVendor)) activeVendor = 'ALL';
    for (const name of ['ALL', ...names]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'vendor-tab';
      button.textContent = name === 'ALL' ? 'All Vendors' : name;
      button.setAttribute('aria-pressed', String(activeVendor === name));
      button.addEventListener('click', () => { activeVendor = name; renderTabs(); renderTransactions(); });
      tabs.appendChild(button);
    }
  }
  function cell(row, text, className = '') {
    const td = document.createElement('td'); td.textContent = text;
    if (className) td.className = className;
    row.appendChild(td);
  }
  function renderTransactions() {
    const from = el('date-from').value;
    const to = el('date-to').value;
    const body = el('tx-table-body'); body.replaceChildren();
    if (from && to && from > to) {
      const row = document.createElement('tr'); cell(row, 'Start date must be on or before end date.');
      row.firstChild.colSpan = 5; body.appendChild(row); el('tx-count').textContent = ''; return;
    }
    const visible = transactions.filter(tx => {
      const date = new Date(tx.timestamp);
      if (Number.isNaN(date.getTime())) return false;
      const localDate = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
      return (!from || localDate >= from) && (!to || localDate <= to)
        && (activeVendor === 'ALL' || vendorOf(tx) === activeVendor);
    });
    for (const tx of visible) {
      const row = document.createElement('tr');
      const amount = Number(tx.amount);
      cell(row, new Date(tx.timestamp).toLocaleString());
      cell(row, String(tx.id || '').slice(0,8).toUpperCase());
      cell(row, vendorOf(tx) || tx.description || tx.transactiontype || 'Transaction');
      cell(row, `${amount < 0 ? '-' : '+'}${money(Math.abs(amount))}`, `amount ${amount < 0 ? 'debit' : 'credit'}`);
      cell(row, tx.status || 'Recorded', 'status');
      body.appendChild(row);
    }
    if (!visible.length) {
      const row = document.createElement('tr'); cell(row, 'No transactions match these filters.');
      row.firstChild.colSpan = 5; body.appendChild(row);
    }
    el('tx-count').textContent = `Showing ${visible.length} of ${transactions.length} loaded transactions`;
  }
  async function loadAccount() {
    el('account-error').textContent = '';
    try {
      const response = await fetch(`/api/account?userId=${encodeURIComponent(user.id)}`);
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Account unavailable');
      el('balance-amount').textContent = data.balance == null ? 'Unavailable' : money(data.balance);
      transactions = Array.isArray(data.transactions) ? data.transactions : [];
      renderTabs(); renderTransactions();
    } catch (error) { el('account-error').textContent = error.message; }
  }
  el('refresh-account-btn').addEventListener('click', loadAccount);
  el('date-from').addEventListener('change', renderTransactions);
  el('date-to').addEventListener('change', renderTransactions);
  el('clear-dates-btn').addEventListener('click', () => {
    el('date-from').value = ''; el('date-to').value = ''; renderTransactions();
  });
  el('add-funds-btn').addEventListener('click', async () => {
    const button = el('add-funds-btn'); button.disabled = true;
    try {
      const response = await fetch('/api/account', { method:'POST', headers:{ 'Content-Type':'application/json' },
        body:JSON.stringify({ userId:user.id, amount:25 }) });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Deposit failed');
      await loadAccount();
    } catch (error) { el('account-error').textContent = error.message; }
    finally { button.disabled = false; }
  });
  loadAccount();
})();
