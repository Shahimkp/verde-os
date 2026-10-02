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
        'verde_os_projects',
        'verde_os_tasks',
        'verde_os_crm_leads',
        'verde_os_crm_clients',
        'verde_os_crm_proposals',
        'verde_finance_invoices',
        'verde_os_finance_transactions',
        'verde_finance_expenses',
        'verde_finance_payments',
        'verde_marketing_campaigns',
        'verde_marketing_posts',
        'verde_os_meetings',
        'verde_os_reports',
        'verde_os_team_attendance',
        'verde_os_team_leaves',
        'verde_os_team_payroll',
        'verde_mywork_tasks_state',
        'verde_mywork_focus_session',
        'verde_mywork_focus_history'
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

  // --- FIREBASE FOUNDATION INJECTION ---
  (function() {
    const scripts = [
      "https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js",
      "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore-compat.js",
      "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth-compat.js",
      "../assets/js/firebase/config.js?v=6",
      "../assets/js/firebase/service.js?v=8"
    ];
    
    function loadScript(src) {
      return new Promise(function(resolve, reject) {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
    }

    async function loadFirebase() {
      try {
        for (let i = 0; i < scripts.length; i++) {
          await loadScript(scripts[i]);
        }

        if (window.VerdeFirebaseService && typeof window.VerdeFirebaseService.startRealtimeSync === 'function') {
          window.VerdeFirebaseService.startRealtimeSync();
        }
      } catch (e) {
        console.error("[VERDE OS] Failed to load Firebase foundation scripts", e);
      }
    }
    
    loadFirebase();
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

      // 4. Update Notifications
      if (window.updateNotificationUI) window.updateNotificationUI();

      // 5. Register PWA Service Worker
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('../sw.js', { scope: '/app/' })
          .then(function(registration) {
            console.log('[VERDE OS] Service Worker registered — scope:', registration.scope);
            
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
        if (localStorage.getItem('verde_push_dismissed') === 'true') return; // User dismissed banner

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

          // Enable button — triggers permission with user gesture
          document.getElementById('verde-push-enable').addEventListener('click', function () {
            Notification.requestPermission().then(function (result) {
              if (result === 'granted' && window.VerdePushNotifications) {
                window.VerdePushNotifications._permissionGranted = true;
                window.VerdePushNotifications._initialized = true;
                console.log('[VERDE OS] Push notifications enabled via banner');
              }
            });
            banner.remove();
            localStorage.setItem('verde_push_dismissed', 'true');
          });

          // Dismiss button
          document.getElementById('verde-push-dismiss').addEventListener('click', function () {
            banner.remove();
            localStorage.setItem('verde_push_dismissed', 'true');
          });
        }, 3000);
      })();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      window.VERDE_APP.init();
    });
  } else {
    window.VERDE_APP.init();
  }
})();
