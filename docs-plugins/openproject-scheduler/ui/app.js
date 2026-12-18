(() => {
  'use strict';

  const PLUGIN_ID = 'openproject-scheduler';
  const pathMatch = window.location.pathname.match(/^(.*\/plugin\/[^/]+)\/assets\//);
  const ACTION_BASE = pathMatch ? `${pathMatch[1]}/action` : '../../action';
  const LOCALE_BASE = `../locale`;

  function applyTheme(isDark) {
    document.documentElement.classList.toggle('dark-mode', Boolean(isDark));
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  }
  function detectInitialTheme() {
    const tParam = new URLSearchParams(window.location.search).get('theme');
    if (tParam === 'dark') return true;
    if (tParam === 'light') return false;
    try {
      if (window.parent && window.parent !== window && window.parent.document) {
        return window.parent.document.documentElement.classList.contains('dark-mode');
      }
    } catch (e) {}
    try {
      return localStorage.getItem('fbv-dark-mode') === 'true';
    } catch (e) {
      return false;
    }
  }
  applyTheme(detectInitialTheme());
  window.addEventListener('message', (ev) => {
    if (ev.origin !== window.location.origin) return;
    if (ev.data && ev.data.type === 'fbv-theme') {
      applyTheme(Boolean(ev.data.dark));
    }
  });
  window.addEventListener('storage', (ev) => {
    if (ev.key === 'fbv-dark-mode') {
      applyTheme(ev.newValue === 'true');
    }
  });

  let messages = {};
  let currentLang = 'en';

  const state = {
    me: null,
    oauthProjects: [],
    groupTemplates: [],
    personalTemplates: [],
    selectedProjectMap: new Map(), // id -> { id, identifier, name, board_id, board_url }
    optedOutSet: new Set(),
    configDirty: false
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
    state.configDirty = false;

    updateOAuthUI();
    renderSavedBoards();
    renderUserArchiveSelect();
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
    const clearBtn = document.getElementById('clearProjectsBtn');
    const list = Array.from(state.selectedProjectMap.values());
    if (clearBtn) clearBtn.classList.toggle('hidden', list.length === 0);
    if (!list.length) {
      wrap.innerHTML = `<p class="subtitle">${escapeHtml(t('user.no_saved_projects'))}</p>`;
      return;
    }
    const liveIds = state.oauthProjects.length ? new Set(state.oauthProjects.map(x => String(x.id))) : null;
    wrap.innerHTML = list.map(p => {
      const isMissing = liveIds && !liveIds.has(String(p.id));
      return `
      <span class="board-chip">
        <strong>${escapeHtml(p.name || p.id)}</strong>
        ${isMissing ? `<span class="badge danger">${escapeHtml(t('user.project_missing'))}</span>` : ''}
        ${!isMissing && p.board_url ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(p.board_url)}" target="_blank" rel="noopener">${p.board_year ? `${escapeHtml(p.board_year)} ` : ''}${escapeHtml(t('user.open_board'))} ↗</a>` : ''}
        ${!isMissing && p.next_board_url && p.next_board_year ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(p.next_board_url)}" target="_blank" rel="noopener">${escapeHtml(p.next_board_year)} ↗</a>` : ''}
        ${p.board_warning ? `<span class="badge danger" title="${escapeHtml(p.board_warning)}">!</span>` : ''}
        <button type="button" class="btn btn-danger btn-sm btn-remove-proj" data-id="${escapeHtml(p.id)}" title="${escapeHtml(t('common.delete'))}" style="padding:2px 7px; line-height:1;">×</button>
      </span>`;
    }).join('');

    wrap.querySelectorAll('.btn-remove-proj').forEach(btn => {
      btn.addEventListener('click', async () => {
        state.selectedProjectMap.delete(String(btn.dataset.id));
        renderSavedBoards();
        renderOAuthProjectPicker();
        try {
          await saveUserConfig({ silent: false, explicitClear: state.selectedProjectMap.size === 0 });
        } catch (e) {
          showAlert(e.message, 'error');
        }
      });
    });
  }

  document.getElementById('clearProjectsBtn').addEventListener('click', async () => {
    state.selectedProjectMap.clear();
    renderSavedBoards();
    renderOAuthProjectPicker();
    try {
      await saveUserConfig({ silent: false, explicitClear: true });
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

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
        state.configDirty = true;
        renderSavedBoards();
        if (guideAfterLogin) {
          showAlert(`${t('user.oauth_success')} ${t('user.auto_picked_notice')}「${newest.name}」— ${t('user.save_and_board')}`, 'success');
          picker.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      renderSavedBoards();
      renderOAuthProjectPicker();
      renderUserArchiveSelect();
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
      chk.addEventListener('change', async () => {
        const p = state.oauthProjects.find(x => String(x.id) === chk.value);
        if (!p) return;
        if (chk.checked) {
          const prev = state.selectedProjectMap.get(String(p.id)) || {};
          state.selectedProjectMap.set(String(p.id), { ...prev, id: String(p.id), identifier: p.identifier, name: p.name });
        } else {
          state.selectedProjectMap.delete(String(p.id));
        }
        state.configDirty = true;
        renderSavedBoards();
        try {
          await saveUserConfig({ silent: false, explicitClear: state.selectedProjectMap.size === 0 });
        } catch (e) {
          showAlert(e.message, 'error');
        }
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
    state.oauthProjects = [];
    document.getElementById('oauthProjectPicker').classList.add('hidden');
    await loadMe();
    renderUserArchiveSelect();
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
          state.configDirty = true;
          renderUserTemplates();
        });
      });
    }
  }

  function setInlineSaveStatus(text, type) {
    const el = document.getElementById('saveStatusInline');
    if (!el) return;
    el.textContent = text || '';
    el.style.color = type === 'success' ? '#15803d' : type === 'error' ? '#b91c1c' : '#64748b';
  }

  async function saveUserConfig({ silent = false, explicitClear = false } = {}) {
    setInlineSaveStatus(t('user.saving'), 'info');
    try {
      const res = await api('save_user_config', {
        method: 'POST',
        body: JSON.stringify({
          projects: Array.from(state.selectedProjectMap.values()),
          opted_out_templates: Array.from(state.optedOutSet),
          explicit_clear: !!explicitClear
        })
      });
      state.selectedProjectMap.clear();
      const savedList = (res.user_config && res.user_config.projects) || [];
      savedList.forEach(p => state.selectedProjectMap.set(String(p.id), p));
      state.configDirty = false;
      renderSavedBoards();
      renderOAuthProjectPicker();

      const names = savedList.map(p => p.name || p.id).join('、');
      let msg = names
        ? t('user.saved_with_projects', { projects: names })
        : t('user.saved_empty');
      if (res.auto_picked_latest) msg += ` (${t('user.auto_picked_notice')})`;
      setInlineSaveStatus(`✓ ${msg}`, 'success');
      if (!silent) {
        showAlert(msg, 'success');
      }
      return res;
    } catch (e) {
      setInlineSaveStatus(`✗ ${e.message}`, 'error');
      throw e;
    }
  }

  document.getElementById('saveUserConfigBtn').addEventListener('click', async () => {
    try {
      await saveUserConfig({ silent: false, explicitClear: state.selectedProjectMap.size === 0 });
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
      if (state.configDirty) {
        await saveUserConfig({ silent: true, explicitClear: state.selectedProjectMap.size === 0 });
      }
      const res = await api('preview_current', { method: 'POST', body: '{}' });
      renderPreviewTable(res);
    } catch (e) {
      showAlert(e.message, 'error');
    }
  });

  document.getElementById('runCurrentBtn').addEventListener('click', async () => {
    try {
      if (state.configDirty) {
        await saveUserConfig({ silent: true, explicitClear: state.selectedProjectMap.size === 0 });
      }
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

    loadAdminOpUsers();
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
      </div>
    `).join('');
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

  // --- Project Archive & Clean Renewal (User & Admin) ---
  function currentYearNum() {
    if (state.me && state.me.today && state.me.today.length >= 4) {
      return state.me.today.substring(0, 4);
    }
    return String(new Date().getFullYear());
  }

  function defaultArchiveName(projName) {
    return projName ? `archive_${currentYearNum()}_${projName}` : '';
  }

  function renderUserArchiveSelect() {
    const sel = document.getElementById('userArchiveProjectSelect');
    const nameInput = document.getElementById('userArchiveNameInput');
    const btn = document.getElementById('userArchiveBtn');
    if (!sel) return;
    const oauthReady = !!(state.me && state.me.oauth_connected);
    if (!oauthReady) {
      sel.innerHTML = `<option value="">${escapeHtml(t('archive.oauth_required'))}</option>`;
      sel.disabled = true;
      if (nameInput) {
        nameInput.value = '';
        nameInput.disabled = true;
      }
      if (btn) btn.disabled = true;
      return;
    }
    const source = state.oauthProjects || [];
    if (!source.length) {
      sel.innerHTML = `<option value="">${escapeHtml(t('archive.no_projects'))}</option>`;
      sel.disabled = true;
      if (nameInput) {
        nameInput.value = '';
        nameInput.disabled = true;
      }
      if (btn) btn.disabled = true;
      return;
    }
    sel.disabled = false;
    if (nameInput) nameInput.disabled = false;
    if (btn) btn.disabled = false;
    const prevVal = sel.value;
    sel.innerHTML = source.map(p =>
      `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name || p.id)}">${escapeHtml(p.name || p.id)} (${escapeHtml(p.identifier || p.id)})</option>`
    ).join('');
    if (prevVal && source.some(p => String(p.id) === prevVal)) {
      sel.value = prevVal;
    }
    const chosen = sel.options[sel.selectedIndex];
    if (nameInput && chosen) {
      nameInput.value = defaultArchiveName(chosen.dataset.name || '');
    }
  }

  document.getElementById('userArchiveProjectSelect').addEventListener('change', () => {
    const sel = document.getElementById('userArchiveProjectSelect');
    const chosen = sel.options[sel.selectedIndex];
    document.getElementById('userArchiveNameInput').value = chosen ? defaultArchiveName(chosen.dataset.name || '') : '';
  });

  document.getElementById('userArchiveKeepContinuing').addEventListener('change', (ev) => {
    const checked = ev.target.checked;
    document.getElementById('userArchiveKeepWpWrap').classList.toggle('hidden', !checked);
    if (!checked) document.getElementById('userArchiveKeepWp').checked = false;
  });

  function setArchiveLoading(btn, loading) {
    const overlay = document.getElementById('archiveLoadingOverlay');
    if (overlay) {
      overlay.classList.toggle('hidden', !loading);
    }
    if (btn) {
      btn.disabled = !!loading;
      btn.textContent = loading ? t('archive.processing') : t('archive.run_btn');
    }
  }

  document.getElementById('userArchiveBtn').addEventListener('click', async () => {
    const sel = document.getElementById('userArchiveProjectSelect');
    const projectId = sel.value;
    if (!projectId) {
      showAlert(t('archive.no_projects'), 'error');
      return;
    }
    const origName = (sel.options[sel.selectedIndex] && sel.options[sel.selectedIndex].dataset.name) || projectId;
    const archiveName = document.getElementById('userArchiveNameInput').value.trim() || defaultArchiveName(origName);
    const keepContinuing = document.getElementById('userArchiveKeepContinuing').checked;
    const keepWp = keepContinuing && document.getElementById('userArchiveKeepWp').checked;
    const confirmMsg = keepContinuing
      ? t('archive.confirm_renew', { orig: origName, archive: archiveName })
      : t('archive.confirm_only', { orig: origName, archive: archiveName });
    if (!window.confirm(confirmMsg)) return;

    const btn = document.getElementById('userArchiveBtn');
    setArchiveLoading(btn, true);
    let alertMsg = '';
    try {
      const res = await api('archive_project', {
        method: 'POST',
        body: JSON.stringify({
          project_id: projectId,
          archive_name: archiveName,
          keep_continuing: keepContinuing,
          keep_work_packages: keepWp
        })
      });
      let msg = res.keep_continuing
        ? t('archive.done_renew', { archive: res.archived_project_name, fresh: res.new_project_name })
        : t('archive.done_only', { archive: res.archived_project_name });
      if (res.keep_continuing && res.keep_work_packages) {
        msg += ' ' + t('archive.recreated_suffix', { count: res.recreated_work_packages || 0 });
        if (res.recreate_warning) {
          msg += ` (${res.recreate_warning})`;
        }
      }
      showAlert(msg, res.failed_work_packages ? 'error' : 'success');
      alertMsg = msg;
      await loadMe();
      if (state.me && state.me.oauth_connected) {
        await loadOAuthProjects(false);
      }
    } catch (e) {
      const failMsg = `${t('archive.failed_prefix')}${e.message}`;
      showAlert(failMsg, 'error');
      alertMsg = failMsg;
    } finally {
      setArchiveLoading(btn, false);
    }
    if (alertMsg) {
      window.alert(alertMsg);
    }
  });

  let adminArchiveProjectsCache = [];
  async function loadAdminOpUsers() {
    const sel = document.getElementById('adminArchiveUserSelect');
    const pSel = document.getElementById('adminArchiveProjectSelect');
    const nameInput = document.getElementById('adminArchiveNameInput');
    if (!sel) return;
    try {
      const data = await api('admin_op_users');
      const opUsers = data.users || [];
      if (!opUsers.length) {
        sel.innerHTML = `<option value="">${escapeHtml(t('archive.no_bound_users'))}</option>`;
        pSel.innerHTML = '';
        nameInput.value = '';
        return;
      }
      const prev = sel.value;
      sel.innerHTML = opUsers.map(u => {
        const displayName = u.name || u.login;
        return `<option value="${escapeHtml(u.op_user_id)}" data-docs-user-id="${escapeHtml(u.docs_user_id || '')}" data-op-name="${escapeHtml(u.login || displayName)}">${escapeHtml(displayName)} (${escapeHtml(u.login)} · OP #${escapeHtml(u.op_user_id)})</option>`;
      }).join('');
      if (prev && opUsers.some(u => String(u.op_user_id) === prev)) {
        sel.value = prev;
      }
      await loadAdminArchiveProjects();
    } catch (e) {
      sel.innerHTML = `<option value="">${escapeHtml(e.message)}</option>`;
      pSel.innerHTML = '';
      nameInput.value = '';
    }
  }

  async function loadAdminArchiveProjects() {
    const opUserId = document.getElementById('adminArchiveUserSelect').value;
    const pSel = document.getElementById('adminArchiveProjectSelect');
    const nameInput = document.getElementById('adminArchiveNameInput');
    if (!opUserId) {
      pSel.innerHTML = '';
      nameInput.value = '';
      return;
    }
    try {
      const data = await api(`admin_user_projects?opUserId=${encodeURIComponent(opUserId)}`);
      adminArchiveProjectsCache = data.projects || [];
      if (!adminArchiveProjectsCache.length) {
        pSel.innerHTML = `<option value="">${escapeHtml(t('archive.no_projects'))}</option>`;
        nameInput.value = '';
        return;
      }
      pSel.innerHTML = adminArchiveProjectsCache.map(p =>
        `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name || p.id)}">${escapeHtml(p.name || p.id)} (${escapeHtml(p.identifier || p.id)})</option>`
      ).join('');
      const chosen = pSel.options[pSel.selectedIndex];
      nameInput.value = chosen ? defaultArchiveName(chosen.dataset.name || '') : '';
    } catch (e) {
      pSel.innerHTML = `<option value="">${escapeHtml(e.message)}</option>`;
      nameInput.value = '';
    }
  }

  document.getElementById('adminArchiveUserSelect').addEventListener('change', loadAdminArchiveProjects);
  document.getElementById('adminArchiveProjectSelect').addEventListener('change', () => {
    const pSel = document.getElementById('adminArchiveProjectSelect');
    const chosen = pSel.options[pSel.selectedIndex];
    document.getElementById('adminArchiveNameInput').value = chosen ? defaultArchiveName(chosen.dataset.name || '') : '';
  });

  document.getElementById('adminArchiveKeepContinuing').addEventListener('change', (ev) => {
    const checked = ev.target.checked;
    document.getElementById('adminArchiveKeepWpWrap').classList.toggle('hidden', !checked);
    if (!checked) document.getElementById('adminArchiveKeepWp').checked = false;
  });

  document.getElementById('adminArchiveBtn').addEventListener('click', async () => {
    const uSel = document.getElementById('adminArchiveUserSelect');
    const opUserId = uSel.value;
    const chosenUserOpt = uSel.options[uSel.selectedIndex];
    const targetUserId = (chosenUserOpt && chosenUserOpt.dataset.docsUserId) || '';
    const opUserName = (chosenUserOpt && chosenUserOpt.dataset.opName) || '';
    const pSel = document.getElementById('adminArchiveProjectSelect');
    const projectId = pSel.value;
    if (!opUserId || !projectId) {
      showAlert(t('archive.no_projects'), 'error');
      return;
    }
    const origName = (pSel.options[pSel.selectedIndex] && pSel.options[pSel.selectedIndex].dataset.name) || projectId;
    const archiveName = document.getElementById('adminArchiveNameInput').value.trim() || defaultArchiveName(origName);
    const keepContinuing = document.getElementById('adminArchiveKeepContinuing').checked;
    const keepWp = keepContinuing && document.getElementById('adminArchiveKeepWp').checked;
    const confirmMsg = keepContinuing
      ? t('archive.confirm_renew', { orig: origName, archive: archiveName })
      : t('archive.confirm_only', { orig: origName, archive: archiveName });
    if (!window.confirm(confirmMsg)) return;

    const btn = document.getElementById('adminArchiveBtn');
    setArchiveLoading(btn, true);
    let alertMsg = '';
    try {
      const res = await api('admin_archive_project', {
        method: 'POST',
        body: JSON.stringify({
          op_user_id: opUserId,
          op_user_name: opUserName,
          target_user_id: targetUserId,
          project_id: projectId,
          archive_name: archiveName,
          keep_continuing: keepContinuing,
          keep_work_packages: keepWp
        })
      });
      let msg = res.keep_continuing
        ? t('archive.done_renew', { archive: res.archived_project_name, fresh: res.new_project_name })
        : t('archive.done_only', { archive: res.archived_project_name });
      if (res.keep_continuing && res.keep_work_packages) {
        msg += ' ' + t('archive.recreated_suffix', { count: res.recreated_work_packages || 0 });
        if (res.recreate_warning) {
          msg += ` (${res.recreate_warning})`;
        }
      }
      showAlert(msg, res.failed_work_packages ? 'error' : 'success');
      alertMsg = msg;
      await loadAdminArchiveProjects();
      await loadMe();
    } catch (e) {
      const failMsg = `${t('archive.failed_prefix')}${e.message}`;
      showAlert(failMsg, 'error');
      alertMsg = failMsg;
    } finally {
      setArchiveLoading(btn, false);
    }
    if (alertMsg) {
      window.alert(alertMsg);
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
