/* ==========================================================================
   VERDE OS â€” SESSION MANAGER
   Log In Session State & User Profile Initialization
   ========================================================================== */

(function () {
  'use strict';

  const DEFAULT_USER = {
    id: 'usr_01',
    employeeId: 'EMP-001',
    name: 'Shahim',
    initials: 'SH',
    email: 'shahim091@gmail.com',
    role: 'SuperAdmin',
    workspace: 'VERDE LABS SuperAdmin',
    avatarUrl: '',
    loggedIn: true,
    lastActive: new Date().toISOString()
  };

  const KNOWN_ACTIVE_WORKSPACES = [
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
      email: 'muhammedrahankv@gmail.com'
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
      email: 'midhul2430@gmail.com'
    }
  ];

  window.VERDE_SESSION = {
    init: function () {
      const u = this.initCore();
      if (u) {
        this.initUI(u);
      }
      return u;
    },

    initCore: function () {
      const path = window.location.pathname;
      const isAuthPage = path.includes('/auth/');

      const stored = localStorage.getItem('verde_session');
      let currentUser = null;

      if (stored) {
        try {
          currentUser = JSON.parse(stored);
        } catch (e) { }
      }

      if (!currentUser && !isAuthPage) {
        var currentTarget = window.location.pathname + window.location.search + window.location.hash;
        try {
          sessionStorage.setItem('verde_auth_redirect', currentTarget);
        } catch (e) { }
        var isFromNotif = window.location.search.includes('from_notif') || window.location.search.includes('from=notification');
        var targetAuthUrl = '../auth/index.html?redirect=' + encodeURIComponent(currentTarget) + (isFromNotif ? '&from=notification' : '');
        window.location.href = targetAuthUrl;
        return null;
      }

      if (currentUser) {
        if (!isAuthPage) {
          const userEmail = (currentUser.email || currentUser.userId || '').toLowerCase();
          const isAdmin = userEmail === 'shahim091@gmail.com' ||
            userEmail === 'shahim.admin' ||
            userEmail === 'shahim.admin@verdelabs.com' ||
            currentUser.role === 'SuperAdmin';
          if (!isAdmin) {
            let storedWorkspaces = [];
            try {
              const w = localStorage.getItem('verde_emp_workspaces');
              if (w) storedWorkspaces = JSON.parse(w);
            } catch (e) { }

            let matchedWs = storedWorkspaces.find(w => {
              return (w.userId && w.userId.toLowerCase() === userEmail) ||
                (w.email && w.email.toLowerCase() === userEmail) ||
                (w.employeeId && (w.employeeId === currentUser.id || w.employeeId === currentUser.employeeId));
            });

            if (!matchedWs) {
              const kw = (KNOWN_ACTIVE_WORKSPACES || []).find(k => {
                return (k.userId && k.userId.toLowerCase() === userEmail) ||
                  (k.email && k.email.toLowerCase() === userEmail) ||
                  (k.employeeId && (k.employeeId === currentUser.id || k.employeeId === currentUser.employeeId));
              });
              if (kw) {
                matchedWs = Object.assign({}, kw);
                storedWorkspaces.push(matchedWs);
                try { localStorage.setItem('verde_emp_workspaces', JSON.stringify(storedWorkspaces)); } catch (e) { }
              }
            }

            if (!matchedWs) {
              let teamEmps = [];
              try { teamEmps = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]'); } catch (e) { }
              const emp = teamEmps.find(e => (e.email && e.email.toLowerCase() === userEmail) || (e.id && (e.id === currentUser.id || e.id === currentUser.employeeId)));
              if (emp && emp.status === 'Active') {
                matchedWs = {
                  id: emp.id,
                  employeeId: emp.id,
                  employeeName: emp.name,
                  name: emp.name + ' Workspace',
                  role: emp.role || 'Member',
                  department: emp.department || 'General',
                  userId: emp.email || userEmail,
                  email: emp.email || userEmail,
                  canLogin: 'Yes',
                  status: 'Active'
                };
                storedWorkspaces.push(matchedWs);
                try { localStorage.setItem('verde_emp_workspaces', JSON.stringify(storedWorkspaces)); } catch (e) { }
              }
            }

            if (!matchedWs) {
              if (storedWorkspaces.length === 0 && teamEmps.length === 0) {
                console.log('[VERDE OS] Deferring workspace enforcement until cloud hydration completes.');
              } else {
                console.warn('[VERDE OS] Access Denied: User has no active workspace.');
                this.clearSession('no_workspace');
                return null;
              }
            } else if (matchedWs.canLogin === 'No') {
              this.clearSession('login_disabled');
              return null;
            } else if (matchedWs.status && matchedWs.status !== 'Active') {
              this.clearSession('deactivated');
              return null;
            }
          }
        }

        this.loadPermissions(currentUser);
        this.enforceGlobalPermissions();
      }
      return currentUser;
    },

    initUI: function (currentUser) {
      if (currentUser) {
        this.applyToUI(currentUser);
      }
    },

    loadPermissions: function (user) {
      if (!user) return;
      const userEmail = (user.email || user.userId || '').toLowerCase();
      const isSuperAdmin = (user.role === 'SuperAdmin' && (userEmail.includes('shahim') || user.isOwner)) ||
        userEmail === 'shahim091@gmail.com' ||
        userEmail === 'shahim.admin' ||
        userEmail === 'shahim.admin@verdelabs.com';

      const ALL_MODULES = [
        'dashboard', 'my-work', 'crm', 'projects', 'tasks',
        'team', 'finance', 'marketing', 'ai-hub', 'datas', 'workspace', 'reports', 'settings', 'team-chat', 'admin'
      ];
      let perms = { modules: {}, actions: {} };

      if (isSuperAdmin) {
        ALL_MODULES.forEach(m => perms.modules[m] = true);
        window.VERDE_PERMISSIONS = {
          modules: perms.modules,
          can: () => true
        };
        return;
      }

      // Default-deny: all modules start as false
      ALL_MODULES.forEach(m => perms.modules[m] = false);

      let foundCustomPerms = false;

      // 1. Check direct customized permissions in verde_permissions (from Workspace / Team)
      try {
        const raw = localStorage.getItem('verde_permissions');
        let allPerms = raw ? JSON.parse(raw) : {};
        if (allPerms && allPerms._data && typeof allPerms._data === 'object' && !Array.isArray(allPerms._data)) {
          allPerms = Object.assign({}, allPerms._data, allPerms);
        }

        const uEmail = (user.email || user.userId || '').toLowerCase();
        const uName = (user.name || '').toLowerCase();
        const candidates = [
          user.userId,
          user.email,
          user.id,
          user.employeeId,
          user.name,
          user.workspace,
          user.userId ? user.userId.toLowerCase() : null,
          user.email ? user.email.toLowerCase() : null,
          user.name ? user.name.toLowerCase() : null
        ].filter(Boolean);

        if (uEmail.includes('aiswarya') || uEmail.includes('aishwarya') || uName.includes('aiswarya') || uName.includes('aishwarya') || user.employeeId === 'EMP-004') {
          ['emp-004', 'EMP-004', 'aishwarya', 'aiswarya', 'aishwarya anil', 'aiswarya anil', 'aiswaryaanilk@gmail.com'].forEach(a => {
            if (!candidates.includes(a)) candidates.push(a);
          });
        }

        let userPerms = null;
        for (let key of candidates) {
          if (allPerms[key]) {
            userPerms = allPerms[key];
            break;
          }
        }

        // Case-insensitive / fuzzy key lookup fallback
        if (!userPerms) {
          const lowerCandidates = candidates.map(c => String(c).toLowerCase().trim());
          for (let k in allPerms) {
            const lk = String(k).toLowerCase().trim();
            if (lowerCandidates.includes(lk) || lowerCandidates.some(c => lk.includes(c) || c.includes(lk))) {
              userPerms = allPerms[k];
              break;
            }
          }
        }

        if (userPerms) {
          foundCustomPerms = true;
          if (userPerms.modules) {
            ALL_MODULES.forEach(m => {
              // Strictly assign true if checked, false if unchecked
              perms.modules[m] = userPerms.modules[m] === true;
            });
          }
          if (userPerms.actions) {
            Object.keys(userPerms.actions).forEach(a => {
              perms.actions[a] = userPerms.actions[a] === true;
            });
          }
        }
      } catch (e) {
        console.warn('[VERDE OS] Error reading verde_permissions:', e);
      }

      // 2. Check Role assignments in verde_admin_user_roles & verde_admin_roles (from Settings)
      if (!foundCustomPerms) {
        try {
          const rawUR = localStorage.getItem('verde_admin_user_roles');
          const rawRoles = localStorage.getItem('verde_admin_roles');
          const userRoles = rawUR ? JSON.parse(rawUR) : [];
          const roles = rawRoles ? JSON.parse(rawRoles) : [];

          const candidates = [
            user.employeeId,
            user.id,
            user.userId,
            user.email,
            user.userId ? user.userId.toLowerCase() : null,
            user.email ? user.email.toLowerCase() : null
          ].filter(Boolean);

          const assignment = userRoles.find(ur => {
            return candidates.includes(ur.empId) || (ur.userId && candidates.includes(ur.userId.toLowerCase()));
          });

          let roleObj = null;
          if (assignment) {
            roleObj = roles.find(r => r.id === assignment.roleId);
          } else if (user.role) {
            roleObj = roles.find(r => r.name.toLowerCase() === user.role.toLowerCase());
          }

          if (roleObj && roleObj.matrix) {
            foundCustomPerms = true;
            const matrixMap = {
              'Dashboard': 'dashboard',
              'CRM & Sales': 'crm',
              'Projects': 'projects',
              'Tasks': 'tasks',
              'Team': 'team',
              'Finance': 'finance',
              'Marketing': 'marketing',
              'AI Hub': 'ai-hub',
              'Datas': 'datas',
              'Workspace': 'workspace',
              'Reports': 'reports',
              'Settings': 'settings'
            };

            Object.keys(roleObj.matrix).forEach(mName => {
              const modKey = matrixMap[mName] || mName.toLowerCase().replace(/[^a-z0-9]/g, '-');
              const rights = roleObj.matrix[mName];
              if (rights && rights.View === true) {
                perms.modules[modKey] = true;
              }
              if (rights) {
                if (rights.Create) perms.actions[modKey + '_create'] = true;
                if (rights.Edit) perms.actions[modKey + '_edit'] = true;
                if (rights.Delete) perms.actions[modKey + '_delete'] = true;
                if (rights.Manage) perms.actions[modKey + '_manage'] = true;
              }
            });
            if (perms.modules.tasks || perms.modules.projects) {
              perms.modules['my-work'] = true;
            }
            if (perms.modules.team) {
              perms.modules['team-chat'] = true;
            }
            if (perms.modules['datas'] === undefined && (perms.modules.reports || perms.modules.workspace || perms.modules.crm)) {
              perms.modules['datas'] = true;
            }
          }
        } catch (e) {
          console.warn('[VERDE OS] Error reading roles:', e);
        }
      }

      // 3. Fallback if NO custom permissions were ever created:
      if (!foundCustomPerms) {
        const isExec = ['SuperAdmin', 'Admin', 'CEO', 'Co-Founder', 'Managing Director', 'CTO', 'Executive'].includes(user.role);
        if (isExec) {
          ALL_MODULES.forEach(m => perms.modules[m] = true);
          ALL_MODULES.forEach(m => {
            perms.actions[m + '_view'] = true;
            perms.actions[m + '_create'] = true;
            perms.actions[m + '_edit'] = true;
            perms.actions[m + '_delete'] = true;
            perms.actions[m + '_manage'] = true;
          });
          perms.actions['tasks_assign'] = true;
          perms.actions['team_add'] = true;
          perms.actions['team_edit'] = true;
          perms.actions['team_remove'] = true;
          perms.actions['workspace_dept'] = true;
          perms.actions['workspace_perms'] = true;
        } else {
          ['dashboard', 'my-work', 'tasks', 'projects', 'team-chat'].forEach(m => perms.modules[m] = true);
          ['tasks_view', 'tasks_create', 'tasks_edit', 'tasks_write', 'projects_view'].forEach(a => perms.actions[a] = true);
        }
      }

      // Automatically grant team-chat to all authenticated members
      perms.modules['team-chat'] = true;

      window.VERDE_PERMISSIONS = {
        modules: perms.modules,
        can: (action) => {
          if (perms.actions[action] === true) return true;
          // Normalization: if checking crm_write, check crm_create or crm_edit
          if (action === 'crm_write' && (perms.actions['crm_create'] === true || perms.actions['crm_edit'] === true)) return true;
          if (action === 'finance_write' && (perms.actions['finance_create'] === true || perms.actions['finance_edit'] === true)) return true;
          if (action === 'projects_write' && (perms.actions['projects_create'] === true || perms.actions['projects_edit'] === true)) return true;
          if (action === 'tasks_write' && (perms.actions['tasks_create'] === true || perms.actions['tasks_edit'] === true)) return true;
          return false;
        }
      };
    },

    enforceGlobalPermissions: function () {
      const path = window.location.pathname;
      if (path.includes('/auth/')) return;

      const p = window.VERDE_PERMISSIONS;
      if (!p || !p.modules) return;

      const match = path.match(/\/app\/([^/]+)\//);
      if (match) {
        let mod = match[1];
        if (mod === 'global') {
          if (path.includes('settings.html')) mod = 'settings';
          else return; // other global utility pages are accessible
        }
        if (mod === 'create-project') mod = 'projects';
        if (mod === 'cold-mail' || mod === 'mail') mod = 'crm';
        if (mod === 'team-chat') {
          // Internal Chat is accessible to all authenticated workspace members
          return;
        }
        if (mod === 'migration') {
          if (p.can && p.can('workspace_edit')) return;
          mod = 'settings';
        }

        // STRICT DEFAULT-DENY CHECK
        if (p.modules[mod] !== true) {
          console.warn(`[VERDE OS] Access Denied: User lacks permission for module '${mod}'`);
          const ALL_MODULES = ['dashboard', 'my-work', 'tasks', 'projects', 'crm', 'team', 'finance', 'marketing', 'ai-hub', 'datas', 'workspace', 'reports', 'settings', 'team-chat'];
          const fallback = ALL_MODULES.find(m => p.modules[m] === true) || 'dashboard';

          if (p.modules[fallback] !== true || path.includes('/' + fallback + '/')) {
            document.body.innerHTML = `
              <div style="height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--bg, #0b0f19);color:var(--text-1, #fff);font-family:system-ui, -apple-system, sans-serif;text-align:center;padding:24px;">
                <div style="width:64px;height:64px;border-radius:50%;background:rgba(239,68,68,0.15);display:flex;align-items:center;justify-content:center;margin-bottom:20px;color:#ef4444;">
                  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                </div>
                <h1 style="font-size:28px;font-weight:800;margin-bottom:8px;color:#ef4444;">Access Restricted</h1>
                <p style="font-size:15px;color:var(--text-2, #94a3b8);max-width:440px;line-height:1.6;margin-bottom:24px;">You do not have permission to access the <strong>${mod.toUpperCase()}</strong> module. Please contact your workspace administrator to request access.</p>
                <div style="display:flex;gap:12px;">
                  <button onclick="window.history.back()" style="padding:10px 20px;background:rgba(255,255,255,0.08);color:var(--text-1,#fff);border:1px solid rgba(255,255,255,0.15);border-radius:8px;font-weight:600;cursor:pointer;">Go Back</button>
                  <button onclick="window.VERDE_SESSION.clearSession()" style="padding:10px 20px;background:#ef4444;color:#fff;border:none;border-radius:8px;font-weight:600;cursor:pointer;">Sign Out</button>
                </div>
              </div>
            `;
            return;
          }

          if (fallback === 'settings') {
            window.location.href = '../global/settings.html';
          } else {
            window.location.href = `../${fallback}/index.html`;
          }
        }
      }
    },

    getUser: function () {
      let u = null;
      try {
        u = JSON.parse(localStorage.getItem('verde_session'));
      } catch (e) { }
      if (!u) u = Object.assign({}, DEFAULT_USER);

      // Ensure employeeId is linked properly (e.g. EMP-001, EMP-004)
      if (!u.employeeId || !String(u.employeeId).startsWith('EMP-')) {
        const uEmail = (u.email || u.userId || '').toLowerCase();
        const uName = (u.name || '').toLowerCase();
        const isSuper = u.role === 'SuperAdmin' || uEmail.includes('shahim') || uName.includes('shahim');

        if (u.id && String(u.id).startsWith('EMP-')) {
          u.employeeId = u.id;
        }

        if (!u.employeeId) {
          try {
            const rawEmps = localStorage.getItem('verde_os_team_employees');
            if (rawEmps) {
              const emps = JSON.parse(rawEmps);
              const match = emps.find(e => {
                const ee = (e.email || '').toLowerCase();
                const en = (e.name || '').toLowerCase();
                return (uEmail && ee === uEmail) || (uName && (en === uName || en.includes(uName))) || (isSuper && (e.id === 'EMP-001' || en.includes('shahim') || ee.includes('shahim')));
              });
              if (match && match.id) {
                u.employeeId = match.id;
              }
            }
          } catch (e) { }
        }

        if (!u.employeeId) {
          try {
            const rawWs = localStorage.getItem('verde_emp_workspaces');
            const wsList = rawWs ? JSON.parse(rawWs) : KNOWN_ACTIVE_WORKSPACES;
            const matchWs = (wsList || []).find(w => {
              const we = (w.email || w.userId || '').toLowerCase();
              const wn = (w.employeeName || w.name || '').toLowerCase();
              return (uEmail && we === uEmail) || (uName && (wn === uName || wn.includes(uName)));
            });
            if (matchWs && matchWs.employeeId) {
              u.employeeId = matchWs.employeeId;
            }
          } catch (e) { }
        }

        if (!u.employeeId && isSuper) {
          u.employeeId = 'EMP-001';
        }
      }
      return u;
    },

    applyToUI: function (user) {
      if (!user) return;

      const sidebarName = document.getElementById('sidebar-user-name');
      const sidebarRole = document.getElementById('sidebar-user-role');
      const sidebarAvatar = document.getElementById('sidebar-user-avatar');
      const profileToggle = document.getElementById('topbar-profile-toggle');
      const profileDropdownName = document.getElementById('profile-dropdown-name');
      const profileDropdownEmail = document.getElementById('profile-dropdown-email');

      const initials = user.initials || (user.name ? user.name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase() : 'SH');
      const renderAvatarEl = function (el) {
        if (!el) return;
        if (user.avatarUrl) {
          el.innerHTML = '';
          const img = document.createElement('img');
          img.src = user.avatarUrl;
          img.alt = user.name || 'Profile';
          img.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;';
          img.onerror = function () { el.textContent = initials; };
          el.appendChild(img);
        } else {
          el.textContent = initials;
        }
      };

      if (sidebarName) sidebarName.textContent = user.name || 'Shahim';
      if (sidebarRole) sidebarRole.textContent = `${user.workspace || 'VERDE LABS'} ${user.role || 'Member'}`;
      renderAvatarEl(sidebarAvatar);
      renderAvatarEl(profileToggle);
      if (profileDropdownName) profileDropdownName.textContent = `${user.name} (${user.role || 'Member'})`;
      if (profileDropdownEmail && user.email) profileDropdownEmail.textContent = `${user.email} • ${user.role || 'Member'}`;

      const extractEmployeeProfile = function (empList, cur) {
        if (!Array.isArray(empList) || !cur) return null;
        const eid = String(cur.employeeId || cur.id || '').trim().toLowerCase();
        const em = String(cur.email || cur.userId || '').trim().toLowerCase();
        const match = empList.find(e => e && !e.isDeleted && (
          (eid && String(e.id || '').trim().toLowerCase() === eid) ||
          (em && String(e.email || '').trim().toLowerCase() === em)
        ));
        if (!match) return null;
        let metaBio = '';
        let metaAvatar = '';
        if (typeof match.notes === 'string') {
          const sIdx = match.notes.indexOf('<!--PROFILE_META:');
          const eIdx = match.notes.indexOf(':PROFILE_META-->');
          if (sIdx !== -1 && eIdx > sIdx) {
            try {
              const parsed = JSON.parse(match.notes.slice(sIdx + 17, eIdx));
              if (typeof parsed.bio === 'string') metaBio = parsed.bio;
              if (typeof parsed.avatarUrl === 'string') metaAvatar = parsed.avatarUrl;
            } catch (e) { }
          }
        }
        return {
          employeeId: match.id || cur.employeeId,
          name: match.name || cur.name,
          avatarUrl: metaAvatar || match.avatarUrl || '',
          bio: metaBio
        };
      };

      const readCachedEmployees = function () {
        try {
          const raw = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_team_employees']) || localStorage.getItem('verde_os_team_employees') || '[]';
          const arr = JSON.parse(raw);
          return Array.isArray(arr) ? arr : [];
        } catch (e) { return []; }
      };

      const syncProfileFromEmployees = function (overrideEmps) {
        try {
          const rawSession = JSON.parse(localStorage.getItem('verde_session') || 'null');
          const cur = window.VERDE_SESSION.getUser();
          const emps = Array.isArray(overrideEmps) ? overrideEmps : readCachedEmployees();
          if (!rawSession || !cur || !emps.length) return false;
          const prof = extractEmployeeProfile(emps, cur);
          if (!prof) return false;
          const nextAvatar = prof.avatarUrl || rawSession.avatarUrl || '';
          const changed = (prof.name && prof.name !== rawSession.name) ||
            nextAvatar !== (rawSession.avatarUrl || '') ||
            (prof.bio !== '' && prof.bio !== (rawSession.bio || '')) ||
            (prof.employeeId && prof.employeeId !== rawSession.employeeId);
          if (changed) {
            window.VERDE_SESSION.updateProfile({
              employeeId: prof.employeeId || rawSession.employeeId,
              name: prof.name || rawSession.name,
              avatarUrl: nextAvatar,
              bio: prof.bio || rawSession.bio || ''
            });
          }
          return !!nextAvatar;
        } catch (e) { return false; }
      };

      if (!window._verdeProfileSyncBound) {
        window._verdeProfileSyncBound = true;
        window.addEventListener('verde:supabase-ready', function () { syncProfileFromEmployees(); });
        window.addEventListener('verde:employees-updated', function (ev) { syncProfileFromEmployees(ev && Array.isArray(ev.detail) ? ev.detail : null); });
      }

      const syncedLocally = syncProfileFromEmployees();
      if (!syncedLocally && !user.avatarUrl && !window._verdeProfileRemoteFetchStarted) {
        window._verdeProfileRemoteFetchStarted = true;
        try {
          const cfg = window.VERDE_SUPABASE_CONFIG || {
            url: 'https://jsabkdspqhfuaievmwie.supabase.co',
            anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ'
          };
          if (cfg && cfg.url && cfg.anonKey && typeof fetch === 'function') {
            fetch(cfg.url + '/rest/v1/team_employees?select=id,name,email,notes', {
              headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey }
            }).then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) {
              if (!Array.isArray(rows) || rows.length === 0) return;
              window._verdeMemoryStorage = window._verdeMemoryStorage || {};
              window._verdeMemoryStorage['verde_os_team_employees'] = JSON.stringify(rows);
              try { localStorage.setItem('verde_os_team_employees', JSON.stringify(rows)); } catch (e) { }
              syncProfileFromEmployees(rows);
            }).catch(function () { });
          }
        } catch (e) { }
      }
    },

    updateProfile: function (updates) {
      let current = null;
      try { current = JSON.parse(localStorage.getItem('verde_session') || 'null'); } catch (e) { }
      if (!current) current = Object.assign({}, DEFAULT_USER);
      const next = Object.assign({}, current, updates || {});
      if (next.name) {
        next.initials = next.name.trim().split(/\s+/).map(w => w[0]).join('').substring(0, 2).toUpperCase() || next.initials || 'SH';
      }
      try { localStorage.setItem('verde_session', JSON.stringify(next)); } catch (e) { }
      this.applyToUI(next);
      try { window.dispatchEvent(new CustomEvent('verde:profile-updated', { detail: next })); } catch (e) { }
      return next;
    },

    getEmployeeAvatarUrl: function (empOrRef) {
      try {
        const extractFromNotes = function (notes) {
          if (typeof notes !== 'string') return '';
          const sIdx = notes.indexOf('<!--PROFILE_META:');
          const eIdx = notes.indexOf(':PROFILE_META-->');
          if (sIdx !== -1 && eIdx > sIdx) {
            try {
              const p = JSON.parse(notes.slice(sIdx + 17, eIdx));
              return (p && typeof p.avatarUrl === 'string') ? p.avatarUrl : '';
            } catch (e) { }
          }
          return '';
        };
        if (empOrRef && typeof empOrRef === 'object') {
          if (empOrRef.avatarUrl) return empOrRef.avatarUrl;
          const fromNotes = extractFromNotes(empOrRef.notes);
          if (fromNotes) return fromNotes;
        }
        const ref = typeof empOrRef === 'string'
          ? empOrRef.trim().toLowerCase()
          : (empOrRef && String(empOrRef.id || empOrRef.employeeId || empOrRef.email || empOrRef.name || '').trim().toLowerCase());
        if (!ref) return '';
        const rawEmps = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_team_employees']) || localStorage.getItem('verde_os_team_employees') || '[]';
        const emps = JSON.parse(rawEmps);
        if (Array.isArray(emps)) {
          const match = emps.find(e => e && !e.isDeleted && (
            String(e.id || '').trim().toLowerCase() === ref ||
            String(e.email || '').trim().toLowerCase() === ref ||
            String(e.name || '').trim().toLowerCase() === ref
          ));
          if (match) {
            if (match.avatarUrl) return match.avatarUrl;
            const mNotes = extractFromNotes(match.notes);
            if (mNotes) return mNotes;
          }
        }
        const cur = (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function')
          ? window.VERDE_SESSION.getUser()
          : JSON.parse(localStorage.getItem('verde_session') || 'null');
        if (cur && cur.avatarUrl) {
          const curRefs = [cur.employeeId, cur.id, cur.email, cur.name].filter(Boolean).map(x => String(x).trim().toLowerCase());
          if (curRefs.includes(ref)) return cur.avatarUrl;
        }
      } catch (e) { }
      return '';
    },

    renderAvatarContent: function (avatarUrl, initials) {
      if (avatarUrl) {
        const safeUrl = String(avatarUrl).replace(/"/g, '&quot;');
        return '<img src="' + safeUrl + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;" />';
      }
      return initials || '??';
    },

    clearSession: function (reason) {
      localStorage.removeItem('verde_session');
      // Intentionally preserve verde_device_user and verde_last_user_email
      // so this device continues to receive notifications for assigned tasks and chat messages
      // just like banking apps (e.g. Chase, Revolut, Bank of America).
      const target = '../auth/index.html' + (reason ? '?error=' + encodeURIComponent(reason) : '');
      if (window.verdeAuth) {
        window.verdeAuth.signOut().finally(() => {
          window.location.href = target;
        });
      } else {
        window.location.href = target;
      }
    },

    validateSession: function () {
      const path = window.location.pathname;
      if (path.includes('/auth/')) return;

      let currentUser = null;
      try {
        currentUser = JSON.parse(localStorage.getItem('verde_session'));
      } catch (e) { }
      if (!currentUser) return;

      const userEmail = (currentUser.email || currentUser.userId || '').toLowerCase();
      const isAdmin = userEmail === 'shahim091@gmail.com' ||
        userEmail === 'shahim.admin' ||
        userEmail === 'shahim.admin@verdelabs.com' ||
        currentUser.role === 'SuperAdmin';
      if (isAdmin) return;

      let storedWorkspaces = [];
      try {
        const w = localStorage.getItem('verde_emp_workspaces');
        if (w) storedWorkspaces = JSON.parse(w);
      } catch (e) { }

      let matchedWs = storedWorkspaces.find(w => {
        return (w.userId && w.userId.toLowerCase() === userEmail) ||
          (w.email && w.email.toLowerCase() === userEmail) ||
          (w.employeeId && (w.employeeId === currentUser.id || w.employeeId === currentUser.employeeId));
      });

      if (!matchedWs) {
        let teamEmps = [];
        try { teamEmps = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]'); } catch (e) { }
        const emp = teamEmps.find(e => (e.email && e.email.toLowerCase() === userEmail) || (e.id && (e.id === currentUser.id || e.id === currentUser.employeeId)));
        if (emp && emp.status === 'Active') {
          matchedWs = {
            id: emp.id,
            employeeId: emp.id,
            employeeName: emp.name,
            name: emp.name + ' Workspace',
            role: emp.role || 'Member',
            department: emp.department || 'General',
            userId: emp.email || userEmail,
            email: emp.email || userEmail,
            canLogin: 'Yes',
            status: 'Active'
          };
          storedWorkspaces.push(matchedWs);
          try { localStorage.setItem('verde_emp_workspaces', JSON.stringify(storedWorkspaces)); } catch (e) { }
        }
      }

      if (!matchedWs) {
        console.warn('[VERDE OS] Workspace missing or removed. Revoking session for:', userEmail);
        this.clearSession('no_workspace');
      } else if (matchedWs.canLogin === 'No') {
        console.warn('[VERDE OS] Workspace login disabled. Revoking session for:', userEmail);
        this.clearSession('login_disabled');
      } else if (matchedWs.status && matchedWs.status !== 'Active') {
        console.warn('[VERDE OS] Workspace inactive. Revoking session for:', userEmail);
        this.clearSession('deactivated');
      }
    }
  };

  function bootFirebaseSession() {
    const path = window.location.pathname;
    const isAuthPage = path.includes('/auth/');

    const waitForAuth = setInterval(() => {
      if (window.verdeAuth) {
        clearInterval(waitForAuth);

        window.verdeAuth.onAuthStateChanged(async (user) => {
          if (user) {
            const userEmail = (user.email || '').toLowerCase();
            const isAdmin = userEmail === 'shahim091@gmail.com' ||
              userEmail === 'shahim.admin' ||
              userEmail === 'shahim.admin@verdelabs.com';

            let storedWorkspaces = [];
            if (window.verdeFirestore) {
              var wsPromise = window.verdeFirestore.collection('settings').doc('emp_workspaces').get()
                .then(function (wsDoc) {
                  if (wsDoc && wsDoc.exists) {
                    const wsData = wsDoc.data();
                    const wsList = (wsData && wsData._data !== undefined) ? wsData._data : (wsData.data || wsData);
                    if (Array.isArray(wsList) && wsList.length > 0) {
                      storedWorkspaces = wsList;
                      try { localStorage.setItem('verde_emp_workspaces', JSON.stringify(wsList)); } catch (e) {}
                    }
                  }
                })
                .catch(function (e) {
                  console.warn('[VERDE OS] Remote workspace pre-fetch warning:', e);
                });

              // Fetch permissions from Firestore in parallel (and skip writeback unless changed)
              var permPromise = (function () {
                if (isAdmin) return Promise.resolve();
                return window.verdeFirestore.collection('settings').doc('permissions').get()
                  .then(function (permDoc) {
                    if (permDoc && permDoc.exists) {
                      const pData = permDoc.data();
                      const pObj = (pData && pData._data !== undefined) ? pData._data : (pData.data || pData);
                      if (pObj && typeof pObj === 'object') {
                        try { localStorage.setItem('verde_permissions', JSON.stringify(pObj)); } catch (e) {}
                      }
                    }
                  })
                  .catch(function (permErr) {
                    console.warn('[VERDE OS] Remote permissions pre-fetch warning:', permErr);
                  });
              })();

              await Promise.all([wsPromise, permPromise]);
            }

            if (storedWorkspaces.length === 0) {
              try {
                const w = localStorage.getItem('verde_emp_workspaces');
                if (w) storedWorkspaces = JSON.parse(w);
              } catch (err) { }
            }

            let matchedWs = storedWorkspaces.find(w => {
              return (w.userId && w.userId.toLowerCase() === userEmail) ||
                (w.email && w.email.toLowerCase() === userEmail) ||
                w.employeeId === user.uid;
            });

            // Fallback 1: Check KNOWN_ACTIVE_WORKSPACES
            if (!matchedWs) {
              const kw = (KNOWN_ACTIVE_WORKSPACES || []).find(k => {
                return (k.userId && k.userId.toLowerCase() === userEmail) ||
                  (k.email && k.email.toLowerCase() === userEmail) ||
                  k.employeeId === user.uid;
              });
              if (kw) {
                matchedWs = Object.assign({}, kw);
                storedWorkspaces.push(matchedWs);
                try { localStorage.setItem('verde_emp_workspaces', JSON.stringify(storedWorkspaces)); } catch (e) { }
              }
            }

            // Fallback 2: Direct Firestore REST API
            if (!matchedWs) {
              try {
                const res = await fetch('https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/settings/emp_workspaces');
                if (res.ok) {
                  const d = await res.json();
                  if (d && d.fields) {
                    function parseFVal(v) {
                      if (!v) return null;
                      if (v.stringValue !== undefined) return v.stringValue;
                      if (v.integerValue !== undefined) return parseInt(v.integerValue, 10);
                      if (v.doubleValue !== undefined) return parseFloat(v.doubleValue);
                      if (v.booleanValue !== undefined) return v.booleanValue;
                      if (v.arrayValue !== undefined) return (v.arrayValue.values || []).map(parseFVal);
                      if (v.mapValue !== undefined) {
                        let o = {};
                        for (let k in (v.mapValue.fields || {})) o[k] = parseFVal(v.mapValue.fields[k]);
                        return o;
                      }
                      return null;
                    }
                    let parsed = {};
                    for (let k in d.fields) parsed[k] = parseFVal(d.fields[k]);
                    const rList = parsed._data || parsed.data || [];
                    if (Array.isArray(rList) && rList.length > 0) {
                      rList.forEach(w => {
                        if (!storedWorkspaces.some(x => x.id === w.id || x.userId === w.userId)) {
                          storedWorkspaces.push(w);
                        }
                      });
                      try { localStorage.setItem('verde_emp_workspaces', JSON.stringify(storedWorkspaces)); } catch (e) { }
                      matchedWs = storedWorkspaces.find(w => {
                        return (w.userId && w.userId.toLowerCase() === userEmail) ||
                          (w.email && w.email.toLowerCase() === userEmail) ||
                          w.employeeId === user.uid;
                      });
                    }
                  }
                }
              } catch (e) { }
            }

            // Fallback 3: Check local or remote team_employees
            if (!matchedWs) {
              let teamEmps = [];
              try { teamEmps = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]'); } catch (e) { }
              let emp = teamEmps.find(e => (e.email && e.email.toLowerCase() === userEmail) || e.id === user.uid);
              if (emp && emp.status === 'Active') {
                matchedWs = {
                  id: emp.id,
                  employeeId: emp.id,
                  employeeName: emp.name,
                  name: emp.name + ' Workspace',
                  role: emp.role || 'Member',
                  department: emp.department || 'General',
                  userId: emp.email || userEmail,
                  email: emp.email || userEmail,
                  canLogin: 'Yes',
                  status: 'Active'
                };
                storedWorkspaces.push(matchedWs);
                try { localStorage.setItem('verde_emp_workspaces', JSON.stringify(storedWorkspaces)); } catch (e) { }
              }
            }

            // Fallback 4: Direct Supabase REST API
            if (!matchedWs) {
              try {
                const subKey = (window.VERDE_SUPABASE_CONFIG && window.VERDE_SUPABASE_CONFIG.anonKey) || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ';
                const sRes = await fetch('https://jsabkdspqhfuaievmwie.supabase.co/rest/v1/team_employees?email=eq.' + encodeURIComponent(userEmail), {
                  headers: { 'apikey': subKey }
                });
                if (sRes.ok) {
                  const sEmps = await sRes.json();
                  if (Array.isArray(sEmps) && sEmps.length > 0 && sEmps[0].status === 'Active') {
                    const emp = sEmps[0];
                    matchedWs = {
                      id: emp.id,
                      employeeId: emp.id,
                      employeeName: emp.name,
                      name: emp.name + ' Workspace',
                      role: emp.role || 'Member',
                      department: emp.department || 'General',
                      userId: emp.email || userEmail,
                      email: emp.email || userEmail,
                      canLogin: 'Yes',
                      status: 'Active'
                    };
                    storedWorkspaces.push(matchedWs);
                    try { localStorage.setItem('verde_emp_workspaces', JSON.stringify(storedWorkspaces)); } catch (e) { }
                  }
                }
              } catch (e) { }
            }

            // STRICT GATE: Non-admin users without an active, enabled workspace are completely blocked
            if (!isAdmin) {
              if (!matchedWs) {
                console.warn('[VERDE OS] No active workspace allocated for account:', userEmail);
                window.VERDE_SESSION.clearSession('no_workspace');
                return;
              }
              if (matchedWs.canLogin === 'No') {
                console.warn('[VERDE OS] Login disabled for workspace:', userEmail);
                window.VERDE_SESSION.clearSession('login_disabled');
                return;
              }
              if (matchedWs.status && matchedWs.status !== 'Active') {
                console.warn('[VERDE OS] Workspace portal inactive for:', userEmail);
                window.VERDE_SESSION.clearSession('deactivated');
                return;
              }
            }

            let existingSession = null;
            try {
              existingSession = JSON.parse(localStorage.getItem('verde_session'));
            } catch (e) { }

            let empId = (matchedWs && matchedWs.employeeId);
            if (!empId) {
              try {
                const emps = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]');
                const found = emps.find(e => (e.email && e.email.toLowerCase() === userEmail) || (isAdmin && (e.name && e.name.toLowerCase().includes('shahim'))));
                if (found) empId = found.id;
              } catch (e) { }
            }
            if (!empId && isAdmin) empId = 'EMP-001';
            if (!empId && matchedWs && matchedWs.id) empId = matchedWs.id;

            let matchedEmpMeta = null;
            try {
              const rawEmps = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_team_employees']) || localStorage.getItem('verde_os_team_employees') || '[]';
              const emps = JSON.parse(rawEmps);
              if (Array.isArray(emps)) {
                const matchedEmp = emps.find(e => e && !e.isDeleted && (
                  (empId && String(e.id || '').toLowerCase() === String(empId).toLowerCase()) ||
                  (userEmail && e.email && e.email.toLowerCase() === userEmail) ||
                  (isAdmin && e.name && e.name.toLowerCase().includes('shahim'))
                ));
                if (matchedEmp) {
                  let empBio = '';
                  let empAvatar = matchedEmp.avatarUrl || '';
                  if (typeof matchedEmp.notes === 'string') {
                    const sIdx = matchedEmp.notes.indexOf('<!--PROFILE_META:');
                    const eIdx = matchedEmp.notes.indexOf(':PROFILE_META-->');
                    if (sIdx !== -1 && eIdx > sIdx) {
                      try {
                        const parsed = JSON.parse(matchedEmp.notes.slice(sIdx + 17, eIdx));
                        if (parsed && typeof parsed.bio === 'string') empBio = parsed.bio;
                        if (parsed && typeof parsed.avatarUrl === 'string' && parsed.avatarUrl) empAvatar = parsed.avatarUrl;
                      } catch (e) { }
                    }
                  }
                  matchedEmpMeta = {
                    name: matchedEmp.name || '',
                    avatarUrl: empAvatar,
                    bio: empBio
                  };
                }
              }
            } catch (e) { }

            const resolvedName = (matchedEmpMeta && matchedEmpMeta.name) || (matchedWs && (matchedWs.employeeName || matchedWs.name)) || (existingSession && existingSession.name) || (isAdmin ? 'Shahim' : userEmail.split('@')[0]);
            const resolvedInitials = resolvedName.trim().split(/\s+/).map(w => w[0]).join('').substring(0, 2).toUpperCase() || (isAdmin ? 'SH' : userEmail.substring(0, 2).toUpperCase());

            let currentUser = {
              id: empId || (matchedWs && matchedWs.employeeId) || user.uid,
              name: resolvedName,
              initials: resolvedInitials,
              email: user.email,
              role: isAdmin ? 'SuperAdmin' : ((matchedWs && matchedWs.role) || (existingSession && existingSession.role) || 'Member'),
              workspace: (matchedWs && matchedWs.name) || (existingSession && existingSession.workspace) || (isAdmin ? 'VERDE LABS SuperAdmin' : 'VERDE LABS'),
              department: (matchedWs && matchedWs.department) || (existingSession && existingSession.department) || (isAdmin ? 'Executive' : 'General'),
              userId: (matchedWs && matchedWs.userId) || (existingSession && existingSession.userId) || userEmail,
              employeeId: empId || (matchedWs && matchedWs.employeeId) || (existingSession && existingSession.employeeId) || (isAdmin ? 'EMP-001' : user.uid),
              avatarUrl: (matchedEmpMeta && matchedEmpMeta.avatarUrl) || (existingSession && existingSession.avatarUrl) || '',
              bio: (matchedEmpMeta && matchedEmpMeta.bio) || (existingSession && existingSession.bio) || '',
              loggedIn: true
            };

            localStorage.setItem('verde_session', JSON.stringify(currentUser));

            // Persist device identity for push notifications while logged out (Bank App pattern)
            try {
              localStorage.setItem('verde_device_user', JSON.stringify({
                id: currentUser.id,
                employeeId: currentUser.employeeId,
                userId: currentUser.userId,
                email: currentUser.email,
                name: currentUser.name,
                initials: currentUser.initials,
                role: currentUser.role,
                workspace: currentUser.workspace
              }));
              if (currentUser.email) {
                localStorage.setItem('verde_last_user_email', currentUser.email);
              }
            } catch (e) { }

            if (isAuthPage) {
              var targetDest = '../dashboard/index.html';
              try {
                var p = new URLSearchParams(window.location.search);
                var r = p.get('redirect') || sessionStorage.getItem('verde_auth_redirect');
                if (r && typeof r === 'string') {
                  var dec = decodeURIComponent(r);
                  if (dec.startsWith('/app/') || dec.startsWith('../') || dec.startsWith('./')) {
                    targetDest = dec;
                    sessionStorage.removeItem('verde_auth_redirect');
                  }
                }
              } catch (e) { }
              window.location.href = targetDest;
            } else {
              window.VERDE_SESSION.loadPermissions(currentUser);
              window.VERDE_SESSION.enforceGlobalPermissions();

              if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
                window.VERDE_COMPONENTS.applySidebarPermissions();
              }

              if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', () => window.VERDE_SESSION.initUI(currentUser));
              } else {
                window.VERDE_SESSION.initUI(currentUser);
              }
            }
          } else {
            const hasLocalSession = !!localStorage.getItem('verde_session');
            if (!isAuthPage && !hasLocalSession) {
              var currentTarget = window.location.pathname + window.location.search + window.location.hash;
              try {
                sessionStorage.setItem('verde_auth_redirect', currentTarget);
              } catch (e) { }
              var isFromNotif = window.location.search.includes('from_notif') || window.location.search.includes('from=notification');
              window.location.href = '../auth/index.html?redirect=' + encodeURIComponent(currentTarget) + (isFromNotif ? '&from=notification' : '');
            }
          }
        });
      }
    }, 50);
  }

  function initCloudPermissionsRealtimeListener() {
    if (!window.verdeFirestore) {
      var pollAttempts = 0;
      var pollTimer = setInterval(function () {
        pollAttempts++;
        if (window.verdeFirestore) {
          clearInterval(pollTimer);
          initCloudPermissionsRealtimeListener();
        } else if (pollAttempts >= 40) {
          clearInterval(pollTimer);
        }
      }, 500);
      return;
    }

    try {
      window.verdeFirestore.collection('settings').doc('permissions').onSnapshot(function (doc) {
        if (doc.exists) {
          var d = doc.data();
          var val = (d && d._data !== undefined) ? d._data : (d.data || d);
          if (val && typeof val === 'object') {
            var u = window.VERDE_SESSION ? window.VERDE_SESSION.getUser() : null;
            var uEmail = u ? (u.email || u.userId || '').toLowerCase() : '';
            var isSuper = u && (u.role === 'SuperAdmin' || uEmail.includes('shahim'));
            if (!isSuper) {
              localStorage.setItem('verde_permissions', JSON.stringify(val));
              if (u) {
                window.VERDE_SESSION.loadPermissions(u);
              }
              if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
                window.VERDE_COMPONENTS.applySidebarPermissions();
              }
              window.VERDE_SESSION.enforceGlobalPermissions();
              window.dispatchEvent(new CustomEvent('verde:permissions-updated', { detail: val }));
            }
          }
        }
      }, function (err) {
        console.warn('[VERDE OS] Realtime permissions listener error:', err);
      });
    } catch (e) {
      console.warn('[VERDE OS] Failed to attach realtime permissions listener:', e);
    }
  }

  window.addEventListener('verde:permissions-updated', function () {
    if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
      var u = window.VERDE_SESSION.getUser();
      if (u) {
        window.VERDE_SESSION.loadPermissions(u);
        window.VERDE_SESSION.enforceGlobalPermissions();
      }
    }
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
      window.VERDE_COMPONENTS.applySidebarPermissions();
    }
  });

  window.addEventListener('verde:workspaces-updated', function () {
    if (window.VERDE_SESSION && typeof window.VERDE_SESSION.validateSession === 'function') {
      window.VERDE_SESSION.validateSession();
    }
  });

  function fetchRemotePermissionsImmediate() {
    try {
      var sessRaw = localStorage.getItem('verde_session');
      if (sessRaw) {
        var sess = JSON.parse(sessRaw);
        var sEmail = sess ? (sess.email || sess.userId || '').toLowerCase() : '';
        if (sess && (sess.role === 'SuperAdmin' || sEmail.includes('shahim'))) return;
      }
      var lastTs = parseInt(sessionStorage.getItem('verde_perm_fetched_at') || '0', 10);
      if (lastTs && (Date.now() - lastTs) < 60000 && localStorage.getItem('verde_permissions')) return;
      sessionStorage.setItem('verde_perm_fetched_at', String(Date.now()));
    } catch (e) {}

    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 4000) : null;
    fetch('https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/settings/permissions', ctrl ? { signal: ctrl.signal } : undefined)
      .then(function (res) { if (timer) clearTimeout(timer); return res.json(); })
      .then(function (d) {
        if (!d || !d.fields) return;
        function parseFVal(v) {
          if (!v) return null;
          if (v.stringValue !== undefined) return v.stringValue;
          if (v.integerValue !== undefined) return parseInt(v.integerValue, 10);
          if (v.doubleValue !== undefined) return parseFloat(v.doubleValue);
          if (v.booleanValue !== undefined) return v.booleanValue;
          if (v.arrayValue !== undefined) return (v.arrayValue.values || []).map(parseFVal);
          if (v.mapValue !== undefined) {
            let o = {};
            for (let k in (v.mapValue.fields || {})) o[k] = parseFVal(v.mapValue.fields[k]);
            return o;
          }
          return null;
        }
        var val = parseFVal(d.fields._data) || parseFVal(d.fields.data);
        if (val && typeof val === 'object') {
          var u = window.VERDE_SESSION ? window.VERDE_SESSION.getUser() : null;
          var uEmail = u ? (u.email || u.userId || '').toLowerCase() : '';
          var isSuper = u && (u.role === 'SuperAdmin' || uEmail.includes('shahim'));
          if (!isSuper) {
            localStorage.setItem('verde_permissions', JSON.stringify(val));
            if (u) {
              window.VERDE_SESSION.loadPermissions(u);
              window.VERDE_SESSION.enforceGlobalPermissions();
            }
            if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
              window.VERDE_COMPONENTS.applySidebarPermissions();
            }
            window.dispatchEvent(new CustomEvent('verde:permissions-updated', { detail: val }));
          }
        }
      })
      .catch(function (e) {
        console.warn('[VERDE OS] Immediate permissions REST fetch warning:', e);
      });
  }

  fetchRemotePermissionsImmediate();
  bootFirebaseSession();
  initCloudPermissionsRealtimeListener();
})();


