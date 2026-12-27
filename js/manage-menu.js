// Save as js/manage-menu.js
(() => {
 const $=id=>document.getElementById(id),user=(()=>{for(const s of [localStorage,sessionStorage]){try{const u=JSON.parse(s.getItem('cfl_user')||'null');if(u?.id)return u;}catch{}}return null;})();
 if(!user){location.replace('signin.html');return;}
 const vendorId=user.role==='Admin'?new URLSearchParams(location.search).get('vendorId'):null;
 let items=[],categories=[],editing=null;
 async function request(method='GET',payload={}){
  const q=new URLSearchParams({userId:user.id});if(vendorId)q.set('vendorId',vendorId);
  const r=await fetch(`/api/manage-menu${method==='GET'?`?${q}`:''}`,{method,headers:method==='GET'?{}:{'Content-Type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify({userId:user.id,...(vendorId?{vendorId}:{}),...payload})})});
  const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok)throw Error(d.error||`Request failed (${r.status})`);return d;
 }
 function render(){const host=$('items');host.replaceChildren();for(const item of items){
  const row=document.createElement('div');row.className='box';
  const text=document.createElement('span');text.textContent=`${item.name} | ${item.categoryName} | $${item.price.toFixed(2)} | ${item.isAvailable?'Available':'Unavailable'}`;
  const button=document.createElement('button');button.className='btn';button.type='button';button.textContent='Edit';button.addEventListener('click',()=>open(item));row.append(text,button);host.append(row);
 }if(!items.length)host.textContent='No menu items yet.';}
 async function load(){try{const d=await request();items=d.items;categories=d.categories;$('heading').textContent=`${d.vendorName} | Manage Menu`;render();}catch(e){$('feedback').textContent=e.message;}}
 function open(item){editing=item?.id||null;$('editorTitle').textContent=item?'Edit Menu Item':'Add Menu Item';$('name').value=item?.name||'';$('price').value=item?.price??'';$('available').value=String(item?.isAvailable??true);
  $('category').replaceChildren(new Option('Select category',''));for(const c of categories)$('category').append(new Option(c.name,c.id));$('category').value=item?.categoryId||'';
  $('password').value='';$('editor').hidden=false;$('name').focus();}
 $('add').addEventListener('click',()=>open(null));$('cancel').addEventListener('click',()=>{$('editor').hidden=true;});
 $('itemForm').addEventListener('submit',async e=>{e.preventDefault();
  const payload={name:$('name').value.trim(),categoryId:$('category').value,price:$('price').value,isAvailable:$('available').value==='true',currentPassword:$('password').value};
  try{await request(editing?'PATCH':'POST',editing?{itemId:editing,...payload}:payload);$('editor').hidden=true;$('password').value='';$('feedback').textContent='Menu saved.';await load();}
  catch(err){$('feedback').textContent=err.message;}
 });load();
})();
