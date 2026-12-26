/* ==========================================================================
   VERDE OS â€” APPLICATION ENTRY POINT & ORCHESTRATOR
   Initializes State, Components, Services, Navigation & Permissions
   ========================================================================== */

(function () {
  'use strict';


  // --- AUTOMATIC ONE-TIME MOCK DATA PURGE (Ensures clean real data start) ---
  (function purgeDemoMockData() {
    var PURGE_FLAG = 'verde_os_clean_data_purged_v7';
    if (localStorage.getItem(PURGE_FLAG) === 'true') {
      return;
    }

    try {
      console.log('[VERDE OS] Cleaning mock data for real data initialization...');

      // 1. Team Employees: Retain Shahim KP and any real user created
      var rawEmps = localStorage.getItem('verde_os_team_employees');
      var emps = rawEmps ? JSON.parse(rawEmps) : [];
      var demoNames = ['demo member dummy'];
      var realEmps = emps.filter(function(e) {
        if (!e || !e.name) return false;
        var nameLower = (e.name || '').toLowerCase().trim();
        return !demoNames.includes(nameLower);
      });

      var hasAdmin = realEmps.some(function(e) {
        return (e.email || '').toLowerCase() === 'shahim091@gmail.com' || (e.name || '').toLowerCase().includes('shahim');
      });
      if (!hasAdmin) {
        realEmps.unshift({
          id: 'EMP-001',
          name: 'Shahim KP',
          role: 'Managing Director',
          department: 'Executive',
          initials: 'SK',
          avatarBg: 'var(--primary)',
          status: 'Online',
          workload: '0%',
          email: 'shahim091@gmail.com'
        });
      }
      localStorage.setItem('verde_os_team_employees', JSON.stringify(realEmps));

      // 2. Clear all mock operational storage
      var mockKeys = [
        'verde_marketing_campaigns',
        'verde_marketing_posts',
        'verde_os_meetings',
        'verde_os_reports'
      ];
      mockKeys.forEach(function(k) {
        localStorage.setItem(k, JSON.stringify([]));
      });

      // 3. Clean workspace members and departments
      var wsMembers = localStorage.getItem('verde_ws_members');
      if (wsMembers) {
        var pWs = JSON.parse(wsMembers);
        var fWs = pWs.filter(function(m) {
          return !demoNames.includes((m.name || '').toLowerCase().trim());
        });
        localStorage.setItem('verde_ws_members', JSON.stringify(fWs.length > 0 ? fWs : [
          { id: 'EMP-001', name: 'Shahim KP', email: 'shahim091@gmail.com', role: 'Managing Director', status: 'Active', permissions: ['Read','Write','Edit','Delete','Manage'] }
        ]));
      }

      var depts = localStorage.getItem('verde_departments');
      if (depts) {
        var pDepts = JSON.parse(depts);
        localStorage.setItem('verde_departments', JSON.stringify(pDepts));
      }

      localStorage.setItem(PURGE_FLAG, 'true');
      console.log('[VERDE OS] Mock data purged successfully.');

      if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
        window.VERDE_COMPONENTS.syncBadges();
      }
    } catch(err) {
      console.warn('[VERDE OS] Auto-purge warning:', err);
    }
  })();

  // --- AUTOMATIC PURGE OF SAMPLE INVOICES & TOMBSTONE TRACKING ---
  (function purgeSampleInvoices() {
    try {
      var tombstoneKey = 'verde_deleted_ids';
      var deletedIds = [];
      try { deletedIds = JSON.parse(localStorage.getItem(tombstoneKey) || '[]'); } catch(e) { deletedIds = []; }
      if (!Array.isArray(deletedIds)) deletedIds = [];
      ['INV-1001', 'INV-1002'].forEach(function(id) {
        if (!deletedIds.includes(id)) deletedIds.push(id);
      });
      localStorage.setItem(tombstoneKey, JSON.stringify(deletedIds));

      // Clean from verde_finance_invoices & verde_os_finance_transactions
      ['verde_finance_invoices', 'verde_os_finance_transactions'].forEach(function(k) {
        var raw = localStorage.getItem(k);
        if (raw) {
          try {
            var items = JSON.parse(raw);
            if (Array.isArray(items)) {
              var filtered = items.filter(function(inv) {
                if (!inv) return false;
                var id = inv.id || inv.invoiceNumber || '';
                var client = (inv.clientName || '').toLowerCase();
                if (id === 'INV-1001' || id === 'INV-1002') return false;
                if (client.includes('nexus tech') || client.includes('apex brand')) return false;
                return true;
              });
              if (filtered.length !== items.length) {
                localStorage.setItem(k, JSON.stringify(filtered));
              }
            }
          } catch(e) {}
        }
      });
    } catch(err) {
      console.warn('[VERDE OS] Sample invoices purge warning:', err);
    }
  })();

  // --- UNIVERSAL RECORD DELETION HELPER ---
  window.verdeDeleteRecord = function(collectionName, recordId, storageKey, altStorageKey) {
    if (!recordId) return Promise.resolve();

    // 1. Record in persistent deleted tombstones
    try {
      var dList = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]');
      if (!Array.isArray(dList)) dList = [];
      if (!dList.includes(recordId)) {
        dList.push(recordId);
        localStorage.setItem('verde_deleted_ids', JSON.stringify(dList));
      }
    } catch(e) {}

    // 2. Remove from LocalStorage
    [storageKey, altStorageKey].filter(Boolean).forEach(function(k) {
      try {
        var raw = localStorage.getItem(k);
        if (raw) {
          var arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            var filtered = arr.filter(function(item) {
              return item && item.id !== recordId && item.invoiceNumber !== recordId && item.expenseId !== recordId && item.paymentId !== recordId;
            });
            localStorage.setItem(k, JSON.stringify(filtered));
          }
        }
      } catch(e) {}
    });

    // 3. Delete from Firebase Firestore
    var pFirestore = Promise.resolve();
    if (window.verdeFirestore && collectionName) {
      pFirestore = window.verdeFirestore.collection(collectionName).doc(recordId).delete().catch(function(err) {
        console.warn('[VERDE OS] Firestore delete error for ' + collectionName + '/' + recordId, err);
      });
    }

    // 4. Delete from Supabase
    var pSupabase = Promise.resolve();
    if (window.verdeSupabase && collectionName) {
      pSupabase = window.verdeSupabase.from(collectionName).delete().eq('id', recordId).then(function(res) {
        if (res && res.error) {
          console.warn('[VERDE OS] Supabase delete error for ' + collectionName + '/' + recordId, res.error);
        }
        return res;
      }).catch(function(err) {
        console.warn('[VERDE OS] Supabase delete exception for ' + collectionName + '/' + recordId, err);
      });
    }

    return Promise.all([pFirestore, pSupabase]);
  };

  // --- CLOUD DATABASE FOUNDATION INJECTION (SUPABASE & FIREBASE) ---
  (function() {
    function loadScript(src, timeoutMs) {
      return new Promise(function(resolve) {
        var settled = false;
        var timer = setTimeout(function() {
          if (!settled) {
            settled = true;
            console.warn('[VERDE OS] Cloud script load timeout:', src);
            resolve();
          }
        }, timeoutMs || 6000);
        const s = document.createElement('script');
        s.src = src;
        s.onload = function() { clearTimeout(timer); if (!settled) { settled = true; resolve(); } };
        s.onerror = function() {
          clearTimeout(timer);
          console.warn('[VERDE OS] Cloud script load warning:', src);
          if (!settled) { settled = true; resolve(); }
        };
        document.head.appendChild(s);
      });
    }

    async function loadCloudDatabases() {
      try {
        // Phase 1: Load independent root libs (Supabase client, Supabase config, Firebase app) in parallel
        var p1 = [];
        if (!window.supabase) {
          p1.push(
            loadScript("../assets/js/supabase/supabase.js?v=116", 6000).then(function() {
              if (!window.supabase) return loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", 6000);
            })
          );
        }
        if (!window.VERDE_SUPABASE_CONFIG) {
          p1.push(loadScript("../assets/js/supabase/config.js?v=116", 5000));
        }
        if (!window.firebase) {
          p1.push(loadScript("https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js", 6000));
        }
        if (p1.length) await Promise.all(p1);

        // Phase 2: Load dependent engines (Supabase service + Firebase Auth & Firestore) in parallel
        var p2 = [];
        if (!window.verdeSupabase && !window.__VERDE_SUPABASE_SERVICE_LOADED__) {
          p2.push(loadScript("../assets/js/supabase/service.js?v=151", 6000));
        }
        if (window.firebase && !window.firebase.auth) {
          p2.push(loadScript("https://www.gstatic.com/firebasejs/10.8.0/firebase-auth-compat.js", 6000));
        }
        if (window.firebase && !window.firebase.firestore) {
          p2.push(loadScript("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore-compat.js", 6000));
        }
        if (p2.length) await Promise.all(p2);

        // Phase 3: Firebase config
        if (!window.verdeAuth && !window.verdeFirestore) {
          await loadScript("../assets/js/firebase/config.js?v=134", 5000);
        }
        // Phase 4: Firebase service
        if (!window.VerdeFirebaseService) {
          await loadScript("../assets/js/firebase/service.js?v=134", 5000);
        }
      } catch (e) {
        console.error("[VERDE OS] Failed to load Cloud Database foundation scripts", e);
      }
    }
    
    loadCloudDatabases();
  })();
  // -------------------------------------
  window._notifActiveTab = window._notifActiveTab || 'all';

  function formatNotifTime(dateStr) {
    if (!dateStr) return '';
    try {
      var d = new Date(dateStr);
      if (isNaN(d.getTime())) return '';
      var now = new Date();
      var diffMs = now - d;
      var diffMins = Math.floor(diffMs / 60000);
      var diffHours = Math.floor(diffMins / 60);
      var diffDays = Math.floor(diffHours / 24);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return diffMins + 'm ago';
      if (diffHours < 24) return diffHours + 'h ago';
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return diffDays + 'd ago';
      return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch(e) {
      return '';
    }
  }

  function getNotifMeta(n) {
    var t = String(n.title || '').toLowerCase();
    var type = String(n.type || '').toLowerCase();

    if (type === 'task' || t.includes('task')) {
      return {
        tag: 'Tasks',
        tagBg: 'rgba(0, 0, 138, 0.08)',
        tagColor: 'var(--primary, #00008A)',
        iconBg: 'rgba(0, 0, 138, 0.08)',
        iconColor: 'var(--primary, #00008A)',
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"></path><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>',
        defaultUrl: '/app/tasks/index.html'
      };
    }
    if (type === 'crm' || t.includes('partner') || t.includes('client') || t.includes('lead') || t.includes('proposal')) {
      return {
        tag: 'CRM & Sales',
        tagBg: 'rgba(168, 85, 247, 0.12)',
        tagColor: '#9333EA',
        iconBg: 'rgba(168, 85, 247, 0.12)',
        iconColor: '#9333EA',
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
        defaultUrl: '/app/crm/index.html'
      };
    }
    if (type === 'meeting' || t.includes('meeting')) {
      return {
        tag: 'Meeting',
        tagBg: 'rgba(245, 158, 11, 0.12)',
        tagColor: '#D97706',
        iconBg: 'rgba(245, 158, 11, 0.12)',
        iconColor: '#D97706',
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>',
        defaultUrl: '/app/dashboard/index.html'
      };
    }
    if (type === 'team' || t.includes('attendance') || t.includes('leave') || t.includes('member') || t.includes('employee')) {
      return {
        tag: 'Team & HR',
        tagBg: 'rgba(16, 185, 129, 0.12)',
        tagColor: '#059669',
        iconBg: 'rgba(16, 185, 129, 0.12)',
        iconColor: '#059669',
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
        defaultUrl: '/app/team/index.html'
      };
    }
    if (type === 'finance' || t.includes('invoice') || t.includes('payment') || t.includes('expense') || t.includes('payroll')) {
      return {
        tag: 'Finance',
        tagBg: 'rgba(14, 165, 233, 0.12)',
        tagColor: '#0284C7',
        iconBg: 'rgba(14, 165, 233, 0.12)',
        iconColor: '#0284C7',
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>',
        defaultUrl: '/app/finance/index.html'
      };
    }
    if (type === 'chat' || t.includes('chat') || t.includes('message')) {
      return {
        tag: 'Team Chat',
        tagBg: 'rgba(99, 102, 241, 0.12)',
        tagColor: '#6366F1',
        iconBg: 'rgba(99, 102, 241, 0.12)',
        iconColor: '#6366F1',
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>',
        defaultUrl: '/app/team-chat/index.html'
      };
    }
    if (type === 'project' || t.includes('project')) {
      return {
        tag: 'Project',
        tagBg: 'rgba(236, 72, 153, 0.12)',
        tagColor: '#DB2777',
        iconBg: 'rgba(236, 72, 153, 0.12)',
        iconColor: '#DB2777',
        icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>',
        defaultUrl: '/app/projects/index.html'
      };
    }

    return {
      tag: 'System',
      tagBg: 'rgba(100, 116, 139, 0.12)',
      tagColor: '#475569',
      iconBg: 'rgba(100, 116, 139, 0.12)',
      iconColor: '#475569',
      icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>',
      defaultUrl: '/app/global/notifications.html'
    };
  }

  window.updatePushStatusUI = function() {
    var bar = document.getElementById('notif-push-status-bar');
    if (!bar || !window.VerdePushNotifications || typeof window.VerdePushNotifications.getStatus !== 'function') return;
    var textEl = document.getElementById('notif-push-status-text');
    var subEl = document.getElementById('notif-push-status-sub');
    var enableBtn = document.getElementById('notif-push-enable-btn');
    var testBtn = document.getElementById('notif-push-test-btn');
    var st = window.VerdePushNotifications.getStatus();

    if (st.isIOSNeedsInstall) {
      if (textEl) { textEl.textContent = 'Install App for Phone Alerts'; textEl.style.color = 'var(--warning, #C4841D)'; }
      if (subEl) subEl.textContent = 'In Safari, tap Share \u2192 Add to Home Screen first';
      if (enableBtn) enableBtn.style.display = 'none';
      if (testBtn) testBtn.style.display = 'none';
    } else if (!st.supported) {
      if (textEl) { textEl.textContent = 'Push Not Supported Here'; textEl.style.color = 'var(--text-3)'; }
      if (subEl) subEl.textContent = 'Use Chrome, Edge, or installed Home Screen app';
      if (enableBtn) enableBtn.style.display = 'none';
      if (testBtn) testBtn.style.display = 'none';
    } else if (st.permission === 'denied') {
      if (textEl) { textEl.textContent = 'Notifications Blocked'; textEl.style.color = 'var(--danger)'; }
      if (subEl) subEl.textContent = 'Allow notifications in browser site settings';
      if (enableBtn) enableBtn.style.display = 'none';
      if (testBtn) testBtn.style.display = 'none';
    } else if (st.subscribed) {
      if (textEl) { textEl.textContent = 'Outside-App Alerts Active'; textEl.style.color = 'var(--success, #17C964)'; }
      if (subEl) subEl.textContent = (st.deviceLabel || 'Device') + ' \u2022 Active even when closed';
      if (enableBtn) enableBtn.style.display = 'none';
      if (testBtn) testBtn.style.display = 'inline-flex';
      if (typeof window.VerdePushNotifications.fetchRegisteredDevices === 'function' && !window._verdeDevicesFetching) {
        var nowMs = Date.now();
        if (!window._verdeDevicesLastCheck || nowMs - window._verdeDevicesLastCheck > 15000) {
          window._verdeDevicesFetching = true;
          window._verdeDevicesLastCheck = nowMs;
          window.VerdePushNotifications.fetchRegisteredDevices().then(function(info) {
            window._verdeDevicesFetching = false;
            var curSubEl = document.getElementById('notif-push-status-sub');
            if (info && info.ok && Array.isArray(info.devices) && curSubEl) {
              var devNames = info.devices.map(function(d) { return d.empName ? (d.empName + ' (' + (d.deviceLabel || d.platform) + ')') : (d.deviceLabel || d.platform); });
              curSubEl.textContent = info.subscriberCount + ' linked device(s): ' + (devNames.slice(0, 3).join(', ') || st.deviceLabel);
              curSubEl.title = devNames.join(', ');
            }
          }).catch(function() { window._verdeDevicesFetching = false; });
        }
      }
    } else {
      if (textEl) { textEl.textContent = 'Enable Outside-App Alerts'; textEl.style.color = 'var(--text-1)'; }
      if (subEl) subEl.textContent = 'Notify ' + (st.deviceLabel || 'device') + ' even when closed';
      if (enableBtn) enableBtn.style.display = 'inline-flex';
      if (testBtn) testBtn.style.display = 'none';
    }

    if (enableBtn && !enableBtn.dataset.pushBound) {
      enableBtn.dataset.pushBound = 'true';
      enableBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        enableBtn.disabled = true;
        enableBtn.textContent = 'Enabling...';
        window.VerdePushNotifications.subscribeDevice(true).then(function(sub) {
          enableBtn.disabled = false;
          enableBtn.textContent = 'Enable';
          if (sub && window.VerdeToast) window.VerdeToast.success('Background notifications active on this device!');
          window._verdeDevicesLastCheck = 0;
          window.updatePushStatusUI();
        }).catch(function() {
          enableBtn.disabled = false;
          enableBtn.textContent = 'Enable';
          if (window.VerdeToast) window.VerdeToast.error('Could not enable notifications on this device');
        });
      });
    }

    if (testBtn && !testBtn.dataset.pushBound) {
      testBtn.dataset.pushBound = 'true';
      testBtn.addEventListener('click', function(e) {
        e.stopPropagation();
        testBtn.disabled = true;
        testBtn.textContent = 'Sending...';
        window.VerdePushNotifications.sendTestPush().then(function(res) {
          testBtn.disabled = false;
          testBtn.textContent = 'Test';
          window._verdeDevicesLastCheck = 0;
          window.updatePushStatusUI();
          if (res && res.ok) {
            var count = res.sent || 0;
            var msg = count > 0
              ? ('Push sent to ' + count + ' device(s)' + (count === 1 ? ' — open Verde OS on your phone & tap Bell -> Enable to add your phone!' : '!'))
              : 'No subscribed devices found for your account yet — tap Enable on your phone & laptop.';
            if (window.VerdeToast) window.VerdeToast.success(msg);
          } else if (window.VerdeToast) {
            window.VerdeToast.error((res && res.error) || 'Could not send test push');
          }
        }).catch(function(err) {
          testBtn.disabled = false;
          testBtn.textContent = 'Test';
          if (window.VerdeToast) window.VerdeToast.error((err && err.message) || 'Push failed');
        });
      });
    }
  };

  window.updateNotificationUI = function() {
    if (!window.VerdeServices || !window.VerdeServices.Notifications) return;
    window.VerdeServices.Notifications.getNotifications().then(function(notifs) {
      notifs = notifs || [];
      var unreadCount = notifs.filter(function(n) { return !n.read; }).length;
      var totalCount = notifs.length;

      // 1. Topbar Bell Indicator
      var toggleDot = document.querySelector('#topbar-notifications-toggle .dot');
      if (toggleDot) {
        if (unreadCount > 0) {
          toggleDot.style.display = 'block';
          toggleDot.style.background = 'var(--danger, #EF4444)';
          toggleDot.style.position = 'absolute';
          toggleDot.style.top = '4px';
          toggleDot.style.right = '6px';
          toggleDot.style.width = '8px';
          toggleDot.style.height = '8px';
          toggleDot.style.borderRadius = '50%';
        } else {
          toggleDot.style.display = 'none';
        }
      }

      // 2. Right Sidebar Drawer Subtitle & Tabs
      var subtitle = document.getElementById('notif-drawer-subtitle');
      if (subtitle) {
        subtitle.textContent = unreadCount > 0 
          ? unreadCount + ' unread update' + (unreadCount > 1 ? 's' : '')
          : 'All caught up • 0 unread';
      }

      var pillAll = document.getElementById('notif-pill-all');
      if (pillAll) pillAll.textContent = totalCount;
      var pillUnread = document.getElementById('notif-pill-unread');
      if (pillUnread) {
        pillUnread.textContent = unreadCount;
        pillUnread.style.display = unreadCount > 0 ? 'inline-block' : 'none';
      }

      // 3. Sound Toggle Button
      var soundBtn = document.getElementById('notif-drawer-sound-btn');
      if (soundBtn) {
        var isMuted = window.VerdeAudio && window.VerdeAudio.isMuted();
        soundBtn.innerHTML = isMuted
          ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-3);"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>'
          : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color:var(--primary);"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>';
        soundBtn.title = isMuted ? 'Sound muted (click to unmute)' : 'Sound active (click to mute)';
        
        if (!soundBtn.dataset.listener) {
          soundBtn.dataset.listener = 'true';
          soundBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            if (window.VerdeAudio) {
              var muted = window.VerdeAudio.toggleMute();
              if (!muted) window.VerdeAudio.play('chime');
            }
            window.updateNotificationUI();
          });
        }
      }

      // 4. Mark All Read Button
      var markAllBtn = document.getElementById('notif-drawer-mark-all');
      if (markAllBtn && !markAllBtn.dataset.listener) {
        markAllBtn.dataset.listener = 'true';
        markAllBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          window.VerdeServices.Notifications.markAsRead().then(function() {
            if (window.VerdeToast) window.VerdeToast.success('All marked as read');
            window.updateNotificationUI();
          });
        });
      }

      // 5. Clear Read Button
      var clearBtn = document.getElementById('notif-drawer-clear-btn');
      if (clearBtn && !clearBtn.dataset.listener) {
        clearBtn.dataset.listener = 'true';
        clearBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          if (typeof window.VerdeServices.Notifications.clearRead === 'function') {
            window.VerdeServices.Notifications.clearRead().then(function() {
              if (window.VerdeToast) window.VerdeToast.info('Read notifications cleared');
              window.updateNotificationUI();
            });
          }
        });
      }

      // 6. Tabs Controller (All vs Unread)
      var tabAll = document.getElementById('notif-tab-all');
      var tabUnread = document.getElementById('notif-tab-unread');
      if (tabAll && !tabAll.dataset.listener) {
        tabAll.dataset.listener = 'true';
        tabAll.addEventListener('click', function() {
          window._notifActiveTab = 'all';
          window.updateNotificationUI();
        });
      }
      if (tabUnread && !tabUnread.dataset.listener) {
        tabUnread.dataset.listener = 'true';
        tabUnread.addEventListener('click', function() {
          window._notifActiveTab = 'unread';
          window.updateNotificationUI();
        });
      }

      if (tabAll && tabUnread) {
        if (window._notifActiveTab === 'unread') {
          tabUnread.classList.add('active');
          tabAll.classList.remove('active');
        } else {
          tabAll.classList.add('active');
          tabUnread.classList.remove('active');
        }
      }

      // 6b. Background Push Status Bar
      if (typeof window.updatePushStatusUI === 'function') {
        window.updatePushStatusUI();
      }

      // 7. Render Notifications Feed
      var feed = document.getElementById('notif-drawer-feed');
      if (feed) {
        var displayList = window._notifActiveTab === 'unread'
          ? notifs.filter(function(n) { return !n.read; })
          : notifs;

        if (displayList.length === 0) {
          feed.innerHTML = `
            <div class="v-notif-empty">
              <div class="v-notif-empty-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                </svg>
              </div>
              <div class="v-notif-empty-title">All caught up!</div>
              <div class="v-notif-empty-desc">${window._notifActiveTab === 'unread' ? 'No unread notifications to review.' : 'You have no notifications at the moment.'}</div>
            </div>`;
        } else {
          var html = '';
          displayList.forEach(function(n) {
            var meta = getNotifMeta(n);
            var timeStr = formatNotifTime(n.createdAt);
            var isUnread = !n.read;
            var targetUrl = n.url || meta.defaultUrl;

            html += `
              <div class="v-notif-item ${isUnread ? 'is-unread' : ''}" data-id="${n.id}" data-url="${targetUrl}">
                <div class="v-notif-badge" style="background:${meta.iconBg}; color:${meta.iconColor};">
                  ${meta.icon}
                </div>
                <div class="v-notif-body">
                  <div class="v-notif-top">
                    <span class="v-notif-title">${n.title || 'Notification'}</span>
                    <span class="v-notif-time">${timeStr}</span>
                  </div>
                  <div class="v-notif-desc">${n.desc || ''}</div>
                  <div class="v-notif-meta">
                    <span class="v-notif-tag" style="background:${meta.tagBg}; color:${meta.tagColor};">${meta.tag}</span>
                    <div style="display:flex; align-items:center; gap:8px;">
                      ${isUnread ? '<button class="v-notif-action-btn notif-single-read" data-id="' + n.id + '">Mark read</button>' : ''}
                      ${isUnread ? '<span class="v-notif-dot"></span>' : ''}
                    </div>
                  </div>
                </div>
              </div>`;
          });
          feed.innerHTML = html;

          // Item Click & Mark Read Handlers
          var items = feed.querySelectorAll('.v-notif-item');
          items.forEach(function(item) {
            item.addEventListener('click', function(e) {
              if (e.target && e.target.classList.contains('notif-single-read')) {
                e.stopPropagation();
                var notifId = e.target.getAttribute('data-id');
                window.VerdeServices.Notifications.markAsRead(notifId).then(function() {
                  window.updateNotificationUI();
                });
                return;
              }

              var id = this.getAttribute('data-id');
              var dest = this.getAttribute('data-url');
              window.VerdeServices.Notifications.markAsRead(id);
              if (window.closeNotificationSidebar) window.closeNotificationSidebar();

              if (dest && window.location.pathname !== dest) {
                window.location.href = dest;
              }
            });
          });
        }
      }
    });
  };

  // Cross-Tab and Universal Real-Time Event Sync
  if (typeof window !== 'undefined') {
    window.addEventListener('verde:notifications-updated', function() {
      if (window.updateNotificationUI) window.updateNotificationUI();
    });
    window.addEventListener('storage', function(e) {
      if (e.key === 'verde_os_notifications') {
        if (window.updateNotificationUI) window.updateNotificationUI();
      }
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // VERDE OS — UNIVERSAL REALTIME PRESENCE ENGINE (Live Online Now Tracker)
  // ══════════════════════════════════════════════════════════════════════════
  (function initUniversalPresence() {
    var PRESENCE_CHANNEL_NAME = 'verde_presence_channel';
    var STORAGE_KEY = 'verde_active_presence_registry';
    var HEARTBEAT_INTERVAL_MS = 30000; // 30s local heartbeat
    var CLOUD_HEARTBEAT_INTERVAL_MS = 120000; // 2 min cloud heartbeat (only when tab visible & engaged)
    var PRESENCE_TIMEOUT_MS = 360000; // 6 min grace window before considering offline
    var IDLE_ENGAGEMENT_MS = 15 * 60 * 1000; // 15 min without user engagement = idle

    var currentTabId = 'TAB-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 7);
    var channel = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel(PRESENCE_CHANNEL_NAME) : null;
    
    var localPresenceMap = {};
    var cloudPresenceMap = {};
    var lastCloudPing = 0;
    var lastUserEngagementAt = Date.now();
    var firestoreListenerAttached = false;

    // One-time cleanup: remove stale verde_active_presence_registry from localStorage
    // (presence is now tracked purely in-memory + Supabase, not in localStorage)
    try {
      if (localStorage.getItem(STORAGE_KEY) !== null) {
        localStorage.removeItem(STORAGE_KEY);
        console.log('[VERDE OS] Cleaned up stale presence localStorage key: ' + STORAGE_KEY);
      }
    } catch(e) {}

    // Cap verde_pending_upserts_* keys to prevent localStorage overflow
    try {
      var _upsertKeys = Object.keys(localStorage).filter(function(k) { return k.indexOf('verde_pending_upserts_') === 0; });
      _upsertKeys.forEach(function(k) {
        try {
          var _raw = localStorage.getItem(k);
          if (_raw) {
            var _arr = JSON.parse(_raw);
            if (Array.isArray(_arr) && _arr.length > 50) {
              localStorage.setItem(k, JSON.stringify(_arr.slice(-50)));
            }
          }
        } catch(e) {}
      });
    } catch(e) {}

    // Helper: Identify current active user & employee ID
    function getActiveUserIdentity() {
      var u = null;
      try {
        if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
          u = window.VERDE_SESSION.getUser();
        }
        if (!u) {
          var s = localStorage.getItem('verde_session');
          if (s) u = JSON.parse(s);
        }
        if (!u) {
          var d = localStorage.getItem('verde_device_user');
          if (d) u = JSON.parse(d);
        }
      } catch(e) {}

      if (!u) {
        return {
          id: 'EMP-001',
          empId: 'EMP-001',
          name: 'Shahim KP',
          email: 'shahim091@gmail.com',
          role: 'Managing Director'
        };
      }

      var uId = u.id || u.employeeId || u.userId || '';
      var uEmail = (u.email || '').toLowerCase().trim();
      var uName = (u.name || '').toLowerCase().trim();

      var empId = null;
      try {
        var rawEmps = localStorage.getItem('verde_os_team_employees');
        if (rawEmps) {
          var emps = JSON.parse(rawEmps);
          if (Array.isArray(emps)) {
            var matched = emps.find(function(e) {
              if (!e) return false;
              var eId = String(e.id || '').trim();
              var eEmail = String(e.email || '').toLowerCase().trim();
              var eName = String(e.name || '').toLowerCase().trim();
              if (uId && eId && (eId === uId || eId.replace(/\D/g, '') === String(uId).replace(/\D/g, ''))) return true;
              if (uEmail && eEmail && eEmail === uEmail) return true;
              if (uName && eName && (eName === uName || eName.includes(uName) || uName.includes(eName))) return true;
              return false;
            });
            if (matched && matched.id) empId = matched.id;
          }
        }
      } catch(e) {}

      if (!empId) {
        if (uEmail.includes('shahim') || uName.includes('shahim')) empId = 'EMP-001';
        else if (uEmail.includes('rahan') || uName.includes('rahan')) empId = 'EMP-002';
        else if (uEmail.includes('midhul') || uName.includes('midhul')) empId = 'EMP-003';
        else empId = uId || ('EMP-' + Math.floor(1000 + Math.random() * 9000));
      }

      return {
        id: empId,
        empId: empId,
        name: u.name || 'Member',
        email: u.email || '',
        role: u.role || 'Member'
      };
    }

    // Helper: Prune stale entries
    function pruneStalePresence() {
      var now = Date.now();
      var changed = false;

      for (var id in localPresenceMap) {
        if (now - (localPresenceMap[id].lastSeen || 0) > PRESENCE_TIMEOUT_MS) {
          delete localPresenceMap[id];
          changed = true;
        }
      }

      for (var cId in cloudPresenceMap) {
        if (now - (cloudPresenceMap[cId].lastSeen || 0) > PRESENCE_TIMEOUT_MS) {
          delete cloudPresenceMap[cId];
          changed = true;
        }
      }

      // STORAGE_KEY (verde_active_presence_registry) no longer uses localStorage.
      // Stale entries are pruned from in-memory maps above.

      return changed;
    }

    function notifyPresenceChange() {
      if (!window.VerdePresence) return;
      var count = window.VerdePresence.getOnlineCount();
      var users = window.VerdePresence.getOnlineUsers();
      try {
        window.dispatchEvent(new CustomEvent('verde:presence-updated', {
          detail: { count: count, onlineUsers: users }
        }));
      } catch(e) {}
    }

    function sendLocalHeartbeat(status) {
      var myUser = getActiveUserIdentity();
      var now = Date.now();
      var isOffline = (status === 'offline');

      var entry = {
        id: myUser.id,
        empId: myUser.id,
        name: myUser.name,
        email: myUser.email,
        role: myUser.role,
        tabId: currentTabId,
        lastSeen: now,
        status: isOffline ? 'offline' : 'online',
        page: window.location.pathname
      };

      if (!isOffline) {
        localPresenceMap[myUser.id] = entry;
      } else {
        delete localPresenceMap[myUser.id];
      }

      // Presence state is kept in-memory (localPresenceMap) and synced to Supabase
      // via sendCloudHeartbeat — no localStorage writes for STORAGE_KEY needed.

      if (channel) {
        try {
          channel.postMessage({
            type: isOffline ? 'presence_offline' : 'presence_heartbeat',
            payload: entry
          });
        } catch(e) {}
      }

      notifyPresenceChange();
    }

    function hasLoggedSession() {
      try {
        var p = (window.location && window.location.pathname) ? window.location.pathname : '';
        if (p.indexOf('/auth/') !== -1) return false;
        return !!localStorage.getItem('verde_session');
      } catch(e) { return false; }
    }

    function sendCloudHeartbeat(status, forceSend) {
      if (!hasLoggedSession()) return;
      var myUser = getActiveUserIdentity();
      if (!myUser || !myUser.id) return;

      var now = Date.now();
      var isOffline = (status === 'offline');
      if (!isOffline && document.hidden) return; // Never ping DB from background/hidden tabs
      if (!isOffline && !forceSend && (now - lastUserEngagementAt > IDLE_ENGAGEMENT_MS)) return; // Idle — no real engagement
      if (!isOffline && !forceSend && (now - lastCloudPing < CLOUD_HEARTBEAT_INTERVAL_MS)) {
        return;
      }
      lastCloudPing = now;

      var effectiveLastSeen = isOffline ? lastUserEngagementAt : Math.max(lastUserEngagementAt, now - 1000);
      var docPayload = {
        id: myUser.id,
        empId: myUser.id,
        name: myUser.name,
        email: myUser.email,
        role: myUser.role,
        status: isOffline ? 'offline' : 'online',
        lastSeen: effectiveLastSeen,
        lastEngagementAt: lastUserEngagementAt,
        page: window.location.pathname,
        updatedAt: new Date().toISOString()
      };

      // Persist to Firestore (SDK or REST keepalive on close)
      try {
        if (window.verdeFirestore && !isOffline) {
          window.verdeFirestore.collection('user_presence').doc(myUser.id).set(docPayload, { merge: true }).catch(function() {});
        } else if (isOffline && typeof fetch === 'function') {
          var fsUrl = 'https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/user_presence/' + encodeURIComponent(myUser.id) + '?updateMask.fieldPaths=status&updateMask.fieldPaths=lastSeen&updateMask.fieldPaths=lastEngagementAt&updateMask.fieldPaths=updatedAt';
          fetch(fsUrl, {
            method: 'PATCH',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fields: {
                status: { stringValue: 'offline' },
                lastSeen: { integerValue: String(effectiveLastSeen) },
                lastEngagementAt: { integerValue: String(lastUserEngagementAt) },
                updatedAt: { stringValue: new Date().toISOString() }
              }
            })
          }).catch(function() {});
        }
      } catch(e) {}

      // Persist to Supabase user_presence table (lastSeen is BIGINT ms integer)
      try {
        var supPayload = {
          id: myUser.id,
          empId: myUser.id,
          name: myUser.name,
          email: myUser.email,
          role: myUser.role,
          status: isOffline ? 'offline' : 'online',
          lastSeen: Math.round(effectiveLastSeen),
          page: window.location.pathname,
          updatedAt: new Date().toISOString()
        };
        if (isOffline && window.VERDE_SUPABASE_CONFIG && window.VERDE_SUPABASE_CONFIG.url && window.VERDE_SUPABASE_CONFIG.anonKey && typeof fetch === 'function') {
          fetch(window.VERDE_SUPABASE_CONFIG.url + '/rest/v1/user_presence?on_conflict=id', {
            method: 'POST',
            keepalive: true,
            headers: {
              'Content-Type': 'application/json',
              'apikey': window.VERDE_SUPABASE_CONFIG.anonKey,
              'Authorization': 'Bearer ' + window.VERDE_SUPABASE_CONFIG.anonKey,
              'Prefer': 'resolution=merge-duplicates,return=minimal'
            },
            body: JSON.stringify(supPayload)
          }).catch(function() {});
        } else if (window.verdeSupabase) {
          window.verdeSupabase.from('user_presence').upsert(supPayload, { onConflict: 'id' }).catch(function() {});
        }
      } catch(e) {}
    }

    function attachFirestoreListener() {
      if (firestoreListenerAttached || !window.verdeFirestore || !hasLoggedSession()) return;
      firestoreListenerAttached = true;
      try {
        window.verdeFirestore.collection('user_presence').onSnapshot(function(snapshot) {
          if (snapshot) {
            var now = Date.now();
            cloudPresenceMap = {};
            snapshot.forEach(function(doc) {
              var d = doc.data();
              if (d && d.id) {
                if (d.status === 'online' && (now - (d.lastSeen || 0) < PRESENCE_TIMEOUT_MS)) {
                  cloudPresenceMap[d.id] = d;
                }
              }
            });
            notifyPresenceChange();
          }
        }, function(err) {
          console.warn('[VERDE OS] Presence Firestore onSnapshot error:', err);
        });
      } catch(e) {}
    }

    if (channel) {
      channel.onmessage = function(event) {
        if (!event || !event.data) return;
        var msg = event.data;
        if (msg.type === 'presence_heartbeat' && msg.payload) {
          localPresenceMap[msg.payload.id] = msg.payload;
          notifyPresenceChange();
        } else if (msg.type === 'presence_offline' && msg.payload) {
          delete localPresenceMap[msg.payload.id];
          notifyPresenceChange();
        } else if (msg.type === 'presence_query') {
          sendLocalHeartbeat('online');
        }
      };
    }

    // Storage event listener for STORAGE_KEY removed — presence is now purely
    // in-memory + Supabase Realtime; no cross-tab localStorage sync needed.

    window.VerdePresence = {
      getOnlineUsers: function() {
        pruneStalePresence();
        var myUser = getActiveUserIdentity();
        var userMap = {};

        // Always include current logged-in user in this active tab
        if (myUser && myUser.id) {
          userMap[myUser.id] = {
            id: myUser.id,
            empId: myUser.id,
            name: myUser.name,
            email: myUser.email,
            status: 'online',
            lastSeen: Date.now()
          };
        }

        for (var id in localPresenceMap) {
          if (localPresenceMap[id].status === 'online') {
            userMap[id] = localPresenceMap[id];
          }
        }

        for (var cId in cloudPresenceMap) {
          if (cloudPresenceMap[cId].status === 'online') {
            userMap[cId] = cloudPresenceMap[cId];
          }
        }

        // Presence data comes from in-memory localPresenceMap + cloudPresenceMap only.
        // No localStorage reads needed for STORAGE_KEY.

        return Object.values(userMap);
      },

      getOnlineCount: function() {
        var users = this.getOnlineUsers();
        return users.length;
      },

      isUserOnline: function(query) {
        if (!query) return false;
        var clean = String(query).trim().toLowerCase();
        var myUser = getActiveUserIdentity();
        if (myUser) {
          var myId = String(myUser.id || '').trim().toLowerCase();
          var myEmpId = String(myUser.empId || '').trim().toLowerCase();
          var myEmail = String(myUser.email || '').trim().toLowerCase();
          var myName = String(myUser.name || '').trim().toLowerCase();
          if (myId === clean || myEmpId === clean || myEmail === clean || myName === clean || (clean.length > 3 && myName.indexOf(clean) !== -1)) {
            return true;
          }
        }
        var onlineUsers = this.getOnlineUsers();
        return onlineUsers.some(function(u) {
          if (!u) return false;
          var uId = String(u.id || '').trim().toLowerCase();
          var uEmpId = String(u.empId || '').trim().toLowerCase();
          var uEmail = String(u.email || '').trim().toLowerCase();
          var uName = String(u.name || '').trim().toLowerCase();
          return uId === clean || uEmpId === clean || uEmail === clean || uName === clean || (clean.length > 3 && uName.indexOf(clean) !== -1);
        });
      },

      triggerHeartbeat: function() {
        sendLocalHeartbeat('online');
        sendCloudHeartbeat('online');
      }
    };

    sendLocalHeartbeat('online');
    if (channel) {
      try { channel.postMessage({ type: 'presence_query' }); } catch(e) {}
    }

    setTimeout(attachFirestoreListener, 1200);
    setTimeout(attachFirestoreListener, 3500);
    setTimeout(function() { sendCloudHeartbeat('online'); }, 2000);

    setInterval(function() {
      sendLocalHeartbeat('online');
      sendCloudHeartbeat('online');
      pruneStalePresence();
    }, HEARTBEAT_INTERVAL_MS);

    var lastActivityPing = 0;
    function handleUserActivity() {
      var now = Date.now();
      var wasIdle = (now - lastUserEngagementAt > 5 * 60 * 1000);
      lastUserEngagementAt = now;
      if (now - lastActivityPing > 15000) {
        lastActivityPing = now;
        sendLocalHeartbeat('online');
        if (wasIdle) {
          sendCloudHeartbeat('online', true);
          try { window.dispatchEvent(new CustomEvent('verde:user-engaged', { detail: { ts: now } })); } catch(e) {}
        }
      }
    }
    window.addEventListener('pointerdown', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });
    window.addEventListener('scroll', handleUserActivity, { passive: true });
    window.addEventListener('click', handleUserActivity, { passive: true });
    window.addEventListener('focus', function() {
      lastUserEngagementAt = Date.now();
      sendLocalHeartbeat('online');
      sendCloudHeartbeat('online', true);
      try { window.dispatchEvent(new CustomEvent('verde:user-engaged', { detail: { ts: Date.now() } })); } catch(e) {}
    });

    window.addEventListener('beforeunload', function() {
      sendLocalHeartbeat('offline');
      sendCloudHeartbeat('offline', true);
    });
    window.addEventListener('pagehide', function() {
      sendLocalHeartbeat('offline');
      sendCloudHeartbeat('offline', true);
    });
  })();

  window.VERDE_APP = {
    version: '2.0.0-REST-READY',
    name: 'VERDE OS Shared Framework Orchestrator',
    intervals: [],

    clearIntervals: function() {
      this.intervals.forEach(clearInterval);
      this.intervals = [];
    },

    init: function () {
      // Wrapper for setInterval to track and clear them on SPA navigation
      if (!window.__verdeIntervalWrapped) {
        const originalSetInterval = window.setInterval;
        window.setInterval = function (fn, delay) {
          const id = originalSetInterval(fn, delay);
          window.VERDE_APP.intervals.push(id);
          return id;
        };
        window.__verdeIntervalWrapped = true;
      }

      // 0. Initialize Global App State Store
      if (window.VerdeState && typeof window.VerdeState.init === 'function') {
        window.VerdeState.init();
      }

      // 1. Render Layout Components into placeholder IDs
      if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.render === 'function') {
        window.VERDE_COMPONENTS.render();
      }

      // 2. Initialize Navigation & Active Link Controllers
      if (window.VERDE_NAVIGATION && typeof window.VERDE_NAVIGATION.init === 'function') {
        window.VERDE_NAVIGATION.init();
      }

      // 3. Initialize Session & User UI Binding
      if (window.VERDE_SESSION && typeof window.VERDE_SESSION.init === 'function') {
        window.VERDE_SESSION.init();
      }

      // 3b. Initialize Smart WiFi & Network Attendance Engine (skip on unauthenticated auth screen)
      var isAuthPath = (window.location && window.location.pathname && window.location.pathname.indexOf('/auth/') !== -1);
      var hasSess = false;
      try { hasSess = !!localStorage.getItem('verde_session'); } catch(e) {}
      if (window.VERDE_WIFI_ATTENDANCE && typeof window.VERDE_WIFI_ATTENDANCE.init === 'function') {
        window.VERDE_WIFI_ATTENDANCE.init();
      } else if ((!isAuthPath || hasSess) && !document.getElementById('verde-wifi-script-dynamic')) {
        var wifiScript = document.createElement('script');
        wifiScript.id = 'verde-wifi-script-dynamic';
        wifiScript.src = '../assets/js/wifi-attendance.js?v=124';
        wifiScript.onload = function () {
          if (window.VERDE_WIFI_ATTENDANCE && typeof window.VERDE_WIFI_ATTENDANCE.init === 'function') {
            window.VERDE_WIFI_ATTENDANCE.init();
          }
        };
        document.body.appendChild(wifiScript);
      }

      // 4. Update Notifications
      if (window.updateNotificationUI) window.updateNotificationUI();

      // 5. Register PWA Service Worker
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('../sw.js', { scope: '/app/', updateViaCache: 'none' })
          .then(function(registration) {
            console.log('[VERDE OS] Service Worker registered — scope:', registration.scope);
            if (typeof registration.update === 'function') {
              registration.update().catch(function() {});
            }
            
            // Check for updates
            registration.addEventListener('updatefound', function() {
              var newWorker = registration.installing;
              if (newWorker) {
                newWorker.addEventListener('statechange', function() {
                  if (newWorker.state === 'activated') {
                    console.log('[VERDE OS] Service Worker updated — new version active');
                  }
                });
              }
            });
          })
          .catch(function(error) {
            console.warn('[VERDE OS] Service Worker registration failed:', error);
          });
      }

      // 6. Initialize Native Push Notifications
      // Mobile browsers REQUIRE a user gesture (tap/click) to grant notification permission.
      // Show a permission banner if not yet granted.
      (function initPushPermission() {
        if (!('Notification' in window)) return;
        if (Notification.permission === 'granted') {
          // Already granted — just initialize
          if (window.VerdePushNotifications) window.VerdePushNotifications.init();
          return;
        }
        if (Notification.permission === 'denied') return; // User blocked it
        if (localStorage.getItem('verde_push_banner_v194_dismissed') === 'true') return; // User dismissed banner

        // Show permission banner after a short delay (works on all pages including login)
        setTimeout(function () {
          // If already granted in another tab/action, skip
          if (Notification.permission === 'granted') return;

          var banner = document.createElement('div');
          banner.id = 'verde-push-banner';
          banner.innerHTML = 
            '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
              '<div style="flex:1;min-width:200px;">' +
                '<div style="font-weight:700;font-size:13px;color:#fff;margin-bottom:2px;display:flex;align-items:center;gap:6px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg> Enable Notifications</div>' +
                '<div style="font-size:11px;color:rgba(255,255,255,0.7);">Get notified when tasks are assigned or messages arrive</div>' +
              '</div>' +
              '<div style="display:flex;gap:8px;flex-shrink:0;">' +
                '<button id="verde-push-enable" style="background:#fff;color:#00008A;border:none;padding:8px 20px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;">Enable</button>' +
                '<button id="verde-push-dismiss" style="background:rgba(255,255,255,0.15);color:#fff;border:none;padding:8px 14px;border-radius:8px;font-size:12px;cursor:pointer;font-family:inherit;">Later</button>' +
              '</div>' +
            '</div>';
          banner.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:99999;background:linear-gradient(135deg,#00008A 0%,#1a1a6e 100%);padding:16px 20px;box-shadow:0 -4px 20px rgba(0,0,0,0.3);font-family:Inter,-apple-system,sans-serif;animation:slideUpBanner 0.4s ease;';

          // Add animation keyframes
          var style = document.createElement('style');
          style.textContent = '@keyframes slideUpBanner{from{transform:translateY(100%);opacity:0}to{transform:translateY(0);opacity:1}}';
          document.head.appendChild(style);

          document.body.appendChild(banner);

          // Enable button — triggers permission + Web Push subscription with user gesture
          document.getElementById('verde-push-enable').addEventListener('click', function () {
            if (window.VerdePushNotifications && typeof window.VerdePushNotifications.subscribeDevice === 'function') {
              window.VerdePushNotifications.subscribeDevice(true).then(function (sub) {
                if (sub && window.VerdeToast) {
                  window.VerdeToast.success('Phone & laptop background alerts enabled!');
                }
              });
            } else {
              Notification.requestPermission();
            }
            banner.remove();
            localStorage.setItem('verde_push_banner_v194_dismissed', 'true');
          });

          // Dismiss button
          document.getElementById('verde-push-dismiss').addEventListener('click', function () {
            banner.remove();
            localStorage.setItem('verde_push_banner_v194_dismissed', 'true');
          });
        }, 3000);
      })();
    }
  };

  // ── GLOBAL ANTI-SAVE / DLP SECURITY GUARD ────────────────────────────────
  // Stops browser "Save As (Ctrl+S)" everywhere and applies stricter
  // View-Source / Print / Context-Menu deterrence for non-SuperAdmin users.
  // Note: True data protection still depends on server-side RBAC & Supabase RLS.
  (function installDlpGuard() {
    if (window.__verdeDlpGuardInstalled) return;
    window.__verdeDlpGuardInstalled = true;

    function isSuperAdminUser() {
      try {
        var u = (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function')
          ? window.VERDE_SESSION.getUser()
          : JSON.parse(localStorage.getItem('verde_session') || 'null');
        var role = String((u && u.role) || '').toLowerCase().replace(/\s+/g, '');
        return role === 'superadmin' || role === 'managingdirector';
      } catch (e) { return false; }
    }

    var lastToastTs = 0;
    function notifyBlocked(msg) {
      var now = Date.now();
      if (now - lastToastTs < 1500) return;
      lastToastTs = now;
      if (window.VerdeToast && typeof window.VerdeToast.warning === 'function') {
        window.VerdeToast.warning(msg);
      } else if (window.VerdeToast && typeof window.VerdeToast.show === 'function') {
        window.VerdeToast.show(msg, 'warning');
      }
    }

    // Apply print shield CSS for non-SuperAdmin users
    function syncPrintShield() {
      if (isSuperAdminUser()) {
        document.documentElement.removeAttribute('data-verde-print-blocked');
      } else {
        document.documentElement.setAttribute('data-verde-print-blocked', '1');
      }
    }
    try {
      var st = document.createElement('style');
      st.id = 'verde-dlp-print-shield';
      st.textContent = '@media print { html[data-verde-print-blocked="1"] body > * { display: none !important; } html[data-verde-print-blocked="1"] body::before { content: "Printing and saving ERP pages locally is restricted. Contact your administrator."; display: block; padding: 48px; font-family: Inter, sans-serif; font-size: 16px; font-weight: 700; color: #0f172a; text-align: center; } }';
      (document.head || document.documentElement).appendChild(st);
      syncPrintShield();
      window.addEventListener('verde:session-updated', syncPrintShield);
    } catch (e) {}

    window.addEventListener('keydown', function (ev) {
      var k = String(ev.key || '').toLowerCase();
      var mod = ev.ctrlKey || ev.metaKey;
      if (!mod) return;

      // Block Ctrl+S / Cmd+S and Ctrl+Shift+S (Save Webpage) for EVERYONE
      if (k === 's') {
        ev.preventDefault();
        ev.stopPropagation();
        notifyBlocked('Local page saving is disabled. Changes auto-save to the cloud.');
        return false;
      }

      // Stricter guards for non-SuperAdmin users
      if (!isSuperAdminUser()) {
        // Block Ctrl+U (View Source)
        if (k === 'u') {
          ev.preventDefault();
          ev.stopPropagation();
          notifyBlocked('Viewing page source is restricted.');
          return false;
        }
        // Block Ctrl+P (Print / Save as PDF)
        if (k === 'p') {
          ev.preventDefault();
          ev.stopPropagation();
          notifyBlocked('Printing and PDF saving are restricted for your role.');
          return false;
        }
      }
    }, true);

    // Block right-click Save As / View Source menu outside editable fields for non-SuperAdmins
    document.addEventListener('contextmenu', function (ev) {
      if (isSuperAdminUser()) return;
      var t = ev.target;
      var tag = (t && t.tagName) ? t.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
      ev.preventDefault();
    }, true);
  })();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      window.VERDE_APP.init();
    });
  } else {
    window.VERDE_APP.init();
  }
})();
