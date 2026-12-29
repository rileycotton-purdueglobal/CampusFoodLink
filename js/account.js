// Save as js/account.js. Profile edits require the current password until sessions are deployed.
(() => {
  'use strict';
  const storage = localStorage.getItem('cfl_user') ? localStorage : sessionStorage;
  let user;
  try { user = JSON.parse(storage.getItem('cfl_user')); } catch (_) { return; }
  if (!user?.id) return;
  const el = id => document.getElementById(id);
  const money = value => Number(value).toLocaleString('en-US', {style:'currency',currency:'USD'});
  let profile = null, transactions = [], selectedVendor = 'ALL', truncated = false, saving = false;
  el('account-heading').textContent = `${user.role || ''} Account`;
  el('profile-role').textContent = user.role || '';
  el('profile-id').textContent = String(user.id).slice(0,8).toUpperCase();
  el('add-funds-btn').hidden = user.role !== 'Student';
  if (user.vendorId) { el('profile-vendor-line').hidden = false; el('profile-vendor-id').textContent = user.vendorId; }

  function displayProfile(p) {
    el('profile-name').textContent = `${p.firstname || ''} ${p.lastname || ''}`.trim();
    el('profile-email').textContent = p.primaryemailaddress || '';
    el('profile-phone').textContent = p.mobilephone || 'Not provided';
    el('profile-student-email').textContent = p.studentemailaddress || 'Not set';
    el('profile-avatar').textContent = `${(p.firstname || '?')[0]}${(p.lastname || '')[0] || ''}`.toUpperCase();
  }
  function toggleEdit(open) {
    el('profile-edit-form').hidden = !open;
    el('edit-profile-btn').hidden = open;
    el('profile-feedback').textContent = '';
    if (open && profile) {
      el('edit-first').value = profile.firstname || '';
      el('edit-last').value = profile.lastname || '';
      el('edit-phone').value = profile.mobilephone || '';
      el('edit-email').value = profile.primaryemailaddress || '';
      el('edit-password').value = '';
      el('edit-first').focus();
    } else { el('edit-password').value = ''; }
  }
  el('edit-profile-btn').addEventListener('click', () => toggleEdit(true));
  el('cancel-profile-btn').addEventListener('click', () => toggleEdit(false));
  el('profile-edit-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    saving = true; el('save-profile-btn').disabled = true;
    
    const feedback = el('profile-feedback'); feedback.textContent = 'Saving profile...';
    try {
      const response = await fetch('/api/account', {
        method:'PATCH', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({userId:user.id,
          firstName:el('edit-first').value.trim(),lastName:el('edit-last').value.trim(),
          mobilePhone:el('edit-phone').value.trim(),primaryEmail:el('edit-email').value.trim()})
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || 'Unable to save profile');
      profile = data.user;
      displayProfile(profile);
      user = {...user,firstName:profile.firstname,lastName:profile.lastname,email:profile.primaryemailaddress};
      storage.setItem('cfl_user', JSON.stringify(user));
      toggleEdit(false);
      feedback.textContent = 'Profile updated successfully.';
    } catch (error) { feedback.textContent = error.message; }
    finally { saving = false; el('save-profile-btn').disabled = false; el('edit-password').value = ''; }
  });

  function renderTabs() {
    const vendors = [...new Set(transactions.map(t => t.vendorName).filter(Boolean))].sort();
    if (selectedVendor !== 'ALL' && !vendors.includes(selectedVendor)) selectedVendor = 'ALL';
    const tabs = el('vendor-tabs'); tabs.replaceChildren();
    for (const name of ['ALL',...vendors]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'vendor-tab';
      button.textContent = name === 'ALL' ? 'All Vendors' : name;
      button.setAttribute('aria-pressed', String(selectedVendor === name));
      button.addEventListener('click', () => {selectedVendor=name;renderTabs();renderTransactions();});
      tabs.appendChild(button);
    }
  }
  function td(row,text,cls='') { const c=document.createElement('td');c.textContent=text;c.className=cls;row.appendChild(c);return c; }
  function renderTransactions() {
    const from=el('date-from').value,to=el('date-to').value,body=el('tx-table-body');body.replaceChildren();
    if (from && to && from>to) { const r=document.createElement('tr');td(r,'Start date must be on or before end date.').colSpan=5;body.appendChild(r);return; }
    const visible=transactions.filter(t => {
      const d=new Date(t.timestamp);if(Number.isNaN(d.getTime()))return false;
      const day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      return (!from||day>=from)&&(!to||day<=to)&&(selectedVendor==='ALL'||t.vendorName===selectedVendor);
    });
    for(const t of visible){
      const r=document.createElement('tr'),amount=Number(t.amount);
      td(r,new Date(t.timestamp).toLocaleString());td(r,String(t.id||'').slice(0,8).toUpperCase());
      td(r,t.vendorName||t.transactiontype||'Transaction');
      td(r,`${amount<0?'-':'+'}${money(Math.abs(amount))}`,`amount ${amount<0?'debit':'credit'}`);
      td(r,t.status||'Recorded');body.appendChild(r);
    }
    if(!visible.length){const r=document.createElement('tr');td(r,'No transactions match these filters.').colSpan=5;body.appendChild(r);}
    el('tx-count').textContent=`Showing ${visible.length} of ${transactions.length} loaded transactions${truncated?' (most recent 1,000 only)':''}`;
  }
  async function loadAccount() {
    el('account-error').textContent='';
    try {
      const response=await fetch(`/api/account?userId=${encodeURIComponent(user.id)}`);
      const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error||'Account unavailable');
      profile=data.user;displayProfile(profile);
      el('balance-amount').textContent=data.balance==null?'Unavailable':money(data.balance);
      if(data.balanceLastUpdated)el('balance-updated').textContent=`Last updated: ${new Date(data.balanceLastUpdated).toLocaleString()}`;
      transactions=Array.isArray(data.transactions)?data.transactions:[];
      truncated=Boolean(data.hasMoreTransactions);renderTabs();renderTransactions();
    }catch(error){el('account-error').textContent=error.message;}
  }
  el('refresh-account-btn').addEventListener('click',loadAccount);
  el('date-from').addEventListener('change',renderTransactions);
  el('date-to').addEventListener('change',renderTransactions);
  el('clear-dates-btn').addEventListener('click',()=>{el('date-from').value='';el('date-to').value='';renderTransactions();});
  el('add-funds-btn').addEventListener('click',async()=>{
    const button=el('add-funds-btn');button.disabled=true;
    try{const response=await fetch('/api/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:user.id,amount:25})});
      const data=await response.json();if(!response.ok||!data.ok)throw new Error(data.error||'Deposit failed');await loadAccount();
    }catch(error){el('account-error').textContent=error.message;}finally{button.disabled=false;}
  });
  el('edit-password').closest('label')?.setAttribute('hidden','');
    el('edit-password').required=false;
    loadAccount();
})();
