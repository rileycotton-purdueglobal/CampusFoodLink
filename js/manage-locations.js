// Save as js/manage-locations.js
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let user;
  try { user = JSON.parse(localStorage.getItem('cfl_user') || sessionStorage.getItem('cfl_user') || 'null'); } catch { user = null; }
  if (!user?.id) { location.replace('signin.html'); return; }
  let campuses = [], booths = [], editorType = '', editorId = null;
  const feedback = text => { $('feedback').textContent = text; };
  const cell = (tr, text) => { const td = document.createElement('td'); td.textContent = text == null ? '' : String(text); tr.append(td); return td; };
  const option = (value, text) => new Option(text, value);
  const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  async function api(payload) {
    const response = await fetch('/api/manage-locations', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({...payload})});
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { location.replace('signin.html'); throw new Error('Sign in required'); }
      if (response.status === 403) throw new Error('Access denied. Administrator role required.');
      if (!response.ok || !data.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  }
  function render() {
    const selected = $('campus-filter').value;
    $('campus-filter').replaceChildren(option('ALL','All campuses'));
    campuses.forEach(c => $('campus-filter').add(option(c.id,c.name)));
    $('campus-filter').value = campuses.some(c => c.id === selected) ? selected : 'ALL';
    $('campus-body').replaceChildren();
    for (const c of campuses) {
      const tr = document.createElement('tr'), td = document.createElement('td'), b = document.createElement('button');
      b.textContent='Edit'; b.type='button';b.className='btn'; b.onclick=()=>openEditor('campus',c); td.append(b);tr.append(td);
      [c.name,c.phone,c.email,c.active?'Yes':'No',booths.filter(x=>x.campusId===c.id).length].forEach(v=>cell(tr,v));$('campus-body').append(tr);
    }
    $('booth-body').replaceChildren();
    for (const bth of booths.filter(b=>$('campus-filter').value==='ALL'||b.campusId===$('campus-filter').value)) {
      const tr=document.createElement('tr'),td=document.createElement('td'),b=document.createElement('button');
      b.textContent='Edit';b.type='button';b.className='btn';b.onclick=()=>openEditor('booth',bth);td.append(b);tr.append(td);
      const campus=campuses.find(c=>c.id===bth.campusId);
      [bth.number,campus?.name||'',bth.description,`${bth.x}, ${bth.y}`,`${bth.width} x ${bth.height}`,bth.active?'Yes':'No',bth.shopName||''].forEach(v=>cell(tr,v));$('booth-body').append(tr);
    }
  }
  async function load() {
    
    $('load').disabled=true;
    try { const data=await api({action:'list'});campuses=data.campuses;booths=data.booths;$('workspace').hidden=false;render();feedback('Locations loaded.'); }
    catch(e){feedback(e.message);}finally{$('load').disabled=false;}
  }
  function input(id,label,value='',type='text',extra='') { return `<label>${label}<input id="${id}" type="${type}" value="${esc(value)}" ${extra}></label>`; }
  function openEditor(type,item={}) {
    editorType=type;editorId=item.id||null;$('editor-title').textContent=`${editorId?'Edit':'Create'} ${type==='campus'?'Campus':'Booth'}`;
    if(type==='campus'){
      $('edit-fields').innerHTML=`<div class="controls">${input('f-name','Campus name',item.name,'text','required maxlength="100"')}${input('f-phone','Main phone',item.phone,'text','maxlength="20"')}${input('f-email','Primary email',item.email,'email','maxlength="100"')}${input('f-start','Dining start',item.start||'07:00','time')}${input('f-end','Dining end',item.end||'20:00','time')}</div><label><input id="f-active" type="checkbox" ${item.active!==false?'checked':''}> Active</label>`;
    } else {
      const options=campuses.map(c=>`<option value="${esc(c.id)}" ${c.id===item.campusId?'selected':''}>${esc(c.name)}</option>`).join('');
      $('edit-fields').innerHTML=`<div class="controls"><label>Campus<select id="f-campus" required>${options}</select></label>${input('f-number','Booth number',item.number,'text','required maxlength="10"')}${input('f-desc','Location description',item.description,'text','required maxlength="100"')}${input('f-x','Map X',item.x??0,'number','required step="1"')}${input('f-y','Map Y',item.y??0,'number','required step="1"')}${input('f-width','Width',item.width??40,'number','required min="1" step="1"')}${input('f-height','Height',item.height??40,'number','required min="1" step="1"')}</div><label><input id="f-active" type="checkbox" ${item.active!==false?'checked':''}> Active</label><p class="muted">${item.shopName?'Currently assigned to '+esc(item.shopName)+'.':''} Booth coordinates are map-image coordinates, not latitude/longitude.</p>`;
    }
    $('edit-error').textContent='';$('editor').hidden=false;$('editor').scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  $('load').onclick=load;


    load();
  $('campus-filter').onchange=render;
  $('new-campus').onclick=()=>openEditor('campus');
  $('new-booth').onclick=()=>{if(!campuses.length){feedback('Create a campus first.');return;}openEditor('booth',{campusId:$('campus-filter').value==='ALL'?campuses[0].id:$('campus-filter').value});};
  $('cancel').onclick=()=>{$('editor').hidden=true;};
  $('edit-form').onsubmit=async event=>{
    event.preventDefault();const save=$('edit-form').querySelector('[type="submit"]');save.disabled=true;
    try {
      const active=$('f-active').checked;
      const fields=editorType==='campus'?{name:$('f-name').value.trim(),phone:$('f-phone').value.trim(),email:$('f-email').value.trim(),start:$('f-start').value,end:$('f-end').value,active}:{campusId:$('f-campus').value,number:$('f-number').value.trim(),description:$('f-desc').value.trim(),x:Number($('f-x').value),y:Number($('f-y').value),width:Number($('f-width').value),height:Number($('f-height').value),active};
      await api({action:'save',entity:editorType,id:editorId,fields});$('editor').hidden=true;await load();feedback('Location saved successfully.');
    }catch(e){$('edit-error').textContent='Unable to save: '+e.message;}finally{save.disabled=false;}
  };
})();
