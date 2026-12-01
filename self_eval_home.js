/* 每月自評與正向管教檢核共用提醒。 */
(() => {
  'use strict';

  const FORM_LABELS = {
    monthly: '每月自評',
    positive: '正向管教自我檢核'
  };
  const calendar = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hourCycle: 'h23'
  });
  const seen = new Set();
  let checking = false;

  function showReminder(month, pending) {
    const dialog = document.createElement('dialog');
    const title = document.createElement('h2');
    const intro = document.createElement('p');
    const forms = document.createElement('ul');
    const actions = document.createElement('div');
    const later = document.createElement('button');
    const open = document.createElement('a');

    dialog.style.cssText = 'border:1px solid #bdd1eb;border-radius:20px;padding:22px;width:min(360px,calc(100% - 32px));color:#203e62';
    dialog.setAttribute('aria-labelledby', 'teacherFormsReminderTitle');
    title.id = 'teacherFormsReminderTitle';
    title.textContent = month + ' 表單繳交提醒';
    intro.textContent = '請完成以下尚未送出的表單。';
    for (const key of pending) {
      const item = document.createElement('li');
      item.textContent = FORM_LABELS[key];
      forms.append(item);
    }
    actions.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap';
    later.type = 'button';
    later.textContent = '稍後填寫';
    later.onclick = () => dialog.close();
    const home = location.pathname.endsWith('/leader.html') ? 'leader' : 'teacher';
    open.href = 'form_center.html?home=' + home;
    open.textContent = '前往表單繳交中心';
    for (const control of [later, open]) {
      control.style.cssText = 'flex:1;padding:12px 8px;border-radius:12px;border:1px solid #bed2ef;background:#edf4ff;color:#245fc2;font:700 16px sans-serif;text-align:center;text-decoration:none';
    }
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    actions.append(later, open);
    dialog.append(title, intro, forms, actions);
    document.body.append(dialog);
    dialog.showModal();
  }

  async function check() {
    if (checking || document.hidden || document.querySelector('dialog[open]')) return;
    const date = Object.fromEntries(calendar.formatToParts(new Date()).map(p => [p.type, p.value]));
    if (!['03', '07'].includes(date.day) || Number(date.hour) < 6) return;
    let grant;
    try {
      grant = HeremaySelfEval.grant();
    } catch {
      return;
    }
    const key = `heremay.formsReminder.${grant.employeeNo}.${date.year}-${date.month}`;
    if (seen.has(key + date.day) || localStorage.getItem(key) === date.day) return;

    checking = true;
    try {
      const result = await HeremaySelfEval.call('selfEvalReminderStatus');
      if (result.round !== Number(date.day) || HeremaySelfEval.grant().employeeNo !== grant.employeeNo) return;
      const pending = result.pending.filter(key => Object.hasOwn(FORM_LABELS, key));
      if (document.hidden || document.querySelector('dialog[open]') || localStorage.getItem(key) === date.day) return;
      if (pending.length) showReminder(result.month, pending);
      seen.add(key + date.day);
      localStorage.setItem(key, date.day);
    } catch (error) {
      console.warn('表單繳交提醒讀取失敗', error.message);
    } finally {
      checking = false;
    }
  }

  addEventListener('pageshow', check);
  document.addEventListener('visibilitychange', check);
  setInterval(check, 60000);
  check();
})();
