(() => {
  'use strict';

  const PLUGIN_ID = 'openproject-scheduler';
  const pathMatch = window.location.pathname.match(/^(.*\/plugin\/[^/]+)\/assets\//);
  const ACTION_BASE = pathMatch ? `${pathMatch[1]}/action` : '../../action';
  const LOCALE_BASE = `../locale`;

  let messages = {};
  let currentLang = 'en';

  const state = {
    me: null,
    oauthProjects: [],
    groupTemplates: [],
    personalTemplates: [],
    selectedProjectMap: new Map(), // id -> { id, identifier, name, board_id, board_url }
    optedOutSet: new Set()
  };

  function detectLang() {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    if (urlLang) return urlLang;
    try {
      const parentLang = window.parent && window.parent.localStorage && window.parent.localStorage.getItem('lang');
      if (parentLang) return parentLang;
    } catch (e) {}
    const nav = (navigator.language || 'en').replace('-', '_');
    if (nav.startsWith('zh_TW') || nav.startsWith('zh_HK')) return 'zh_TW';
    if (nav.startsWith('zh')) return 'zh_CN';
    return nav.split('_')[0] || 'en';
  }

  function t(key, vars) {
    const parts = key.split('.');
    let cur = messages;
    for (const p of parts) {
      if (cur && typeof cur === 'object' && p in cur) cur = cur[p];
      else { cur = null; break; }
    }
    let str = typeof cur === 'string' ? cur : key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.split(`{{${k}}}`).join(String(v == null ? '' : v));
      }
    }
    return str;
  }

  async function loadLocale(lang) {
    currentLang = lang;
    for (const candidate of [lang, 'en']) {
      try {
        const res = await fetch(`${LOCALE_BASE}/${encodeURIComponent(candidate)}.json`);
        if (res.ok) {
          messages = await res.json();
          applyI18n();
          return;
        }
      } catch (e) {}
    }
  }

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const k = el.getAttribute('data-i18n');
      const v = t(k);
      if (v !== k) el.textContent = v;
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const k = el.getAttribute('data-i18n-placeholder');
      const v = t(k);
      if (v !== k) el.setAttribute('placeholder', v);
    });
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showAlert(msg, type = 'info') {
    const box = document.getElementById('alertBox');
    box.textContent = msg;
    box.className = `alert ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`;
    box.classList.remove('hidden');
  }

  async function api(action, opts = {}) {
    const res = await fetch(`${ACTION_BASE}/${action}`, {
      method: opts.method || 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || data.type || `HTTP ${res.status}`);
    }
    return data;
  }

  function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tabName}`));
    if (tabName === 'logs') loadLogs();
    if (tabName === 'admin') loadAdminTab();
  }

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  function computeRedirectUri() {
    const a = document.createElement('a');
    a.href = `${ACTION_BASE}/oauth_callback`;
    return a.href;
  }

  async function init() {
    await loadLocale(detectLang());
    document.getElementById('oauthRedirectUriCode').textContent = computeRedirectUri();
    try {
      await loadMe();
      if (state.me.is_admin && !state.me.configured) {
        switchTab('admin');
      }
    } catch (e) {
      showAlert(e.message, 'error');
    }
  }

  async function loadMe() {
    const me = await api('me');
    state.me = me;
    const roleSuffix = me.is_admin ? ` · ${t('header.admin')}` : '';
    document.getElementById('userBadge').textContent = `${me.display_name || me.username}${roleSuffix}`;
    if (me.is_admin) {
      document.querySelectorAll('.admin-only').forEach(el => el.classList.remove('hidden'));
    }

    document.getElementById('unconfiguredNotice').classList.toggle('hidden', !!me.configured);
    document.getElementById('userWorkspace').classList.toggle('hidden', !me.configured);

    state.selectedProjectMap.clear();
    const savedProjects = (me.user_config && me.user_config.projects) || [];
    savedProjects.forEach(p => state.selectedProjectMap.set(String(p.id), p));
    state.optedOutSet = new Set((me.user_config && me.user_config.opted_out_templates) || []);

    const csvItems = (me.user_config && me.user_config.custom_csv_items) || [];
    document.getElementById('customCsvTextarea').value = csvItems
      .map(i => `${i.subject || ''},${i.start_date || ''},${i.due_date || ''},${i.period_type || 'MONTHLY'},${i.description || ''}`)
      .join('\n');

    updateOAuthUI();
    renderSavedBoards();
    document.getElementById('scheduleInfoLine').textContent = t('user.schedule_info', {
      hour: String(me.schedule_hour).padStart(2, '0') + ':00',
      last: me.last_auto_run_date || '-'
    });

    await loadTemplates();
    if (me.oauth_connected) {
      await loadOAuthProjects();
    }
  }

  function updateOAuthUI() {
    const badge = document.getElementById('oauthStatusBadge');
    const loginBtn = document.getElementById('oauthLoginBtn');
    const refreshBtn = document.getElementById('refreshProjectsBtn');
    const logoutBtn = document.getElementById('oauthLogoutBtn');
    if (state.me.oauth_connected) {
      badge.className = 'badge success';
      badge.textContent = `${t('user.oauth_connected')}: ${state.me.oauth_user_name || state.me.oauth_user_login}`;
      loginBtn.classList.add('hidden');
      refreshBtn.classList.remove('hidden');
      logoutBtn.classList.remove('hidden');
    } else if (state.me.oauth_ever_logged_in) {
      badge.className = 'badge primary';
      badge.textContent = t('user.oauth_ever_connected');
      loginBtn.classList.remove('hidden');
      refreshBtn.classList.add('hidden');
      logoutBtn.classList.add('hidden');
    } else {
      badge.className = 'badge';
      badge.textContent = t('user.oauth_never_connected');
      loginBtn.classList.remove('hidden');
      refreshBtn.classList.add('hidden');
      logoutBtn.classList.add('hidden');
    }
  }

  function renderSavedBoards() {
    const wrap = document.getElementById('savedBoardsWrap');
    const list = Array.from(state.selectedProjectMap.values());
    if (!list.length) {
      wrap.innerHTML = `<p class="subtitle">${escapeHtml(t('user.no_saved_projects'))}</p>`;
      return;
    }
    wrap.innerHTML = list.map(p => `
      <span class="board-chip">
        <strong>${escapeHtml(p.name || p.id)}</strong>
        ${p.board_url ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(p.board_url)}" target="_blank" rel="noopener">${p.board_year ? `${escapeHtml(p.board_year)} ` : ''}${escapeHtml(t('user.open_board'))} ↗</a>` : ''}
        ${p.next_board_url && p.next_board_year ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(p.next_board_url)}" target="_blank" rel="noopener">${escapeHtml(p.next_board_year)} ↗</a>` : ''}
        ${p.board_warning ? `<span class="badge danger" title="${escapeHtml(p.board_warning)}">!</span>` : ''}
      </span>
    `).join('');
  }

  async function loadOAuthProjects(guideAfterLogin = false) {
    try {
      const data = await api('projects?privateOnly=true');
      state.oauthProjects = data.projects || [];
      const picker = document.getElementById('oauthProjectPicker');
      picker.classList.remove('hidden');
      if (state.selectedProjectMap.size === 0 && state.oauthProjects.length > 0) {
        const newest = state.oauthProjects[0];
        state.selectedProjectMap.set(String(newest.id), {
          id: String(newest.id),
          identifier: newest.identifier,
          name: newest.name
        });
        renderSavedBoards();
        if (guideAfterLogin) {
          showAlert(`${t('user.oauth_success')} ${t('user.auto_picked_notice')}「${newest.name}」— ${t('user.save_and_board')}`, 'success');
          picker.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      renderOAuthProjectPicker();
    } catch (e) {
      showAlert(e.message, 'error');
    }
  }

  function renderOAuthProjectPicker() {
    const q = document.getElementById('projectSearchInput').value.trim().toLowerCase();
    const box = document.getElementById('projectCheckList');
    const filtered = state.oauthProjects.filter(p =>
      !q || `${p.name} ${p.identifier}`.toLowerCase().includes(q)
    );
    if (!filtered.length) {
      box.innerHTML = `<span class="subtitle">${escapeHtml(t('user.no_private_projects'))}</span>`;
      return;
    }
    box.innerHTML = filtered.map((p, idx) => {
      const checked = state.selectedProjectMap.has(String(p.id));
      const latestTag = idx === 0 && !q ? `<span class="badge primary">${escapeHtml(t('user.latest_badge'))}</span>` : '';
      return `
        <label class="check-item">
          <input type="checkbox" class="proj-chk" value="${escapeHtml(p.id)}" ${checked ? 'checked' : ''}>
          <span><strong>${escapeHtml(p.name)}</strong> <span class="subtitle">(${escapeHtml(p.identifier)})</span> ${latestTag}</span>
        </label>
      `;
    }).join('');
    box.querySelectorAll('.proj-chk').forEach(chk => {
      chk.addEventListener('change', () => {
        const p = state.oauthProjects.find(x => String(x.id) === chk.value);
        if (!p) return;
        if (chk.checked) {
          const prev = state.selectedProjectMap.get(String(p.id)) || {};
          state.selectedProjectMap.set(String(p.id), { ...prev, id: String(p.id), identifier: p.identifier, name: p.name });
        } else {
          state.selectedProjectMap.delete(String(p.id));
        }
        renderSavedBoards();
      });
    });
  }

  document.getElementById('projectSearchInput').addEventListener('input', renderOAuthProjectPicker);

  document.getElementById('oauthLoginBtn').addEventListener('click', async () => {
    try {
      const data = await api('oauth_start', {
        method: 'POST',
        body: JSON.stringify({ redirect_uri: computeRedirectUri() })
      });
      window.open(data.authorize_url, 'openproject_oauth', 'width=640,height=720');
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  window.addEventListener('message', async (ev) => {
    if (ev.origin !== window.location.origin || !ev.data || ev.data.type !== 'openproject-oauth-done') return;
    if (ev.data.ok) {
      showAlert(t('user.oauth_success'), 'success');
      await loadMe();
      await loadOAuthProjects(true);
    } else {
      showAlert(ev.data.detail || 'OAuth2 failed', 'error');
    }
  });

  document.getElementById('refreshProjectsBtn').addEventListener('click', loadOAuthProjects);
  document.getElementById('oauthLogoutBtn').addEventListener('click', async () => {
    await api('oauth_disconnect', { method: 'POST', body: '{}' });
    document.getElementById('oauthProjectPicker').classList.add('hidden');
    await loadMe();
  });

  async function loadTemplates() {
    const data = await api('templates');
    state.groupTemplates = data.group_templates || [];
    state.personalTemplates = data.personal_templates || [];
    renderUserTemplates();
    if (state.me && state.me.is_admin) {
      renderAdminTemplates();
    }
  }

  function periodLabel(p) {
    return t(`period.${p}`) || p;
  }

  function renderUserTemplates() {
    const gBox = document.getElementById('userGroupTemplatesList');
    if (!state.groupTemplates.length) {
      gBox.innerHTML = `<p class="subtitle">${escapeHtml(t('tpl.empty'))}</p>`;
    } else {
      gBox.innerHTML = state.groupTemplates.map(tpl => {
        const active = !state.optedOutSet.has(tpl.id);
        return `
          <label class="tpl-row" style="cursor:pointer;">
            <span>
              <input type="checkbox" class="shared-tpl-chk" value="${escapeHtml(tpl.id)}" ${active ? 'checked' : ''}>
              <span class="badge primary">${escapeHtml(periodLabel(tpl.period_type))}</span>
              <strong>${escapeHtml(tpl.custom_name || t('tpl.default_code'))}</strong>
              ${tpl.description ? `<span class="subtitle"> — ${escapeHtml(tpl.description)}</span>` : ''}
            </span>
            <span class="badge ${active ? 'success' : ''}">${escapeHtml(active ? t('tpl.enabled') : t('tpl.opted_out'))}</span>
          </label>
        `;
      }).join('');
      gBox.querySelectorAll('.shared-tpl-chk').forEach(chk => {
        chk.addEventListener('change', () => {
          if (chk.checked) state.optedOutSet.delete(chk.value);
          else state.optedOutSet.add(chk.value);
          renderUserTemplates();
        });
      });
    }

    const pBox = document.getElementById('userPersonalTemplatesList');
    if (!state.personalTemplates.length) {
      pBox.innerHTML = `<p class="subtitle">${escapeHtml(t('tpl.empty'))}</p>`;
    } else {
      pBox.innerHTML = state.personalTemplates.map(tpl => `
        <div class="tpl-row">
          <span>
            <span class="badge">${escapeHtml(periodLabel(tpl.period_type))}</span>
            <strong>${escapeHtml(tpl.custom_name || t('tpl.default_code'))}</strong>
            ${tpl.description ? `<span class="subtitle"> — ${escapeHtml(tpl.description)}</span>` : ''}
          </span>
          <button type="button" class="btn btn-danger btn-sm btn-del-personal" data-id="${escapeHtml(tpl.id)}">${escapeHtml(t('common.delete'))}</button>
        </div>
      `).join('');
      pBox.querySelectorAll('.btn-del-personal').forEach(btn => {
        btn.addEventListener('click', async () => {
          await api(`templates?id=${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
          await loadTemplates();
        });
      });
    }
  }

  document.getElementById('addPersonalTplBtn').addEventListener('click', async () => {
    try {
      await api('templates', {
        method: 'POST',
        body: JSON.stringify({
          period_type: document.getElementById('personalPeriodType').value,
          custom_name: document.getElementById('personalCustomName').value.trim(),
          description: document.getElementById('personalDescription').value.trim(),
          enabled: true
        })
      });
      document.getElementById('personalCustomName').value = '';
      document.getElementById('personalDescription').value = '';
      await loadTemplates();
      showAlert(t('tpl.saved'), 'success');
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  function parseCsvItems() {
    const raw = document.getElementById('customCsvTextarea').value.trim();
    if (!raw) return [];
    const items = [];
    for (const line of raw.split(/\r?\n/)) {
      const cols = line.split(',').map(s => s.trim());
      if (cols.length >= 3 && cols[0] && cols[1] && cols[2]) {
        items.push({
          subject: cols[0],
          start_date: cols[1],
          due_date: cols[2],
          period_type: cols[3] || 'MONTHLY',
          description: cols.slice(4).join(',')
        });
      }
    }
    return items;
  }

  document.getElementById('saveUserConfigBtn').addEventListener('click', async () => {
    try {
      const res = await api('save_user_config', {
        method: 'POST',
        body: JSON.stringify({
          projects: Array.from(state.selectedProjectMap.values()),
          opted_out_templates: Array.from(state.optedOutSet),
          custom_csv_items: parseCsvItems()
        })
      });
      state.selectedProjectMap.clear();
      ((res.user_config && res.user_config.projects) || []).forEach(p => state.selectedProjectMap.set(String(p.id), p));
      renderSavedBoards();
      let msg = t('user.save_success');
      if (res.auto_picked_latest) msg += ` (${t('user.auto_picked_notice')})`;
      showAlert(msg, 'success');
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  function renderPreviewTable(res) {
    const wrap = document.getElementById('currentPreviewWrap');
    const body = document.getElementById('currentPreviewBody');
    const items = res.items || [];
    wrap.classList.remove('hidden');
    if (!items.length) {
      body.innerHTML = `<tr><td colspan="6" class="subtitle">${escapeHtml(t('preview.empty'))}</td></tr>`;
      return;
    }
    body.innerHTML = items.map(it => {
      const cls = it.status === 'CREATED' || it.status === 'WILL_CREATE' ? 'success'
        : it.status === 'FAILED' ? 'danger' : '';
      return `
        <tr>
          <td>${escapeHtml(it.project_name)}</td>
          <td><span class="badge">${escapeHtml(it.period_code)}</span></td>
          <td><strong>${escapeHtml(it.subject)}</strong></td>
          <td>${escapeHtml(it.start_date)} ~ ${escapeHtml(it.due_date)}</td>
          <td>${escapeHtml(it.type_name)}</td>
          <td><span class="badge ${cls}">${escapeHtml(it.status)}</span> ${it.error ? `<span class="subtitle">${escapeHtml(it.error)}</span>` : ''}</td>
        </tr>
      `;
    }).join('');
  }

  document.getElementById('previewCurrentBtn').addEventListener('click', async () => {
    try {
      const res = await api('preview_current', { method: 'POST', body: '{}' });
      renderPreviewTable(res);
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  document.getElementById('runCurrentBtn').addEventListener('click', async () => {
    try {
      const res = await api('run_current', { method: 'POST', body: '{}' });
      renderPreviewTable(res);
      await loadMe();
      showAlert(t('user.run_done', { created: res.created, skipped: res.skipped, failed: res.failed }), res.failed ? 'error' : 'success');
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  async function loadLogs() {
    try {
      const action = state.me && state.me.is_admin ? 'admin_logs' : 'logs';
      const data = await api(action);
      const tbody = document.getElementById('logsTableBody');
      const logs = data.logs || [];
      if (!logs.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="subtitle">${escapeHtml(t('logs.empty'))}</td></tr>`;
        return;
      }
      tbody.innerHTML = logs.map(l => `
        <tr>
          <td>${escapeHtml(new Date(l.timestamp).toLocaleString())}</td>
          <td>${escapeHtml(l.username)}</td>
          <td><span class="badge">${escapeHtml(l.trigger)}</span></td>
          <td>${escapeHtml(l.date)}</td>
          <td><strong>${l.created}</strong></td>
          <td>${l.skipped}</td>
          <td>${l.failed > 0 ? `<span class="badge danger">${l.failed}</span>` : 0}</td>
        </tr>
      `).join('');
    } catch (e) {
      showAlert(e.message, 'error');
    }
  }
  document.getElementById('refreshLogsBtn').addEventListener('click', loadLogs);

  // Admin Tab
  async function loadAdminTab() {
    try {
      const cfg = await api('admin_config');
      document.getElementById('adminBaseUrl').value = cfg.base_url || '';
      document.getElementById('adminOAuthClientId').value = cfg.oauth_client_id || '';
      document.getElementById('adminBoardName').value = cfg.board_name || '年度例行清單看板';
      document.getElementById('adminScheduleHour').value = cfg.schedule_hour != null ? cfg.schedule_hour : 1;
      document.getElementById('adminApiToken').value = '';
      document.getElementById('adminOAuthClientSecret').value = '';
      const tokBadge = document.getElementById('adminTokenStatusBadge');
      if (tokBadge) {
        tokBadge.className = cfg.admin_api_token_configured ? 'badge success' : 'badge';
        tokBadge.textContent = t(cfg.admin_api_token_configured ? 'admin.configured' : 'admin.not_configured');
      }
      const secBadge = document.getElementById('adminSecretStatusBadge');
      if (secBadge) {
        secBadge.className = cfg.oauth_client_secret_configured ? 'badge success' : 'badge';
        secBadge.textContent = t(cfg.oauth_client_secret_configured ? 'admin.configured' : 'admin.not_configured');
      }

      const targets = await api('admin_auth_targets');
      renderAdminAuthTargets(targets);
      await loadTemplates();
    } catch (e) {
      showAlert(e.message, 'error');
    }
  }

  function renderAdminAuthTargets(data) {
    const gBox = document.getElementById('adminGroupsList');
    gBox.innerHTML = (data.groups || []).map(g => `
      <label class="acl-item">
        <input type="checkbox" class="admin-grp-chk" value="${escapeHtml(g.id)}" ${g.authorized ? 'checked' : ''}>
        <span><strong>${escapeHtml(g.name)}</strong> <span class="subtitle">${escapeHtml(g.description)}</span></span>
      </label>
    `).join('');

    const uBox = document.getElementById('adminUsersList');
    uBox.innerHTML = (data.users || []).map(u => `
      <label class="acl-item">
        <input type="checkbox" class="admin-usr-chk" value="${escapeHtml(u.id)}" ${u.authorized ? 'checked' : ''}>
        <span>
          <strong>${escapeHtml(u.name || u.username)}</strong> (${escapeHtml(u.username)})
          ${u.op_user_id ? `<span class="badge success">OP #${escapeHtml(u.op_user_id)}</span>` : `<span class="badge">${escapeHtml(t('admin.unbound'))}</span>`}
        </span>
      </label>
    `).join('');
  }

  function renderAdminTemplates() {
    const box = document.getElementById('adminGroupTemplatesList');
    if (!state.groupTemplates.length) {
      box.innerHTML = `<p class="subtitle">${escapeHtml(t('tpl.empty'))}</p>`;
      return;
    }
    box.innerHTML = state.groupTemplates.map(tpl => `
      <div class="tpl-row">
        <span>
          <span class="badge primary">${escapeHtml(periodLabel(tpl.period_type))}</span>
          <strong>${escapeHtml(tpl.custom_name || t('tpl.default_code'))}</strong>
          ${tpl.description ? `<span class="subtitle"> — ${escapeHtml(tpl.description)}</span>` : ''}
        </span>
        <button type="button" class="btn btn-danger btn-sm btn-del-admin-tpl" data-id="${escapeHtml(tpl.id)}">${escapeHtml(t('common.delete'))}</button>
      </div>
    `).join('');
    box.querySelectorAll('.btn-del-admin-tpl').forEach(btn => {
      btn.addEventListener('click', async () => {
        await api(`admin_templates?id=${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
        await loadTemplates();
      });
    });
  }

  document.getElementById('copyRedirectUriBtn').addEventListener('click', () => {
    const txt = document.getElementById('oauthRedirectUriCode').textContent;
    navigator.clipboard && navigator.clipboard.writeText(txt);
    showAlert(t('admin.copied'), 'success');
  });

  document.getElementById('testAdminTokenBtn').addEventListener('click', async () => {
    try {
      const res = await api('admin_test_token', {
        method: 'POST',
        body: JSON.stringify({
          base_url: document.getElementById('adminBaseUrl').value.trim(),
          admin_api_token: document.getElementById('adminApiToken').value.trim()
        })
      });
      showAlert(t('admin.test_ok', { name: res.op_name || res.op_login, id: res.op_user_id }), 'success');
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  document.getElementById('saveAdminConfigBtn').addEventListener('click', async () => {
    try {
      await api('admin_config', {
        method: 'POST',
        body: JSON.stringify({
          base_url: document.getElementById('adminBaseUrl').value.trim(),
          admin_api_token: document.getElementById('adminApiToken').value.trim(),
          oauth_client_id: document.getElementById('adminOAuthClientId').value.trim(),
          oauth_client_secret: document.getElementById('adminOAuthClientSecret').value.trim(),
          board_name: document.getElementById('adminBoardName').value.trim(),
          schedule_hour: parseInt(document.getElementById('adminScheduleHour').value, 10) || 1
        })
      });
      showAlert(t('admin.config_saved'), 'success');
      await loadMe();
      await loadAdminTab();
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  document.getElementById('saveAuthTargetsBtn').addEventListener('click', async () => {
    try {
      const groups = Array.from(document.querySelectorAll('.admin-grp-chk:checked')).map(el => el.value);
      const users = Array.from(document.querySelectorAll('.admin-usr-chk:checked')).map(el => el.value);
      const res = await api('admin_auth_targets', {
        method: 'POST',
        body: JSON.stringify({ authorized_groups: groups, authorized_users: users })
      });
      showAlert(t('admin.auth_saved', { matched: res.matched_count, total: res.total_members }), 'success');
      await loadAdminTab();
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  document.getElementById('addAdminTplBtn').addEventListener('click', async () => {
    try {
      await api('admin_templates', {
        method: 'POST',
        body: JSON.stringify({
          period_type: document.getElementById('adminPeriodType').value,
          custom_name: document.getElementById('adminCustomName').value.trim(),
          description: document.getElementById('adminDescription').value.trim(),
          enabled: true
        })
      });
      document.getElementById('adminCustomName').value = '';
      document.getElementById('adminDescription').value = '';
      await loadTemplates();
      showAlert(t('tpl.saved'), 'success');
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  document.getElementById('adminRunAllBtn').addEventListener('click', async () => {
    try {
      const res = await api('admin_run_all', { method: 'POST', body: '{}' });
      showAlert(t('user.run_done', { created: res.created, skipped: res.skipped, failed: res.failed }), res.failed ? 'error' : 'success');
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  init();
})();
