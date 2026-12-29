// Save as js/manage-vendor.js
(() => {
  const $=id=>document.getElementById(id), user=(()=>{for(const s of [localStorage,sessionStorage]){try{const u=JSON.parse(s.getItem('cfl_user')||'null');if(u?.id)return u;}catch{}}return null;})();
  if(!user){location.replace('signin.html');return;}
  if(!user.id){document.getElementById('vendorFeedback').textContent='Your saved login has no user ID. Please sign out and sign in again.';return;}
    const roles = Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role];
    const isAdmin = roles.includes('Administrator');
    const urlShop = new URLSearchParams(location.search).get('shop');
    if (urlShop && isAdmin) sessionStorage.setItem('cfl_current_shop', urlShop);
    const shop = isAdmin ? (urlShop || sessionStorage.getItem('cfl_current_shop')) : null;
    if (isAdmin && !shop) {
      const message = 'No shop selected. Choose Edit on a shop in Search.';
      const feedback = $('vendorFeedback'); if (feedback) feedback.textContent = message;
      const details = $('shopRead'); if (details) details.textContent = message;
      return;
    }
    const params=new URLSearchParams({userId:user.id});
    let adminPassword=null;
    if(shop){
      
      
      params.set('shop',shop);
      // Shared navigation uses the saved shop context; no query string required.
    }
  const transitions={Submitted:['Preparing','Rejected'],Preparing:['Ready'],Ready:['Complete']};
  let vendor;
  async function load(){
    try{
      const r=shop ? await fetch('/api/manage-vendor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({shop,action:'read'})}) : await fetch(`/api/manage-vendor?${params}`),d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Unable to load shop');
      vendor=d.vendor;$('heading').textContent=vendor.businessName;
      $('shopRead').replaceChildren();
      for(const [label,value] of [['Business',vendor.businessName],['Phone',vendor.phone],['Email',vendor.email],['Booth',vendor.booth],['Location',vendor.location],['Hours',`${vendor.hourStart||'?'} - ${vendor.hourEnd||'?'}`]]){
        const p=document.createElement('p');p.textContent=`${label}: ${value||'Not provided'}`;$('shopRead').append(p);
      }
      cuisines = d.cuisines || []; availableCuisines = d.availableCuisines || []; renderCuisines();
      const body=$('ordersBody');body.replaceChildren();
      for(const o of d.orders){
        const row=document.createElement('tr');
        for(const value of [new Date(o.createdAt).toLocaleString(),o.id.slice(0,8).toUpperCase(),o.studentName,Number(o.totalAmount).toFixed(2),o.status]){
          const td=document.createElement('td');td.textContent=value;row.append(td);
        }
        const cell=document.createElement('td'),sel=document.createElement('select');sel.setAttribute('aria-label',`Action for order ${o.id.slice(0,8)}`);
        sel.append(new Option('Actions',''));
        for(const action of transitions[o.status]||[])sel.append(new Option(action,action));
        sel.disabled=!(transitions[o.status]||[]).length;
        sel.addEventListener('change',async()=>{
          const action=sel.value;if(!action)return;
          sel.value='';
          sel.disabled=true;
          try{
            const r=await fetch('/api/vendor-orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:user.id,...(shop?{shop}:{}),orderId:o.id,status:action})});
            const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Unable to update order');
            $('orderFeedback').textContent='Order updated.';await load();
          }catch(e){$('orderFeedback').textContent=e.message;sel.disabled=false;}
        });
        cell.append(sel);row.append(cell);body.append(row);
      }
      if(!d.orders.length){const row=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.textContent='No orders yet.';row.append(td);body.append(row);}
    }catch(e){$('vendorFeedback').textContent=e.message; $('shopRead').textContent='Unable to load shop details.'; $('ordersBody').replaceChildren(); const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=6;cell.textContent=e.message;row.append(cell);$('ordersBody').append(row);}
  }
    function renderCuisines(){
      $('cuisineList').textContent=cuisines.map(c=>c.name).join(', ')||'No cuisines assigned';
      const chosen=new Set(cuisines.map(c=>c.id)),select=$('cuisineChoice');
      select.replaceChildren(new Option('Select cuisine',''));
      for(const c of availableCuisines.filter(c=>!chosen.has(c.id)))select.append(new Option(c.name,c.id));
      const list=$('assignedCuisines');list.replaceChildren();
      for(const c of cuisines){
        const row=document.createElement('div');row.className='profile-actions';
        const label=document.createElement('span');label.textContent=c.name;
        const remove=document.createElement('button');remove.type='button';remove.className='btn';remove.textContent='Remove';
        remove.addEventListener('click',()=>changeCuisine('removeCuisine',c.id));
        row.append(label,remove);list.append(row);
      }
    }
    async function changeCuisine(action,cuisineId){
      if(!cuisineId){$('cuisineFeedback').textContent='Select a cuisine type.';return;}
      
      
      $('addCuisine').disabled=true;
      try{
        const r=await fetch('/api/manage-vendor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:user.id,...(shop?{shop}:{}),action,cuisineId,currentPassword:undefined})});
        const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Unable to update cuisines');
        $('cuisineFeedback').textContent='Cuisine assignments updated.';await load();
      }catch(e){$('cuisineFeedback').textContent=e.message;}
      finally{$('addCuisine').disabled=false;}
    }
    $('editCuisines').addEventListener('click',()=>{$('cuisineEditor').hidden=false;renderCuisines();});
    $('closeCuisines').addEventListener('click',()=>{$('cuisineEditor').hidden=true;});
    $('addCuisine').addEventListener('click',()=>changeCuisine('assignCuisine',$('cuisineChoice').value));
  $('editBtn').addEventListener('click',()=>{if(!vendor)return;$('businessName').value=vendor.businessName;$('phone').value=vendor.phone||'';$('hourStart').value=String(vendor.hourStart||'').slice(0,5);$('hourEnd').value=String(vendor.hourEnd||'').slice(0,5);$('shopEdit').hidden=false;$('editBtn').hidden=true;});
  $('cancelEdit').addEventListener('click',()=>{$('shopEdit').hidden=true;$('editBtn').hidden=false;$('editPassword').value='';});
  $('shopEdit').addEventListener('submit',async e=>{
    e.preventDefault();
    try{
      const r=await fetch('/api/manage-vendor',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:user.id,...(shop?{shop}:{}),businessName:$('businessName').value,phone:$('phone').value,hourStart:$('hourStart').value,hourEnd:$('hourEnd').value,currentPassword:undefined})});
      const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Save failed');
      $('shopEdit').hidden=true;$('editBtn').hidden=false;$('editPassword').value='';$('vendorFeedback').textContent='Shop updated.';await load();
    }catch(e){$('vendorFeedback').textContent=e.message;}
  });
  const editPassword=$('editPassword');if(editPassword){editPassword.required=false;editPassword.closest('label')?.setAttribute('hidden','');}
  $('refresh').addEventListener('click',load);load();
})();
