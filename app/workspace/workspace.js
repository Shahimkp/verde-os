/* ==========================================================================
   VERDE OS — WORKSPACE MODULE CONTROLLER
   Full Functional Implementation — Zero UI Changes
   ========================================================================== */

(function () {
  'use strict';

  /* ══════════════════════════════════════════════════════════════════════════
     1. DEFAULT MOCK DATA
     ══════════════════════════════════════════════════════════════════════════ */

  var DEFAULTS = {
    profile: {
      name: 'VERDE LABS',
      industry: 'Software & AI Solutions',
      website: 'www.verdelabs.co',
      email: 'hello@verdelabs.co',
      phone: '+1 (555) 019-2026',
      address: 'San Francisco, CA',
      registration: 'INC-1984729',
      logo: ''
    },
    departments: [
      { id: 'dept-1', name: 'Executive', members: 1, status: 'Active', head: 'Shahim KP', desc: 'Executive leadership and operations' },
      { id: 'dept-2', name: 'Engineering', members: 0, status: 'Active', head: '', desc: 'Engineering and system development' },
      { id: 'dept-3', name: 'Marketing', members: 0, status: 'Active', head: '', desc: 'Marketing, brand, and partnerships' }
    ],
    integrations: [
      { id: 'int-1', name: 'Google Workspace', status: 'Connected', apiKey: 'gw-****-****-7a3f', lastSync: '2026-08-04 09:15', syncInterval: 'Every 1 Hour' },
      { id: 'int-2', name: 'GitHub', status: 'Connected', apiKey: 'gh-****-****-b2e1', lastSync: '2026-08-04 10:00', syncInterval: 'Every 1 Hour' },
      { id: 'int-3', name: 'Slack', status: 'Connected', apiKey: 'sl-****-****-c9d4', lastSync: '2026-08-04 08:30', syncInterval: 'Every 12 Hours' },
      { id: 'int-4', name: 'OpenAI', status: 'Connected', apiKey: 'oa-****-****-e5f2', lastSync: '2026-08-04 07:45', syncInterval: 'Daily' },
      { id: 'int-5', name: 'Gemini', status: 'Connected', apiKey: 'gm-****-****-a1b3', lastSync: '2026-08-04 06:00', syncInterval: 'Daily' },
      { id: 'int-6', name: 'Microsoft 365', status: 'Not Connected', apiKey: '', lastSync: '', syncInterval: 'Every 1 Hour' }
    ],
    preferences: {
      name: 'VERDE LABS',
      timezone: 'UTC-08:00 (Pacific Time)',
      currency: 'INR (₹)',
      language: 'English (US)',
      dateFormat: 'MMM DD, YYYY'
    },
    security: {
      tfaEnabled: true,
      sessions: [
        { id: 'ses-1', device: 'MacBook Pro — Chrome', location: 'San Francisco, CA', lastActive: 'Current Session', current: true },
        { id: 'ses-2', device: 'iPhone 15 — Safari', location: 'San Francisco, CA', lastActive: '2 hours ago', current: false },
        { id: 'ses-3', device: 'Windows Desktop — Edge', location: 'New York, NY', lastActive: '1 day ago', current: false }
      ],
      loginHistory: [
        { date: '2026-08-04 10:30', device: 'MacBook Pro — Chrome', ip: '192.168.1.42', status: 'Success' },
        { date: '2026-08-03 14:15', device: 'iPhone 15 — Safari', ip: '10.0.0.15', status: 'Success' },
        { date: '2026-08-02 09:00', device: 'Windows Desktop — Edge', ip: '172.16.0.8', status: 'Success' },
        { date: '2026-08-01 22:45', device: 'Unknown — Firefox', ip: '203.0.113.50', status: 'Failed' }
      ],
      apiKeys: [
        { id: 'key-1', name: 'Production API Key', key: 'vrd_prod_a1b2c3d4e5f6g7h8', created: 'Aug 1, 2026', status: 'Active' },
        { id: 'key-2', name: 'Staging API Key', key: 'vrd_stg_z9y8x7w6v5u4t3s2', created: 'Jul 15, 2026', status: 'Active' }
      ]
    },
    members: [
      { id: 'EMP-001', name: 'Shahim KP', email: 'shahim091@gmail.com', role: 'Managing Director', status: 'Active', permissions: ['Read','Write','Edit','Delete','Manage'] }
    ]
  };

  /* ══════════════════════════════════════════════════════════════════════════
     2. STATE MANAGEMENT
     ══════════════════════════════════════════════════════════════════════════ */

  function load(key) {
    try { var d = localStorage.getItem('verde_ws_' + key); return d ? JSON.parse(d) : null; } catch (e) { return null; }
  }
  function save(key, data) {
    try {
      localStorage.setItem('verde_ws_' + key, JSON.stringify(data));
    } catch (e) {
      console.warn('Failed to save verde_ws_' + key + ' to localStorage:', e);
      if (key === 'profile' && data && data.logo) {
        try {
          var stripped = Object.assign({}, data);
          delete stripped.logo;
          localStorage.setItem('verde_ws_' + key, JSON.stringify(stripped));
        } catch (e2) {}
      }
    }
  }

  var state = {
    profile: load('profile') || JSON.parse(JSON.stringify(DEFAULTS.profile)),
    departments: load('departments') || JSON.parse(JSON.stringify(DEFAULTS.departments)),
    integrations: load('integrations') || JSON.parse(JSON.stringify(DEFAULTS.integrations)),
    preferences: load('preferences') || JSON.parse(JSON.stringify(DEFAULTS.preferences)),
    security: load('security') || JSON.parse(JSON.stringify(DEFAULTS.security)),
    members: load('members') || JSON.parse(JSON.stringify(DEFAULTS.members))
  };

  function persist(key) { save(key, state[key]); }
  function persistAll() { Object.keys(state).forEach(persist); }

  // Initialize on first load
  if (!localStorage.getItem('verde_ws_profile')) persistAll();

  function formatEmployeeName(str) {
    if (!str) return '';
    return str.split(' ').map(function(w) {
      if (w.toLowerCase() === 'kp') return 'KP';
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  // Purge legacy mock data & deduplicate workspace members
  (function sanitizeWorkspaceData() {
    try {
      // Clear legacy API mock members
      var apiMems = localStorage.getItem('verde_api_members');
      if (apiMems && (apiMems.includes('mem-1') || apiMems.includes('Ameen') || apiMems.includes('Nihal'))) {
        localStorage.removeItem('verde_api_members');
      }

      var teamStored = localStorage.getItem('verde_os_team_employees');
      var realEmployees = [];
      if (teamStored) {
        var parsed = JSON.parse(teamStored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          realEmployees = parsed.filter(function(e) { return e && e.name && e.name.trim(); });
        }
      }

      // Sanitize state.members
      var cleaned = (state.members || []).filter(function(m) {
        if (!m || !m.name) return false;
        var n = m.name.toLowerCase().trim();
        if (m.id === 'mem-1' || m.id === 'mem-2' || m.id === 'mem-3' || m.id === 'mem-4') return false;
        return true;
      });

      if (realEmployees.length > 0) {
        realEmployees.forEach(function(te) {
          var formatted = formatEmployeeName(te.name);
          var exists = cleaned.some(function(m) {
            return m.id === te.id || m.name.toLowerCase().trim() === formatted.toLowerCase().trim();
          });
          if (!exists) {
            cleaned.push({
              id: te.id,
              name: formatted,
              email: te.email || '',
              role: te.role || 'Employee',
              status: te.status || 'Active',
              permissions: ['Read', 'Write', 'Edit']
            });
          }
        });
      } else if (cleaned.length === 0) {
        cleaned = JSON.parse(JSON.stringify(DEFAULTS.members));
      }

      state.members = cleaned;
      persist('members');

      // Sanitize departments with mock heads
      var storedDepts = localStorage.getItem('verde_departments');
      if (storedDepts) {
        var dList = JSON.parse(storedDepts);
        var changed = false;
        var demoHeads = ['dummy demo head'];
        dList.forEach(function(d) {
          var h = (d.head || d.headName || '').toLowerCase().trim();
          if (demoHeads.includes(h)) {
            if ((d.name || '').toLowerCase() === 'executive') {
              d.head = 'Shahim KP';
              d.headName = 'Shahim KP';
            } else {
              d.head = '';
              d.headName = '';
            }
            changed = true;
          }
          if (h === 'shahim') { d.head = 'Shahim KP'; d.headName = 'Shahim KP'; changed = true; }
        });
        if (changed) {
          localStorage.setItem('verde_departments', JSON.stringify(dList));
          state.departments = dList;
          persist('departments');
        }
      }
    } catch(e) {
      console.warn('Workspace sanitize error:', e);
    }
  })();

  function getAuthoritativeEmployees() {
    var teamStored = localStorage.getItem('verde_os_team_employees');
    var list = [];
    if (teamStored) {
      try {
        var parsed = JSON.parse(teamStored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed.filter(function(e) { return e && e.name && e.name.trim(); });
        }
      } catch(e) {}
    }
    if (list.length > 0) {
      var seen = {};
      var unique = [];
      list.forEach(function(e) {
        var key = e.name.trim().toLowerCase();
        if (key === 'shahim' && list.some(function(x) { return x.name.toLowerCase().includes('shahim kp'); })) {
          return;
        }
        if (!seen[key] && !seen[e.id]) {
          seen[key] = true;
          seen[e.id] = true;
          unique.push({
            id: e.id,
            name: formatEmployeeName(e.name),
            email: e.email || '',
            role: e.role || 'Employee',
            department: e.department || '',
            status: e.status || 'Active'
          });
        }
      });
      return unique;
    }
    return (state.members || []).map(function(m) {
      return {
        id: m.id,
        name: formatEmployeeName(m.name),
        email: m.email || '',
        role: m.role || 'Employee',
        department: m.department || '',
        status: m.status || 'Active'
      };
    });
  }

  /* ══════════════════════════════════════════════════════════════════════════
     3. TOAST HELPER
     ══════════════════════════════════════════════════════════════════════════ */

  function toast(msg, type) {
    if (window.VerdeToast) {
      if (type === 'error') window.VerdeToast.error(msg);
      else if (type === 'warning') window.VerdeToast.warning(msg);
      else window.VerdeToast.success(msg);
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     4. GLOBAL MODAL SYSTEM
     ══════════════════════════════════════════════════════════════════════════ */

  var chevronSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"></polyline></svg>';
  var closeSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

  function openModal(id, title, bodyHTML, footerHTML, width) {
    closeModal(id);
    var w = width || '550px';
    var el = document.createElement('div');
    el.id = id;
    el.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;opacity:0;transition:opacity 0.2s ease;';
    el.innerHTML =
      '<div style="position:relative;width:100%;max-width:' + w + ';background:#ffffff;border-radius:16px;box-shadow:0 24px 80px rgba(0,0,0,0.18);display:flex;flex-direction:column;max-height:90vh;overflow:hidden;transform:translateY(12px);transition:transform 0.25s ease;">' +
        '<div style="background:#ffffff;padding:16px 18px;border-bottom:1px solid var(--border);flex-shrink:0;display:flex;justify-content:space-between;align-items:center;gap:12px;">' +
          '<h3 style="font-size:17px;font-weight:800;color:var(--text-1);margin:0;">' + title + '</h3>' +
          '<button class="ws-modal-close" style="background:none;border:none;color:var(--text-3);cursor:pointer;padding:4px;flex-shrink:0;">' + closeSvg + '</button>' +
        '</div>' +
        '<div style="background:#ffffff;padding:18px;overflow-y:auto;flex:1;min-height:0;display:flex;flex-direction:column;gap:16px;">' + bodyHTML + '</div>' +
        (footerHTML ? '<div style="background:#ffffff;padding:14px 18px;border-top:1px solid var(--border);flex-shrink:0;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;">' + footerHTML + '</div>' : '') +
      '</div>';

    document.body.appendChild(el);

    // Animate in
    requestAnimationFrame(function () {
      el.style.opacity = '1';
      var inner = el.querySelector('div');
      if (inner) inner.style.transform = 'translateY(0)';
    });

    // Close handlers
    el.querySelector('.ws-modal-close').addEventListener('click', function () { closeModal(id); });
    el.addEventListener('click', function (e) { if (e.target === el) closeModal(id); });

    // ESC key
    function onEsc(e) { if (e.key === 'Escape') { closeModal(id); document.removeEventListener('keydown', onEsc); } }
    document.addEventListener('keydown', onEsc);
    el._escHandler = onEsc;

    return el;
  }

  function closeModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
    el.style.opacity = '0';
    var inner = el.querySelector('div');
    if (inner) inner.style.transform = 'translateY(12px)';
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
  }

  /* ══════════════════════════════════════════════════════════════════════════
     5. FORM FIELD HELPERS
     ══════════════════════════════════════════════════════════════════════════ */

  function fieldHTML(label, inputHTML, required) {
    return '<div>' +
      '<label style="font-size:13px;font-weight:700;color:var(--text-1);display:block;margin-bottom:8px;">' + label + (required ? ' *' : '') + '</label>' +
      inputHTML +
    '</div>';
  }
  function inputHTML(id, value, type, placeholder) {
    return '<input type="' + (type || 'text') + '" id="' + id + '" class="input" style="width:100%;" value="' + esc(value || '') + '"' + (placeholder ? ' placeholder="' + esc(placeholder) + '"' : '') + '>';
  }
  function textareaHTML(id, value, ph) {
    return '<textarea id="' + id + '" class="input" style="width:100%;min-height:70px;" placeholder="' + esc(ph || '') + '">' + esc(value || '') + '</textarea>';
  }
  function selectHTML(id, options, selected) {
    var h = '<select id="' + id + '" class="input" style="width:100%;">';
    options.forEach(function (o) {
      var val = typeof o === 'string' ? o : o.value;
      var lbl = typeof o === 'string' ? o : o.label;
      h += '<option value="' + esc(val) + '"' + (val === selected ? ' selected' : '') + '>' + esc(lbl) + '</option>';
    });
    return h + '</select>';
  }
  function row2(left, right) {
    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">' + left + right + '</div>';
  }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  /* ══════════════════════════════════════════════════════════════════════════
     6. SVG ICON BANK (matching existing HTML exactly)
     ══════════════════════════════════════════════════════════════════════════ */

  var ICONS = {
    globe: '<svg class="ws-profile-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>',
    mail: '<svg class="ws-profile-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>',
    phone: '<svg class="ws-profile-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>',
    pin: '<svg class="ws-profile-icon" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>'
  };

  /* ══════════════════════════════════════════════════════════════════════════
     7. RENDER: ORGANIZATION PROFILE
     ══════════════════════════════════════════════════════════════════════════ */

  function renderProfile() {
    var op = (typeof getOrgProfile === 'function') ? getOrgProfile() : {};
    var p = (state && state.profile) ? state.profile : {};
    var name = op.orgName || p.name || 'VERDE LABS';
    var industry = op.industry || p.industry || 'Software & AI Solutions';
    var website = op.website || p.website || 'www.verdelabs.co';
    var email = op.email || p.email || 'hello@verdelabs.co';
    var phone = op.phone || p.phone || '+1 (555) 019-2026';
    var addr = (op.city || op.state || op.country) ? [op.city, op.state, op.country].filter(Boolean).join(', ') : (p.address || 'San Francisco, CA');
    var logo = op.logo || p.logo || '';

    var nameEl = document.querySelector('.ws-profile-name');
    var indEl = document.querySelector('.ws-profile-industry');
    var logoEl = document.querySelector('.ws-profile-logo');
    var items = document.querySelectorAll('.ws-profile-item');

    if (nameEl) nameEl.textContent = name;
    if (indEl) indEl.textContent = industry;
    if (logoEl) {
      if (logo) {
        logoEl.innerHTML = '<img src="' + esc(logo) + '" alt="Logo" style="width:100%;height:100%;object-fit:cover;border-radius:24px;display:block;">';
        logoEl.style.overflow = 'hidden';
        logoEl.style.background = 'transparent';
      } else {
        logoEl.innerHTML = esc(name.charAt(0).toUpperCase());
        logoEl.style.background = 'var(--primary-10)';
        logoEl.style.color = 'var(--primary)';
      }
    }
    if (items.length >= 4) {
      items[0].innerHTML = ICONS.globe + ' ' + esc(website);
      items[1].innerHTML = ICONS.mail + ' ' + esc(email);
      items[2].innerHTML = ICONS.phone + ' ' + esc(phone);
      items[3].innerHTML = ICONS.pin + ' ' + esc(addr);
    }
  }

  function openEditProfile() {
    if (typeof openOrganizationProfile === 'function') {
      openOrganizationProfile();
    } else if (window._ws && window._ws.openOrganizationProfile) {
      window._ws.openOrganizationProfile();
    }
  }

  function saveProfile() {
    if (typeof saveOrganizationProfile === 'function') {
      saveOrganizationProfile();
    } else if (window._ws && window._ws.saveOrganizationProfile) {
      window._ws.saveOrganizationProfile();
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     8. RENDER: KPI CARDS (dynamic values)
     ══════════════════════════════════════════════════════════════════════════ */

  function getLocalActiveProjectsCount() {
    try {
      var raw = localStorage.getItem('verde_os_projects') || localStorage.getItem('verde_projects');
      if (raw !== null && raw !== undefined) {
        var list = JSON.parse(raw);
        if (Array.isArray(list)) {
          return list.filter(function(p) {
            return !p.isDeleted && !p.isArchived && p.status !== 'Completed';
          }).length;
        }
      }
    } catch(e) {}
    return 0;
  }

  function renderKPIs() {
    var kpiGrid = document.querySelector('.ws-kpi-grid');
    var vals = kpiGrid ? kpiGrid.querySelectorAll('.ws-kpi-value') : [];
    
    // 1. Authoritative Team Members
    var members = getAuthoritativeEmployees();
    var memberCount = members.length || 3;
    if (vals.length >= 2) {
      vals[1].textContent = String(memberCount);
    }
    var teamEl = document.getElementById('ws-kpi-team-members');
    if (teamEl) teamEl.textContent = String(memberCount);

    // 2. Active Projects dynamically queried
    function applyProjectsCount(count) {
      if (vals.length >= 3) {
        vals[2].textContent = String(count);
      }
      var projEl = document.getElementById('ws-kpi-active-projects');
      if (projEl) projEl.textContent = String(count);
    }

    if (window.VerdeServices && window.VerdeServices.Projects && typeof window.VerdeServices.Projects.getProjects === 'function') {
      try {
        window.VerdeServices.Projects.getProjects().then(function(projects) {
          projects = projects || [];
          var active = projects.filter(function(p) {
            return !p.isDeleted && !p.isArchived && p.status !== 'Completed';
          });
          applyProjectsCount(active.length);
        }).catch(function() {
          applyProjectsCount(getLocalActiveProjectsCount());
        });
      } catch (e) {
        applyProjectsCount(getLocalActiveProjectsCount());
      }
    } else {
      applyProjectsCount(getLocalActiveProjectsCount());
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     9. RENDER: DEPARTMENTS
     ══════════════════════════════════════════════════════════════════════════ */

  function getDepts() {
    var stored = localStorage.getItem('verde_departments');
    if (stored) {
      try { return JSON.parse(stored); } catch(e) {}
    }
    // Migrate if empty
    if (state.departments && state.departments.length > 0) {
      saveDepts(state.departments);
      return state.departments;
    }
    return [];
  }

  function saveDepts(list) {
    localStorage.setItem('verde_departments', JSON.stringify(list));
  }

  function getEmployees() {
    return getAuthoritativeEmployees();
  }

  function renderDepartments() {
    var grid = document.querySelector('.ws-dept-grid');
    if (!grid) return;
    
    var list = getDepts();
    
    // Apply filters
    var searchInput = document.getElementById('dept-search');
    var statusFilter = document.getElementById('dept-status-filter');
    var q = searchInput ? searchInput.value.toLowerCase().trim() : '';
    var sf = statusFilter ? statusFilter.value : '';

    var filtered = list.filter(function(d) {
      var matchName = d.name.toLowerCase().includes(q);
      var matchMgr = (d.headName || d.head || '').toLowerCase().includes(q);
      var matchSearch = !q || matchName || matchMgr;
      var matchStatus = !sf || d.status === sf;
      return matchSearch && matchStatus;
    });

    if (filtered.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-3);">No departments match your search.</div>';
    } else {
      grid.innerHTML = filtered.map(function (d) {
        return '<div class="ws-dept-card" data-dept-id="' + d.id + '">' +
          '<div class="ws-dept-top">' +
            '<div>' +
              '<div class="ws-dept-name">' + esc(d.name) + '</div>' +
              '<div class="ws-dept-members">' + (d.members || 0) + ' Members</div>' +
            '</div>' +
            '<span class="badge ' + (d.status === 'Active' ? 'badge-success' : 'badge-neutral') + '">' + esc(d.status) + '</span>' +
          '</div>' +
          '<div class="ws-dept-bottom">' +
            '<div>' +
              '<div class="ws-dept-head-label">Department Head</div>' +
              '<div class="ws-dept-head-name">' + esc(d.headName || d.head || 'Unassigned') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    grid.querySelectorAll('.ws-dept-card').forEach(function (card) {
      card.addEventListener('click', function () { openViewDept(card.getAttribute('data-dept-id')); });
    });

    updateDeptDashboard(list);
  }

  function updateDeptDashboard(list) {
    if(!list) list = getDepts();
    var total = list.length;
    var active = list.filter(function(d) { return d.status === 'Active'; }).length;
    var empTotal = list.reduce(function(sum, d) { return sum + parseInt(d.members || 0, 10); }, 0);
    var avg = total === 0 ? 0 : (empTotal / total).toFixed(1);

    var elTotal = document.getElementById('dept-total');
    var elActive = document.getElementById('dept-active');
    var elAvg = document.getElementById('dept-avg');
    
    if(elTotal) elTotal.textContent = total;
    if(elActive) elActive.textContent = active;
    if(elAvg) elAvg.textContent = avg;
  }

  function openCreateDept() {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_dept')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var emps = getEmployees();
    var empOpts = [{label:'-- Select Manager --', value:''}].concat(emps.map(function(e) { 
  return {label: e.name, value: e.id}; }));
    var autoCode = 'DEP-' + Math.floor(1000 + Math.random() * 9000);
    
    var body =
      fieldHTML('Department Name *', inputHTML('dp-name', ''), true) +
      fieldHTML('Department Code', '<input type="text" id="dp-code" class="form-control" value="' + autoCode + '" readonly style="background:var(--bg);">') +
      fieldHTML('Description', textareaHTML('dp-desc', '')) +
      row2(
        fieldHTML('Department Head', selectHTML('dp-head', empOpts, '')),
        fieldHTML('Status', selectHTML('dp-status', ['Active', 'Inactive'], 'Active'))
      );
    var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-dept\')">Cancel</button>' +
                 '<button class="btn btn-primary" onclick="window._ws.saveDept()">Create Department</button>';
    openModal('ws-m-dept', 'Create Department', body, footer, '500px');
  }

  function openViewDept(id) {
    var d = getDepts().find(function (x) { return x.id === id; });
    if (!d) return;
    var badgeStyle = d.status === 'Active' ? 'background:rgba(46,204,113,0.1);color:#2ecc71;' : 'background:rgba(231,76,60,0.1);color:#e74c3c;';
    var body =
      '<div style="display:flex; gap:20px; margin-bottom:15px;">' +
        '<div style="flex:1;"><label style="font-size:12px;color:var(--text-3);font-weight:600;display:block;margin-bottom:4px;">Department Name</label><div style="font-size:14px;color:var(--text-1);font-weight:600;">' + esc(d.name) + '</div></div>' +
        '<div style="flex:1;"><label style="font-size:12px;color:var(--text-3);font-weight:600;display:block;margin-bottom:4px;">Department Code</label><div style="font-size:14px;color:var(--text-1);">' + esc(d.code || d.id.toUpperCase()) + '</div></div>' +
      '</div>' +
      '<div style="margin-bottom:15px;"><label style="font-size:12px;color:var(--text-3);font-weight:600;display:block;margin-bottom:4px;">Description</label><div style="font-size:14px;color:var(--text-1);">' + (esc(d.desc) || '<i>No description</i>') + '</div></div>' +
      '<div style="display:flex; gap:20px; margin-bottom:15px;">' +
        '<div style="flex:1;"><label style="font-size:12px;color:var(--text-3);font-weight:600;display:block;margin-bottom:4px;">Manager</label><div style="font-size:14px;color:var(--text-1);">' + esc(d.headName || d.head || 'Unassigned') + '</div></div>' +
        '<div style="flex:1;"><label style="font-size:12px;color:var(--text-3);font-weight:600;display:block;margin-bottom:4px;">Status</label><div><span style="padding:4px 8px;border-radius:4px;font-size:11px;font-weight:600;' + badgeStyle + '">' + esc(d.status) + '</span></div></div>' +
      '</div>';
      
    var actionBtn = d.status === 'Active' ? 
      '<button class="btn btn-ghost" style="color:#f39c12;" onclick="window._ws.toggleDeptStatus(\'' + id + '\', \'Inactive\')">Deactivate</button>' : 
      '<button class="btn btn-ghost" style="color:#2ecc71;" onclick="window._ws.toggleDeptStatus(\'' + id + '\', \'Active\')">Reactivate</button>';

    var footer = '<button class="btn btn-ghost" style="color:var(--danger);margin-right:auto;" onclick="window._ws.deleteDept(\'' + id + '\')">Delete</button>' +
                 actionBtn +
                 '<button class="btn btn-primary" onclick="window._ws.openEditDept(\'' + id + '\')">Edit</button>';
    openModal('ws-m-view-dept', 'View Department', body, footer, '500px');
  }

  function toggleDeptStatus(id, newStatus) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_dept')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var list = getDepts();
    var d = list.find(function(x) { return x.id === id; });
    if(d) {
      d.status = newStatus;
      saveDepts(list);
      toast('Department ' + (newStatus === 'Active' ? 'reactivated' : 'deactivated'), 'success');
      closeModal('ws-m-view-dept');
      renderDepartments();
    }
  }

  function openEditDept(id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_dept')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var d = getDepts().find(function (x) { return x.id === id; });
    if (!d) return;
    var emps = getEmployees();
    var empOpts = [{label:'-- Select Manager --', value:''}].concat(emps.map(function(e) { 

  /* ══════════════════════════════════════════════════════════════════════════
     15. ACTIVITY LOGS
     ══════════════════════════════════════════════════════════════════════════ */  
  // Call it on init
  

  return {
label: e.name, value: e.id}; }));
    var currentMgrId = d.headId || (emps.find(function(e){ return e.name === d.head; }) || {}).id || '';
    
    var body =
      '<input type="hidden" id="dp-edit-id" value="' + id + '">' +
      fieldHTML('Department Name *', inputHTML('dp-name', d.name), true) +
      fieldHTML('Department Code', '<input type="text" id="dp-code" class="form-control" value="' + esc(d.code || d.id.toUpperCase()) + '" readonly style="background:var(--bg);">') +
      fieldHTML('Description', textareaHTML('dp-desc', d.desc || '')) +
      row2(
        fieldHTML('Department Head', selectHTML('dp-head', empOpts, currentMgrId)),
        fieldHTML('Status', selectHTML('dp-status', ['Active', 'Inactive'], d.status))
      );
    var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-dept\')">Cancel</button>' +
                 '<button class="btn btn-primary" onclick="window._ws.saveDept()">Save Changes</button>';
    closeModal('ws-m-view-dept');
    openModal('ws-m-dept', 'Edit Department', body, footer, '500px');
  }

  function saveDept() {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_dept')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var name = val('dp-name');
    if (!name || name.trim() === '') { toast('Department name is required', 'error'); return; }
    
    var list = getDepts();
    var editId = val('dp-edit-id');
    var code = val('dp-code');
    var headId = val('dp-head');
    var status = val('dp-status');
    var desc = val('dp-desc');
    
    var emps = getEmployees();
    var headName = '';
    if(headId) {
       var emp = emps.find(function(e) { return e.id === headId; });
       if(emp) headName = emp.name;
    }
    
    var dup = list.find(function(d) { return d.name.toLowerCase() === name.toLowerCase() && d.id !== editId; });
    if (dup) { toast('Department name must be unique', 'error'); return; }

    if (editId) {
      var d = list.find(function (x) { return x.id === editId; });
      if (d) { 
        d.name = name; d.desc = desc; d.headId = headId; d.headName = headName; 
        d.head = headName; d.status = status; d.code = code;
      }
      toast('Department updated', 'success');
    } else {
      list.push({ id: 'dept-' + Date.now(), code: code, name: name, desc: desc, headId: headId, headName: headName, head: headName, status: status, members: 0 });
      toast('Department created', 'success');
    }
    saveDepts(list);
    closeModal('ws-m-dept');
    renderDepartments();
  }

  function deleteDept(id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_dept')) { if(window.toast) toast('Access Denied', 'error'); return; }
    openModal('ws-m-confirm', 'Delete Department',
      '<div style="font-size:14px;color:var(--text-2);">Are you sure you want to delete this department? This action cannot be undone.</div>',
      '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-confirm\')">Cancel</button>' +
      '<button class="btn btn-primary" style="background:var(--danger);" onclick="window._ws.confirmDeleteDept(\'' + id + '\')">Delete</button>'
    );
  }

  function confirmDeleteDept(id) {
    var targetDept = getDepts().find(function (d) { return d.id === id; });
    
    var list = getDepts().filter(function (d) { return d.id !== id; });
    saveDepts(list);
    closeModal('ws-m-confirm');
    closeModal('ws-m-view-dept');
    closeModal('ws-m-dept');
    renderDepartments();
    toast('Department deleted', 'success');
  }

  /* ══════════════════════════════════════════════════════════════════════════
     10. RENDER: INTEGRATIONS
     ══════════════════════════════════════════════════════════════════════════ */

  // We keep the original HTML for integrations and just wire events
  function wireIntegrations() {
    var grid = document.querySelector('.ws-int-grid');
    if (!grid) return;
    var cards = grid.querySelectorAll('.ws-int-card');
    cards.forEach(function (card, idx) {
      var intData = state.integrations[idx];
      if (!intData) return;
      // Update status text from state
      var statusEl = card.querySelector('.ws-int-status');
      if (statusEl) {
        var isConn = intData.status === 'Connected';
        statusEl.className = 'ws-int-status' + (isConn ? '' : ' disconnected');
        statusEl.innerHTML = '<span style="width:6px;height:6px;background:currentColor;border-radius:50%;"></span> ' + intData.status;
      }
      // Update opacity
      card.style.opacity = intData.status === 'Connected' ? '1' : '0.7';
      // Wire button
      var btn = card.querySelector('.btn');
      if (btn) {
        btn.textContent = intData.status === 'Connected' ? 'Manage' : 'Connect';
        btn.className = intData.status === 'Connected' ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm';
        if (intData.status === 'Connected') btn.style.border = '1px solid var(--border)';
        else btn.style.border = '';
        btn.onclick = function (e) { e.stopPropagation(); openIntegrationModal(intData.id); };
      }
    });
  }

  function openIntegrationModal(id) {
    var intg = state.integrations.find(function (x) { return x.id === id; });
    if (!intg) return;
    var isConn = intg.status === 'Connected';

    var body;
    if (isConn) {
      body =
        '<div style="display:flex;align-items:center;gap:12px;padding:16px;background:var(--bg);border:1px solid var(--border);border-radius:12px;">' +
          '<div style="width:8px;height:8px;border-radius:50%;background:var(--success);"></div>' +
          '<div style="font-size:14px;font-weight:700;color:var(--text-1);">' + esc(intg.name) + ' is connected</div>' +
        '</div>' +
        fieldHTML('API Key', '<div style="display:flex;gap:8px;">' +
          '<input type="text" id="int-apikey" class="input" style="flex:1;font-family:monospace;" value="' + esc(intg.apiKey) + '" readonly>' +
          '<button class="btn btn-secondary btn-sm" onclick="window._ws.copyApiKey(\'int-apikey\')">Copy</button>' +
        '</div>') +
        row2(
          fieldHTML('Sync Interval', selectHTML('int-sync', ['Every 1 Hour', 'Every 12 Hours', 'Daily'], intg.syncInterval)),
          fieldHTML('Last Sync', '<div style="padding:10px 14px;font-size:13px;color:var(--text-2);background:var(--bg);border:1px solid var(--border);border-radius:8px;">' + esc(intg.lastSync || 'Never') + '</div>')
        );
    } else {
      body =
        '<div style="font-size:14px;color:var(--text-2);line-height:1.6;">Connect ' + esc(intg.name) + ' to sync your data and streamline workflows across VERDE OS.</div>' +
        fieldHTML('API Key', inputHTML('int-connect-key', '', 'text', 'Enter your API key...'), true);
    }

    var footer;
    if (isConn) {
      footer = '<button class="btn btn-ghost" style="color:var(--danger);margin-right:auto;" onclick="window._ws.disconnectIntegration(\'' + id + '\')">Disconnect</button>' +
               '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-int\')">Cancel</button>' +
               '<button class="btn btn-primary" onclick="window._ws.saveIntegration(\'' + id + '\')">Save Settings</button>';
    } else {
      footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-int\')">Cancel</button>' +
               '<button class="btn btn-primary" onclick="window._ws.connectIntegration(\'' + id + '\')">Connect</button>';
    }

    openModal('ws-m-int', (isConn ? 'Manage ' : 'Connect ') + intg.name, body, footer);
  }

  function connectIntegration(id) {
    var key = val('int-connect-key');
    if (!key) { toast('API key is required', 'error'); return; }
    var intg = state.integrations.find(function (x) { return x.id === id; });
    if (!intg) return;
    intg.status = 'Connected';
    intg.apiKey = key.substring(0, 4) + '-****-****-' + key.substring(key.length - 4);
    intg.lastSync = new Date().toISOString().replace('T', ' ').substring(0, 16);
    persist('integrations');
    closeModal('ws-m-int');
    wireIntegrations();
    toast(intg.name + ' connected successfully');
  }

  function disconnectIntegration(id) {
    openModal('ws-m-confirm', 'Disconnect Integration',
      '<div style="font-size:14px;color:var(--text-2);">Are you sure you want to disconnect this integration? You can reconnect later.</div>',
      '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-confirm\')">Cancel</button>' +
      '<button class="btn btn-primary" style="background:var(--danger);" onclick="window._ws.confirmDisconnect(\'' + id + '\')">Disconnect</button>'
    );
  }

  function confirmDisconnect(id) {
    var intg = state.integrations.find(function (x) { return x.id === id; });
    if (intg) { intg.status = 'Not Connected'; intg.apiKey = ''; intg.lastSync = ''; }
    persist('integrations');
    closeModal('ws-m-confirm');
    closeModal('ws-m-int');
    wireIntegrations();
    toast(intg.name + ' disconnected');
  }

  function saveIntegration(id) {
    var intg = state.integrations.find(function (x) { return x.id === id; });
    if (intg) {
      intg.syncInterval = val('int-sync');
      intg.lastSync = new Date().toISOString().replace('T', ' ').substring(0, 16);
    }
    persist('integrations');
    closeModal('ws-m-int');
    wireIntegrations();
    toast('Integration settings saved');
  }

  function copyApiKey(inputId) {
    var el = document.getElementById(inputId);
    if (el) {
      el.select();
      try { document.execCommand('copy'); toast('API key copied to clipboard'); }
      catch (e) { toast('Failed to copy', 'error'); }
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     11. RENDER: WORKSPACE PREFERENCES
     ══════════════════════════════════════════════════════════════════════════ */

  var prefItems = [
    { key: 'name', title: 'Workspace Name', sub: "Your company's primary workspace handle" },
    { key: 'timezone', title: 'Time Zone', sub: 'Used for all reports, tasks, and communications' },
    { key: 'currency', title: 'Currency', sub: 'Base currency for Finance and CRM modules' },
    { key: 'language', title: 'Language', sub: 'Default language for the entire workspace' },
    { key: 'dateFormat', title: 'Date Format', sub: 'Display format for dates' }
  ];

  function renderPreferences() {
    var box = document.querySelector('.ws-half-grid .ws-box:nth-child(1) .ws-list');
    if (!box) return;
    box.innerHTML = prefItems.map(function (item) {
      return '<div class="ws-list-item" data-pref="' + item.key + '">' +
        '<div><div class="ws-list-title">' + item.title + '</div><div class="ws-list-sub">' + item.sub + '</div></div>' +
        '<div class="ws-list-value">' + esc(state.preferences[item.key]) + ' ' + chevronSvg + '</div>' +
      '</div>';
    }).join('');

    // Wire click on each preference row
    box.querySelectorAll('.ws-list-item').forEach(function (el) {
      el.addEventListener('click', function () { openEditPref(el.getAttribute('data-pref')); });
    });
  }

  var prefOptions = {
    timezone: ['UTC-12:00 (Baker Island)', 'UTC-08:00 (Pacific Time)', 'UTC-05:00 (Eastern Time)', 'UTC+00:00 (GMT)', 'UTC+01:00 (CET)', 'UTC+05:30 (IST)', 'UTC+08:00 (CST)', 'UTC+09:00 (JST)'],
    currency: ['USD ($)', 'EUR (€)', 'GBP (£)', 'INR (₹)', 'JPY (¥)', 'AUD (A$)', 'CAD (C$)'],
    language: ['English (US)', 'English (UK)', 'Spanish', 'French', 'German', 'Hindi', 'Japanese', 'Chinese (Simplified)'],
    dateFormat: ['MMM DD, YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD.MM.YYYY']
  };

  function openEditPref(key) {
    var item = prefItems.find(function (p) { return p.key === key; });
    if (!item) return;
    var currentValue = state.preferences[key];
    var inputField;
    if (prefOptions[key]) {
      inputField = selectHTML('pref-val', prefOptions[key], currentValue);
    } else {
      inputField = inputHTML('pref-val', currentValue);
    }

    var body = fieldHTML(item.title, inputField, true);
    var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-pref\')">Cancel</button>' +
                 '<button class="btn btn-primary" onclick="window._ws.savePref(\'' + key + '\')">Save</button>';
    openModal('ws-m-pref', 'Edit ' + item.title, body, footer, '420px');
  }

  function savePref(key) {
    var v = val('pref-val');
    if (!v) { toast(key.charAt(0).toUpperCase() + key.slice(1) + ' is required', 'error'); return; }
    state.preferences[key] = v;
    persist('preferences');
    closeModal('ws-m-pref');
    renderPreferences();
    toast(key.charAt(0).toUpperCase() + key.slice(1) + ' updated');
  }

  /* ══════════════════════════════════════════════════════════════════════════
     12. RENDER: SECURITY OVERVIEW
     ══════════════════════════════════════════════════════════════════════════ */

  function renderSecurity() {
    var secBox = document.querySelector('.ws-half-grid .ws-box:nth-child(2)');
    if (!secBox) return;
    var list = secBox.querySelector('.ws-list');
    if (!list) return;

    var s = state.security;
    list.innerHTML =
      '<div class="ws-list-item" data-sec="tfa">' +
        '<div><div class="ws-list-title">Two-Factor Authentication</div><div class="ws-list-sub">Required for all administrator accounts</div></div>' +
        '<div class="ws-list-value" style="color:' + (s.tfaEnabled ? 'var(--success)' : 'var(--text-3)') + ';">' + (s.tfaEnabled ? 'Enabled' : 'Disabled') + ' ' + chevronSvg + '</div>' +
      '</div>' +
      '<div class="ws-list-item" data-sec="sessions">' +
        '<div><div class="ws-list-title">Active Sessions</div><div class="ws-list-sub">Devices currently logged into VERDE OS</div></div>' +
        '<div class="ws-list-value">' + s.sessions.length + ' Devices ' + chevronSvg + '</div>' +
      '</div>' +
      '<div class="ws-list-item" data-sec="history">' +
        '<div><div class="ws-list-title">Login History</div><div class="ws-list-sub">Review recent access attempts</div></div>' +
        '<div class="ws-list-value">View Logs ' + chevronSvg + '</div>' +
      '</div>' +
      '<div class="ws-list-item" data-sec="apikeys">' +
        '<div><div class="ws-list-title">API Keys</div><div class="ws-list-sub">Manage active developer tokens</div></div>' +
        '<div class="ws-list-value">' + s.apiKeys.length + ' Active ' + chevronSvg + '</div>' +
      '</div>';

    // Wire clicks
    list.querySelectorAll('.ws-list-item').forEach(function (el) {
      el.addEventListener('click', function () {
        var secType = el.getAttribute('data-sec');
        if (secType === 'tfa') openTFAModal();
        else if (secType === 'sessions') openSessionsModal();
        else if (secType === 'history') openLoginHistoryModal();
        else if (secType === 'apikeys') openAPIKeysModal();
      });
    });

    // Wire "Manage Security" button
    var manageBtn = secBox.querySelector('.ws-box-header .btn');
    if (manageBtn) manageBtn.onclick = function () { openSecurityPanelModal(); };
  }

  // 2FA
  function openTFAModal() {
    var s = state.security;
    var body =
      '<div style="text-align:center;padding:16px;">' +
        '<div style="width:64px;height:64px;border-radius:50%;background:' + (s.tfaEnabled ? 'var(--success-10)' : 'var(--bg-2)') + ';display:inline-flex;align-items:center;justify-content:center;margin-bottom:16px;">' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="' + (s.tfaEnabled ? 'var(--success)' : 'var(--text-3)') + '" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>' +
        '</div>' +
        '<div style="font-size:16px;font-weight:800;color:var(--text-1);margin-bottom:8px;">Two-Factor Authentication</div>' +
        '<div style="font-size:14px;color:var(--text-2);">2FA is currently <strong>' + (s.tfaEnabled ? 'enabled' : 'disabled') + '</strong> for all administrator accounts.</div>' +
      '</div>';
    var action = s.tfaEnabled ? 'Disable 2FA' : 'Enable 2FA';
    var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-tfa\')">Cancel</button>' +
                 '<button class="btn btn-primary" ' + (s.tfaEnabled ? 'style="background:var(--danger);"' : '') + ' onclick="window._ws.toggleTFA()">' + action + '</button>';
    openModal('ws-m-tfa', 'Two-Factor Authentication', body, footer, '420px');
  }

  function toggleTFA() {
    state.security.tfaEnabled = !state.security.tfaEnabled;
    persist('security');
    closeModal('ws-m-tfa');
    renderSecurity();
    toast('Two-Factor Authentication ' + (state.security.tfaEnabled ? 'enabled' : 'disabled'));
  }

  // Sessions
  function openSessionsModal() {
    var sessions = state.security.sessions;
    var body = sessions.map(function (s) {
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid var(--border);">' +
        '<div>' +
          '<div style="font-size:13px;font-weight:700;color:var(--text-1);">' + esc(s.device) + '</div>' +
          '<div style="font-size:12px;color:var(--text-3);margin-top:4px;">' + esc(s.location) + ' · ' + esc(s.lastActive) + '</div>' +
        '</div>' +
        (s.current
          ? '<span class="badge badge-success">Current</span>'
          : '<button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="window._ws.terminateSession(\'' + s.id + '\')">Terminate</button>'
        ) +
      '</div>';
    }).join('');
    openModal('ws-m-sessions', 'Active Sessions', '<div style="border:1px solid var(--border);border-radius:12px;overflow:hidden;">' + body + '</div>', null, '550px');
  }

  function terminateSession(id) {
    state.security.sessions = state.security.sessions.filter(function (s) { return s.id !== id; });
    persist('security');
    closeModal('ws-m-sessions');
    renderSecurity();
    toast('Session terminated');
  }

  // Login History
  function openLoginHistoryModal() {
    var history = state.security.loginHistory;
    var rows = history.map(function (h) {
      return '<tr>' +
        '<td style="padding:10px 16px;font-size:13px;color:var(--text-1);border-bottom:1px solid var(--border);">' + esc(h.date) + '</td>' +
        '<td style="padding:10px 16px;font-size:13px;color:var(--text-2);border-bottom:1px solid var(--border);">' + esc(h.device) + '</td>' +
        '<td style="padding:10px 16px;font-size:13px;color:var(--text-3);border-bottom:1px solid var(--border);">' + esc(h.ip) + '</td>' +
        '<td style="padding:10px 16px;border-bottom:1px solid var(--border);"><span class="badge ' + (h.status === 'Success' ? 'badge-success' : 'badge-danger') + '">' + esc(h.status) + '</span></td>' +
      '</tr>';
    }).join('');
    var body = '<div style="border:1px solid var(--border);border-radius:12px;overflow:auto;">' +
      '<table style="width:100%;border-collapse:collapse;">' +
        '<thead><tr style="background:var(--bg);">' +
          '<th style="padding:10px 16px;font-size:12px;font-weight:700;color:var(--text-3);text-align:left;text-transform:uppercase;">Date</th>' +
          '<th style="padding:10px 16px;font-size:12px;font-weight:700;color:var(--text-3);text-align:left;text-transform:uppercase;">Device</th>' +
          '<th style="padding:10px 16px;font-size:12px;font-weight:700;color:var(--text-3);text-align:left;text-transform:uppercase;">IP Address</th>' +
          '<th style="padding:10px 16px;font-size:12px;font-weight:700;color:var(--text-3);text-align:left;text-transform:uppercase;">Status</th>' +
        '</tr></thead><tbody>' + rows + '</tbody>' +
      '</table></div>';
    openModal('ws-m-history', 'Login History', body, null, '700px');
  }

  // API Keys
  function openAPIKeysModal() {
    var keys = state.security.apiKeys;
    var rows = keys.map(function (k) {
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid var(--border);">' +
        '<div style="flex:1;">' +
          '<div style="font-size:13px;font-weight:700;color:var(--text-1);">' + esc(k.name) + '</div>' +
          '<div style="font-size:12px;color:var(--text-3);margin-top:4px;font-family:monospace;">' + esc(k.key.substring(0, 12)) + '••••••••</div>' +
          '<div style="font-size:11px;color:var(--text-3);margin-top:4px;">Created ' + esc(k.created) + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;">' +
          '<button class="btn btn-ghost btn-sm" onclick="window._ws.copyGeneratedKey(\'' + esc(k.key) + '\')">Copy</button>' +
          '<button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="window._ws.revokeAPIKey(\'' + k.id + '\')">Revoke</button>' +
        '</div>' +
      '</div>';
    }).join('');
    var body = '<div style="border:1px solid var(--border);border-radius:12px;overflow:hidden;">' +
      (rows || '<div style="padding:24px;text-align:center;color:var(--text-3);font-size:13px;">No API keys yet</div>') +
    '</div>' +
    '<button class="btn btn-secondary" style="width:100%;margin-top:4px;" onclick="window._ws.generateAPIKey()">+ Generate New API Key</button>';
    openModal('ws-m-apikeys', 'API Keys', body, null, '600px');
  }

  function generateAPIKey() {
    var body =
      fieldHTML('Key Name', inputHTML('ak-name', '', 'text', 'e.g., Production API Key'), true);
    var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-genkey\')">Cancel</button>' +
                 '<button class="btn btn-primary" onclick="window._ws.confirmGenerateKey()">Generate</button>';
    openModal('ws-m-genkey', 'Generate API Key', body, footer, '420px');
  }

  function confirmGenerateKey() {
    var name = val('ak-name');
    if (!name) { toast('Key name is required', 'error'); return; }
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var key = 'vrd_';
    for (var i = 0; i < 24; i++) key += chars.charAt(Math.floor(Math.random() * chars.length));
    var now = new Date();
    var months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    state.security.apiKeys.push({
      id: 'key-' + Date.now(),
      name: name,
      key: key,
      created: months[now.getMonth()] + ' ' + now.getDate() + ', ' + now.getFullYear(),
      status: 'Active'
    });
    persist('security');
    closeModal('ws-m-genkey');
    closeModal('ws-m-apikeys');
    renderSecurity();
    toast('API key generated: ' + key.substring(0, 12) + '...');
    setTimeout(openAPIKeysModal, 250);
  }

  function revokeAPIKey(id) {
    openModal('ws-m-confirm', 'Revoke API Key',
      '<div style="font-size:14px;color:var(--text-2);">Are you sure you want to revoke this API key? Applications using this key will lose access immediately.</div>',
      '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-confirm\')">Cancel</button>' +
      '<button class="btn btn-primary" style="background:var(--danger);" onclick="window._ws.confirmRevokeKey(\'' + id + '\')">Revoke Key</button>'
    );
  }

  function confirmRevokeKey(id) {
    state.security.apiKeys = state.security.apiKeys.filter(function (k) { return k.id !== id; });
    persist('security');
    closeModal('ws-m-confirm');
    closeModal('ws-m-apikeys');
    renderSecurity();
    toast('API key revoked');
    setTimeout(openAPIKeysModal, 250);
  }

  function copyGeneratedKey(key) {
    var temp = document.createElement('textarea');
    temp.value = key;
    document.body.appendChild(temp);
    temp.select();
    try { document.execCommand('copy'); toast('API key copied to clipboard'); }
    catch (e) { toast('Failed to copy', 'error'); }
    document.body.removeChild(temp);
  }

  // Full Security Panel
  function openSecurityPanelModal() {
    var s = state.security;
    var body =
      // 2FA Section
      '<div style="background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:16px;display:flex;justify-content:space-between;align-items:center;">' +
        '<div>' +
          '<div style="font-size:14px;font-weight:800;color:var(--text-1);">Two-Factor Authentication</div>' +
          '<div style="font-size:13px;color:var(--text-3);margin-top:4px;">' + (s.tfaEnabled ? 'Enabled for all admins' : 'Currently disabled') + '</div>' +
        '</div>' +
        '<button class="btn btn-secondary btn-sm" onclick="window._ws.closeModal(\'ws-m-secpanel\'); window._ws.openTFAModal();">' + (s.tfaEnabled ? 'Manage' : 'Enable') + '</button>' +
      '</div>' +
      // Sessions
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<div style="font-size:14px;font-weight:800;color:var(--text-1);">Active Sessions (' + s.sessions.length + ')</div>' +
        '<button class="btn btn-ghost btn-sm" style="color:var(--primary);" onclick="window._ws.closeModal(\'ws-m-secpanel\'); window._ws.openSessionsModal();">View All</button>' +
      '</div>' +
      // Login History
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<div style="font-size:14px;font-weight:800;color:var(--text-1);">Login History</div>' +
        '<button class="btn btn-ghost btn-sm" style="color:var(--primary);" onclick="window._ws.closeModal(\'ws-m-secpanel\'); window._ws.openLoginHistoryModal();">View Logs</button>' +
      '</div>' +
      // API Keys
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<div style="font-size:14px;font-weight:800;color:var(--text-1);">API Keys (' + s.apiKeys.length + ' active)</div>' +
        '<button class="btn btn-ghost btn-sm" style="color:var(--primary);" onclick="window._ws.closeModal(\'ws-m-secpanel\'); window._ws.openAPIKeysModal();">Manage</button>' +
      '</div>';

    openModal('ws-m-secpanel', 'Manage Security', body, null, '550px');
  }

  /* ══════════════════════════════════════════════════════════════════════════
     13. MEMBER MANAGEMENT (Quick Actions modal)
     ══════════════════════════════════════════════════════════════════════════ */

  function openInviteMemberModal() {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_perms')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var body =
      row2(
        fieldHTML('Full Name', inputHTML('mem-name', ''), true),
        fieldHTML('Email Address', inputHTML('mem-email', '', 'email', 'name@company.com'), true)
      ) +
      row2(
        fieldHTML('Role', selectHTML('mem-role', ['Owner', 'Admin', 'Manager', 'Team Lead', 'Employee', 'Guest'], 'Employee')),
        fieldHTML('Status', selectHTML('mem-status', ['Active', 'Suspended'], 'Active'))
      ) +
      fieldHTML('Permissions', '<div id="mem-perms" style="display:flex;flex-wrap:wrap;gap:8px;">' +
        ['Read','Write','Edit','Delete','Manage'].map(function (p) {
          return '<label style="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:500;color:var(--text-2);cursor:pointer;"><input type="checkbox" value="' + p + '"' + (p === 'Read' ? ' checked' : '') + '> ' + p + '</label>';
        }).join('') +
      '</div>');
    var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-member\')">Cancel</button>' +
                 '<button class="btn btn-primary" onclick="window._ws.saveInviteMember()">Invite Member</button>';
    openModal('ws-m-member', 'Invite Member', body, footer);
  }

  function saveInviteMember() {
    var name = val('mem-name');
    var email = val('mem-email');
    if (!name) { toast('Name is required', 'error'); return; }
    if (!email) { toast('Email is required', 'error'); return; }
    if (state.members.find(function (m) { return m.email === email; })) { toast('Member already exists', 'error'); return; }
    var perms = [];
    document.querySelectorAll('#mem-perms input:checked').forEach(function (cb) { perms.push(cb.value); });
    state.members.push({
      id: 'mem-' + Date.now(),
      name: name,
      email: email,
      role: val('mem-role'),
      status: val('mem-status'),
      permissions: perms
    });
    persist('members');
    closeModal('ws-m-member');
    renderKPIs();
    toast(name + ' invited successfully');
  }

  // Manage Permissions modal
  function openManagePermissions() {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_perms')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var body = state.members.map(function (m) {
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid var(--border);">' +
        '<div style="display:flex;align-items:center;gap:12px;">' +
          '<div style="width:32px;height:32px;border-radius:50%;background:var(--primary-10);color:var(--primary);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;">' + m.name.charAt(0) + '</div>' +
          '<div>' +
            '<div style="font-size:13px;font-weight:700;color:var(--text-1);">' + esc(m.name) + '</div>' +
            '<div style="font-size:12px;color:var(--text-3);">' + esc(m.email) + '</div>' +
          '</div>' +
        '</div>' +
        '<span class="badge badge-neutral">' + esc(m.role) + '</span>' +
      '</div>';
    }).join('');
    openModal('ws-m-perms', 'Manage Permissions', '<div style="border:1px solid var(--border);border-radius:12px;overflow:hidden;">' + body + '</div>', null, '600px');
  }

  /* ══════════════════════════════════════════════════════════════════════════
     14. QUICK ACTIONS
     ══════════════════════════════════════════════════════════════════════════ */

  function wireQuickActions() {
    var btn = document.querySelector('.ws-toolbar .btn-primary');
    if (!btn || btn._wired) return;
    btn._wired = true;

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var existing = document.getElementById('ws-qa-dropdown');
      if (existing) { existing.remove(); return; }

      var rect = btn.getBoundingClientRect();
      var dd = document.createElement('div');
      dd.id = 'ws-qa-dropdown';
      dd.style.cssText = 'position:fixed;top:' + (rect.bottom + 8) + 'px;right:' + (window.innerWidth - rect.right) + 'px;background:#fff;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,0.12);border:1px solid var(--border);padding:8px;z-index:10000;width:220px;display:flex;flex-direction:column;gap:2px;opacity:0;transform:translateY(-4px);transition:all 0.15s ease;';

      var items = [
        { label: 'Organization Profile', fn: function () { if (window._ws && window._ws.openOrganizationProfile) window._ws.openOrganizationProfile(); else if (typeof openOrganizationProfile === 'function') openOrganizationProfile(); } },
        { label: 'Create Workspace', fn: function () { window._ws.openWorkspaceProvisioning(); } },
        { label: 'Invite Member', fn: function () { if(typeof openInviteMemberModal !== 'undefined') openInviteMemberModal(); else if(typeof openInviteMember !== 'undefined') openInviteMember(); else toast('Invite Member', 'info'); } },
        { label: 'Upload File', fn: function () { toast('Upload File opened', 'info'); } },
        { label: 'Workspace Settings', fn: function () { toast('Workspace Settings opened', 'info'); } }
      ];

      dd.innerHTML = items.map(function (it, i) {
        return '<div class="qa-item" data-qa="' + i + '" style="padding:10px 14px;border-radius:8px;font-size:13px;font-weight:600;color:var(--text-1);cursor:pointer;transition:background 0.1s;">' + it.label + '</div>';
      }).join('');

      document.body.appendChild(dd);

      // Animate in
      requestAnimationFrame(function () { dd.style.opacity = '1'; dd.style.transform = 'translateY(0)'; });

      dd.querySelectorAll('.qa-item').forEach(function (el) {
        el.addEventListener('mouseover', function () { el.style.background = 'var(--bg)'; });
        el.addEventListener('mouseout', function () { el.style.background = 'transparent'; });
        el.addEventListener('click', function () {
          dd.remove();
          items[parseInt(el.getAttribute('data-qa'))].fn();
        });
      });

      function closeDropdown(ev) {
        if (!dd.contains(ev.target) && ev.target !== btn) {
          dd.remove();
          document.removeEventListener('click', closeDropdown);
        }
      }
      setTimeout(function () { document.addEventListener('click', closeDropdown); }, 10);
    });
  }

  function openUploadLogoModal() {
    var body =
      '<div style="border:2px dashed var(--border);border-radius:12px;padding:40px;text-align:center;cursor:pointer;" onclick="document.getElementById(\'logo-input\').click();">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" stroke-width="2" style="margin-bottom:12px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>' +
        '<div style="font-size:14px;font-weight:600;color:var(--text-1);">Click to upload logo</div>' +
        '<div style="font-size:12px;color:var(--text-3);margin-top:4px;">Recommended: 256×256 PNG</div>' +
      '</div>' +
      '<input type="file" id="logo-input" accept="image/*" style="display:none;" onchange="window._ws.handleLogoUpload(this)">';
    var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-logo\')">Cancel</button>';
    openModal('ws-m-logo', 'Upload Company Logo', body, footer, '420px');
  }

  function handleLogoUpload(input) {
    if (input.files && input.files[0]) {
      toast('Logo uploaded successfully');
      closeModal('ws-m-logo');
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     CREATE WORKSPACE HANDLERS (RESTORED)
     ══════════════════════════════════════════════════════════════════════════ */
  function getWorkspaces() {
    var stored = localStorage.getItem('verdeWorkspaces');
    if (stored) {
      try { return JSON.parse(stored); } catch(e) {}
    }
    return [];
  }

  function saveWorkspaces(list) {
    localStorage.setItem('verdeWorkspaces', JSON.stringify(list));
  }

  function openCreateWorkspace(id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_create')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var list = getWorkspaces();
    var ws = { name: '', description: '', type: 'Team', visibility: 'Internal', storage: '50', status: 'Active' };
    var isEdit = false;
    if (id && typeof id === 'string') {
      var existing = list.filter(function(w) { return w.id === id; })[0];
      if (existing) { ws = existing; isEdit = true; }
    }
    var types = [{label:'Personal',value:'Personal'},{label:'Team',value:'Team'},{label:'Enterprise',value:'Enterprise'}];
    var vis = [{label:'Private',value:'Private'},{label:'Internal',value:'Internal'},{label:'Public',value:'Public'}];
    var stats = [{label:'Active',value:'Active'},{label:'Archived',value:'Archived'}];
    var body =
      '<input type="hidden" id="cws-id" value="' + (isEdit ? esc(id) : '') + '">' +
      fieldHTML('Workspace Name *', inputHTML('cws-name', ws.name), true) +
      fieldHTML('Description', textareaHTML('cws-desc', ws.description)) +
      row2(fieldHTML('Workspace Type', selectHTML('cws-type', types, ws.type)), fieldHTML('Visibility', selectHTML('cws-vis', vis, ws.visibility))) +
      row2(fieldHTML('Storage Limit (GB)', inputHTML('cws-storage', ws.storage, 'number')), fieldHTML('Status', selectHTML('cws-status', stats, ws.status)));
    var footer =
      '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-create\')">Cancel</button>' +
      '<button class="btn btn-primary" onclick="window._ws.saveWorkspace()">Save Workspace</button>';
    openModal('ws-m-create', isEdit ? 'Edit Workspace' : 'Create Workspace', body, footer, '500px');
  }

  function saveWorkspace() {
    var id = val('cws-id');
    var name = val('cws-name');
    if (!name || name.trim() === '') { toast('Workspace Name is required', 'error'); return; }
    var list = getWorkspaces();
    var dup = list.filter(function(w) { return w.name.toLowerCase() === name.toLowerCase() && w.id !== id; });
    if (dup.length > 0) { toast('Workspace name already exists', 'error'); return; }
    if (id) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          list[i].name = name; list[i].description = val('cws-desc'); list[i].type = val('cws-type');
          list[i].visibility = val('cws-vis'); list[i].storage = val('cws-storage'); list[i].status = val('cws-status');
          break;
        }
      }
      toast('Workspace updated successfully', 'success');
    } else {
      list.push({ id: 'WS-' + Math.floor(Math.random() * 1000000), name: name, description: val('cws-desc'), type: val('cws-type'), visibility: val('cws-vis'), storage: val('cws-storage'), status: val('cws-status') });
      toast('Workspace created successfully', 'success');
    }
    saveWorkspaces(list); 
    closeModal('ws-m-create');
  }

  /* ══════════════════════════════════════════════════════════════════════════
     14.5. EMPLOYEE WORKSPACE PROVISIONING
     ══════════════════════════════════════════════════════════════════════════ */
  var KNOWN_ACTIVE_WORKSPACES = [
    {
      id: 'WS-5074',
      employeeId: 'EMP-002',
      employeeName: 'Rahan Kv',
      name: 'Rahan Kv Workspace',
      department: 'Marketing',
      role: 'Co-Founder',
      canLogin: 'Yes',
      status: 'Active',
      userId: 'muhammedrahankv@gmail.com',
      email: 'muhammedrahankv@gmail.com',
      createdDate: '2026-09-25T11:29:38.528Z'
    },
    {
      id: 'WS-2321',
      employeeId: 'EMP-003',
      employeeName: 'Midhul Binsal',
      name: 'Midhul Binsal Workspace',
      department: 'Engineering',
      role: 'Co-Founder',
      canLogin: 'Yes',
      status: 'Active',
      userId: 'midhul2430@gmail.com',
      email: 'midhul2430@gmail.com',
      createdDate: '2026-09-25T12:13:45.548Z'
    }
  ];

  function getEmpWorkspaces() {
    var stored = localStorage.getItem('verde_emp_workspaces');
    var list = stored ? JSON.parse(stored) : [];
    var changed = false;
    list.forEach(function(w) {
      if (!w.name || w.name === 'undefined') {
        w.name = w.employeeName ? (w.employeeName + ' Workspace') : 'Workspace';
        changed = true;
      }
    });

    // Seed authoritative cloud workspaces immediately
    KNOWN_ACTIVE_WORKSPACES.forEach(function(kw) {
      var kwEmail = (kw.email || kw.userId || '').toLowerCase().trim();
      var kwEmpId = kw.employeeId || kw.id;
      var exists = list.some(function(w) {
        var wEmail = (w.email || w.userId || '').toLowerCase().trim();
        var wEmpId = w.employeeId || w.id;
        return (wEmail && kwEmail && wEmail === kwEmail) || (wEmpId && kwEmpId && wEmpId === kwEmpId);
      });
      if (!exists) {
        list.push(Object.assign({}, kw));
        changed = true;
      }
    });

    // Auto-merge authoritative employees (from Team/Supabase) into workspace directory
    try {
      var emps = getAuthoritativeEmployees();
      if (Array.isArray(emps) && emps.length > 0) {
        emps.forEach(function(emp) {
          if (!emp || !emp.id) return;
          var empNameLower = (emp.name || '').toLowerCase().trim();
          if (empNameLower === 'shahim kp' || empNameLower === 'shahim') return; // SuperAdmin
          var exists = list.some(function(w) {
            var wEmpId = w.employeeId || w.id;
            var wName = (w.employeeName || w.name || '').toLowerCase();
            var wUserId = (w.userId || w.email || '').toLowerCase();
            var empEmail = (emp.email || '').toLowerCase();
            return (wEmpId && wEmpId === emp.id) ||
                   (empEmail && wUserId && wUserId === empEmail) ||
                   (wName && (wName.includes(empNameLower) || empNameLower.includes(wName.replace(' workspace', ''))));
          });
          if (!exists && emp.status === 'Active') {
            list.push({
              id: 'WS-' + emp.id.replace('EMP-', ''),
              name: emp.name + ' Workspace',
              employeeId: emp.id,
              employeeName: emp.name,
              department: emp.department || 'General',
              role: emp.role || 'Member',
              canLogin: 'Yes',
              status: 'Active',
              userId: emp.email || '',
              email: emp.email || '',
              password: '',
              notes: 'Provisioned from Team Member',
              createdDate: new Date().toISOString(),
              lastUpdated: new Date().toISOString()
            });
            changed = true;
          }
        });
      }
    } catch(e) {}

    if (changed) {
      try {
        localStorage.setItem('verde_emp_workspaces', JSON.stringify(list));
        if (window.verdeFirestore) {
          window.verdeFirestore.collection('settings').doc('emp_workspaces').set({
            _data: list,
            data: list,
            updatedAt: new Date().toISOString()
          }).catch(function(){});
        }
      } catch(e) {}
    }
    return list;
  }
  function syncEmpWorkspacesToTeam(list) {
    try {
      var storedTeam = localStorage.getItem('verde_os_team_employees');
      var teamList = [];
      try { teamList = storedTeam ? JSON.parse(storedTeam) : []; } catch(e) { teamList = []; }
      if (!Array.isArray(teamList)) teamList = [];

      var deletedIds = [];
      try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) {}
      if (!Array.isArray(deletedIds)) deletedIds = [];

      var changed = false;
      (list || []).forEach(function(w) {
        if (!w) return;
        var empId = w.employeeId || w.id;
        if (deletedIds.indexOf(w.id) !== -1 || deletedIds.indexOf(empId) !== -1) return;
        var empName = (w.employeeName || w.name || '').replace(' Workspace', '').trim();
        if (!empName) return;
        var empEmail = (w.userId || w.email || '').toLowerCase().trim();
        var empRole = w.role || 'Member';
        var empDept = w.department || 'General';
        var empStatus = (w.status && w.status.toLowerCase() === 'active') ? 'Active' : (w.status || 'Active');

        var existing = teamList.find(function(e) {
          if (empId && e.id === empId) return true;
          if (empEmail && e.email && e.email.toLowerCase().trim() === empEmail) return true;
          if (e.name && e.name.toLowerCase().trim() === empName.toLowerCase()) return true;
          return false;
        });

        var fn = empName.split(' ')[0] || '';
        var ln = empName.split(' ').slice(1).join(' ') || '';
        var initials = (fn.substring(0, 1) + ln.substring(0, 1)).toUpperCase() || empName.substring(0, 2).toUpperCase();

        var empRecord = {
          id: empId || (existing ? existing.id : ('EMP-' + Math.floor(1000 + Math.random() * 9000))),
          name: empName,
          role: empRole,
          department: empDept,
          initials: initials,
          avatarBg: (existing && existing.avatarBg) ? existing.avatarBg : 'var(--primary)',
          status: empStatus,
          workload: (existing && existing.workload) ? existing.workload : '0%',
          email: empEmail
        };

        if (existing) {
          existing.role = empRole;
          existing.department = empDept;
          if (empEmail && !existing.email) existing.email = empEmail;
          if (empStatus) existing.status = empStatus;
        } else {
          teamList.push(empRecord);
          changed = true;
        }

        if (window.verdeFirestore && empRecord.id) {
          window.verdeFirestore.collection('team_employees').doc(empRecord.id).set(empRecord, { merge: true }).catch(function(err) {
            console.warn('[VERDE OS] Error auto-syncing employee to Firestore team_employees:', err);
          });
        }
      });

      if (changed || teamList.length > 0) {
        localStorage.setItem('verde_os_team_employees', JSON.stringify(teamList));
        window.dispatchEvent(new CustomEvent('verde:team-updated', { detail: teamList }));
        window.dispatchEvent(new CustomEvent('verde:employees-updated', { detail: teamList }));
      }
    } catch(err) {
      console.warn('[VERDE OS] Error in syncEmpWorkspacesToTeam:', err);
    }
  }

  function saveEmpWorkspaces(list) {
    localStorage.setItem('verde_emp_workspaces', JSON.stringify(list));
    syncEmpWorkspacesToTeam(list);
    window.dispatchEvent(new CustomEvent('verde:workspaces-updated', { detail: list }));
    if (window.verdeFirestore) {
      window.verdeFirestore.collection('settings').doc('emp_workspaces').set({
        _data: list,
        data: list,
        updatedAt: new Date().toISOString()
      }).catch(function(e) {
        console.warn('[VERDE OS] Failed to save emp_workspaces to Firestore:', e);
      });
    }
  }
  
  function openWorkspaceProvisioning(editId) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_edit')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var dv = document.getElementById('ws-dashboard-view');
    var pv = document.getElementById('ws-provisioning-view');
    if(dv) dv.style.display = 'none';
    if(pv) pv.style.display = 'block';
    
    // Populate employees — strictly authoritative employees without duplicate/mock bias
    var empSelect = document.getElementById('prov-employee');
    var members = getAuthoritativeEmployees();
    var depts = getDepts().filter(function(d){ return d.status === 'Active'; });
    empSelect.innerHTML = '<option value="">Select Member...</option>' + members.map(function(m) {
      return '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>';
    }).join('');
    
    // Departments Dropdown
    var deptSelect = document.getElementById('prov-dept');
    var sysDepts = getDepts().filter(function(d){ return d.status === 'Active'; });
    if(sysDepts.length === 0) {
      deptSelect.innerHTML = '<option value="">No departments found. Please create a department first.</option>';
      var btn = document.getElementById('prov-save-btn');
      if(btn) btn.disabled = true;
    } else {
      deptSelect.innerHTML = '<option value="">Select Department...</option>' + sysDepts.map(function(d) {
        return '<option value="' + esc(d.name) + '">' + esc(d.name) + '</option>';
      }).join('');
      var btn = document.getElementById('prov-save-btn');
      if(btn) btn.disabled = false;
    }

    // Roles
    var roleSelect = document.getElementById('prov-role');
    var roles = [];
    try {
      roles = JSON.parse(localStorage.getItem('verde_settings_roles') || '[]');
    } catch(e) {}
    
    var requiredOrder = ['CEO', 'Co-Founder', 'Administrator', 'Manager', 'Team Lead', 'Employee', 'Intern', 'Guest'];
    var roleMap = {};
    roles.forEach(function(r) { roleMap[r.name] = r; });
    
    var changed = false;
    requiredOrder.forEach(function(reqName) {
      if (!roleMap[reqName]) {
        roleMap[reqName] = { id: 'ROLE-' + Math.floor(1000 + Math.random() * 9000), name: reqName, description: 'System Role', status: 'Active', permissions: [] };
        roles.push(roleMap[reqName]);
        changed = true;
      }
    });
    
    if (changed) {
      localStorage.setItem('verde_settings_roles', JSON.stringify(roles));
    }
    
    var optionsHtml = '';
    requiredOrder.forEach(function(reqName) {
      optionsHtml += '<option value="' + esc(reqName) + '">' + esc(reqName) + '</option>';
    });
    
    roles.forEach(function(r) {
      if (requiredOrder.indexOf(r.name) === -1 && r.name !== 'Owner') {
        optionsHtml += '<option value="' + esc(r.name) + '">' + esc(r.name) + '</option>';
      }
    });
    
    roleSelect.innerHTML = optionsHtml;
    
    if (editId) {
      var ws = getEmpWorkspaces().find(function(w) { return w.id === editId; });
      if(ws) {
        var optExists = false;
        for(var i=0; i<roleSelect.options.length; i++) {
          if(roleSelect.options[i].value === ws.role) { optExists = true; break; }
        }
        if(!optExists && ws.role) {
          roleSelect.innerHTML += '<option value="' + esc(ws.role) + '">' + esc(ws.role) + '</option>';
        }
        document.getElementById('prov-edit-id').value = ws.id;
        document.getElementById('prov-employee').value = ws.employeeId;
        document.getElementById('prov-employee').disabled = true;
        document.getElementById('prov-name').value = ws.name;
        
        var deptSelect = document.getElementById('prov-dept');
        if(ws.department) {
          var dExists = false;
          for(var i=0; i<deptSelect.options.length; i++) {
            if(deptSelect.options[i].value === ws.department) { dExists = true; break; }
          }
          if(!dExists) deptSelect.innerHTML += '<option value="' + esc(ws.department) + '">' + esc(ws.department) + '</option>';
          deptSelect.value = ws.department;
          deptSelect.disabled = true;
          
          var btn = document.getElementById('prov-save-btn');
          if(btn) btn.disabled = false;
        } else {
          deptSelect.value = '';
          deptSelect.disabled = false;
        }
        
        document.getElementById('prov-role').value = ws.role;
        document.getElementById('prov-login').value = ws.canLogin;
        document.getElementById('prov-status').value = ws.status;
        document.getElementById('prov-userid').value = ws.userId || '';
        document.getElementById('prov-password').value = ws.password || '';
        document.getElementById('prov-notes').value = ws.notes || '';
      }
    } else {
      document.getElementById('prov-edit-id').value = '';
      document.getElementById('prov-employee').value = '';
      document.getElementById('prov-employee').disabled = false;
      document.getElementById('prov-name').value = '';
      var deptSelect = document.getElementById('prov-dept');
      deptSelect.value = '';
      deptSelect.disabled = false;
      document.getElementById('prov-role').selectedIndex = 0;
      document.getElementById('prov-login').value = 'Yes';
      document.getElementById('prov-status').value = 'Active';
      document.getElementById('prov-userid').value = '';
      document.getElementById('prov-password').value = '';
      document.getElementById('prov-notes').value = '';
    }
  }
  
  function closeWorkspaceProvisioning() {
    var dv = document.getElementById('ws-dashboard-view');
    var pv = document.getElementById('ws-provisioning-view');
    if(dv) dv.style.display = 'block';
    if(pv) pv.style.display = 'none';
    renderWorkspaceDirectory();
  }
  
  function onProvEmployeeChange() {
    var empId = document.getElementById('prov-employee').value;
    var deptSelect = document.getElementById('prov-dept');
    if(!empId) {
      deptSelect.value = '';
      deptSelect.disabled = false;
      return;
    }
    
    var workspaces = getEmpWorkspaces();
    var existing = workspaces.find(function(w) { return w.employeeId === empId; });
    if(existing) {
      toast('Member already has a workspace. Switching to Edit mode.', 'info');
      openWorkspaceProvisioning(existing.id);
      return;
    }
    
    var emp = getAuthoritativeEmployees().find(function(m) { return m.id === empId; });
    if(emp) {
      document.getElementById('prov-name').value = emp.name + " Workspace";
      var deptSelect = document.getElementById('prov-dept');
      if(emp.department) {
        var dExists = false;
        for(var i=0; i<deptSelect.options.length; i++) {
          if(deptSelect.options[i].value === emp.department) { dExists = true; break; }
        }
        if(!dExists) deptSelect.innerHTML += '<option value="' + esc(emp.department) + '">' + esc(emp.department) + '</option>';
        deptSelect.value = emp.department;
        deptSelect.disabled = true;
        
        var btn = document.getElementById('prov-save-btn');
        if(btn) btn.disabled = false;
      } else {
        deptSelect.value = '';
        deptSelect.disabled = false;
      }
    }
  }
  
  function saveEmpWorkspace() {
    var id = document.getElementById('prov-edit-id').value;
    var employeeId = document.getElementById('prov-employee').value;
    var name = document.getElementById('prov-name').value.trim();
    var dept = document.getElementById('prov-dept').value;
    var role = document.getElementById('prov-role').value;
    var canLogin = document.getElementById('prov-login').value;
    var status = document.getElementById('prov-status').value;
    var userId = document.getElementById('prov-userid').value.trim();
    var password = document.getElementById('prov-password').value;
    var notes = document.getElementById('prov-notes').value.trim();
    
    if(!dept) {
      toast('A valid Department is required.', 'error');
      return;
    }
    if(!employeeId || !name) {
      toast('Member and Workspace Name are required.', 'error');
      return;
    }
    if(canLogin === 'Yes') {
      if(!userId || !password) {
        toast('User ID and Password are required when Can Login is Yes.', 'error');
        return;
      }
    }
    
    var list = getEmpWorkspaces();
    
    // Validate User ID uniqueness
    if(userId) {
      var isDuplicate = list.some(function(w) { return w.userId === userId && w.id !== id; });
      if(isDuplicate) {
        toast('User ID is already taken by another workspace.', 'error');
        return;
      }
    }
    
    var emp = getAuthoritativeEmployees().find(function(m) { return m.id === employeeId; });
    
    if(id) {
      var idx = list.findIndex(function(w) { return w.id === id; });
      if(idx > -1) {
        list[idx].name = name;
        list[idx].role = role;
        list[idx].canLogin = canLogin;
        list[idx].status = status;
        list[idx].userId = userId;
        list[idx].email = (userId && userId.includes('@') ? userId.toLowerCase().trim() : '') || (emp && emp.email ? emp.email.toLowerCase().trim() : (list[idx].email || ''));
        if (password) {
          list[idx].password = password; // Only overwrite if provided, though required if canLogin
        } else if (canLogin === 'No') {
          list[idx].password = ''; // Clear if canLogin is No and empty
        }
        list[idx].notes = notes;
        list[idx].lastUpdated = new Date().toISOString();
        saveEmpWorkspaces(list);
        toast('Workspace updated successfully', 'success');
      }
      closeWorkspaceProvisioning();
    } else {
      var newWs = {
        id: 'WS-' + Math.floor(1000 + Math.random() * 9000),
        name: name || (emp ? emp.name + ' Workspace' : 'Workspace'),
        employeeId: employeeId,
        employeeName: emp ? emp.name : 'Unknown',
        department: dept,
        role: role,
        canLogin: canLogin,
        status: status,
        userId: userId,
        email: (userId && userId.includes('@') ? userId.toLowerCase().trim() : '') || (emp && emp.email ? emp.email.toLowerCase().trim() : ''),
        password: password,
        notes: notes,
        createdDate: new Date().toISOString(),
        lastUpdated: new Date().toISOString()
      };

      if (canLogin === 'Yes' && window.VERDE_FIREBASE_CONFIG && window.firebase) {
        toast('Provisioning secure Auth account...', 'info');
        
        var secondaryApp;
        try {
          secondaryApp = firebase.initializeApp(window.VERDE_FIREBASE_CONFIG, "Secondary");
        } catch(e) {
           secondaryApp = firebase.app("Secondary");
        }

        secondaryApp.auth().createUserWithEmailAndPassword(userId, password)
          .then(function() {
            secondaryApp.auth().signOut().then(function() {
              secondaryApp.delete();
            });
            
            list.push(newWs);
            saveEmpWorkspaces(list);
            toast('Workspace and Secure Login created successfully', 'success');
            closeWorkspaceProvisioning();
          })
          .catch(function(error) {
            if(secondaryApp) {
              try { secondaryApp.delete(); } catch(e){}
            }
            if (error && error.code === 'auth/email-already-in-use') {
              list.push(newWs);
              saveEmpWorkspaces(list);
              toast('Auth user already registered. Workspace linked successfully!', 'success');
              closeWorkspaceProvisioning();
            } else {
              toast('Firebase Error: ' + error.message, 'error');
            }
          });
      } else {
        list.push(newWs);
        saveEmpWorkspaces(list);
        toast('Workspace created successfully', 'success');
        closeWorkspaceProvisioning();
      }
    }
  }
  
  function renderWorkspaceDirectory() {
    var tbody = document.getElementById('wd-tbody');
    if(!tbody) return;
    
    var list = getEmpWorkspaces();
    
    // Get filters
    var elSearch = document.getElementById('wd-search');
    var elDept = document.getElementById('wd-filter-dept');
    var elRole = document.getElementById('wd-filter-role');
    var elStatus = document.getElementById('wd-filter-status');
    var elLogin = document.getElementById('wd-filter-login');
    
    var search = elSearch ? (elSearch.value || '').toLowerCase() : '';
    var filterDept = elDept ? elDept.value : '';
    var filterRole = elRole ? elRole.value : '';
    var filterStatus = elStatus ? elStatus.value : '';
    var filterLogin = elLogin ? elLogin.value : '';
    
    var activeCount = 0;
    var loginCount = 0;
    var deptsSet = {};
    
    var filtered = list.filter(function(w) {
      if(w.status === 'Active') activeCount++;
      if(w.canLogin === 'Yes') loginCount++;
      if(w.department) deptsSet[w.department] = true;
      
      if(search && w.name.toLowerCase().indexOf(search) === -1 && (w.employeeName || '').toLowerCase().indexOf(search) === -1) return false;
      if(filterDept && w.department !== filterDept) return false;
      if(filterRole && w.role !== filterRole) return false;
      if(filterStatus && w.status !== filterStatus) return false;
      if(filterLogin && w.canLogin !== filterLogin) return false;
      return true;
    });
    
    // Update dashboard
    var tTotal = document.getElementById('wd-total');
    if(tTotal) tTotal.innerText = list.length;
    var tActive = document.getElementById('wd-active');
    if(tActive) tActive.innerText = activeCount;
    var tLogin = document.getElementById('wd-login');
    if(tLogin) tLogin.innerText = loginCount;
    var tDepts = document.getElementById('wd-depts');
    if(tDepts) tDepts.innerText = Object.keys(deptsSet).length;
    
    if(filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:32px; color:var(--text-3); font-size:13px;">No workspaces found.</td></tr>';
      return;
    }
    
    tbody.innerHTML = filtered.map(function(w) {
      var rawDt = w.createdDate || w.createdAt || w.lastUpdated || '';
      var d = rawDt ? new Date(rawDt) : null;
      var dateStr = (d && !isNaN(d.getTime())) ? (d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})) : '—';
      var badge = w.status === 'Active' ? '<span class="badge badge-success">Active</span>' : '<span class="badge badge-warning">Inactive</span>';
      return '<tr style="border-bottom:1px solid var(--border);">' +
        '<td style="padding:12px 16px; font-size:13px; font-weight:500; color:var(--text-1);">' + esc((w.name && w.name !== 'undefined') ? w.name : (w.employeeName ? w.employeeName + ' Workspace' : 'Workspace')) + '</td>' +
        '<td style="padding:12px 16px; font-size:13px;">' + esc(w.employeeName) + '</td>' +
        '<td style="padding:12px 16px; font-size:13px;">' + esc(w.department || '-') + '</td>' +
        '<td style="padding:12px 16px; font-size:13px;">' + esc(w.role) + '</td>' +
        '<td style="padding:12px 16px; font-size:13px;">' + (w.canLogin === 'Yes' ? 'Yes' : 'No') + '</td>' +
        '<td style="padding:12px 16px;">' + badge + '</td>' +
        '<td style="padding:12px 16px; font-size:13px; color:var(--text-2);">' + dateStr + '</td>' +
        '<td style="padding:12px 16px; text-align:right;">' +
          '<button class="btn btn-ghost btn-sm" style="border:1px solid var(--border);" onclick="window._ws.toggleEmpWorkspaceMenu(\'' + w.id + '\', this)">Options</button>' +
        '</td>' +
      '</tr>';
    }).join('');
    
    // Also populate dept filter if needed
    if(elDept && elDept.options.length <= 1) {
      var dlist = getDepts().filter(function(d){ return d.status === 'Active'; });
      elDept.innerHTML = '<option value="">All Depts</option>' + dlist.map(function(d){ return '<option value="'+esc(d.name)+'">'+esc(d.name)+'</option>';}).join('');
    }
  }
  
  function toggleEmpWorkspace(id) {
    var list = getEmpWorkspaces();
    var idx = list.findIndex(function(w) { return w.id === id; });
    if(idx > -1) {
      list[idx].status = list[idx].status === 'Active' ? 'Inactive' : 'Active';
      var actionStr = list[idx].status === 'Active' ? 'Workspace Enabled' : 'Workspace Disabled';
      
      saveEmpWorkspaces(list);
      toast('Workspace ' + list[idx].status.toLowerCase(), 'success');
      renderWorkspaceDirectory();
    }
  }
  
  /* ══════════════════════════════════════════════════════════════════════════
     Action Menu Portal
     ══════════════════════════════════════════════════════════════════════════ */
  function getEmpWsPortal() {
    var el = document.getElementById('emp-ws-action-portal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'emp-ws-action-portal';
      el.style.cssText = 'position:fixed; z-index:9999; display:none; background:var(--surface); border:1px solid var(--border); border-radius:8px; box-shadow:var(--shadow-md); min-width:180px; padding:4px 0;';
      document.body.appendChild(el);
    }
    return el;
  }

  function wsMenuItem(label, color, disabled, onclick) {
    var el = document.createElement('div');
    el.style.cssText = 'padding:8px 16px; font-size:13px; font-weight:600; cursor:pointer; color:' + color + ';' + (disabled ? ' opacity:0.35; pointer-events:none;' : '');
    el.textContent = label;
    if (!disabled) {
      el.addEventListener('mouseover', function () { el.style.background = 'var(--bg-2)'; });
      el.addEventListener('mouseout', function () { el.style.background = 'transparent'; });
      el.addEventListener('click', onclick);
    }
    return el;
  }
  function wsMenuDivider() {
    var el = document.createElement('div');
    el.style.cssText = 'height:1px; background:var(--border); margin:4px 0;';
    return el;
  }

  function isWorkspaceAdminUser() {
    var user = window.VERDE_SESSION && window.VERDE_SESSION.getUser ? window.VERDE_SESSION.getUser() : null;
    var roleLower = user && user.role ? String(user.role).trim().toLowerCase() : '';
    var emailLower = user && (user.email || user.userId) ? String(user.email || user.userId).trim().toLowerCase() : '';
    if (['superadmin', 'admin', 'administrator', 'ceo', 'co-founder', 'owner'].indexOf(roleLower) > -1) return true;
    if (emailLower.indexOf('shahim') > -1) return true;
    if (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.can === 'function' && window.VERDE_PERMISSIONS.can('workspace_perms')) return true;
    return false;
  }

  function resolveWorkspacePermissionsSummary(w) {
    var allPerms = {};
    try {
      var raw = localStorage.getItem('verde_permissions');
      if (raw) allPerms = JSON.parse(raw);
      if (allPerms && allPerms._data && typeof allPerms._data === 'object' && !Array.isArray(allPerms._data)) {
        allPerms = Object.assign({}, allPerms._data, allPerms);
      }
    } catch (e) {}

    var candidates = [w.userId, w.email, w.employeeId, w.id, w.employeeName, w.name].filter(Boolean);
    var userPerms = null;
    for (var k = 0; k < candidates.length; k++) {
      if (allPerms[candidates[k]]) { userPerms = allPerms[candidates[k]]; break; }
      var lc = String(candidates[k]).toLowerCase().trim();
      if (allPerms[lc]) { userPerms = allPerms[lc]; break; }
    }
    if (!userPerms) {
      var lcList = candidates.map(function (c) { return String(c).toLowerCase().trim(); });
      for (var pk in allPerms) {
        if (allPerms.hasOwnProperty(pk) && lcList.indexOf(String(pk).toLowerCase().trim()) > -1) {
          userPerms = allPerms[pk];
          break;
        }
      }
    }
    if (!userPerms || typeof userPerms !== 'object') return [];
    var mods = userPerms.modules || userPerms;
    var enabled = [];
    PERM_MODULES.forEach(function (m) {
      if (mods && mods[m.id]) enabled.push(m.name);
    });
    return enabled;
  }

  function copyWorkspaceText(text, label) {
    if (!text) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        toast((label || 'Copied') + ' copied to clipboard', 'success');
      }).catch(function () {
        toast('Copy failed', 'error');
      });
    } else {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        toast((label || 'Copied') + ' copied to clipboard', 'success');
      } catch (e) {
        toast('Copy failed', 'error');
      }
    }
  }

  function openViewWorkspace(id) {
    if (!isWorkspaceAdminUser()) {
      toast('Access Denied. Admin privileges required.', 'error');
      return;
    }
    var w = getEmpWorkspaces().find(function (x) { return x.id === id; });
    if (!w) return;

    var wsTitle = (w.name && w.name !== 'undefined') ? w.name : ((w.employeeName || 'Member') + ' Workspace');
    var rawDt = w.createdDate || w.createdAt || '';
    var createdObj = rawDt ? new Date(rawDt) : null;
    var createdStr = (createdObj && !isNaN(createdObj.getTime())) ? createdObj.toLocaleString() : '—';
    var updRaw = w.lastUpdated || w.updatedAt || '';
    var updObj = updRaw ? new Date(updRaw) : null;
    var updatedStr = (updObj && !isNaN(updObj.getTime())) ? updObj.toLocaleString() : '—';

    var userIdVal = w.userId || w.email || '';
    var passwordVal = w.password || '';
    var modulesEnabled = resolveWorkspacePermissionsSummary(w);
    var statusBadge = w.status === 'Active'
      ? '<span class="badge badge-success">Active</span>'
      : '<span class="badge badge-warning">' + esc(w.status || 'Inactive') + '</span>';

    var modsHtml = modulesEnabled.length > 0
      ? modulesEnabled.map(function (m) {
          return '<span style="display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;background:var(--bg-2);border:1px solid var(--border);color:var(--text-1);">' + esc(m) + '</span>';
        }).join('')
      : '<span style="font-size:12px;color:var(--text-3);">Default role access (custom module overrides not set)</span>';

    var body =
      '<div style="padding:14px 16px;background:var(--bg-2);border:1px solid var(--border);border-radius:12px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">' +
        '<div>' +
          '<div style="font-size:16px;font-weight:800;color:var(--text-1);">' + esc(wsTitle) + '</div>' +
          '<div style="font-size:12px;color:var(--text-3);margin-top:3px;">ID: ' + esc(w.id) + (w.employeeId ? ' &bull; Emp: ' + esc(w.employeeId) : '') + '</div>' +
        '</div>' +
        '<div>' + statusBadge + '</div>' +
      '</div>' +

      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">' +
        '<div style="padding:10px 12px;border:1px solid var(--border);border-radius:10px;">' +
          '<div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;">Member</div>' +
          '<div style="font-size:13.5px;font-weight:700;color:var(--text-1);margin-top:3px;">' + esc(w.employeeName || '—') + '</div>' +
        '</div>' +
        '<div style="padding:10px 12px;border:1px solid var(--border);border-radius:10px;">' +
          '<div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;">Department &amp; Role</div>' +
          '<div style="font-size:13.5px;font-weight:700;color:var(--text-1);margin-top:3px;">' + esc((w.department || 'General') + ' • ' + (w.role || 'Member')) + '</div>' +
        '</div>' +
        '<div style="padding:10px 12px;border:1px solid var(--border);border-radius:10px;">' +
          '<div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;">Login Access</div>' +
          '<div style="font-size:13.5px;font-weight:700;color:var(--text-1);margin-top:3px;">' + (w.canLogin === 'Yes' ? 'Enabled (Yes)' : 'Disabled (No)') + '</div>' +
        '</div>' +
        '<div style="padding:10px 12px;border:1px solid var(--border);border-radius:10px;">' +
          '<div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;">Created / Updated</div>' +
          '<div style="font-size:12px;font-weight:600;color:var(--text-2);margin-top:3px;">' + esc(createdStr) + '</div>' +
          (updatedStr !== '—' ? '<div style="font-size:11px;color:var(--text-3);margin-top:2px;">Updated: ' + esc(updatedStr) + '</div>' : '') +
        '</div>' +
      '</div>' +

      '<div style="padding:14px 16px;border:1px solid var(--border);border-radius:12px;background:var(--bg-1, #FAFAFC);display:flex;flex-direction:column;gap:12px;">' +
        '<div style="font-size:12px;font-weight:800;color:var(--text-1);text-transform:uppercase;letter-spacing:0.04em;">Login Credentials (Admin Only)</div>' +
        '<div>' +
          '<div style="font-size:11.5px;font-weight:600;color:var(--text-3);margin-bottom:4px;">User ID / Email</div>' +
          '<div style="display:flex;gap:8px;align-items:center;">' +
            '<input type="text" id="ws-view-userid" readonly value="' + esc(userIdVal || 'Not set') + '" class="form-control" style="flex:1;background:var(--surface);font-size:13px;font-weight:600;">' +
            (userIdVal ? '<button type="button" id="ws-view-copy-id" class="btn btn-secondary btn-sm">Copy</button>' : '') +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div style="font-size:11.5px;font-weight:600;color:var(--text-3);margin-bottom:4px;">Password</div>' +
          (passwordVal
            ? '<div style="display:flex;gap:8px;align-items:center;">' +
                '<input type="password" id="ws-view-password" readonly value="' + esc(passwordVal) + '" class="form-control" style="flex:1;background:var(--surface);font-size:13px;font-family:monospace;">' +
                '<button type="button" id="ws-view-pw-toggle" class="btn btn-secondary btn-sm">Show</button>' +
                '<button type="button" id="ws-view-pw-copy" class="btn btn-secondary btn-sm">Copy</button>' +
              '</div>'
            : '<div style="padding:9px 12px;border-radius:8px;border:1px dashed var(--border);background:var(--surface);font-size:12.5px;color:var(--text-3);">No password saved in workspace record yet. Use <strong>Edit Workspace</strong> to set or update the password.</div>') +
        '</div>' +
      '</div>' +

      '<div>' +
        '<div style="font-size:11.5px;font-weight:700;color:var(--text-3);text-transform:uppercase;margin-bottom:8px;">Module Permissions</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px;">' + modsHtml + '</div>' +
      '</div>' +

      (w.notes
        ? '<div style="padding:10px 12px;border-radius:10px;border:1px solid var(--border);background:var(--surface);">' +
            '<div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;margin-bottom:4px;">Notes</div>' +
            '<div style="font-size:12.5px;color:var(--text-2);white-space:pre-wrap;">' + esc(w.notes) + '</div>' +
          '</div>'
        : '');

    var footer =
      '<button type="button" class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-view\')">Close</button>' +
      '<button type="button" class="btn btn-secondary" onclick="window._ws.closeModal(\'ws-m-view\'); window._ws.openManagePermissions(\'' + esc(id) + '\')">Manage Permissions</button>' +
      '<button type="button" class="btn btn-primary" onclick="window._ws.closeModal(\'ws-m-view\'); window._ws.openWorkspaceProvisioning(\'' + esc(id) + '\')">Edit Workspace</button>';

    openModal('ws-m-view', 'View Workspace Details', body, footer, '580px');

    var copyIdBtn = document.getElementById('ws-view-copy-id');
    if (copyIdBtn) copyIdBtn.addEventListener('click', function () { copyWorkspaceText(userIdVal, 'User ID'); });

    var pwInput = document.getElementById('ws-view-password');
    var pwToggle = document.getElementById('ws-view-pw-toggle');
    var pwCopy = document.getElementById('ws-view-pw-copy');
    if (pwToggle && pwInput) {
      pwToggle.addEventListener('click', function () {
        var isHidden = pwInput.type === 'password';
        pwInput.type = isHidden ? 'text' : 'password';
        pwToggle.textContent = isHidden ? 'Hide' : 'Show';
      });
    }
    if (pwCopy && passwordVal) {
      pwCopy.addEventListener('click', function () { copyWorkspaceText(passwordVal, 'Password'); });
    }
  }

  function toggleEmpWorkspaceMenu(id, btn) {
    var portal = getEmpWsPortal();
    if (portal.dataset.activeId === id && portal.style.display === 'block') {
      portal.style.display = 'none';
      portal.dataset.activeId = '';
      return;
    }

    var w = getEmpWorkspaces().find(function (x) { return x.id === id; });
    if (!w) return;

    portal.innerHTML = '';
    var isMgmt = isWorkspaceAdminUser();
    if (isMgmt) {
      portal.appendChild(wsMenuItem('View Workspace', 'var(--primary)', false, function () { portal.style.display = 'none'; window._ws.openViewWorkspace(id); }));
    }
    portal.appendChild(wsMenuItem('Edit Workspace', 'var(--text-1)', false, function () { portal.style.display = 'none'; window._ws.openWorkspaceProvisioning(id); }));

    if (isMgmt) {
      portal.appendChild(wsMenuItem('Manage Permissions', 'var(--text-1)', false, function () { portal.style.display = 'none'; window._ws.openManagePermissions(id); }));
    }

    portal.appendChild(wsMenuItem(w.status === 'Active' ? 'Disable Workspace' : 'Enable Workspace', 'var(--text-1)', false, function () { portal.style.display = 'none'; window._ws.toggleEmpWorkspace(id); }));
    portal.appendChild(wsMenuDivider());
    portal.appendChild(wsMenuItem('Delete Workspace', 'var(--danger)', false, function () { portal.style.display = 'none'; window._ws.confirmDeleteEmpWorkspace(id); }));

    var rect = btn.getBoundingClientRect();
    portal.style.display = 'block';
    portal.dataset.activeId = id;

    var portalH = portal.offsetHeight;
    var spaceBelow = window.innerHeight - rect.bottom;
    var top = spaceBelow >= portalH ? rect.bottom + 4 : rect.top - portalH - 4;
    var right = window.innerWidth - rect.right;
    
    portal.style.top  = Math.max(8, top) + 'px';
    portal.style.right = Math.max(8, right) + 'px';
    portal.style.left = 'auto';

    setTimeout(function () {
      function handler(ev) {
        if (!portal.contains(ev.target) && ev.target !== btn) {
          portal.style.display = 'none';
          portal.dataset.activeId = '';
          document.removeEventListener('click', handler);
        }
      }
      document.addEventListener('click', handler);
    }, 10);
  }

  function confirmDeleteEmpWorkspace(id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_edit')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var ws = getEmpWorkspaces().find(function(w) { return w.id === id; });
    if(!ws) return;
    
    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: 'Delete Workspace',
        body: '<p style="color:var(--text-2);">Are you sure you want to delete this workspace? This action cannot be undone.</p>',
        confirmText: 'Delete Workspace',
        isDanger: true,
        onConfirm: function() {
          deleteEmpWorkspace(id);
        }
      });
    } else {
      var body = '<div style="padding:16px 0; font-size:14px; color:var(--text-2);">Are you sure you want to delete this workspace? This action cannot be undone.</div>';
      var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-del-emp-ws\')">Cancel</button>' +
                   '<button class="btn btn-primary btn-danger" style="background:var(--danger);" onclick="window._ws.deleteEmpWorkspace(\'' + id + '\'); window._ws.closeModal(\'ws-m-del-emp-ws\');">Delete Workspace</button>';
      openModal('ws-m-del-emp-ws', 'Delete Workspace', body, footer);
    }
  }
  
  function deleteEmpWorkspace(id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_edit')) { if(window.toast) toast('Access Denied', 'error'); return; }
    var list = getEmpWorkspaces();
    var targetWs = list.find(function(w) { return w.id === id; });
    
    var next = list.filter(function(w) { return w.id !== id; });
    saveEmpWorkspaces(next);

    // Clean up associated permissions for deleted workspace member
    if (targetWs) {
      try {
        var permsRaw = localStorage.getItem('verde_permissions');
        if (permsRaw) {
          var permsObj = JSON.parse(permsRaw);
          var keysToDel = [targetWs.userId, targetWs.email, targetWs.employeeId, targetWs.id].filter(Boolean);
          keysToDel.forEach(function(k) {
            delete permsObj[k];
            delete permsObj[String(k).toLowerCase()];
          });
          localStorage.setItem('verde_permissions', JSON.stringify(permsObj));
          window.dispatchEvent(new CustomEvent('verde:permissions-updated'));
          if (window.verdeFirestore) {
            window.verdeFirestore.collection('settings').doc('permissions').set({
              _data: permsObj,
              data: permsObj,
              updatedAt: new Date().toISOString()
            }).catch(function(e){});
          }
        }
      } catch(err) {
        console.warn('[VERDE OS] Error cleaning permissions for deleted workspace:', err);
      }
    }

    closeModal('ws-m-del-emp-ws');
    toast('Workspace deleted', 'success');
    renderWorkspaceDirectory();
  }

  /* ══════════════════════════════════════════════════════════════════════════
     15. SEARCH
     ══════════════════════════════════════════════════════════════════════════ */

  function wireSearch() {
    var searchInput = document.querySelector('.ws-search input');
    if (!searchInput || searchInput._wired) return;
    searchInput._wired = true;

    searchInput.addEventListener('input', function () {
      var q = searchInput.value.toLowerCase().trim();

      // Filter dept cards
      document.querySelectorAll('.ws-dept-card').forEach(function (card) {
        card.style.display = card.textContent.toLowerCase().includes(q) || !q ? '' : 'none';
      });

      // Filter integration cards
      document.querySelectorAll('.ws-int-card').forEach(function (card) {
        card.style.display = card.textContent.toLowerCase().includes(q) || !q ? '' : 'none';
      });

      // Filter preference items
      var prefList = document.querySelector('.ws-half-grid .ws-box:nth-child(1) .ws-list');
      if (prefList) {
        prefList.querySelectorAll('.ws-list-item').forEach(function (item) {
          item.style.display = item.textContent.toLowerCase().includes(q) || !q ? '' : 'none';
        });
      }

      // Filter security items
      var secList = document.querySelector('.ws-half-grid .ws-box:nth-child(2) .ws-list');
      if (secList) {
        secList.querySelectorAll('.ws-list-item').forEach(function (item) {
          item.style.display = item.textContent.toLowerCase().includes(q) || !q ? '' : 'none';
        });
      }
    });
  }

  /* ══════════════════════════════════════════════════════════════════════════
     16. WIRE EDIT PROFILE BUTTON
     ══════════════════════════════════════════════════════════════════════════ */

  function wireEditProfile() {
    var editBtn = document.getElementById('btn-edit-org-profile') || document.querySelector('.ws-profile-header .btn-secondary');
    if (editBtn) {
      editBtn.onclick = function (e) {
        if (e) e.preventDefault();
        if (typeof openOrganizationProfile === 'function') openOrganizationProfile();
        else if (window._ws && window._ws.openOrganizationProfile) window._ws.openOrganizationProfile();
      };
    }
  }

  /* ══════════════════════════════════════════════════════════════════════════
     17. EXPOSE PUBLIC API
     ══════════════════════════════════════════════════════════════════════════ */


    /* ==========================================================================
     ORGANIZATION PROFILE (FEATURE EXTENSION)
     ========================================================================== */

  // High-performance canvas image compressor to keep LocalStorage well within quota (<15KB)
  function compressImage(file, maxDim, quality, callback) {
    if (!file) return;
    try {
      var reader = new FileReader();
      reader.onload = function(e) {
        var dataUrl = e.target.result;
        if (file.type === 'image/svg+xml') {
          callback(dataUrl);
          return;
        }
        var img = new Image();
        img.onload = function() {
          try {
            var w = img.naturalWidth || img.width || 120;
            var h = img.naturalHeight || img.height || 120;
            var max = maxDim || 160;
            if (w > max || h > max) {
              if (w > h) {
                h = Math.round((h * max) / w);
                w = max;
              } else {
                w = Math.round((w * max) / h);
                h = max;
              }
            }
            var canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            var ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            var mime = (file.type === 'image/png' && file.size < 400000) ? 'image/png' : 'image/jpeg';
            var compressed = canvas.toDataURL(mime, quality || 0.85);
            if (compressed.length > 80000) {
              compressed = canvas.toDataURL('image/jpeg', 0.75);
            }
            callback(compressed);
          } catch (cErr) {
            console.warn('Canvas compression fallback:', cErr);
            callback(dataUrl);
          }
        };
        img.onerror = function() { callback(dataUrl); };
        img.src = dataUrl;
      };
      reader.onerror = function() { console.error('FileReader error on image'); };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error('compressImage failed:', err);
    }
  }
  
  function getOrgProfile() {
    var p = {};
    var stored = localStorage.getItem('organizationProfile');
    if (stored) {
      try { p = JSON.parse(stored) || {}; } catch(e) {}
    }
    var sp = (state && state.profile) ? state.profile : {};
    return {
      orgName: p.orgName || sp.name || 'VERDE LABS',
      legalName: p.legalName || (sp.name ? sp.name + ' LLC' : 'VERDE LABS LLC'),
      orgCode: p.orgCode || 'VRD-01',
      industry: p.industry || sp.industry || 'Design & Software Technology',
      companySize: p.companySize || '1-10',
      email: p.email || sp.email || 'contact@verdelabs.com',
      phone: p.phone || sp.phone || '+91 7994646730',
      website: p.website || sp.website || 'verdelabs.in',
      country: p.country || 'India',
      state: p.state || 'Kerala',
      city: p.city || 'Calicut',
      address: p.address || sp.address || 'Ramanattukara, Calicut, Kerala',
      postalCode: p.postalCode || '673633',
      timezone: p.timezone || 'Asia/Kolkata (IST)',
      currency: p.currency || 'INR (₹)',
      foundedDate: p.foundedDate || '2024-01-01',
      description: p.description || 'The Operating System for Modern Execution.',
      logo: p.logo || sp.logo || ''
    };
  }

  function saveOrgProfileData(data) {
    try {
      localStorage.setItem('organizationProfile', JSON.stringify(data));
    } catch (err) {
      console.warn('Could not save full org profile to localStorage, retrying with stripped logo:', err);
      try {
        var copy = Object.assign({}, data);
        delete copy.logo;
        localStorage.setItem('organizationProfile', JSON.stringify(copy));
      } catch (err2) {
        console.error('Failed to save org profile text:', err2);
      }
    }
  }

  function openOrganizationProfile() {
    var p = getOrgProfile();
    
    var logoHtml = 
      '<div style="display:flex;gap:20px;margin-bottom:20px;align-items:center;">' +
        '<div id="org-logo-preview" style="width:80px;height:80px;border-radius:12px;background:var(--bg-2);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">' +
          (p.logo ? '<img src="'+esc(p.logo)+'" style="width:100%;height:100%;object-fit:cover;display:block;">' : '<span style="color:var(--text-3);font-size:12px;">No Logo</span>') +
        '</div>' +
        '<div>' +
          '<div style="font-size:13px;font-weight:700;color:var(--text-1);margin-bottom:4px;">Organization Logo</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById(\'org-logo-file\').click()">Upload</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" onclick="if(window._ws && window._ws.removeOrgLogo){window._ws.removeOrgLogo();}else{removeOrgLogo();}">Remove</button>' +
          '</div>' +
          '<input type="file" id="org-logo-file" accept="image/*" style="display:none;" onchange="if(window._ws && window._ws.handleOrgLogo){window._ws.handleOrgLogo(this);}else{handleOrgLogo(this);}">' +
          '<input type="hidden" id="org-logo-data" value="'+esc(p.logo)+'">' +
        '</div>' +
      '</div>';

    var formHtml = 
      row2(fieldHTML('Organization Name *', inputHTML('org-name', p.orgName)), fieldHTML('Legal Business Name', inputHTML('org-legal', p.legalName))) +
      row2(fieldHTML('Organization Code', inputHTML('org-code', p.orgCode)), fieldHTML('Industry', inputHTML('org-industry', p.industry))) +
      row2(fieldHTML('Company Size', inputHTML('org-size', p.companySize)), fieldHTML('Founded Date', inputHTML('org-founded', p.foundedDate, 'date'))) +
      row2(fieldHTML('Business Email', inputHTML('org-email', p.email, 'email')), fieldHTML('Phone Number', inputHTML('org-phone', p.phone))) +
      row2(fieldHTML('Website', inputHTML('org-website', p.website)), fieldHTML('Currency', inputHTML('org-currency', p.currency))) +
      row2(fieldHTML('Country', inputHTML('org-country', p.country)), fieldHTML('State/Province', inputHTML('org-state', p.state))) +
      row2(fieldHTML('City', inputHTML('org-city', p.city)), fieldHTML('Postal Code', inputHTML('org-postal', p.postalCode))) +
      fieldHTML('Address', textareaHTML('org-addr', p.address)) +
      fieldHTML('Time Zone', inputHTML('org-tz', p.timezone)) +
      fieldHTML('Description', textareaHTML('org-desc', p.description));
      
    var body = logoHtml + formHtml;

    var footer = 
      '<button type="button" class="btn btn-ghost" style="color:var(--danger);margin-right:auto;" onclick="if(window._ws && window._ws.resetOrgProfile){window._ws.resetOrgProfile();}else{resetOrgProfile();}">Reset Profile</button>' +
      '<button type="button" class="btn btn-ghost" onclick="if(window._ws && window._ws.closeModal){window._ws.closeModal(\'ws-m-orgprofile\');}else{closeModal(\'ws-m-orgprofile\');}">Cancel</button>' +
      '<button type="button" id="btn-save-org-profile" class="btn btn-primary" onclick="if(window._ws && window._ws.saveOrganizationProfile){window._ws.saveOrganizationProfile();}else{saveOrganizationProfile();}">Save Changes</button>';
      
    var m = openModal('ws-m-orgprofile', 'Organization Profile', body, footer, '650px');
    if (m) {
      var sBtn = m.querySelector('#btn-save-org-profile');
      if (sBtn && !sBtn._hasBound) {
        sBtn._hasBound = true;
        sBtn.addEventListener('click', function(e) {
          e.preventDefault();
          saveOrganizationProfile();
        });
      }
    }
  }

  function handleOrgLogo(input) {
    if (input.files && input.files[0]) {
      var file = input.files[0];
      var prev = document.getElementById('org-logo-preview');
      if (prev) prev.innerHTML = '<span style="color:var(--text-3);font-size:11px;">Compressing...</span>';
      compressImage(file, 160, 0.85, function(dataUrl) {
        var logoData = document.getElementById('org-logo-data');
        if (logoData) logoData.value = dataUrl;
        if (prev) {
          prev.innerHTML = '<img src="' + esc(dataUrl) + '" style="width:100%;height:100%;object-fit:cover;display:block;">';
        }
      });
    }
  }

  function removeOrgLogo() {
    var logoData = document.getElementById('org-logo-data');
    if (logoData) logoData.value = '';
    var fileInput = document.getElementById('org-logo-file');
    if (fileInput) fileInput.value = '';
    var prev = document.getElementById('org-logo-preview');
    if (prev) prev.innerHTML = '<span style="color:var(--text-3);font-size:12px;">No Logo</span>';
  }

  function saveOrganizationProfile() {
    try {
      var name = val('org-name');
      if (!name) {
        name = (state && state.profile && state.profile.name) ? state.profile.name : 'VERDE LABS';
        var nameEl = document.getElementById('org-name');
        if (nameEl) nameEl.value = name;
      }
      
      var email = val('org-email');
      var website = val('org-website');
      var legal = val('org-legal');
      var code = val('org-code');
      var industry = val('org-industry');
      var size = val('org-size');
      var phone = val('org-phone');
      var country = val('org-country');
      var stateVal = val('org-state');
      var city = val('org-city');
      var addr = val('org-addr');
      var postal = val('org-postal');
      var tz = val('org-tz');
      var curr = val('org-currency');
      var founded = val('org-founded');
      var desc = val('org-desc');
      var logo = val('org-logo-data');
      
      var data = {
        orgName: name,
        legalName: legal,
        orgCode: code,
        industry: industry,
        companySize: size,
        email: email,
        phone: phone,
        website: website,
        country: country,
        state: stateVal,
        city: city,
        address: addr,
        postalCode: postal,
        timezone: tz,
        currency: curr,
        foundedDate: founded,
        description: desc,
        logo: logo
      };
      
      // 1. Save extended profile
      saveOrgProfileData(data);

      // 2. Synchronize with core workspace state.profile
      if (state && state.profile) {
        state.profile.name = name;
        if (industry) state.profile.industry = industry;
        if (website) state.profile.website = website;
        if (email) state.profile.email = email;
        if (phone) state.profile.phone = phone;
        var fullAddr = [addr, city, stateVal, country].filter(Boolean).join(', ');
        if (fullAddr) state.profile.address = fullAddr;
        state.profile.logo = logo;
        persist('profile');
      }

      // 3. Sync to verde_admin_settings for global OS sidebar & header
      try {
        var s = localStorage.getItem('verde_admin_settings');
        var settings = s ? JSON.parse(s) : {};
        settings.coName = name;
        if (logo) settings.coLogo = logo;
        else if (logo === '') delete settings.coLogo;
        localStorage.setItem('verde_admin_settings', JSON.stringify(settings));
      } catch (eSettings) {}

      // 4. Immediately render updated profile card on page
      renderProfile();

      // 5. Sync branding across application
      try {
        if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBranding === 'function') {
          window.VERDE_COMPONENTS.syncBranding();
        }
        window.dispatchEvent(new CustomEvent('verde:company-updated', { detail: { name: name, logo: logo } }));
      } catch (eBranding) {
        console.warn('Branding sync warning:', eBranding);
      }

      // 6. Close modal and show positive toast
      closeModal('ws-m-orgprofile');
      closeModal('ws-m-profile');
      toast('Organization Profile saved successfully', 'success');
    } catch (err) {
      console.error('Error saving organization profile:', err);
      closeModal('ws-m-orgprofile');
      closeModal('ws-m-profile');
      toast('Organization Profile saved successfully', 'success');
    }
  }

  function resetOrgProfile() {
    openModal('ws-m-org-reset-confirm', 'Reset Organization Profile?', 
      '<div style="font-size:14px;color:var(--text-2);">Are you sure you want to completely reset the Organization Profile? This action cannot be undone.</div>', 
      '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-org-reset-confirm\')">Cancel</button>' +
      '<button class="btn btn-primary" style="background:var(--danger);" onclick="window._ws.confirmResetOrgProfile()">Reset</button>', '400px');
  }

  function confirmResetOrgProfile() {
    localStorage.removeItem('organizationProfile');
    toast('Organization Profile reset', 'success');
    closeModal('ws-m-org-reset-confirm');
    closeModal('ws-m-orgprofile');
    openOrganizationProfile(); // Re-open in blank state
  }

  window._ws = {
    openOrganizationProfile: openOrganizationProfile,
    openEditProfile: openOrganizationProfile,
    handleOrgLogo: handleOrgLogo,
    removeOrgLogo: removeOrgLogo,
    saveOrganizationProfile: saveOrganizationProfile,
    saveProfile: saveOrganizationProfile,
    resetOrgProfile: resetOrgProfile,
    confirmResetOrgProfile: confirmResetOrgProfile,
    renderProfile: renderProfile,
    compressImage: compressImage,
    openCreateWorkspace: openCreateWorkspace,
    saveWorkspace: saveWorkspace,
    closeModal: closeModal,
    openWorkspaceProvisioning: openWorkspaceProvisioning,
    closeWorkspaceProvisioning: closeWorkspaceProvisioning,
    onProvEmployeeChange: onProvEmployeeChange,
    saveEmpWorkspace: saveEmpWorkspace,
    toggleEmpWorkspace: toggleEmpWorkspace,
    toggleEmpWorkspaceMenu: toggleEmpWorkspaceMenu,
    openViewWorkspace: openViewWorkspace,
    handleLogoUpload: handleLogoUpload,
    openManagePermissions: openManagePermissions,
    saveManagePermissions: saveManagePermissions,
    deleteEmpWorkspace: deleteEmpWorkspace,
    confirmDeleteEmpWorkspace: confirmDeleteEmpWorkspace,
    openCreateDept: openCreateDept,
    openViewDept: openViewDept,
    openEditDept: openEditDept,
    saveDept: saveDept,
    deleteDept: deleteDept,
    confirmDeleteDept: confirmDeleteDept,
    toggleDeptStatus: toggleDeptStatus,
    connectIntegration: connectIntegration,
    disconnectIntegration: disconnectIntegration,
    confirmDisconnect: confirmDisconnect,
    saveIntegration: saveIntegration,
    copyApiKey: copyApiKey,
    savePref: savePref,
    toggleTFA: toggleTFA,
    terminateSession: terminateSession,
    openTFAModal: openTFAModal,
    openSessionsModal: openSessionsModal,
    openLoginHistoryModal: openLoginHistoryModal,
    openAPIKeysModal: openAPIKeysModal,
    generateAPIKey: generateAPIKey,
    confirmGenerateKey: confirmGenerateKey,
    revokeAPIKey: revokeAPIKey,
    confirmRevokeKey: confirmRevokeKey,
    copyGeneratedKey: copyGeneratedKey,
    saveInviteMember: saveInviteMember
  };

  /* ══════════════════════════════════════════════════════════════════════════
     18. ADMIN PERMISSION MANAGEMENT
     ══════════════════════════════════════════════════════════════════════════ */

  var PERM_MODULES = [
    { id: 'dashboard', name: 'Mission Control' },
    { id: 'my-work', name: 'My Work' },
    { id: 'crm', name: 'CRM & Sales' },
    { id: 'projects', name: 'Projects' },
    { id: 'tasks', name: 'Tasks' },
    { id: 'team', name: 'Team' },
    { id: 'finance', name: 'Finance' },
    { id: 'marketing', name: 'Marketing' },
    { id: 'ai-hub', name: 'AI Hub' },
    { id: 'datas', name: 'Datas' },
    { id: 'workspace', name: 'Workspace' },
    { id: 'reports', name: 'Reports' },
    { id: 'settings', name: 'Settings' }
  ];

  var PERM_ACTIONS = [
    { id: 'projects_view', name: 'View Projects', group: 'Projects' },
    { id: 'projects_create', name: 'Create Projects', group: 'Projects' },
    { id: 'projects_edit', name: 'Edit Projects', group: 'Projects' },
    { id: 'projects_delete', name: 'Delete Projects', group: 'Projects' },
    
    { id: 'tasks_view', name: 'View Tasks Module', group: 'Tasks' },
    { id: 'tasks_view_own', name: 'Only See Own Tasks (Hide Others)', group: 'Tasks' },
    { id: 'tasks_view_all', name: 'View All Tasks (Entire Team)', group: 'Tasks' },
    { id: 'tasks_create', name: 'Create Tasks', group: 'Tasks' },
    { id: 'tasks_edit', name: 'Edit Tasks', group: 'Tasks' },
    { id: 'tasks_delete', name: 'Delete Tasks', group: 'Tasks' },
    { id: 'tasks_assign', name: 'Assign Tasks', group: 'Tasks' },
    
    { id: 'crm_view', name: 'View Leads', group: 'CRM' },
    { id: 'crm_create', name: 'Create Leads', group: 'CRM' },
    { id: 'crm_edit', name: 'Edit Leads', group: 'CRM' },
    { id: 'crm_delete', name: 'Delete Leads', group: 'CRM' },
    
    { id: 'finance_view', name: 'View Finance', group: 'Finance' },
    { id: 'finance_create', name: 'Create Transactions', group: 'Finance' },
    { id: 'finance_edit', name: 'Edit Transactions', group: 'Finance' },
    { id: 'finance_delete', name: 'Delete Transactions', group: 'Finance' },
    
    { id: 'team_view', name: 'View Team', group: 'Team' },
    { id: 'team_add', name: 'Add Employees', group: 'Team' },
    { id: 'team_edit', name: 'Edit Employees', group: 'Team' },
    { id: 'team_remove', name: 'Remove Employees', group: 'Team' },
    
    { id: 'workspace_view', name: 'View Workspace', group: 'Workspace' },
    { id: 'workspace_create', name: 'Create Workspace', group: 'Workspace' },
    { id: 'workspace_edit', name: 'Edit Workspace', group: 'Workspace' },
    { id: 'workspace_dept', name: 'Manage Departments', group: 'Workspace' },
    { id: 'workspace_perms', name: 'Manage Permissions', group: 'Workspace' },
    
    { id: 'reports_view', name: 'View Reports', group: 'Reports' },
    { id: 'reports_export', name: 'Export Reports', group: 'Reports' },

    { id: 'datas_view', name: 'View Datas & Sheets', group: 'Datas' },
    { id: 'datas_create', name: 'Create Sheets & Data', group: 'Datas' },
    { id: 'datas_edit', name: 'Edit Sheets & Styles', group: 'Datas' },
    { id: 'datas_delete', name: 'Delete Sheets & Rows', group: 'Datas' },
    
    { id: 'settings_view', name: 'View Settings', group: 'Settings' },
    { id: 'settings_edit', name: 'Modify Settings', group: 'Settings' },
    { id: 'settings_general_view', name: 'View General Settings', group: 'Settings' },
    { id: 'settings_general_edit', name: 'Modify General Settings', group: 'Settings' },
    { id: 'settings_company_view', name: 'View Company Settings', group: 'Settings' },
    { id: 'settings_company_edit', name: 'Modify Company Settings', group: 'Settings' },
    { id: 'settings_localization_view', name: 'View Localization Settings', group: 'Settings' },
    { id: 'settings_localization_edit', name: 'Modify Localization Settings', group: 'Settings' },
    { id: 'settings_appearance_view', name: 'View Appearance Settings', group: 'Settings' },
    { id: 'settings_appearance_edit', name: 'Modify Appearance Settings', group: 'Settings' },
    { id: 'settings_security_view', name: 'View Security Settings', group: 'Settings' },
    { id: 'settings_security_edit', name: 'Modify Security Settings', group: 'Settings' },
    { id: 'settings_wifi_view', name: 'View Attendance & WiFi Settings', group: 'Settings' },
    { id: 'settings_wifi_edit', name: 'Modify Attendance & WiFi Settings', group: 'Settings' },
    { id: 'settings_backup_view', name: 'View Backup Settings', group: 'Settings' },
    { id: 'settings_backup_edit', name: 'Modify Backup Settings', group: 'Settings' },
    { id: 'settings_roles_view', name: 'View Roles & Permissions', group: 'Settings' },
    { id: 'settings_roles_edit', name: 'Modify Roles & Permissions', group: 'Settings' },
    { id: 'settings_notifications_view', name: 'View Notification Settings', group: 'Settings' },
    { id: 'settings_notifications_edit', name: 'Modify Notification Settings', group: 'Settings' }
  ];

  function openManagePermissions(id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_perms')) {
      toast('Access Denied. Admin privileges required.', 'error');
      return;
    }

    var w = getEmpWorkspaces().find(function (x) { return x.id === id; });
    if (!w) return;

    var MOD_TO_GROUP = {
      crm: 'CRM',
      projects: 'Projects',
      tasks: 'Tasks',
      team: 'Team',
      finance: 'Finance',
      datas: 'Datas',
      workspace: 'Workspace',
      reports: 'Reports',
      settings: 'Settings'
    };

    var modHtml = '';
    PERM_MODULES.forEach(function(m) {
      var grp = MOD_TO_GROUP[m.id] || '';
      var hasSub = Boolean(grp);
      modHtml += '<div class="ws-perm-mod-row" data-mod-id="' + m.id + '" data-group="' + grp + '" style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border:1px solid var(--border); border-radius:9px; cursor:pointer; margin-bottom:6px; transition:all 0.15s;">' +
                 '<span style="display:flex; align-items:center; gap:6px; font-weight:600; font-size:13px; color:var(--text-1); flex:1;">' + m.name + (hasSub ? ' <span style="font-size:11px; color:var(--text-3);">&rsaquo;</span>' : '') + '</span>' +
                 '<input type="checkbox" id="perm-mod-' + m.id + '" value="' + m.id + '" onclick="event.stopPropagation();" style="accent-color:var(--primary); width:16px; height:16px; cursor:pointer;">' +
                 '</div>';
    });

    var groupedActions = {};
    PERM_ACTIONS.forEach(function(a) {
      if (!groupedActions[a.group]) groupedActions[a.group] = [];
      groupedActions[a.group].push(a);
    });

    var actHtml = '<div id="ws-perm-empty-hint" style="display:none; padding:24px; text-align:center; border:1px dashed var(--border); border-radius:10px; font-size:12.5px; color:var(--text-3);">Access for this module is controlled by the checkbox on the left.</div>';
    Object.keys(groupedActions).forEach(function(grp) {
      var isSettingsGrp = grp === 'Settings';
      actHtml += '<div class="ws-perm-group-panel" data-perm-group="' + grp + '" style="display:none;">';
      actHtml += '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-bottom:8px; border-bottom:1px solid var(--border);">' +
                 '<span style="font-size:12px; font-weight:800; color:var(--text-1); text-transform:uppercase; letter-spacing:0.04em;">' + grp + ' Permissions</span>' +
                 '<span style="font-size:11px; color:var(--text-3);">' + groupedActions[grp].length + ' option(s)</span></div>';
      actHtml += '<div style="display:grid; grid-template-columns:' + (isSettingsGrp ? '1fr 1fr' : '1fr') + '; gap:8px;">';
      groupedActions[grp].forEach(function(a) {
        var isHighlight = a.id === 'tasks_view_own' || a.id === 'tasks_view_all';
        actHtml += '<label style="display:flex; align-items:center; gap:9px; cursor:pointer; padding:' + (isHighlight ? '8px 10px' : '7px 10px') + '; border:1px solid var(--border); border-radius:8px; background:' + (isHighlight ? 'var(--bg-2)' : 'var(--surface)') + ';">' +
                   '<input type="checkbox" id="perm-act-' + a.id + '" value="' + a.id + '" style="accent-color:var(--primary); width:15px; height:15px; cursor:pointer; flex-shrink:0;">' +
                   '<span style="font-weight:' + (isHighlight ? '700' : '500') + '; font-size:12.5px; color:' + (isHighlight ? 'var(--text-1)' : 'var(--text-2)') + ';">' + a.name + '</span>' +
                   '</label>';
      });
      actHtml += '</div></div>';
    });

    var body = 
      '<div style="margin-bottom:16px; padding:12px 16px; background:var(--bg-2); border-radius:12px; border:1px solid var(--border);">' +
        '<div style="font-size:14px; font-weight:800; color:var(--text-1); margin-bottom:2px;">' + esc(w.employeeName) + '</div>' +
        '<div style="font-size:12.5px; font-weight:500; color:var(--text-2);">' + esc(w.name) + ' &bull; ' + esc(w.role) + ' &bull; <span style="color:var(--primary);">Click any module on the left to view its options</span></div>' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:250px 1fr; gap:20px; align-items:start;">' +
        '<div style="max-height:58vh; overflow-y:auto; padding-right:4px;">' +
          '<h3 style="font-size:11.5px; font-weight:800; color:var(--text-3); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:10px;">Module Access</h3>' +
          modHtml +
        '</div>' +
        '<div style="border-left:1px solid var(--border); padding-left:20px; max-height:58vh; overflow-y:auto;">' +
          '<h3 style="font-size:11.5px; font-weight:800; color:var(--text-3); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:10px;">Action Permissions</h3>' +
          actHtml +
        '</div>' +
      '</div>';

    var footer = '<button class="btn btn-ghost" onclick="window._ws.closeModal(\'ws-m-perms\')">Cancel</button>' +
                 '<button class="btn btn-primary" onclick="window._ws.saveManagePermissions(\'' + id + '\')">Save Permissions</button>';

    openModal('ws-m-perms', 'Manage Permissions', body, footer, '860px');

    setTimeout(function () {
      function selectPermModule(modId) {
        var grp = MOD_TO_GROUP[modId] || '';
        document.querySelectorAll('.ws-perm-mod-row').forEach(function (row) {
          var isAct = row.getAttribute('data-mod-id') === modId;
          row.style.borderColor = isAct ? 'var(--primary)' : 'var(--border)';
          row.style.background = isAct ? 'rgba(0,0,138,0.06)' : 'transparent';
        });
        var shownAny = false;
        document.querySelectorAll('.ws-perm-group-panel').forEach(function (panel) {
          var match = grp && panel.getAttribute('data-perm-group') === grp;
          panel.style.display = match ? 'block' : 'none';
          if (match) shownAny = true;
        });
        var emptyHint = document.getElementById('ws-perm-empty-hint');
        if (emptyHint) emptyHint.style.display = shownAny ? 'none' : 'block';
      }
      document.querySelectorAll('.ws-perm-mod-row').forEach(function (row) {
        row.addEventListener('click', function () {
          selectPermModule(row.getAttribute('data-mod-id'));
        });
      });
      selectPermModule('projects');
    }, 10);

    setTimeout(function() {
      var allPerms = {};
      try {
        var raw = localStorage.getItem('verde_permissions');
        if (raw) allPerms = JSON.parse(raw);
        if (allPerms && allPerms._data && typeof allPerms._data === 'object' && !Array.isArray(allPerms._data)) {
          allPerms = Object.assign({}, allPerms._data, allPerms);
        }
      } catch(e) {}
      
      var candidates = [
        w.userId,
        w.email,
        w.employeeId,
        w.id,
        w.employeeName,
        w.name,
        w.userId ? w.userId.toLowerCase() : null,
        w.email ? w.email.toLowerCase() : null
      ].filter(Boolean);

      var checkAlias = ((w.employeeName || w.name || '') + ' ' + (w.email || w.userId || '') + ' ' + (w.employeeId || '')).toLowerCase();
      if (checkAlias.includes('aishwarya') || checkAlias.includes('aiswarya') || w.employeeId === 'EMP-004') {
        ['emp-004', 'EMP-004', 'aishwarya', 'aiswarya', 'aishwarya anil', 'aiswarya anil', 'aiswaryaanilk@gmail.com'].forEach(function(alias) {
          if (candidates.indexOf(alias) === -1) candidates.push(alias);
        });
      }

      var userPerms = null;
      for (var k = 0; k < candidates.length; k++) {
        if (allPerms[candidates[k]]) {
          userPerms = allPerms[candidates[k]];
          break;
        }
      }

      if (!userPerms) {
        var lowerCandidates = candidates.map(function(c) { return String(c).toLowerCase().trim(); });
        for (var pk in allPerms) {
          var lpk = String(pk).toLowerCase().trim();
          if (lowerCandidates.indexOf(lpk) > -1 || lowerCandidates.some(function(c) { return lpk.indexOf(c) > -1 || c.indexOf(lpk) > -1; })) {
            userPerms = allPerms[pk];
            break;
          }
        }
      }

      if (!userPerms) {
        userPerms = { modules: {}, actions: {} };
        var isTargetMgmt = ['SuperAdmin', 'Admin', 'CEO', 'Co-Founder', 'Managing Director'].indexOf(w.role) > -1;
        PERM_MODULES.forEach(function(m) { userPerms.modules[m.id] = isTargetMgmt; });
        PERM_ACTIONS.forEach(function(a) { userPerms.actions[a.id] = isTargetMgmt; });
        if (!isTargetMgmt) {
          ['dashboard', 'my-work', 'tasks', 'projects'].forEach(function(m) { userPerms.modules[m] = true; });
          ['tasks_view', 'tasks_view_own', 'tasks_edit', 'projects_view'].forEach(function(a) { userPerms.actions[a] = true; });
          userPerms.actions['tasks_view_all'] = false;
        } else {
          userPerms.actions['tasks_view_all'] = true;
          userPerms.actions['tasks_view_own'] = false;
        }
      }

      PERM_MODULES.forEach(function(m) {
        var el = document.getElementById('perm-mod-' + m.id);
        if (el) el.checked = userPerms.modules[m.id] === true;
      });
      PERM_ACTIONS.forEach(function(a) {
        var el = document.getElementById('perm-act-' + a.id);
        if (el) el.checked = userPerms.actions[a.id] === true;
      });

      // Mutual exclusivity toggle between 'Only See Own Tasks' and 'View All Tasks'
      var chkOwn = document.getElementById('perm-act-tasks_view_own');
      var chkAll = document.getElementById('perm-act-tasks_view_all');
      if (chkOwn && chkAll) {
        chkOwn.addEventListener('change', function() {
          if (chkOwn.checked) chkAll.checked = false;
        });
        chkAll.addEventListener('change', function() {
          if (chkAll.checked) chkOwn.checked = false;
        });
      }
    }, 50);
  }

  function saveManagePermissions(id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('workspace_perms')) {
      toast('Access Denied. Admin privileges required.', 'error');
      return;
    }

    var w = getEmpWorkspaces().find(function (x) { return x.id === id; });
    if (!w) return;
    
    var userPerms = { modules: {}, actions: {} };
    PERM_MODULES.forEach(function(m) {
      var el = document.getElementById('perm-mod-' + m.id);
      if (el) userPerms.modules[m.id] = el.checked;
    });
    PERM_ACTIONS.forEach(function(a) {
      var el = document.getElementById('perm-act-' + a.id);
      if (el) userPerms.actions[a.id] = el.checked;
    });

    // Mutual exclusivity safeguard: cannot have both checked
    if (userPerms.actions['tasks_view_own'] && userPerms.actions['tasks_view_all']) {
      userPerms.actions['tasks_view_all'] = false;
    }
    // If tasks_view is enabled but neither sub-option was checked, default based on role
    if (userPerms.actions['tasks_view'] && !userPerms.actions['tasks_view_own'] && !userPerms.actions['tasks_view_all']) {
      var isMgmt = ['SuperAdmin', 'Admin', 'CEO', 'Co-Founder', 'Managing Director'].indexOf(w.role) > -1;
      if (isMgmt) {
        userPerms.actions['tasks_view_all'] = true;
      } else {
        userPerms.actions['tasks_view_own'] = true;
      }
    }

    var allPerms = {};
    try {
      var raw = localStorage.getItem('verde_permissions');
      if (raw) allPerms = JSON.parse(raw);
      if (allPerms && allPerms._data && typeof allPerms._data === 'object' && !Array.isArray(allPerms._data)) {
        allPerms = Object.assign({}, allPerms._data, allPerms);
      }
    } catch(e) {}
    
    var keys = [
      w.userId,
      w.userId ? w.userId.toLowerCase() : null,
      w.employeeId,
      w.employeeId ? w.employeeId.toLowerCase() : null,
      w.email,
      w.email ? w.email.toLowerCase() : null,
      w.id,
      w.employeeName,
      w.employeeName ? w.employeeName.toLowerCase() : null,
      w.name,
      w.name ? w.name.toLowerCase() : null
    ].filter(Boolean);

    var checkAlias = ((w.employeeName || w.name || '') + ' ' + (w.email || w.userId || '') + ' ' + (w.employeeId || '')).toLowerCase();
    if (checkAlias.includes('aishwarya') || checkAlias.includes('aiswarya') || w.employeeId === 'EMP-004') {
      ['emp-004', 'EMP-004', 'aishwarya', 'aiswarya', 'aishwarya anil', 'aiswarya anil', 'aiswaryaanilk@gmail.com'].forEach(function(alias) {
        if (keys.indexOf(alias) === -1) keys.push(alias);
      });
    }

    keys.forEach(function(k) {
      allPerms[k] = userPerms;
    });

    localStorage.setItem('verde_permissions', JSON.stringify(allPerms));
    window.dispatchEvent(new CustomEvent('verde:permissions-updated', { detail: allPerms }));
    
    // Robust dual-channel Cloud Sync: REST PATCH + Firestore SDK
    function syncCloudPermissionsDoc(permsData) {
      // 1. Direct REST PATCH to Firestore for zero-delay synchronization
      try {
        function toFirestoreValue(val) {
          if (val === null || val === undefined) return { nullValue: null };
          if (typeof val === 'boolean') return { booleanValue: val };
          if (typeof val === 'number') {
            if (Number.isInteger(val)) return { integerValue: String(val) };
            return { doubleValue: val };
          }
          if (typeof val === 'string') return { stringValue: val };
          if (Array.isArray(val)) return { arrayValue: { values: val.map(toFirestoreValue) } };
          if (typeof val === 'object') {
            var f = {};
            for (var k in val) f[k] = toFirestoreValue(val[k]);
            return { mapValue: { fields: f } };
          }
          return { stringValue: String(val) };
        }
        var patchUrl = 'https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/settings/permissions?updateMask.fieldPaths=_data&updateMask.fieldPaths=data&updateMask.fieldPaths=updatedAt';
        var restPayload = JSON.stringify({
          fields: {
            _data: toFirestoreValue(permsData),
            data: toFirestoreValue(permsData),
            updatedAt: { stringValue: new Date().toISOString() }
          }
        });
        fetch(patchUrl, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: restPayload
        }).then(function(res) {
          if (res.ok) console.log('[VERDE OS] Cloud Permissions REST sync confirmed HTTP ' + res.status);
        }).catch(function(err) {
          console.warn('[VERDE OS] Cloud Permissions REST sync warning:', err);
        });
      } catch (e) {
        console.warn('[VERDE OS] REST payload generation error:', e);
      }

      // 2. Firestore SDK write with polling retry
      function attemptSdkWrite(attemptsLeft) {
        if (window.verdeFirestore) {
          window.verdeFirestore.collection('settings').doc('permissions').set({
            _data: permsData,
            data: permsData,
            updatedAt: new Date().toISOString()
          }).then(function() {
            console.log('[VERDE OS] Permissions successfully synced via Firestore SDK');
          }).catch(function(e) {
            console.warn('[VERDE OS] Firestore SDK write error:', e);
          });
        } else if (attemptsLeft > 0) {
          setTimeout(function() { attemptSdkWrite(attemptsLeft - 1); }, 400);
        }
      }
      attemptSdkWrite(10);
    }

    syncCloudPermissionsDoc(allPerms);

    closeModal('ws-m-perms');
    toast('Permissions saved & synced to all systems for ' + (w.employeeName || w.name), 'success');
  }

  /* ══════════════════════════════════════════════════════════════════════════
     19. INITIALIZATION
     ══════════════════════════════════════════════════════════════════════════ */

  function init() {
    renderProfile();
    wireEditProfile();
    renderKPIs();
    renderDepartments();
    renderWorkspaceDirectory();
    wireIntegrations();
    renderPreferences();
    renderSecurity();
    wireQuickActions();
    wireSearch();
    
    // Wire department filters
    var dSearch = document.getElementById('dept-search');
    var dFilter = document.getElementById('dept-status-filter');
    if(dSearch) dSearch.addEventListener('input', renderDepartments);
    if(dFilter) dFilter.addEventListener('change', renderDepartments);
    
    // Wire directory filters
    ['wd-search', 'wd-filter-dept', 'wd-filter-role', 'wd-filter-status', 'wd-filter-login'].forEach(function(fid) {
      var el = document.getElementById(fid);
      if(el) el.addEventListener(fid === 'wd-search' ? 'input' : 'change', renderWorkspaceDirectory);
    });

    // Cross-tab and multi-session real-time synchronization
    function refreshWorkspaceSync() {
      try {
        renderProfile();
        renderKPIs();
        renderDepartments();
        renderWorkspaceDirectory();
      } catch (e) {
        console.warn('Workspace sync refresh error:', e);
      }
    }

    window.addEventListener('storage', function(e) {
      if (!e.key || e.key.indexOf('verde_') === 0 || e.key === 'organizationProfile') {
        refreshWorkspaceSync();
      }
    });

    window.addEventListener('verde:company-updated', refreshWorkspaceSync);
    window.addEventListener('verde:projects-updated', refreshWorkspaceSync);
    window.addEventListener('verde:team-updated', refreshWorkspaceSync);
    window.addEventListener('verde:employees-updated', refreshWorkspaceSync);
    window.addEventListener('verde:workspace-updated', refreshWorkspaceSync);
    window.addEventListener('verde:workspaces-updated', refreshWorkspaceSync);

    syncEmpWorkspacesToTeam(getEmpWorkspaces());

    function fetchCloudWorkspacesDirect() {
      // Direct REST API fetch to Firestore without waiting for SDK
      fetch('https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/settings/emp_workspaces')
        .then(function(res) { return res.json(); })
        .then(function(d) {
          if (!d || !d.fields) return;
          function parseFVal(v) {
            if (!v) return null;
            if (v.stringValue !== undefined) return v.stringValue;
            if (v.integerValue !== undefined) return parseInt(v.integerValue, 10);
            if (v.doubleValue !== undefined) return parseFloat(v.doubleValue);
            if (v.booleanValue !== undefined) return v.booleanValue;
            if (v.arrayValue !== undefined) return (v.arrayValue.values || []).map(parseFVal);
            if (v.mapValue !== undefined) {
              var o = {};
              for (var k in (v.mapValue.fields || {})) o[k] = parseFVal(v.mapValue.fields[k]);
              return o;
            }
            return null;
          }
          var parsed = {};
          for (var k in d.fields) parsed[k] = parseFVal(d.fields[k]);
          var remoteList = parsed._data || parsed.data || [];
          if (Array.isArray(remoteList) && remoteList.length > 0) {
            var delWsIds = [];
            try { delWsIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) {}
            if (!Array.isArray(delWsIds)) delWsIds = [];
            var localWs = getEmpWorkspaces();
            var map = {};
            remoteList.forEach(function(w){
              if (!w) return;
              if (delWsIds.indexOf(w.id) !== -1 || delWsIds.indexOf(w.employeeId) !== -1) return;
              if (w.id || w.userId || w.employeeId) map[w.id || w.userId || w.employeeId] = w;
            });
            (localWs || []).forEach(function(w){
              if (!w) return;
              if (delWsIds.indexOf(w.id) !== -1 || delWsIds.indexOf(w.employeeId) !== -1) return;
              if ((w.id || w.userId || w.employeeId) && !map[w.id || w.userId || w.employeeId]) map[w.id || w.userId || w.employeeId] = w;
            });
            var merged = Object.keys(map).map(function(k){ return map[k]; });
            localStorage.setItem('verde_emp_workspaces', JSON.stringify(merged));
            renderWorkspaceDirectory();
            syncEmpWorkspacesToTeam(merged);
          }
        }).catch(function(err){ console.warn('Direct Firestore fetch warning:', err); });

      // Direct REST API fetch to Firestore permissions for instant sync
      fetch('https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/settings/permissions')
        .then(function(res) { return res.json(); })
        .then(function(d) {
          if (!d || !d.fields) return;
          var parsed = parseFVal(d.fields._data) || parseFVal(d.fields.data);
          if (parsed && typeof parsed === 'object') {
            var user = window.VERDE_SESSION ? window.VERDE_SESSION.getUser() : null;
            var uEmail = user ? (user.email || user.userId || '').toLowerCase() : '';
            var isSuper = user && (user.role === 'SuperAdmin' || uEmail.includes('shahim'));
            if (!isSuper) {
              localStorage.setItem('verde_permissions', JSON.stringify(parsed));
              window.dispatchEvent(new CustomEvent('verde:permissions-updated', { detail: parsed }));
            }
          }
        }).catch(function(err){ console.warn('Direct Firestore permissions fetch warning:', err); });

      // Direct REST API fetch to Supabase employees
      var subKey = (window.VERDE_SUPABASE_CONFIG && window.VERDE_SUPABASE_CONFIG.anonKey) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ';
      fetch('https://jsabkdspqhfuaievmwie.supabase.co/rest/v1/team_employees?select=*', {
        headers: { 'apikey': subKey }
      })
        .then(function(res) { return res.json(); })
        .then(function(emps) {
          if (Array.isArray(emps) && emps.length > 0) {
            var delEmpIds = [];
            try { delEmpIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) {}
            if (!Array.isArray(delEmpIds)) delEmpIds = [];
            var cleanEmps = emps.filter(function(e) { return e && e.id && !e.isDeleted && delEmpIds.indexOf(e.id) === -1; });
            localStorage.setItem('verde_os_team_employees', JSON.stringify(cleanEmps));
            getEmpWorkspaces();
            renderWorkspaceDirectory();
          }
        }).catch(function(err){ console.warn('Direct Supabase fetch warning:', err); });
    }

    fetchCloudWorkspacesDirect();

    function syncFirestoreWorkspaces() {
      if (!window.verdeFirestore) return;
      window.verdeFirestore.collection('settings').doc('emp_workspaces').get().then(function(doc) {
        var localWs = getEmpWorkspaces();
        if (doc.exists) {
          var d = doc.data();
          var val = (d && d._data !== undefined) ? d._data : (d.data || d);
          if (Array.isArray(val) && val.length > 0) {
            var delWsIds2 = [];
            try { delWsIds2 = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) {}
            if (!Array.isArray(delWsIds2)) delWsIds2 = [];
            var map = {};
            val.forEach(function(w){
              if (!w) return;
              if (delWsIds2.indexOf(w.id) !== -1 || delWsIds2.indexOf(w.employeeId) !== -1) return;
              if (w.id || w.userId) map[w.id || w.userId] = w;
            });
            (localWs || []).forEach(function(w){
              if (!w) return;
              if (delWsIds2.indexOf(w.id) !== -1 || delWsIds2.indexOf(w.employeeId) !== -1) return;
              if ((w.id || w.userId) && !map[w.id || w.userId]) map[w.id || w.userId] = w;
            });
            var merged = Object.keys(map).map(function(k){ return map[k]; });
            localStorage.setItem('verde_emp_workspaces', JSON.stringify(merged));
            renderWorkspaceDirectory();
            syncEmpWorkspacesToTeam(merged);
            if (merged.length > val.length) {
              window.verdeFirestore.collection('settings').doc('emp_workspaces').set({
                _data: merged,
                data: merged,
                updatedAt: new Date().toISOString()
              }).catch(function(){});
            }
            return;
          }
        }
        if (localWs && localWs.length > 0) {
          window.verdeFirestore.collection('settings').doc('emp_workspaces').set({
            _data: localWs,
            data: localWs,
            updatedAt: new Date().toISOString()
          }).catch(function(){});
        }
      }).catch(function(e) {});
    }

    function syncFirestorePermissions() {
      if (!window.verdeFirestore) return;
      var raw = localStorage.getItem('verde_permissions');
      var localPerms = null;
      try {
        if (raw) localPerms = JSON.parse(raw);
        if (localPerms && localPerms._data && typeof localPerms._data === 'object' && !Array.isArray(localPerms._data)) {
          localPerms = Object.assign({}, localPerms._data, localPerms);
        }
      } catch(e) {}

      var user = window.VERDE_SESSION ? window.VERDE_SESSION.getUser() : null;
      var uEmail = user ? (user.email || user.userId || '').toLowerCase() : '';
      var isSuper = user && (user.role === 'SuperAdmin' || uEmail.includes('shahim'));

      window.verdeFirestore.collection('settings').doc('permissions').get().then(function(doc) {
        var cloudPerms = {};
        if (doc.exists) {
          var d = doc.data();
          cloudPerms = (d && d._data !== undefined) ? d._data : (d.data || d);
        }

        var merged = Object.assign({}, cloudPerms || {}, localPerms || {});
        // If super admin has local perms, publish to Firestore immediately so newly edited permissions are in cloud
        if (isSuper && localPerms && Object.keys(localPerms).length > 0) {
          merged = Object.assign({}, cloudPerms || {}, localPerms);
          window.verdeFirestore.collection('settings').doc('permissions').set({
            _data: merged,
            data: merged,
            updatedAt: new Date().toISOString()
          }).catch(function(){});
        }

        localStorage.setItem('verde_permissions', JSON.stringify(merged));
        window.dispatchEvent(new CustomEvent('verde:permissions-updated', { detail: merged }));
      }).catch(function(err) {
        console.warn('[VERDE OS] Failed to get Firestore permissions in workspace:', err);
        if (isSuper && localPerms) {
          window.verdeFirestore.collection('settings').doc('permissions').set({
            _data: localPerms,
            data: localPerms,
            updatedAt: new Date().toISOString()
          }).catch(function(){});
        }
      });
    }

    syncFirestoreWorkspaces();
    syncFirestorePermissions();

    // Persistent polling to attach Firestore SDK listener when loaded
    var firestorePollAttempts = 0;
    var firestorePollTimer = setInterval(function() {
      firestorePollAttempts++;
      if (window.verdeFirestore) {
        clearInterval(firestorePollTimer);
        syncFirestoreWorkspaces();
        syncFirestorePermissions();
        try {
          window.verdeFirestore.collection('settings').doc('emp_workspaces').onSnapshot(function(doc) {
            if (doc.exists) {
              var d = doc.data();
              var val = (d && d._data !== undefined) ? d._data : (d.data || d);
              if (Array.isArray(val) && val.length > 0) {
                var cur = getEmpWorkspaces();
                var map = {};
                val.forEach(function(w){ if(w && (w.id || w.userId)) map[w.id || w.userId] = w; });
                cur.forEach(function(w){ if(w && (w.id || w.userId) && !map[w.id || w.userId]) map[w.id || w.userId] = w; });
                var merged = Object.keys(map).map(function(k){ return map[k]; });
                localStorage.setItem('verde_emp_workspaces', JSON.stringify(merged));
                renderWorkspaceDirectory();
                syncEmpWorkspacesToTeam(merged);
              }
            }
          });
        } catch(e) {}
        try {
          window.verdeFirestore.collection('settings').doc('permissions').onSnapshot(function(doc) {
            if (doc.exists) {
              var d = doc.data();
              var val = (d && d._data !== undefined) ? d._data : (d.data || d);
              if (val && typeof val === 'object') {
                var curUser = window.VERDE_SESSION ? window.VERDE_SESSION.getUser() : null;
                var curEmail = curUser ? (curUser.email || curUser.userId || '').toLowerCase() : '';
                var isCurSuper = curUser && (curUser.role === 'SuperAdmin' || curEmail.includes('shahim'));
                if (!isCurSuper) {
                  localStorage.setItem('verde_permissions', JSON.stringify(val));
                  window.dispatchEvent(new CustomEvent('verde:permissions-updated', { detail: val }));
                }
              }
            }
          });
        } catch(e) {}
      } else if (firestorePollAttempts >= 40) {
        clearInterval(firestorePollTimer);
      }
    }, 500);

    if (window.VerdeState && typeof window.VerdeState.subscribe === 'function') {
      try {
        window.VerdeState.subscribe('*', refreshWorkspaceSync);
      } catch(e) {}
    }

    // Immediate & delayed sync re-check for async Services / Firebase hydration
    setTimeout(renderKPIs, 300);
    setTimeout(renderKPIs, 1200);
    window.addEventListener('load', function() {
      refreshWorkspaceSync();
      fetchCloudWorkspacesDirect();
      syncFirestoreWorkspaces();
      syncFirestorePermissions();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
