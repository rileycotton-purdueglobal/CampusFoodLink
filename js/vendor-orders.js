// Save as js/vendor-orders.js. All order changes go through the server.
(() => {
  const raw = localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user');
  let user;
  try { user = raw ? JSON.parse(raw) : null; } catch (_) { user = null; }
  if (!user?.id || user.role !== 'Vendor') { location.replace('signin.html'); return; }
  const el = id => document.getElementById(id);
  const money = n => Number(n).toLocaleString('en-US',{style:'currency',currency:'USD'});
  let orders = [], view = 'active', busy = false;
  // Kept only in page memory, never localStorage. Re-enter after refreshing the page.
  const password = prompt('Enter your vendor password to access orders:');
  if (!password) { location.replace('account.html'); return; }
  const feedback = (text, error=false) => { el('vendor-feedback').textContent=text; el('vendor-feedback').style.color=error?'#b91c1c':''; };
  async function api(method, payload) {
    const url = method === 'GET' ? `/api/vendor-orders?userId=${encodeURIComponent(user.id)}` : '/api/vendor-orders';
    const response = await fetch(url, { method, headers:{'Content-Type':'application/json', 'X-Vendor-Password':password},
      ...(method === 'GET' ? {} : {body:JSON.stringify({userId:user.id,...payload})}) });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || 'Order request failed');
    return data;
  }
  const make = (tag,text,cls) => {const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  function render() {
    const container = el('orders-list'); container.replaceChildren();
    const status = el('history-status').value;
    const shown = orders.filter(o => view === 'active'
      ? ['Submitted','Preparing','Ready'].includes(o.status)
      : ['Complete','Rejected'].includes(o.status) && (status === 'ALL' || o.status === status));
    if (!shown.length) { container.appendChild(make('p',view==='active'?'No incoming or active orders.':'No matching completed or rejected orders.')); return; }
    for (const order of shown) {
      const card=make('article',undefined,'order-card');
      card.appendChild(make('h3',`Order #${String(order.id).slice(0,8).toUpperCase()}`));
      card.appendChild(make('p',`${order.studentName} • ${new Date(order.createdAt).toLocaleString()}`,'order-meta'));
      card.appendChild(make('p',`Status: ${order.status}`,'order-status'));
      const list=make('ul');
      for (const item of order.items) list.appendChild(make('li',`${item.quantity} × ${item.itemName} (${money(item.unitPrice)} each)`));
      card.appendChild(list);
      card.appendChild(make('p',`Total: ${money(order.totalAmount)}`));
      const actions=make('div',undefined,'order-actions');
      const options = order.status==='Submitted' ? [['Accept','Preparing','primary'],['Reject','Rejected','reject']]
        : order.status==='Preparing' ? [['Mark Ready','Ready','primary']]
        : order.status==='Ready' ? [['Complete','Complete','primary']] : [];
      for (const [label,next,cls] of options) {
        const btn=make('button',label,cls);btn.type='button';btn.disabled=busy;
        btn.addEventListener('click',()=>changeStatus(order,next));actions.appendChild(btn);
      }
      card.appendChild(actions);container.appendChild(card);
    }
  }
  async function load() {
    const data=await api('GET'); orders=data.orders || [];
    el('vendor-heading').textContent=`${data.vendorName || 'Your vendor'} • ${orders.filter(o=>o.status==='Submitted').length} incoming`;
    render();
  }
  async function changeStatus(order,status) {
    if (busy) return;
    if (status==='Rejected' && !confirm(`Reject order #${String(order.id).slice(0,8)} and refund ${money(order.totalAmount)}?`)) return;
    busy=true;render();feedback('Updating order...');
    try { await api('POST',{orderId:order.id,status});await load();feedback(status==='Rejected'?'Order rejected and refunded.':`Order marked ${status}.`); }
    catch(error){feedback(error.message,true);}finally{busy=false;render();}
  }
  document.querySelectorAll('[data-view]').forEach(btn=>btn.addEventListener('click',()=>{
    view=btn.dataset.view;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
    el('history-filters').hidden=view!=='history';render();
  }));
  el('history-status').addEventListener('change',render);
  el('refresh-orders').addEventListener('click',()=>load().catch(e=>feedback(e.message,true)));
  load().catch(e=>feedback(e.message,true));
})();
