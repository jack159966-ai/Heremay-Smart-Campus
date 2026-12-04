// A page keeps its authorization only until exit or 15 minutes of inactivity.
const desktopPassword = (() => {
  const idleMs = 15 * 60 * 1000;
  let deadline = 0, timer, generation = 0, context;
  let secret = '';
  const dialog = document.createElement('dialog');
  dialog.innerHTML = '<h2>身分認證</h2><p>主管帳號　<strong></strong></p><label>密碼 <input readonly type="password" autocomplete="off" aria-describedby="passwordHelp"></label><p id="passwordHelp">請用鍵盤輸入密碼，再按 Enter。</p><p role="status"></p><button type="button">身分認證</button> <button type="button">返回</button>';
  document.body.append(dialog);
  const input = dialog.querySelector('input');
  const [submit, back] = dialog.querySelectorAll('button');
  const status = dialog.querySelector('[role=status]');
  function account(){
    let employee;
    try { employee = JSON.parse(localStorage.getItem('heremay.currentEmployee')); } catch {}
    return String(employee?.account || employee?.loginAccount || employee?.username || localStorage.getItem('heremay.lastFaceAccount') || '').trim();
  }
  function clear(){
    secret = '';
    input.value = '';
  }
  function lock(){
    generation++;
    clearTimeout(timer);
    deadline = 0;
    clear();
    if(context){
      context.lock();
      submit.disabled = false;
      status.textContent = '';
      dialog.querySelector('strong').textContent = account();
      if(!dialog.open) dialog.showModal();
      input.focus();
    }
  }
  function exit(){
    lock();
    context = null;
    dialog.close();
  }
  function start(options){
    if(context) exit();
    context = options;
    lock();
  }
  function arm(){
    deadline = Date.now() + idleMs;
    clearTimeout(timer);
    timer = setTimeout(check, idleMs);
  }
  function check(){
    if(deadline && Date.now() >= deadline) lock();
  }
  for(const name of ['keydown','pointerdown','pointermove','wheel','input']){
    window.addEventListener(name,event=>{
      if(!deadline || !event.isTrusted) return;
      if(Date.now() >= deadline){
        event.preventDefault();
        event.stopImmediatePropagation();
        lock();
      } else arm();
    },true);
  }
  document.addEventListener('visibilitychange',check);
  window.addEventListener('focus',check);
  window.addEventListener('pagehide',lock);
  window.addEventListener('pageshow',check);
  input.addEventListener('keydown',event=>{
    if(event.ctrlKey || event.altKey || event.metaKey || event.isComposing || submit.disabled) return;
    if(event.key === 'Enter'){event.preventDefault();submit.click();return;}
    if(event.key === 'Backspace') secret = secret.slice(0,-1);
    else if(event.key.length === 1) secret += event.key;
    else return;
    event.preventDefault();
    input.value = '•'.repeat(secret.length);
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();back.click();});
  back.onclick = ()=>{const leave=context?.back;exit();leave?.();};
  submit.onclick = async ()=>{
    const user = account(), attempt = ++generation;
    if(!user || !secret){status.textContent = user ? '請親手輸入密碼。' : '請先返回首頁登入主管帳號。';return;}
    submit.disabled = true;
    status.textContent = '驗證中…';
    const password = secret;
    clear();
    try{
      const token = await context.verify(user,password);
      if(attempt !== generation || user !== account()) return;
      dialog.close();
      arm();
      context.unlock(token);
    }catch(error){
      if(attempt === generation){status.textContent = error.message || '驗證失敗';input.focus();}
    }finally{if(attempt === generation) submit.disabled = false;}
  };
  function personnel(account,password){
    return new Promise((resolve,reject)=>{
      const frame=document.createElement('iframe'), form=document.createElement('form');
      frame.hidden=form.hidden=true;
      frame.name='auth'+crypto.randomUUID();
      form.method='POST';form.target=frame.name;
      form.action='https://script.google.com/macros/s/AKfycbzbZ6r6c8XjHuKad0U5TIJXr8i141fCBwNJcVsKnoGa1-NXG_JOzapeRF5cVlnGI4F7/exec';
      for(const [name,value] of Object.entries({action:'personnelSignIn',account,password})){
        const el=document.createElement('input');el.type='hidden';el.name=name;el.value=value;form.append(el);
      }
      function clean(){clearTimeout(timeout);removeEventListener('message',receive);frame.remove();form.remove();}
      function receive(e){
        if(!/^https:\/\/([a-z0-9-]+\.)*(googleusercontent\.com|script\.google\.com)$/.test(e.origin) || e.data?.type!=='HEREMAY_PERSONNEL_AUTH') return;
        let source=e.source;
        try{while(source && source!==frame.contentWindow && source!==source.parent) source=source.parent;}catch{return;}
        if(source!==frame.contentWindow)return;
        clean();const result=e.data.payload;
        if(result?.ok && result.token)resolve(result.token);else reject(Error(result?.message || '帳號或密碼錯誤'));
      }
      const timeout=setTimeout(()=>{clean();reject(Error('驗證逾時，請再試一次。'));},60000);
      addEventListener('message',receive);document.body.append(frame,form);form.submit();form.remove();
    });
  }
  function page(unlock,verify=personnel,onLock=()=>{}){
    start({verify,unlock(token){document.documentElement.removeAttribute('data-password-locked');unlock(token);},
      lock(){document.documentElement.setAttribute('data-password-locked','');onLock();},
      back(){location.href=document.body.dataset.passwordBack || 'admin.html';}});
  }
  return {start,exit,lock,page,personnel};
})();
