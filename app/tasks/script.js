/* ==========================================================================
   VERDE OS — TASKS WORKSPACE CONTROLLER
   Enterprise Task Management System
   ========================================================================== */

(function () {
  'use strict';

  let currentSort = 'Deadline';
  let currentFilter = 'All';
  let currentTimeframe = 'Daily';
  let currentSearch = '';
  let myTasksActive = true;
  let activeKpiFilter = null; // null | 'pending' | 'completed' | 'lastday-due' | 'blocked' | 'deadline-today' | 'additional-done'

  function isAdditionalTask(t) {
    return !!(t && Array.isArray(t.tags) && t.tags.includes('__additional_task'));
  }

  function applyDeadlineFilterAndSort(baseList, mode) {
    if (!mode || mode === 'All') return (baseList || []).slice();
    const nowB = new Date();
    const todayB = formatLocalYMD(nowB);
    const twoDaysDt = new Date(nowB.getFullYear(), nowB.getMonth(), nowB.getDate() + 2);
    const twoDaysB = formatLocalYMD(twoDaysDt);
    const bDay = nowB.getDay();
    const bDiffMon = (bDay === 0 ? -6 : 1) - bDay;
    const bMon = new Date(nowB.getFullYear(), nowB.getMonth(), nowB.getDate() + bDiffMon);
    const bSun = new Date(bMon.getFullYear(), bMon.getMonth(), bMon.getDate() + 6);
    const monB = formatLocalYMD(bMon);
    const sunB = formatLocalYMD(bSun);
    const monthPrefixB = todayB.substring(0, 7);

    let out = (baseList || []).slice();
    if (mode !== 'SoonestFirst') {
      out = out.filter(t => {
        const dYmd = extractLocalYMD(t.dueDate);
        if (mode === 'Today') return dYmd === todayB;
        if (mode === '2Days') return dYmd && dYmd >= todayB && dYmd <= twoDaysB;
        if (mode === 'ThisWeek') return dYmd && dYmd >= monB && dYmd <= sunB;
        if (mode === 'ThisMonth') return dYmd && dYmd.substring(0, 7) === monthPrefixB;
        if (mode === 'Overdue') return dYmd && dYmd < todayB && isPendingStatus(t);
        if (mode === 'NoDate') return !dYmd;
        return true;
      });
    }
    const pWeight = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
    out.sort((a, b) => {
      const da = extractLocalYMD(a.dueDate) || '9999-12-31';
      const db = extractLocalYMD(b.dueDate) || '9999-12-31';
      if (da !== db) return da.localeCompare(db);
      return (pWeight[b.priority] || 0) - (pWeight[a.priority] || 0);
    });
    return out;
  }

  function isTaskBlocked(t, allTasks) {
    if (!t || t.status === 'Completed' || t.status === 'Done' || t.status === 'Archived') return false;
    if (!Array.isArray(t.dependencies) || t.dependencies.length === 0) return false;
    return t.dependencies.some(depId => {
      if (!depId || depId === t.id) return false;
      const depT = (allTasks || []).find(tx => tx.id === depId && !tx.isDeleted);
      return depT && depT.status !== 'Completed';
    });
  }
  let currentBoardDeadlineFilter = 'All'; // 'All' | 'SoonestFirst' | 'Today' | '2Days' | 'ThisWeek' | 'ThisMonth' | 'Overdue' | 'NoDate'

  function syncDeadlineFilterButtons(labelText) {
    const btnBoardDeadline = document.getElementById('btn-board-deadline-toggle');
    const lblBoardDeadline = document.getElementById('board-deadline-label');
    const btnTopDeadline = document.getElementById('btn-top-deadline-toggle');
    const lblTopDeadline = document.getElementById('top-deadline-label');
    const defaultLabels = {
      'All': 'Deadline: All',
      'SoonestFirst': 'Sort: Soonest Deadline',
      'Today': 'Due Today',
      '2Days': 'Within 2 Days',
      'ThisWeek': 'This Week',
      'ThisMonth': 'This Month',
      'Overdue': 'Overdue (Past Due)',
      'NoDate': 'No Due Date'
    };
    const resolvedLabel = labelText || defaultLabels[currentBoardDeadlineFilter] || 'Deadline: All';
    const isAct = currentBoardDeadlineFilter !== 'All';
    [
      { btn: btnBoardDeadline, lbl: lblBoardDeadline },
      { btn: btnTopDeadline, lbl: lblTopDeadline }
    ].forEach(pair => {
      if (pair.lbl) pair.lbl.textContent = resolvedLabel;
      if (pair.btn) {
        pair.btn.style.borderColor = isAct ? 'var(--primary)' : 'var(--border)';
        pair.btn.style.color = isAct ? 'var(--primary)' : '';
      }
    });
    document.querySelectorAll('.board-deadline-option').forEach(o => {
      const match = (o.getAttribute('data-deadline') || 'All') === currentBoardDeadlineFilter;
      o.classList.toggle('active', match);
      o.style.background = match ? 'var(--bg-2)' : 'transparent';
    });
  }
  let activeFieldDashboardFilter = 'All'; // 'All' | Field name | 'Uncategorized'
  let activeFieldDashboardAssigneeFilter = 'All'; // 'All' | assignee display name | 'Unassigned'
  let taskFieldsTaskSort = 'default'; // 'default' | 'alpha_asc' | 'alpha_desc' | 'num_asc' | 'num_desc' | 'latest_update' | 'date_asc' | 'date_desc'
  let _lastFieldDashboardArgs = null;

  const TASK_FIELD_OPTIONS = ['Project', 'Managemental', 'Sales', 'Design', 'Marketing', 'Development', 'Operations', 'Other'];

  function getSavedCustomTaskFields() {
    try {
      const raw = localStorage.getItem('verde_custom_task_fields');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.trim()) : [];
    } catch (e) { return []; }
  }

  function getSavedCustomSubFields(fieldName) {
    try {
      const raw = localStorage.getItem('verde_custom_task_subfields');
      const map = raw ? JSON.parse(raw) : {};
      const list = map && fieldName ? map[fieldName] : [];
      return Array.isArray(list) ? list.filter(x => typeof x === 'string' && x.trim()) : [];
    } catch (e) { return []; }
  }

  function saveCustomTaskFieldMeta(fieldName, subFieldName) {
    const fld = (fieldName || '').trim();
    const sub = (subFieldName || '').trim();
    if (fld && !TASK_FIELD_OPTIONS.some(o => o.toLowerCase() === fld.toLowerCase())) {
      try {
        const list = getSavedCustomTaskFields();
        if (!list.some(o => o.toLowerCase() === fld.toLowerCase())) {
          list.push(fld);
          localStorage.setItem('verde_custom_task_fields', JSON.stringify(list));
        }
      } catch (e) { }
    }
    if (fld && sub) {
      try {
        const raw = localStorage.getItem('verde_custom_task_subfields');
        const map = (raw ? JSON.parse(raw) : {}) || {};
        const arr = Array.isArray(map[fld]) ? map[fld] : [];
        if (!arr.some(o => o.toLowerCase() === sub.toLowerCase())) {
          arr.push(sub);
          map[fld] = arr;
          localStorage.setItem('verde_custom_task_subfields', JSON.stringify(map));
        }
      } catch (e) { }
    }
  }

  function getAllAvailableTaskFields(extraTasks) {
    const out = [];
    const seen = new Set();
    const addField = f => {
      const v = (f || '').trim();
      if (!v || v === 'Uncategorized') return;
      const k = v.toLowerCase();
      if (!seen.has(k)) { seen.add(k); out.push(v); }
    };
    TASK_FIELD_OPTIONS.forEach(addField);
    getSavedCustomTaskFields().forEach(addField);
    (extraTasks || window.lastFilteredTasks || []).forEach(t => {
      const fi = getTaskFieldInfo(t);
      if (fi.field) addField(fi.field);
    });
    return out;
  }

  function populateTaskFieldDropdowns(preselectField, extraTasks) {
    const allFields = getAllAvailableTaskFields(extraTasks);
    const modal = document.getElementById('create-task-modal');
    const skipSelectReset = (preselectField === null && modal && modal.style.display === 'flex');
    const selFld = document.getElementById('selTaskField');
    const inpFld = document.getElementById('inpTaskField');
    if (selFld && !skipSelectReset) {
      selFld.innerHTML = '<option value="">Optional — Select Field...</option>' +
        allFields.map(f => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join('') +
        '<option value="__custom__">+ Add Custom Field...</option>';
      const target = (preselectField || '').trim();
      if (target) {
        const match = allFields.find(f => f.toLowerCase() === target.toLowerCase());
        if (match) {
          selFld.value = match;
          if (inpFld) { inpFld.style.display = 'none'; inpFld.value = ''; }
        } else {
          selFld.value = '__custom__';
          if (inpFld) { inpFld.style.display = 'block'; inpFld.value = target; }
        }
      } else {
        selFld.value = '';
        if (inpFld) { inpFld.style.display = 'none'; inpFld.value = ''; }
      }
    }

    const filterFieldEl = document.getElementById('filter-field');
    if (filterFieldEl) {
      const curFilterVal = filterFieldEl.value || 'All';
      filterFieldEl.innerHTML = '<option value="All">All Fields</option>' +
        allFields.map(f => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join('') +
        '<option value="Uncategorized">Uncategorized</option>';
      if (Array.from(filterFieldEl.options).some(o => o.value === curFilterVal)) {
        filterFieldEl.value = curFilterVal;
      }
    }
  }

  const TASK_FIELD_LABELS = {
    'Project': { label: 'Project Scope / Deliverable', options: ['General Project Work', 'Client Delivery', 'Milestone', 'Maintenance & Updates'] },
    'Managemental': { label: 'Management Focus', options: ['Internal Management', 'Team Management', 'Project Management', 'Client Management', 'Finance Management', 'Operations Management'] },
    'Sales': { label: 'Client / Sales Pipeline', options: ['Cold Outreach', 'Proposal / Pitch', 'Discovery Call', 'Follow Up', 'Deal Closing', 'Account Expansion'] },
    'Design': { label: 'Design Focus', options: ['UI / UX Design', 'Website Prototype', 'Brand Identity', 'Social Media Creatives', 'Motion / Video'] },
    'Marketing': { label: 'Marketing Channel', options: ['Social Media Marketing', 'SEO', 'Cold Mail / Outreach', 'Content Creation', 'Paid Ads', 'Campaign Strategy'] },
    'Development': { label: 'Engineering Focus', options: ['Frontend', 'Backend / API', 'Database / Cloud', 'ERP Enhancement', 'Bug Fix / QA', 'Deployment'] },
    'Operations': { label: 'Operations Area', options: ['Onboarding', 'Documentation', 'Compliance / Legal', 'Vendor Coordination', 'Client Support'] },
    'Other': { label: 'Custom Scope / Topic', options: [] }
  };

  function getTaskFieldInfo(t) {
    if (!t) return { field: '', subField: '' };
    let field = t.taskField || '';
    let subField = t.taskSubField || '';
    if ((!field || !subField) && Array.isArray(t.tags)) {
      t.tags.forEach(tg => {
        if (typeof tg !== 'string') return;
        if (!field && tg.indexOf('__field:') === 0) field = tg.slice(8);
        if (!subField && tg.indexOf('__sub:') === 0) subField = tg.slice(6);
      });
    }
    return { field, subField };
  }

  function getSalesDynamicTargets() {
    const names = [];
    const seen = new Set();
    ['verde_os_crm_clients', 'verde_os_crm_leads'].forEach(key => {
      try {
        const raw = (window._verdeMemoryStorage && window._verdeMemoryStorage[key]) || localStorage.getItem(key);
        if (!raw) return;
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return;
        arr.forEach(item => {
          if (!item || item.isDeleted) return;
          const nm = (item.company || item.name || item.contactPerson || '').trim();
          if (nm && !seen.has(nm.toLowerCase())) {
            seen.add(nm.toLowerCase());
            names.push(nm);
          }
        });
      } catch (e) { }
    });
    return names;
  }

  function getProjectDynamicTargets() {
    const names = [];
    const seen = new Set();
    let list = Array.isArray(projectList) && projectList.length > 0 ? projectList : [];
    if (list.length === 0) {
      try {
        const raw = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_projects']) || localStorage.getItem('verde_os_projects');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) list = parsed;
        }
      } catch (e) { }
    }
    list.forEach(p => {
      if (!p || p.isDeleted) return;
      const nm = (p.name || p.title || '').trim();
      if (nm && !seen.has(nm.toLowerCase())) {
        seen.add(nm.toLowerCase());
        names.push(nm);
      }
    });
    return names;
  }

  function populateTaskSubFieldOptions(fieldVal, preselectSubVal) {
    const selSub = document.getElementById('selTaskSubField');
    const inpSub = document.getElementById('inpTaskSubField');
    const lblSub = document.getElementById('lblTaskSubField');
    if (!selSub) return;

    const field = (fieldVal || '').trim();
    const targetSub = (preselectSubVal || '').trim();

    if (!field) {
      if (lblSub) lblSub.innerHTML = 'Focus / Scope <span style="font-weight:500; text-transform:none; color:var(--text-3);">(Optional)</span>';
      selSub.innerHTML = '<option value="">Select Task Field first...</option>';
      selSub.value = '';
      selSub.disabled = true;
      if (inpSub) { inpSub.style.display = 'none'; inpSub.value = ''; }
      return;
    }

    const cfg = TASK_FIELD_LABELS[field] || { label: 'Focus / Scope', options: [] };
    if (lblSub) lblSub.innerHTML = `${escapeHtml(cfg.label)} <span style="font-weight:500; text-transform:none; color:var(--text-3);">(Optional)</span>`;

    let opts = [];
    if (field === 'Sales') {
      const clients = getSalesDynamicTargets();
      opts = clients.concat(cfg.options);
    } else if (field === 'Project') {
      opts = getProjectDynamicTargets().concat(cfg.options);
    } else {
      opts = cfg.options.slice();
    }
    opts = opts.concat(getSavedCustomSubFields(field));
    (window.lastFilteredTasks || []).forEach(t => {
      const fi = getTaskFieldInfo(t);
      if (fi.field && fi.field.toLowerCase() === field.toLowerCase() && fi.subField) {
        opts.push(fi.subField);
      }
    });

    // Deduplicate options preserving order
    const uniq = [];
    const seen = new Set();
    opts.forEach(o => {
      const k = o.toLowerCase();
      if (!seen.has(k)) { seen.add(k); uniq.push(o); }
    });

    selSub.disabled = false;
    selSub.innerHTML = '<option value="">Optional — Choose detail...</option>' +
      uniq.map(o => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join('') +
      '<option value="__custom__">Other / Custom...</option>';

    if (targetSub) {
      const matched = uniq.find(o => o.toLowerCase() === targetSub.toLowerCase());
      if (matched) {
        selSub.value = matched;
        if (inpSub) { inpSub.style.display = 'none'; inpSub.value = ''; }
      } else {
        selSub.value = '__custom__';
        if (inpSub) { inpSub.style.display = 'block'; inpSub.value = targetSub; }
      }
    } else if (field === 'Other' && uniq.length === 0) {
      selSub.value = '__custom__';
      if (inpSub) { inpSub.style.display = 'block'; inpSub.value = ''; }
    } else {
      selSub.value = '';
      if (inpSub) { inpSub.style.display = 'none'; inpSub.value = ''; }
    }
  }

  function formatLocalYMD(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function extractLocalYMD(val) {
    if (!val) return '';
    const raw = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const dt = new Date(raw);
    if (!isNaN(dt.getTime())) return formatLocalYMD(dt);
    const part = raw.split('T')[0].trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(part) ? part : '';
  }

  function isPendingStatus(t) {
    return !!(t && t.status !== 'Completed' && t.status !== 'Done' && t.status !== 'Archived');
  }

  function isLastDayDueTask(t, todayStr) {
    if (!t || !isPendingStatus(t)) return false;
    if (t.status === 'Backlog') return true;
    const dueYMD = extractLocalYMD(t.dueDate);
    return !!(dueYMD && dueYMD < todayStr);
  }

  function getLastDaysOverdueTasks(allTasks) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const todayStr = formatLocalYMD(now);
    const fEmp = document.getElementById('filter-employee') ? document.getElementById('filter-employee').value : 'All';
    const fProj = document.getElementById('filter-project') ? document.getElementById('filter-project').value : 'All';
    return (allTasks || []).filter(t => {
      if (!isLastDayDueTask(t, todayStr)) return false;
      if (myTasksActive && !isTaskAssignedToCurrentUser(t)) return false;
      if (fEmp !== 'All' && !taskMatchesEmployee(t, fEmp)) return false;
      if (fProj !== 'All' && t.projectId !== fProj) return false;
      return true;
    });
  }

  function taskMatchesEmployee(t, empId) {
    if (!empId || empId === 'All') return true;
    if (!t) return false;
    const targetLower = String(empId).trim().toLowerCase();
    if (String(t.assigneeId || '').trim().toLowerCase() === targetLower) return true;
    const info = getAssigneeInfo(t.assigneeId || t.assignee, t);
    if (info && info.id && String(info.id).trim().toLowerCase() === targetLower) return true;
    const member = teamMembers.find(m =>
      String(m.id || '').trim().toLowerCase() === targetLower ||
      String(m.employeeId || '').trim().toLowerCase() === targetLower
    );
    if (member) {
      const mName = String(member.displayName || member.name || '').trim().toLowerCase();
      const tName = String(t.assignee || t.assigneeName || '').trim().toLowerCase();
      if (mName && tName && (tName === mName || tName.includes(mName))) return true;
      if (member.email && t.assigneeEmail && String(t.assigneeEmail).trim().toLowerCase() === String(member.email).trim().toLowerCase()) return true;
    }
    return false;
  }

  // Dynamic Team Members loaded from VerdeServices
  let teamMembers = [];

  function resolveCurrentUserEmpId() {
    const sessionUser = window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function' ? window.VERDE_SESSION.getUser() : null;
    if (!sessionUser) return null;

    if (sessionUser.employeeId && String(sessionUser.employeeId).startsWith('EMP-')) {
      return sessionUser.employeeId;
    }
    if (sessionUser.id && String(sessionUser.id).startsWith('EMP-')) {
      return sessionUser.id;
    }

    const sId = sessionUser.employeeId || sessionUser.userId || sessionUser.id;

    let matched = sId ? teamMembers.find(e => e.id === sId) : null;
    if (matched) return matched.id;

    const sessionNum = sId ? String(sId).replace(/\D/g, '') : null;
    if (sessionNum) {
      matched = teamMembers.find(e => e.id && String(e.id).replace(/\D/g, '') === sessionNum);
      if (matched) return matched.id;
    }

    if (sessionUser.email) {
      matched = teamMembers.find(e => e.email && e.email.toLowerCase() === sessionUser.email.toLowerCase());
      if (matched) return matched.id;
    }

    if (sessionUser.name) {
      matched = teamMembers.find(e => e.name && e.name.toLowerCase() === sessionUser.name.toLowerCase());
      if (matched) return matched.id;
    }

    // Check localStorage workspaces
    try {
      const wsRaw = localStorage.getItem('verde_emp_workspaces');
      if (wsRaw) {
        const wsList = JSON.parse(wsRaw);
        const uEmail = (sessionUser.email || sessionUser.userId || '').toLowerCase();
        const foundWs = (wsList || []).find(w => (w.email && w.email.toLowerCase() === uEmail) || (w.userId && w.userId.toLowerCase() === uEmail));
        if (foundWs && foundWs.employeeId) return foundWs.employeeId;
      }
    } catch (e) { }

    return sId; // fallback
  }

  function isTaskAssignedToCurrentUser(t) {
    if (!t) return false;
    const sessionUser = window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function' ? window.VERDE_SESSION.getUser() : null;
    if (!sessionUser) return false;

    const myEmpId = resolveCurrentUserEmpId() || sessionUser.employeeId || sessionUser.id;
    const myEmpIdLower = myEmpId ? String(myEmpId).trim().toLowerCase() : '';
    const uEmail = (sessionUser.email || sessionUser.userId || '').trim().toLowerCase();
    const uName = (sessionUser.name || '').trim().toLowerCase();
    const uInit = (sessionUser.initials || '').trim().toLowerCase();

    // 0. Direct alias check for known employees (e.g. Aishwarya Anil)
    const isAiswarya = uEmail.includes('aiswarya') || uEmail.includes('aishwarya') || uName.includes('aiswarya') || uName.includes('aishwarya') || myEmpIdLower === 'emp-004';
    if (isAiswarya) {
      const aCheck = ((t.assigneeId || '') + ' ' + (t.assignee || '') + ' ' + (t.assigneeName || '') + ' ' + (t.assigneeEmail || '')).toLowerCase();
      if (aCheck.includes('aiswarya') || aCheck.includes('aishwarya') || aCheck.includes('emp-004') || aCheck.includes('ws-1004') || aCheck.includes('aa')) {
        return true;
      }
    }

    // 1. Assignee ID
    const aId = String(t.assigneeId || '').trim().toLowerCase();
    if (aId && aId !== 'unassigned') {
      if (myEmpIdLower && aId === myEmpIdLower) return true;
      if (sessionUser.id && aId === String(sessionUser.id).trim().toLowerCase()) return true;
      if (sessionUser.employeeId && aId === String(sessionUser.employeeId).trim().toLowerCase()) return true;
    }

    // 2. Assignee / Name
    const aName = String(t.assignee || t.assigneeName || '').trim().toLowerCase();
    if (aName && aName !== 'unassigned') {
      if (myEmpIdLower && aName === myEmpIdLower) return true;
      if (uName && (aName === uName || aName.includes(uName) || uName.includes(aName))) return true;
      const uParts = uName.split(/\s+/).filter(p => p.length > 2);
      for (let p of uParts) {
        if (aName.includes(p)) return true;
      }
    }

    // 3. Assignee Email
    const aEmail = String(t.assigneeEmail || '').trim().toLowerCase();
    if (aEmail && uEmail && aEmail === uEmail) return true;

    // 4. Assignee Initials (only when initials match and not generic)
    const aInit = String(t.assigneeInitials || '').trim().toLowerCase();
    if (aInit && uInit && aInit === uInit && uInit.length >= 2) return true;

    // 5. Resolved getAssigneeInfo
    const aInfo = getAssigneeInfo(t.assigneeId || t.assignee, t);
    if (aInfo && !aInfo.isUnassigned) {
      if (myEmpIdLower && String(aInfo.id).trim().toLowerCase() === myEmpIdLower) return true;
      if (uName && String(aInfo.name).trim().toLowerCase() === uName) return true;
    }

    return false;
  }

  function canViewAllTasks() {
    const sessionUser = window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function' ? window.VERDE_SESSION.getUser() : null;
    if (!sessionUser) return false;

    const uEmail = (sessionUser.email || sessionUser.userId || '').toLowerCase();
    const isSuperAdmin = (sessionUser.role === 'SuperAdmin' && (uEmail.includes('shahim') || sessionUser.isOwner)) ||
      uEmail === 'shahim091@gmail.com' ||
      uEmail === 'shahim.admin' ||
      uEmail === 'shahim.admin@verdelabs.com';
    if (isSuperAdmin) return true;

    const isMgmt = ['SuperAdmin', 'Admin', 'CEO', 'Co-Founder', 'Managing Director', 'CTO', 'Executive'].includes(sessionUser.role);

    const p = window.VERDE_PERMISSIONS;
    if (p && typeof p.can === 'function') {
      // Explicit permission to view entire team tasks
      if (p.can('tasks_view_all')) return true;
      // Explicit restriction to view only own tasks
      if (p.can('tasks_view_own')) return false;
    }

    // By default: management sees all, standard team members see only their own tasks
    return isMgmt;
  }

  function loadTeamMembers() {
    if (window.VerdeServices && window.VerdeServices.Team && typeof window.VerdeServices.Team.getMembers === 'function') {
      return window.VerdeServices.Team.getMembers().then(members => {
        if (members && members.length > 0) teamMembers = members;
        return teamMembers;
      }).catch(() => teamMembers);
    } else if (window.VerdeServices && window.VerdeServices.Identity) {
      return window.VerdeServices.Identity.resolveUsers().then(members => {
        if (members && members.length > 0) teamMembers = members;
        return teamMembers;
      }).catch(() => teamMembers);
    }
    return Promise.resolve(teamMembers);
  }

  // Dynamic Projects loaded from VerdeServices
  let projectList = [];
  let projectMapById = {};

  function loadProjects() {
    if (window.VerdeServices && window.VerdeServices.Projects && typeof window.VerdeServices.Projects.getProjects === 'function') {
      return window.VerdeServices.Projects.getProjects().then(projs => {
        if (projs && Array.isArray(projs)) {
          projectList = projs;
          projs.forEach(p => {
            if (p && p.id) {
              projectMapById[p.id] = p.name || p.title || p.id;
            }
          });
        }
        return projectList;
      }).catch(() => projectList);
    }
    try {
      const raw = localStorage.getItem('verde_projects');
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          projectList = list;
          list.forEach(p => {
            if (p && p.id) {
              projectMapById[p.id] = p.name || p.title || p.id;
            }
          });
        }
      }
    } catch (e) { }
    return Promise.resolve(projectList);
  }

  function getProjectName(projectId) {
    if (!projectId || projectId === 'General / Unlinked' || projectId === 'None' || projectId === 'Unlinked') {
      return 'General / Unlinked';
    }
    if (projectMapById[projectId]) {
      return projectMapById[projectId];
    }
    const matched = projectList.find(p => p.id === projectId || p.name === projectId);
    if (matched && (matched.name || matched.title)) {
      projectMapById[projectId] = matched.name || matched.title;
      return projectMapById[projectId];
    }
    try {
      const raw = localStorage.getItem('verde_projects');
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          const found = list.find(p => p.id === projectId || p.name === projectId);
          if (found && (found.name || found.title)) {
            projectMapById[projectId] = found.name || found.title;
            return projectMapById[projectId];
          }
        }
      }
    } catch (e) { }

    return projectId;
  }

  function getAssigneeInfo(id, task) {
    const rawId = id || (task ? (task.assigneeId || task.assignee || task.assigneeName) : '') || '';
    if (!rawId || rawId === 'Unassigned') {
      return {
        id: '',
        name: 'Unassigned',
        initials: '—',
        color: 'var(--text-3)',
        isUnassigned: true
      };
    }

    // Try matching teamMembers
    let matched = teamMembers.find(m =>
      (m.id && String(m.id).toLowerCase() === String(rawId).toLowerCase()) ||
      (m.name && m.name.toLowerCase() === String(rawId).toLowerCase()) ||
      (m.displayName && m.displayName.toLowerCase() === String(rawId).toLowerCase()) ||
      (m.email && m.email.toLowerCase() === String(rawId).toLowerCase())
    );

    if (matched) {
      const name = matched.displayName || matched.name || rawId;
      const fn = name.split(' ')[0] || '';
      const ln = name.split(' ').slice(1).join(' ') || '';
      const initials = (fn.substring(0, 1) + ln.substring(0, 1)).toUpperCase() || name.substring(0, 2).toUpperCase();
      return {
        id: matched.id,
        name: name,
        initials: matched.initials || initials,
        color: matched.avatarBg || 'var(--primary)',
        avatarUrl: (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(matched) : '',
        isUnassigned: false
      };
    }

    // Check localStorage verde_emp_workspaces
    try {
      const wsRaw = localStorage.getItem('verde_emp_workspaces');
      if (wsRaw) {
        const wsList = JSON.parse(wsRaw);
        if (Array.isArray(wsList)) {
          const wsMatched = wsList.find(w =>
            (w.employeeId && String(w.employeeId).toLowerCase() === String(rawId).toLowerCase()) ||
            (w.id && String(w.id).toLowerCase() === String(rawId).toLowerCase()) ||
            (w.name && w.name.toLowerCase().includes(String(rawId).toLowerCase()))
          );
          if (wsMatched) {
            const wName = (wsMatched.employeeName || wsMatched.name || rawId).replace(' Workspace', '').trim();
            const fn = wName.split(' ')[0] || '';
            const ln = wName.split(' ').slice(1).join(' ') || '';
            const initials = (fn.substring(0, 1) + ln.substring(0, 1)).toUpperCase() || wName.substring(0, 2).toUpperCase();
            return {
              id: wsMatched.employeeId || wsMatched.id || rawId,
              name: wName,
              initials: initials,
              color: 'var(--primary)',
              isUnassigned: false
            };
          }
        }
      }
    } catch (e) { }

    // Fallback: readable name
    const cleanName = String(rawId).trim();
    const fn = cleanName.split(' ')[0] || '';
    const ln = cleanName.split(' ').slice(1).join(' ') || '';
    const initials = (fn.substring(0, 1) + ln.substring(0, 1)).toUpperCase() || cleanName.substring(0, 2).toUpperCase();
    const bgColors = ['var(--primary)', 'var(--success)', 'var(--warning)', 'var(--danger)', '#8B5CF6', '#0284C7', '#D97706'];
    const idx = (cleanName.charCodeAt(0) || 0) % bgColors.length;

    return {
      id: rawId,
      name: cleanName,
      initials: initials,
      color: bgColors[idx],
      isUnassigned: false
    };
  }

  function getAvatar(id) {
    return getAssigneeInfo(id);
  }

  function getPriorityBadge(priority) {
    switch (priority) {
      case 'Critical': return '<span class="badge badge-critical">Critical</span>';
      case 'High': return '<span class="badge badge-high">High</span>';
      case 'Medium': return '<span class="badge badge-medium">Medium</span>';
      case 'Low': return '<span class="badge badge-low">Low</span>';
      default: return '<span class="badge badge-low">None</span>';
    }
  }

  function getStatusBadge(status) {
    switch (status) {
      case 'Backlog': return '<span class="badge badge-low" style="background:var(--bg-2); color:var(--text-3);">Backlog</span>';
      case 'To Do': return '<span class="badge badge-low" style="background:var(--border); color:var(--text-2);">To Do</span>';
      case 'In Progress': return '<span class="badge badge-low" style="background:var(--primary-10); color:var(--primary);">In Progress</span>';
      case 'Review': return '<span class="badge badge-low" style="background:var(--warning-10); color:var(--warning);">Review</span>';
      case 'Completed': return '<span class="badge badge-low" style="background:var(--success-10); color:var(--success);">Completed</span>';
      case 'Archived': return '<span class="badge badge-low" style="background:var(--border); color:var(--text-3);">Archived</span>';
      case 'Failed to Deliver': return '<span class="badge" style="background:rgba(239, 68, 68, 0.15); color:var(--danger, #ef4444); border: 1px solid rgba(239, 68, 68, 0.3); font-weight:700;">Failed to Deliver</span>';
      default: return '<span class="badge badge-low">' + (status || 'Unknown') + '</span>';
    }
  }

  // ── UPDATE PROJECT PROGRESS ──
  function updateProjectProgressFromTasks(projectId) {
    if (!projectId || !window.VerdeServices || !window.VerdeServices.Projects) return;

    window.VerdeServices.Tasks.getTasks().then(function (allTasks) {
      const projTasks = allTasks.filter(t => t.projectId === projectId && !t.isDeleted);
      if (projTasks.length === 0) return;

      let totalProgressSum = 0;
      projTasks.forEach(t => {
        if (t.subtasks && t.subtasks.length > 0) {
          const stDone = t.subtasks.filter(st => st.completed).length;
          totalProgressSum += (stDone / t.subtasks.length) * 100;
        } else {
          totalProgressSum += (t.status === 'Completed') ? 100 : 0;
        }
      });
      const progress = Math.round(totalProgressSum / projTasks.length);

      window.VerdeServices.Projects.getProjectById(projectId).then(function (proj) {
        if (proj && proj.progress !== progress) {
          window.VerdeServices.Projects.updateProject(projectId, { progress: progress }).then(function () {
            // Also add a timeline event to the project
            window.VerdeServices.Projects.addActivity(projectId, 'Progress Auto-updated', `Task completions updated project progress to ${progress}%.`);
            // Sync dashboard to reflect project updates
            if (window.syncDashboardWithProjects) window.syncDashboardWithProjects();
          });
        }
      });
    });
  }

  // ── EXPORT ──
  function downloadBlob(content, filename, contentType) {
    var blob = new Blob([content], { type: contentType });
    var url = URL.createObjectURL(blob);
    var pom = document.createElement('a');
    pom.href = url;
    pom.setAttribute('download', filename);
    pom.click();
  }

  let _lastExportReportSnapshot = null;

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function truncateCanvasText(ctx, text, maxW) {
    const str = String(text || '');
    if (ctx.measureText(str).width <= maxW) return str;
    let lo = 0, hi = str.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(str.slice(0, mid) + '...').width <= maxW) lo = mid;
      else hi = mid - 1;
    }
    return str.slice(0, lo) + '...';
  }

  function exportTaskReportToPNG() {
    let snap = _lastExportReportSnapshot;
    if (!snap) {
      try {
        const rawTasks = JSON.parse(localStorage.getItem('verde_os_tasks') || '[]');
        const todayStr = formatLocalYMD(new Date());
        const active = (rawTasks || []).filter(t => t && !t.isDeleted && t.status !== 'Archived');
        const completedList = active.filter(t => t.status === 'Completed' || t.status === 'Done');
        const pendingList = active.filter(t => t.status !== 'Completed' && t.status !== 'Done');
        const deadlineToday = pendingList.filter(t => extractLocalYMD(t.dueDate) === todayStr).length;
        const duesBacklog = active.filter(t => isLastDayDueTask(t, todayStr)).length;
        let userLabel = 'Team';
        try {
          const s = (window.VERDE_SESSION && window.VERDE_SESSION.getSession && window.VERDE_SESSION.getSession()) || JSON.parse(localStorage.getItem('verde_session') || 'null');
          if (s && s.name) userLabel = s.name;
        } catch (e) { }
        snap = {
          scopeLabel: myTasksActive ? userLabel : 'All Team Members',
          timeframe: currentTimeframe || 'Daily',
          todayStr: todayStr,
          dateLabel: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          total: active.length,
          completed: completedList.length,
          pending: pendingList.length,
          deadlineToday: deadlineToday,
          duesBacklog: duesBacklog,
          pct: active.length > 0 ? Math.round((completedList.length / active.length) * 100) : 100,
          completedList: completedList,
          pendingList: pendingList
        };
      } catch (e) { snap = null; }
    }
    if (!snap) {
      if (window.VerdeToast) window.VerdeToast.error('No task data ready to export.');
      return;
    }

    const W = 1120;
    const H = 760;
    const dpr = 2;
    const canvas = document.createElement('canvas');
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, W, H);

    // Header Banner
    const hdrGrad = ctx.createLinearGradient(0, 0, W, 120);
    hdrGrad.addColorStop(0, '#0F172A');
    hdrGrad.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(0, 0, W, 118);

    ctx.fillStyle = '#93C5FD';
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    ctx.fillText('VERDE LABS • TASK PROGRESS REPORT', 36, 36);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 26px Inter, system-ui, sans-serif';
    ctx.fillText(`${snap.scopeLabel} — ${snap.timeframe} Overview`, 36, 70);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.fillText(`Generated ${snap.dateLabel}  •  ${snap.total} Total Tasks`, 36, 95);

    // Overall Progress Status Pill (0 deadline today + 0 dues/backlog = Up to Date / Good Progress)
    const isUpToDate = snap.deadlineToday === 0 && snap.duesBacklog === 0;
    const badgeBg = isUpToDate ? '#DCFCE7' : '#FEF3C7';
    const badgeFg = isUpToDate ? '#15803D' : '#B45309';
    const badgeBorder = isUpToDate ? '#86EFAC' : '#FCD34D';
    const badgeText = isUpToDate
      ? '✓ Up to Date • On Good Progress'
      : `● ${snap.deadlineToday} Deadline Today • ${snap.duesBacklog} Dues`;

    ctx.font = '700 13px Inter, system-ui, sans-serif';
    const bw = Math.min(360, ctx.measureText(badgeText).width + 32);
    const bx = W - 36 - bw;
    drawRoundedRect(ctx, bx, 38, bw, 40, 20);
    ctx.fillStyle = badgeBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = badgeBorder;
    ctx.stroke();
    ctx.fillStyle = badgeFg;
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, bx + bw / 2, 63);
    ctx.textAlign = 'left';

    // 4 KPI Cards Row
    const kpis = [
      { label: 'TOTAL TASKS', val: String(snap.total), sub: `${snap.timeframe} scope`, color: '#0F172A', accent: '#CBD5E1' },
      { label: 'TASKS DONE / COMPLETED', val: String(snap.completed), sub: `${snap.pct}% completion`, color: '#15803D', accent: '#86EFAC' },
      { label: 'TASKS PENDING', val: String(snap.pending), sub: 'Remaining workload', color: '#B45309', accent: '#FCD34D' },
      {
        label: "TODAY'S DEADLINE",
        val: String(snap.deadlineToday),
        sub: snap.deadlineToday === 0 ? '0 due — Up to date!' : 'Due today',
        color: snap.deadlineToday === 0 ? '#15803D' : '#1E3A8A',
        accent: snap.deadlineToday === 0 ? '#86EFAC' : '#93C5FD'
      }
    ];

    const cardW = (W - 72 - 48) / 4;
    const cardY = 140;
    const cardH = 110;
    kpis.forEach((k, idx) => {
      const x = 36 + idx * (cardW + 16);
      drawRoundedRect(ctx, x, cardY, cardW, cardH, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = k.accent;
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.fillText(k.label, x + 18, cardY + 28);

      ctx.fillStyle = k.color;
      ctx.font = '800 34px Inter, system-ui, sans-serif';
      ctx.fillText(k.val, x + 18, cardY + 70);

      ctx.fillStyle = '#475569';
      ctx.font = '600 11.5px Inter, system-ui, sans-serif';
      ctx.fillText(k.sub, x + 18, cardY + 94);
    });

    // Middle Visual Section: Donut Ring (Left) + Visual Bars & Status Note (Right)
    const midY = 272;
    const midH = 210;
    const leftW = 330;
    const rightX = 36 + leftW + 18;
    const rightW = W - rightX - 36;

    // Left Card (Donut)
    drawRoundedRect(ctx, 36, midY, leftW, midH, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.fillText('Completion Progress', 56, midY + 28);

    const cx = 36 + leftW / 2;
    const cy = midY + 112;
    const radius = 56;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    if (snap.pct > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * snap.pct) / 100);
      ctx.strokeStyle = isUpToDate ? '#15803D' : '#1E3A8A';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 24px Inter, system-ui, sans-serif';
    ctx.fillText(`${snap.pct}%`, cx, cy + 6);
    ctx.fillStyle = '#64748B';
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.fillText(`${snap.completed} / ${snap.total} done`, cx, cy + 24);
    ctx.textAlign = 'left';

    // Right Card (Visual Breakdown Bars + Progress Message)
    drawRoundedRect(ctx, rightX, midY, rightW, midH, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.fillText('Workload Breakdown', rightX + 20, midY + 28);

    const bars = [
      { label: 'Completed / Done', count: snap.completed, max: Math.max(1, snap.total), color: '#15803D' },
      { label: 'Pending Tasks', count: snap.pending, max: Math.max(1, snap.total), color: '#B45309' },
      { label: "Today's Deadline", count: snap.deadlineToday, max: Math.max(1, snap.total), color: snap.deadlineToday === 0 ? '#15803D' : '#1E3A8A' },
      { label: 'Dues / Backlog', count: snap.duesBacklog, max: Math.max(1, snap.total), color: '#B91C1C' }
    ];

    bars.forEach((b, idx) => {
      const by = midY + 50 + idx * 28;
      ctx.fillStyle = '#334155';
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.fillText(b.label, rightX + 20, by + 11);

      const barX = rightX + 165;
      const barW = rightW - 245;
      drawRoundedRect(ctx, barX, by + 2, barW, 10, 5);
      ctx.fillStyle = '#F1F5F9';
      ctx.fill();

      const fillW = b.count > 0 ? Math.max(8, (barW * Math.min(b.count, b.max)) / b.max) : 0;
      if (fillW > 0) {
        drawRoundedRect(ctx, barX, by + 2, fillW, 10, 5);
        ctx.fillStyle = b.color;
        ctx.fill();
      }

      ctx.fillStyle = b.color;
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(b.count), rightX + rightW - 20, by + 11);
      ctx.textAlign = 'left';
    });

    // Bottom Callout inside Breakdown card
    drawRoundedRect(ctx, rightX + 20, midY + 162, rightW - 40, 34, 8);
    ctx.fillStyle = isUpToDate ? '#F0FDF4' : '#EFF6FF';
    ctx.fill();
    ctx.fillStyle = isUpToDate ? '#15803D' : '#1E3A8A';
    ctx.font = '600 12px Inter, system-ui, sans-serif';
    const noteText = isUpToDate
      ? '0 deadline-today tasks & 0 overdues — up-to-date workload completed, on good progress!'
      : `${snap.deadlineToday} task(s) due today and ${snap.duesBacklog} overdue/backlog item(s) require attention.`;
    ctx.fillText(truncateCanvasText(ctx, noteText, rightW - 64), rightX + 32, midY + 183);

    // Bottom Two Columns: Completed Tasks & Pending Tasks Highlights
    const botY = 502;
    const botH = 222;
    const colW = (W - 72 - 18) / 2;

    const drawListCard = (x, title, items, emptyMsg, dotColor) => {
      drawRoundedRect(ctx, x, botY, colW, botH, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 14px Inter, system-ui, sans-serif';
      ctx.fillText(title, x + 20, botY + 28);

      if (!items || items.length === 0) {
        ctx.fillStyle = '#64748B';
        ctx.font = '500 12.5px Inter, system-ui, sans-serif';
        ctx.fillText(emptyMsg, x + 20, botY + 64);
        return;
      }

      items.slice(0, 5).forEach((t, idx) => {
        const ry = botY + 56 + idx * 31;
        ctx.beginPath();
        ctx.arc(x + 26, ry - 4, 4, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();

        ctx.fillStyle = '#1E293B';
        ctx.font = '600 12.5px Inter, system-ui, sans-serif';
        ctx.fillText(truncateCanvasText(ctx, t.title || 'Untitled Task', colW - 140), x + 40, ry);

        ctx.fillStyle = '#64748B';
        ctx.font = '500 11px Inter, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(t.dueDate ? String(t.dueDate).split('T')[0] : 'No date', x + colW - 20, ry);
        ctx.textAlign = 'left';
      });
    };

    drawListCard(36, `Completed Tasks (${snap.completed})`, snap.completedList, 'No completed tasks in this view.', '#15803D');
    drawListCard(36 + colW + 18, `Pending Tasks (${snap.pending})`, snap.pendingList, 'All tasks completed!', '#B45309');

    // Footer
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 11px Inter, system-ui, sans-serif';
    ctx.fillText('VERDE OS • Enterprise Operating System', 36, H - 14);

    const slug = snap.scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'team';
    const fileName = `verde-task-report-${slug}-${snap.todayStr}.png`;

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(function (blob) {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        if (window.VerdeToast) window.VerdeToast.success('Task report exported as PNG!');
      }, 'image/png');
    } else {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = fileName;
      a.click();
      if (window.VerdeToast) window.VerdeToast.success('Task report exported as PNG!');
    }
  }

  function exportTasksToCSV(tasks) {
    if (tasks.length === 0) return;
    const headers = ['ID', 'Title', 'Status', 'Priority', 'Assignee', 'Project', 'Due Date', 'Est Hours'];
    let csv = headers.join(',') + '\n';
    tasks.forEach(t => {
      csv += `"${t.id}","${(t.title || '').replace(/"/g, '""')}","${t.status}","${t.priority}","${t.assigneeId}","${t.projectId}","${t.dueDate}","${t.estimatedHours}"\n`;
    });
    downloadBlob(csv, 'tasks_export.csv', 'text/csv;charset=utf-8;');
  }

  function exportTasksToJSON(tasks) {
    downloadBlob(JSON.stringify(tasks, null, 2), 'tasks_export.json', 'application/json');
  }

  function isTaskOverdue(t) {
    if (!t || !isPendingStatus(t) || t.status === 'Backlog') return false;
    if (t.status === 'Failed to Deliver') return true;
    const now = new Date();
    const todayStr = formatLocalYMD(now);
    if (isLastDayDueTask(t, todayStr)) return true;
    if (!t.dueDate) return false;
    const dueRaw = String(t.dueDate).trim();
    const datePart = extractLocalYMD(dueRaw);
    if (datePart === todayStr && (dueRaw.includes('T') || dueRaw.includes(':'))) {
      const d = new Date(dueRaw);
      return !isNaN(d.getTime()) && d < now;
    }
    if (!datePart) {
      const d = new Date(dueRaw);
      return !isNaN(d.getTime()) && d < now;
    }
    return false;
  }

  function getTaskCompletedYMD(t) {
    if (!t) return '';
    const direct = extractLocalYMD(t.completedAt);
    if (direct) return direct;
    if (t.status === 'Completed' || t.status === 'Done') {
      if (Array.isArray(t.timeline)) {
        for (let i = 0; i < t.timeline.length; i++) {
          const ev = t.timeline[i];
          if (ev && ev.action === 'Status Changed' && /completed|done/i.test(String(ev.details || ''))) {
            const tlDate = extractLocalYMD(ev.date);
            if (tlDate) return tlDate;
          }
        }
      }
      const upd = extractLocalYMD(t.updatedAt);
      if (upd) return upd;
    }
    return '';
  }

  // ── WORKLOAD & SUMMARY TABLES ──
  function filterTasksByTimeframe(taskList, activeTimeframe) {
    if (!activeTimeframe || activeTimeframe === 'All') return taskList;
    const now = new Date();
    const todayStr = formatLocalYMD(now);

    // Week calculation: Monday to Sunday
    const day = now.getDay();
    const diffToMon = (day === 0 ? -6 : 1) - day;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMon);
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    const monStr = formatLocalYMD(monday);
    const sunStr = formatLocalYMD(sunday);

    // Month calculation
    const y = now.getFullYear();
    const m = now.getMonth();
    const startMonthStr = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const endMonth = new Date(y, m + 1, 0);
    const endMonthStr = formatLocalYMD(endMonth);

    // Year calculation
    const startYearStr = `${y}-01-01`;
    const endYearStr = `${y}-12-31`;

    return taskList.filter(t => {
      const due = extractLocalYMD(t.dueDate);
      const created = extractLocalYMD(t.createdAt);
      const updated = extractLocalYMD(t.updatedAt);
      const comp = getTaskCompletedYMD(t);
      const isOpen = isPendingStatus(t);
      const refDate = !isOpen ? (comp || updated || due || created) : (due || updated || created);

      if (activeTimeframe === 'Daily') {
        return (due === todayStr) ||
          (comp === todayStr) ||
          (created === todayStr) ||
          (updated === todayStr) ||
          (t.recurrence === 'Daily' && (!due || due <= todayStr)) ||
          (isOpen && (!due || due <= todayStr));
      }
      if (activeTimeframe === 'Weekly') {
        return (refDate && refDate >= monStr && refDate <= sunStr) ||
          ((t.recurrence === 'Weekly' || t.recurrence === 'Daily') && (!due || due <= sunStr)) ||
          (isOpen && (!due || due <= sunStr));
      }
      if (activeTimeframe === 'Monthly') {
        return (refDate && refDate >= startMonthStr && refDate <= endMonthStr) ||
          ((t.recurrence === 'Monthly' || t.recurrence === 'Weekly' || t.recurrence === 'Daily') && (!due || due <= endMonthStr)) ||
          (isOpen && (!due || due <= endMonthStr));
      }
      if (activeTimeframe === 'Yearly') {
        return (refDate && refDate >= startYearStr && refDate <= endYearStr) ||
          (t.recurrence === 'Yearly' || t.recurrence === 'Monthly' || t.recurrence === 'Weekly' || t.recurrence === 'Daily') ||
          isOpen;
      }
      return true;
    });
  }

  function renderWorkloadTable(tasks, activeTimeframe) {
    const tbody = document.getElementById('table-workload-body');
    if (!tbody) return;
    const metaEl = document.getElementById('workload-analysis-meta');
    if (metaEl) {
      metaEl.textContent = (activeTimeframe && activeTimeframe !== 'All')
        ? `Team Utilization • ${activeTimeframe}`
        : 'Team Utilization';
    }

    const stats = {};
    teamMembers.forEach(m => {
      stats[m.id] = {
        name: m.displayName || m.name,
        initials: m.initials || (m.displayName || m.name).substring(0, 2).toUpperCase(),
        color: m.avatarBg || 'var(--primary)',
        avatarUrl: (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(m) : '',
        role: m.role || m.department || 'Member',
        assigned: 0,
        completed: 0,
        active: 0,
        overdue: 0,
        hours: 0
      };
    });

    tasks.forEach(t => {
      const aInfo = getAssigneeInfo(t.assigneeId || t.assignee, t);
      const key = aInfo.isUnassigned ? 'Unassigned' : (stats[aInfo.id] ? aInfo.id : aInfo.name);
      if (!stats[key]) {
        stats[key] = {
          name: aInfo.name,
          initials: aInfo.initials,
          color: aInfo.color,
          avatarUrl: aInfo.avatarUrl || '',
          role: 'Team Member',
          assigned: 0,
          completed: 0,
          active: 0,
          overdue: 0,
          hours: 0
        };
      }
      stats[key].assigned++;
      if (t.status === 'Completed' || t.status === 'Done') {
        stats[key].completed++;
      } else if (t.status === 'Failed to Deliver') {
        stats[key].overdue++;
      } else {
        stats[key].active++;
        if (isTaskOverdue(t)) {
          stats[key].overdue++;
        }
      }
      stats[key].hours += (parseFloat(t.estimatedHours) || 0);
    });

    let html = '';
    const keys = Object.keys(stats);
    if (keys.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="padding:24px; text-align:center; color:var(--text-3);">No workload data available</td></tr>';
      return;
    }

    keys.forEach(k => {
      const s = stats[k];
      if (s.assigned === 0 && k === 'Unassigned') return;
      const rate = s.assigned > 0 ? Math.round((s.completed / s.assigned) * 100) : 0;
      html += `
        <tr style="border-bottom:1px solid var(--border-subtle); transition:background 0.2s;">
          <td style="padding:16px 24px; display:flex; align-items:center; gap:12px;">
            <div style="background:${s.avatarUrl ? 'transparent' : s.color}; width:28px; height:28px; border-radius:50%; color:#fff; display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:800; flex-shrink:0; overflow:hidden;">${(window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(s.avatarUrl, s.initials) : s.initials}</div>
            <div>
              <div style="font-weight:700; color:var(--text-1); font-size:13px;">${s.name}</div>
              <div style="font-size:11px; color:var(--text-3);">${s.role}</div>
            </div>
          </td>
          <td style="padding:16px 24px; font-weight:700; color:var(--text-1);">${s.assigned}</td>
          <td style="padding:16px 24px; font-weight:700; color:var(--success);">${s.completed}</td>
          <td style="padding:16px 24px; font-weight:700; color:var(--primary);">${s.active}</td>
          <td style="padding:16px 24px; font-weight:700; color:${s.overdue > 0 ? 'var(--danger)' : 'var(--text-3)'};">${s.overdue}</td>
          <td style="padding:16px 24px; font-weight:600; color:var(--text-2);">${s.hours}h</td>
          <td style="padding:16px 24px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <div style="flex:1; height:6px; background:var(--bg-2); border-radius:3px; overflow:hidden; min-width:60px;">
                <div style="width:${rate}%; height:100%; background:var(--success); border-radius:3px;"></div>
              </div>
              <span style="font-size:11px; font-weight:700; color:var(--text-2);">${rate}%</span>
            </div>
          </td>
        </tr>
      `;
    });
    tbody.innerHTML = html;
  }

  function renderProjectSummary(tasks) {
    const tbody = document.getElementById('table-project-summary-body');
    if (!tbody) return;

    const projMap = {};
    tasks.forEach(t => {
      const pId = t.projectId || 'General / Unlinked';
      const displayName = (pId === 'General / Unlinked' || !pId) ? 'General / Unlinked' : getProjectName(pId);
      if (!projMap[pId]) {
        projMap[pId] = {
          id: pId,
          name: displayName,
          total: 0,
          completed: 0,
          pending: 0,
          members: {},
          hours: 0
        };
      }
      projMap[pId].total++;
      if (t.status === 'Completed') {
        projMap[pId].completed++;
      } else {
        projMap[pId].pending++;
      }
      projMap[pId].hours += (parseFloat(t.estimatedHours) || 0);

      const aInfo = getAssigneeInfo(t.assigneeId || t.assignee, t);
      if (!aInfo.isUnassigned) {
        projMap[pId].members[aInfo.name] = aInfo;
      }
    });

    const pKeys = Object.keys(projMap);
    if (pKeys.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="padding:24px; text-align:center; color:var(--text-3);">No project task data available</td></tr>';
      return;
    }

    let html = '';
    pKeys.forEach(pId => {
      const p = projMap[pId];
      const pct = p.total > 0 ? Math.round((p.completed / p.total) * 100) : 0;
      const memberList = Object.values(p.members);
      let memberHtml = '';
      if (memberList.length === 0) {
        memberHtml = '<span style="font-size:12px; color:var(--text-3);">Unassigned</span>';
      } else {
        memberHtml = '<div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">';
        memberList.slice(0, 4).forEach(m => {
          memberHtml += `<div style="background:${m.color}; width:24px; height:24px; border-radius:50%; color:#fff; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:800; border:2px solid var(--surface);" title="${m.name}">${m.initials}</div>`;
        });
        if (memberList.length > 4) {
          memberHtml += `<span style="font-size:11px; font-weight:700; color:var(--text-3);">+${memberList.length - 4}</span>`;
        }
        memberHtml += '</div>';
      }

      html += `
        <tr style="border-bottom:1px solid var(--border-subtle); transition:background 0.2s;">
          <td style="padding:16px 24px; font-weight:700; color:var(--primary); font-size:13px;">${escapeHtml(p.name)}</td>
          <td style="padding:16px 24px; font-weight:700; color:var(--text-1);">${p.total}</td>
          <td style="padding:16px 24px; font-weight:700; color:var(--success);">${p.completed}</td>
          <td style="padding:16px 24px; font-weight:700; color:var(--warning);">${p.pending}</td>
          <td style="padding:16px 24px;">${memberHtml}</td>
          <td style="padding:16px 24px; font-weight:600; color:var(--text-2);">${p.hours}h</td>
          <td style="padding:16px 24px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <div style="flex:1; height:6px; background:var(--bg-2); border-radius:3px; overflow:hidden; min-width:60px;">
                <div style="width:${pct}%; height:100%; background:var(--primary); border-radius:3px;"></div>
              </div>
              <span style="font-size:11px; font-weight:700; color:var(--text-2);">${pct}%</span>
            </div>
          </td>
        </tr>
      `;
    });
    tbody.innerHTML = html;
  }

  function setTaskBoxCollapsed(box, collapsed) {
    if (!box) return;
    box.classList.toggle('is-collapsed', !!collapsed);
    const btn = box.querySelector('.btn-toggle-box');
    if (btn) {
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      const lbl = btn.querySelector('span');
      if (lbl) lbl.textContent = collapsed ? 'Expand' : 'Minimize';
    }
  }

  function initTaskBoxToggles() {
    document.querySelectorAll('.task-box .btn-toggle-box').forEach(btn => {
      if (btn._toggleBound) return;
      btn._toggleBound = true;
      const box = btn.closest('.task-box');
      const header = btn.closest('.task-box-header');
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!box) return;
        setTaskBoxCollapsed(box, !box.classList.contains('is-collapsed'));
      });
      if (header && !header._toggleHeaderBound) {
        header._toggleHeaderBound = true;
        header.addEventListener('click', function (e) {
          if (e.target.closest('button, a, input, select')) return;
          setTaskBoxCollapsed(box, !box.classList.contains('is-collapsed'));
        });
      }
    });
  }

  function closeTaskFieldsColMenus() {
    const existing = document.getElementById('tf-col-action-menu');
    if (existing) existing.remove();
  }

  function updateTaskFieldsSortIndicators() {
    const btnT = document.getElementById('btn-sort-tf-task');
    const iconT = document.getElementById('icon-sort-tf-task');
    const sortLabels = {
      'default': 'Task',
      'alpha_asc': 'Task (A-Z)',
      'alpha_desc': 'Task (Z-A)',
      'num_asc': 'Task (1-9)',
      'num_desc': 'Task (9-1)',
      'latest_update': 'Task (Latest Updated)',
      'created_desc': 'Task (Newest)',
      'date_asc': 'Task (Due Earliest)',
      'date_desc': 'Task (Due Latest)',
      'priority_desc': 'Task (Priority)',
      'hours_desc': 'Task (Hours)'
    };
    const styleHeaderBtn = (btn, active) => {
      if (!btn) return;
      btn.style.color = active ? 'var(--primary)' : 'var(--text-3)';
      btn.style.border = 'none';
      btn.style.background = 'none';
    };
    const isTaskSorted = taskFieldsTaskSort && taskFieldsTaskSort !== 'default';
    if (btnT) {
      styleHeaderBtn(btnT, isTaskSorted);
      const lblT = btnT.querySelector('span:first-child');
      if (lblT) lblT.textContent = sortLabels[taskFieldsTaskSort] || 'Task';
    }
    if (iconT) {
      iconT.textContent = '▾';
      iconT.style.opacity = isTaskSorted ? '1' : '0.85';
    }

    const btnF = document.getElementById('btn-sort-tf-field');
    const iconF = document.getElementById('icon-sort-tf-field');
    const isFieldFilt = activeFieldDashboardFilter && activeFieldDashboardFilter !== 'All';
    if (btnF) {
      styleHeaderBtn(btnF, isFieldFilt);
      const lbl = btnF.querySelector('span:first-child');
      if (lbl) lbl.textContent = isFieldFilt ? `Field: ${activeFieldDashboardFilter}` : 'Field';
    }
    if (iconF) {
      iconF.textContent = '▾';
      iconF.style.opacity = isFieldFilt ? '1' : '0.85';
    }

    const btnA = document.getElementById('btn-sort-tf-assignee');
    const iconA = document.getElementById('icon-sort-tf-assignee');
    const isAssFilt = activeFieldDashboardAssigneeFilter && activeFieldDashboardAssigneeFilter !== 'All';
    if (btnA) {
      styleHeaderBtn(btnA, isAssFilt);
      const lbl = btnA.querySelector('span:first-child');
      if (lbl) lbl.textContent = isAssFilt ? `Assigned: ${activeFieldDashboardAssigneeFilter}` : 'Assigned To';
    }
    if (iconA) {
      iconA.textContent = '▾';
      iconA.style.opacity = isAssFilt ? '1' : '0.85';
    }
  }

  function openTaskFieldsColumnMenu(colKey, anchorBtn) {
    const existing = document.getElementById('tf-col-action-menu');
    if (existing && existing.getAttribute('data-col-key') === colKey) {
      existing.remove();
      return;
    }
    closeTaskFieldsColMenus();

    const args = _lastFieldDashboardArgs || { taskList: [], activeTimeframe: 'All' };
    const list = (args.taskList || []).filter(t => t && t.status !== 'Archived');

    const menu = document.createElement('div');
    menu.id = 'tf-col-action-menu';
    menu.setAttribute('data-col-key', colKey);
    const rect = anchorBtn.getBoundingClientRect();
    const left = Math.min(rect.left, window.innerWidth - 235);
    menu.style.cssText = `position:fixed; top:${Math.round(rect.bottom + 6)}px; left:${Math.max(12, Math.round(left))}px; min-width:220px; max-height:320px; overflow-y:auto; background:var(--surface); border:1px solid var(--border); border-radius:10px; box-shadow:var(--shadow-xl); padding:6px; z-index:1600;`;

    const mkBtnStyle = (active) => `width:100%; text-align:left; padding:6px 10px; border:none; border-radius:7px; font-size:12px; font-weight:${active ? '700' : '600'}; cursor:pointer; display:flex; justify-content:space-between; align-items:center; background:${active ? 'var(--primary-10, rgba(0,111,238,0.1))' : 'transparent'}; color:${active ? 'var(--primary)' : 'var(--text-1)'};`;

    let html = '';

    if (colKey === 'task') {
      html += `<div style="font-size:10px; font-weight:800; color:var(--text-3); text-transform:uppercase; padding:4px 8px;">Sort Tasks By</div>`;
      const sortOpts = [
        { val: 'default', label: 'Default Order' },
        { val: 'alpha_asc', label: 'Alphabetical (A → Z)' },
        { val: 'alpha_desc', label: 'Alphabetical (Z → A)' },
        { val: 'num_asc', label: 'Numerical Order (1 → 9)' },
        { val: 'num_desc', label: 'Numerical Order (9 → 1)' },
        { val: 'latest_update', label: 'Latest Updated' },
        { val: 'created_desc', label: 'Created Date (Newest First)' },
        { val: 'date_asc', label: 'Due Date (Earliest First)' },
        { val: 'date_desc', label: 'Due Date (Latest First)' },
        { val: 'priority_desc', label: 'Priority (Critical → Low)' },
        { val: 'hours_desc', label: 'Est. Hours (High → Low)' }
      ];
      sortOpts.forEach(s => {
        html += `<button type="button" class="tf-task-sort-opt" data-sort="${s.val}" style="${mkBtnStyle(taskFieldsTaskSort === s.val)}"><span>${escapeHtml(s.label)}</span></button>`;
      });
    } else if (colKey === 'field') {
      html += `<div style="font-size:10px; font-weight:800; color:var(--text-3); text-transform:uppercase; padding:4px 8px;">Choose Field</div>`;
      const counts = {};
      list.forEach(t => {
        const f = getTaskFieldInfo(t).field || 'Uncategorized';
        counts[f] = (counts[f] || 0) + 1;
      });
      const keys = TASK_FIELD_OPTIONS.filter(k => counts[k]);
      Object.keys(counts).forEach(k => { if (k !== 'Uncategorized' && !keys.includes(k)) keys.push(k); });
      if (counts['Uncategorized']) keys.push('Uncategorized');

      html += `<button type="button" class="tf-col-filter-opt" data-val="All" style="${mkBtnStyle(activeFieldDashboardFilter === 'All')}"><span>All Fields</span><span style="font-size:11px; opacity:0.75;">${list.length}</span></button>`;
      keys.forEach(k => {
        html += `<button type="button" class="tf-col-filter-opt" data-val="${escapeHtml(k)}" style="${mkBtnStyle(activeFieldDashboardFilter === k)}"><span>${escapeHtml(k)}</span><span style="font-size:11px; opacity:0.75;">${counts[k]}</span></button>`;
      });
    } else {
      html += `<div style="font-size:10px; font-weight:800; color:var(--text-3); text-transform:uppercase; padding:4px 8px;">Choose Assigned Person</div>`;
      const counts = {};
      list.forEach(t => {
        const ai = getAssigneeInfo(t.assigneeId || t.assignee, t);
        const nm = ai.isUnassigned ? 'Unassigned' : (ai.name || 'Unassigned');
        counts[nm] = (counts[nm] || 0) + 1;
      });
      const names = Object.keys(counts).sort((a, b) => {
        if (a === 'Unassigned') return 1;
        if (b === 'Unassigned') return -1;
        return a.localeCompare(b);
      });

      html += `<button type="button" class="tf-col-filter-opt" data-val="All" style="${mkBtnStyle(activeFieldDashboardAssigneeFilter === 'All')}"><span>All Members</span><span style="font-size:11px; opacity:0.75;">${list.length}</span></button>`;
      names.forEach(nm => {
        html += `<button type="button" class="tf-col-filter-opt" data-val="${escapeHtml(nm)}" style="${mkBtnStyle(activeFieldDashboardAssigneeFilter === nm)}"><span>${escapeHtml(nm)}</span><span style="font-size:11px; opacity:0.75;">${counts[nm]}</span></button>`;
      });
    }

    menu.innerHTML = html;
    document.body.appendChild(menu);

    menu.querySelectorAll('.tf-task-sort-opt').forEach(opt => {
      opt.addEventListener('click', function (e) {
        e.stopPropagation();
        taskFieldsTaskSort = this.getAttribute('data-sort') || 'default';
        closeTaskFieldsColMenus();
        if (_lastFieldDashboardArgs) {
          renderTaskFieldsDashboard(_lastFieldDashboardArgs.taskList, _lastFieldDashboardArgs.activeTimeframe);
        }
      });
    });

    menu.querySelectorAll('.tf-col-filter-opt').forEach(opt => {
      opt.addEventListener('click', function (e) {
        e.stopPropagation();
        const val = this.getAttribute('data-val') || 'All';
        if (colKey === 'field') {
          activeFieldDashboardFilter = val;
        } else {
          activeFieldDashboardAssigneeFilter = val;
        }
        closeTaskFieldsColMenus();
        if (_lastFieldDashboardArgs) {
          renderTaskFieldsDashboard(_lastFieldDashboardArgs.taskList, _lastFieldDashboardArgs.activeTimeframe);
        }
      });
    });
  }

  function bindTaskFieldsSortButtons() {
    [
      { key: 'task', btnId: 'btn-sort-tf-task' },
      { key: 'field', btnId: 'btn-sort-tf-field' },
      { key: 'assignee', btnId: 'btn-sort-tf-assignee' }
    ].forEach(cfg => {
      const btn = document.getElementById(cfg.btnId);
      if (btn && !btn._tfSortBound) {
        btn._tfSortBound = true;
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          openTaskFieldsColumnMenu(cfg.key, btn);
        });
      }
    });
    if (!window._tfColMenuDismissBound) {
      window._tfColMenuDismissBound = true;
      document.addEventListener('click', function (e) {
        const menu = document.getElementById('tf-col-action-menu');
        if (menu && !menu.contains(e.target) && !e.target.closest('#btn-sort-tf-task') && !e.target.closest('#btn-sort-tf-field') && !e.target.closest('#btn-sort-tf-assignee') && !e.target.closest('#btn-tf-field-picker')) {
          menu.remove();
        }
      });
    }
    updateTaskFieldsSortIndicators();
  }

  function renderTaskFieldsDashboard(taskList, activeTimeframe) {
    _lastFieldDashboardArgs = { taskList, activeTimeframe };
    bindTaskFieldsSortButtons();
    const gridEl = document.getElementById('task-fields-overview-grid');
    const pillsEl = document.getElementById('task-fields-summary-pills');
    const tbody = document.getElementById('table-task-fields-body');
    const metaEl = document.getElementById('task-fields-dashboard-meta');
    if (!gridEl || !tbody) return;

    const list = (taskList || []).filter(t => t && t.status !== 'Archived');
    if (metaEl) {
      metaEl.textContent = (activeTimeframe && activeTimeframe !== 'All')
        ? `Categories, Sub-Scopes & Assigned Team • ${activeTimeframe}`
        : 'Categories, Sub-Scopes & Assigned Team';
    }

    const fieldMap = {};
    list.forEach(t => {
      const fInfo = getTaskFieldInfo(t);
      const fieldKey = fInfo.field || 'Uncategorized';
      if (!fieldMap[fieldKey]) {
        fieldMap[fieldKey] = {
          field: fieldKey,
          tasks: [],
          completed: 0,
          pending: 0,
          failed: 0
        };
      }
      const grp = fieldMap[fieldKey];
      grp.tasks.push(t);
      if (t.status === 'Completed' || t.status === 'Done') {
        grp.completed++;
      } else if (isTaskOverdue(t)) {
        grp.failed++;
      } else {
        grp.pending++;
      }
    });

    const orderedKeys = TASK_FIELD_OPTIONS.filter(k => fieldMap[k]);
    Object.keys(fieldMap).forEach(k => {
      if (k !== 'Uncategorized' && orderedKeys.indexOf(k) === -1) orderedKeys.push(k);
    });
    if (fieldMap['Uncategorized']) orderedKeys.push('Uncategorized');

    if (activeFieldDashboardFilter !== 'All' && !fieldMap[activeFieldDashboardFilter]) {
      activeFieldDashboardFilter = 'All';
    }

    if (pillsEl) {
      const curLabel = activeFieldDashboardFilter === 'All'
        ? `All Fields (${list.length})`
        : `${activeFieldDashboardFilter} (${fieldMap[activeFieldDashboardFilter] ? fieldMap[activeFieldDashboardFilter].tasks.length : 0})`;
      const isFiltActive = activeFieldDashboardFilter !== 'All';
      pillsEl.innerHTML = `
        <button type="button" id="btn-tf-field-picker" class="btn btn-sm ${isFiltActive ? 'btn-primary' : 'btn-ghost'}"
          style="font-size:11.5px; font-weight:700; padding:5px 12px; border:1px solid ${isFiltActive ? 'var(--primary)' : 'var(--border)'}; border-radius:999px; display:inline-flex; align-items:center; gap:6px; cursor:pointer;"
          title="Filter dashboard by Task Field">
          <span>${escapeHtml(curLabel)}</span>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>
        </button>
      `;
      const pickerBtn = document.getElementById('btn-tf-field-picker');
      if (pickerBtn) {
        pickerBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          const dashBox = document.getElementById('task-fields-dashboard-box');
          if (dashBox && dashBox.classList.contains('is-collapsed')) {
            setTaskBoxCollapsed(dashBox, false);
          }
          openTaskFieldsColumnMenu('field', pickerBtn);
        });
      }
    }

    if (orderedKeys.length === 0) {
      gridEl.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:18px; color:var(--text-3); font-size:12.5px;">No tasks available in this period.</div>';
      tbody.innerHTML = '<tr><td colspan="7" style="padding:24px; text-align:center; color:var(--text-3);">No tasks to display</td></tr>';
      return;
    }

    const displayedKeys = activeFieldDashboardFilter === 'All'
      ? orderedKeys
      : orderedKeys.filter(fk => fk === activeFieldDashboardFilter);

    gridEl.innerHTML = displayedKeys.map(fk => {
      const grp = fieldMap[fk];
      const isSelected = activeFieldDashboardFilter === fk;

      return `
        <div class="task-field-summary-card" data-tf-filter="${escapeHtml(fk)}"
          style="background:var(--surface); border:1.5px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}; border-radius:10px; padding:12px 14px; cursor:pointer; transition:all 0.15s ease; display:flex; flex-direction:column; gap:8px; ${isSelected ? 'box-shadow:0 0 0 2px rgba(0,111,238,0.12);' : ''}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span style="font-size:13px; font-weight:800; color:${isSelected ? '#1E3A8A' : '#0F172A'};">${escapeHtml(fk)}</span>
            <span class="badge" style="font-size:10.5px; font-weight:800; padding:3px 8px; border-radius:6px; background:${fk === 'Uncategorized' ? '#F1F5F9' : '#EFF6FF'}; color:${fk === 'Uncategorized' ? '#334155' : '#1E3A8A'}; border:1px solid ${fk === 'Uncategorized' ? '#CBD5E1' : '#BFDBFE'};">${grp.tasks.length}</span>
          </div>
          <div style="font-size:11px; color:#0F172A; font-weight:600; display:flex; flex-wrap:wrap; gap:10px;">
            <span><strong style="color:#15803D; font-weight:800;">${grp.completed}</strong> done</span>
            <span><strong style="color:#B45309; font-weight:800;">${grp.pending}</strong> pending</span>
            <span><strong style="color:#B91C1C; font-weight:800;">${grp.failed}</strong> failed</span>
          </div>
        </div>
      `;
    }).join('');

    const bindFilterClicks = (root) => {
      root.querySelectorAll('[data-tf-filter]').forEach(el => {
        el.addEventListener('click', function (e) {
          e.stopPropagation();
          const val = this.getAttribute('data-tf-filter');
          activeFieldDashboardFilter = (activeFieldDashboardFilter === val && val !== 'All') ? 'All' : val;
          const dashBox = document.getElementById('task-fields-dashboard-box');
          if (dashBox && dashBox.classList.contains('is-collapsed')) {
            setTaskBoxCollapsed(dashBox, false);
          }
          renderTaskFieldsDashboard(taskList, activeTimeframe);
        });
      });
    };
    if (pillsEl) bindFilterClicks(pillsEl);
    bindFilterClicks(gridEl);

    let visibleTasks = (activeFieldDashboardFilter === 'All'
      ? list
      : (fieldMap[activeFieldDashboardFilter] ? fieldMap[activeFieldDashboardFilter].tasks : [])).slice();

    if (activeFieldDashboardAssigneeFilter && activeFieldDashboardAssigneeFilter !== 'All') {
      visibleTasks = visibleTasks.filter(t => {
        const ai = getAssigneeInfo(t.assigneeId || t.assignee, t);
        const nm = ai.isUnassigned ? 'Unassigned' : (ai.name || 'Unassigned');
        return nm === activeFieldDashboardAssigneeFilter;
      });
    }

    if (taskFieldsTaskSort === 'alpha_asc') {
      visibleTasks.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    } else if (taskFieldsTaskSort === 'alpha_desc') {
      visibleTasks.sort((a, b) => (b.title || '').localeCompare(a.title || ''));
    } else if (taskFieldsTaskSort === 'num_asc') {
      visibleTasks.sort((a, b) => (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' }));
    } else if (taskFieldsTaskSort === 'num_desc') {
      visibleTasks.sort((a, b) => (b.title || '').localeCompare(a.title || '', undefined, { numeric: true, sensitivity: 'base' }));
    } else if (taskFieldsTaskSort === 'latest_update') {
      visibleTasks.sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
    } else if (taskFieldsTaskSort === 'created_desc') {
      visibleTasks.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    } else if (taskFieldsTaskSort === 'date_asc') {
      visibleTasks.sort((a, b) => (extractLocalYMD(a.dueDate) || '9999-12-31').localeCompare(extractLocalYMD(b.dueDate) || '9999-12-31'));
    } else if (taskFieldsTaskSort === 'date_desc') {
      visibleTasks.sort((a, b) => (extractLocalYMD(b.dueDate) || '0000-01-01').localeCompare(extractLocalYMD(a.dueDate) || '0000-01-01'));
    } else if (taskFieldsTaskSort === 'priority_desc') {
      const pWeight = { Critical: 4, High: 3, Medium: 2, Low: 1 };
      visibleTasks.sort((a, b) => (pWeight[b.priority] || 0) - (pWeight[a.priority] || 0));
    } else if (taskFieldsTaskSort === 'hours_desc') {
      visibleTasks.sort((a, b) => (parseFloat(b.estimatedHours) || 0) - (parseFloat(a.estimatedHours) || 0));
    }

    if (visibleTasks.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="padding:24px; text-align:center; color:var(--text-3);">No tasks in this field</td></tr>';
      return;
    }

    tbody.innerHTML = visibleTasks.map(t => {
      const fInfo = getTaskFieldInfo(t);
      const aInfo = getAssigneeInfo(t.assigneeId || t.assignee, t);
      const projTxt = t.projectId ? getProjectName(t.projectId) : '';
      const fieldLabel = fInfo.field || 'Uncategorized';
      const subLabel = fInfo.subField || (projTxt ? `Project: ${projTxt}` : '—');
      return `
        <tr class="task-field-detail-row" data-tf-task-id="${escapeHtml(t.id)}" style="border-bottom:1px solid var(--border-subtle); cursor:pointer; transition:background 0.15s;">
          <td style="padding:12px 20px; max-width:260px;">
            <div style="font-weight:700; color:var(--text-1); font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</div>
          </td>
          <td style="padding:12px 16px;">
            <span class="badge ${fInfo.field ? 'badge-primary' : 'badge-neutral'}" style="font-size:11px;">${escapeHtml(fieldLabel)}</span>
          </td>
          <td style="padding:12px 16px; font-size:12px; font-weight:600; color:var(--text-2);">${escapeHtml(subLabel)}</td>
          <td style="padding:12px 16px;">
            <div style="display:flex; align-items:center; gap:8px;">
              <div style="background:${aInfo.avatarUrl ? 'transparent' : aInfo.color}; width:24px; height:24px; border-radius:50%; color:#fff; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:800; flex-shrink:0; overflow:hidden;">${(window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(aInfo.avatarUrl, aInfo.initials) : aInfo.initials}</div>
              <span style="font-size:12.5px; font-weight:600; color:var(--text-1);">${escapeHtml(aInfo.name)}</span>
            </div>
          </td>
          <td style="padding:12px 16px;">${getStatusBadge(t.status)}</td>
          <td style="padding:12px 16px;">${getPriorityBadge(t.priority)}</td>
          <td style="padding:12px 20px; font-size:12px; color:var(--text-2); font-weight:600;">
            <div>${escapeHtml(t.dueDate || 'No date')}</div>
            <div style="font-size:11px; color:var(--text-3);">${t.estimatedHours || 0}h est</div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('.task-field-detail-row').forEach(row => {
      row.addEventListener('click', function () {
        const tid = this.getAttribute('data-tf-task-id');
        if (tid) openTaskDrawer(tid);
      });
    });
  }

  // ── RENDER ENGINE ──
  let _renderTasksScheduled = false;
  function renderTasks() {
    if (_renderTasksScheduled) return;
    _renderTasksScheduled = true;
    requestAnimationFrame(function () {
      _renderTasksScheduled = false;
      renderTasksInternal();
    });
  }

  function renderTasksInternal() {
    if (!window.VerdeServices || !window.VerdeServices.Tasks) return;

    Promise.all([loadTeamMembers(), loadProjects()]).then(function () {
      return window.VerdeServices.Tasks.getTasks({ includeArchived: true });
    }).then(function (tasks) {
      if (!tasks) tasks = [];

      // 0. PRIVACY / PERMISSION RESTRICTION:
      // If user does not have permission to view all tasks, strictly isolate to their own tasks!
      const userCanViewAll = canViewAllTasks();
      if (!userCanViewAll) {
        tasks = tasks.filter(t => isTaskAssignedToCurrentUser(t));
      }

      // UI controls visibility based on view permission
      const btnMyTasks = document.getElementById('btn-my-tasks');
      if (btnMyTasks) {
        btnMyTasks.style.display = userCanViewAll ? '' : 'none';
      }
      const memberMenuWrap = document.getElementById('member-menu-container');
      if (memberMenuWrap) {
        memberMenuWrap.style.display = userCanViewAll ? '' : 'none';
      }
      const btnMyTasksBoard = document.getElementById('btn-my-tasks-board');
      if (btnMyTasksBoard) {
        btnMyTasksBoard.style.display = userCanViewAll ? '' : 'none';
      }
      const fEmpEl = document.getElementById('filter-employee');
      if (fEmpEl) {
        const fEmpWrap = fEmpEl.closest('.form-group') || fEmpEl.parentElement;
        if (fEmpWrap) {
          fEmpWrap.style.display = userCanViewAll ? '' : 'none';
        }
      }

      // 1. ADVANCED FILTERS
      let filtered = tasks;
      const fEmp = document.getElementById('filter-employee') ? document.getElementById('filter-employee').value : 'All';
      const fProj = document.getElementById('filter-project') ? document.getElementById('filter-project').value : 'All';
      const fPri = document.getElementById('filter-priority') ? document.getElementById('filter-priority').value : 'All';
      const fStat = document.getElementById('filter-status') ? document.getElementById('filter-status').value : 'All';
      const fRec = document.getElementById('filter-recurrence') ? document.getElementById('filter-recurrence').value : 'All';
      const fField = document.getElementById('filter-field') ? document.getElementById('filter-field').value : 'All';
      const fBlocked = document.getElementById('filter-blocked') ? document.getElementById('filter-blocked').checked : false;
      const fTime = document.getElementById('filter-timeframe') ? document.getElementById('filter-timeframe').value : 'All';

      const activeTimeframe = (currentTimeframe && currentTimeframe !== 'All') ? currentTimeframe : fTime;

      if (fEmp !== 'All') filtered = filtered.filter(t => taskMatchesEmployee(t, fEmp));
      if (fProj !== 'All') filtered = filtered.filter(t => t.projectId === fProj);
      if (fPri !== 'All') filtered = filtered.filter(t => t.priority === fPri);
      if (fStat !== 'All') filtered = filtered.filter(t => t.status === fStat);
      if (fStat === 'All') filtered = filtered.filter(t => t.status !== 'Archived');
      if (fRec !== 'All') filtered = filtered.filter(t => t.recurrence === fRec);
      if (fField !== 'All') {
        filtered = filtered.filter(t => {
          const fi = getTaskFieldInfo(t);
          if (fField === 'Uncategorized') return !fi.field;
          return fi.field === fField;
        });
      }


      // Preserve pre-timeframe base list so Task Board deadline filters (e.g. 2 Days / This Week) work independently of Daily mode
      let preTimeframeList = filtered.slice();
      if (fBlocked) {
        preTimeframeList = preTimeframeList.filter(t => isTaskBlocked(t, tasks));
      }
      if (myTasksActive) {
        preTimeframeList = preTimeframeList.filter(t => isTaskAssignedToCurrentUser(t));
      }
      if (currentSearch) {
        const q0 = currentSearch.toLowerCase();
        preTimeframeList = preTimeframeList.filter(t => {
          const fi0 = getTaskFieldInfo(t);
          return (t.title && t.title.toLowerCase().includes(q0)) ||
            (t.projectId && t.projectId.toLowerCase().includes(q0)) ||
            (t.assigneeId && t.assigneeId.toLowerCase().includes(q0)) ||
            (t.description && t.description.toLowerCase().includes(q0)) ||
            (fi0.field && fi0.field.toLowerCase().includes(q0)) ||
            (fi0.subField && fi0.subField.toLowerCase().includes(q0)) ||
            (t.tags && t.tags.join(' ').toLowerCase().includes(q0));
        });
      }

      // 1a. TIMEFRAME FILTER (Daily, Weekly, Monthly, Yearly)
      filtered = filterTasksByTimeframe(filtered, activeTimeframe);

      if (fBlocked) {
        filtered = filtered.filter(t => isTaskBlocked(t, tasks));
      }

      // 1b. MY TASKS FILTER
      if (myTasksActive) {
        filtered = filtered.filter(t => isTaskAssignedToCurrentUser(t));
      }

      // 2. Search
      if (currentSearch) {
        const q = currentSearch.toLowerCase();
        filtered = filtered.filter(t => {
          const fi = getTaskFieldInfo(t);
          return (t.title && t.title.toLowerCase().includes(q)) ||
            (t.projectId && t.projectId.toLowerCase().includes(q)) ||
            (t.assigneeId && t.assigneeId.toLowerCase().includes(q)) ||
            (t.description && t.description.toLowerCase().includes(q)) ||
            (fi.field && fi.field.toLowerCase().includes(q)) ||
            (fi.subField && fi.subField.toLowerCase().includes(q)) ||
            (t.tags && t.tags.join(' ').toLowerCase().includes(q));
        });
      }

      // 3. Sort (Daily, Weekly, Monthly, Yearly, Deadline, Priority, Newest, Oldest, Alphabetically)
      filtered.sort(function (a, b) {
        const now = new Date();
        const todayStr = now.toISOString().split('T')[0];

        if (currentSort === 'Daily') {
          // Tasks due today or overdue first, then by exact day ascending, then priority
          const aDue = a.dueDate ? a.dueDate.split('T')[0] : '9999-12-31';
          const bDue = b.dueDate ? b.dueDate.split('T')[0] : '9999-12-31';
          const aIsToday = aDue <= todayStr && a.status !== 'Completed';
          const bIsToday = bDue <= todayStr && b.status !== 'Completed';
          if (aIsToday && !bIsToday) return -1;
          if (!aIsToday && bIsToday) return 1;
          if (aDue !== bDue) return aDue.localeCompare(bDue);
          const p = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
          return (p[b.priority] || 0) - (p[a.priority] || 0);
        }

        if (currentSort === 'Weekly') {
          // Group by calendar week / due date
          const aDue = a.dueDate ? a.dueDate.split('T')[0] : '9999-12-31';
          const bDue = b.dueDate ? b.dueDate.split('T')[0] : '9999-12-31';
          if (aDue !== bDue) return aDue.localeCompare(bDue);
          const p = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
          return (p[b.priority] || 0) - (p[a.priority] || 0);
        }

        if (currentSort === 'Monthly') {
          // Group by Month (YYYY-MM)
          const aMonth = a.dueDate ? a.dueDate.substring(0, 7) : (a.createdAt ? a.createdAt.substring(0, 7) : '9999-99');
          const bMonth = b.dueDate ? b.dueDate.substring(0, 7) : (b.createdAt ? b.createdAt.substring(0, 7) : '9999-99');
          if (aMonth !== bMonth) return aMonth.localeCompare(bMonth);
          const aDue = a.dueDate || a.createdAt || '';
          const bDue = b.dueDate || b.createdAt || '';
          return aDue.localeCompare(bDue);
        }

        if (currentSort === 'Yearly') {
          // Group by Year (YYYY)
          const aYear = a.dueDate ? a.dueDate.substring(0, 4) : (a.createdAt ? a.createdAt.substring(0, 4) : '9999');
          const bYear = b.dueDate ? b.dueDate.substring(0, 4) : (b.createdAt ? b.createdAt.substring(0, 4) : '9999');
          if (aYear !== bYear) return aYear.localeCompare(bYear);
          const aDue = a.dueDate || a.createdAt || '';
          const bDue = b.dueDate || b.createdAt || '';
          return aDue.localeCompare(bDue);
        }

        if (currentSort === 'Newest') return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        if (currentSort === 'Oldest') return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
        if (currentSort === 'Deadline') {
          if (!a.dueDate) return 1; if (!b.dueDate) return -1;
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        }
        if (currentSort === 'Priority') {
          const p = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
          return (p[b.priority] || 0) - (p[a.priority] || 0);
        }
        if (currentSort === 'Alphabetically') {
          return (a.title || '').localeCompare(b.title || '');
        }
        return 0;
      });

      if (currentBoardDeadlineFilter && currentBoardDeadlineFilter !== 'All') {
        const dlBase = currentBoardDeadlineFilter === 'SoonestFirst' ? filtered : preTimeframeList;
        filtered = applyDeadlineFilterAndSort(dlBase, currentBoardDeadlineFilter);
      }

      window.lastFilteredTasks = filtered;

      // Update UI Controls (Timeframe & Sort Labels, Dropdown Options, Pills)
      const timeframeMap = {
        'All': 'All Time',
        'Daily': 'Daily',
        'Weekly': 'This week',
        'Monthly': 'This month',
        'Yearly': 'This year'
      };
      const timeframeLabelEl = document.getElementById('current-timeframe-label');
      if (timeframeLabelEl) {
        timeframeLabelEl.textContent = timeframeMap[activeTimeframe] || activeTimeframe;
      }
      document.querySelectorAll('.timeframe-option').forEach(opt => {
        opt.classList.toggle('active', opt.getAttribute('data-timeframe') === activeTimeframe);
      });
      document.querySelectorAll('.btn-timeframe').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-timeframe') === activeTimeframe);
      });
      const fTimeEl = document.getElementById('filter-timeframe');
      if (fTimeEl && fTimeEl.value !== activeTimeframe) fTimeEl.value = activeTimeframe;

      const sortLabelEl = document.getElementById('current-sort-label');
      if (sortLabelEl) {
        sortLabelEl.textContent = 'Sort: ' + currentSort;
      }
      document.querySelectorAll('#sort-dropdown-menu .sort-option').forEach(opt => {
        opt.classList.toggle('active', opt.getAttribute('data-sort') === currentSort);
      });
      syncDeadlineFilterButtons();

      // 4. Update KPI Analytics
      let total = filtered.length;
      let completed = filtered.filter(t => t.status === 'Completed' || t.status === 'Done').length;
      let pending = filtered.filter(t => t.status !== 'Completed' && t.status !== 'Done' && t.status !== 'Archived').length;
      let inprog = filtered.filter(t => t.status === 'In Progress').length;
      let overdue = filtered.filter(t => isTaskOverdue(t)).length;
      const todayKpiStr = formatLocalYMD(new Date());
      let deadlineTodayTasks = filtered.filter(t =>
        t.status !== 'Completed' && t.status !== 'Done' && t.status !== 'Archived' &&
        extractLocalYMD(t.dueDate) === todayKpiStr
      );
      let deadlineToday = deadlineTodayTasks.length;
      let lastDayDueTasks = getLastDaysOverdueTasks(preTimeframeList);
      let lastDayDue = lastDayDueTasks.length;
      let blockedTasks = filtered.filter(t => isTaskBlocked(t, tasks));
      let blocked = blockedTasks.length;
      let additionalDoneTasks = filtered.filter(t => isAdditionalTask(t) && (t.status === 'Completed' || t.status === 'Done'));
      let additionalDone = additionalDoneTasks.length;

      if (document.getElementById('kpi-total')) document.getElementById('kpi-total').textContent = total;
      if (document.getElementById('kpi-completed')) document.getElementById('kpi-completed').textContent = completed;
      if (document.getElementById('kpi-progress')) document.getElementById('kpi-progress').textContent = inprog;
      if (document.getElementById('kpi-additional-done')) document.getElementById('kpi-additional-done').textContent = additionalDone;
      if (document.getElementById('kpi-overdue')) document.getElementById('kpi-overdue').textContent = overdue;
      if (document.getElementById('kpi-blocked')) document.getElementById('kpi-blocked').textContent = blocked;
      const blockedByEl = document.getElementById('kpi-blocked-by');
      if (blockedByEl) {
        if (blockedTasks.length > 0) {
          const blockedNames = [];
          blockedTasks.forEach(bt => {
            if (!Array.isArray(bt.dependencies)) return;
            bt.dependencies.forEach(depId => {
              if (!depId || depId === bt.id) return;
              const dep = tasks.find(tx => tx.id === depId && !tx.isDeleted && tx.status !== 'Completed' && tx.status !== 'Done');
              if (!dep) return;
              const rawName = dep.assignee || dep.assigneeName || dep.assignedTo || '';
              const cleanFirst = String(rawName || '').trim().split(/\s+/)[0];
              if (cleanFirst && cleanFirst.toLowerCase() !== 'unassigned' && !blockedNames.includes(cleanFirst)) {
                blockedNames.push(cleanFirst);
              }
            });
          });
          if (blockedNames.length > 0) {
            const label = blockedNames.length <= 2
              ? ('by ' + blockedNames.join(', '))
              : ('by ' + blockedNames.slice(0, 2).join(', ') + ' +' + (blockedNames.length - 2));
            blockedByEl.textContent = label;
            blockedByEl.title = 'Blocked: ' + blockedNames.join(', ');
            blockedByEl.style.display = 'block';
          } else {
            blockedByEl.style.display = 'none';
          }
        } else {
          blockedByEl.style.display = 'none';
        }
      }
      if (document.getElementById('kpi-deadline-today')) document.getElementById('kpi-deadline-today').textContent = deadlineToday;
      if (document.getElementById('kpi-pending')) document.getElementById('kpi-pending').textContent = pending;
      if (document.getElementById('kpi-lastday-due')) document.getElementById('kpi-lastday-due').textContent = lastDayDue;

      const completedList = filtered.filter(t => t.status === 'Completed' || t.status === 'Done');
      const pendingList = filtered.filter(t => t.status !== 'Completed' && t.status !== 'Done' && t.status !== 'Archived');
      let scopeLabel = 'All Team Members';
      if (myTasksActive) {
        let sessName = '';
        try {
          const s = (window.VERDE_SESSION && window.VERDE_SESSION.getSession && window.VERDE_SESSION.getSession()) || JSON.parse(localStorage.getItem('verde_session') || 'null');
          if (s && s.name) sessName = s.name;
        } catch (e) { }
        scopeLabel = sessName || 'My Tasks';
      } else if (fEmp !== 'All') {
        const empObj = (teamMembers || []).find(m => String(m.id) === String(fEmp));
        scopeLabel = empObj ? (empObj.displayName || empObj.name) : fEmp;
      }
      _lastExportReportSnapshot = {
        scopeLabel: scopeLabel,
        timeframe: activeTimeframe || 'All',
        todayStr: todayKpiStr,
        dateLabel: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        total: total,
        completed: completed,
        pending: pending,
        deadlineToday: deadlineToday,
        duesBacklog: lastDayDue,
        pct: total > 0 ? Math.round((completed / total) * 100) : 100,
        completedList: completedList,
        pendingList: pendingList
      };

      if (activeKpiFilter === 'pending') {
        filtered = filtered.filter(t => t.status !== 'Completed' && t.status !== 'Done' && t.status !== 'Archived');
      } else if (activeKpiFilter === 'completed') {
        filtered = filtered.filter(t => t.status === 'Completed' || t.status === 'Done');
      } else if (activeKpiFilter === 'lastday-due') {
        filtered = lastDayDueTasks.slice();
      } else if (activeKpiFilter === 'blocked') {
        filtered = filtered.filter(t => isTaskBlocked(t, tasks));
      } else if (activeKpiFilter === 'deadline-today') {
        filtered = deadlineTodayTasks.slice();
      } else if (activeKpiFilter === 'additional-done') {
        filtered = additionalDoneTasks.slice();
      }
      if (activeKpiFilter) window.lastFilteredTasks = filtered;
      renderPendingTasksPanel(filtered, activeKpiFilter);

      // Render Workload (filtered by unit time period), Project Summary, and Task Fields Dashboard
      const workloadTasks = filterTasksByTimeframe(tasks.filter(t => t.status !== 'Archived'), activeTimeframe);
      renderWorkloadTable(workloadTasks, activeTimeframe);
      renderProjectSummary(tasks);
      populateTaskFieldDropdowns(null, tasks);
      const fieldsDashTasks = (currentBoardDeadlineFilter && currentBoardDeadlineFilter !== 'All')
        ? filtered.slice()
        : filterTasksByTimeframe(
            tasks.filter(t => {
              if (!t || t.status === 'Archived') return false;
              if (fEmp !== 'All' && !taskMatchesEmployee(t, fEmp)) return false;
              if (fProj !== 'All' && t.projectId !== fProj) return false;
              if (fPri !== 'All' && t.priority !== fPri) return false;
              if (fStat !== 'All' && t.status !== fStat) return false;
              if (fRec !== 'All' && t.recurrence !== fRec) return false;
              if (fField !== 'All') {
                const fi2 = getTaskFieldInfo(t);
                if (fField === 'Uncategorized' ? fi2.field : fi2.field !== fField) return false;
              }
              return true;
            }),
            activeTimeframe
          );
      renderTaskFieldsDashboard(fieldsDashTasks, activeTimeframe);

      // 8. Render Kanban Board
      let boardTasks = filtered.slice();

      const board = document.getElementById('tasks-board');
      const boardMeta = document.getElementById('task-board-meta');
      if (boardMeta) {
        const dlLabels = {
          'All': '',
          'SoonestFirst': 'Sorted by Deadline',
          'Today': 'Due Today',
          '2Days': 'Within 2 Days',
          'ThisWeek': 'This Week',
          'ThisMonth': 'This Month',
          'Overdue': 'Overdue',
          'NoDate': 'No Due Date'
        };
        let metaText = `${boardTasks.length} ${boardTasks.length === 1 ? 'Task' : 'Tasks'}`;
        if (currentBoardDeadlineFilter && currentBoardDeadlineFilter !== 'All') {
          metaText += ` • ${dlLabels[currentBoardDeadlineFilter] || currentBoardDeadlineFilter}`;
        } else if (activeTimeframe && activeTimeframe !== 'All') {
          metaText += ` • ${activeTimeframe}`;
        }
        metaText += ` • 6 Stages`;
        boardMeta.textContent = metaText;
      }
      if (board) {
        board.style.display = 'flex';
        board.style.gap = '24px';
        board.style.overflowX = 'auto';
        board.style.padding = '24px';
        board.style.alignItems = 'flex-start';

        const columns = [
          { id: 'Backlog', title: 'Backlog', color: 'var(--text-3)' },
          { id: 'To Do', title: 'To Do', color: 'var(--text-1)' },
          { id: 'In Progress', title: 'In Progress', color: 'var(--primary)' },
          { id: 'Review', title: 'Review', color: 'var(--warning)' },
          { id: 'Completed', title: 'Completed', color: 'var(--success)' },
          { id: 'Failed to Deliver', title: 'Failed to Deliver', color: 'var(--danger)' }
        ];

        columns.forEach(col => {
          const colTasks = boardTasks.filter(t => t.status === col.id);

          let colEl = board.querySelector(`.task-col[data-col-id="${col.id}"]`);
          if (!colEl) {
            colEl = document.createElement('div');
            colEl.className = 'task-col';
            colEl.setAttribute('data-col-id', col.id);
            colEl.style.flex = '0 0 320px';
            colEl.style.display = 'flex';
            colEl.style.flexDirection = 'column';
            colEl.style.gap = '12px';
            colEl.style.background = 'var(--bg-2)';
            colEl.style.padding = '16px';
            colEl.style.borderRadius = '12px';
            colEl.style.height = '575px';
            colEl.style.boxSizing = 'border-box';

            // Drag and Drop events on column
            colEl.addEventListener('dragover', function (e) {
              e.preventDefault();
              this.style.background = 'var(--bg)';
              this.style.outline = '2px dashed var(--primary)';
            });
            colEl.addEventListener('dragleave', function (e) {
              e.preventDefault();
              this.style.background = 'var(--bg-2)';
              this.style.outline = 'none';
            });
            colEl.addEventListener('drop', function (e) {
              e.preventDefault();
              this.style.background = 'var(--bg-2)';
              this.style.outline = 'none';
              const taskId = e.dataTransfer.getData('text/plain');
              if (taskId) {
                window.VerdeServices.Tasks.getTaskById(taskId).then(t => {
                  if (!t) return;
                  const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('tasks_edit');
                  const myEmpId = resolveCurrentUserEmpId();
                  if (!isAdmin && t.assigneeId !== myEmpId) {
                    if (window.VerdeToast) window.VerdeToast.error('You can only update tasks assigned to you.');
                    renderTasks();
                    return;
                  }
                  window.VerdeServices.Tasks.updateTask(taskId, { status: col.id }).then(function () {
                    if (t.projectId) updateProjectProgressFromTasks(t.projectId);
                    if (window.syncDashboardWithTasks) window.syncDashboardWithTasks();
                  }).catch(function (err) {
                    if (window.VerdeToast) window.VerdeToast.error(err.message || 'Cannot move task.');
                    else alert(err.message || 'Cannot move task.');
                    renderTasks(); // Revert UI
                  });
                });
              }
            });

            // Header
            const header = document.createElement('div');
            header.className = 'task-col-header';
            header.style.display = 'flex';
            header.style.justifyContent = 'space-between';
            header.style.alignItems = 'center';
            header.style.marginBottom = '4px';
            header.style.flexShrink = '0';

            header.innerHTML = `
              <div style="display:flex; align-items:center; gap:8px;">
                <div style="width:8px; height:8px; border-radius:50%; background:${col.color};"></div>
                <h3 style="font-size:14px; font-weight:800; color:var(--text-1);">${col.title}</h3>
              </div>
              <div class="task-col-count" style="background:var(--border); padding:2px 8px; border-radius:12px; font-size:12px; font-weight:700; color:var(--text-2);">${colTasks.length}</div>
            `;
            colEl.appendChild(header);

            // Cards Container
            const cardsContainer = document.createElement('div');
            cardsContainer.className = 'task-col-cards';
            cardsContainer.style.display = 'flex';
            cardsContainer.style.flexDirection = 'column';
            cardsContainer.style.gap = '12px';
            cardsContainer.style.flex = '1';
            cardsContainer.style.minHeight = '0';
            cardsContainer.style.overflowY = 'auto';
            cardsContainer.style.overflowX = 'hidden';
            cardsContainer.style.paddingRight = '4px';
            cardsContainer.style.paddingBottom = '4px';
            colEl.appendChild(cardsContainer);

            board.appendChild(colEl);
          } else {
            const countEl = colEl.querySelector('.task-col-count');
            if (countEl) countEl.textContent = colTasks.length;
          }

          // Check if cards in this column actually changed
          const cardsContainer = colEl.querySelector('.task-col-cards');
          const colSig = colTasks.map(t => `${t.id}_${t.updatedAt || ''}_${t.status}_${t.priority || ''}_${t.assigneeId || ''}`).join('|');
          if (cardsContainer && cardsContainer.getAttribute('data-sig') === colSig) {
            return; // Column cards are unchanged! Skip DOM rebuild for this column.
          }
          if (cardsContainer) {
            cardsContainer.setAttribute('data-sig', colSig);
            cardsContainer.innerHTML = '';

            // Cards
            if (colTasks.length === 0) {
              const empty = document.createElement('div');
              empty.style.textAlign = 'center';
              empty.style.padding = '24px 16px';
              empty.style.border = '2px dashed var(--border)';
              empty.style.borderRadius = '8px';
              empty.style.color = 'var(--text-3)';
              empty.style.fontSize = '13px';
              empty.style.fontWeight = '600';
              empty.style.marginTop = 'auto';
              empty.style.marginBottom = 'auto';
              empty.innerHTML = 'No tasks in this stage.';
              cardsContainer.appendChild(empty);
            } else {
              colTasks.forEach(t => {
                const card = document.createElement('div');
                card.className = 'task-card';
                card.draggable = true;
                card.style.background = 'var(--surface)';
                card.style.padding = '16px';
                card.style.borderRadius = '8px';
                card.style.boxShadow = 'var(--shadow-sm)';
                card.style.cursor = 'grab';
                card.style.display = 'flex';
                card.style.flexDirection = 'column';
                card.style.gap = '12px';
                card.style.flexShrink = '0';
                card.style.transition = 'transform 0.2s, box-shadow 0.2s';
                if (t.status === 'Completed') card.style.opacity = '0.7';

                card.addEventListener('dragstart', function (e) {
                  e.dataTransfer.setData('text/plain', t.id);
                  e.dataTransfer.effectAllowed = 'move';
                  setTimeout(() => { this.style.opacity = '0.5'; }, 0);
                });
                card.addEventListener('dragend', function (e) {
                  this.style.opacity = t.status === 'Completed' ? '0.7' : '1';
                });

                const assignee = getAssigneeInfo(t.assigneeId || t.assignee, t);
                const avatar = assignee;
                const todayIso = new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0') + '-' + String(new Date().getDate()).padStart(2, '0');
                const taskDueIso = t.dueDate ? t.dueDate.split('T')[0] : '';
                const isLate = isTaskOverdue(t) && t.status !== 'Failed to Deliver';
                const isDueToday = taskDueIso === todayIso && t.status !== 'Completed' && t.status !== 'Done' && !isLate;
                const dateColor = (isLate || t.status === 'Failed to Deliver') ? 'var(--danger)' : (isDueToday ? '#F59E0B' : 'var(--text-2)');

                const isBlocked = isTaskBlocked(t, tasks);

                let subtaskHtml = '';
                if (t.subtasks && t.subtasks.length > 0) {
                  const c = t.subtasks.filter(s => s.completed).length;
                  subtaskHtml = `
                    <div style="display:flex; align-items:center; gap:4px; font-size:12px; font-weight:600; color:var(--text-2);" title="Subtasks">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                      ${c}/${t.subtasks.length}
                    </div>
                  `;
                }

                const fInfo = getTaskFieldInfo(t);
                const visibleTags = Array.isArray(t.tags) ? t.tags.filter(tag => typeof tag === 'string' && tag.indexOf('__field:') !== 0 && tag.indexOf('__sub:') !== 0) : [];
                let tagsHtml = '';
                if (fInfo.field || visibleTags.length > 0) {
                  const fieldPill = fInfo.field
                    ? `<span style="background:rgba(0,111,238,0.1); color:var(--primary); font-size:10px; font-weight:700; padding:2px 6px; border-radius:4px;">${escapeHtml(fInfo.field)}${fInfo.subField ? ' • ' + escapeHtml(fInfo.subField) : ''}</span>`
                    : '';
                  const extraTags = visibleTags.map(tag => `<span style="background:var(--bg-2); color:var(--text-2); font-size:10px; font-weight:700; padding:2px 6px; border-radius:4px;">${escapeHtml(tag)}</span>`).join('');
                  tagsHtml = `<div style="display:flex; gap:4px; flex-wrap:wrap;">${fieldPill}${extraTags}</div>`;
                }

                card.innerHTML = `
                  <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                      ${getPriorityBadge(t.priority)}
                      ${t.recurrence && t.recurrence !== 'None' ? `<span class="badge" style="background:rgba(99, 102, 241, 0.12); color:#6366F1; font-weight:700; display:inline-flex; align-items:center; gap:3px;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>${t.recurrence}</span>` : ''}
                      ${isBlocked ? '<span class="badge" style="background:var(--warning-10); color:var(--warning);">Blocked</span>' : ''}
                      ${t.status === 'Failed to Deliver' ? '<span class="badge" style="background:var(--danger); color:#fff; font-weight:700;">Failed to Deliver</span>' : (isLate ? '<span class="badge" style="background:var(--danger); color:#fff;">Overdue</span>' : (isDueToday ? '<span class="badge" style="background:rgba(245, 158, 11, 0.15); color:#F59E0B; font-weight:700;">Due Today</span>' : ''))}
                    </div>
                    <div class="task-card-menu" style="position:relative;">
                      <button class="btn btn-ghost btn-sm btn-quick-menu" style="padding:4px; color:var(--text-3);" data-id="${t.id}">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
                      </button>
                    </div>
                  </div>
                  
                  <div>
                    <div style="font-size:14px; font-weight:800; color:var(--text-1); margin-bottom:4px; ${t.status === 'Completed' ? 'text-decoration:line-through; color:var(--text-3);' : ''}">${escapeHtml(t.title)}</div>
                    <div style="font-size:12px; font-weight:600; color:var(--primary);">${t.projectId ? escapeHtml(getProjectName(t.projectId)) : ''}</div>
                  </div>
                  
                  ${tagsHtml}
                  
                  <!-- Assigned Person Display -->
                  <div style="display:flex; align-items:center; gap:6px; margin-top:2px;">
                    <div style="display:inline-flex; align-items:center; gap:6px; background:${assignee.isUnassigned ? 'transparent' : 'var(--bg-2)'}; padding:${assignee.isUnassigned ? '2px 8px' : '3px 10px 3px 4px'}; border-radius:14px; border:1px ${assignee.isUnassigned ? 'dashed var(--border)' : 'solid var(--border)'}; max-width:100%;" title="Assigned Person: ${assignee.name}">
                      <div style="background:${assignee.avatarUrl ? 'transparent' : assignee.color}; width:20px; height:20px; border-radius:50%; color:#fff; display:flex; align-items:center; justify-content:center; font-size:9px; font-weight:800; flex-shrink:0; overflow:hidden;">${(window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(assignee.avatarUrl, assignee.initials) : assignee.initials}</div>
                      <span style="font-size:11px; font-weight:700; color:${assignee.isUnassigned ? 'var(--text-3)' : 'var(--text-1)'}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${assignee.name}</span>
                    </div>
                  </div>

                  <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid var(--border); padding-top:10px; margin-top:auto;">
                    <div style="display:flex; align-items:center; gap:12px;">
                      <div style="font-size:12px; font-weight:700; color:${dateColor}; display:flex; align-items:center; gap:4px;">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                        ${t.dueDate ? new Date(t.dueDate).toLocaleString([], { month: 'short', day: 'numeric' }) : 'No Date'}
                      </div>
                      ${subtaskHtml}
                    </div>
                    ${t.estimatedHours ? `<div style="font-size:11px; font-weight:700; color:var(--text-3);">${t.estimatedHours}h</div>` : ''}
                  </div>
                `;

                // Card Click opens drawer
                card.addEventListener('click', function (e) {
                  if (e.target.closest('.task-card-menu')) return;
                  openTaskDrawer(t.id);
                });

                // Quick Menu Button Logic
                const menuBtn = card.querySelector('.btn-quick-menu');
                if (menuBtn) {
                  menuBtn.addEventListener('click', function (e) {
                    e.stopPropagation();
                    const existing = document.querySelector('.quick-menu-dropdown');
                    if (existing) existing.remove();

                    const taskId = t.id;
                    window.VerdeServices.Tasks.getTaskById(taskId).then(taskObj => {
                      if (!taskObj) return;
                      const isAdmin = !window.VERDE_PERMISSIONS || !window.VERDE_PERMISSIONS.can || window.VERDE_PERMISSIONS.can('tasks_edit');
                      const myEmpId = resolveCurrentUserEmpId();
                      const canEditTask = isAdmin || !myEmpId || !taskObj.assigneeId || taskObj.assigneeId === 'Unassigned' || taskObj.assigneeId === myEmpId;

                      const dropdown = document.createElement('div');
                      dropdown.className = 'quick-menu-dropdown';
                      dropdown.style.position = 'absolute';
                      dropdown.style.right = '0';
                      dropdown.style.background = 'var(--surface)';
                      dropdown.style.border = '1px solid var(--border)';
                      dropdown.style.boxShadow = 'var(--shadow-lg)';
                      dropdown.style.borderRadius = '8px';
                      dropdown.style.padding = '6px';
                      dropdown.style.zIndex = '1000';
                      dropdown.style.display = 'flex';
                      dropdown.style.flexDirection = 'column';
                      dropdown.style.minWidth = '155px';
                      dropdown.style.maxHeight = '210px';
                      dropdown.style.overflowY = 'auto';
                      dropdown.style.overflowX = 'hidden';
                      dropdown.style.overscrollBehavior = 'contain';

                      // Smart positioning: flip upwards if not enough space below
                      const btnRect = menuBtn.getBoundingClientRect();
                      const spaceBelow = window.innerHeight - btnRect.bottom;
                      if (spaceBelow < 220 && btnRect.top > 220) {
                        dropdown.style.bottom = '100%';
                        dropdown.style.top = 'auto';
                        dropdown.style.marginBottom = '4px';
                      } else {
                        dropdown.style.top = '100%';
                        dropdown.style.bottom = 'auto';
                        dropdown.style.marginTop = '4px';
                      }

                      const btnStyle = "background:none; border:none; text-align:left; padding:8px 12px; font-size:13px; font-weight:600; color:var(--text-2); cursor:pointer; border-radius:4px; flex-shrink:0; width:100%; box-sizing:border-box;";

                      let html = `<button class="qm-open" style="${btnStyle}">Open Drawer</button>`;
                      if (isAdmin || canEditTask) {
                        html += `
                          <button class="qm-edit" style="${btnStyle}">Edit Task</button>
                          <button class="qm-dup" style="${btnStyle}">Duplicate</button>
                        `;
                      }
                      if (isAdmin || canEditTask) {
                        html += `
                          <button class="qm-done" style="${btnStyle} color:var(--success);">Mark Complete</button>
                          <div class="qm-move-container" style="position:relative; margin-top:4px; padding-top:4px; border-top:1px solid var(--border);">
                             <div style="font-size:11px; font-weight:700; color:var(--text-3); padding:4px 12px; text-transform:uppercase;">Move to</div>
                             <button class="qm-move" data-col="Backlog" style="${btnStyle}">Backlog</button>
                             <button class="qm-move" data-col="To Do" style="${btnStyle}">To Do</button>
                             <button class="qm-move" data-col="In Progress" style="${btnStyle}">In Progress</button>
                             <button class="qm-move" data-col="Review" style="${btnStyle}">Review</button>
                             <button class="qm-move" data-col="Failed to Deliver" style="${btnStyle} color:var(--danger);">Failed to Deliver</button>
                          </div>
                        `;
                      }
                      container.querySelectorAll('.btn-drawer-snooze').forEach(btn => {
                        btn.addEventListener('click', function () {
                          const val = this.getAttribute('data-snooze');
                          if (window.VerdeServices && window.VerdeServices.Tasks && typeof window.VerdeServices.Tasks.snoozeTaskReminder === 'function') {
                            window.VerdeServices.Tasks.snoozeTaskReminder(t.id, val).then(function (updated) {
                              if (window.VerdeToast) window.VerdeToast.success(updated && updated.reminder ? updated.reminder : 'Reminder snoozed');
                              openTaskDrawer(t.id);
                              renderTasks();
                            });
                          }
                        });
                      });
                      const btnClearRem = container.querySelector('.btn-drawer-clear-rem');
                      if (btnClearRem) {
                        btnClearRem.addEventListener('click', function () {
                          window.VerdeServices.Tasks.updateTask(t.id, { reminder: 'None' }).then(function () {
                            if (window.VerdeToast) window.VerdeToast.info('Reminder cleared');
                            openTaskDrawer(t.id);
                            renderTasks();
                          });
                        });
                      }

                      if (isAdmin) {
                        html += `
                          <button class="qm-archive" style="${btnStyle}">Archive Task</button>
                          <hr style="border:none; border-top:1px solid var(--border); margin:4px 0;">
                          <button class="qm-del" style="${btnStyle} color:var(--danger);">Delete Task</button>
                        `;
                      }
                      dropdown.innerHTML = html;

                      menuBtn.parentElement.appendChild(dropdown);

                      if (dropdown.querySelector('.qm-open')) dropdown.querySelector('.qm-open').onclick = () => { openTaskDrawer(taskId); dropdown.remove(); };
                      if (dropdown.querySelector('.qm-edit')) dropdown.querySelector('.qm-edit').onclick = () => { (window.verdeTasksOpenModal || openCreateModal)(taskId); dropdown.remove(); };
                      if (dropdown.querySelector('.qm-dup')) dropdown.querySelector('.qm-dup').onclick = () => {
                        if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_create')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
                        let d = Object.assign({}, taskObj);
                        delete d.id;
                        d.title = d.title + ' (Copy)';
                        window.VerdeServices.Tasks.createTask(d).then(() => {
                          if (window.VerdeToast) window.VerdeToast.success('Task duplicated');
                        });
                      };
                      if (dropdown.querySelector('.qm-done')) dropdown.querySelector('.qm-done').onclick = () => {
                        window.VerdeServices.Tasks.updateTask(taskId, { status: 'Completed' }).then(nt => {
                          if (window.VerdeToast) window.VerdeToast.success('Task marked as completed');
                          if (nt && nt.projectId) updateProjectProgressFromTasks(nt.projectId);
                        }).catch(err => {
                          if (window.VerdeToast) window.VerdeToast.error(err.message || 'Cannot mark task complete');
                        });
                      };
                      if (dropdown.querySelector('.qm-archive')) dropdown.querySelector('.qm-archive').onclick = () => {
                        if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
                        window.VerdeServices.Tasks.updateTask(taskId, { status: 'Archived' }).then(nt => {
                          if (nt && nt.projectId) updateProjectProgressFromTasks(nt.projectId);
                        });
                      };
                      dropdown.querySelectorAll('.qm-move').forEach(b => {
                        b.onclick = () => {
                          if (!isAdmin && taskObj.assigneeId !== myEmpId) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
                          const colId = b.getAttribute('data-col');
                          window.VerdeServices.Tasks.updateTask(taskId, { status: colId }).then(nt => {
                            if (nt && nt.projectId) updateProjectProgressFromTasks(nt.projectId);
                          });
                        };
                      });
                      if (dropdown.querySelector('.qm-del')) dropdown.querySelector('.qm-del').onclick = () => {
                        if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_delete')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
                        if (confirm('Delete task?')) {
                          window.VerdeServices.Tasks.deleteTask(taskId, false);
                        }
                      };

                      const closeDropdown = () => { if (dropdown) dropdown.remove(); document.removeEventListener('click', closeDropdown); };
                      setTimeout(() => document.addEventListener('click', closeDropdown), 0);
                    });
                  });
                }

                cardsContainer.appendChild(card);
              });
            }
          }
        });
      }

      // 5. Render Dynamic Charts, Focus Tasks & Recent Activity
      renderTaskCharts(filtered, tasks);
      renderFocusTasks(tasks);
      renderRecentActivity(tasks);
    });
  }

  // Safe HTML Escaping
  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatRelativeTime(dateInput) {
    if (!dateInput) return 'Recently';
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return 'Recently';
    const now = new Date();
    const diffSec = Math.floor((now - d) / 1000);
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}h ago`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay === 1) return 'Yesterday';
    if (diffDay < 7) return `${diffDay}d ago`;
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  // ── TASK CHARTS (CSS BASED) ──
  function renderTaskCharts(dataset, allTasks) {
    const list = dataset || [];

    // 1. Tasks by Status
    const statusContainer = document.getElementById('chart-status');
    if (statusContainer) {
      const statuses = [
        { id: 'To Do', label: 'To Do', color: 'var(--text-1)' },
        { id: 'In Progress', label: 'In Progress', color: 'var(--primary)' },
        { id: 'Review', label: 'Review', color: 'var(--warning)' },
        { id: 'Completed', label: 'Completed', color: 'var(--success)' },
        { id: 'Backlog', label: 'Backlog', color: 'var(--text-3)' },
        { id: 'Failed to Deliver', label: 'Failed to Deliver', color: 'var(--danger)' }
      ];

      const totalCount = list.length;
      let statusHtml = '';

      statuses.forEach(s => {
        const count = list.filter(t => t.status === s.id).length;
        const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
        statusHtml += `
          <div style="display:flex; flex-direction:column; gap:4px;">
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="width:8px; height:8px; border-radius:50%; background:${s.color}; display:inline-block;"></span>
                <span style="font-weight:600; color:var(--text-1);">${s.label}</span>
              </div>
              <span style="font-weight:700; color:var(--text-2); font-size:11px;">${count} <span style="font-weight:500; color:var(--text-3);">(${pct}%)</span></span>
            </div>
            <div style="height:6px; background:var(--bg-2); border-radius:3px; overflow:hidden;">
              <div style="width:${pct}%; height:100%; background:${s.color}; border-radius:3px; transition:width 0.3s ease;"></div>
            </div>
          </div>
        `;
      });
      statusContainer.innerHTML = statusHtml;
    }

    // 2. Tasks by Priority
    const priorityContainer = document.getElementById('chart-priority');
    if (priorityContainer) {
      const priorities = [
        { id: 'Critical', label: 'Critical', color: 'var(--danger)' },
        { id: 'High', label: 'High', color: '#f97316' },
        { id: 'Medium', label: 'Medium', color: 'var(--primary)' },
        { id: 'Low', label: 'Low', color: 'var(--text-3)' }
      ];

      const totalCount = list.length;
      let priHtml = '';

      priorities.forEach(p => {
        const count = list.filter(t => t.priority === p.id).length;
        const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
        priHtml += `
          <div style="display:flex; flex-direction:column; gap:4px;">
            <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="width:8px; height:8px; border-radius:50%; background:${p.color}; display:inline-block;"></span>
                <span style="font-weight:600; color:var(--text-1);">${p.label}</span>
              </div>
              <span style="font-weight:700; color:var(--text-2); font-size:11px;">${count} <span style="font-weight:500; color:var(--text-3);">(${pct}%)</span></span>
            </div>
            <div style="height:6px; background:var(--bg-2); border-radius:3px; overflow:hidden;">
              <div style="width:${pct}%; height:100%; background:${p.color}; border-radius:3px; transition:width 0.3s ease;"></div>
            </div>
          </div>
        `;
      });
      priorityContainer.innerHTML = priHtml;
    }

    // 3. Tasks by Project
    const projectContainer = document.getElementById('chart-project');
    if (projectContainer) {
      const projectMap = {};
      list.forEach(t => {
        const pKey = t.projectId || 'General / Unlinked';
        const pName = (pKey === 'General / Unlinked' || !pKey) ? 'General / Unlinked' : getProjectName(pKey);
        if (!projectMap[pKey]) {
          projectMap[pKey] = { id: pKey, name: pName, total: 0, completed: 0 };
        }
        projectMap[pKey].total++;
        if (t.status === 'Completed') projectMap[pKey].completed++;
      });

      const pKeys = Object.keys(projectMap);
      if (pKeys.length === 0) {
        projectContainer.innerHTML = '<div style="color:var(--text-3); font-size:12px; text-align:center; padding:16px;">No projects active</div>';
      } else {
        let projHtml = '';
        pKeys.forEach(key => {
          const item = projectMap[key];
          const pct = item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0;
          const barColor = pct === 100 ? 'var(--success)' : 'var(--primary)';
          projHtml += `
            <div style="display:flex; flex-direction:column; gap:4px;">
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px;">
                <span style="font-weight:700; color:var(--text-1); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:180px;" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
                <span style="font-weight:600; color:var(--text-2); font-size:11px; white-space:nowrap;">${item.completed}/${item.total} <span style="color:var(--text-3);">(${pct}%)</span></span>
              </div>
              <div style="height:6px; background:var(--bg-2); border-radius:3px; overflow:hidden;">
                <div style="width:${pct}%; height:100%; background:${barColor}; border-radius:3px; transition:width 0.3s ease;"></div>
              </div>
            </div>
          `;
        });
        projectContainer.innerHTML = projHtml;
      }
    }

    // 4. Overdues of the Last Days
    const overdueContainer = document.getElementById('chart-overdues-last-days');
    const overdueCountEl = document.getElementById('overdue-last-days-count');
    if (overdueContainer) {
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      const overdueList = getLastDaysOverdueTasks(allTasks);

      overdueList.sort((a, b) => {
        const aRef = extractLocalYMD(a.dueDate) || extractLocalYMD(a.updatedAt || a.createdAt) || '0000-00-00';
        const bRef = extractLocalYMD(b.dueDate) || extractLocalYMD(b.updatedAt || b.createdAt) || '0000-00-00';
        return bRef.localeCompare(aRef);
      });

      if (overdueCountEl) {
        overdueCountEl.textContent = overdueList.length;
        overdueCountEl.className = 'badge ' + (overdueList.length > 0 ? 'badge-danger' : 'badge-success');
      }

      if (overdueList.length === 0) {
        overdueContainer.innerHTML = '<div style="color:var(--text-3); font-size:12px; text-align:center; padding:18px 8px;">All caught up — no overdues from past days</div>';
      } else {
        overdueContainer.innerHTML = overdueList.map(t => {
          const dueYMD = extractLocalYMD(t.dueDate);
          const refYMD = dueYMD || extractLocalYMD(t.updatedAt || t.createdAt);
          let lateLabel = 'Carried over';
          if (refYMD && /^\d{4}-\d{2}-\d{2}$/.test(refYMD)) {
            const parts = refYMD.split('-').map(Number);
            const refDt = new Date(parts[0], parts[1] - 1, parts[2]);
            const diffDays = Math.round((now.getTime() - refDt.getTime()) / 86400000);
            if (diffDays === 1) lateLabel = 'Yesterday';
            else if (diffDays > 1) lateLabel = dueYMD ? `${diffDays}d late` : `${diffDays}d ago`;
            else if (t.status === 'Failed to Deliver') lateLabel = 'Failed';
          } else if (t.status === 'Failed to Deliver') {
            lateLabel = 'Failed';
          }
          const projName = t.projectId ? getProjectName(t.projectId) : 'General';
          return `
            <div class="task-overdue-row" data-overdue-task-id="${escapeHtml(t.id)}">
              <div style="min-width:0; flex:1;">
                <div style="font-size:12px; font-weight:600; color:var(--text-1); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</div>
                <div style="font-size:10.5px; color:var(--text-3); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(projName)} • ${escapeHtml(t.status || 'Open')}</div>
              </div>
              <span class="badge badge-danger" style="flex-shrink:0; font-size:10px;">${lateLabel}</span>
            </div>
          `;
        }).join('');

        overdueContainer.querySelectorAll('.task-overdue-row').forEach(row => {
          row.addEventListener('click', function () {
            const tid = this.getAttribute('data-overdue-task-id');
            if (tid) openTaskDrawer(tid);
          });
        });
      }
    }
  }

  // ── KPI QUICK FILTER PANEL ──
  function renderPendingTasksPanel(pendingList, kpiFilter) {
    const panel = document.getElementById('pending-tasks-panel');
    const listEl = document.getElementById('pending-tasks-list');
    const countEl = document.getElementById('pending-panel-count');
    const titleEl = document.getElementById('pending-panel-title');
    const cardMap = {
      'pending': document.getElementById('kpi-card-pending'),
      'completed': document.getElementById('kpi-card-completed'),
      'lastday-due': document.getElementById('kpi-card-lastday-due'),
      'blocked': document.getElementById('kpi-card-blocked'),
      'deadline-today': document.getElementById('kpi-card-deadline-today'),
      'additional-done': document.getElementById('kpi-card-additional-done')
    };

    Object.keys(cardMap).forEach(key => {
      if (cardMap[key]) cardMap[key].classList.toggle('kpi-filter-active', kpiFilter === key);
    });
    if (!panel || !listEl) return;

    if (!kpiFilter) {
      panel.style.display = 'none';
      return;
    }

    const metaMap = {
      'pending': { title: 'Pending Tasks', badge: 'badge-warning', border: 'var(--warning, #F5A524)', empty: 'No pending tasks in this view.' },
      'completed': { title: 'Completed Tasks', badge: 'badge-success', border: 'var(--success, #17C964)', empty: 'No completed tasks in this view.' },
      'lastday-due': { title: 'Dues/Backlog', badge: 'badge-danger', border: 'var(--danger, #F31260)', empty: 'No dues or backlog items in this view.' },
      'blocked': { title: 'Blocked Tasks', badge: 'badge-warning', border: 'var(--warning, #F5A524)', empty: 'No blocked tasks in this view.' },
      'deadline-today': { title: 'Deadline Today', badge: 'badge-primary', border: 'var(--primary, #006FEE)', empty: 'No tasks with deadline today in this view.' },
      'additional-done': { title: 'Additional Tasks Done', badge: 'badge-success', border: 'var(--success, #17C964)', empty: 'No additional unscheduled tasks logged in this view.' }
    };
    const meta = metaMap[kpiFilter] || metaMap.pending;

    panel.style.display = 'block';
    panel.style.borderColor = meta.border;
    if (titleEl) titleEl.textContent = meta.title;
    const items = applyDeadlineFilterAndSort(pendingList || [], 'SoonestFirst');
    if (countEl) {
      countEl.className = `badge ${meta.badge}`;
      countEl.textContent = items.length;
    }

    if (items.length === 0) {
      listEl.innerHTML = `<div style="padding:18px 12px; text-align:center; color:var(--text-3); font-size:12.5px;">${meta.empty}</div>`;
      return;
    }

    const todayStr = formatLocalYMD(new Date());
    listEl.innerHTML = items.map(t => {
      const projName = t.projectId ? getProjectName(t.projectId) : 'General';
      const aInfo = getAssigneeInfo(t.assigneeId || t.assignee, t);
      const duePart = t.dueDate ? String(t.dueDate).trim().split('T')[0].trim() : '';
      let dueText = 'No due date';
      let dueColor = 'var(--text-3)';
      if (duePart) {
        if (duePart < todayStr) {
          dueText = `Overdue (${duePart})`;
          dueColor = 'var(--danger)';
        } else if (duePart === todayStr) {
          dueText = 'Due Today';
          dueColor = 'var(--warning-text, #C4841D)';
        } else {
          dueText = duePart;
        }
      }
      const priClass = (t.priority === 'Critical' || t.priority === 'High') ? 'badge-danger' : (t.priority === 'Medium' ? 'badge-primary' : 'badge-neutral');
      return `
        <div class="pending-task-row" data-pending-task-id="${escapeHtml(t.id)}">
          <div style="min-width:0; flex:1;">
            <div style="font-size:13px; font-weight:600; color:var(--text-1); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(t.title)}</div>
            <div style="font-size:11.5px; color:var(--text-3); margin-top:2px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span>${escapeHtml(projName)}</span>
              <span>•</span>
              <span style="color:${dueColor}; font-weight:500;">${escapeHtml(dueText)}</span>
              ${!myTasksActive && aInfo && !aInfo.isUnassigned ? `<span>•</span><span>${escapeHtml(aInfo.name)}</span>` : ''}
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
            <span class="badge ${priClass}">${escapeHtml(t.priority || 'Medium')}</span>
            <span class="badge badge-neutral">${escapeHtml(t.status || 'To Do')}</span>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('.pending-task-row').forEach(row => {
      row.addEventListener('click', function () {
        const tid = this.getAttribute('data-pending-task-id');
        if (tid) openTaskDrawer(tid);
      });
    });
  }

  // ── MY FOCUS TODAY ──
  function renderFocusTasks(allTasks) {
    const listEl = document.getElementById('task-focus-list');
    const metaEl = document.getElementById('task-focus-meta');
    if (!listEl) return;

    const todayStr = formatLocalYMD(new Date());

    // Priority filter: tasks assigned STRICTLY to the current logged-in employee
    let candidates = (allTasks || []).filter(t => t.status !== 'Archived' && isTaskAssignedToCurrentUser(t));

    // Score & sort focus tasks: uncompleted first, then overdue, then today, then priority
    candidates.sort((a, b) => {
      const aDone = a.status === 'Completed' ? 1 : 0;
      const bDone = b.status === 'Completed' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;

      const aDue = a.dueDate ? a.dueDate.split('T')[0] : '';
      const bDue = b.dueDate ? b.dueDate.split('T')[0] : '';
      const aIsOverdue = aDue && aDue < todayStr;
      const bIsOverdue = bDue && bDue < todayStr;
      if (aIsOverdue && !bIsOverdue) return -1;
      if (!aIsOverdue && bIsOverdue) return 1;

      const aIsToday = aDue === todayStr || (a.recurrence === 'Daily' && (!aDue || aDue <= todayStr));
      const bIsToday = bDue === todayStr || (b.recurrence === 'Daily' && (!bDue || bDue <= todayStr));
      if (aIsToday && !bIsToday) return -1;
      if (!aIsToday && bIsToday) return 1;

      const priMap = { 'Critical': 4, 'High': 3, 'Medium': 2, 'Low': 1 };
      const priDiff = (priMap[b.priority] || 0) - (priMap[a.priority] || 0);
      if (priDiff !== 0) return priDiff;

      return 0;
    });

    const focusList = candidates.slice(0, 5);

    // Calculate hours estimate
    const totalHours = focusList.reduce((acc, t) => acc + (parseFloat(t.estimatedHours) || 0), 0);
    const hoursDisplay = totalHours > 0 ? (totalHours % 1 === 0 ? totalHours : totalHours.toFixed(1)) + 'h' : '0h';
    if (metaEl) {
      if (focusList.length === 0) {
        metaEl.textContent = 'All caught up • 0h est. (0 tasks)';
      } else {
        metaEl.textContent = `AI Suggested • ${hoursDisplay} est. (${focusList.length} ${focusList.length === 1 ? 'task' : 'tasks'})`;
      }
    }

    if (focusList.length === 0) {
      listEl.innerHTML = '<div style="padding:24px 16px; text-align:center; color:var(--text-3); font-size:12px;">No focus tasks scheduled for today</div>';
      return;
    }

    let html = '';
    focusList.forEach(t => {
      const isDone = t.status === 'Completed';
      const dueStr = t.dueDate ? t.dueDate.split('T')[0] : '';
      let dueLabel = 'No due date';
      let dueColor = 'var(--text-3)';

      if (dueStr) {
        if (dueStr < todayStr) {
          dueLabel = `Overdue (${dueStr})`;
          dueColor = 'var(--danger)';
        } else if (dueStr === todayStr) {
          dueLabel = 'Due Today';
          dueColor = 'var(--warning)';
        } else {
          dueLabel = `Due: ${dueStr}`;
        }
      }

      html += `
        <div class="task-list-item" style="padding:14px 20px; transition:background 0.15s ease;">
          <div class="task-list-content" style="flex:1; min-width:0; gap:12px;">
            <input type="checkbox" class="focus-check" ${isDone ? 'checked' : ''} onchange="window.quickCompleteTask('${t.id}', this.checked)" title="Toggle completion">
            <div style="min-width:0; flex:1;">
              <div class="task-item-text" style="cursor:pointer; ${isDone ? 'text-decoration:line-through; opacity:0.6;' : ''} overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" onclick="window.openTaskDrawer('${t.id}')">
                ${escapeHtml(t.title)}
              </div>
              <div class="task-item-sub" style="margin-top:2px;">
                ${t.projectId ? `<span style="color:var(--primary); font-weight:600;">${escapeHtml(getProjectName(t.projectId))}</span> &bull; ` : ''}
                <span style="color:${dueColor}; font-weight:600;">${dueLabel}</span>
                ${t.estimatedHours ? ` &bull; ${t.estimatedHours}h est.` : ''}
              </div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
            ${getPriorityBadge(t.priority)}
            ${getStatusBadge(t.status)}
          </div>
        </div>
      `;
    });

    listEl.innerHTML = html;
  }

  // ── 6. RECENT ACTIVITY ──
  function renderRecentActivity(allTasks) {
    const listEl = document.getElementById('task-recent-list');
    const metaEl = document.getElementById('task-recent-meta');
    if (!listEl) return;

    const activities = [];

    (allTasks || []).forEach(t => {
      if (t.timeline && Array.isArray(t.timeline) && t.timeline.length > 0) {
        t.timeline.forEach(tl => {
          activities.push({
            taskId: t.id,
            taskTitle: t.title,
            action: tl.action || 'Updated',
            details: tl.details || '',
            user: tl.user || 'Team',
            date: tl.date || tl.timestamp || t.updatedAt || t.createdAt
          });
        });
      } else {
        if (t.updatedAt || t.createdAt) {
          activities.push({
            taskId: t.id,
            taskTitle: t.title,
            action: t.status === 'Completed' ? 'Completed' : (t.updatedAt ? 'Status: ' + t.status : 'Task Created'),
            details: t.projectId ? `Project: ${t.projectId}` : 'Task updated',
            user: t.assigneeId || 'Team',
            date: t.updatedAt || t.createdAt
          });
        }
      }
    });

    // Sort newest first
    activities.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

    // Filter to only activities from the last 24 hours
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentItems = activities.filter(a => new Date(a.date || 0).getTime() >= twentyFourHoursAgo.getTime()).slice(0, 5);

    if (metaEl) {
      metaEl.textContent = recentItems.length > 0 ? `Last 24 Hours • ${recentItems.length} activities` : 'Last 24 Hours';
    }

    if (recentItems.length === 0) {
      listEl.innerHTML = '<div style="padding:24px 16px; text-align:center; color:var(--text-3); font-size:12px;">No recent task activity</div>';
      return;
    }

    let html = '';
    recentItems.forEach(act => {
      let iconColor = 'var(--primary)';
      let iconBg = 'var(--primary-10, rgba(37,99,235,0.08))';
      let iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>';

      const actLower = (act.action || '').toLowerCase();
      if (actLower.includes('complete') || actLower.includes('done')) {
        iconColor = 'var(--success)';
        iconBg = 'rgba(16,185,129,0.1)';
        iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>';
      } else if (actLower.includes('create') || actLower.includes('add')) {
        iconColor = '#8b5cf6';
        iconBg = 'rgba(139,92,246,0.1)';
        iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
      } else if (actLower.includes('comment')) {
        iconColor = 'var(--warning)';
        iconBg = 'rgba(245,158,11,0.1)';
        iconSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
      }

      html += `
        <div class="task-list-item" style="padding:12px 20px; cursor:pointer; transition:background 0.15s ease;" onclick="window.openTaskDrawer('${act.taskId}')">
          <div class="task-list-content" style="gap:12px; flex:1; min-width:0;">
            <div class="task-icon" style="width:32px; height:32px; border-radius:8px; background:${iconBg}; color:${iconColor}; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
              ${iconSvg}
            </div>
            <div style="min-width:0; flex:1;">
              <div class="task-item-text" title="${escapeHtml(act.taskTitle)}" style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(act.taskTitle)}</div>
              <div class="task-item-sub" style="margin-top:2px;">
                <span style="font-weight:600; color:var(--text-1);">${escapeHtml(act.action)}</span>
                ${act.details ? ` &bull; ${escapeHtml(act.details)}` : ''}
                &bull; <span style="color:var(--text-3);">${formatRelativeTime(act.date)}</span>
              </div>
            </div>
          </div>
        </div>
      `;
    });

    listEl.innerHTML = html;
  }

  // ── QUICK COMPLETE FOR FOCUS TASKS ──
  window.quickCompleteTask = function (taskId, isDone) {
    if (!taskId || !window.VerdeServices || !window.VerdeServices.Tasks) return;
    const targetStatus = isDone ? 'Completed' : 'In Progress';
    window.VerdeServices.Tasks.updateTask(taskId, { status: targetStatus }).then(function (updated) {
      if (window.VerdeToast) {
        window.VerdeToast.success(isDone ? 'Task marked as completed' : 'Task reopened');
      }
      renderTasks();
      if (updated && updated.projectId) updateProjectProgressFromTasks(updated.projectId);
      if (window.syncDashboardWithTasks) window.syncDashboardWithTasks();
    }).catch(function (err) {
      if (window.VerdeToast) window.VerdeToast.error(err.message || 'Failed to update task');
      renderTasks();
    });
  };

  // ── MODAL & DRAWER ──
  let editingTaskId = null;

  function openCreateModal(taskId) {
    const cleanId = (typeof taskId === 'string' && taskId.trim()) ? taskId.trim() : null;
    if (cleanId && window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    if (!cleanId && window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_create')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }

    editingTaskId = cleanId;
    window._currentEditingTaskId = cleanId;

    const inpEditId = document.getElementById('task-edit-id');
    if (inpEditId) inpEditId.value = cleanId || '';

    const modal = document.getElementById('create-task-modal');
    if (!modal) return;
    const titleEl = document.getElementById('task-modal-title');

    function populateForm() {
      const activeId = (document.getElementById('task-edit-id') ? document.getElementById('task-edit-id').value : '') || window._currentEditingTaskId || editingTaskId;
      if (activeId) {
        if (titleEl) titleEl.textContent = 'Edit Task';
        if (window.VerdeServices && window.VerdeServices.Tasks) {
          window.VerdeServices.Tasks.getTaskById(activeId).then(function (t) {
            if (t) {
              const inpTitle = document.getElementById('inpTaskTitle');
              if (inpTitle) inpTitle.value = t.title || '';
              const inpDesc = document.getElementById('inpTaskDesc');
              if (inpDesc) inpDesc.value = t.description || '';
              const selProj = document.getElementById('selTaskProject');
              if (selProj) selProj.value = t.projectId || '';
              const selAss = document.getElementById('selTaskAssignee');
              if (selAss) selAss.value = t.assigneeId || 'Unassigned';
              setSelectedModalAssignees(t.assigneeId && t.assigneeId !== 'Unassigned' ? [t.assigneeId] : []);
              const selSt = document.getElementById('selTaskStatus');
              if (selSt) selSt.value = t.status || 'To Do';
              const selPr = document.getElementById('selTaskPriority');
              if (selPr) selPr.value = t.priority || 'Medium';
              const inpDt = document.getElementById('inpTaskDate');
              if (inpDt) inpDt.value = t.dueDate || '';
              const inpHr = document.getElementById('inpTaskHours');
              if (inpHr) inpHr.value = t.estimatedHours || 0;
              const selRec = document.getElementById('selTaskRecurrence');
              if (selRec) selRec.value = t.recurrence || 'None';
              syncReminderInputsFromValue(t.reminder || 'None');
              const fInfo = getTaskFieldInfo(t);
              populateTaskFieldDropdowns(fInfo.field || '');
              populateTaskSubFieldOptions(fInfo.field || '', fInfo.subField || '');

              setSelectedModalDependencies(Array.isArray(t.dependencies) ? t.dependencies : []);
            }
            modal.style.display = 'flex';
          }).catch(function () {
            modal.style.display = 'flex';
          });
        } else {
          modal.style.display = 'flex';
        }
      } else {
        if (titleEl) titleEl.textContent = 'Create Task';
        const inpTitle = document.getElementById('inpTaskTitle');
        if (inpTitle) inpTitle.value = '';
        const inpDesc = document.getElementById('inpTaskDesc');
        if (inpDesc) inpDesc.value = '';
        const selProj = document.getElementById('selTaskProject');
        if (selProj) selProj.value = '';
        const selAss = document.getElementById('selTaskAssignee');
        if (selAss) selAss.value = 'Unassigned';
        setSelectedModalAssignees([]);
        setSelectedModalDependencies([]);
        const selSt = document.getElementById('selTaskStatus');
        if (selSt) selSt.value = 'To Do';
        const selPr = document.getElementById('selTaskPriority');
        if (selPr) selPr.value = 'Medium';
        const inpDt = document.getElementById('inpTaskDate');
        if (inpDt) inpDt.value = '';
        const inpHr = document.getElementById('inpTaskHours');
        if (inpHr) inpHr.value = 0;
        const selRec = document.getElementById('selTaskRecurrence');
        if (selRec) selRec.value = 'None';
        syncReminderInputsFromValue('None');
        populateTaskFieldDropdowns('');
        populateTaskSubFieldOptions('', '');
        modal.style.display = 'flex';
      }
    }

    // Populate projects dropdown
    const projPromise = (window.VerdeServices && window.VerdeServices.Projects)
      ? window.VerdeServices.Projects.getProjects().catch(() => [])
      : Promise.resolve([]);

    projPromise.then(function (projects) {
      const sel = document.getElementById('selTaskProject');
      if (sel) {
        sel.innerHTML = '<option value="">Select Project...</option>';
        (projects || []).forEach(p => {
          sel.innerHTML += `<option value="${p.id}">${p.name} (${p.id})</option>`;
        });
      }

      const selAssignee = document.getElementById('selTaskAssignee');
      if (selAssignee) {
        selAssignee.innerHTML = '<option value="Unassigned">Unassigned</option>';
        (teamMembers || []).forEach(m => {
          selAssignee.innerHTML += `<option value="${m.id}">${m.displayName || m.name}</option>`;
        });
        const canAssign = !(window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_assign'));
        selAssignee.disabled = !canAssign;
        renderModalAssigneeChecklist(!canAssign);
      }

      const depSelect = document.getElementById('selTaskDependencies');
      if (depSelect) depSelect.innerHTML = '';

      const tasksPromise = (window.VerdeServices && window.VerdeServices.Tasks)
        ? window.VerdeServices.Tasks.getTasks().catch(() => [])
        : Promise.resolve([]);

      return tasksPromise.then(function (tasks) {
        modalAvailableDepTasks = (tasks || []).filter(tx => tx && tx.id !== cleanId && !tx.isDeleted && tx.status !== 'Completed');
        if (depSelect) {
          modalAvailableDepTasks.forEach(tx => {
            const opt = document.createElement('option');
            opt.value = tx.id;
            opt.innerText = tx.title + ' (' + tx.id + ')';
            depSelect.appendChild(opt);
          });
        }
        renderModalDependenciesChecklist();
      });
    }).catch(function () { }).finally(function () {
      populateForm();
    });
  }

  let modalSelectedAssignees = [];
  let modalAvailableDepTasks = [];
  let modalSelectedDependencies = [];

  function syncModalDependencySummary() {
    const lbl = document.getElementById('lblTaskDepsSelected');
    const clrBtn = document.getElementById('btn-deps-clear');
    const depSelect = document.getElementById('selTaskDependencies');
    if (lbl) {
      if (modalSelectedDependencies.length === 0) {
        lbl.textContent = 'None';
        lbl.style.color = 'var(--text-3)';
      } else {
        lbl.textContent = `${modalSelectedDependencies.length} selected`;
        lbl.style.color = 'var(--warning-text, #C4841D)';
      }
    }
    if (clrBtn) {
      clrBtn.style.display = modalSelectedDependencies.length > 0 ? 'inline-block' : 'none';
    }
    if (depSelect) {
      Array.from(depSelect.options).forEach(opt => {
        opt.selected = modalSelectedDependencies.includes(String(opt.value));
      });
    }
  }

  function setSelectedModalDependencies(ids) {
    const validSet = new Set((modalAvailableDepTasks || []).map(tx => String(tx.id)));
    modalSelectedDependencies = Array.isArray(ids)
      ? Array.from(new Set(ids.filter(Boolean).map(String))).filter(id => validSet.size === 0 || validSet.has(id))
      : [];
    renderModalDependenciesChecklist();
    syncModalDependencySummary();
  }

  function renderModalDependenciesChecklist() {
    const listEl = document.getElementById('task-dependencies-checklist');
    const clrBtn = document.getElementById('btn-deps-clear');
    if (clrBtn && !clrBtn._depsClearBound) {
      clrBtn._depsClearBound = true;
      clrBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        setSelectedModalDependencies([]);
      });
    }
    if (!listEl) return;

    const sortedTasks = (modalAvailableDepTasks || []).slice().sort((a, b) => {
      const aSel = modalSelectedDependencies.includes(String(a.id)) ? 0 : 1;
      const bSel = modalSelectedDependencies.includes(String(b.id)) ? 0 : 1;
      return aSel - bSel;
    });

    if (sortedTasks.length === 0) {
      listEl.innerHTML = '<div style="padding:10px; font-size:12px; color:var(--text-3); text-align:center;">No active tasks available to block by.</div>';
      syncModalDependencySummary();
      return;
    }

    listEl.innerHTML = sortedTasks.map(tx => {
      const checked = modalSelectedDependencies.includes(String(tx.id)) ? 'checked' : '';
      return `
        <label style="display:flex; align-items:center; gap:8px; padding:6px 8px; border-radius:6px; cursor:pointer; font-size:12.5px; color:var(--text-1); background:${checked ? 'var(--warning-10, rgba(245,165,36,0.08))' : 'transparent'};">
          <input type="checkbox" class="task-dep-chk" value="${escapeHtml(tx.id)}" ${checked} style="accent-color:var(--primary); cursor:pointer; flex-shrink:0;" />
          <span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:${checked ? '700' : '500'};" title="${escapeHtml(tx.title)} (${escapeHtml(tx.id)})">${escapeHtml(tx.title)} <span style="color:var(--text-3); font-size:11px;">(${escapeHtml(tx.id)})</span></span>
        </label>
      `;
    }).join('');

    listEl.querySelectorAll('.task-dep-chk').forEach(chk => {
      chk.addEventListener('change', function () {
        const val = String(this.value);
        if (this.checked) {
          if (!modalSelectedDependencies.includes(val)) modalSelectedDependencies.push(val);
        } else {
          modalSelectedDependencies = modalSelectedDependencies.filter(x => x !== val);
        }
        syncModalDependencySummary();
      });
    });
    syncModalDependencySummary();
  }

  function syncModalAssigneeSummary() {
    const lbl = document.getElementById('lblTaskAssigneesSelected');
    const selAss = document.getElementById('selTaskAssignee');
    if (lbl) {
      if (modalSelectedAssignees.length === 0) {
        lbl.textContent = 'Unassigned';
      } else {
        const names = modalSelectedAssignees.map(id => {
          const m = (teamMembers || []).find(x => String(x.id) === String(id));
          return m ? (m.displayName || m.name) : id;
        });
        lbl.textContent = names.length <= 2
          ? names.join(', ')
          : `${names.slice(0, 2).join(', ')} (+${names.length - 2})`;
      }
    }
    if (selAss) {
      selAss.value = modalSelectedAssignees.length > 0 ? modalSelectedAssignees[0] : 'Unassigned';
    }
  }

  function setSelectedModalAssignees(ids) {
    modalSelectedAssignees = Array.isArray(ids) ? ids.filter(Boolean).map(String) : [];
    const listEl = document.getElementById('task-assignee-checklist');
    if (listEl) {
      listEl.querySelectorAll('.task-assignee-chk').forEach(chk => {
        chk.checked = modalSelectedAssignees.includes(String(chk.value));
      });
    }
    syncModalAssigneeSummary();
  }

  function getSelectedModalAssignees() {
    return modalSelectedAssignees.map(id => {
      const m = (teamMembers || []).find(x => String(x.id) === String(id));
      return { id: String(id), name: m ? (m.displayName || m.name) : String(id) };
    });
  }

  function renderModalAssigneeChecklist(isDisabled) {
    const toggleBtn = document.getElementById('btnTaskAssigneesToggle');
    const listEl = document.getElementById('task-assignee-checklist');
    if (toggleBtn) {
      toggleBtn.disabled = !!isDisabled;
      toggleBtn.style.opacity = isDisabled ? '0.6' : '1';
      toggleBtn.style.cursor = isDisabled ? 'not-allowed' : 'pointer';
    }
    if (!listEl) return;

    const actionsHtml = `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:4px 8px 6px; border-bottom:1px solid var(--border-subtle); margin-bottom:4px;">
        <button type="button" id="btn-assignees-select-all" style="background:none; border:none; color:var(--primary); font-size:11px; font-weight:700; cursor:pointer; padding:2px 4px;">Select All</button>
        <button type="button" id="btn-assignees-clear" style="background:none; border:none; color:var(--text-3); font-size:11px; font-weight:600; cursor:pointer; padding:2px 4px;">Clear (Unassigned)</button>
      </div>
    `;
    const rowsHtml = (teamMembers || []).map(m => {
      const name = m.displayName || m.name || m.id;
      const initials = m.initials || name.substring(0, 2).toUpperCase();
      const color = m.avatarBg || 'var(--primary)';
      const checked = modalSelectedAssignees.includes(String(m.id)) ? 'checked' : '';
      return `
        <label style="display:flex; align-items:center; gap:8px; padding:6px 8px; border-radius:7px; cursor:pointer; font-size:12.5px; font-weight:600; color:var(--text-1);" onmouseover="this.style.background='var(--bg-2)'" onmouseout="this.style.background='transparent'">
          <input type="checkbox" class="task-assignee-chk" value="${escapeHtml(m.id)}" ${checked} style="accent-color:var(--primary); cursor:pointer;" />
          <span style="background:${color}; width:20px; height:20px; border-radius:50%; color:#fff; display:inline-flex; align-items:center; justify-content:center; font-size:9px; font-weight:800; flex-shrink:0;">${escapeHtml(initials)}</span>
          <span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(name)}</span>
          ${m.role ? `<span style="font-size:10.5px; color:var(--text-3); font-weight:500;">${escapeHtml(m.role)}</span>` : ''}
        </label>
      `;
    }).join('');
    listEl.innerHTML = actionsHtml + (rowsHtml || '<div style="padding:10px; font-size:12px; color:var(--text-3); text-align:center;">No team members found</div>');

    listEl.querySelectorAll('.task-assignee-chk').forEach(chk => {
      chk.addEventListener('change', function () {
        const val = String(this.value);
        if (this.checked) {
          if (!modalSelectedAssignees.includes(val)) modalSelectedAssignees.push(val);
        } else {
          modalSelectedAssignees = modalSelectedAssignees.filter(x => x !== val);
        }
        syncModalAssigneeSummary();
      });
    });

    const btnAll = document.getElementById('btn-assignees-select-all');
    if (btnAll) {
      btnAll.addEventListener('click', function (e) {
        e.stopPropagation();
        setSelectedModalAssignees((teamMembers || []).map(m => String(m.id)));
      });
    }
    const btnClr = document.getElementById('btn-assignees-clear');
    if (btnClr) {
      btnClr.addEventListener('click', function (e) {
        e.stopPropagation();
        setSelectedModalAssignees([]);
      });
    }

    if (toggleBtn && !toggleBtn._boundToggle) {
      toggleBtn._boundToggle = true;
      toggleBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (this.disabled) return;
        const cur = document.getElementById('task-assignee-checklist');
        if (cur) cur.style.display = cur.style.display === 'block' ? 'none' : 'block';
      });
      document.addEventListener('click', function (e) {
        const cur = document.getElementById('task-assignee-checklist');
        const btn = document.getElementById('btnTaskAssigneesToggle');
        if (cur && cur.style.display === 'block' && !cur.contains(e.target) && (!btn || !btn.contains(e.target))) {
          cur.style.display = 'none';
        }
      });
    }
    syncModalAssigneeSummary();
  }

  function toggleReminderCustomUI(selVal) {
    const daysWrap = document.getElementById('task-reminder-custom-days-wrap');
    const dtWrap = document.getElementById('task-reminder-custom-dt-wrap');
    const snoozePanel = document.getElementById('task-reminder-snooze-panel');
    if (daysWrap) daysWrap.style.display = selVal === '__custom_days__' ? 'flex' : 'none';
    if (dtWrap) dtWrap.style.display = selVal === '__custom_datetime__' ? 'block' : 'none';
    if (snoozePanel) snoozePanel.style.display = (selVal && selVal !== 'None') ? 'block' : 'none';
  }

  function addReminderDayChipIfMissing(label, checked) {
    const chipsWrap = document.getElementById('task-reminder-days-chips');
    if (!chipsWrap || !label) return;
    const norm = label.trim();
    const existing = Array.from(chipsWrap.querySelectorAll('.chk-rem-day')).find(c => c.value.toLowerCase() === norm.toLowerCase());
    if (existing) {
      if (checked !== undefined) existing.checked = !!checked;
      return;
    }
    const lbl = document.createElement('label');
    lbl.className = 'rem-day-chip';
    lbl.style.cssText = 'display:inline-flex; align-items:center; gap:5px; padding:4px 8px; border-radius:999px; border:1px solid var(--border); background:var(--surface); font-size:11px; font-weight:600; cursor:pointer;';
    lbl.innerHTML = `<input type="checkbox" class="chk-rem-day" value="${escapeHtml(norm)}" ${checked ? 'checked' : ''} style="accent-color:var(--primary);" /> ${escapeHtml(norm)}`;
    chipsWrap.appendChild(lbl);
  }

  function syncReminderInputsFromValue(remVal) {
    const selRem = document.getElementById('selTaskReminder');
    const inpDays = document.getElementById('inpTaskReminderDays');
    const inpAt = document.getElementById('inpTaskReminderAt');
    const selSnooze = document.getElementById('selTaskReminderSnooze');
    if (!selRem) return;

    const fullVal = (remVal || 'None').trim();
    const pipeParts = fullVal.split('|').map(s => s.trim());
    const mainVal = pipeParts[0] || 'None';
    const snoozePart = pipeParts.find(p => /^Snooze:\s*/i.test(p)) || '';
    if (selSnooze) {
      selSnooze.value = snoozePart ? snoozePart.replace(/^Snooze:\s*/i, '').trim() : '';
    }

    document.querySelectorAll('#task-reminder-days-chips .chk-rem-day').forEach(c => { c.checked = false; });

    if (!mainVal || mainVal === 'None') {
      selRem.value = 'None';
      toggleReminderCustomUI('None');
      return;
    }

    const parts = mainVal.split(',').map(s => s.trim()).filter(Boolean);
    const first = parts[0] || 'None';
    const presets = ['None', 'Due Today', 'Tomorrow', '1 day before', '2 days before', '3 days before', '7 days before'];

    if (presets.includes(first)) {
      selRem.value = first;
      toggleReminderCustomUI(first);
    } else if (/^(\d+)\s*days?\s*before/i.test(first)) {
      const m = first.match(/^(\d+)\s*days?\s*before/i);
      selRem.value = '__custom_days__';
      if (inpDays) inpDays.value = Math.max(1, parseInt(m[1], 10) || 1);
      toggleReminderCustomUI('__custom_days__');
    } else if (/^(?:At|Snoozed\s+until)\s+(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2}))?/i.test(first)) {
      const m = first.match(/^(?:At|Snoozed\s+until)\s+(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2}))?/i);
      selRem.value = '__custom_datetime__';
      if (inpAt) inpAt.value = m[1] + 'T' + (m[2] || '09:00');
      toggleReminderCustomUI('__custom_datetime__');
    } else {
      selRem.value = 'Due Today';
      toggleReminderCustomUI('Due Today');
    }

    parts.forEach(p => {
      if (p === 'Due Today' || /^\d+\s*days?\s*before/i.test(p)) {
        addReminderDayChipIfMissing(p, true);
      }
    });
  }

  function readReminderInputValue() {
    const selRem = document.getElementById('selTaskReminder');
    if (!selRem || selRem.value === 'None') return 'None';

    let primary = selRem.value;
    if (selRem.value === '__custom_days__') {
      const inpDays = document.getElementById('inpTaskReminderDays');
      const n = Math.max(1, Math.min(365, parseInt(inpDays ? inpDays.value : '3', 10) || 3));
      primary = n === 1 ? '1 day before' : `${n} days before`;
    } else if (selRem.value === '__custom_datetime__') {
      const inpAt = document.getElementById('inpTaskReminderAt');
      const raw = inpAt ? inpAt.value.trim() : '';
      primary = raw ? ('At ' + raw.replace('T', ' ')) : '';
    }

    const checkedDays = Array.from(document.querySelectorAll('#task-reminder-days-chips .chk-rem-day'))
      .filter(c => c.checked)
      .map(c => c.value.trim())
      .filter(Boolean);

    const parts = [];
    const seen = new Set();
    const addPart = v => {
      if (!v || v === 'None') return;
      const k = v.toLowerCase();
      if (!seen.has(k)) { seen.add(k); parts.push(v); }
    };
    if (primary && (selRem.value === 'Tomorrow' || selRem.value === '__custom_datetime__' || checkedDays.length === 0)) {
      addPart(primary);
    }
    checkedDays.forEach(addPart);

    if (parts.length === 0) return 'None';

    const selSnooze = document.getElementById('selTaskReminderSnooze');
    const snoozeVal = selSnooze ? selSnooze.value.trim() : '';
    return snoozeVal ? `${parts.join(', ')} | Snooze: ${snoozeVal}` : parts.join(', ');
  }

  function showFloatingReminderCard(t) {
    if (!t || !t.id) return;
    const existing = document.getElementById('verde-floating-reminder');
    if (existing) existing.remove();
    const card = document.createElement('div');
    card.id = 'verde-floating-reminder';
    card.style.cssText = 'position:fixed; bottom:20px; right:20px; z-index:2500; width:min(360px, calc(100vw - 32px)); background:var(--surface); border:1.5px solid var(--primary); border-radius:14px; box-shadow:var(--shadow-xl); padding:14px 16px; display:flex; flex-direction:column; gap:10px;';
    card.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
        <div>
          <div style="font-size:11px; font-weight:800; color:var(--primary); text-transform:uppercase;">Task Reminder</div>
          <div style="font-size:13.5px; font-weight:700; color:var(--text-1); margin-top:2px;">${escapeHtml(t.title)}</div>
          <div style="font-size:11.5px; color:var(--text-3); margin-top:2px;">${escapeHtml(t.reminder || '')}${t.dueDate ? ' &bull; Due ' + escapeHtml(t.dueDate) : ''}</div>
        </div>
        <button type="button" id="btn-rem-dismiss" class="btn btn-ghost btn-sm" style="padding:2px 6px; font-size:12px;">✕</button>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
        <button type="button" class="btn btn-sm btn-ghost btn-float-snooze" data-snooze="15" style="font-size:11px; padding:4px 9px; border:1px solid var(--border);">Snooze 15m</button>
        <button type="button" class="btn btn-sm btn-ghost btn-float-snooze" data-snooze="60" style="font-size:11px; padding:4px 9px; border:1px solid var(--border);">Snooze 1h</button>
        <button type="button" class="btn btn-sm btn-ghost btn-float-snooze" data-snooze="tomorrow9am" style="font-size:11px; padding:4px 9px; border:1px solid var(--border);">Tomorrow</button>
        <button type="button" id="btn-rem-open" class="btn btn-sm btn-primary" style="font-size:11px; padding:4px 10px; margin-left:auto;">Open</button>
      </div>
    `;
    document.body.appendChild(card);

    document.getElementById('btn-rem-dismiss').onclick = () => card.remove();
    document.getElementById('btn-rem-open').onclick = () => {
      card.remove();
      openTaskDrawer(t.id);
    };
    card.querySelectorAll('.btn-float-snooze').forEach(btn => {
      btn.addEventListener('click', function () {
        const mode = this.getAttribute('data-snooze');
        card.remove();
        if (window.VerdeServices && window.VerdeServices.Tasks && window.VerdeServices.Tasks.snoozeTaskReminder) {
          window.VerdeServices.Tasks.snoozeTaskReminder(t.id, mode).then(function (u) {
            if (window.VerdeToast) window.VerdeToast.success(u && u.reminder ? u.reminder : 'Snoozed');
            renderTasks();
          });
        }
      });
    });
  }

  function closeCreateModal() {
    const checklist = document.getElementById('task-assignee-checklist');
    if (checklist) checklist.style.display = 'none';
    editingTaskId = null;
    window._currentEditingTaskId = null;
    const inpEditId = document.getElementById('task-edit-id');
    if (inpEditId) inpEditId.value = '';
    const modal = document.getElementById('create-task-modal');
    if (modal) modal.style.display = 'none';
  }

  function saveTask(e) {
    if (e && e.preventDefault) e.preventDefault();

    const inpEditId = document.getElementById('task-edit-id');
    const domEditId = inpEditId ? inpEditId.value.trim() : '';
    const targetId = domEditId || window._currentEditingTaskId || editingTaskId;

    if (targetId && window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    if (!targetId && window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_create')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    const deps = modalSelectedDependencies.slice();

    const selectedAssignees = getSelectedModalAssignees();
    const firstAssignee = selectedAssignees.length > 0 ? selectedAssignees[0] : { id: 'Unassigned', name: 'Unassigned' };

    const selProj = document.getElementById('selTaskProject');
    const selProjOpt = selProj && selProj.options[selProj.selectedIndex];
    const projName = selProjOpt && selProj.value ? (selProjOpt.text.replace(/\s*\([^)]*\)$/, '').trim() || selProjOpt.text) : '';

    const selRecVal = document.getElementById('selTaskRecurrence') ? document.getElementById('selTaskRecurrence').value : 'None';
    let taskDueDate = document.getElementById('inpTaskDate') ? document.getElementById('inpTaskDate').value : '';
    if (!taskDueDate && selRecVal === 'Daily') {
      taskDueDate = new Date().toISOString().split('T')[0];
    }

    const selFldEl = document.getElementById('selTaskField');
    const inpFldEl = document.getElementById('inpTaskField');
    let taskFieldVal = '';
    if (selFldEl) {
      taskFieldVal = selFldEl.value === '__custom__'
        ? (inpFldEl ? inpFldEl.value.trim() : '')
        : selFldEl.value.trim();
    }
    const selSubFldEl = document.getElementById('selTaskSubField');
    const inpSubFldEl = document.getElementById('inpTaskSubField');
    let taskSubFieldVal = '';
    if (taskFieldVal && selSubFldEl) {
      if (selSubFldEl.value === '__custom__') {
        taskSubFieldVal = inpSubFldEl ? inpSubFldEl.value.trim() : '';
      } else {
        taskSubFieldVal = selSubFldEl.value.trim();
      }
    }
    if (taskFieldVal) {
      saveCustomTaskFieldMeta(taskFieldVal, taskSubFieldVal);
    }

    const data = {
      title: document.getElementById('inpTaskTitle').value.trim(),
      description: document.getElementById('inpTaskDesc').value.trim(),
      projectId: selProj ? selProj.value : '',
      project: projName,
      assigneeId: firstAssignee.id,
      assignee: firstAssignee.name,
      status: document.getElementById('selTaskStatus').value,
      priority: document.getElementById('selTaskPriority').value,
      dueDate: taskDueDate,
      estimatedHours: parseFloat(document.getElementById('inpTaskHours').value) || 0,
      dependencies: deps,
      recurrence: selRecVal,
      reminder: readReminderInputValue(),
      taskField: taskFieldVal,
      taskSubField: taskSubFieldVal
    };

    if (!data.title) {
      if (window.VerdeToast) window.VerdeToast.error("Task title is required");
      return;
    }

    const saveBtn = document.getElementById('btn-save-task');
    if (saveBtn) {
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
    }

    function reEnableSaveBtn() {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Task';
      }
    }

    if (targetId) {
      const extraAssignees = selectedAssignees.slice(1);
      window.VerdeServices.Tasks.updateTask(targetId, data).then(function (res) {
        if (extraAssignees.length === 0) return res;
        return Promise.all(extraAssignees.map(function (a, idx) {
          const cloneData = Object.assign({}, data, {
            id: 'TSK-' + Math.floor(1000 + Math.random() * 9000) + '-' + (idx + 1),
            assigneeId: a.id,
            assignee: a.name
          });
          return window.VerdeServices.Tasks.createTask(cloneData);
        }));
      }).then(function () {
        reEnableSaveBtn();
        closeCreateModal();
        if (window.VerdeToast) {
          window.VerdeToast.success(extraAssignees.length > 0
            ? `Task updated and assigned individually to ${selectedAssignees.length} members`
            : "Task updated");
        }
        renderTasks();
        if (data.projectId) updateProjectProgressFromTasks(data.projectId);
        if (window.syncDashboardWithTasks) window.syncDashboardWithTasks();

        // If drawer is open for this task, refresh it
        const drawer = document.getElementById('task-drawer');
        if (drawer && drawer.style.transform === 'translateX(0px)' && document.getElementById('task-drawer-content').getAttribute('data-active-id') === targetId) {
          openTaskDrawer(targetId);
        }
      }).catch(function (err) {
        reEnableSaveBtn();
        if (window.VerdeToast) window.VerdeToast.error(err.message || 'Error updating task.');
      });
    } else {
      const assignTargets = selectedAssignees.length > 0 ? selectedAssignees : [{ id: 'Unassigned', name: 'Unassigned' }];
      Promise.all(assignTargets.map(function (a, idx) {
        const taskPayload = Object.assign({}, data, {
          id: assignTargets.length > 1 ? ('TSK-' + Math.floor(1000 + Math.random() * 9000) + (idx > 0 ? '-' + idx : '')) : undefined,
          assigneeId: a.id,
          assignee: a.name
        });
        return window.VerdeServices.Tasks.createTask(taskPayload);
      })).then(function () {
        reEnableSaveBtn();
        closeCreateModal();
        if (window.VerdeToast) {
          window.VerdeToast.success(assignTargets.length > 1
            ? `Task created individually for ${assignTargets.length} members`
            : "Task created");
        }
        renderTasks();
        if (data.projectId) updateProjectProgressFromTasks(data.projectId);
        if (window.syncDashboardWithTasks) window.syncDashboardWithTasks();
      }).catch(function (err) {
        reEnableSaveBtn();
        if (window.VerdeToast) window.VerdeToast.error(err.message || 'Error creating task.');
      });
    }
  }


  // ── DRAWER STATE ──
  let currentDrawerTask = null;
  let currentDrawerTab = 'Overview';

  window.switchDrawerTab = function (tabName) {
    currentDrawerTab = tabName;
    document.querySelectorAll('.drawer-tab').forEach(t => t.classList.remove('active'));
    const activeEl = document.querySelector(`.drawer-tab[data-tab="${tabName}"]`);
    if (activeEl) activeEl.classList.add('active');
    renderCurrentDrawerTab();
  };

  function renderCurrentDrawerTab() {
    if (!currentDrawerTask) return;
    const t = currentDrawerTask;
    const container = document.getElementById('task-drawer-tab-content');
    if (!container) return;

    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('tasks_edit');
    const myEmpId = resolveCurrentUserEmpId();

    if (currentDrawerTab === 'Overview') {
      const assignee = getAssigneeInfo(t.assigneeId || t.assignee, t);
      const fInfo = getTaskFieldInfo(t);
      container.innerHTML = `
        <div style="display:flex; flex-wrap:wrap; gap:14px 24px; margin-bottom:20px; padding-bottom:20px; border-bottom:1px solid var(--border);">
          <div>
            <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:8px;">Assigned Person</div>
            <div style="display:flex; align-items:center; gap:8px;">
              <div style="background:${assignee.avatarUrl ? 'transparent' : assignee.color}; width:24px; height:24px; border-radius:50%; color:#fff; display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:800; overflow:hidden;">${(window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(assignee.avatarUrl, assignee.initials) : assignee.initials}</div>
              <span style="font-size:13px; font-weight:700; color:var(--text-1);">${assignee.name}</span>
            </div>
          </div>
          <div>
            <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:8px;">Due Date</div>
            <div style="font-size:13px; font-weight:600; color:var(--text-1);">${t.dueDate || 'N/A'}</div>
          </div>
          <div>
            <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:8px;">Est. Hours</div>
            <div style="font-size:13px; font-weight:600; color:var(--text-1);">${t.estimatedHours || '0'}h</div>
          </div>
        </div>
        ${(fInfo.field || fInfo.subField) ? `
        <div style="display:flex; flex-wrap:wrap; gap:14px 24px; margin-bottom:20px; padding-bottom:20px; border-bottom:1px solid var(--border);">
          <div>
            <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:8px;">Task Field</div>
            <span class="badge badge-primary">${escapeHtml(fInfo.field || 'General')}</span>
          </div>
          ${fInfo.subField ? `
          <div>
            <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:8px;">Focus / Scope</div>
            <div style="font-size:13px; font-weight:600; color:var(--text-1);">${escapeHtml(fInfo.subField)}</div>
          </div>` : ''}
        </div>` : ''}
        
        <div style="display:flex; flex-wrap:wrap; gap:14px 24px; margin-bottom:20px; padding-bottom:20px; border-bottom:1px solid var(--border);">
          <div>
            <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:8px;">Recurrence</div>
            <div style="font-size:13px; font-weight:600; color:var(--text-1);">${t.recurrence || 'None'}</div>
          </div>
          <div style="flex:1; min-width:190px;">
            <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:8px;">Reminder</div>
            <div style="font-size:13px; font-weight:600; color:var(--text-1); margin-bottom:8px;">${escapeHtml(t.reminder || 'None')}</div>
            ${(t.status !== 'Completed' && t.reminder && t.reminder !== 'None') ? `
            <div style="display:flex; flex-wrap:wrap; gap:5px; align-items:center;">
              <span style="font-size:10.5px; font-weight:700; color:var(--text-3);">Snooze:</span>
              <button type="button" class="btn btn-sm btn-ghost btn-drawer-snooze" data-snooze="15" style="font-size:10.5px; padding:2px 8px; border:1px solid var(--border); border-radius:999px;">15m</button>
              <button type="button" class="btn btn-sm btn-ghost btn-drawer-snooze" data-snooze="60" style="font-size:10.5px; padding:2px 8px; border:1px solid var(--border); border-radius:999px;">1h</button>
              <button type="button" class="btn btn-sm btn-ghost btn-drawer-snooze" data-snooze="180" style="font-size:10.5px; padding:2px 8px; border:1px solid var(--border); border-radius:999px;">3h</button>
              <button type="button" class="btn btn-sm btn-ghost btn-drawer-snooze" data-snooze="tomorrow9am" style="font-size:10.5px; padding:2px 8px; border:1px solid var(--border); border-radius:999px;">Tomorrow 9 AM</button>
              <button type="button" class="btn btn-sm btn-ghost btn-drawer-clear-rem" style="font-size:10.5px; padding:2px 8px; color:var(--danger); border:1px solid var(--border); border-radius:999px;">Turn Off</button>
            </div>` : ''}
          </div>
          <div>
            <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:8px;">Blocked By</div>
            <div style="font-size:13px; font-weight:600; color:var(--text-1);">${t.dependencies && t.dependencies.length > 0 ? t.dependencies.join(', ') : 'None'}</div>
          </div>
        </div>
        
        <div style="margin-bottom:24px;">
          <h4 style="font-size:14px; font-weight:800; color:var(--text-1); margin-bottom:8px;">Description</h4>
          <p style="font-size:14px; color:var(--text-2); line-height:1.6; white-space:pre-wrap;">${t.description ? escapeHtml(t.description) : 'No description provided.'}</p>
        </div>
        
        <div style="display:flex; flex-direction:column; gap:12px; margin-top:32px;">
          ${t.status !== 'Completed' ? `
            <button class="btn btn-primary" style="width:100%; background:var(--success); border-color:var(--success); color:#fff; font-weight:700;" id="btn-drawer-complete">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:6px;"><polyline points="20 6 9 17 4 12"></polyline></svg>Mark as Completed
            </button>
          ` : `
            <button class="btn btn-ghost" style="width:100%; border:1px solid var(--border); font-weight:700;" id="btn-drawer-reopen">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:6px;"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path></svg>Reopen to To Do
            </button>
          `}
          ${isAdmin ? `
          <div style="display:flex; gap:12px;">
            <button class="btn btn-ghost" style="flex:1; border:1px solid var(--border);" id="btn-drawer-edit">Edit Task</button>
            <button class="btn btn-ghost" style="flex:1; border:1px solid var(--border); color:var(--danger);" id="btn-drawer-delete">Delete Task</button>
          </div>
          ` : ''}
        </div>
      `;

      const btnDrawerComplete = document.getElementById('btn-drawer-complete');
      if (btnDrawerComplete) {
        btnDrawerComplete.addEventListener('click', function () {
          window.VerdeServices.Tasks.updateTask(t.id, { status: 'Completed' }).then(function () {
            if (window.VerdeToast) window.VerdeToast.success('Task marked as completed');
            openTaskDrawer(t.id);
            renderTasks();
            if (t.projectId) updateProjectProgressFromTasks(t.projectId);
            if (window.syncDashboardWithTasks) window.syncDashboardWithTasks();
          }).catch(function (err) {
            if (window.VerdeToast) window.VerdeToast.error(err.message || 'Error completing task');
          });
        });
      }

      const btnDrawerReopen = document.getElementById('btn-drawer-reopen');
      if (btnDrawerReopen) {
        btnDrawerReopen.addEventListener('click', function () {
          window.VerdeServices.Tasks.updateTask(t.id, { status: 'To Do' }).then(function () {
            if (window.VerdeToast) window.VerdeToast.success('Task reopened to To Do');
            openTaskDrawer(t.id);
            renderTasks();
            if (t.projectId) updateProjectProgressFromTasks(t.projectId);
            if (window.syncDashboardWithTasks) window.syncDashboardWithTasks();
          }).catch(function (err) {
            if (window.VerdeToast) window.VerdeToast.error(err.message || 'Error reopening task');
          });
        });
      }

      container.querySelectorAll('.btn-drawer-snooze').forEach(btn => {
        btn.addEventListener('click', function () {
          const val = this.getAttribute('data-snooze');
          if (window.VerdeServices && window.VerdeServices.Tasks && typeof window.VerdeServices.Tasks.snoozeTaskReminder === 'function') {
            window.VerdeServices.Tasks.snoozeTaskReminder(t.id, val).then(function (updated) {
              if (window.VerdeToast) window.VerdeToast.success(updated && updated.reminder ? updated.reminder : 'Reminder snoozed');
              openTaskDrawer(t.id);
              renderTasks();
            });
          }
        });
      });
      const btnClearRem = container.querySelector('.btn-drawer-clear-rem');
      if (btnClearRem) {
        btnClearRem.addEventListener('click', function () {
          window.VerdeServices.Tasks.updateTask(t.id, { reminder: 'None' }).then(function () {
            if (window.VerdeToast) window.VerdeToast.info('Reminder cleared');
            openTaskDrawer(t.id);
            renderTasks();
          });
        });
      }

      if (isAdmin) {
        var btnDrawerEdit = document.getElementById('btn-drawer-edit');
        if (btnDrawerEdit) {
          btnDrawerEdit.onclick = function () { (window.verdeTasksOpenModal || openCreateModal)(t.id); };
        }
        var btnDrawerDel = document.getElementById('btn-drawer-delete');
        if (btnDrawerDel) {
          btnDrawerDel.onclick = function () {
            if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('tasks_delete')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
            if (confirm('Are you sure you want to delete this task?')) {
              window.VerdeServices.Tasks.deleteTask(t.id, false).then(function () {
                closeTaskDrawer();
                if (window.VerdeToast) window.VerdeToast.success('Task deleted');
                renderTasks();
                if (t.projectId) updateProjectProgressFromTasks(t.projectId);
                if (window.syncDashboardWithTasks) window.syncDashboardWithTasks();
              });
            }
          };
        }
      }
    } else if (currentDrawerTab === 'Subtasks') {
      const subtasks = t.subtasks || [];
      const completed = subtasks.filter(s => s.completed).length;
      const total = subtasks.length;
      const prog = total > 0 ? Math.round((completed / total) * 100) : 0;

      let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
          <h4 style="font-size:14px; font-weight:800; color:var(--text-1);">Subtasks (${completed}/${total})</h4>
          <span style="font-size:12px; font-weight:700; color:var(--primary);">${prog}%</span>
        </div>
        <div style="height:6px; background:var(--bg-2); border-radius:3px; margin-bottom:24px; overflow:hidden;">
          <div style="height:100%; width:${prog}%; background:var(--primary); transition:width 0.3s ease;"></div>
        </div>
      `;

      html += '<div style="display:flex; flex-direction:column; gap:12px; margin-bottom:24px;">';
      subtasks.forEach(s => {
        html += `
          <div style="display:flex; align-items:center; gap:12px; padding:12px; border:1px solid var(--border); border-radius:8px; background:var(--surface);">
            <input type="checkbox" class="subtask-checkbox" data-id="${s.id}" ${s.completed ? 'checked' : ''} style="width:16px; height:16px; accent-color:var(--primary); cursor:pointer;">
            <div style="flex:1; font-size:14px; font-weight:600; color:var(--text-1); ${s.completed ? 'text-decoration:line-through; color:var(--text-3);' : ''}">${escapeHtml(s.title)}</div>
            <button class="btn btn-ghost btn-delete-subtask" data-id="${s.id}" style="padding:4px; color:var(--danger);"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg></button>
          </div>
        `;
      });
      if (subtasks.length === 0) {
        html += '<div style="color:var(--text-3); font-size:13px; text-align:center; padding:16px;">No subtasks added yet.</div>';
      }
      html += '</div>';

      html += `
        <div style="display:flex; gap:8px;">
          <input type="text" id="inpNewSubtask" class="form-input" placeholder="Add new subtask..." style="flex:1; border:1px solid var(--border); border-radius:8px; padding:8px 12px; outline:none;" />
          <button class="btn btn-primary" id="btn-add-subtask">Add</button>
        </div>
      `;
      container.innerHTML = html;

      // Events
      document.querySelectorAll('.subtask-checkbox').forEach(cb => {
        cb.addEventListener('change', function () {
          if (!isAdmin && t.assigneeId !== myEmpId) {
            this.checked = !this.checked;
            if (window.VerdeToast) window.VerdeToast.error('Access Denied');
            return;
          }
          const sid = this.getAttribute('data-id');
          const isDone = this.checked;
          window.VerdeServices.Tasks.toggleSubtask(t.id, sid, isDone).then(nt => refreshDrawerTask(nt));
        });
      });
      document.querySelectorAll('.btn-delete-subtask').forEach(btn => {
        btn.addEventListener('click', function () {
          if (!isAdmin && t.assigneeId !== myEmpId) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
          const sid = this.getAttribute('data-id');
          if (confirm('Delete subtask?')) {
            window.VerdeServices.Tasks.deleteSubtask(t.id, sid).then(nt => refreshDrawerTask(nt));
          }
        });
      });
      document.getElementById('btn-add-subtask').addEventListener('click', function () {
        if (!isAdmin && t.assigneeId !== myEmpId) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
        const val = document.getElementById('inpNewSubtask').value.trim();
        if (val) window.VerdeServices.Tasks.addSubtask(t.id, val).then(nt => refreshDrawerTask(nt));
      });
      document.getElementById('inpNewSubtask').addEventListener('keypress', function (e) {
        if (e.key === 'Enter') document.getElementById('btn-add-subtask').click();
      });

    } else if (currentDrawerTab === 'Comments') {
      const comments = t.comments || [];
      let html = '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px; max-height:400px; overflow-y:auto; padding-right:8px;">';

      comments.forEach(c => {
        const cAv = getAvatar(c.authorId);
        const cDt = new Date(c.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        html += `
          <div style="display:flex; gap:12px;">
            <div style="width:28px; height:28px; border-radius:50%; background:${cAv.color}; display:flex; align-items:center; justify-content:center; color:#fff; font-size:10px; font-weight:800; flex-shrink:0;">${cAv.initials}</div>
            <div style="background:var(--bg-2); padding:12px 16px; border-radius:0 12px 12px 12px; flex:1; position:relative;">
              <div style="font-size:12px; font-weight:700; color:var(--text-1); margin-bottom:4px;">${escapeHtml(c.authorId)} <span style="color:var(--text-3); font-weight:400; margin-left:8px;">${cDt}</span></div>
              <div style="font-size:13px; color:var(--text-2); line-height:1.5;">${escapeHtml(c.text)}</div>
              <button class="btn-delete-comment" data-id="${c.id}" style="position:absolute; top:12px; right:12px; background:none; border:none; color:var(--danger); cursor:pointer; opacity:0.5; padding:0;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg></button>
            </div>
          </div>
        `;
      });
      if (comments.length === 0) html += '<div style="color:var(--text-3); font-size:13px; text-align:center; padding:16px;">No comments yet.</div>';
      html += '</div>';

      html += `
        <div style="display:flex; gap:8px;">
          <textarea id="inpNewComment" class="form-input" placeholder="Write a comment..." rows="2" style="flex:1; border:1px solid var(--border); border-radius:8px; padding:8px 12px; outline:none; resize:none;"></textarea>
          <button class="btn btn-primary" id="btn-add-comment" style="align-self:flex-end;">Send</button>
        </div>
      `;
      container.innerHTML = html;

      document.querySelectorAll('.btn-delete-comment').forEach(btn => {
        btn.addEventListener('click', function () {
          const cid = this.getAttribute('data-id');
          if (confirm('Delete comment?')) {
            window.VerdeServices.Tasks.deleteComment(t.id, cid).then(nt => refreshDrawerTask(nt));
          }
        });
      });
      document.getElementById('btn-add-comment').addEventListener('click', function () {
        const val = document.getElementById('inpNewComment').value.trim();
        // Resolve current user for comment authorship
        const sessionUser = window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function' ? window.VERDE_SESSION.getUser() : null;
        const authorName = (sessionUser && (sessionUser.name || sessionUser.displayName)) || 'Team';
        if (val) window.VerdeServices.Tasks.addComment(t.id, authorName, val).then(nt => refreshDrawerTask(nt));
      });

    } else if (currentDrawerTab === 'Attachments') {
      const att = t.attachments || [];
      let html = '<div style="display:flex; flex-direction:column; gap:12px; margin-bottom:24px;">';
      att.forEach(a => {
        const aDt = new Date(a.createdAt).toLocaleString([], { month: 'short', day: 'numeric' });
        html += `
          <div style="display:flex; align-items:center; gap:12px; padding:12px; border:1px solid var(--border); border-radius:8px; background:var(--surface);">
            <div style="width:32px; height:32px; border-radius:4px; background:var(--primary-10); color:var(--primary); display:flex; align-items:center; justify-content:center;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>
            </div>
            <div style="flex:1;">
              <div style="font-size:13px; font-weight:700; color:var(--text-1);">${a.name}</div>
              <div style="font-size:11px; color:var(--text-3);">${a.size} &bull; ${aDt}</div>
            </div>
            <button class="btn btn-ghost btn-delete-att" data-id="${a.id}" style="padding:4px; color:var(--danger);"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
          </div>
        `;
      });
      if (att.length === 0) html += '<div style="color:var(--text-3); font-size:13px; text-align:center; padding:16px;">No attachments.</div>';
      html += '</div>';

      container.innerHTML = html;

      document.querySelectorAll('.btn-delete-att').forEach(btn => {
        btn.addEventListener('click', function () {
          if (!isAdmin) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
          const aid = this.getAttribute('data-id');
          if (confirm('Delete attachment?')) {
            window.VerdeServices.Tasks.deleteAttachment(t.id, aid).then(nt => refreshDrawerTask(nt));
          }
        });
      });

    } else if (currentDrawerTab === 'Activity') {
      let timelineHtml = '<div style="display:flex; flex-direction:column; gap:20px;">';
      if (t.timeline && t.timeline.length > 0) {
        t.timeline.forEach(a => {
          const dt = new Date(a.date).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
          timelineHtml += `
            <div style="display:flex; gap:12px;">
              <div style="width:28px; height:28px; border-radius:50%; background:var(--bg-2); border:1px solid var(--border); display:flex; align-items:center; justify-content:center; color:var(--text-2); font-size:12px; flex-shrink:0;">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>
              </div>
              <div>
                <div style="font-size:13px; font-weight:700; color:var(--text-1); margin-bottom:2px;">${a.action}</div>
                <div style="font-size:13px; color:var(--text-2);">${a.details}</div>
                <div style="font-size:11px; color:var(--text-3); margin-top:4px;">${dt} &bull; ${a.user || 'System'}</div>
              </div>
            </div>
          `;
        });
      } else {
        timelineHtml += '<div style="color:var(--text-3); font-size:13px; text-align:center; padding:16px;">No activity logged.</div>';
      }
      timelineHtml += '</div>';
      container.innerHTML = timelineHtml;
    }
  }

  function refreshDrawerTask(newTask) {
    currentDrawerTask = newTask;

    // Update header dynamically
    const headerTitle = document.getElementById('task-drawer-title');
    const headerStatus = document.getElementById('task-drawer-status');
    const headerProject = document.getElementById('task-drawer-project');
    if (headerTitle) headerTitle.textContent = newTask.title;
    if (headerStatus) headerStatus.innerHTML = `${getPriorityBadge(newTask.priority)} ${getStatusBadge(newTask.status)}`;
    if (headerProject) headerProject.textContent = `Project: ${newTask.projectId ? getProjectName(newTask.projectId) : 'None'}`;

    // Update underlying table/board implicitly
    renderTasks();
    if (newTask.projectId) updateProjectProgressFromTasks(newTask.projectId);

    renderCurrentDrawerTab();
  }

  function openTaskDrawer(taskId) {
    if (!window.VerdeServices || !window.VerdeServices.Tasks) return;

    window.VerdeServices.Tasks.getTaskById(taskId).then(function (t) {
      if (!t) return;
      if (!canViewAllTasks() && !isTaskAssignedToCurrentUser(t)) {
        if (window.VerdeToast) window.VerdeToast.error('Access Denied: You can only view tasks assigned to you.');
        return;
      }
      currentDrawerTask = t;
      currentDrawerTab = 'Overview'; // Reset on open

      const drawer = document.getElementById('task-drawer');
      const content = document.getElementById('task-drawer-content');
      content.setAttribute('data-active-id', taskId);

      const tabsHtml = `
        <div style="margin-bottom:24px;">
          <div id="task-drawer-status">${getPriorityBadge(t.priority)} ${getStatusBadge(t.status)}</div>
          <h2 id="task-drawer-title" style="font-size:24px; font-weight:800; color:var(--text-1); margin-top:12px;">${escapeHtml(t.title)}</h2>
          <div id="task-drawer-project" style="color:var(--primary); font-weight:600; font-size:14px; margin-top:4px;">Project: ${t.projectId ? escapeHtml(getProjectName(t.projectId)) : 'None'}</div>
        </div>
        
        <div style="display:flex; overflow-x:auto; border-bottom:1px solid var(--border); margin-bottom:24px; scrollbar-width:none;">
          <div class="drawer-tab active" data-tab="Overview" onclick="switchDrawerTab('Overview')">Overview</div>
          <div class="drawer-tab" data-tab="Subtasks" onclick="switchDrawerTab('Subtasks')">Subtasks</div>
          <div class="drawer-tab" data-tab="Comments" onclick="switchDrawerTab('Comments')">Comments</div>
          <div class="drawer-tab" data-tab="Attachments" onclick="switchDrawerTab('Attachments')">Attachments</div>
          <div class="drawer-tab" data-tab="Activity" onclick="switchDrawerTab('Activity')">Activity</div>
        </div>
        
        <div id="task-drawer-tab-content"></div>
      `;

      content.innerHTML = tabsHtml;

      drawer.style.display = 'block';
      setTimeout(() => { drawer.style.transform = 'translateX(0px)'; }, 10);

      renderCurrentDrawerTab();
    });
  }

  function clearTaskDeepLinkParam() {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('taskId') || url.searchParams.has('id')) {
        url.searchParams.delete('taskId');
        url.searchParams.delete('id');
        window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
      }
    } catch (e) { }
  }

  function closeTaskDrawer() {
    clearTaskDeepLinkParam();
    const drawer = document.getElementById('task-drawer');
    if (drawer) {
      drawer.style.transform = 'translateX(100%)';
      setTimeout(() => {
        drawer.style.display = 'none';
      }, 300);
    }
  }

  window.openTaskDrawer = openTaskDrawer;
  window.closeTaskDrawer = closeTaskDrawer;
  window.verdeTasksSaveTask = saveTask;
  window.verdeTasksOpenModal = openCreateModal;
  window.verdeTasksCloseModal = closeCreateModal;

  // ── INITIALIZATION ──
  function initTasksWorkspace() {
    if (window.VerdeServices && window.VerdeServices.Identity) {
      window.VerdeServices.Identity.resolveUsers().then(members => { teamMembers = members || []; });
    }

    // ── EVENT DELEGATION FOR TASKS MODULE ──
    if (!window._verdeTasksEventsBound) {
      document.addEventListener('click', function (e) {

        if (e.target.closest('#btn-create-task') || e.target.closest('#btn-create-task-empty')) {
          e.preventDefault();
          if (typeof window.verdeTasksOpenModal === 'function') {
            window.verdeTasksOpenModal(null);
          } else {
            openCreateModal(null);
          }
          return;
        }

        if (e.target.closest('#btn-cancel-task')) {
          e.preventDefault();
          if (typeof window.verdeTasksCloseModal === 'function') {
            window.verdeTasksCloseModal();
          } else {
            closeCreateModal();
          }
          return;
        }

        if (e.target.closest('#btn-save-task')) {
          e.preventDefault();
          if (typeof window.verdeTasksSaveTask === 'function') {
            window.verdeTasksSaveTask(e);
          } else {
            saveTask(e);
          }
          return;
        }

        if (e.target.closest('#btn-close-task-drawer')) {
          e.preventDefault();
          closeTaskDrawer();
          return;
        }

        if (e.target.closest('#btn-filter-tasks')) {
          e.preventDefault();
          const filters = ['All', 'Backlog', 'To Do', 'In Progress', 'Review', 'Completed', 'Archived', 'Critical', 'High', 'Medium', 'Low'];
          let idx = filters.indexOf(currentFilter);
          idx = (idx + 1) % filters.length;
          currentFilter = filters[idx];
          if (window.VerdeToast) window.VerdeToast.success('Filter: ' + currentFilter);
          renderTasks();
          return;
        }

        if (e.target.closest('#btn-sort-tasks')) {
          e.preventDefault();
          const sorts = ['Daily', 'Weekly', 'Monthly', 'Yearly', 'Deadline', 'Priority', 'Newest', 'Oldest', 'Alphabetically'];
          let idx = sorts.indexOf(currentSort);
          idx = (idx + 1) % sorts.length;
          currentSort = sorts[idx];
          if (window.VerdeToast) window.VerdeToast.success('Sort: ' + currentSort);
          renderTasks();
          return;
        }

      });
      window._verdeTasksEventsBound = true;
    }

    const selTaskFieldEl = document.getElementById('selTaskField');
    const inpTaskFieldEl = document.getElementById('inpTaskField');
    if (selTaskFieldEl && !selTaskFieldEl._boundFieldChange) {
      selTaskFieldEl._boundFieldChange = true;
      selTaskFieldEl.addEventListener('change', function () {
        if (this.value === '__custom__') {
          if (inpTaskFieldEl) {
            inpTaskFieldEl.style.display = 'block';
            inpTaskFieldEl.focus();
            populateTaskSubFieldOptions(inpTaskFieldEl.value.trim() || 'Other', '');
          }
        } else {
          if (inpTaskFieldEl) {
            inpTaskFieldEl.style.display = 'none';
            inpTaskFieldEl.value = '';
          }
          populateTaskSubFieldOptions(this.value, '');
        }
      });
    }
    if (inpTaskFieldEl && !inpTaskFieldEl._boundCustomInput) {
      inpTaskFieldEl._boundCustomInput = true;
      inpTaskFieldEl.addEventListener('input', function () {
        if (selTaskFieldEl && selTaskFieldEl.value === '__custom__') {
          const curSub = document.getElementById('inpTaskSubField') ? document.getElementById('inpTaskSubField').value : '';
          populateTaskSubFieldOptions(this.value.trim() || 'Other', curSub);
        }
      });
    }
    const selTaskSubFieldEl = document.getElementById('selTaskSubField');
    if (selTaskSubFieldEl && !selTaskSubFieldEl._boundSubChange) {
      selTaskSubFieldEl._boundSubChange = true;
      selTaskSubFieldEl.addEventListener('change', function () {
        const inpSub = document.getElementById('inpTaskSubField');
        if (!inpSub) return;
        if (this.value === '__custom__') {
          inpSub.style.display = 'block';
          inpSub.focus();
        } else {
          inpSub.style.display = 'none';
          inpSub.value = '';
        }
      });
    }

    const selTaskRemEl = document.getElementById('selTaskReminder');
    if (selTaskRemEl && !selTaskRemEl._boundRemChange) {
      selTaskRemEl._boundRemChange = true;
      selTaskRemEl.addEventListener('change', function () {
        toggleReminderCustomUI(this.value);
        if (this.value && this.value !== 'None' && (this.value === 'Due Today' || /^\d+\s*days?\s*before/i.test(this.value))) {
          addReminderDayChipIfMissing(this.value, true);
        }
      });
    }
    const btnRemAddDay = document.getElementById('btnTaskReminderAddDay');
    const inpRemAddDay = document.getElementById('inpTaskReminderAddDay');
    if (btnRemAddDay && !btnRemAddDay._boundAddDay) {
      btnRemAddDay._boundAddDay = true;
      btnRemAddDay.addEventListener('click', function (e) {
        e.stopPropagation();
        const n = parseInt(inpRemAddDay ? inpRemAddDay.value : '', 10);
        if (!n || n < 1 || n > 365) return;
        const lbl = n === 1 ? '1 day before' : `${n} days before`;
        addReminderDayChipIfMissing(lbl, true);
        if (inpRemAddDay) inpRemAddDay.value = '';
      });
    }

    function closeAllTaskToolbarDropdowns(exceptId) {
      ['timeframe-dropdown-menu', 'sort-dropdown-menu', 'member-dropdown-menu', 'export-menu'].forEach(function (id) {
        if (id === exceptId) return;
        var el = document.getElementById(id);
        if (el) el.classList.remove('active');
      });
      ['board-deadline-menu', 'top-deadline-menu'].forEach(function (id) {
        if (id === exceptId) return;
        var el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
    }
    window._closeTaskToolbarDropdowns = closeAllTaskToolbarDropdowns;

    if (!window._verdeDeadlineDelegationBound) {
      window._verdeDeadlineDelegationBound = true;
      document.addEventListener('click', function (e) {
        const topToggle = e.target.closest('#btn-top-deadline-toggle');
        const boardToggle = e.target.closest('#btn-board-deadline-toggle');
        const optBtn = e.target.closest('.board-deadline-option');
        const menuBoard = document.getElementById('board-deadline-menu');
        const menuTop = document.getElementById('top-deadline-menu');
        const closeAll = window._closeTaskToolbarDropdowns || function () {};

        if (boardToggle && menuBoard) {
          e.stopPropagation();
          closeAll('board-deadline-menu');
          menuBoard.style.display = menuBoard.style.display === 'block' ? 'none' : 'block';
          return;
        }
        if (topToggle && menuTop) {
          e.stopPropagation();
          closeAll('top-deadline-menu');
          menuTop.style.display = menuTop.style.display === 'block' ? 'none' : 'block';
          return;
        }
        if (optBtn) {
          e.stopPropagation();
          currentBoardDeadlineFilter = optBtn.getAttribute('data-deadline') || 'All';
          closeAll();
          const lbl = optBtn.textContent.replace(/\s+/g, ' ').trim();
          syncDeadlineFilterButtons(lbl);
          if (window.VerdeToast) {
            window.VerdeToast.success(currentBoardDeadlineFilter === 'All' ? 'Showing all deadlines' : lbl);
          }
          renderTasks();
          return;
        }
        if (menuBoard && menuBoard.style.display === 'block' && !e.target.closest('#board-deadline-container')) {
          menuBoard.style.display = 'none';
        }
        if (menuTop && menuTop.style.display === 'block' && !e.target.closest('#top-deadline-container')) {
          menuTop.style.display = 'none';
        }
      });
    }

    // Timeframe Dropdown Menu Toggle & Selection
    const btnTimeframeToggle = document.getElementById('btn-timeframe-toggle');
    const timeframeDropdown = document.getElementById('timeframe-dropdown-menu');
    const btnSortToggle = document.getElementById('btn-sort-tasks-toggle');
    const sortDropdown = document.getElementById('sort-dropdown-menu');

    if (btnTimeframeToggle && timeframeDropdown) {
      btnTimeframeToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        closeAllTaskToolbarDropdowns('timeframe-dropdown-menu');
        timeframeDropdown.classList.toggle('active');
      });

      document.querySelectorAll('.timeframe-option').forEach(item => {
        item.addEventListener('click', function (e) {
          e.stopPropagation();
          currentTimeframe = this.getAttribute('data-timeframe') || 'All';
          timeframeDropdown.classList.remove('active');
          const fTime = document.getElementById('filter-timeframe');
          if (fTime) fTime.value = currentTimeframe;
          const tfLabels = { 'All': 'All Time', 'Daily': 'Daily', 'Weekly': 'This week', 'Monthly': 'This month', 'Yearly': 'This year' };
          if (window.VerdeToast) {
            window.VerdeToast.success(tfLabels[currentTimeframe] || currentTimeframe);
          }
          renderTasks();
        });
      });

      document.addEventListener('click', function (e) {
        if (!e.target.closest('#timeframe-menu-container')) {
          timeframeDropdown.classList.remove('active');
        }
      });
    }

    // Fallback: Timeframe selector buttons (All, Daily, Weekly, Monthly, Yearly)
    document.querySelectorAll('.btn-timeframe').forEach(btn => {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        currentTimeframe = this.getAttribute('data-timeframe') || 'All';
        const fTime = document.getElementById('filter-timeframe');
        if (fTime) fTime.value = currentTimeframe;
        const tfLabels = { 'All': 'All Time', 'Daily': 'Daily', 'Weekly': 'This week', 'Monthly': 'This month', 'Yearly': 'This year' };
        if (window.VerdeToast) {
          window.VerdeToast.success(tfLabels[currentTimeframe] || currentTimeframe);
        }
        renderTasks();
      });
    });

    // Smooth mouse-wheel horizontal scrolling for toolbar & timeframe containers
    document.querySelectorAll('.task-toolbar, .task-timeframe-scroll-wrap, .task-timeframe-pills').forEach(container => {
      container.addEventListener('wheel', function (e) {
        if (e.deltaY !== 0 && this.scrollWidth > this.clientWidth) {
          e.preventDefault();
          this.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    });

    // Sort Dropdown Menu Toggle & Selection
    if (btnSortToggle && sortDropdown) {
      btnSortToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        closeAllTaskToolbarDropdowns('sort-dropdown-menu');
        sortDropdown.classList.toggle('active');
      });

      document.querySelectorAll('#sort-dropdown-menu .sort-option').forEach(item => {
        if (item.classList.contains('board-deadline-option')) return;
        item.addEventListener('click', function (e) {
          e.stopPropagation();
          currentSort = this.getAttribute('data-sort') || 'Deadline';
          sortDropdown.classList.remove('active');
          if (window.VerdeToast) {
            window.VerdeToast.success('Sorted by ' + currentSort);
          }
          renderTasks();
        });
      });

      document.addEventListener('click', function (e) {
        if (!e.target.closest('#sort-menu-container')) {
          sortDropdown.classList.remove('active');
        }
      });
    }

    // Search (debounced to avoid excessive re-renders)
    let searchDebounceTimer = null;
    const globalSearch = document.getElementById('tasks-global-search');
    if (globalSearch) {
      globalSearch.addEventListener('input', function (e) {
        currentSearch = e.target.value.trim();
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(function () {
          renderTasks();
        }, 250);
      });
    }

    // My Tasks & Searchable Role-Grouped Member Filter
    let cachedMemberItems = [];

    function cleanMemberName(m) {
      const raw = (m && (m.name || m.displayName)) ? String(m.name || m.displayName) : String(m && m.id || '');
      return raw.split('—')[0].trim();
    }

    function normalizeRoleTitle(rawRole) {
      const r = String(rawRole || '').trim();
      if (!r) return 'Team Members';
      const lower = r.toLowerCase();
      if (lower === 'co-founder' || lower === 'cofounder') return 'Co-Founder';
      if (lower === 'intern' || lower === 'internship') return 'Intern';
      if (lower === 'user' || lower === 'admin' || lower === 'superadmin') return 'Team Members';
      return r.replace(/\b\w/g, c => c.toUpperCase());
    }

    function renderMemberDropdownList(queryText) {
      const listEl = document.getElementById('member-dropdown-list');
      if (!listEl) return;
      const q = String(queryText || '').trim().toLowerCase();
      const fEmpVal = document.getElementById('filter-employee') ? document.getElementById('filter-employee').value : 'All';

      let html = '';
      if (!q || 'all members'.includes(q)) {
        const isAllActive = !myTasksActive && fEmpVal === 'All';
        html += `<div class="dropdown-item member-option${isAllActive ? ' active' : ''}" data-member-id="All" data-member-name="All Members">All Members</div>`;
      }

      const groups = {};
      cachedMemberItems.forEach(m => {
        const name = cleanMemberName(m);
        const roleGroup = normalizeRoleTitle(m.role);
        if (q && !name.toLowerCase().includes(q) && !roleGroup.toLowerCase().includes(q)) return;
        if (!groups[roleGroup]) groups[roleGroup] = [];
        groups[roleGroup].push({ id: m.id, name: name });
      });

      const groupKeys = Object.keys(groups).sort((a, b) => {
        const rank = k => k === 'Co-Founder' ? 0 : (k === 'Intern' ? 2 : (k === 'Team Members' ? 3 : 1));
        const rd = rank(a) - rank(b);
        return rd !== 0 ? rd : a.localeCompare(b);
      });

      groupKeys.forEach((gKey, idx) => {
        const isFirst = idx === 0 && !html;
        html += `<div class="member-group-title${isFirst ? ' first-group' : ''}">${escapeHtml(gKey)}</div>`;
        groups[gKey].forEach(item => {
          const activeCls = (!myTasksActive && fEmpVal === String(item.id)) ? ' active' : '';
          html += `<div class="dropdown-item member-option${activeCls}" data-member-id="${escapeHtml(item.id)}" data-member-name="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>`;
        });
      });

      if (!html) {
        html = '<div style="padding:12px 10px; text-align:center; font-size:12px; color:var(--text-3);">No matching person</div>';
      }
      listEl.innerHTML = html;
    }

    function syncMyTasksButtons() {
      const btns = [document.getElementById('btn-my-tasks'), document.getElementById('btn-my-tasks-board')];
      btns.forEach(btn => {
        if (!btn) return;
        if (myTasksActive) {
          btn.style.background = 'var(--primary)';
          btn.style.color = '#fff';
          btn.style.borderColor = 'var(--primary)';
        } else {
          btn.style.background = 'var(--surface)';
          btn.style.color = '';
          btn.style.borderColor = 'var(--border)';
        }
      });

      const btnMember = document.getElementById('btn-member-filter-toggle');
      const memberLabel = document.getElementById('current-member-label');
      const fEmpVal = document.getElementById('filter-employee') ? document.getElementById('filter-employee').value : 'All';

      if (memberLabel) {
        if (myTasksActive || fEmpVal === 'All') {
          memberLabel.textContent = 'All Members';
        } else {
          const matchedItem = cachedMemberItems.find(m => String(m.id) === String(fEmpVal));
          const selEl = document.getElementById('filter-employee');
          const fallbackName = selEl && selEl.selectedOptions[0] ? selEl.selectedOptions[0].textContent.split('—')[0].trim() : 'Member';
          memberLabel.textContent = matchedItem ? cleanMemberName(matchedItem) : fallbackName;
        }
      }

      document.querySelectorAll('.member-option').forEach(opt => {
        const oid = opt.getAttribute('data-member-id') || 'All';
        opt.classList.toggle('active', !myTasksActive && oid === fEmpVal);
      });

      if (btnMember) {
        if (!myTasksActive) {
          btnMember.style.background = 'var(--primary)';
          btnMember.style.color = '#fff';
          btnMember.style.borderColor = 'var(--primary)';
        } else {
          btnMember.style.background = 'var(--surface)';
          btnMember.style.color = '';
          btnMember.style.borderColor = 'var(--border)';
        }
      }
    }

    function toggleMyTasks() {
      myTasksActive = !myTasksActive;
      const fEmpReset = document.getElementById('filter-employee');
      if (myTasksActive && fEmpReset) fEmpReset.value = 'All';
      syncMyTasksButtons();
      if (window.VerdeToast) window.VerdeToast.success(myTasksActive ? 'Showing your tasks only' : 'Showing all members\' tasks');
      renderTasks();
    }

    const btnMyTasks = document.getElementById('btn-my-tasks');
    if (btnMyTasks) btnMyTasks.addEventListener('click', toggleMyTasks);

    const btnMyTasksBoard = document.getElementById('btn-my-tasks-board');
    if (btnMyTasksBoard) btnMyTasksBoard.addEventListener('click', toggleMyTasks);

    // Member Dropdown Menu Toggle, Search & Selection
    const btnMemberToggle = document.getElementById('btn-member-filter-toggle');
    const memberDropdown = document.getElementById('member-dropdown-menu');
    const memberSearchInput = document.getElementById('member-dropdown-search');
    if (btnMemberToggle && memberDropdown) {
      btnMemberToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        closeAllTaskToolbarDropdowns('member-dropdown-menu');
        const willOpen = !memberDropdown.classList.contains('active');
        memberDropdown.classList.toggle('active');
        if (willOpen) {
          if (memberSearchInput) memberSearchInput.value = '';
          renderMemberDropdownList('');
          if (memberSearchInput) setTimeout(() => memberSearchInput.focus(), 20);
        }
      });

      if (memberSearchInput) {
        memberSearchInput.addEventListener('click', function (e) { e.stopPropagation(); });
        memberSearchInput.addEventListener('input', function (e) {
          renderMemberDropdownList(e.target.value);
        });
      }

      memberDropdown.addEventListener('click', function (e) {
        const option = e.target.closest('.member-option');
        if (!option) return;
        e.stopPropagation();
        const memberId = option.getAttribute('data-member-id') || 'All';
        const memberName = option.getAttribute('data-member-name') || option.textContent.trim();
        myTasksActive = false;
        const fEmpSel = document.getElementById('filter-employee');
        if (fEmpSel) fEmpSel.value = memberId;
        memberDropdown.classList.remove('active');
        syncMyTasksButtons();
        if (window.VerdeToast) {
          window.VerdeToast.success(memberId === 'All' ? 'Showing all members\' tasks' : `Showing tasks for ${memberName}`);
        }
        renderTasks();
      });

      document.addEventListener('click', function (e) {
        if (!e.target.closest('#member-menu-container')) {
          memberDropdown.classList.remove('active');
        }
      });
    }

    // Toggle advanced filters
    const btnToggleFilters = document.getElementById('btn-toggle-filters');
    const panelFilters = document.getElementById('advanced-filters-panel');
    if (btnToggleFilters && panelFilters) {
      btnToggleFilters.addEventListener('click', function () {
        panelFilters.style.display = panelFilters.style.display === 'none' ? 'block' : 'none';
      });
    }

    function refreshTasksFiltersAndMembers() {
      if (window.VerdeServices && window.VerdeServices.Projects) {
        loadProjects().then(projs => {
          const fProj = document.getElementById('filter-project');
          if (fProj) {
            const prevProj = fProj.value || 'All';
            fProj.innerHTML = '<option value="All">All</option>';
            (projs || []).forEach(p => {
              fProj.innerHTML += `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`;
            });
            if (prevProj && Array.from(fProj.options).some(o => o.value === prevProj)) {
              fProj.value = prevProj;
            }
          }
        });
      }
      const fEmp = document.getElementById('filter-employee');
      const memberListEl = document.getElementById('member-dropdown-list');
      if ((fEmp || memberListEl) && window.VerdeServices && window.VerdeServices.Identity) {
        window.VerdeServices.Identity.resolveUsers().then(members => {
          cachedMemberItems = members || [];
          if (fEmp) {
            const prevEmp = fEmp.value || 'All';
            fEmp.innerHTML = '<option value="All">All</option>';
            cachedMemberItems.forEach(m => {
              fEmp.innerHTML += `<option value="${escapeHtml(m.id)}">${escapeHtml(cleanMemberName(m))}</option>`;
            });
            if (prevEmp && Array.from(fEmp.options).some(o => o.value === prevEmp)) {
              fEmp.value = prevEmp;
            }
          }
          const searchInpVal = memberSearchInput ? memberSearchInput.value : '';
          renderMemberDropdownList(searchInpVal);
          syncMyTasksButtons();
        });
      }
    }
    window._verdeRefreshTasksFilters = refreshTasksFiltersAndMembers;
    refreshTasksFiltersAndMembers();

    // Bind advanced filters changes
    document.querySelectorAll('.adv-filter, .adv-filter-check').forEach(el => {
      el.addEventListener('change', function () {
        if (this.id === 'filter-timeframe') {
          currentTimeframe = this.value;
        }
        if (this.id === 'filter-employee') {
          if (this.value !== 'All') myTasksActive = false;
          syncMyTasksButtons();
        }
        renderTasks();
      });
    });

    function bindKpiCardFilter(cardId, filterKey, label) {
      const card = document.getElementById(cardId);
      if (!card) return;
      card.addEventListener('click', function () {
        activeKpiFilter = (activeKpiFilter === filterKey) ? null : filterKey;
        if (window.VerdeToast) {
          window.VerdeToast.success(activeKpiFilter ? `Showing ${label} only` : 'Showing all tasks');
        }
        renderTasks();
      });
    }
    bindKpiCardFilter('kpi-card-pending', 'pending', 'pending tasks');
    bindKpiCardFilter('kpi-card-completed', 'completed', 'completed tasks');
    bindKpiCardFilter('kpi-card-lastday-due', 'lastday-due', 'dues/backlog');
    bindKpiCardFilter('kpi-card-blocked', 'blocked', 'blocked tasks');
    bindKpiCardFilter('kpi-card-deadline-today', 'deadline-today', 'deadline today tasks');
    bindKpiCardFilter('kpi-card-additional-done', 'additional-done', 'additional tasks done');
    initTaskBoxToggles();

    const btnClosePendingPanel = document.getElementById('btn-close-pending-panel');
    if (btnClosePendingPanel) {
      btnClosePendingPanel.addEventListener('click', function () {
        activeKpiFilter = null;
        renderTasks();
      });
    }

    const btnClearFilters = document.getElementById('btn-clear-filters');
    if (btnClearFilters) {
      btnClearFilters.addEventListener('click', function () {
        document.querySelectorAll('.adv-filter').forEach(el => el.value = 'All');
        const fb = document.getElementById('filter-blocked');
        if (fb) fb.checked = false;
        currentTimeframe = 'All';
        currentSort = 'Deadline';
        myTasksActive = false;
        activeKpiFilter = null;
        currentBoardDeadlineFilter = 'All';
        syncDeadlineFilterButtons('Deadline: All');
        document.querySelectorAll('.board-deadline-option').forEach(o => {
          const match = (o.getAttribute('data-deadline') || 'All') === 'All';
          o.classList.toggle('active', match);
          o.style.background = match ? 'var(--bg-2)' : 'transparent';
        });
        syncMyTasksButtons();
        renderTasks();
      });
    }

    // Bind Exports
    const btnPng = document.getElementById('btn-export-png');
    if (btnPng) {
      btnPng.addEventListener('click', function () {
        document.getElementById('export-menu').classList.remove('active');
        exportTaskReportToPNG();
      });
    }
    const btnCsv = document.getElementById('btn-export-csv');
    if (btnCsv) {
      btnCsv.addEventListener('click', function () {
        document.getElementById('export-menu').classList.remove('active');
        if (window.lastFilteredTasks) exportTasksToCSV(window.lastFilteredTasks);
      });
    }
    const btnJson = document.getElementById('btn-export-json');
    if (btnJson) {
      btnJson.addEventListener('click', function () {
        document.getElementById('export-menu').classList.remove('active');
        if (window.lastFilteredTasks) exportTasksToJSON(window.lastFilteredTasks);
      });
    }

    // Dismiss export menu when clicking outside, and close sibling dropdowns when opening Export
    document.addEventListener('click', function (e) {
      const exportBtn = e.target.closest('button[onclick*="export-menu"]');
      if (exportBtn) {
        closeAllTaskToolbarDropdowns('export-menu');
        return;
      }
      const exportMenu = document.getElementById('export-menu');
      if (exportMenu && !e.target.closest('#export-menu')) {
        exportMenu.classList.remove('active');
      }
    });

    // Always point global refresh callback at the active Tasks instance (survives PJAX revisits)
    window._verdeActiveTasksRefresh = function (includeFilters) {
      if (!document.getElementById('kpi-total') && !document.querySelector('.task-board-container')) return;
      if (includeFilters && typeof window._verdeRefreshTasksFilters === 'function') {
        window._verdeRefreshTasksFilters();
      }
      renderTasks();
      if (currentDrawerTask && currentDrawerTask.id && window.VerdeServices && window.VerdeServices.Tasks) {
        window.VerdeServices.Tasks.getTaskById(currentDrawerTask.id).then(function (t) {
          if (t) {
            currentDrawerTask = t;
            renderCurrentDrawerTab();
          }
        });
      }
    };

    // Listen for task, project, and employee updates across cloud hydration / sync
    if (!window._verdeTasksListenerBound) {
      window._verdeTasksListenerBound = true;
      window.addEventListener('verde:tasks-updated', function () {
        if (typeof window._verdeActiveTasksRefresh === 'function') window._verdeActiveTasksRefresh(false);
      });
      window.addEventListener('verde:employees-updated', function () {
        if (typeof window._verdeActiveTasksRefresh === 'function') window._verdeActiveTasksRefresh(true);
      });
      window.addEventListener('verde:projects-updated', function () {
        if (typeof window._verdeActiveTasksRefresh === 'function') window._verdeActiveTasksRefresh(true);
      });
      window.addEventListener('verde:supabase-ready', function () {
        if (typeof window._verdeActiveTasksRefresh === 'function') window._verdeActiveTasksRefresh(true);
      });
      window.addEventListener('verde:permissions-updated', function () {
        if (typeof window._verdeActiveTasksRefresh === 'function') window._verdeActiveTasksRefresh(false);
      });
    }

    if (typeof window.verdeCatchUpTable === 'function') {
      window.verdeCatchUpTable('tasks');
    }

    // Check and auto-transition any expired tasks & task reminders only AFTER Supabase tasks have hydrated
    function runPostHydrationChecks() {
      if (window.VerdeServices && window.VerdeServices.Tasks) {
        if (typeof window.VerdeServices.Tasks.checkExpiredTasks === 'function' && (!window.verdeSupabase || window._verdeTasksHydrated)) {
          window.VerdeServices.Tasks.checkExpiredTasks();
        }
        if (typeof window.VerdeServices.Tasks.checkTaskReminders === 'function') {
          window.VerdeServices.Tasks.checkTaskReminders();
        }
      }
    }
    runPostHydrationChecks();
    if (!window._verdeTasksPostHydrationBound) {
      window._verdeTasksPostHydrationBound = true;
      window.addEventListener('verde:supabase-ready', runPostHydrationChecks);
    }
    if (!window._verdeTasksExpiredInterval) {
      window._verdeTasksExpiredInterval = setInterval(runPostHydrationChecks, 60000);
    }

    if (!window._verdeTaskReminderPopupBound) {
      window._verdeTaskReminderPopupBound = true;
      window.addEventListener('verde:task-reminder', function (ev) {
        if (ev && ev.detail) showFloatingReminderCard(ev.detail);
      });
    }

    syncMyTasksButtons();
    renderTasks();

    // Deep-link: Open task drawer automatically when arriving from a notification (one-shot; clear query param so refresh doesn't reopen it)
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const targetTaskId = urlParams.get('taskId') || urlParams.get('id');
      if (targetTaskId) {
        clearTaskDeepLinkParam();
        setTimeout(function () {
          openTaskDrawer(targetTaskId);
        }, 400);
      }
    } catch (e) { }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTasksWorkspace);
  } else {
    initTasksWorkspace();
  }
})();
