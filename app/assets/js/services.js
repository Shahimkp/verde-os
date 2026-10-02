/* ==========================================================================
   VERDE OS — UNIFIED REST API SERVICE LAYER (SPRING BOOT TARGET)
   Async Promise Services mapped to REST API Endpoints
   ========================================================================== */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════
  // VERDE PUSH NOTIFICATIONS — Native OS Notification Engine
  // Sends real system notifications on phones & desktops via:
  //   1. Notification API (foreground)
  //   2. Service Worker postMessage (background/persistent)
  // ═══════════════════════════════════════════════════════════════════
  var VerdePushNotifications = {
    _permissionGranted: false,
    _initialized: false,

    // Request notification permission from the user
    init: function () {
      if (this._initialized) return Promise.resolve(this._permissionGranted);
      this._initialized = true;

      if (!('Notification' in window)) {
        console.warn('[VERDE OS Push] Notifications API not supported');
        return Promise.resolve(false);
      }

      if (Notification.permission === 'granted') {
        this._permissionGranted = true;
        console.log('[VERDE OS Push] Notifications already permitted');
        return Promise.resolve(true);
      }

      if (Notification.permission === 'denied') {
        console.warn('[VERDE OS Push] Notifications blocked by user');
        return Promise.resolve(false);
      }

      // Permission is 'default' — ask the user
      var self = this;
      return Notification.requestPermission().then(function (result) {
        self._permissionGranted = (result === 'granted');
        console.log('[VERDE OS Push] Permission ' + result);
        return self._permissionGranted;
      });
    },

    // Show a native OS notification
    // options: { body, tag, url, type, silent }
    notify: function (title, options) {
      options = options || {};
      if (!this._permissionGranted && Notification.permission !== 'granted') return;

      // Don't notify if tab/window is focused and visible (user is already looking)
      if (document.visibilityState === 'visible' && document.hasFocus() && !options.forceShow) return;

      var notifBody = options.body || '';
      var notifTag = options.tag || 'verde-' + Date.now();
      var notifUrl = options.url || '/app/dashboard/index.html';
      var notifType = options.type || 'general';

      // Try Service Worker path first (works even when app is in background)
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'SHOW_NOTIFICATION',
          title: title,
          body: notifBody,
          tag: notifTag,
          url: notifUrl,
          notifType: notifType
        });
        return;
      }

      // Fallback: direct Notification API (foreground only)
      try {
        var notif = new Notification(title, {
          body: notifBody,
          icon: '/app/assets/icons/icon-192-v2.png',
          badge: '/app/assets/icons/icon-72-v2.png',
          tag: notifTag,
          vibrate: [100, 50, 100],
          silent: options.silent || false
        });

        notif.onclick = function () {
          window.focus();
          if (notifUrl) window.location.href = notifUrl;
          notif.close();
        };

        // Auto-close after 8 seconds
        setTimeout(function () { notif.close(); }, 8000);
      } catch (e) {
        console.warn('[VERDE OS Push] Notification error:', e);
      }
    }
  };

  // Expose globally
  window.VerdePushNotifications = VerdePushNotifications;


  function mockAsyncResponse(data, delayMs) {
    delayMs = delayMs || 150;
    return new Promise(function (resolve) {
      setTimeout(function () {
        resolve(data);
      }, delayMs);
    });
  }

  function getCurrentUserName() {
    try {
      if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
        var u = window.VERDE_SESSION.getUser();
        if (u && u.name) return u.name;
      }
      var s = localStorage.getItem('verde_session');
      if (s) {
        var parsed = JSON.parse(s);
        if (parsed && parsed.name) return parsed.name;
      }
    } catch (e) {}
    return 'Shahim';
  }

  function getAssigneeDisplayName(assigneeId, fallback) {
    if (!assigneeId || assigneeId === 'Unassigned') return fallback || 'Unassigned';
    try {
      var raw = localStorage.getItem('verde_os_team_employees');
      if (raw) {
        var employees = JSON.parse(raw);
        if (Array.isArray(employees)) {
          var match = employees.find(function(e) {
            return e.id === assigneeId || e.employeeId === assigneeId || (e.name && e.name.toLowerCase() === String(assigneeId).toLowerCase());
          });
          if (match && match.name) return match.name;
        }
      }
    } catch(e) {}
    return fallback || assigneeId;
  }

  window.VerdeServices = {

    // 0. NOTIFICATIONS SERVICE (LOCAL STORAGE BACKED)
    Notifications: {
      STORAGE_KEY: 'verde_os_notifications',

      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
        if (window.updateNotificationUI) window.updateNotificationUI();
        try {
          window.dispatchEvent(new CustomEvent('verde:notifications-updated', { detail: list }));
        } catch(e) {}
        if (window.verdeFirestore) {
          list.slice(0, 60).forEach(function(n) {
            if (n && n.id) {
              window.verdeFirestore.collection('notifications').doc(n.id).set(n).catch(function() {});
            }
          });
        }
      },

      getNotifications: function () {
        return mockAsyncResponse(this._getStorage());
      },

      addNotification: function (title, desc, options) {
        options = options || {};
        var list = this._getStorage();
        var newNotif = {
          id: options.id || ('NOTIF-' + Date.now() + '-' + Math.floor(Math.random() * 1000)),
          title: title,
          desc: desc,
          read: false,
          type: options.type || 'task',
          url: options.url || '',
          createdAt: new Date().toISOString()
        };
        list.unshift(newNotif);
        this._saveStorage(list);

        // In-app floating popup notification with sound
        if (options.silent !== true && window.VerdeInternalNotifications) {
          window.VerdeInternalNotifications.show(title, desc, {
            type: options.type || 'task',
            soundType: options.soundType || 'chime',
            url: options.url
          });
        }

        // Trigger native OS push notification
        if (window.VerdePushNotifications) {
          var pushUrl = options.url || '/app/tasks/index.html';
          var pushType = options.type || 'general';
          if (!options.url) {
            if (title.toLowerCase().indexOf('task') !== -1) {
              pushUrl = '/app/tasks/index.html';
              pushType = 'task';
            } else if (title.toLowerCase().indexOf('message') !== -1 || title.toLowerCase().indexOf('chat') !== -1) {
              pushUrl = '/app/team-chat/index.html';
              pushType = 'chat';
            }
          }
          window.VerdePushNotifications.notify(title, {
            body: desc,
            tag: 'verde-notif-' + newNotif.id,
            url: pushUrl,
            type: pushType
          });
        }

        return mockAsyncResponse(newNotif);
      },

      markAsRead: function (id) {
        var list = this._getStorage();
        if (id) {
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) list[i].read = true;
          }
        } else {
          for (var i = 0; i < list.length; i++) list[i].read = true;
        }
        this._saveStorage(list);
        return mockAsyncResponse({ success: true });
      },

      deleteNotification: function (id) {
        var list = this._getStorage().filter(function(n) { return n.id !== id; });
        if (window.verdeFirestore && id) {
          window.verdeFirestore.collection('notifications').doc(id).delete().catch(function() {});
        }
        this._saveStorage(list);
        return mockAsyncResponse({ success: true });
      },

      clearRead: function () {
        var list = this._getStorage();
        var unread = list.filter(function(n) { return !n.read; });
        var readItems = list.filter(function(n) { return n.read; });
        if (window.verdeFirestore) {
          readItems.forEach(function(n) {
            if (n && n.id) {
              window.verdeFirestore.collection('notifications').doc(n.id).delete().catch(function() {});
            }
          });
        }
        this._saveStorage(unread);
        return mockAsyncResponse({ success: true });
      },

      clearAll: function () {
        var list = this._getStorage();
        if (window.verdeFirestore) {
          list.forEach(function(n) {
            if (n && n.id) {
              window.verdeFirestore.collection('notifications').doc(n.id).delete().catch(function() {});
            }
          });
        }
        this._saveStorage([]);
        return mockAsyncResponse({ success: true });
      }
    },

    // 1. AUTHENTICATION SERVICE (POST /api/v1/auth)
    Auth: {
      login: function (email, password) {
        var user = window.VerdeMockData ? window.VerdeMockData.user : { name: 'Shahim', email: email };
        return mockAsyncResponse({ token: 'mock-jwt-token-verde-labs', user: user });
      },
      logout: function () {
        return mockAsyncResponse({ success: true });
      },
      getCurrentUser: function () {
        return mockAsyncResponse(window.VerdeMockData ? window.VerdeMockData.user : null);
      }
    },

    // 1.5. UNIFIED IDENTITY SERVICE
    Identity: {
      resolveUsers: function() {
        var pMembers = (window.VerdeServices && window.VerdeServices.Team && typeof window.VerdeServices.Team.getMembers === 'function')
          ? window.VerdeServices.Team.getMembers()
          : Promise.resolve([]);
          
        return pMembers.then(function(employees) {
          var users = [];

          function addUser(u) {
            var email = (u.email || '').toLowerCase();
            var name = u.name || u.contactPerson || u.contact || 'Unknown';
            var id = u.id || u.userId || ('USR-' + Math.random().toString(36).substr(2, 9));
            
            var type = 'Workspace Member';
            if (u.id && String(u.id).indexOf('EMP-') === 0) type = 'Employee';
            else if (u.employeeId) type = 'Employee';
            else if (u.role === 'SuperAdmin' || u.role === 'Admin') type = 'Admin';

            var existing = null;
            for (var i = 0; i < users.length; i++) {
              if (email && users[i].email === email) {
                existing = users[i];
                break;
              }
              if (users[i].name.toLowerCase() === name.toLowerCase()) {
                existing = users[i];
                break;
              }
            }

            if (existing) {
              // Merge richer Employee details into existing user
              if (type === 'Employee') {
                existing.type = 'Employee';
                existing.employeeId = u.employeeId || id;
                if (u.role && u.role !== 'User' && u.role !== 'Admin' && u.role !== 'SuperAdmin') existing.role = u.role;
                if (u.department) existing.department = u.department;
                if (u.avatarBg) existing.avatarBg = u.avatarBg;
                if (u.initials) existing.initials = u.initials;
                if (email && !existing.email) existing.email = email;
              } else if (type === 'Admin') {
                // Admin roles shouldn't overwrite Employee display roles, but they upgrade technical type if it was just User
                if (!existing.employeeId) {
                  existing.type = 'Admin';
                  if (u.role) existing.role = u.role;
                }
              }
              return;
            }
            
            // New Person
            users.push({
              id: id,
              name: name,
              email: email || '',
              role: u.role || 'User',
              department: u.department || 'General',
              initials: u.initials || name.substring(0, 2).toUpperCase(),
              avatarBg: u.avatarBg || 'var(--primary)',
              type: type,
              employeeId: type === 'Employee' ? (u.employeeId || id) : null,
              isDeleted: !!u.isDeleted
            });
          }

          // 1. Add currently authenticated user first (from session)
          if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
            var currentUser = window.VERDE_SESSION.getUser();
            if (currentUser) addUser(currentUser);
          }
          
          // 2. Add API/Workspace Members
          var wsRaw = localStorage.getItem('verde_emp_workspaces') || localStorage.getItem('verde_api_members');
          if (wsRaw) {
             try {
               var wsMembers = JSON.parse(wsRaw);
               if (Array.isArray(wsMembers)) {
                 wsMembers.forEach(function(wm) {
                   addUser({
                     id: wm.employeeId || wm.id,
                     name: (wm.employeeName || wm.name || '').replace(' Workspace', '').trim(),
                     email: wm.userId || wm.email,
                     role: wm.role,
                     department: wm.department,
                     employeeId: wm.employeeId || wm.id
                   });
                 });
               }
             } catch(e) {}
          }
          
          // 3. Add HR Employees
          (employees || []).forEach(function(emp) {
            addUser(emp);
          });

          // Generate displayName for final canonical output
          var validUsers = users.filter(function(u) { return !u.isDeleted; });
          validUsers.forEach(function(u) {
            if (u.type === 'Employee' && u.role && u.role !== 'User' && u.role !== 'Admin' && u.role !== 'SuperAdmin') {
              u.displayName = u.name + ' — ' + u.role;
            } else {
              u.displayName = u.name;
            }
          });
          
          return validUsers;
        });
      }
    },

    // 2. CRM SERVICE (LOCAL STORAGE BACKED REST TARGET: /api/v1/crm)
    Crm: {
      LEADS_KEY: 'verde_os_crm_leads',
      CLIENTS_KEY: 'verde_os_crm_clients',
      PARTNERS_KEY: 'verde_os_crm_partners',

      _getLeadsStorage: function () {
        var raw = localStorage.getItem(this.LEADS_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.LEADS_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _getClientsStorage: function () {
        var raw = localStorage.getItem(this.CLIENTS_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.CLIENTS_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _getPartnersStorage: function () {
        var raw = localStorage.getItem(this.PARTNERS_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.PARTNERS_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _saveLeads: function(list) { localStorage.setItem(this.LEADS_KEY, JSON.stringify(list)); },
      _saveClients: function(list) { localStorage.setItem(this.CLIENTS_KEY, JSON.stringify(list)); },
      _savePartners: function(list) { localStorage.setItem(this.PARTNERS_KEY, JSON.stringify(list)); },

      getPartners: function () {
        var list = this._getPartnersStorage().filter(function(p) { return !p.isDeleted; });
        return mockAsyncResponse(list);
      },

      getPartnerById: function(id) {
        var list = this._getPartnersStorage();
        var match = list.filter(function (p) { return p.id === id && !p.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createPartner: function (data) {
        var list = this._getPartnersStorage();
        var now = new Date().toISOString();
        var newPartner = {
          id: data.id || ('PRT-' + Math.floor(1000 + Math.random() * 9000)),
          company: data.company || 'Unknown',
          contactPerson: data.contactPerson || 'Unknown',
          email: data.email || '',
          phone: data.phone || '',
          type: data.type || 'Strategic Partner',
          status: data.status || 'Active',
          dealsCount: parseInt(data.dealsCount || 0, 10),
          notes: data.notes || '',
          createdAt: now,
          updatedAt: now,
          meetings: data.meetings || [],
          activities: data.activities || [{ id: 'ACT-' + Date.now(), action: 'Partner Added', details: 'Added to CRM Partners.', user: getCurrentUserName(), date: now }]
        };
        list.unshift(newPartner);
        this._savePartners(list);
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Partner Added', newPartner.company + ' (' + newPartner.contactPerson + ')');
        }
        return mockAsyncResponse(newPartner);
      },

      updatePartner: function(id, data) {
        var list = this._getPartnersStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            list[i].updatedAt = new Date().toISOString();
            this._savePartners(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deletePartner: function(id) {
        var list = this._getPartnersStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            list[i].updatedAt = new Date().toISOString();
            this._savePartners(list);
            return mockAsyncResponse({success: true});
          }
        }
        return mockAsyncResponse(null);
      },

      getLeads: function () {
        var list = this._getLeadsStorage().filter(function(l) { return !l.isDeleted; });
        return mockAsyncResponse(list);
      },
      
      getLeadById: function(id) {
        var list = this._getLeadsStorage();
        var match = list.filter(function (l) { return l.id === id && !l.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createLead: function (data) {
        var list = this._getLeadsStorage();
        var now = new Date().toISOString();
        var newLead = {
          id: data.id || ('LD-' + Math.floor(1000 + Math.random() * 9000)),
          name: data.name || 'Unknown',
          company: data.company || 'Unknown',
          contactPerson: data.contactPerson || '',
          email: data.email || '',
          phone: data.phone || '',
          source: data.source || 'Website',
          priority: data.priority || 'Medium',
          status: data.status || 'New Lead',
          value: parseFloat(data.value || 0),
          assignedTo: data.assignedTo || 'Unassigned',
          createdAt: now,
          updatedAt: now,
          notes: data.notes || [],
          meetings: data.meetings || [],
          activities: data.activities || [{ id: 'ACT-' + Date.now(), action: 'Lead Created', details: 'Added to CRM.', user: window.VerdeMockData ? window.VerdeMockData.user.name : 'System', date: now }]
        };
        list.unshift(newLead);
        this._saveLeads(list);
        if (window.VerdeToast) window.VerdeToast.success('Lead Created');
        return mockAsyncResponse(newLead);
      },

      updateLead: function (id, data) {
        var list = this._getLeadsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            var statusChanged = data.status && data.status !== list[i].status;
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            if (statusChanged) {
              list[i].activities = list[i].activities || [];
              list[i].activities.unshift({
                id: 'ACT-' + Date.now(),
                action: 'Stage Changed',
                details: 'Lead moved to ' + data.status,
                date: new Date().toISOString(),
                user: window.VerdeMockData ? window.VerdeMockData.user.name : 'System'
              });
            }
            list[i].updatedAt = new Date().toISOString();
            this._saveLeads(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteLead: function(id) {
        var list = this._getLeadsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            list[i].updatedAt = new Date().toISOString();
            this._saveLeads(list);
            return mockAsyncResponse({success: true});
          }
        }
        return mockAsyncResponse(null);
      },

      convertLead: function(id) {
        var self = this;
        return this.getLeadById(id).then(function(lead) {
          if (!lead) return null;
          
          var clientData = {
            company: lead.company,
            contactPerson: lead.contactPerson || 'Unknown',
            email: lead.email,
            phone: lead.phone,
            industry: 'Other',
            status: 'Active',
            revenue: lead.value,
            leadId: lead.id,
            notes: JSON.parse(JSON.stringify(lead.notes || [])),
            meetings: JSON.parse(JSON.stringify(lead.meetings || [])),
            activities: JSON.parse(JSON.stringify(lead.activities || [])),
            proposals: JSON.parse(JSON.stringify(lead.proposals || []))
          };
          
          return self.createClient(clientData).then(function(client) {
            var newActivities = lead.activities || [];
            newActivities.push({
              id: 'ACT-' + Date.now(),
              action: 'Lead Converted',
              details: 'Converted to client ' + client.company,
              user: window.VerdeMockData ? window.VerdeMockData.user.name : 'System',
              date: new Date().toISOString()
            });

            return self.updateLead(id, {
              status: 'Won',
              clientId: client.id,
              activities: newActivities
            }).then(function() {
              if (window.VerdeToast) window.VerdeToast.success('Lead Converted to Client!');
              return { lead: lead, client: client };
            });
          });
        });
      },

      getClients: function () {
        var list = this._getClientsStorage().filter(function(c) { return !c.isDeleted; });
        return mockAsyncResponse(list);
      },

      getClientById: function(id) {
        var list = this._getClientsStorage();
        var match = list.filter(function (c) { return c.id === id && !c.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createClient: function (data) {
        var list = this._getClientsStorage();
        var now = new Date().toISOString();
        var newClient = {
          id: data.id || ('CLI-' + Math.floor(1000 + Math.random() * 9000)),
          company: data.company || 'Unknown',
          contactPerson: data.contactPerson || 'Unknown',
          email: data.email || '',
          phone: data.phone || '',
          industry: data.industry || 'Other',
          status: data.status || 'Active',
          revenue: parseFloat(data.revenue || 0),
          projects: data.projects || [],
          leadId: data.leadId || null,
          createdAt: now,
          updatedAt: now,
          notes: data.notes || [],
          meetings: data.meetings || [],
          proposals: data.proposals || [],
          activities: data.activities || [{ id: 'ACT-' + Date.now(), action: 'Client Created', details: 'Added to CRM.', user: window.VerdeMockData ? window.VerdeMockData.user.name : 'System', date: now }]
        };
        list.unshift(newClient);
        this._saveClients(list);
        return mockAsyncResponse(newClient);
      },

      updateClient: function(id, data) {
        var list = this._getClientsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            list[i].updatedAt = new Date().toISOString();
            this._saveClients(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteClient: function(id) {
        var list = this._getClientsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            list[i].updatedAt = new Date().toISOString();
            this._saveClients(list);
            return mockAsyncResponse({success: true});
          }
        }
        return mockAsyncResponse(null);
      },

      // PROPOSALS MANAGEMENT
      PROPOSALS_KEY: 'verde_os_crm_proposals',

      _getProposalsStorage: function() {
        var raw = localStorage.getItem(this.PROPOSALS_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.PROPOSALS_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _saveProposals: function(list) {
        localStorage.setItem(this.PROPOSALS_KEY, JSON.stringify(list));
      },

      getProposals: function() {
        var list = this._getProposalsStorage().filter(function(p) { return !p.isDeleted; });
        return mockAsyncResponse(list);
      },

      getProposalById: function(id) {
        var list = this._getProposalsStorage();
        var match = list.filter(function(p) { return p.id === id && !p.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createProposal: function(data) {
        var list = this._getProposalsStorage();
        var now = new Date().toISOString();
        var newProp = {
          id: data.id || ('PROP-' + Math.floor(1000 + Math.random() * 9000)),
          title: data.title || 'Proposal',
          client: data.client || 'Unknown',
          leadId: data.leadId || null,
          clientId: data.clientId || null,
          value: parseFloat(data.value || 0),
          validUntil: data.validUntil || '',
          status: data.status || 'Sent',
          assignedTo: data.assignedTo || 'Unassigned',
          notes: data.notes || '',
          createdAt: now,
          updatedAt: now
        };
        list.unshift(newProp);
        this._saveProposals(list);
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Proposal Created', newProp.title + ' for ' + newProp.client + ' (₹' + newProp.value.toLocaleString('en-IN') + ')');
        }
        return mockAsyncResponse(newProp);
      },

      updateProposal: function(id, data) {
        var list = this._getProposalsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            list[i].updatedAt = new Date().toISOString();
            this._saveProposals(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteProposal: function(id) {
        var list = this._getProposalsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            list[i].updatedAt = new Date().toISOString();
            this._saveProposals(list);
            return mockAsyncResponse({ success: true });
          }
        }
        return mockAsyncResponse(null);
      }
    },

    // 3. PROJECTS SERVICE (LOCAL STORAGE BACKED REST TARGET: /api/v1/projects)
    Projects: {
      STORAGE_KEY: 'verde_os_projects',

      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
        window.dispatchEvent(new CustomEvent('verde:projects-updated', { detail: list }));
        if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
          window.VERDE_COMPONENTS.syncBadges();
        }
      },

      getProjects: function (options) {
        options = options || {};
        var list = this._getStorage();
        
        var filtered = list.filter(function (p) {
          if (p.isDeleted) return false;
          if (p.isArchived && !options.includeArchived) return false;
          return true;
        });

        // Newest first by createdAt or order
        var sorted = filtered.sort(function (a, b) {
          var tA = new Date(a.createdAt || 0).getTime();
          var tB = new Date(b.createdAt || 0).getTime();
          return tB - tA;
        });
        return mockAsyncResponse(sorted);
      },

      getProjectById: function (id) {
        if (!id) return mockAsyncResponse(null);
        var searchId = String(id).trim();
        var list = this._getStorage();
        var match = list.filter(function (p) { 
          return p && String(p.id).trim() === searchId && !p.isDeleted; 
        })[0];
        return mockAsyncResponse(match || null);
      },

      createProject: function (projectData) {
        var list = this._getStorage();
        var now = new Date().toISOString();

        var newProj = {
          id: projectData.id || ('PRJ-' + Math.floor(1000 + Math.random() * 9000)),
          name: projectData.name || 'Untitled Project',
          client: projectData.client || 'Internal',
          category: projectData.category || 'Web Development',
          priority: projectData.priority || 'Medium',
          status: projectData.isDraft ? 'Draft' : (projectData.status || 'Active'),
          startDate: projectData.startDate || now.split('T')[0],
          dueDate: projectData.dueDate || '',
          budget: parseFloat(projectData.budget || 0),
          team: projectData.team || ['SH', 'MI'],
          deliverables: projectData.deliverables || '',
          notes: projectData.notes || '',
          progress: projectData.isDraft ? 0 : (projectData.progress || 0),
          isDraft: !!projectData.isDraft,
          milestones: projectData.milestones || [],
          activities: projectData.activities || [{ id: 'ACT-' + Date.now(), action: 'Project Created', details: 'Project initialized in VERDE OS.', date: now, user: getCurrentUserName() }],
          files: projectData.files || [],
          internalNotes: projectData.internalNotes || [],
          detailedTeam: projectData.detailedTeam || (projectData.team || ['SH', 'MI']).map(function(m) { return { id: m, role: 'Member', workload: 'Normal' }; }),
          createdAt: now,
          updatedAt: now
        };

        list.unshift(newProj);
        this._saveStorage(list);

        if (window.VerdeState) {
          window.VerdeState.notify('projects', list);
        }

        return mockAsyncResponse(newProj);
      },

      saveDraft: function (projectData) {
        projectData.isDraft = true;
        return this.createProject(projectData);
      },

      updateProject: function (id, updateData) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            var statusChanged = updateData.status && updateData.status !== list[i].status;
            for (var k in updateData) {
              if (updateData.hasOwnProperty(k)) {
                list[i][k] = updateData[k];
              }
            }
            if (statusChanged) {
              list[i].activities = list[i].activities || [];
              list[i].activities.unshift({
                id: 'ACT-' + Date.now(),
                action: 'Status Changed',
                details: 'Project status changed to ' + updateData.status,
                date: new Date().toISOString(),
                user: getCurrentUserName()
              });
            }
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      addActivity: function (id, action, details) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].activities = list[i].activities || [];
            list[i].activities.unshift({
              id: 'ACT-' + Date.now(),
              action: action,
              details: details,
              date: new Date().toISOString(),
              user: getCurrentUserName()
            });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      addMilestone: function(id, milestoneData) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].milestones = list[i].milestones || [];
            var newMs = {
              id: 'MS-' + Date.now(),
              title: milestoneData.title,
              description: milestoneData.description || '',
              assignee: milestoneData.assignee || 'Unassigned',
              dueDate: milestoneData.dueDate || '',
              status: milestoneData.status || 'Pending',
              completionPct: milestoneData.completionPct || 0
            };
            list[i].milestones.push(newMs);
            list[i].activities = list[i].activities || [];
            list[i].activities.unshift({ id: 'ACT-' + Date.now(), action: 'Milestone Added', details: 'Added milestone: ' + newMs.title, date: new Date().toISOString(), user: 'Shahim' });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },
      
      updateMilestone: function(id, milestoneId, data) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].milestones = list[i].milestones || [];
            var statusChanged = false;
            for (var m = 0; m < list[i].milestones.length; m++) {
              if (list[i].milestones[m].id === milestoneId) {
                statusChanged = data.status && data.status !== list[i].milestones[m].status;
                for (var k in data) {
                  if (data.hasOwnProperty(k)) list[i].milestones[m][k] = data[k];
                }
                if (statusChanged && data.status === 'Completed') {
                  list[i].activities.unshift({ id: 'ACT-' + Date.now(), action: 'Milestone Completed', details: 'Completed milestone: ' + list[i].milestones[m].title, date: new Date().toISOString(), user: getCurrentUserName() });
                }
                break;
              }
            }
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              var isComp = data.status === 'Completed';
              window.VerdeServices.Notifications.addNotification(isComp ? 'Milestone Completed' : 'Milestone Updated', (data.title || 'Milestone') + (isComp ? ' completed' : ' updated'), { type: 'project', soundType: isComp ? 'success' : 'chime', url: '/app/projects/index.html' });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteMilestone: function(id, milestoneId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].milestones = (list[i].milestones || []).filter(function(m) { return m.id !== milestoneId; });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Milestone Removed', 'Milestone was removed', { type: 'project', soundType: 'warning', url: '/app/projects/index.html' });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      addNote: function(id, text) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].internalNotes = list[i].internalNotes || [];
            list[i].internalNotes.push({ id: 'NOTE-' + Date.now(), text: text, date: new Date().toISOString(), author: getCurrentUserName() });
            list[i].activities = list[i].activities || [];
            list[i].activities.unshift({ id: 'ACT-' + Date.now(), action: 'Note Added', details: 'Added an internal note.', date: new Date().toISOString(), user: getCurrentUserName() });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Project Note Added', 'Note posted on ' + list[i].name, { type: 'project', soundType: 'chime', url: '/app/projects/index.html' });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteNote: function(id, noteId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].internalNotes = (list[i].internalNotes || []).filter(function(n) { return n.id !== noteId; });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      addFile: function(id, fileData) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].files = list[i].files || [];
            var newFile = {
              id: 'FILE-' + Date.now(),
              name: fileData.name,
              size: fileData.size,
              date: new Date().toISOString(),
              uploader: getCurrentUserName()
            };
            list[i].files.push(newFile);
            list[i].activities = list[i].activities || [];
            list[i].activities.unshift({ id: 'ACT-' + Date.now(), action: 'File Uploaded', details: 'Uploaded file: ' + newFile.name, date: new Date().toISOString(), user: getCurrentUserName() });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('File Uploaded', newFile.name + ' uploaded to ' + list[i].name, { type: 'project', soundType: 'chime', url: '/app/projects/index.html' });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },
      
      deleteFile: function(id, fileId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].files = (list[i].files || []).filter(function(f) { return f.id !== fileId; });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteProject: function (id, permanent) {
        var list = this._getStorage();
        if (permanent) {
          list = list.filter(function (p) { return p.id !== id; });
        } else {
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
              list[i].isDeleted = true;
              list[i].updatedAt = new Date().toISOString();
              break;
            }
          }
        }
        this._saveStorage(list);
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Project Removed', 'Project was deleted', { type: 'project', soundType: 'warning', url: '/app/projects/index.html' });
        }
        return mockAsyncResponse({ success: true });
      },

      archiveProject: function (id) {
        return this.updateProject(id, { isArchived: true, status: 'Archived' });
      },

      restoreProject: function (id) {
        return this.updateProject(id, { isArchived: false, status: 'Active' });
      }
    },

    // 4. TASKS SERVICE (LOCAL STORAGE BACKED REST TARGET: /api/v1/tasks)
    Tasks: {
      STORAGE_KEY: 'verde_os_tasks',

      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
        window.dispatchEvent(new CustomEvent('verde:tasks-updated', { detail: list }));
        if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
          window.VERDE_COMPONENTS.syncBadges();
        }
      },

      getTasks: function (options) {
        options = options || {};
        var list = this._getStorage();
        var filtered = list.filter(function (t) {
          if (t.isDeleted) return false;
          if (t.status === 'Archived' && !options.includeArchived) return false;
          return true;
        });
        var sorted = filtered.sort(function (a, b) {
          var tA = new Date(a.createdAt || 0).getTime();
          var tB = new Date(b.createdAt || 0).getTime();
          return tB - tA;
        });
        return mockAsyncResponse(sorted);
      },

      getTaskById: function (id) {
        var list = this._getStorage();
        var match = list.filter(function (t) { return t.id === id && !t.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createTask: function (data) {
        var list = this._getStorage();
        var now = new Date().toISOString();
        var currentUserName = getCurrentUserName();
        var clientId = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('verde_client_tab_id')) || ('tab_' + Math.random().toString(36).substring(2, 9));
        if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem('verde_client_tab_id')) {
          sessionStorage.setItem('verde_client_tab_id', clientId);
        }

        var isAssigned = data.assigneeId && data.assigneeId !== 'Unassigned';
        var assigneeName = data.assignee || (isAssigned ? getAssigneeDisplayName(data.assigneeId) : 'Unassigned');

        var newTask = {
          id: data.id || ('TSK-' + Math.floor(1000 + Math.random() * 9000)),
          title: data.title || 'Untitled Task',
          description: data.description || '',
          projectId: data.projectId || null,
          assigneeId: data.assigneeId || 'Unassigned',
          assignee: assigneeName,
          status: data.status || 'To Do',
          priority: data.priority || 'Medium',
          dueDate: data.dueDate || '',
          estimatedHours: parseFloat(data.estimatedHours || 0),
          tags: data.tags || [],
          dependencies: data.dependencies || [],
          recurrence: data.recurrence || 'None',
          reminder: data.reminder || 'None',
          attachmentsCount: 0,
          commentsCount: 0,
          timeline: [{ id: 'ACT-' + Date.now(), action: 'Task Created', details: 'Task initialized by ' + currentUserName, date: now, user: currentUserName }],
          subtasks: [],
          comments: [],
          attachments: [],
          createdAt: now,
          updatedAt: now,
          lastModifiedBy: currentUserName,
          lastModifiedClient: clientId,
          lastModifiedAction: isAssigned ? 'assigned' : 'created',
          lastModifiedTimestamp: Date.now()
        };
        list.unshift(newTask);
        this._saveStorage(list);

        if (window.VerdeServices.Notifications) {
          var notifTitle = isAssigned ? 'Task Assigned' : 'New Task Created';
          var notifDesc = isAssigned
            ? '"' + newTask.title + '" was assigned to ' + assigneeName + ' by ' + currentUserName
            : '"' + newTask.title + '" was created by ' + currentUserName;
          window.VerdeServices.Notifications.addNotification(notifTitle, notifDesc, {
            type: 'task',
            soundType: 'chime',
            url: '/app/tasks/index.html?taskId=' + encodeURIComponent(newTask.id)
          });
        }

        return mockAsyncResponse(newTask);
      },

      updateTask: function (id, data) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            var oldStatus = list[i].status;
            var newStatus = data.status || oldStatus;
            
            // SMART STATUS: Prevent moving blocked tasks to Completed
            if (newStatus === 'Completed' && oldStatus !== 'Completed') {
              var deps = list[i].dependencies || [];
              var isBlocked = false;
              for (var d = 0; d < deps.length; d++) {
                var depTask = list.find(t => t.id === deps[d]);
                if (depTask && depTask.status !== 'Completed') {
                  isBlocked = true;
                  break;
                }
              }
              if (isBlocked) {
                return Promise.reject(new Error('Cannot complete task. It is blocked by incomplete dependencies.'));
              }
            }

            var statusChanged = newStatus !== oldStatus;
            var priorityChanged = data.priority && data.priority !== list[i].priority;
            var oldAssigneeId = list[i].assigneeId;
            var newAssigneeId = data.assigneeId !== undefined ? data.assigneeId : oldAssigneeId;
            var assigneeChanged = newAssigneeId !== oldAssigneeId && newAssigneeId && newAssigneeId !== 'Unassigned';
            
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            
            var currentUserName = getCurrentUserName();
            var clientId = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('verde_client_tab_id')) || ('tab_' + Math.random().toString(36).substring(2, 9));
            if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem('verde_client_tab_id')) {
              sessionStorage.setItem('verde_client_tab_id', clientId);
            }
            
            var now = new Date().toISOString();
            list[i].timeline = list[i].timeline || [];
            list[i].updatedAt = now;
            list[i].lastModifiedBy = currentUserName;
            list[i].lastModifiedClient = clientId;
            list[i].lastModifiedTimestamp = Date.now();

            var taskUrl = '/app/tasks/index.html?taskId=' + encodeURIComponent(list[i].id);

            if (assigneeChanged) {
              var newAssigneeName = data.assignee || getAssigneeDisplayName(newAssigneeId);
              list[i].assignee = newAssigneeName;
              list[i].lastModifiedAction = 'assigned';
              list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Task Assigned', details: 'Assigned to ' + newAssigneeName + ' by ' + currentUserName, date: now, user: currentUserName });
              if (window.VerdeServices.Notifications) {
                window.VerdeServices.Notifications.addNotification('Task Assigned', '"' + list[i].title + '" was assigned to ' + newAssigneeName + ' by ' + currentUserName, {
                  type: 'task',
                  soundType: 'chime',
                  url: taskUrl
                });
              }
            } else if (statusChanged) {
              list[i].lastModifiedAction = 'status_changed';
              list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Status Changed', details: 'Status changed to ' + newStatus + ' by ' + currentUserName, date: now, user: currentUserName });
              if (newStatus === 'Completed') {
                if (window.VerdeServices.Notifications) {
                  window.VerdeServices.Notifications.addNotification('Task Completed', '"' + list[i].title + '" was completed by ' + currentUserName + '.', {
                    type: 'task',
                    soundType: 'success',
                    url: taskUrl
                  });
                }
                
                // UNBLOCK check: If any task depends on this one, notify that it is unblocked
                var unblockedTasks = list.filter(t => (t.dependencies || []).includes(list[i].id) && t.status !== 'Completed');
                unblockedTasks.forEach(ut => {
                  var allDepsCompleted = true;
                  (ut.dependencies || []).forEach(depId => {
                    var depT = list.find(tx => tx.id === depId);
                    if (depT && depT.status !== 'Completed' && depT.id !== list[i].id) allDepsCompleted = false;
                  });
                  if (allDepsCompleted && window.VerdeServices.Notifications) {
                    window.VerdeServices.Notifications.addNotification('Dependency Unblocked', ut.title + ' is now ready to start.', { type: 'task', soundType: 'success', url: '/app/tasks/index.html?taskId=' + encodeURIComponent(ut.id) });
                  }
                });
              } else {
                if (window.VerdeServices.Notifications) {
                  window.VerdeServices.Notifications.addNotification('Task Status Updated', '"' + list[i].title + '" moved to ' + newStatus + ' by ' + currentUserName, {
                    type: 'task',
                    soundType: 'chime',
                    url: taskUrl
                  });
                }

                // RECURRENCE logic: auto-generate next occurrence
                if (list[i].recurrence && list[i].recurrence !== 'None') {
                  var nextDue = new Date();
                  var currentDue = list[i].dueDate ? new Date(list[i].dueDate) : new Date();
                  if (list[i].recurrence === 'Daily') nextDue.setDate(currentDue.getDate() + 1);
                  else if (list[i].recurrence === 'Weekly') nextDue.setDate(currentDue.getDate() + 7);
                  else if (list[i].recurrence === 'Monthly') nextDue.setMonth(currentDue.getMonth() + 1);
                  else if (list[i].recurrence === 'Yearly') nextDue.setFullYear(currentDue.getFullYear() + 1);
                  
                  var clonedTask = JSON.parse(JSON.stringify(list[i]));
                  clonedTask.id = 'TSK-' + Math.floor(Math.random() * 9000 + 1000);
                  clonedTask.status = 'To Do';
                  clonedTask.dueDate = nextDue.toISOString().split('T')[0];
                  clonedTask.timeline = [{ id: 'ACT-AUTO', action: 'Task Auto-Generated', details: 'Generated via recurrence rule.', date: now, user: 'System' }];
                  clonedTask.createdAt = now;
                  clonedTask.updatedAt = now;
                  clonedTask.commentsCount = 0;
                  clonedTask.attachmentsCount = 0;
                  clonedTask.comments = [];
                  clonedTask.attachments = [];
                  list.unshift(clonedTask);
                }
              }
            } else if (priorityChanged) {
              list[i].lastModifiedAction = 'priority_changed';
              list[i].timeline.unshift({ id: 'ACT-' + Date.now() + 1, action: 'Priority Changed', details: 'Priority set to ' + data.priority + ' by ' + currentUserName, date: now, user: currentUserName });
              if (window.VerdeServices.Notifications) {
                window.VerdeServices.Notifications.addNotification('Task Priority Changed', '"' + list[i].title + '" priority set to ' + data.priority + ' by ' + currentUserName, {
                  type: 'task',
                  soundType: 'chime',
                  url: taskUrl
                });
              }
            } else {
              // General edit (title, description, due date, hours, recurrence, reminder, etc.)
              list[i].lastModifiedAction = 'edited';
              list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Task Edited', details: 'Task details updated by ' + currentUserName, date: now, user: currentUserName });
              if (window.VerdeServices.Notifications) {
                window.VerdeServices.Notifications.addNotification('Task Updated', '"' + list[i].title + '" was updated by ' + currentUserName, {
                  type: 'task',
                  soundType: 'chime',
                  url: taskUrl
                });
              }
            }
            
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      
      addSubtask: function(taskId, title) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === taskId) {
            list[i].subtasks = list[i].subtasks || [];
            var newSub = { id: 'ST-' + Date.now(), title: title, completed: false, createdAt: new Date().toISOString() };
            list[i].subtasks.push(newSub);
            list[i].timeline = list[i].timeline || [];
            list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Subtask Added', details: 'Added: ' + title, date: new Date().toISOString(), user: getCurrentUserName() });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Subtask Added', title + ' added to task', { type: 'task', soundType: 'chime', url: '/app/tasks/index.html?taskId=' + encodeURIComponent(taskId) });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },
      
      toggleSubtask: function(taskId, subtaskId, completed) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === taskId) {
            list[i].subtasks = list[i].subtasks || [];
            for (var j = 0; j < list[i].subtasks.length; j++) {
              if (list[i].subtasks[j].id === subtaskId) {
                list[i].subtasks[j].completed = completed;
                list[i].timeline = list[i].timeline || [];
                var statusStr = completed ? 'Completed' : 'Unchecked';
                list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Subtask ' + statusStr, details: list[i].subtasks[j].title, date: new Date().toISOString(), user: getCurrentUserName() });
                break;
              }
            }
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification(completed ? 'Subtask Completed' : 'Subtask Reopened', 'Subtask ' + (completed ? 'completed' : 'reopened'), { type: 'task', soundType: completed ? 'success' : 'chime', url: '/app/tasks/index.html?taskId=' + encodeURIComponent(taskId) });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteSubtask: function(taskId, subtaskId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === taskId) {
            list[i].subtasks = list[i].subtasks || [];
            list[i].subtasks = list[i].subtasks.filter(st => st.id !== subtaskId);
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      addComment: function(taskId, authorId, text) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === taskId) {
            list[i].comments = list[i].comments || [];
            var newComment = { id: 'CMT-' + Date.now(), authorId: authorId, text: text, createdAt: new Date().toISOString() };
            list[i].comments.push(newComment);
            list[i].commentsCount = list[i].comments.length;
            list[i].timeline = list[i].timeline || [];
            list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Comment Added', details: 'By ' + authorId, date: new Date().toISOString(), user: authorId });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('New Comment', authorId + ': "' + (text.length > 50 ? text.substring(0, 50) + '...' : text) + '"', { type: 'task', soundType: 'message', url: '/app/tasks/index.html?taskId=' + encodeURIComponent(taskId) });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteComment: function(taskId, commentId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === taskId) {
            list[i].comments = list[i].comments || [];
            list[i].comments = list[i].comments.filter(c => c.id !== commentId);
            list[i].commentsCount = list[i].comments.length;
            list[i].timeline = list[i].timeline || [];
            list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Comment Deleted', details: 'Comment removed', date: new Date().toISOString(), user: getCurrentUserName() });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      addAttachment: function(taskId, name, sizeStr) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === taskId) {
            list[i].attachments = list[i].attachments || [];
            var newAtt = { id: 'ATT-' + Date.now(), name: name, size: sizeStr, createdAt: new Date().toISOString() };
            list[i].attachments.push(newAtt);
            list[i].attachmentsCount = list[i].attachments.length;
            list[i].timeline = list[i].timeline || [];
            list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Attachment Uploaded', details: name, date: new Date().toISOString(), user: getCurrentUserName() });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Attachment Uploaded', name + ' (' + sizeStr + ') attached', { type: 'task', soundType: 'chime', url: '/app/tasks/index.html?taskId=' + encodeURIComponent(taskId) });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },
      
      deleteAttachment: function(taskId, attachmentId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === taskId) {
            list[i].attachments = list[i].attachments || [];
            list[i].attachments = list[i].attachments.filter(a => a.id !== attachmentId);
            list[i].attachmentsCount = list[i].attachments.length;
            list[i].timeline = list[i].timeline || [];
            list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Attachment Deleted', details: 'Attachment removed', date: new Date().toISOString(), user: getCurrentUserName() });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteTask: function (id, permanent) {
        var list = this._getStorage();
        if (permanent) {
          list = list.filter(function (t) { return t.id !== id; });
        } else {
          for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) {
              list[i].isDeleted = true;
              list[i].updatedAt = new Date().toISOString();
              list[i].timeline = list[i].timeline || [];
              list[i].timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Deleted', details: 'Task deleted.', date: new Date().toISOString(), user: getCurrentUserName() });
              break;
            }
          }
        }
        this._saveStorage(list);
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Task Deleted', 'Task was removed', { type: 'task', soundType: 'warning', url: '/app/tasks/index.html' });
        }
        return mockAsyncResponse({ success: true });
      }
    },

    // 5. FINANCE SERVICE (LOCAL STORAGE BACKED)
    Finance: {
      STORAGE_KEY: 'verde_os_finance_transactions',
      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },
      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
      },
      getInvoices: function () {
        var list = this._getStorage().filter(function(i) { return !i.isDeleted; });
        return mockAsyncResponse(list);
      },
      createTransaction: function (txData) {
        var list = this._getStorage();
        var now = new Date().toISOString();
        var newTx = {
          id: txData.id || ('INV-' + Math.floor(1000 + Math.random() * 9000)),
          invoiceNumber: txData.invoiceNumber || ('INV-' + Math.floor(1000 + Math.random() * 9000)),
          client: txData.client || 'Unknown',
          description: txData.description || 'Service',
          amount: parseFloat(txData.amount || 0),
          type: txData.type || 'Income',
          status: txData.status || 'Completed',
          date: txData.date || now.split('T')[0],
          createdAt: now
        };
        list.unshift(newTx);
        this._saveStorage(list);
        if (window.VerdeServices.Notifications) {
          var txTitle = newTx.type === 'Income' ? 'Payment Received' : 'Expense Recorded';
          window.VerdeServices.Notifications.addNotification(txTitle, (newTx.description || newTx.category || 'Transaction') + ': ₹' + Number(newTx.amount).toLocaleString('en-IN') + ' (' + newTx.client + ')', { type: 'finance', soundType: newTx.type === 'Income' ? 'success' : 'chime', url: '/app/finance/index.html' });
        }
        return mockAsyncResponse(newTx);
      },
      deleteTransaction: function (id) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Transaction Removed', 'Transaction record was deleted', { type: 'finance', soundType: 'warning', url: '/app/finance/index.html' });
            }
            return mockAsyncResponse({ success: true });
          }
        }
        return mockAsyncResponse(null);
      }
    },

    // 6. MEETINGS/CALENDAR SERVICE (LOCAL STORAGE BACKED)
    Meetings: {
      STORAGE_KEY: 'verde_os_meetings',
      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },
      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
      },
      getMeetings: function () {
        var list = this._getStorage().filter(function(m) { return !m.isDeleted; });
        return mockAsyncResponse(list);
      },
      createMeeting: function (data) {
        var list = this._getStorage();
        var newMtg = {
          id: data.id || ('MTG-' + Math.floor(1000 + Math.random() * 9000)),
          client: data.client || 'Internal',
          title: data.title || data.purpose || 'Meeting',
          purpose: data.purpose || data.title || 'Meeting',
          date: data.date || new Date().toISOString().split('T')[0],
          time: data.time || '10:00 AM',
          duration: data.duration || '30 min',
          owner: data.owner || (window.VERDE_SESSION ? window.VERDE_SESSION.getUser().name : 'Shahim'),
          notes: data.notes || '',
          status: data.status || 'Scheduled',
          leadId: data.leadId || null,
          clientId: data.clientId || null,
          partnerId: data.partnerId || null,
          targetType: data.targetType || (data.partnerId ? 'partner' : (data.clientId ? 'client' : (data.leadId ? 'lead' : 'other'))),
          createdAt: new Date().toISOString()
        };
        list.unshift(newMtg);
        this._saveStorage(list);
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Meeting Scheduled', newMtg.title + ' on ' + newMtg.date + ' at ' + (newMtg.time || '10:00 AM'), { type: 'meeting', soundType: 'chime', url: '/app/dashboard/index.html' });
        }
        return mockAsyncResponse(newMtg);
      },
      updateMeeting: function(id, data) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Meeting Updated', list[i].title + ' details updated', { type: 'meeting', soundType: 'chime', url: '/app/dashboard/index.html' });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },
      deleteMeeting: function (id) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            this._saveStorage(list);
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Meeting Cancelled', (list[i] ? list[i].title : 'Meeting') + ' was cancelled', { type: 'meeting', soundType: 'warning', url: '/app/dashboard/index.html' });
            }
            return mockAsyncResponse({ success: true });
          }
        }
        return mockAsyncResponse(null);
      }
    },

    // 7. REPORTS SERVICE (LOCAL STORAGE BACKED)
    Reports: {
      STORAGE_KEY: 'verde_os_reports',
      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },
      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
      },
      getReports: function () {
        return mockAsyncResponse(this._getStorage());
      },
      generateReport: function (name, category) {
        var list = this._getStorage();
        var newRep = {
          id: 'REP-' + Date.now(),
          name: name,
          category: category,
          author: window.VERDE_SESSION ? window.VERDE_SESSION.getUser().name : 'System',
          generatedDate: new Date().toISOString().split('T')[0],
          status: 'Ready'
        };
        list.unshift(newRep);
        this._saveStorage(list);
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Report Generated', name + ' is ready.', { type: 'report', soundType: 'success', url: '/app/reports/index.html' });
        }
        return mockAsyncResponse(newRep);
      }
    },

    // 8. TEAM SERVICE (LOCAL STORAGE BACKED)
    Team: {
      STORAGE_KEY: 'verde_os_team_employees',
      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        var list = [];
        if (raw) {
          try { list = JSON.parse(raw); } catch (e) { list = []; }
        }
        if (!Array.isArray(list) || list.length === 0) {
          list = [{ id: 'EMP-001', name: 'Shahim KP', role: 'Managing Director', department: 'Executive', initials: 'SK', avatarBg: 'var(--primary)', status: 'Online', workload: '0%', email: 'shahim091@gmail.com' }];
        }
        var wsRaw = localStorage.getItem('verde_emp_workspaces');
        if (wsRaw) {
          try {
            var wsList = JSON.parse(wsRaw);
            if (Array.isArray(wsList)) {
              var changed = false;
              wsList.forEach(function(w) {
                if (!w) return;
                var wId = w.employeeId || w.id;
                var wName = (w.employeeName || w.name || '').replace(' Workspace', '').trim();
                var wEmail = (w.userId || w.email || '').toLowerCase().trim();
                if (!wName) return;
                var exists = list.some(function(e) {
                  return (wId && e.id === wId) || (wEmail && e.email && e.email.toLowerCase() === wEmail) || (e.name && e.name.toLowerCase() === wName.toLowerCase());
                });
                if (!exists) {
                  var fn = wName.split(' ')[0] || '';
                  var ln = wName.split(' ').slice(1).join(' ') || '';
                  var initials = (fn.substring(0, 1) + ln.substring(0, 1)).toUpperCase() || wName.substring(0, 2).toUpperCase();
                  list.push({
                    id: wId || ('EMP-' + Math.floor(1000 + Math.random() * 9000)),
                    name: wName,
                    role: w.role || 'Member',
                    department: w.department || 'General',
                    initials: initials,
                    avatarBg: 'var(--primary)',
                    status: (w.status && w.status.toLowerCase() === 'active') ? 'Active' : (w.status || 'Active'),
                    workload: '0%',
                    email: wEmail
                  });
                  changed = true;
                }
              });
              if (changed) {
                localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
              }
            }
          } catch(e) {}
        }
        return list;
      },
      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
      },
      getMembers: function () {
        return mockAsyncResponse(this._getStorage().filter(function(m) { return !m.isDeleted; }));
      },
      inviteMember: function (email, role) {
        var list = this._getStorage();
        var newMem = {
          id: 'EMP-' + Math.floor(1000 + Math.random() * 9000),
          name: email.split('@')[0],
          email: email,
          role: role || 'Employee',
          department: 'General',
          initials: email.substring(0,2).toUpperCase(),
          avatarBg: 'var(--primary)',
          status: 'Invited',
          workload: '0%'
        };
        list.push(newMem);
        this._saveStorage(list);
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Team Member Invited', email + ' invited as ' + (role || 'Employee'), { type: 'team', soundType: 'success', url: '/app/team/index.html' });
        }
        return mockAsyncResponse(newMem);
      }
    },

    // 9. MARKETING SERVICE (LOCAL STORAGE BACKED)
    Marketing: {
      STORAGE_KEY: 'verde_os_marketing',
      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          var initialSeed = [
            { id: 'MK-1', name: 'Q4 Enterprise SaaS Targeting', platform: 'Google Ads', budget: '$15,000', status: 'Running', perf: '+12%' },
            { id: 'MK-2', name: 'Product Update Walkthroughs', platform: 'Instagram', budget: '$4,500', status: 'Running', perf: '+8%' },
            { id: 'MK-3', name: 'B2B Networking Lead Gen', platform: 'LinkedIn', budget: '$12,000', status: 'Draft', perf: '--' }
          ];
          localStorage.setItem(this.STORAGE_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },
      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
      },
      getCampaigns: function () {
        return mockAsyncResponse(this._getStorage());
      }
    },

    // 10. AI HUB SERVICE (DYNAMIC GENERATION)
    Ai: {
      getInsights: function () {
        return new Promise(function(resolve) {
          // Gather data to generate insights
          var p1 = window.VerdeServices.Tasks ? window.VerdeServices.Tasks.getTasks() : Promise.resolve([]);
          var p2 = window.VerdeServices.Projects ? window.VerdeServices.Projects.getProjects() : Promise.resolve([]);
          var p3 = window.VerdeServices.Crm ? window.VerdeServices.Crm.getClients() : Promise.resolve([]);
          var p4 = window.VerdeServices.Finance ? window.VerdeServices.Finance.getInvoices() : Promise.resolve([]);
          
          Promise.all([p1, p2, p3, p4]).then(function(results) {
            var tasks = results[0] || [];
            var projects = results[1] || [];
            var clients = results[2] || [];
            var finances = results[3] || [];
            
            var insights = [];
            
            // Task Insight
            var overdue = tasks.filter(t => t.status !== 'Completed' && t.dueDate && new Date(t.dueDate) < new Date()).length;
            if (overdue > 0) {
              insights.push(overdue + ' task' + (overdue > 1 ? 's are' : ' is') + ' currently overdue.');
            } else {
              var upcoming = tasks.filter(t => t.status !== 'Completed').length;
              insights.push('You have ' + upcoming + ' pending tasks in your pipeline.');
            }
            
            // Project Insight
            var atRisk = projects.filter(p => p.status === 'At Risk').length;
            if (atRisk > 0) {
              insights.push(atRisk + ' project' + (atRisk > 1 ? 's are' : ' is') + ' marked as "At Risk".');
            } else {
              var active = projects.filter(p => p.status === 'Active').length;
              insights.push(active + ' active projects are progressing steadily.');
            }
            
            // Client Insight
            var newClients = clients.filter(c => c.createdAt && new Date(c.createdAt) > new Date(Date.now() - 30*24*60*60*1000)).length;
            if (newClients > 0) {
              insights.push(newClients + ' new client' + (newClients > 1 ? 's' : '') + ' onboarded in the last 30 days.');
            }
            
            // Finance Insight
            var pendingInv = finances.filter(f => f.type === 'Income' && f.status === 'Processing').length;
            if (pendingInv > 0) {
              insights.push(pendingInv + ' income invoice' + (pendingInv > 1 ? 's are' : ' is') + ' currently processing.');
            }
            
            if (insights.length < 3) {
              insights.push('Revenue forecast for Q4 projected at +18% growth based on historical trends.');
            }
            if (insights.length < 3) {
              insights.push('Consider scheduling a review meeting for clients with no active projects.');
            }
            
            resolve(insights.slice(0, 4));
          }).catch(function() {
            resolve([
              'System is analyzing data to provide insights.',
              'Ensure all tasks and projects are up to date.',
              'Schedule client check-ins regularly.'
            ]);
          });
        });
      }
    },

    // 11. WORKSPACE & SETTINGS SERVICES
    Workspace: {
      getWorkspaceInfo: function () {
        return mockAsyncResponse(window.VerdeState ? window.VerdeState.get('workspace') : {});
      }
    },

    Settings: {
      getSettings: function () {
        return mockAsyncResponse({ theme: 'light', notificationsEnabled: true });
      }
    }
  };

})();
