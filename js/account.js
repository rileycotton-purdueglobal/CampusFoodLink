// Frontend for account.html. Save this file as js/account.js in the project.
(() => {
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user;
  try { user = raw ? JSON.parse(raw) : null; } catch (_) { user = null; }
  if (!user?.id) return;
  const el = id => document.getElementById(id);
  const money = value => Number(value).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  let transactions = [];
  let selectedVendor = 'ALL';
  let truncated = false;
  el('account-heading').textContent = `${user.role || ''} Account`;
  el('profile-name').textContent = `${user.firstName || ''} ${user.lastName || ''}`.trim();
  el('profile-email').textContent = user.email || '';
  el('profile-role').textContent = user.role || '';
  el('profile-id').textContent = String(user.id).slice(0, 8).toUpperCase();
  el('profile-avatar').textContent = `${(user.firstName || '?')[0]}${(user.lastName || '')[0] || ''}`.toUpperCase();
  el('add-funds-btn').hidden = user.role !== 'Student';

  const vendorOf = tx => tx.vendorName || null;
  function renderTabs() {
    const vendors = [...new Set(transactions.map(vendorOf).filter(Boolean))].sort();
    if (selectedVendor !== 'ALL' && !vendors.includes(selectedVendor)) selectedVendor = 'ALL';
    const tabs = el('vendor-tabs'); tabs.replaceChildren();
    for (const name of ['ALL', ...vendors]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'vendor-tab';
      button.textContent = name === 'ALL' ? 'All Vendors' : name;
      button.setAttribute('aria-pressed', String(selectedVendor === name));
      button.addEventListener('click', () => { selectedVendor = name; renderTabs(); renderTransactions(); });
      tabs.appendChild(button);
    }
  }
  function addCell(row, text, className = '') {
    const cell = document.createElement('td'); cell.textContent = text;
    if (className) cell.className = className;
    row.appendChild(cell);
  }
  function renderTransactions() {
    const from = el('date-from').value, to = el('date-to').value;
    const body = el('tx-table-body'); body.replaceChildren();
    if (from && to && from > to) {
      const row = document.createElement('tr'); addCell(row, 'Start date must be on or before end date.');
      row.firstChild.colSpan = 5; body.appendChild(row); el('tx-count').textContent = ''; return;
    }
    const filtered = transactions.filter(tx => {
      const date = new Date(tx.timestamp);
      if (Number.isNaN(date.getTime())) return false;
      const localDate = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
      return (!from || localDate >= from) && (!to || localDate <= to) &&
        (selectedVendor === 'ALL' || vendorOf(tx) === selectedVendor);
    });
    for (const tx of filtered) {
      const row = document.createElement('tr');
      const amount = Number(tx.amount);
      addCell(row, new Date(tx.timestamp).toLocaleString());
      addCell(row, String(tx.id || '').slice(0,8).toUpperCase());
      addCell(row, vendorOf(tx) || tx.transactiontype || 'Transaction');
      addCell(row, `${amount < 0 ? '-' : '+'}${money(Math.abs(amount))}`, `amount ${amount < 0 ? 'debit' : 'credit'}`);
      addCell(row, tx.status || 'Recorded', 'status');
      body.appendChild(row);
    }
    if (!filtered.length) {
      const row = document.createElement('tr'); addCell(row, 'No transactions match these filters.');
      row.firstChild.colSpan = 5; body.appendChild(row);
    }
    el('tx-count').textContent = `Showing ${filtered.length} of ${transactions.length} loaded transactions${truncated ? ' (most recent 1,000 only)' : ''}`;
  }
  async function loadAccount() {
    el('account-error').textContent = '';
    try {
      const response = await fetch(`/api/account?userId=${encodeURIComponent(user.id)}`);
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Account unavailable');
      el('balance-amount').textContent = data.balance == null ? 'Unavailable' : money(data.balance);
      if (data.balanceLastUpdated) el('balance-updated').textContent = `Last updated: ${new Date(data.balanceLastUpdated).toLocaleString()}`;
      transactions = Array.isArray(data.transactions) ? data.transactions : [];
      truncated = Boolean(data.hasMoreTransactions);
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
