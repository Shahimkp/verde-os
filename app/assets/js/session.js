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
        } catch (e) {}
      }

      if (!currentUser && !isAuthPage) {
        var currentTarget = window.location.pathname + window.location.search + window.location.hash;
        try {
          sessionStorage.setItem('verde_auth_redirect', currentTarget);
        } catch(e) {}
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
            } catch(e) {}
            
            const matchedWs = storedWorkspaces.find(w => {
              return (w.userId && w.userId.toLowerCase() === userEmail) ||
                     (w.email && w.email.toLowerCase() === userEmail) ||
                     (w.employeeId && (w.employeeId === currentUser.id || w.employeeId === currentUser.employeeId));
            });

            if (!matchedWs) {
              console.warn('[VERDE OS] Access Denied: User has no active workspace.');
              this.clearSession('no_workspace');
              return null;
            }
            if (matchedWs.canLogin === 'No') {
              this.clearSession('login_disabled');
              return null;
            }
            if (matchedWs.status && matchedWs.status !== 'Active') {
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
        'team', 'finance', 'marketing', 'ai-hub', 'workspace', 'reports', 'settings', 'team-chat', 'admin'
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

        const candidates = [
          user.userId,
          user.email,
          user.id,
          user.employeeId,
          user.userId ? user.userId.toLowerCase() : null,
          user.email ? user.email.toLowerCase() : null
        ].filter(Boolean);

        let userPerms = null;
        for (let key of candidates) {
          if (allPerms[key]) {
            userPerms = allPerms[key];
            break;
          }
        }

        // Case-insensitive key lookup fallback
        if (!userPerms) {
          const lowerCandidates = candidates.map(c => String(c).toLowerCase());
          for (let k in allPerms) {
            if (lowerCandidates.includes(String(k).toLowerCase())) {
              userPerms = allPerms[k];
              break;
            }
          }
        }

        if (userPerms) {
          foundCustomPerms = true;
          if (userPerms.modules) {
            ALL_MODULES.forEach(m => {
              if (userPerms.modules[m] === true) {
                perms.modules[m] = true;
              }
            });
          }
          if (userPerms.actions) {
            Object.keys(userPerms.actions).forEach(a => {
              if (userPerms.actions[a] === true) {
                perms.actions[a] = true;
              }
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
          const ALL_MODULES = ['dashboard', 'my-work', 'tasks', 'projects', 'crm', 'team', 'finance', 'marketing', 'ai-hub', 'workspace', 'reports', 'settings', 'team-chat'];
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
      } catch (e) {}
      if (!u) u = Object.assign({}, DEFAULT_USER);

      // Ensure employeeId is linked properly (e.g. EMP-001)
      if (!u.employeeId || !String(u.employeeId).startsWith('EMP-')) {
        const uEmail = (u.email || u.userId || '').toLowerCase();
        const uName = (u.name || '').toLowerCase();
        const isSuper = u.role === 'SuperAdmin' || uEmail.includes('shahim') || uName.includes('shahim');
        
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
        } catch(e) {}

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

      if (sidebarName) sidebarName.textContent = user.name || 'Shahim';
      if (sidebarRole) sidebarRole.textContent = `${user.workspace || 'VERDE LABS'} ${user.role || 'Member'}`;
      if (sidebarAvatar) sidebarAvatar.textContent = user.initials || 'SH';
      if (profileToggle) profileToggle.textContent = user.initials || 'SH';
      if (profileDropdownName) profileDropdownName.textContent = `${user.name} (${user.role || 'Member'})`;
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
      } catch (e) {}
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
      } catch(e) {}

      const matchedWs = storedWorkspaces.find(w => {
        return (w.userId && w.userId.toLowerCase() === userEmail) ||
               (w.email && w.email.toLowerCase() === userEmail) ||
               (w.employeeId && (w.employeeId === currentUser.id || w.employeeId === currentUser.employeeId));
      });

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
              try {
                const wsDoc = await window.verdeFirestore.collection('settings').doc('emp_workspaces').get();
                if (wsDoc.exists) {
                  const wsData = wsDoc.data();
                  const wsList = (wsData && wsData._data !== undefined) ? wsData._data : (wsData.data || wsData);
                  if (Array.isArray(wsList)) {
                    storedWorkspaces = wsList;
                    localStorage.setItem('verde_emp_workspaces', JSON.stringify(wsList));
                  }
                } else {
                  localStorage.setItem('verde_emp_workspaces', JSON.stringify([]));
                }
              } catch(e) {
                console.warn('[VERDE OS] Remote workspace pre-fetch warning:', e);
              }
            }

            if (storedWorkspaces.length === 0) {
              try {
                const w = localStorage.getItem('verde_emp_workspaces');
                if (w) storedWorkspaces = JSON.parse(w);
              } catch(err) {}
            }
            
            const matchedWs = storedWorkspaces.find(w => {
              return (w.userId && w.userId.toLowerCase() === userEmail) ||
                     (w.email && w.email.toLowerCase() === userEmail) ||
                     w.employeeId === user.uid;
            });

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
            } catch (e) {}

            let empId = (matchedWs && matchedWs.employeeId);
            if (!empId) {
              try {
                const emps = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]');
                const found = emps.find(e => (e.email && e.email.toLowerCase() === userEmail) || (e.name && e.name.toLowerCase().includes('shahim')));
                if (found) empId = found.id;
              } catch(e) {}
            }
            if (!empId && isAdmin) empId = 'EMP-001';

            let currentUser = {
              id: empId || (matchedWs && matchedWs.employeeId) || user.uid,
              name: (matchedWs && (matchedWs.employeeName || matchedWs.name)) || (existingSession && existingSession.name) || (isAdmin ? 'Shahim' : userEmail.split('@')[0]),
              initials: ((matchedWs && (matchedWs.employeeName || matchedWs.name)) || (existingSession && existingSession.name) || (isAdmin ? 'SH' : userEmail)).substring(0, 2).toUpperCase(),
              email: user.email,
              role: isAdmin ? 'SuperAdmin' : ((matchedWs && matchedWs.role) || (existingSession && existingSession.role) || 'Member'),
              workspace: (matchedWs && matchedWs.name) || (existingSession && existingSession.workspace) || (isAdmin ? 'VERDE LABS SuperAdmin' : 'VERDE LABS'),
              department: (matchedWs && matchedWs.department) || (existingSession && existingSession.department) || (isAdmin ? 'Executive' : 'General'),
              userId: (matchedWs && matchedWs.userId) || (existingSession && existingSession.userId) || userEmail,
              employeeId: empId || (matchedWs && matchedWs.employeeId) || (existingSession && existingSession.employeeId) || (isAdmin ? 'EMP-001' : user.uid),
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
            } catch(e) {}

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
              } catch(e) {}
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
              } catch(e) {}
              var isFromNotif = window.location.search.includes('from_notif') || window.location.search.includes('from=notification');
              window.location.href = '../auth/index.html?redirect=' + encodeURIComponent(currentTarget) + (isFromNotif ? '&from=notification' : '');
            }
          }
        });
      }
    }, 50);
  }

  window.addEventListener('verde:workspaces-updated', function () {
    if (window.VERDE_SESSION && typeof window.VERDE_SESSION.validateSession === 'function') {
      window.VERDE_SESSION.validateSession();
    }
  });

  bootFirebaseSession();
})();


