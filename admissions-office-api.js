const officeUrl=new URL('admissions-office.html',location.href);
const params=new URLSearchParams(location.search);
document.body.dataset.service=officeUrl.href;
document.body.dataset.year=params.get('year')||'';
document.body.dataset.edit=params.get('edit')||'';
async function campusCall(operation,...args){
 const grant=JSON.parse(sessionStorage.getItem('heremay.leaveAdminGrant')||'null');
 if(!grant?.token||localStorage.getItem('heremay.currentRole')!=='admin'){
  throw Error('請先從智慧校園登入主管帳號，再進入登記中心。');
 }
 const response=await fetch("https://script.google.com/macros/s/AKfycbzEhAC1y7rSc9mQavqdaTAz-3j_B7jlqVOd-b4CPwcxEAc4xrNHiHL754yM4qlT27hO/exec",{
  method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
  headers:{'Content-Type':'text/plain;charset=UTF-8'},
  body:JSON.stringify({action:'campusAdmin',operation,args,grant:{account:grant.account,token:grant.token}})
 });
 if(!response.ok)throw Error('連線失敗，請稍後再試。');
 const reply=await response.json();
 if(!reply.ok)throw Error(reply.message||'操作失敗');
 return reply.value;
}
