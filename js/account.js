const rawUser = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
const sessionUser = rawUser ? JSON.parse(rawUser) : null;

// Loads the signed-in profile, student balance, and recent transaction history from the account API.
async function loadAccountPage() {
  if (!sessionUser) return;

  document.getElementById('account-heading').textContent = `${sessionUser.role} Account`;
  document.getElementById('profile-name').textContent = `${sessionUser.firstName} ${sessionUser.lastName}`;
  document.getElementById('profile-email').textContent = sessionUser.email;
  document.getElementById('profile-role').textContent = sessionUser.role;
  document.getElementById('profile-id').textContent = sessionUser.id.slice(0, 8).toUpperCase();

  const balanceCard = document.getElementById('balance-card');
  const balanceAmountEl = document.getElementById('balance-amount');
  const txListEl = document.getElementById('tx-list');

  if (sessionUser.role !== 'Student') {
    balanceCard.hidden = true;
  }

  try {
    const res = await fetch(`/api/account?userId=${encodeURIComponent(sessionUser.id)}`);
    const data = await res.json();

    if (!data.ok) return;

    if (sessionUser.role === 'Student' && data.balance !== null) {
      balanceAmountEl.textContent = `$${data.balance.toFixed(2)}`;
    }

    if (data.transactions && data.transactions.length > 0) {
      txListEl.innerHTML = data.transactions
        .map((tx) => {
          const amt = Number(tx.amount);
          const sign = amt >= 0 ? '+' : '-';
          const dateStr = new Date(tx.timestamp).toLocaleDateString();
          return `<p style="margin-bottom: 8px; font-size: 14px;">
            <strong>${tx.transactiontype}</strong> (${dateStr}):
            <span class="${amt >= 0 ? 'green' : ''}">${sign}$${Math.abs(amt).toFixed(2)}</span>
          </p>`;
        })
        .join('');
    } else {
      txListEl.innerHTML = '<p style="font-size: 14px;">No transactions yet.</p>';
    }
  } catch (err) {
    balanceAmountEl.textContent = 'Unavailable';
  }
}

const addFundsBtn = document.getElementById('add-funds-btn');
if (addFundsBtn && sessionUser) {
  // Adds a fixed $25 deposit and refreshes the balance and transaction activity.
  addFundsBtn.addEventListener('click', async () => {
    addFundsBtn.disabled = true;
    addFundsBtn.textContent = 'Adding...';

    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: sessionUser.id, amount: 25 })
      });
      const data = await res.json();

      if (data.ok) {
        document.getElementById('balance-amount').textContent = `$${data.balance.toFixed(2)}`;
        await loadAccountPage();
      }
    } finally {
      addFundsBtn.disabled = false;
      addFundsBtn.textContent = 'Add $25.00 Funds';
    }
  });
}

loadAccountPage();
