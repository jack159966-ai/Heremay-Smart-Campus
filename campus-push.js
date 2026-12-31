/* 和美智慧校園：各角色共用同一個 Web Push 訂閱。 */
(() => {
  const API='https://heremay-passkey-backend-943533867342.asia-east1.run.app';
  const BINDING='heremay.pushBinding';
  let enabling=false;
  function employee(){try{return JSON.parse(localStorage.getItem('heremay.currentEmployee')||'{}')||{};}catch{return {};}}
  function employeeId(e){return String(e.employeeNo||e.employeeId||e.id||e['員工編號']||'');}
  function account(e){return String(e.account||employeeId(e)||localStorage.getItem('heremay.lastFaceAccount')||'');}
  function bytes(key){return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}
  async function json(url,options={}) {
    const r=await fetch(API+url,{...options,cache:'no-store',signal:AbortSignal.timeout(15000)});
    const data=await r.json();if(!r.ok||!data.ok)throw new Error(data.message||'通知服務連線失敗');return data;
  }
  async function enable(button){
    if(enabling)return;enabling=true;if(button)button.disabled=true;
    try {
      if(!window.isSecureContext||!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))throw new Error('請從支援通知的瀏覽器或手機桌面的智慧校園開啟。');
      const e=employee(),login=account(e);if(!login)throw new Error('請先登入智慧校園。');
      const grant=JSON.parse(sessionStorage.getItem('heremay.attendanceLoginGrant')||'null');
      if(!grant?.token||!(grant.expiresAt>Date.now())||String(grant.employeeNo)!==employeeId(e)){
        if(confirm('請先回智慧校園登入頁，使用已設定的快速登入（刷臉／指紋）或園方帳密登入，再回來開啟推播。現在前往登入？'))location.href='./index.html';
        return;
      }
      if(!confirm('將這台裝置綁定給「'+(e.name||e['姓名']||employeeId(e))+'」接收通知？請只在本人使用的裝置開啟。無須輸入手機解鎖密碼。'))return;
      if(Notification.permission!=='granted' && await Notification.requestPermission()!=='granted')throw new Error('請在裝置設定中允許智慧校園通知。');
      await navigator.serviceWorker.register('./sw.js');
      const registration=await navigator.serviceWorker.ready;
      const {publicKey}=await json('/api/push/public-key');
      let s=await registration.pushManager.getSubscription();
      if(s&&s.options.applicationServerKey&&String(new Uint8Array(s.options.applicationServerKey))!==String(bytes(publicKey))){await s.unsubscribe();s=null;}
      if(!s)s=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(publicKey)});
      const result=await json('/api/push/subscriptions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({account:grant.account||grant.employeeNo,loginToken:grant.token,subscription:s.toJSON()})});
      if(String(result.employeeId)!==employeeId(employee())){await s.unsubscribe();throw Error('帳號已切換，請重新登入後再開啟')}
      localStorage.setItem(BINDING,JSON.stringify({employeeId:result.employeeId,account:login}));
      if(button)button.textContent='✅ 訊息推播已開啟';
      window.dispatchEvent(new Event('campusPushReady'));alert('已開啟訊息推播。通知聲音與震動依手機、手錶的設定。');
    }catch(error){alert(error.message||'無法啟用通知');}
    finally{enabling=false;if(button)button.disabled=false;}
  }
  async function checkBinding(){
    let old;try{old=JSON.parse(localStorage.getItem(BINDING)||'null');}catch{}
    const e=employee();
    if(old && (!account(e) || (employeeId(e) ? old.employeeId!==employeeId(e) : old.account!==account(e)))){
      // Account changes must not keep receiving another employee's notifications.
      const r=await navigator.serviceWorker?.getRegistration('./');const s=await r?.pushManager.getSubscription();
      if(s)await s.unsubscribe();localStorage.removeItem(BINDING);
    }
  }
  function alarmChoices116(afterSchool,vacation){
    if(afterSchool)return [['normal',vacation?'正常班 08:00–17:00（寒暑假）':'正常班 09:00–18:00'],['late','晚值 09:00–19:00']];
    return [['normal','正常班 08:00–17:00'],['early','早值 07:00–16:00（A、B）'],['half','早值 07:30–16:30（AB）'],['late','晚值 08:00–18:00']];
  }
  function addAlarm(tip){
    const btn=document.createElement('button');
    btn.type='button';btn.textContent='⏰ 打卡鬧鈴設定';
    btn.style.cssText='background:#edf5ff;color:#184b85;border:1px solid #b4d1f6;border-radius:14px;padding:12px;font:bold 16px sans-serif';
    tip.after(btn);
    btn.onclick=async()=>{
      const box=document.createElement('dialog');
      box.style.cssText='width:min(340px,85vw);box-sizing:border-box;padding:20px;color:#173d60;background:white;border:0;border-radius:20px;max-height:85dvh;overflow:auto;text-align:left;font:16px/1.6 sans-serif';
      box.innerHTML=`<style>#alarm34 label{display:block;margin:12px 0;font-weight:bold}#alarm34 select,#alarm34 input,#alarm34 button{display:block;width:100%;box-sizing:border-box;padding:10px;border:1px solid #bed1e4;border-radius:10px;background:white;color:#173d60;font:16px sans-serif;margin-top:4px}#alarm34 [hidden]{display:none!important}</style>
      <div id="alarm34"><button type="button" style="float:right;width:auto;margin:0">返回</button><strong style="font-size:20px">打卡鬧鈴設定</strong><div id="alarmBuild" style="font-size:14px;color:#486480">v1.1.8</div>
      <p role="status" style="clear:both">正在讀取…</p>
      <form hidden><label style="display:flex;align-items:center;gap:10px;background:#edf6ff;padding:12px;border-radius:12px"><input name="opt" type="checkbox" style="width:24px;height:24px;margin:0;accent-color:#175da5">開啟打卡鬧鈴（選用）</label>
      <p style="font-size:15px">關閉鬧鈴仍可接收園方訊息。請按下方按鈕儲存。</p>
      <fieldset style="border:0;padding:0;margin:0;min-width:0"><label>班別<select name="mode"></select></label>
      <label>開始日期<input type="date" name="start"></label><small></small>
      <label>上班提前幾分鐘<input name="am" type="number" inputmode="numeric" min="0" max="30" required></label>
      <label>下班提前幾分鐘<input name="pm" type="number" inputmode="numeric" min="0" max="30" required></label>
      <small>可填 0～30，0 表示準時。請先開啟訊息推播。週末及休園日不提醒。</small>
      </fieldset><button style="background:#175da5;color:white;margin-top:16px">儲存設定</button></form></div>`;
      document.body.append(box);box.onclose=()=>box.remove();box.querySelector('button').onclick=()=>box.close();box.showModal();
      const msg=box.querySelector('p'),f=box.querySelector('form'),{mode,start,am,pm}=f.elements,desc=f.querySelector('small'),save=f.querySelector('button');
      function problem(err,saving){
        if(['AbortError','TimeoutError','TypeError'].includes(err.name)||/aborted/i.test(err.message)){
          return saving?'尚未確認是否儲存，請返回再開啟核對。':'讀取中斷或逾時，請確認網路後返回再開啟。';
        }
        return err.message;
      }
      async function call(value){
        const g=JSON.parse(sessionStorage.getItem('heremay.attendanceLoginGrant')||'null');
        if(!g?.token||g.expiresAt<=Date.now()||String(g.employeeNo)!==employeeId(employee()))throw Error('請回首頁重新登入智慧校園。');
        const r=await fetch('https://script.google.com/macros/s/AKfycbwhJsU-5QiZ3uDd9UCnECd16jpHG_LoweHRIC7TrSf_AH-bDLPUFVeAGB2urQo25zzoVg/exec',{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action:'alarm34',account:g.account,token:g.token,value}),signal:AbortSignal.timeout(30000)});
        const j=await r.json();if(!j.ok||!j.a)throw Error(j.error||'無法讀取設定');return j
      }
      try{
        const {a,current,tomorrow,today,vacation,afterSchool,support,alarmVersion}=await call(),w=a.weeks[0];
        if(typeof vacation!=='boolean')throw Error('請先更新訊息中心後端至 v1.1.2');
        if(typeof afterSchool!=='boolean')throw Error('未取得班別資料，請重新登入');
        if(alarmVersion!=='1.1.8'||typeof support!=='boolean')throw Error('請先部署訊息中心 v1.1.8');
        const choices=support?[['normal','正常班 08:00–17:00']]:alarmChoices116(afterSchool,vacation);
        if(support){mode.parentElement.hidden=true;desc.hidden=true}
        mode.replaceChildren(...choices.map(([key,label])=>new Option(label,key)));
        box.querySelector('#alarmBuild').textContent='v1.1.8 ｜ '+(support?'庶務組':afterSchool?'安親部':'一般班別');
        if(afterSchool){
          const tip=document.createElement('p');
          tip.style.cssText='font-size:14px;color:#365671';
          tip.textContent='正常班依行事曆切換，學期中 09:00–18:00，寒暑假 08:00–17:00。晚值全年 09:00–19:00。';
          mode.parentElement.after(tip);
        }
        mode.value=afterSchool&&w?.mode!=='late'?'normal':(w?.mode||'normal');start.value=w?.start||tomorrow;am.value=a.am;pm.value=a.pm;
        msg.textContent=(support?'固定':'今天為')+(Array.from(mode.options).find(o=>o.value===current)?.text || mode.options[0].text);
        function update(){
          const normal=mode.value==='normal';
          start.parentElement.hidden=normal;start.disabled=normal;start.required=!normal;
          start.min=w?.mode===mode.value&&start.value===w.start?w.start:tomorrow;
          desc.textContent=normal?(w?'儲存後立即恢復正常班並取消已安排的值班。':'每天沿用正常班。'):start.value?'從開始日算 7 天，'+new Date(Date.parse(start.value)+604800000).toISOString().slice(0,10)+' 恢復正常班。':'請選擇明天起的日期。';
        }
        const opt=f.elements.opt,fields=f.querySelector('fieldset');
        opt.checked=a.enabled===true;
        opt.onchange=()=>{fields.disabled=fields.hidden=!opt.checked;};
        opt.onchange();
        mode.onchange=()=>{if(start.value<tomorrow)start.value=tomorrow;update()};start.oninput=update;update();f.hidden=false;
        f.onsubmit=async e=>{
          e.preventDefault();save.disabled=true;save.textContent='儲存中…';
          try{
            const on=opt.checked;
            opt.disabled=true;fields.disabled=true;
            const data=await call(on?{enabled:true,mode:mode.value,start:start.value,am:+am.value,pm:+pm.value,rev:a.rev}:{enabled:false,mode:'normal',rev:a.rev});
            if(data.a.enabled!==on)throw Error('未確認開關狀態，請重新開啟設定。');
            f.hidden=true;msg.textContent=on?'已儲存，打卡鬧鈴已開啟。'+desc.textContent:'打卡鬧鈴已關閉，園方訊息推播維持原設定。';box.scrollTop=0}
          catch(err){opt.disabled=false;opt.onchange();save.disabled=false;save.textContent='儲存設定';msg.textContent=problem(err,true);box.scrollTop=0}
        }
      }catch(err){msg.textContent=problem(err,false)}
    }
  }
  function setup(){
    let button=document.getElementById('pushEnableButton');
    if(!button){
      const anchor=document.querySelector('[onclick*="openMessageCenter"]');
      if(!anchor){
        const container=document.querySelector('.welcome')||document.querySelector('#discussionHomeCard');
        if(container){
          const center=document.createElement('button');center.type='button';center.textContent='🔔 訊息中心';
          center.style.cssText='padding:12px;border:1px solid #80bca2;border-radius:14px;background:#eaf8ef;color:#216642;font-weight:900';
          center.onclick=()=>{const e=employee(),p=new URLSearchParams({employeeId:employeeId(e),account:account(e),name:String(e.name||e['姓名']||''),groups:String(e.department||e.group||'')});p.set('back',location.href);location.href='message_center.html?'+p;};
          container.insertAdjacentElement('afterend',center);
        }
      }
      button=document.createElement('button');button.id='pushEnableButton';button.type='button';
      button.style.cssText='margin:8px 0;padding:10px 14px;border:1px solid #80bca2;border-radius:14px;background:#eaf8ef;color:#216642;font-weight:900';
      const placement=anchor||document.querySelector('.welcome')||document.querySelector('#discussionHomeCard');if(!placement)return;placement.insertAdjacentElement('afterend',button);
    }
    const tip=document.createElement('p');
    tip.style.cssText='font-size:14px;color:#365671;line-height:1.6;margin:6px 0';
    tip.textContent='使用目前登入的智慧校園帳號。刷臉或帳密登入皆可，不用輸入手機解鎖密碼。';
    button.insertAdjacentElement('afterend',tip);addAlarm(tip);
    button.textContent='🔔 開啟訊息推播';button.onclick=()=>enable(button);
    const teachers=/[\/](teacher|support)\.html$/i.test(location.pathname);
    const notice=document.createElement('div');
    if(teachers){
      button.style.cssText+=';display:block;width:100%;box-sizing:border-box;padding:14px 6px;font-size:20px;line-height:1.45;white-space:normal;border:2px solid #287951;color:#145437;background:#def6e8';
      tip.style.fontSize='16px';
      notice.style.cssText='margin:12px 0;padding:14px;border-radius:14px;background:#fff3d6;color:#744100;font-size:17px;line-height:1.6;text-align:left;border:2px solid #cb810e';
      notice.innerHTML='<strong style="font-size:21px;font-weight:900">園方訊息推播（必開）</strong><div>請在本人手機開啟通知。打卡鬧鈴可另外選擇。</div>';
      button.before(notice);
      notice.hidden=true;
    }
    async function refresh118(){
      if(teachers){
        notice.hidden=false;
        tip.textContent='請使用智慧校園帳號登入，無須輸入手機解鎖密碼。';
        notice.querySelector('div').textContent='請在本人手機開啟通知。打卡鬧鈴可自行開關。';
      }
      button.textContent='🔔 開啟訊息推播';
      await checkBinding();
      const old=JSON.parse(localStorage.getItem(BINDING)||'null');
      const r=await navigator.serviceWorker?.getRegistration('./');
      if(old && String(old.employeeId)===employeeId(employee()) && window.Notification?.permission==='granted' && await r?.pushManager.getSubscription()){
        button.textContent=teachers?'✅ 園方訊息推播已開啟':'✅ 訊息推播已開啟';notice.hidden=true;
        if(teachers)tip.textContent='全員必開園方訊息推播。打卡鬧鈴可自行開關。';
      }else if(teachers&&window.Notification?.permission==='denied'){
        notice.querySelector('div').textContent='請到手機設定允許智慧校園通知，再回來開啟訊息推播。';
      }
    }
    const refresh=()=>refresh118().catch(()=>{if(teachers)notice.hidden=false});
    refresh();window.addEventListener('campusPushReady',refresh);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!enabling)refresh()});
  }
  window.CampusPush={enable,checkBinding};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
  window.addEventListener('storage',()=>checkBinding().catch(()=>{}));
  window.addEventListener('pagehide',()=>checkBinding().catch(()=>{}));
})();





