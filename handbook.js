(() => {
  'use strict';

  const api = 'https://script.google.com/macros/s/AKfycbwhJsU-5QiZ3uDd9UCnECd16jpHG_LoweHRIC7TrSf_AH-bDLPUFVeAGB2urQo25zzoVg/exec';
  const maxBytes = 8 * 1024 * 1024;
  const homes = { admin: 'admin.html', teacher: 'teacher.html', leader: 'leader.html', support: 'support.html' };
  const role = new URLSearchParams(location.search).get('home');
  const $ = id => document.getElementById(id);
  const files = $('files');
  const filters = $('categoryFilters');
  const categoryFields = $('categoryFields');
  const categorySelect = $('categorySelect');
  const categoryManager = $('categoryManager');
  const manageCategories = $('manageCategories');
  const urgentNames = ['緊急事故', '意外事故處理與通報'];
  const priorityNames = [...urgentNames, '制度規章'];
  const uncategorized = { id: '', name: '未分類' };
  let categories = [];
  const categoryOf = item => categories.find(category => category.id === item.categoryId) || uncategorized;
  const status = $('status');
  const login = $('login');
  const uploadNew = $('uploadNew');
  const form = $('uploadForm');
  const fileInput = $('uploadFile');
  const uploadStatus = $('uploadStatus');
  const reload = $('reload');
  const preview = $('preview');
  const displayDate = new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeZone: 'Asia/Taipei' });
  let items = [];
  let activeCategory = null;
  let canManage = false;
  let uploadTarget;
  let previewUrl;
  let pendingFile;

  $('back').href = Object.hasOwn(homes, role) ? homes[role] : 'index.html';

  function showStatus(node, message, failed = false) {
    node.textContent = message;
    node.classList.toggle('error', failed);
  }

  function readGrant(key) {
    try {
      return JSON.parse(sessionStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  }

  async function request(action, fields = {}) {
    const staff = readGrant('heremay.selfEvalGrant');
    const homepage = readGrant('heremay.attendanceLoginGrant');
    const auth = staff?.token
      ? { kind: 'staff', token: staff.token, account: staff.account }
      : { kind: 'homepage', token: homepage?.token, account: homepage?.account };
    if (!auth.token) throw Object.assign(new Error('請重新登入後開啟園務手冊。'), { loginRequired: true });
    const response = await fetch(api, {
      method: 'POST',
      body: JSON.stringify({ action, auth, ...fields }),
      cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(90000)
    });
    const result = await response.json().catch(() => null);
    if (response.ok && result?.ok) return result;
    const message = result?.message || '園務手冊連線失敗，請確認 Apps Script 已更新。';
    throw Object.assign(new Error(message), { loginRequired: result?.code === 'login' });
  }

  function encodeFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('無法讀取檔案，請重新選取。'));
      reader.readAsDataURL(file);
    });
  }

  function showError(node, error) {
    if (error.loginRequired) login.hidden = false;
    showStatus(node, error.message, true);
  }

  function button(label, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.addEventListener('click', () => action(control));
    return control;
  }

  function download(url, name) {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  }

  function showPreview(item, url) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = url;
    $('previewTitle').textContent = item.title;
    const content = document.createElement(item.mime === 'image/jpeg' ? 'img' : 'iframe');
    content.alt = item.title;
    content.title = item.title;
    content.src = url;
    $('previewBody').replaceChildren(content);
    $('downloadPreview').href = url;
    $('downloadPreview').download = item.filename;
    $('openPreview').href = url;
    if (!preview.open) preview.showModal();
  }

  async function openFile(item, control, previewFile) {
    control.disabled = true;
    const previousLabel = control.textContent;
    control.textContent = '讀取中…';
    try {
      const { data } = await request('handbook.download', { id: item.id, revision: item.revision });
      const bytes = Uint8Array.from(atob(data), char => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: item.mime }));
      if (previewFile) showPreview(item, url);
      else {
        download(url, item.filename);
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    } catch (error) {
      showError(status, error);
    } finally {
      control.disabled = false;
      control.textContent = previousLabel;
    }
  }

  async function deleteFile(item, control) {
    if (reload.disabled) return;
    if (!window.confirm(`確定要從園務手冊刪除「${item.title}」嗎？Google Drive 原檔會保留。`)) return;
    reload.disabled = true;
    control.disabled = true;
    control.textContent = '刪除中…';
    try {
      await request('handbook.delete', { id: item.id, revision: item.revision });
      items = items.filter(existing => existing.id !== item.id);
      if (uploadTarget?.id === item.id) {
        form.reset();
        form.hidden = true;
        uploadTarget = null;
      }
      render();
      showStatus(status, `已從園務手冊刪除「${item.title}」。`);
    } catch (error) {
      showError(status, error);
    } finally {
      reload.disabled = false;
      control.disabled = false;
      control.textContent = '刪除';
    }
  }

  function orderedCategories() {
    const pinned = priorityNames.flatMap(name => categories.filter(category => category.name === name));
    const extra = categories.filter(category => !priorityNames.includes(category.name))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'));
    return [...pinned, ...extra, uncategorized];
  }

  function renderFilters(groups) {
    if (activeCategory !== null && !groups.some(group => group.id === activeCategory)) activeCategory = null;
    const visible = [...groups.filter(group => urgentNames.includes(group.name)), { id: null, name: '全部' },
      ...groups.filter(group => !urgentNames.includes(group.name))];
    filters.replaceChildren(...visible.map(({ id, name }) => {
      const urgent = urgentNames.includes(name);
      const control = button(name, () => {
        activeCategory = id;
        if (urgent) $('search').value = '';
        render();
        [...filters.children].find(item => item.textContent === name)?.focus();
      });
      control.className = urgent ? 'category-urgent' : 'category-filter';
      control.setAttribute('aria-pressed', String(activeCategory === id));
      return control;
    }));
  }

  function renderCategoryManager() {
    $('categoryList').replaceChildren(...orderedCategories().filter(category => category.id).map(category => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = category.name;
      const remove = button('移除', () => {
        if (reload.disabled || !window.confirm(`移除「${category.name}」分類？裡面的文件會移到「未分類」。`)) return;
        updateCategories('handbook.category.remove', { categoryId: category.id }, `已移除「${category.name}」分類。`);
      });
      remove.className = 'danger';
      remove.setAttribute('aria-label', `移除「${category.name}」分類`);
      row.append(label, remove);
      return row;
    }));
  }

  async function updateCategories(action, fields, message) {
    if (reload.disabled) return;
    reload.disabled = true;
    $('addCategory').disabled = true;
    showStatus($('categoryStatus'), '正在儲存…');
    try {
      const result = await request(action, fields);
      categories = result.categories;
      $('newCategoryForm').reset();
      form.hidden = true;
      renderCategoryManager();
      render();
      showStatus($('categoryStatus'), message);
    } catch (error) {
      showError($('categoryStatus'), error);
    } finally {
      reload.disabled = false;
      $('addCategory').disabled = false;
    }
  }

  function fileCard(item) {
    const card = document.createElement('article');
    const details = document.createElement('div');
    const title = document.createElement('h3');
    const meta = document.createElement('p');
    const actions = document.createElement('div');
    card.className = 'file';
    title.textContent = item.title;
    meta.className = 'meta';
    const extension = item.filename.split('.').at(-1).toUpperCase();
    meta.textContent = `${extension} ｜ 第 ${item.revision} 版 ｜ 更新 ${displayDate.format(item.updatedAt)}`;
    details.append(title, meta);
    actions.className = 'actions';
    if (['application/pdf', 'image/jpeg'].includes(item.mime)) {
      actions.append(button('預覽', control => openFile(item, control, true)));
    }
    actions.append(button('下載原檔', control => openFile(item, control, false)));
    if (canManage) {
      const remove = button('刪除', control => deleteFile(item, control));
      remove.className = 'danger';
      actions.append(button('上傳新版', () => openForm(item)), button('改分類', () => openForm(item, 'category')), remove);
    }
    card.append(details, actions);
    return card;
  }

  function render() {
    const groups = orderedCategories();
    renderFilters(groups);
    const query = $('search').value.trim().toLocaleLowerCase('zh-TW');
    const matches = new Map();
    let count = 0;
    for (const item of items) {
      const category = categoryOf(item);
      if (activeCategory !== null && category.id !== activeCategory) continue;
      if (![item.title, item.filename, category.name].join(' ').toLocaleLowerCase('zh-TW').includes(query)) continue;
      if (!matches.has(category.id)) matches.set(category.id, []);
      matches.get(category.id).push(item);
      count++;
    }
    files.replaceChildren(...groups.filter(group => matches.has(group.id)).map(group => {
      const section = document.createElement('section');
      const heading = document.createElement('h2');
      section.className = 'document-group';
      heading.textContent = group.name;
      section.append(heading, ...matches.get(group.id).map(fileCard));
      return section;
    }));
    const active = groups.find(group => group.id === activeCategory);
    showStatus(status, count ? `${count} 份文件` : query ? '找不到符合的文件。'
      : active ? `「${active.name}」目前沒有文件。` : '目前還沒有手冊文件。');
  }

  async function load() {
    reload.disabled = true;
    login.hidden = true;
    showStatus(status, '正在讀取園務手冊…');
    try {
      const data = await request('handbook.list');
      items = data.items;
      categories = data.categories || [];
      filters.hidden = false;
      canManage = data.canManage;
      uploadNew.hidden = !canManage;
      manageCategories.hidden = !canManage;
      if (canManage) renderCategoryManager();
      else {
        categoryManager.hidden = true;
        form.hidden = true;
      }
      render();
    } catch (error) {
      files.replaceChildren();
      filters.hidden = true;
      categoryManager.hidden = true;
      manageCategories.hidden = true;
      uploadNew.hidden = true;
      form.hidden = true;
      showError(status, error);
    } finally {
      reload.disabled = false;
    }
  }

  function openForm(item, mode = 'upload') {
    if (reload.disabled) return;
    const changingCategory = mode === 'category';
    uploadTarget = { id: item?.id || crypto.randomUUID(), revision: item?.revision || 0, mode, previousCategoryId: item ? categoryOf(item).id : null };
    pendingFile = null;
    $('uploadTitle').textContent = changingCategory ? '改分類｜' + item.title : item ? '上傳新版｜' + item.title : '上傳文件';
    $('save').textContent = changingCategory ? '儲存分類' : '上傳';
    form.reset();
    $('fileFields').hidden = changingCategory;
    fileInput.required = !changingCategory;
    categoryFields.hidden = Boolean(item && !changingCategory);
    categorySelect.replaceChildren(...orderedCategories().map(({ id, name }) => new Option(name, id)));
    categorySelect.value = uploadTarget.previousCategoryId ?? activeCategory ?? uncategorized.id;
    categoryManager.hidden = true;
    showStatus(uploadStatus, '');
    form.hidden = false;
    (changingCategory ? categorySelect : fileInput).focus();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (reload.disabled || !uploadTarget) return;
    const changingCategory = uploadTarget.mode === 'category';
    const categoryId = categoryFields.hidden ? undefined : categorySelect.value;
    const file = fileInput.files[0];
    if (!changingCategory) {
      if (!file || !/\.(docx?|xlsx?|pdf|jpe?g)$/i.test(file.name) || file.size > maxBytes) {
        showStatus(uploadStatus, '請選擇 8 MB 以內的 Word、Excel、PDF 或 JPG 檔案。', true);
        return;
      }
      if (!uploadTarget.revision && pendingFile && pendingFile !== file) uploadTarget.id = crypto.randomUUID();
      pendingFile = file;
    }
    const controls = [fileInput, categorySelect, $('save'), $('cancel'), uploadNew, reload];
    for (const control of controls) control.disabled = true;
    showStatus(uploadStatus, changingCategory ? '正在儲存分類…' : '正在上傳原檔…');
    try {
      const { id, revision, previousCategoryId } = uploadTarget;
      const { item } = changingCategory
        ? await request('handbook.category', { id, revision, categoryId, previousCategoryId })
        : await request('handbook.upload', { id, revision, categoryId, filename: file.name, data: await encodeFile(file) });
      items = [item, ...items.filter(existing => existing.id !== item.id)].sort((a, b) => b.updatedAt - a.updatedAt);
      if (changingCategory || activeCategory !== null) activeCategory = categoryOf(item).id;
      $('search').value = '';
      form.hidden = true;
      render();
      showStatus(status, changingCategory ? `已將「${item.title}」移到「${categoryOf(item).name}」。` : `已上傳 ${item.title} 第 ${item.revision} 版。`);
    } catch (error) {
      showError(uploadStatus, error);
    } finally {
      for (const control of controls) control.disabled = false;
    }
  });

  manageCategories.addEventListener('click', () => {
    if (reload.disabled) return;
    form.hidden = true;
    categoryManager.hidden = !categoryManager.hidden;
    if (!categoryManager.hidden) $('newCategoryName').focus();
  });
  $('closeCategories').addEventListener('click', () => {
    categoryManager.hidden = true;
    manageCategories.focus();
  });
  $('newCategoryForm').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('newCategoryName').value.trim();
    updateCategories('handbook.category.add', { name }, `已新增「${name}」分類。`);
  });
  uploadNew.addEventListener('click', () => openForm());
  $('cancel').addEventListener('click', () => { form.hidden = true; });
  $('search').addEventListener('input', () => { if (!filters.hidden) render(); });
  reload.addEventListener('click', load);
  $('update').addEventListener('click', () => location.reload());
  $('closePreview').addEventListener('click', () => preview.close());
  preview.addEventListener('close', () => {
    $('previewBody').replaceChildren();
    const url = previewUrl;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    previewUrl = undefined;
  });
  load();
})();
