/* ==========================================================================
   VERDE OS — UNIFIED REST API SERVICE LAYER (SPRING BOOT TARGET)
   Async Promise Services mapped to REST API Endpoints
   ========================================================================== */

(function () {
  'use strict';

  // ═══════════════════════════════════════════════════════════════════
  // STORAGE QUOTA DEFENDER & SAFE LOCAL STORAGE WRAPPER
  // Prevents QuotaExceededError by trimming bloated logs/history,
  // and using resilient in-memory fallback if quota remains exhausted.
  // ═══════════════════════════════════════════════════════════════════
  (function initStorageQuotaDefender() {
    if (window._verdeStorageDefenderInstalled) return;
    window._verdeStorageDefenderInstalled = true;
    window._verdeMemoryStorage = window._verdeMemoryStorage || {};

    var nativeSetItem = localStorage.setItem.bind(localStorage);
    var nativeGetItem = localStorage.getItem.bind(localStorage);
    var nativeRemoveItem = localStorage.removeItem.bind(localStorage);
    var warnedKeys = {};

    function cleanExpendableStorage() {
      try {
        // 1. Instantly purge all firestore mutations, presence registries, and temporary queues
        for (var i = localStorage.length - 1; i >= 0; i--) {
          var k = localStorage.key(i);
          if (!k) continue;
          if (
            k.indexOf('firestore_mutations_') === 0 ||
            k === 'verde_active_presence_registry' ||
            k.indexOf('verde_pending_upserts_') === 0 ||
            k.indexOf('verde_synced_') === 0 ||
            k.indexOf('verde_temp_') === 0
          ) {
            try { nativeRemoveItem(k); } catch(e) {}
          }
        }
        // 2. Real business data (projects, tasks, CRM, finance, team) is preserved and NEVER deleted.


        // 3. Trim tombstoned deleted IDs (keep last 30)
        try {
          var rawD = nativeGetItem('verde_deleted_ids');
          if (rawD) {
            var dArr = JSON.parse(rawD);
            if (Array.isArray(dArr) && dArr.length > 30) {
              nativeSetItem('verde_deleted_ids', JSON.stringify(dArr.slice(-30)));
            }
          }
        } catch(e) {}

        // 4. Trim chat messages (keep last 30)
        try {
          var rawChat = nativeGetItem('verde_os_team_chat_messages');
          if (rawChat) {
            var cArr = JSON.parse(rawChat);
            if (Array.isArray(cArr) && cArr.length > 30) {
              nativeSetItem('verde_os_team_chat_messages', JSON.stringify(cArr.slice(-30)));
            }
          }
        } catch(e) {}

        // 5. Trim notifications (keep last 15)
        try {
          var notifKey = (window.VERDE_CONFIG && window.VERDE_CONFIG.STORAGE_KEYS && window.VERDE_CONFIG.STORAGE_KEYS.NOTIFICATIONS) || 'verde_notifications_data';
          var rawNotif = nativeGetItem(notifKey);
          if (rawNotif) {
            var nData = JSON.parse(rawNotif);
            if (nData && Array.isArray(nData.items) && nData.items.length > 15) {
              nData.items = nData.items.slice(0, 15);
              nativeSetItem(notifKey, JSON.stringify(nData));
            }
          }
        } catch(e) {}
      } catch(cleanErr) {
        // Silently swallow cleanup errors
      }
    }

    // Run proactive cleanup once at boot
    cleanExpendableStorage();

    localStorage.setItem = function(key, val) {
      // Fast path: If key is an ephemeral presence, queue, or mutation key, never write to localStorage
      if (
        key === 'verde_active_presence_registry' ||
        key.indexOf('verde_pending_upserts_') === 0 ||
        key.indexOf('firestore_mutations_') === 0
      ) {
        window._verdeMemoryStorage[key] = String(val);
        return;
      }

      // Always mirror to memory store
      window._verdeMemoryStorage[key] = String(val);

      try {
        nativeSetItem(key, val);
      } catch(err) {
        var isQuota = err && (err.name === 'QuotaExceededError' || err.code === 22 || (err.message && err.message.toLowerCase().includes('quota')));
        if (isQuota) {
          cleanExpendableStorage();
          try {
            nativeSetItem(key, val);
            return;
          } catch(retryErr) {
            var now = Date.now();
            if (!warnedKeys[key] || (now - warnedKeys[key] > 60000)) {
              warnedKeys[key] = now;
              console.info('[VERDE OS] LocalStorage quota conserved. Data for key "' + key + '" routed to in-memory store backed by database.');
            }
          }
        }
      }
    };

    localStorage.getItem = function(key) {
      try {
        var val = nativeGetItem(key);
        if (val !== null && val !== undefined) return val;
      } catch(e) {}
      if (window._verdeMemoryStorage && window._verdeMemoryStorage[key] !== undefined) {
        return window._verdeMemoryStorage[key];
      }
      return null;
    };
  })();

  // ═══════════════════════════════════════════════════════════════════
  // VERDE PUSH NOTIFICATIONS — Cross-Device Background OS Push Engine
  // Sends real system notifications on phones & laptops even when closed via:
  //   1. Web Push (VAPID) -> Supabase Edge Function `send-push` -> Service Worker `push`
  //   2. Service Worker postMessage (background/persistent) & Notification API (foreground)
  // ═══════════════════════════════════════════════════════════════════
  var VERDE_VAPID_PUBLIC_KEY = 'BP13_TEP4vTDhHmiHcWHWUiUzbhwAeVWi2gj0eGGX0Hd5nvoLSG7CHtWGx8qxIE_6Z0wPaIf6jbRwUUrhdrIMQQ';
  var VERDE_PUSH_FN_URL = 'https://jsabkdspqhfuaievmwie.supabase.co/functions/v1/send-push';

  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var rawData = window.atob(base64);
    var outputArray = new Uint8Array(rawData.length);
    for (var i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function getPushAnonKey() {
    return (window.VERDE_SUPABASE_CONFIG && window.VERDE_SUPABASE_CONFIG.anonKey) ||
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ';
  }

  function resolvePushUserMeta() {
    var u = null;
    try {
      if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') u = window.VERDE_SESSION.getUser();
      if (!u) {
        var s = localStorage.getItem('verde_session');
        if (s) u = JSON.parse(s);
      }
    } catch (e) {}
    if (!u) return { empId: '', userId: '', email: '', empName: '' };

    var email = String(u.email || (u.userId && u.userId.indexOf('@') !== -1 ? u.userId : '') || '').trim().toLowerCase();
    var empId = String(u.employeeId || '').trim();
    if (!empId && email) {
      try {
        var emps = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]');
        if (Array.isArray(emps)) {
          var found = emps.find(function (e) { return e && e.email && String(e.email).trim().toLowerCase() === email; });
          if (found && found.id) empId = found.id;
        }
      } catch (e2) {}
    }
    return {
      empId: empId,
      userId: String(u.userId || u.id || '').trim(),
      email: email,
      empName: String(u.name || u.displayName || '').trim()
    };
  }

  function detectDeviceInfo() {
    var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
    var isAndroid = /Android/i.test(ua);
    var isIOS = /iPhone|iPad|iPod/i.test(ua);
    var isMac = /Macintosh|Mac OS X/i.test(ua) && !isIOS;
    var isWin = /Windows/i.test(ua);
    var platform = isIOS ? 'iOS' : (isAndroid ? 'Android' : (isWin ? 'Windows' : (isMac ? 'macOS' : 'Web')));
    var isMobile = isAndroid || isIOS || /Mobile/i.test(ua);
    var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    return {
      platform: platform,
      isIOS: isIOS,
      isStandalone: isStandalone,
      deviceLabel: platform + (isMobile ? ' Mobile' : ' Desktop') + (isStandalone ? ' App' : ' Browser')
    };
  }

  var VerdePushNotifications = {
    _permissionGranted: false,
    _initialized: false,
    _subscribing: false,

    isSupported: function () {
      return ('Notification' in window) && ('serviceWorker' in navigator) && ('PushManager' in window);
    },

    getStatus: function () {
      var dev = detectDeviceInfo();
      var perm = ('Notification' in window) ? Notification.permission : 'unsupported';
      var subscribed = Boolean(localStorage.getItem('verde_push_endpoint'));
      return {
        supported: this.isSupported(),
        permission: perm,
        subscribed: perm === 'granted' && subscribed,
        isIOSNeedsInstall: dev.isIOS && !dev.isStandalone,
        deviceLabel: dev.deviceLabel
      };
    },

    // Request notification permission and sync subscription silently if already granted
    init: function () {
      var self = this;
      if (this._initialized) {
        if (Notification && Notification.permission === 'granted') {
          this.subscribeDevice(false);
        }
        return Promise.resolve(this._permissionGranted);
      }
      this._initialized = true;

      if (!('Notification' in window)) {
        console.warn('[VERDE OS Push] Notifications API not supported');
        return Promise.resolve(false);
      }

      if (Notification.permission === 'granted') {
        // Sync registration silently after employees load in case empId resolved later
        if (!self._empListenerBound && typeof window !== 'undefined') {
          self._empListenerBound = true;
          window.addEventListener('verde:employees-updated', function () {
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              self.subscribeDevice(false);
            }
          });
        }
        this._permissionGranted = true;
        return this.subscribeDevice(false).then(function () { return true; });
      }

      if (Notification.permission === 'denied') {
        return Promise.resolve(false);
      }
      return Promise.resolve(false);
    },

    subscribeDevice: function (forcePrompt) {
      var self = this;
      if (!('Notification' in window)) return Promise.resolve(null);

      var permPromise = Promise.resolve(Notification.permission);
      if (Notification.permission === 'default' && forcePrompt) {
        permPromise = Notification.requestPermission();
      }

      return permPromise.then(function (perm) {
        self._permissionGranted = (perm === 'granted');
        if (perm !== 'granted') {
          if (window.updatePushStatusUI) window.updatePushStatusUI();
          return null;
        }
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
          if (window.updatePushStatusUI) window.updatePushStatusUI();
          return null;
        }
        if (self._subscribing) return null;
        self._subscribing = true;

        return navigator.serviceWorker.ready.then(function (reg) {
          return reg.pushManager.getSubscription().then(function (existingSub) {
            var expectedKey = urlBase64ToUint8Array(VERDE_VAPID_PUBLIC_KEY);
            if (existingSub && existingSub.options && existingSub.options.applicationServerKey) {
              var curKey = new Uint8Array(existingSub.options.applicationServerKey);
              var mismatch = curKey.length !== expectedKey.length;
              if (!mismatch) {
                for (var i = 0; i < curKey.length; i++) {
                  if (curKey[i] !== expectedKey[i]) { mismatch = true; break; }
                }
              }
              if (mismatch) {
                return existingSub.unsubscribe().catch(function () {}).then(function () {
                  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: expectedKey });
                });
              }
              return existingSub;
            }
            if (existingSub) return existingSub;
            return reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: expectedKey
            });
          });
        }).then(function (sub) {
          self._subscribing = false;
          if (!sub) return null;
          var subJson = (typeof sub.toJSON === 'function') ? sub.toJSON() : JSON.parse(JSON.stringify(sub));
          try { localStorage.setItem('verde_push_endpoint', subJson.endpoint || ''); } catch (e) {}

          var userMeta = resolvePushUserMeta();
          var devInfo = detectDeviceInfo();
          var syncKey = (subJson.endpoint || '') + '|' + (userMeta.empId || userMeta.email || 'anon');
          if (!forcePrompt && sessionStorage.getItem('verde_push_synced_key') === syncKey) {
            if (window.updatePushStatusUI) window.updatePushStatusUI();
            return subJson;
          }

          var anonKey = getPushAnonKey();
          return fetch(VERDE_PUSH_FN_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'apikey': anonKey,
              'Authorization': 'Bearer ' + anonKey
            },
            body: JSON.stringify({
              action: 'subscribe',
              empId: userMeta.empId,
              userId: userMeta.userId,
              email: userMeta.email,
              empName: userMeta.empName,
              deviceLabel: devInfo.deviceLabel,
              platform: devInfo.platform,
              subscription: subJson
            })
          }).then(function (r) { return r.json(); }).then(function (res) {
            if (res && res.ok) {
              try { sessionStorage.setItem('verde_push_synced_key', syncKey); } catch (e) {}
            }
            if (window.updatePushStatusUI) window.updatePushStatusUI();
            return subJson;
          }).catch(function (err) {
            console.warn('[VERDE OS Push] Subscribe sync error:', err);
            if (window.updatePushStatusUI) window.updatePushStatusUI();
            return subJson;
          });
        }).catch(function (err) {
          self._subscribing = false;
          console.warn('[VERDE OS Push] PushManager error:', err);
          if (window.updatePushStatusUI) window.updatePushStatusUI();
          return null;
        });
      });
    },

    sendRemotePush: function (opts) {
      opts = opts || {};
      var title = opts.title || 'Verde Labs';
      var body = opts.body || '';
      var url = opts.url || '/app/dashboard/index.html';
      var type = opts.type || 'general';
      var tag = opts.tag || ('verde-' + Date.now());
      var userMeta = resolvePushUserMeta();
      var excludeEndpoint = '';
      try { excludeEndpoint = localStorage.getItem('verde_push_endpoint') || ''; } catch (e) {}
      var anonKey = getPushAnonKey();

      var controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timeoutId = controller ? setTimeout(function () { try { controller.abort(); } catch (e) {} }, 12000) : null;

      return fetch(VERDE_PUSH_FN_URL, {
        method: 'POST',
        signal: controller ? controller.signal : undefined,
        headers: {
          'Content-Type': 'application/json',
          'apikey': anonKey,
          'Authorization': 'Bearer ' + anonKey
        },
        body: JSON.stringify({
          action: 'send',
          title: title,
          body: body,
          url: url,
          type: type,
          tag: tag,
          targetEmpIds: Array.isArray(opts.targetEmpIds) ? opts.targetEmpIds : [],
          excludeEmpId: opts.includeSelf ? '' : (userMeta.empId || userMeta.email || ''),
          excludeEndpoint: opts.includeSelf ? '' : excludeEndpoint,
          includeSelf: Boolean(opts.includeSelf)
        })
      }).then(function (r) {
        if (timeoutId) clearTimeout(timeoutId);
        return r.json();
      }).catch(function (err) {
        if (timeoutId) clearTimeout(timeoutId);
        console.warn('[VERDE OS Push] Remote push send error:', err);
        return { ok: false, error: (err && err.name === 'AbortError') ? 'Request timed out' : ((err && err.message) || 'Network error') };
      });
    },

    fetchRegisteredDevices: function () {
      var anonKey = getPushAnonKey();
      return fetch(VERDE_PUSH_FN_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': anonKey,
          'Authorization': 'Bearer ' + anonKey
        },
        body: JSON.stringify({ action: 'health' })
      }).then(function (r) { return r.json(); }).catch(function () { return null; });
    },

    sendTestPush: function () {
      var self = this;
      var meta = resolvePushUserMeta();
      var targets = [meta.empId, meta.userId, meta.email].filter(function (v, idx, arr) {
        return v && arr.indexOf(v) === idx;
      });
      // Always verify & re-sync the live PushManager subscription with Firestore before testing
      var ensureSub = this.subscribeDevice(true);

      return ensureSub.then(function (sub) {
        if (!sub) {
          return { ok: false, error: 'Notifications permission is not granted on this device.' };
        }
        var testTitle = 'Verde OS Alerts Active';
        var testBody = 'Background push notifications are working on your phone & laptop!';
        var testTag = 'verde-push-test-' + Date.now();
        // Also fire immediate local OS notification via Service Worker so Windows/macOS displays it right away
        self.notify(testTitle, {
          body: testBody,
          url: '/app/tasks/index.html',
          type: 'system',
          tag: testTag,
          forceShow: true
        });
        return self.sendRemotePush({
          title: testTitle,
          body: testBody,
          url: '/app/tasks/index.html',
          type: 'system',
          tag: testTag,
          targetEmpIds: targets.length > 0 ? targets : ['all'],
          includeSelf: true
        });
      });
    },

    // Show a native OS notification
    // options: { body, tag, url, type, silent, forceShow }
    notify: function (title, options) {
      options = options || {};
      if (!this._permissionGranted && (typeof Notification === 'undefined' || Notification.permission !== 'granted')) return;

      // Don't notify if tab/window is focused and visible (user is already looking) unless forceShow
      if (document.visibilityState === 'visible' && document.hasFocus() && !options.forceShow) return;

      var notifBody = options.body || '';
      var notifTag = options.tag || 'verde-' + Date.now();
      var notifUrl = options.url || '/app/dashboard/index.html';
      var notifType = options.type || 'general';

      // Prefer active ServiceWorkerRegistration.showNotification directly (works across Windows PWA, macOS Chrome, Android)
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg && typeof reg.showNotification === 'function') {
            return reg.showNotification(title, {
              body: notifBody,
              icon: '/app/assets/icons/icon-192-v2.png',
              badge: '/app/assets/icons/icon-72-v2.png',
              tag: notifTag,
              renotify: true,
              data: { url: notifUrl, type: notifType },
              vibrate: [100, 50, 100],
              silent: Boolean(options.silent)
            });
          }
        }).catch(function (err) {
          console.warn('[VERDE OS Push] ServiceWorker showNotification failed:', err);
          if (options.forceShow && window.VerdeToast) {
            window.VerdeToast.error('OS blocked notification popup — check Windows/Browser notification settings for Edge/Verde OS.');
          }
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
    if (delayMs && delayMs > 0) {
      return new Promise(function (resolve) {
        setTimeout(function () {
          resolve(data);
        }, delayMs);
      });
    }
    return Promise.resolve(data);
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
    } catch (e) { }
    return 'Shahim';
  }

  function getAssigneeDisplayName(assigneeId, fallback) {
    if (!assigneeId || assigneeId === 'Unassigned') return fallback || 'Unassigned';
    try {
      var raw = localStorage.getItem('verde_os_team_employees');
      if (raw) {
        var employees = JSON.parse(raw);
        if (Array.isArray(employees)) {
          var match = employees.find(function (e) {
            return e.id === assigneeId || e.employeeId === assigneeId || (e.name && e.name.toLowerCase() === String(assigneeId).toLowerCase());
          });
          if (match && match.name) return match.name;
        }
      }
    } catch (e) { }
    return fallback || assigneeId;
  }

  window.VerdeServices = {

    // 0. NOTIFICATIONS SERVICE (LOCAL STORAGE BACKED)
    Notifications: {
      STORAGE_KEY: 'verde_os_notifications',

      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw && window._verdeMemoryStorage && window._verdeMemoryStorage[this.STORAGE_KEY]) {
          raw = window._verdeMemoryStorage[this.STORAGE_KEY];
        }
        if (!raw) {
          return [];
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
        if (window.updateNotificationUI) window.updateNotificationUI();
        try {
          window.dispatchEvent(new CustomEvent('verde:notifications-updated', { detail: list }));
        } catch (e) { }
        if (window.verdeFirestore) {
          list.slice(0, 60).forEach(function (n) {
            if (n && n.id) {
              window.verdeFirestore.collection('notifications').doc(n.id).set(n).catch(function () { });
            }
          });
        }
      },

      getNotifications: function () {
        return mockAsyncResponse(this._getStorage());
      },

      _isEventEnabled: function (title, options) {
        try {
          var raw = localStorage.getItem('verde_admin_notifications');
          if (!raw) return true;
          var cfg = JSON.parse(raw);
          var events = cfg && Array.isArray(cfg.events) ? cfg.events : null;
          if (!events || !events.length) return true;

          var t = String((options && options.eventName) || title || '').trim();
          var tl = t.toLowerCase();
          var canonical = tl;
          if (tl === 'new task created') canonical = 'task created';
          else if (tl === 'task updated') canonical = 'task edited / updated';
          else if (tl === 'task status updated') canonical = 'task status changed';
          else if (tl === 'subtask completed' || tl === 'subtask reopened') canonical = 'subtask completed / reopened';
          else if (tl === 'new comment') canonical = 'task comment added';
          else if (tl === 'attachment uploaded') canonical = 'task attachment uploaded';
          else if (tl.indexOf('mail reply:') === 0) canonical = 'mail reply received';
          else if (tl.indexOf('new email:') === 0) canonical = 'new inbound email';
          else if (tl === 'file uploaded') canonical = 'project file uploaded';
          else if (tl === 'member updated') canonical = 'team member updated';
          else if (tl === 'member removed') canonical = 'team member removed';
          else if (tl === 'leave requested' || tl === 'leave request updated') canonical = 'leave request';
          else if (tl === 'payment received' || tl === 'invoice paid') canonical = 'invoice paid / payment received';
          else if (tl === 'expense recorded') canonical = 'expense added';
          else if (options && options.type === 'chat') canonical = 'team chat message';

          for (var i = 0; i < events.length; i++) {
            var evName = String(events[i].name || '').trim().toLowerCase();
            if (evName === canonical || evName === tl) {
              return Boolean(events[i].enabled);
            }
          }
          return true;
        } catch (e) {
          return true;
        }
      },

      addNotification: function (title, desc, options) {
        options = options || {};
        if (!this._isEventEnabled(title, options)) {
          return mockAsyncResponse(null);
        }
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

        // Trigger native OS push notification + remote cross-device Web Push (for closed phones/laptops)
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
          if (options.remotePush !== false && typeof window.VerdePushNotifications.sendRemotePush === 'function') {
            window.VerdePushNotifications.sendRemotePush({
              title: title,
              body: desc,
              url: pushUrl,
              type: pushType,
              tag: 'verde-notif-' + newNotif.id,
              targetEmpIds: options.targetEmpIds || [],
              includeSelf: Boolean(options.includeSelf)
            });
          }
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
        var list = this._getStorage().filter(function (n) { return n.id !== id; });
        if (window.verdeFirestore && id) {
          window.verdeFirestore.collection('notifications').doc(id).delete().catch(function () { });
        }
        this._saveStorage(list);
        return mockAsyncResponse({ success: true });
      },

      clearRead: function () {
        var list = this._getStorage();
        var unread = list.filter(function (n) { return !n.read; });
        var readItems = list.filter(function (n) { return n.read; });
        if (window.verdeFirestore) {
          readItems.forEach(function (n) {
            if (n && n.id) {
              window.verdeFirestore.collection('notifications').doc(n.id).delete().catch(function () { });
            }
          });
        }
        this._saveStorage(unread);
        return mockAsyncResponse({ success: true });
      },

      clearAll: function () {
        var list = this._getStorage();
        if (window.verdeFirestore) {
          list.forEach(function (n) {
            if (n && n.id) {
              window.verdeFirestore.collection('notifications').doc(n.id).delete().catch(function () { });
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
      resolveUsers: function () {
        var pMembers = (window.VerdeServices && window.VerdeServices.Team && typeof window.VerdeServices.Team.getMembers === 'function')
          ? window.VerdeServices.Team.getMembers()
          : Promise.resolve([]);

        return pMembers.then(function (employees) {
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
                wsMembers.forEach(function (wm) {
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
            } catch (e) { }
          }

          // 3. Add HR Employees
          (employees || []).forEach(function (emp) {
            addUser(emp);
          });

          // Generate displayName for final canonical output
          var validUsers = users.filter(function (u) { return !u.isDeleted; });
          validUsers.forEach(function (u) {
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

      _saveLeads: function (list) {
        localStorage.setItem(this.LEADS_KEY, JSON.stringify(list));
        window.dispatchEvent(new CustomEvent('verde:leads-updated', { detail: list }));
      },
      _saveClients: function (list) {
        localStorage.setItem(this.CLIENTS_KEY, JSON.stringify(list));
        window.dispatchEvent(new CustomEvent('verde:clients-updated', { detail: list }));
      },
      _savePartners: function (list) {
        localStorage.setItem(this.PARTNERS_KEY, JSON.stringify(list));
        window.dispatchEvent(new CustomEvent('verde:partners-updated', { detail: list }));
      },

      getPartners: function () {
        var list = this._getPartnersStorage().filter(function (p) { return !p.isDeleted; });
        return mockAsyncResponse(list);
      },

      getPartnerById: function (id) {
        var list = this._getPartnersStorage();
        var match = list.filter(function (p) { return p.id === id && !p.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createPartner: function (data) {
        var list = this._getPartnersStorage();
        var now = new Date().toISOString();
        var currentUserName = getCurrentUserName();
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
          lastModifiedBy: currentUserName,
          lastModifiedTimestamp: Date.now(),
          meetings: data.meetings || [],
          activities: data.activities || [{ id: 'ACT-' + Date.now(), action: 'Partner Added', details: 'Added to CRM Partners.', user: currentUserName, date: now }]
        };
        list.unshift(newPartner);
        this._savePartners(list);
        if (typeof window.verdeSupabaseUpsert === 'function') {
          window.verdeSupabaseUpsert('crm_partners', newPartner).catch(function () { });
        }
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Partner Added', newPartner.company + ' (' + newPartner.contactPerson + ')');
        }
        return mockAsyncResponse(newPartner);
      },

      updatePartner: function (id, data) {
        var list = this._getPartnersStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            var now = new Date().toISOString();
            list[i].updatedAt = now;
            list[i].lastModifiedTimestamp = Date.now();
            list[i].lastModifiedBy = getCurrentUserName();
            this._savePartners(list);
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('crm_partners', list[i]).catch(function () { });
            }
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Partner Updated', list[i].company + ' details updated', { type: 'crm', soundType: 'chime', url: '/app/crm/index.html' });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deletePartner: function (id) {
        var list = this._getPartnersStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            list[i].updatedAt = new Date().toISOString();
            list[i].lastModifiedTimestamp = Date.now();
            this._savePartners(list);
            if (typeof window.verdeSupabaseDelete === 'function') {
              window.verdeSupabaseDelete('crm_partners', id).catch(function () { });
            }
            return mockAsyncResponse({ success: true });
          }
        }
        return mockAsyncResponse(null);
      },

      getLeads: function () {
        var list = this._getLeadsStorage().filter(function (l) { return !l.isDeleted; });
        return mockAsyncResponse(list);
      },

      getLeadById: function (id) {
        var list = this._getLeadsStorage();
        var match = list.filter(function (l) { return l.id === id && !l.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createLead: function (data) {
        var list = this._getLeadsStorage();
        var now = new Date().toISOString();
        var currentUserName = getCurrentUserName();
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
          lastModifiedBy: currentUserName,
          lastModifiedTimestamp: Date.now(),
          notes: data.notes || [],
          meetings: data.meetings || [],
          activities: data.activities || [{ id: 'ACT-' + Date.now(), action: 'Lead Created', details: 'Added to CRM.', user: currentUserName, date: now }]
        };
        list.unshift(newLead);
        this._saveLeads(list);
        if (typeof window.verdeSupabaseUpsert === 'function') {
          window.verdeSupabaseUpsert('crm_leads', newLead).catch(function () { });
        }
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('New Lead', (newLead.company || newLead.name) + ' (' + (newLead.source || 'CRM') + ')', {
            type: 'crm',
            soundType: 'chime',
            url: '/app/crm/index.html'
          });
        }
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
            var now = new Date().toISOString();
            var currentUserName = getCurrentUserName();
            if (statusChanged) {
              list[i].activities = list[i].activities || [];
              list[i].activities.unshift({
                id: 'ACT-' + Date.now(),
                action: 'Stage Changed',
                details: 'Lead moved to ' + data.status,
                date: now,
                user: currentUserName
              });
            }
            list[i].updatedAt = now;
            list[i].lastModifiedTimestamp = Date.now();
            list[i].lastModifiedBy = currentUserName;
            this._saveLeads(list);
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('crm_leads', list[i]).catch(function () { });
            }
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Lead Updated', (list[i].company || list[i].name) + (statusChanged ? (' moved to ' + list[i].status) : ' updated'), {
                type: 'crm',
                soundType: 'chime',
                url: '/app/crm/index.html'
              });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteLead: function (id) {
        try {
          var delIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]');
          if (!Array.isArray(delIds)) delIds = [];
          if (delIds.indexOf(String(id)) === -1) {
            delIds.push(String(id));
            localStorage.setItem('verde_deleted_ids', JSON.stringify(delIds.slice(-500)));
          }
        } catch (e) { }
        var list = this._getLeadsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            list[i].lifecycle = 'Deleted';
            list[i].updatedAt = new Date().toISOString();
            list[i].lastModifiedTimestamp = Date.now();
            this._saveLeads(list);
            if (typeof window.verdeSupabaseDelete === 'function') {
              window.verdeSupabaseDelete('crm_leads', id).catch(function () { });
            }
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Lead Deleted', (list[i].company || list[i].name || 'Lead') + ' was deleted', {
                type: 'crm',
                soundType: 'warning',
                url: '/app/crm/index.html'
              });
            }
            return mockAsyncResponse({ success: true });
          }
        }
        return mockAsyncResponse(null);
      },

      convertLead: function (id) {
        var self = this;
        return this.getLeadById(id).then(function (lead) {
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

          return self.createClient(clientData).then(function (client) {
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
            }).then(function () {
              if (window.VerdeServices.Notifications) {
                window.VerdeServices.Notifications.addNotification('Lead Converted to Client', (client.company || lead.name) + ' converted to Active Client', {
                  type: 'crm',
                  soundType: 'success',
                  url: '/app/crm/index.html'
                });
              }
              if (window.VerdeToast) window.VerdeToast.success('Lead Converted to Client!');
              return { lead: lead, client: client };
            });
          });
        });
      },

      getClients: function () {
        var list = this._getClientsStorage().filter(function (c) { return !c.isDeleted; });
        return mockAsyncResponse(list);
      },

      getClientById: function (id) {
        var list = this._getClientsStorage();
        var match = list.filter(function (c) { return c.id === id && !c.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createClient: function (data) {
        var list = this._getClientsStorage();
        var now = new Date().toISOString();
        var currentUserName = getCurrentUserName();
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
          lastModifiedBy: currentUserName,
          lastModifiedTimestamp: Date.now(),
          notes: data.notes || [],
          meetings: data.meetings || [],
          proposals: data.proposals || [],
          activities: data.activities || [{ id: 'ACT-' + Date.now(), action: 'Client Created', details: 'Added to CRM.', user: currentUserName, date: now }]
        };
        list.unshift(newClient);
        this._saveClients(list);
        if (typeof window.verdeSupabaseUpsert === 'function') {
          window.verdeSupabaseUpsert('crm_clients', newClient).catch(function () { });
        }
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Client Created', (newClient.company || newClient.contactPerson) + ' added to Clients', {
            type: 'crm',
            soundType: 'success',
            url: '/app/crm/index.html'
          });
        }
        return mockAsyncResponse(newClient);
      },

      updateClient: function (id, data) {
        var list = this._getClientsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            list[i].updatedAt = new Date().toISOString();
            list[i].lastModifiedTimestamp = Date.now();
            list[i].lastModifiedBy = getCurrentUserName();
            this._saveClients(list);
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('crm_clients', list[i]).catch(function () { });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteClient: function (id) {
        var list = this._getClientsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            list[i].updatedAt = new Date().toISOString();
            list[i].lastModifiedTimestamp = Date.now();
            list[i].lastModifiedBy = getCurrentUserName();
            this._saveClients(list);
            if (typeof window.verdeSupabaseDelete === 'function') {
              window.verdeSupabaseDelete('crm_clients', id).catch(function () { });
            }
            return mockAsyncResponse({ success: true });
          }
        }
        return mockAsyncResponse(null);
      },

      // PROPOSALS MANAGEMENT
      PROPOSALS_KEY: 'verde_os_crm_proposals',

      _getProposalsStorage: function () {
        var raw = localStorage.getItem(this.PROPOSALS_KEY);
        if (!raw) {
          var initialSeed = [];
          localStorage.setItem(this.PROPOSALS_KEY, JSON.stringify(initialSeed));
          return initialSeed;
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },

      _saveProposals: function (list) {
        localStorage.setItem(this.PROPOSALS_KEY, JSON.stringify(list));
        try {
          window.dispatchEvent(new CustomEvent('verde:proposals-updated', { detail: list }));
        } catch (e) { }
      },

      getProposals: function () {
        var list = this._getProposalsStorage().filter(function (p) { return !p.isDeleted; });
        return mockAsyncResponse(list);
      },

      getProposalById: function (id) {
        var list = this._getProposalsStorage();
        var match = list.filter(function (p) { return p.id === id && !p.isDeleted; })[0];
        return mockAsyncResponse(match || null);
      },

      createProposal: function (data) {
        var list = this._getProposalsStorage();
        var now = new Date().toISOString();
        var currentUserName = getCurrentUserName();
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
          items: data.items || [],
          createdAt: now,
          updatedAt: now,
          lastModifiedBy: currentUserName,
          lastModifiedTimestamp: Date.now()
        };
        list.unshift(newProp);
        this._saveProposals(list);
        if (typeof window.verdeSupabaseUpsert === 'function') {
          window.verdeSupabaseUpsert('crm_proposals', newProp).catch(function () { });
        }
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Proposal Created', newProp.title + ' for ' + newProp.client + ' (₹' + newProp.value.toLocaleString('en-IN') + ')');
        }
        return mockAsyncResponse(newProp);
      },

      updateProposal: function (id, data) {
        var list = this._getProposalsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            list[i].updatedAt = new Date().toISOString();
            list[i].lastModifiedTimestamp = Date.now();
            list[i].lastModifiedBy = getCurrentUserName();
            this._saveProposals(list);
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('crm_proposals', list[i]).catch(function () { });
            }
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      deleteProposal: function (id) {
        var list = this._getProposalsStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].isDeleted = true;
            list[i].updatedAt = new Date().toISOString();
            list[i].lastModifiedTimestamp = Date.now();
            list[i].lastModifiedBy = getCurrentUserName();
            this._saveProposals(list);
            if (typeof window.verdeSupabaseDelete === 'function') {
              window.verdeSupabaseDelete('crm_proposals', id).catch(function () { });
            }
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
          return [];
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
          detailedTeam: projectData.detailedTeam || (projectData.team || ['SH', 'MI']).map(function (m) { return { id: m, role: 'Member', workload: 'Normal' }; }),
          createdAt: now,
          updatedAt: now
        };

        list.unshift(newProj);
        this._saveStorage(list);

        if (window.VerdeState) {
          window.VerdeState.notify('projects', list);
        }

        if (window.VerdeServices && window.VerdeServices.Audit) {
          window.VerdeServices.Audit.recordActivity({
            module: 'projects',
            action: 'project_create',
            title: 'Project Created',
            description: (getCurrentUserName() || 'Member') + ' created project "' + newProj.name + '"',
            targetId: newProj.id,
            targetName: newProj.name
          });
        }
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Project Created', '"' + newProj.name + '" created by ' + (getCurrentUserName() || 'Member'), {
            type: 'project',
            soundType: 'success',
            url: '/app/projects/index.html'
          });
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

            if (window.VerdeServices && window.VerdeServices.Audit) {
              window.VerdeServices.Audit.recordActivity({
                module: 'projects',
                action: statusChanged ? 'project_status_change' : 'project_update',
                title: statusChanged ? 'Project Status Updated' : 'Project Updated',
                description: (getCurrentUserName() || 'Member') + ' updated project "' + list[i].name + '"' + (statusChanged ? (' to ' + list[i].status) : ''),
                targetId: list[i].id,
                targetName: list[i].name
              });
            }
            if (window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification(statusChanged ? 'Project Status Updated' : 'Project Updated', '"' + list[i].name + '" updated' + (statusChanged ? (' to ' + list[i].status) : ''), {
                type: 'project',
                soundType: 'chime',
                url: '/app/projects/index.html'
              });
            }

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

      addMilestone: function (id, milestoneData) {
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

      updateMilestone: function (id, milestoneId, data) {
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

      deleteMilestone: function (id, milestoneId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].milestones = (list[i].milestones || []).filter(function (m) { return m.id !== milestoneId; });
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

      addNote: function (id, text) {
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

      deleteNote: function (id, noteId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].internalNotes = (list[i].internalNotes || []).filter(function (n) { return n.id !== noteId; });
            list[i].updatedAt = new Date().toISOString();
            this._saveStorage(list);
            return mockAsyncResponse(list[i]);
          }
        }
        return mockAsyncResponse(null);
      },

      addFile: function (id, fileData) {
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

      deleteFile: function (id, fileId) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            list[i].files = (list[i].files || []).filter(function (f) { return f.id !== fileId; });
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

      _getLocalDateString: function (dateObj) {
        var d = dateObj || new Date();
        var y = d.getFullYear();
        var m = String(d.getMonth() + 1).padStart(2, '0');
        var day = String(d.getDate()).padStart(2, '0');
        return y + '-' + m + '-' + day;
      },

      _getStorage: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) {
          return [];
        }
        try {
          var list = JSON.parse(raw);
          var cleaned = this._sanitizeStorage(list);
          cleaned = this._checkExpiredTasks(cleaned);
          if (cleaned.length !== list.length) {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(cleaned));
            return cleaned;
          }
          return cleaned;
        } catch (e) { return []; }
      },

      checkExpiredTasks: function () {
        var raw = localStorage.getItem(this.STORAGE_KEY);
        if (!raw) return [];
        try {
          var list = JSON.parse(raw);
          if (!Array.isArray(list)) return [];
          return this._checkExpiredTasks(list);
        } catch (e) {
          return [];
        }
      },

      _checkExpiredTasks: function (list) {
        if (!Array.isArray(list) || list.length === 0) return list;
        var now = new Date();
        var todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        var todayIso = this._getLocalDateString(now);
        var modified = false;

        for (var i = 0; i < list.length; i++) {
          var t = list[i];
          if (!t || t.isDeleted || t.status === 'Completed' || t.status === 'Done' || t.status === 'Archived' || t.status === 'Backlog') {
            continue;
          }
          if (!t.dueDate) continue;

          var isExpired = false;
          var daysPastDue = 0;
          var dueRaw = String(t.dueDate).trim();
          var datePart = dueRaw.split('T')[0].trim();

          if (datePart.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
            var parts = datePart.split('-').map(Number);
            var dueMidnight = new Date(parts[0], parts[1] - 1, parts[2]);
            daysPastDue = Math.round((todayMidnight.getTime() - dueMidnight.getTime()) / 86400000);
            if (datePart < todayIso) {
              isExpired = true;
            } else if (datePart === todayIso && (dueRaw.includes('T') || dueRaw.includes(':'))) {
              var d = new Date(dueRaw);
              if (!isNaN(d.getTime()) && d < now) {
                isExpired = true;
              }
            }
          } else {
            var d = new Date(dueRaw);
            if (!isNaN(d.getTime()) && d < now) {
              isExpired = true;
              var dMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate());
              daysPastDue = Math.round((todayMidnight.getTime() - dMidnight.getTime()) / 86400000);
              datePart = this._getLocalDateString(d);
            }
          }

          if (daysPastDue >= 3) {
            t.status = 'Backlog';
            t.updatedAt = now.toISOString();
            t.lastModifiedTimestamp = Date.now();
            t.lastModifiedAction = 'auto_backlog';
            t.timeline = t.timeline || [];
            t.timeline.unshift({
              id: 'ACT-' + Date.now() + '-' + i,
              action: 'Moved to Backlog',
              details: 'Passed 3+ days after due date (' + datePart + ') without completion. Automatically moved to Backlog.',
              date: now.toISOString(),
              user: 'System'
            });
            modified = true;
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('tasks', t).catch(function () {});
            }
          } else if (t.status === 'Failed to Deliver' && datePart && datePart >= todayIso && !isExpired) {
            t.status = 'To Do';
            t.updatedAt = now.toISOString();
            t.lastModifiedTimestamp = Date.now();
            modified = true;
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('tasks', t).catch(function () {});
            }
          } else if (isExpired && t.status !== 'Failed to Deliver') {
            t.status = 'Failed to Deliver';
            t.failedAt = now.toISOString();
            t.updatedAt = now.toISOString();
            t.lastModifiedTimestamp = Date.now();
            t.timeline = t.timeline || [];
            t.timeline.unshift({
              id: 'ACT-' + Date.now() + '-' + i,
              action: 'Failed to Deliver',
              details: 'Due date (' + datePart + ') expired without completion. Automatically marked as Failed to Deliver.',
              date: now.toISOString(),
              user: 'System'
            });
            modified = true;
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('tasks', t).catch(function () {});
            }
          }
        }

        if (modified) {
          try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
            window.dispatchEvent(new CustomEvent('verde:tasks-updated', { detail: list }));
            if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
              window.VERDE_COMPONENTS.syncBadges();
            }
          } catch (e) {}
        }

        return list;
      },

      _formatLocalDateTime: function (dt) {
        var d = dt || new Date();
        return this._getLocalDateString(d) + ' ' +
          String(d.getHours()).padStart(2, '0') + ':' +
          String(d.getMinutes()).padStart(2, '0');
      },

      _parseSingleReminderTriggerMs: function (remPart, t) {
        if (!t || !remPart || remPart === 'None') return null;
        var rem = String(remPart).trim();

        // Format: "At YYYY-MM-DD HH:MM" or "Snoozed until YYYY-MM-DD HH:MM"
        var dtMatch = rem.match(/^(?:At|Snoozed\s+until)\s+(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2}))?/i);
        if (dtMatch) {
          var dp = dtMatch[1].split('-').map(Number);
          var tp = (dtMatch[2] || '09:00').split(':').map(Number);
          return new Date(dp[0], dp[1] - 1, dp[2], tp[0] || 0, tp[1] || 0, 0, 0).getTime();
        }

        // Format: "N day(s) before"
        var daysMatch = rem.match(/^(\d+)\s*days?\s*before/i);
        if (daysMatch && t.dueDate) {
          var nDays = Math.max(1, parseInt(daysMatch[1], 10) || 1);
          var duePart = String(t.dueDate).trim().split('T')[0];
          if (/^\d{4}-\d{2}-\d{2}$/.test(duePart)) {
            var p = duePart.split('-').map(Number);
            var trig = new Date(p[0], p[1] - 1, p[2], 9, 0, 0, 0);
            trig.setDate(trig.getDate() - nDays);
            return trig.getTime();
          }
        }

        if (rem === 'Due Today' && t.dueDate) {
          var dp2 = String(t.dueDate).trim().split('T')[0];
          if (/^\d{4}-\d{2}-\d{2}$/.test(dp2)) {
            var p2 = dp2.split('-').map(Number);
            return new Date(p2[0], p2[1] - 1, p2[2], 9, 0, 0, 0).getTime();
          }
        }

        if (rem === 'Tomorrow') {
          var baseIso = t.updatedAt || t.createdAt;
          var baseDt = baseIso ? new Date(baseIso) : new Date();
          if (!isNaN(baseDt.getTime())) {
            var tmr = new Date(baseDt.getFullYear(), baseDt.getMonth(), baseDt.getDate() + 1, 9, 0, 0, 0);
            return tmr.getTime();
          }
        }
        return null;
      },

      _parseReminderTriggerMs: function (t) {
        if (!t || !t.reminder || t.reminder === 'None') return null;
        var mainPart = String(t.reminder).split('|')[0].trim();
        var parts = mainPart.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        return parts.length > 0 ? this._parseSingleReminderTriggerMs(parts[0], t) : null;
      },

      snoozeTaskReminder: function (taskId, modeOrMinutes) {
        var targetDt;
        var now = new Date();
        if (modeOrMinutes === 'tomorrow9am') {
          targetDt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);
        } else {
          var mins = parseInt(modeOrMinutes, 10) || 15;
          targetDt = new Date(now.getTime() + mins * 60000);
        }
        var label = 'Snoozed until ' + this._formatLocalDateTime(targetDt);
        try {
          var firedMap = JSON.parse(localStorage.getItem('verde_fired_task_reminders') || '{}');
          if (firedMap && typeof firedMap === 'object') {
            Object.keys(firedMap).forEach(function (k) {
              if (k.indexOf(String(taskId) + '|') === 0) delete firedMap[k];
            });
            localStorage.setItem('verde_fired_task_reminders', JSON.stringify(firedMap));
          }
        } catch (e) {}
        return this.updateTask(taskId, { reminder: label });
      },

      checkTaskReminders: function () {
        var list = [];
        try {
          var raw = localStorage.getItem(this.STORAGE_KEY);
          if (raw) list = JSON.parse(raw);
        } catch (e) { list = []; }
        if (!Array.isArray(list) || list.length === 0) return;

        var firedMap = {};
        try {
          firedMap = JSON.parse(localStorage.getItem('verde_fired_task_reminders') || '{}') || {};
        } catch (e) { firedMap = {}; }

        var nowMs = Date.now();
        var firedChanged = false;

        for (var i = 0; i < list.length; i++) {
          var t = list[i];
          if (!t || t.isDeleted || t.status === 'Completed' || t.status === 'Done' || t.status === 'Archived' || t.status === 'Backlog') continue;
          if (!t.reminder || t.reminder === 'None') continue;

          var pipeParts = String(t.reminder).split('|').map(function (s) { return s.trim(); });
          var mainPart = pipeParts[0] || '';
          var snoozeSpec = '';
          for (var sp = 1; sp < pipeParts.length; sp++) {
            if (/^Snooze:\s*/i.test(pipeParts[sp])) {
              snoozeSpec = pipeParts[sp].replace(/^Snooze:\s*/i, '').trim();
            }
          }
          var snoozeMs = 0;
          if (snoozeSpec === '15m') snoozeMs = 15 * 60000;
          else if (snoozeSpec === '1h') snoozeMs = 60 * 60000;
          else if (snoozeSpec === '3h') snoozeMs = 180 * 60000;
          else if (snoozeSpec === 'Daily') snoozeMs = 24 * 60 * 60000;

          var parts = mainPart.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
          for (var pIdx = 0; pIdx < parts.length; pIdx++) {
            var part = parts[pIdx];
            var trigMs = this._parseSingleReminderTriggerMs(part, t);
            if (!trigMs || nowMs < trigMs) continue;

            var fireKey = String(t.id) + '|' + part + '|' + String(t.dueDate || '');
            var lastFiredAt = firedMap[fireKey] || 0;
            if (lastFiredAt) {
              if (!snoozeMs || (nowMs - lastFiredAt) < snoozeMs) continue;
            }

            firedMap[fireKey] = nowMs;
            firedChanged = true;

            if (window.VerdeServices && window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification(
                'Task Reminder',
                '"' + t.title + '" (' + part + (t.dueDate ? ' • Due ' + t.dueDate : '') + ')',
                {
                  type: 'task',
                  soundType: 'chime',
                  url: '/app/tasks/index.html?taskId=' + encodeURIComponent(t.id),
                  targetEmpIds: (t.assigneeId && t.assigneeId !== 'Unassigned') ? [t.assigneeId] : []
                }
              );
            }
            try {
              window.dispatchEvent(new CustomEvent('verde:task-reminder', { detail: t }));
            } catch (e) {}
          }
        }

        if (firedChanged) {
          try {
            var keys = Object.keys(firedMap);
            if (keys.length > 300) {
              keys.slice(0, keys.length - 300).forEach(function (k) { delete firedMap[k]; });
            }
            localStorage.setItem('verde_fired_task_reminders', JSON.stringify(firedMap));
          } catch (e) {}
        }
      },

      _packFieldTags: function (tags, taskField, taskSubField) {
        var base = Array.isArray(tags) ? tags.filter(function (tg) {
          return typeof tg === 'string' && tg.indexOf('__field:') !== 0 && tg.indexOf('__sub:') !== 0;
        }) : [];
        if (taskField) base.push('__field:' + String(taskField).trim());
        if (taskSubField) base.push('__sub:' + String(taskSubField).trim());
        return base;
      },

      _unpackFieldMeta: function (t) {
        if (!t || typeof t !== 'object') return t;
        if (Array.isArray(t.tags)) {
          for (var j = 0; j < t.tags.length; j++) {
            var tg = t.tags[j];
            if (typeof tg !== 'string') continue;
            if (!t.taskField && tg.indexOf('__field:') === 0) t.taskField = tg.slice(8);
            if (!t.taskSubField && tg.indexOf('__sub:') === 0) t.taskSubField = tg.slice(6);
          }
        }
        return t;
      },

      _sanitizeStorage: function (list) {
        if (!Array.isArray(list)) return [];
        var TASKS_RESET_EPOCH = '2026-10-05T08:15:00.000Z';
        var seenIds = new Set();
        var self = this;
        return list.filter(function (t) {
          if (!t || !t.id) return false;
          if (seenIds.has(t.id)) return false;
          seenIds.add(t.id);
          // Purge legacy tasks created before epoch reset only if createdAt is explicitly earlier
          var cAt = t.createdAt || t.created_at;
          if (cAt && cAt < TASKS_RESET_EPOCH) return false;
          // Purge auto-generated recurrence clones from older versions
          if (t.lastModifiedAction === 'recurrence_spawn') return false;
          if (t.timeline && t.timeline.some(function (a) { return a.action === 'Task Auto-Generated'; })) return false;
          self._unpackFieldMeta(t);
          return true;
        });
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
        if (typeof this.syncRecurringTasks === 'function') {
          try { this.syncRecurringTasks(); } catch (e) { console.warn('[VerdeServices.Tasks] syncRecurringTasks error:', e); }
        }
        var list = this._getStorage();
        if ((!list || list.length === 0) && !this._fetchingSupabaseTasks) {
          this._fetchingSupabaseTasks = true;
          var self = this;
          var sbConfig = window.VERDE_SUPABASE_CONFIG || {
            url: 'https://jsabkdspqhfuaievmwie.supabase.co',
            anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ'
          };
          if (typeof fetch === 'function' && sbConfig && sbConfig.url && sbConfig.anonKey) {
            fetch(sbConfig.url + '/rest/v1/tasks?select=*', {
              headers: { 'apikey': sbConfig.anonKey, 'Authorization': 'Bearer ' + sbConfig.anonKey }
            }).then(function(r) { return r.json(); }).then(function(data) {
              if (Array.isArray(data) && data.length > 0) {
                var valid = data.filter(function(t) { return t && t.id && !t.isDeleted; });
                self._saveStorage(valid);
              }
            }).catch(function() {}).finally(function() {
              self._fetchingSupabaseTasks = false;
            });
          }
        }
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
        var match = list.filter(function (t) { return String(t.id) === String(id) && !t.isDeleted; })[0];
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
          taskField: data.taskField || '',
          taskSubField: data.taskSubField || '',
          tags: this._packFieldTags(data.tags || [], data.taskField || '', data.taskSubField || ''),
          dependencies: data.dependencies || [],
          recurrence: data.recurrence || 'None',
          reminder: data.reminder || 'None',
          attachmentsCount: 0,
          commentsCount: 0,
          timeline: [{ id: 'ACT-' + Date.now(), action: 'Task Created', details: 'Task initialized by ' + currentUserName, date: now, user: currentUserName }],
          subtasks: (data.subtasks || []).map(function (st, idx) {
            return {
              id: st.id || ('ST-' + Date.now() + '-' + idx),
              title: st.title || st,
              completed: !!st.completed,
              createdAt: now
            };
          }),
          comments: [],
          attachments: [],
          createdAt: now,
          updatedAt: now,
          lastModifiedBy: currentUserName,
          lastModifiedClient: clientId,
          lastModifiedAction: isAssigned ? 'assigned' : 'created',
          lastModifiedTimestamp: Date.now()
        };
        if (newTask.status === 'Completed') {
          newTask.completedAt = data.completedAt || now;
          newTask.completedBy = data.completedBy || currentUserName;
          newTask.timeline = [{ id: 'ACT-' + Date.now(), action: 'Additional Work Logged', details: '"' + newTask.title + '" logged as completed by ' + currentUserName, date: now, user: currentUserName }];
        }
        list.unshift(newTask);
        this._saveStorage(list);

        if (typeof window.verdeSupabaseUpsert === 'function') {
          window.verdeSupabaseUpsert('tasks', newTask).catch(function () { });
        }

        if (window.VerdeServices.Notifications) {
          var notifTitle = isAssigned ? 'Task Assigned' : 'New Task Created';
          var notifDesc = isAssigned
            ? '"' + newTask.title + '" was assigned to ' + assigneeName + ' by ' + currentUserName
            : '"' + newTask.title + '" was created by ' + currentUserName;
          window.VerdeServices.Notifications.addNotification(notifTitle, notifDesc, {
            type: 'task',
            soundType: 'chime',
            url: '/app/tasks/index.html?taskId=' + encodeURIComponent(newTask.id),
            targetEmpIds: isAssigned ? [newTask.assigneeId] : []
          });
        }

        if (window.VerdeServices && window.VerdeServices.Audit) {
          window.VerdeServices.Audit.recordActivity({
            module: 'tasks',
            action: isAssigned ? 'task_assign' : 'task_create',
            title: isAssigned ? 'Task Assigned' : 'New Task Created',
            description: isAssigned
              ? '"' + newTask.title + '" was assigned to ' + assigneeName + ' by ' + currentUserName
              : '"' + newTask.title + '" was created by ' + currentUserName,
            targetId: newTask.id,
            targetName: newTask.title
          });
        }

        return mockAsyncResponse(newTask);
      },

      updateTask: function (id, data) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (String(list[i].id) === String(id)) {
            var targetTask = list[i];
            var oldStatus = targetTask.status;
            var newStatus = data.status || oldStatus;
            var nextDuePart = String(data.dueDate !== undefined ? data.dueDate : (targetTask.dueDate || '')).split('T')[0].trim();
            var todayIsoU = this._getLocalDateString(new Date());
            if ((oldStatus === 'Failed to Deliver' || oldStatus === 'Backlog') && newStatus === oldStatus && nextDuePart && /^\d{4}-\d{2}-\d{2}$/.test(nextDuePart) && nextDuePart >= todayIsoU) {
              newStatus = 'To Do';
              data.status = 'To Do';
            }

            // SMART STATUS: Prevent moving blocked tasks to Completed
            if (newStatus === 'Completed' && oldStatus !== 'Completed') {
              var rawDeps = data.hasOwnProperty('dependencies') ? data.dependencies : targetTask.dependencies;
              var deps = Array.isArray(rawDeps) ? rawDeps.filter(function (depId) { return depId && depId !== targetTask.id; }) : [];
              var isBlocked = false;
              for (var d = 0; d < deps.length; d++) {
                var depTask = list.find(function (t) { return t.id === deps[d] && !t.isDeleted; });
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
            var priorityChanged = data.priority && data.priority !== targetTask.priority;
            var oldAssigneeId = targetTask.assigneeId;
            var newAssigneeId = data.assigneeId !== undefined ? data.assigneeId : oldAssigneeId;
            var assigneeChanged = newAssigneeId !== oldAssigneeId && newAssigneeId && newAssigneeId !== 'Unassigned';

            for (var k in data) {
              if (data.hasOwnProperty(k)) targetTask[k] = data[k];
            }
            if (data.hasOwnProperty('taskField') || data.hasOwnProperty('taskSubField')) {
              targetTask.tags = this._packFieldTags(targetTask.tags || [], targetTask.taskField || '', targetTask.taskSubField || '');
            }

            var currentUserName = getCurrentUserName();
            var clientId = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('verde_client_tab_id')) || ('tab_' + Math.random().toString(36).substring(2, 9));
            if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem('verde_client_tab_id')) {
              sessionStorage.setItem('verde_client_tab_id', clientId);
            }

            var now = new Date().toISOString();
            targetTask.timeline = targetTask.timeline || [];
            targetTask.updatedAt = now;
            targetTask.lastModifiedBy = currentUserName;
            targetTask.lastModifiedClient = clientId;
            targetTask.lastModifiedTimestamp = Date.now();

            var taskUrl = '/app/tasks/index.html?taskId=' + encodeURIComponent(targetTask.id);

            if (assigneeChanged) {
              var newAssigneeName = data.assignee || getAssigneeDisplayName(newAssigneeId);
              targetTask.assignee = newAssigneeName;
              targetTask.lastModifiedAction = 'assigned';
              targetTask.timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Task Assigned', details: 'Assigned to ' + newAssigneeName + ' by ' + currentUserName, date: now, user: currentUserName });
              if (window.VerdeServices.Notifications) {
                window.VerdeServices.Notifications.addNotification('Task Assigned', '"' + targetTask.title + '" was assigned to ' + newAssigneeName + ' by ' + currentUserName, {
                  type: 'task',
                  soundType: 'chime',
                  url: taskUrl,
                  targetEmpIds: [newAssigneeId]
                });
              }
            } else if (statusChanged) {
              targetTask.lastModifiedAction = 'status_changed';
              targetTask.timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Status Changed', details: 'Status changed to ' + newStatus + ' by ' + currentUserName, date: now, user: currentUserName });

              if (newStatus === 'Completed') {
                targetTask.completedAt = now;
                targetTask.completedBy = currentUserName;

                if (window.VerdeServices.Notifications) {
                  window.VerdeServices.Notifications.addNotification('Task Completed', '"' + targetTask.title + '" was completed by ' + currentUserName + '.', {
                    type: 'task',
                    soundType: 'success',
                    url: taskUrl
                  });
                }

                // UNBLOCK check: If any task depends on this one, notify that it is unblocked
                var unblockedTasks = list.filter(function (t) { return (t.dependencies || []).includes(targetTask.id) && t.status !== 'Completed'; });
                unblockedTasks.forEach(function (ut) {
                  var allDepsCompleted = true;
                  (ut.dependencies || []).forEach(function (depId) {
                    var depT = list.find(function (tx) { return tx.id === depId; });
                    if (depT && depT.status !== 'Completed' && depT.id !== targetTask.id) allDepsCompleted = false;
                  });
                  if (allDepsCompleted && window.VerdeServices.Notifications) {
                    window.VerdeServices.Notifications.addNotification('Dependency Unblocked', ut.title + ' is now ready to start.', { type: 'task', soundType: 'success', url: '/app/tasks/index.html?taskId=' + encodeURIComponent(ut.id) });
                  }
                });
              } else {
                targetTask.completedAt = null;
                targetTask.completedBy = null;
                if (window.VerdeServices.Notifications) {
                  window.VerdeServices.Notifications.addNotification('Task Status Updated', '"' + targetTask.title + '" moved to ' + newStatus + ' by ' + currentUserName, {
                    type: 'task',
                    soundType: 'chime',
                    url: taskUrl
                  });
                }
              }
            } else if (priorityChanged) {
              targetTask.lastModifiedAction = 'priority_changed';
              targetTask.timeline.unshift({ id: 'ACT-' + Date.now() + 1, action: 'Priority Changed', details: 'Priority set to ' + data.priority + ' by ' + currentUserName, date: now, user: currentUserName });
              if (window.VerdeServices.Notifications) {
                window.VerdeServices.Notifications.addNotification('Task Priority Changed', '"' + targetTask.title + '" priority set to ' + data.priority + ' by ' + currentUserName, {
                  type: 'task',
                  soundType: 'chime',
                  url: taskUrl
                });
              }
            } else {
              targetTask.lastModifiedAction = 'edited';
              targetTask.timeline.unshift({ id: 'ACT-' + Date.now(), action: 'Task Edited', details: 'Task details updated by ' + currentUserName, date: now, user: currentUserName });
              if (window.VerdeServices.Notifications) {
                window.VerdeServices.Notifications.addNotification('Task Updated', '"' + targetTask.title + '" was updated by ' + currentUserName, {
                  type: 'task',
                  soundType: 'chime',
                  url: taskUrl
                });
              }
            }

            if (window.VerdeServices && window.VerdeServices.Audit) {
              var isComp = newStatus === 'Completed';
              window.VerdeServices.Audit.recordActivity({
                module: 'tasks',
                action: isComp ? 'task_complete' : (statusChanged ? 'task_status_change' : (assigneeChanged ? 'task_assign' : 'task_update')),
                title: isComp ? 'Task Completed' : (statusChanged ? 'Task Status Changed' : (assigneeChanged ? 'Task Reassigned' : 'Task Updated')),
                description: isComp
                  ? ('"' + targetTask.title + '" was marked as Completed by ' + currentUserName)
                  : (statusChanged ? ('"' + targetTask.title + '" moved to ' + newStatus + ' by ' + currentUserName) : ('"' + targetTask.title + '" updated by ' + currentUserName)),
                targetId: targetTask.id,
                targetName: targetTask.title
              });
            }

            this._saveStorage(list);
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('tasks', targetTask).catch(function () { });
            }
            return mockAsyncResponse(targetTask);
          }
        }
        return mockAsyncResponse(null);
      },

      purgeClones: function () {
        var list = this._getStorage();
        var cleaned = this._sanitizeStorage(list);
        this._saveStorage(cleaned);
        return mockAsyncResponse(cleaned);
      },


      addSubtask: function (taskId, title) {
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

      toggleSubtask: function (taskId, subtaskId, completed) {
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

      deleteSubtask: function (taskId, subtaskId) {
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

      addComment: function (taskId, authorId, text) {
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

      deleteComment: function (taskId, commentId) {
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

      addAttachment: function (taskId, name, sizeStr) {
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

      deleteAttachment: function (taskId, attachmentId) {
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
        list = list.filter(function (t) { return String(t.id) !== String(id); });
        this._saveStorage(list);

        // Universal Cloud & Local Deletion
        if (typeof window.verdeDeleteRecord === 'function') {
          window.verdeDeleteRecord('tasks', id, 'verde_os_tasks');
        } else {
          try {
            var dList = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]');
            if (!Array.isArray(dList)) dList = [];
            if (!dList.includes(id)) {
              dList.push(id);
              localStorage.setItem('verde_deleted_ids', JSON.stringify(dList));
            }
          } catch(e) {}
          if (typeof window.verdeSupabaseDelete === 'function') {
            window.verdeSupabaseDelete('tasks', id);
          }
        }

        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Task Deleted', 'Task was removed', { type: 'task', soundType: 'warning', url: '/app/tasks/index.html' });
        }
        if (window.VerdeServices && window.VerdeServices.Audit) {
          window.VerdeServices.Audit.recordActivity({
            module: 'tasks',
            action: 'task_delete',
            title: 'Task Deleted',
            description: 'Deleted task #' + id,
            targetId: id,
            targetName: 'Task #' + id
          });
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
          return [];
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },
      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
      },
      getInvoices: function () {
        var list = this._getStorage().filter(function (i) { return !i.isDeleted; });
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
          return [];
        }
        try { return JSON.parse(raw); } catch (e) { return []; }
      },
      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
        try {
          window.dispatchEvent(new CustomEvent('verde:meetings-updated', { detail: list }));
        } catch (e) { }
      },
      getMeetings: function () {
        var list = this._getStorage().filter(function (m) { return !m.isDeleted; });
        return mockAsyncResponse(list);
      },
      createMeeting: function (data) {
        var list = this._getStorage();
        var now = new Date().toISOString();
        var currentUserName = getCurrentUserName();
        var newMtg = {
          id: data.id || ('MTG-' + Math.floor(1000 + Math.random() * 9000)),
          client: data.client || 'Internal',
          title: data.title || data.purpose || 'Meeting',
          purpose: data.purpose || data.title || 'Meeting',
          date: data.date || now.split('T')[0],
          time: data.time || '10:00 AM',
          duration: data.duration || '30 min',
          owner: data.owner || currentUserName || 'Shahim',
          notes: data.notes || '',
          status: data.status || 'Scheduled',
          leadId: data.leadId || null,
          clientId: data.clientId || null,
          partnerId: data.partnerId || null,
          targetType: data.targetType || (data.partnerId ? 'partner' : (data.clientId ? 'client' : (data.leadId ? 'lead' : 'other'))),
          createdAt: now,
          updatedAt: now,
          lastModifiedBy: currentUserName,
          lastModifiedTimestamp: Date.now()
        };
        list.unshift(newMtg);
        this._saveStorage(list);
        if (typeof window.verdeSupabaseUpsert === 'function') {
          window.verdeSupabaseUpsert('meetings', newMtg).catch(function () { });
        }
        if (window.VerdeServices.Notifications) {
          window.VerdeServices.Notifications.addNotification('Meeting Scheduled', newMtg.title + ' on ' + newMtg.date + ' at ' + (newMtg.time || '10:00 AM'), { type: 'meeting', soundType: 'chime', url: '/app/dashboard/index.html' });
        }
        return mockAsyncResponse(newMtg);
      },
      updateMeeting: function (id, data) {
        var list = this._getStorage();
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) {
            for (var k in data) {
              if (data.hasOwnProperty(k)) list[i][k] = data[k];
            }
            list[i].updatedAt = new Date().toISOString();
            list[i].lastModifiedTimestamp = Date.now();
            list[i].lastModifiedBy = getCurrentUserName();
            this._saveStorage(list);
            if (typeof window.verdeSupabaseUpsert === 'function') {
              window.verdeSupabaseUpsert('meetings', list[i]).catch(function () { });
            }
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
            list[i].updatedAt = new Date().toISOString();
            list[i].lastModifiedTimestamp = Date.now();
            list[i].lastModifiedBy = getCurrentUserName();
            this._saveStorage(list);
            if (typeof window.verdeSupabaseDelete === 'function') {
              window.verdeSupabaseDelete('meetings', id).catch(function () { });
            }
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
          return [];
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
              wsList.forEach(function (w) {
                if (!w) return;
                var wId = w.employeeId || w.id;
                var wName = (w.employeeName || w.name || '').replace(' Workspace', '').trim();
                var wEmail = (w.userId || w.email || '').toLowerCase().trim();
                if (!wName) return;
                var exists = list.some(function (e) {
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
          } catch (e) { }
        }
        return list;
      },
      _saveStorage: function (list) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
      },
      getMembers: function () {
        return mockAsyncResponse(this._getStorage().filter(function (m) { return !m.isDeleted; }));
      },
      inviteMember: function (email, role) {
        var list = this._getStorage();
        var newMem = {
          id: 'EMP-' + Math.floor(1000 + Math.random() * 9000),
          name: email.split('@')[0],
          email: email,
          role: role || 'Employee',
          department: 'General',
          initials: email.substring(0, 2).toUpperCase(),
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
        return new Promise(function (resolve) {
          // Gather data to generate insights
          var p1 = window.VerdeServices.Tasks ? window.VerdeServices.Tasks.getTasks() : Promise.resolve([]);
          var p2 = window.VerdeServices.Projects ? window.VerdeServices.Projects.getProjects() : Promise.resolve([]);
          var p3 = window.VerdeServices.Crm ? window.VerdeServices.Crm.getClients() : Promise.resolve([]);
          var p4 = window.VerdeServices.Finance ? window.VerdeServices.Finance.getInvoices() : Promise.resolve([]);

          Promise.all([p1, p2, p3, p4]).then(function (results) {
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
            var newClients = clients.filter(c => c.createdAt && new Date(c.createdAt) > new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)).length;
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
          }).catch(function () {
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
    },

    // 12. AUDIT, LOGINS & MEMBER PROGRESS INTELLIGENCE SERVICE (ADMIN PANEL)
    Audit: {
      LOGINS_KEY: 'verde_admin_logins',
      ACTIVITIES_KEY: 'verde_admin_activities',

      _getDeviceDetails: function () {
        var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
        var os = 'Windows 11';
        if (ua.indexOf('Win') !== -1) os = 'Windows 11';
        else if (ua.indexOf('Mac') !== -1) os = 'macOS Sonoma';
        else if (ua.indexOf('Android') !== -1) os = 'Android 14';
        else if (ua.indexOf('iPhone') !== -1) os = 'iOS 18';
        else if (ua.indexOf('iPad') !== -1) os = 'iPadOS 18';
        else if (ua.indexOf('Linux') !== -1) os = 'Linux';

        var browser = 'Chrome 129';
        if (ua.indexOf('Edg') !== -1) browser = 'Edge 128';
        else if (ua.indexOf('Chrome') !== -1) browser = 'Chrome 129';
        else if (ua.indexOf('Safari') !== -1 && ua.indexOf('Chrome') === -1) browser = 'Safari 18';
        else if (ua.indexOf('Firefox') !== -1) browser = 'Firefox 130';

        var isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
        return {
          os: os,
          browser: browser,
          deviceStr: browser + (isMobile ? ' Mobile' : '') + ' · ' + os,
          isMobile: isMobile
        };
      },

      _getCurrentActor: function () {
        var u = null;
        try {
          if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
            u = window.VERDE_SESSION.getUser();
          }
          if (!u) {
            var raw = localStorage.getItem('verde_session');
            if (raw) u = JSON.parse(raw);
          }
        } catch (e) { }
        if (u) {
          return {
            id: u.id || u.userId || 'EMP-001',
            name: u.name || 'Shahim KP',
            email: u.email || 'shahim091@gmail.com',
            role: u.role || 'SuperAdmin',
            department: u.department || 'Executive',
            initials: u.initials || (u.name ? u.name.substring(0, 2).toUpperCase() : 'SK'),
            avatarBg: u.avatarBg || 'var(--primary)'
          };
        }
        return {
          id: 'EMP-001',
          name: 'Shahim KP',
          email: 'shahim091@gmail.com',
          role: 'Managing Director',
          department: 'Executive',
          initials: 'SK',
          avatarBg: 'var(--primary)'
        };
      },

      _getLoginsStorage: function () {
        var raw = localStorage.getItem(this.LOGINS_KEY);
        var list = [];
        if (raw) {
          try { list = JSON.parse(raw); } catch (e) { list = []; }
        }
        if (!Array.isArray(list)) list = [];

        // STRICT PURGE: Filter out all test subjects / mock seeds (Ashwin, Musthafa, Aysha, Rahul Nair, etc.)
        var TEST_SUBJECT_IDS = ['SES-1092', 'SES-1091', 'SES-1090', 'SES-1089', 'SES-1088', 'SES-1087', 'SES-1086', 'SES-1085', 'SES-1084'];
        var TEST_USER_IDS = ['EMP-1002', 'EMP-1003', 'EMP-1004', 'EMP-1005'];
        var TEST_NAMES = ['ashwin', 'musthafa', 'aysha', 'rahul nair'];

        var cleaned = list.filter(function (item) {
          if (!item) return false;
          if (TEST_SUBJECT_IDS.indexOf(item.id) !== -1) return false;
          if (TEST_USER_IDS.indexOf(item.userId) !== -1) return false;
          var uName = (item.userName || '').toLowerCase().trim();
          if (TEST_NAMES.indexOf(uName) !== -1) return false;
          if (item.email && (item.email.indexOf('ashwin@') !== -1 || item.email.indexOf('musthafa@') !== -1 || item.email.indexOf('aysha@') !== -1 || item.email.indexOf('rahul@') !== -1)) return false;
          return true;
        });

        // AUTO-CLOSE stale sessions from previous days
        var now = new Date();
        var y = now.getFullYear();
        var m = now.getMonth();
        var d = now.getDate();
        var staleClosed = false;

        cleaned.forEach(function (l) {
          if (l.status === 'Active Session' && l.loginTime) {
            var sDate = new Date(l.loginTime);
            var isFromToday = sDate.getFullYear() === y && sDate.getMonth() === m && sDate.getDate() === d;
            if (!isFromToday) {
              l.status = 'Ended Normally';
              l.logoutTime = l.logoutTime || new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate(), 17, 0, 0).toISOString();
              l.duration = 'Auto-closed';
              staleClosed = true;
            }
          }
        });

        // Ensure currently active authenticated session is present FOR TODAY
        var current = this._getCurrentActor();
        var hasActive = cleaned.some(function (l) {
          if (l.status !== 'Active Session' || !l.loginTime) return false;
          var sDate = new Date(l.loginTime);
          var isFromToday = sDate.getFullYear() === y && sDate.getMonth() === m && sDate.getDate() === d;
          return isFromToday && (l.userId === current.id || (l.email && l.email.toLowerCase() === current.email.toLowerCase()));
        });

        if (!hasActive && current && current.id) {
          var dev = this._getDeviceDetails();
          var liveSession = {
            id: 'SES-LIVE-' + (Date.now().toString(36).toUpperCase()),
            userId: current.id,
            userName: current.name,
            email: current.email,
            role: current.role,
            department: current.department,
            initials: current.initials,
            avatarBg: current.avatarBg,
            loginTime: new Date().toISOString(),
            logoutTime: null,
            status: 'Active Session',
            device: dev.deviceStr,
            ip: '122.172.84.19',
            location: 'Calicut, Kerala, IN',
            loginMethod: current.email && current.email.indexOf('google') !== -1 ? 'Google SSO' : 'Direct Portal',
            duration: 'Active now'
          };
          cleaned.unshift(liveSession);
        }

        if (cleaned.length !== list.length || staleClosed || (!raw && cleaned.length > 0)) {
          this._saveLoginsStorage(cleaned);
        }
        return cleaned;
      },

      _saveLoginsStorage: function (list) {
        localStorage.setItem(this.LOGINS_KEY, JSON.stringify(list));
        try {
          window.dispatchEvent(new CustomEvent('verde:admin-updated', { detail: { type: 'logins', data: list } }));
        } catch (e) { }
        if (window.verdeFirestore) {
          list.slice(0, 50).forEach(function (item) {
            if (item && item.id) {
              window.verdeFirestore.collection('admin_logins').doc(item.id).set(item).catch(function () { });
            }
          });
        }
      },

      _generateSeedLogins: function () {
        return [];
      },

      _getActivitiesStorage: function () {
        var raw = localStorage.getItem(this.ACTIVITIES_KEY);
        var list = [];
        if (raw) {
          try { list = JSON.parse(raw); } catch (e) { list = []; }
        }
        if (!Array.isArray(list)) list = [];

        // STRICT PURGE: Filter out mock seed activities (ACT-901 to ACT-910, etc.)
        var TEST_ACT_IDS = ['ACT-901', 'ACT-902', 'ACT-903', 'ACT-904', 'ACT-905', 'ACT-906', 'ACT-907', 'ACT-908', 'ACT-909', 'ACT-910'];
        var TEST_NAMES = ['ashwin', 'musthafa', 'aysha', 'rahul nair'];

        var cleaned = list.filter(function (item) {
          if (!item) return false;
          if (TEST_ACT_IDS.indexOf(item.id) !== -1) return false;
          var actName = (item.actor && item.actor.name ? item.actor.name : '').toLowerCase().trim();
          if (TEST_NAMES.indexOf(actName) !== -1) return false;
          if (item.actor && item.actor.email && (item.actor.email.indexOf('ashwin@') !== -1 || item.actor.email.indexOf('musthafa@') !== -1 || item.actor.email.indexOf('aysha@') !== -1 || item.actor.email.indexOf('rahul@') !== -1)) return false;
          return true;
        });

        if (cleaned.length !== list.length) {
          this._saveActivitiesStorage(cleaned);
        }
        return cleaned;
      },

      _saveActivitiesStorage: function (list) {
        localStorage.setItem(this.ACTIVITIES_KEY, JSON.stringify(list));
        try {
          window.dispatchEvent(new CustomEvent('verde:admin-updated', { detail: { type: 'activities', data: list } }));
        } catch (e) { }
        if (window.verdeFirestore) {
          list.slice(0, 60).forEach(function (act) {
            if (act && act.id) {
              window.verdeFirestore.collection('admin_activities').doc(act.id).set(act).catch(function () { });
            }
          });
        }
      },

      _generateSeedActivities: function () {
        return [];
      },

      _firestoreLoginsListenerAttached: false,
      _initFirestoreLoginsSync: function () {
        var self = this;
        if (self._firestoreLoginsListenerAttached || !window.verdeFirestore || window.verdeFirestoreQuotaExceeded) return;
        self._firestoreLoginsListenerAttached = true;
        try {
          window.verdeFirestore.collection('admin_logins').limit(60).onSnapshot(function (snapshot) {
            if (!snapshot || snapshot.empty) return;
            var remoteLogins = [];
            snapshot.forEach(function (doc) {
              var d = doc.data();
              if (d && d.id) remoteLogins.push(d);
            });
            if (remoteLogins.length > 0) {
              var local = self._getLoginsStorage();
              var map = {};
              var TEST_NAMES = ['ashwin', 'musthafa', 'aysha', 'rahul nair'];
              remoteLogins = remoteLogins.filter(function (r) {
                var rn = (r.userName || '').toLowerCase().trim();
                return TEST_NAMES.indexOf(rn) === -1;
              });
              local.forEach(function (l) { map[l.id] = l; });
              var hasNew = false;
              remoteLogins.forEach(function (r) {
                if (!map[r.id] || JSON.stringify(map[r.id]) !== JSON.stringify(r)) {
                  map[r.id] = r;
                  hasNew = true;
                }
              });
              if (hasNew) {
                var merged = Object.values(map).sort(function (a, b) {
                  return new Date(b.loginTime || 0) - new Date(a.loginTime || 0);
                });
                self._saveLoginsStorage(merged);
              }
            }
          }, function (err) {
            console.warn('[Audit] Firestore admin_logins onSnapshot error:', err);
          });
        } catch (e) { }
      },

      getLogins: function () {
        this._initFirestoreLoginsSync();
        return mockAsyncResponse(this._getLoginsStorage());
      },

      recordLogin: function (user, meta) {
        meta = meta || {};
        var list = this._getLoginsStorage();
        var dev = this._getDeviceDetails();
        var u = user || this._getCurrentActor();

        var sessionPayload = {
          id: 'SES-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900),
          userId: u.id || u.employeeId || u.userId || 'USR-001',
          userName: u.name || u.employeeName || 'Member',
          email: u.email || '',
          role: u.role || 'Member',
          department: u.department || 'General',
          initials: u.initials || (u.name ? u.name.substring(0, 2).toUpperCase() : 'ME'),
          avatarBg: u.avatarBg || 'var(--primary)',
          loginTime: new Date().toISOString(),
          logoutTime: null,
          status: 'Active Session',
          device: meta.device || dev.deviceStr,
          ip: meta.ip || '122.172.84.19',
          location: meta.location || 'Calicut, Kerala, IN',
          loginMethod: meta.method || (u.email && u.email.includes('google') ? 'Google SSO' : 'Workspace Portal'),
          duration: 'Active now'
        };

        list.unshift(sessionPayload);
        if (list.length > 200) list = list.slice(0, 200);
        this._saveLoginsStorage(list);

        this.recordActivity({
          actor: u,
          module: 'auth',
          action: 'user_login',
          title: 'Member Signed In',
          description: sessionPayload.userName + ' authenticated successfully from ' + sessionPayload.device,
          targetId: sessionPayload.id,
          targetName: sessionPayload.userName,
          ip: sessionPayload.ip,
          device: sessionPayload.device
        });

        return mockAsyncResponse(sessionPayload);
      },

      revokeSession: function (sessionId, userId) {
        var list = this._getLoginsStorage();
        var revokedItem = null;
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === sessionId) {
            list[i].status = 'Revoked by Admin';
            list[i].logoutTime = new Date().toISOString();
            list[i].duration = 'Revoked';
            revokedItem = list[i];
            break;
          }
        }
        this._saveLoginsStorage(list);

        this.recordActivity({
          module: 'system',
          action: 'session_revoke',
          title: 'Session Revoked',
          description: 'Administrator revoked session #' + sessionId + (revokedItem ? (' for ' + revokedItem.userName) : ''),
          targetId: sessionId,
          targetName: revokedItem ? revokedItem.userName : 'Session'
        });

        return mockAsyncResponse({ success: true });
      },

      toggleLoginAccess: function (targetUserId, canLoginState) {
        var state = canLoginState === true || canLoginState === 'Yes' ? 'Yes' : 'No';
        var wsRaw = localStorage.getItem('verde_emp_workspaces');
        var targetEmail = '';
        var targetName = '';
        if (wsRaw) {
          try {
            var wsList = JSON.parse(wsRaw);
            if (Array.isArray(wsList)) {
              wsList.forEach(function (w) {
                if (w.id === targetUserId || w.employeeId === targetUserId || w.userId === targetUserId || (w.email && w.email.toLowerCase() === String(targetUserId).toLowerCase())) {
                  w.canLogin = state;
                  targetEmail = w.userId || w.email;
                  targetName = w.employeeName || w.name;
                }
              });
              localStorage.setItem('verde_emp_workspaces', JSON.stringify(wsList));
              if (window.verdeFirestore) {
                window.verdeFirestore.collection('settings').doc('emp_workspaces').set({ _data: wsList }).catch(function () { });
              }
            }
          } catch (e) { }
        }

        this.recordActivity({
          module: 'system',
          action: 'login_access_toggle',
          title: 'Login Permission Toggled',
          description: 'Login access ' + (state === 'Yes' ? 'enabled' : 'disabled') + ' for ' + (targetName || targetEmail || targetUserId),
          targetId: targetUserId,
          targetName: targetName || targetUserId
        });

        try {
          window.dispatchEvent(new CustomEvent('verde:admin-updated', { detail: { type: 'workspace_permissions' } }));
        } catch (e) { }

        return mockAsyncResponse({ success: true, canLogin: state });
      },

      getActivities: function (filter) {
        var list = this._getActivitiesStorage();
        if (filter) {
          if (filter.member && filter.member !== 'All') {
            list = list.filter(function (a) {
              return a.actor && (a.actor.id === filter.member || a.actor.email === filter.member || a.actor.name === filter.member);
            });
          }
          if (filter.module && filter.module !== 'All') {
            list = list.filter(function (a) {
              return a.module && a.module.toLowerCase() === filter.module.toLowerCase();
            });
          }
          if (filter.search) {
            var q = filter.search.toLowerCase();
            list = list.filter(function (a) {
              return (a.title && a.title.toLowerCase().indexOf(q) !== -1) ||
                (a.description && a.description.toLowerCase().indexOf(q) !== -1) ||
                (a.targetName && a.targetName.toLowerCase().indexOf(q) !== -1) ||
                (a.actor && a.actor.name && a.actor.name.toLowerCase().indexOf(q) !== -1);
            });
          }
        }
        return mockAsyncResponse(list);
      },

      recordActivity: function (actionData) {
        if (!actionData) return mockAsyncResponse(null);
        var list = this._getActivitiesStorage();
        var dev = this._getDeviceDetails();
        var actor = actionData.actor || this._getCurrentActor();

        var newAct = {
          id: actionData.id || ('ACT-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(100 + Math.random() * 900)),
          actor: {
            id: actor.id || 'USR-001',
            name: actor.name || 'Shahim KP',
            email: actor.email || '',
            role: actor.role || 'Member',
            initials: actor.initials || (actor.name ? actor.name.substring(0, 2).toUpperCase() : 'ME'),
            avatarBg: actor.avatarBg || 'var(--primary)'
          },
          module: actionData.module || 'system',
          action: actionData.action || 'system_event',
          title: actionData.title || 'System Action',
          description: actionData.description || 'Activity recorded in workspace',
          targetId: actionData.targetId || null,
          targetName: actionData.targetName || '',
          timestamp: actionData.timestamp || new Date().toISOString(),
          ip: actionData.ip || '122.172.84.19',
          device: actionData.device || dev.deviceStr
        };

        list.unshift(newAct);
        if (list.length > 500) list = list.slice(0, 500);
        this._saveActivitiesStorage(list);

        return mockAsyncResponse(newAct);
      },

      clearActivities: function () {
        this._saveActivitiesStorage([]);
        return mockAsyncResponse({ success: true });
      },

      getMemberProgress: function () {
        var self = this;
        var pMembers = (window.VerdeServices && window.VerdeServices.Identity && typeof window.VerdeServices.Identity.resolveUsers === 'function')
          ? window.VerdeServices.Identity.resolveUsers()
          : Promise.resolve([]);

        return pMembers.then(function (users) {
          // 1. Load real team employees from storage
          var rawEmps = localStorage.getItem('verde_os_team_employees');
          var empList = [];
          if (rawEmps) {
            try { empList = JSON.parse(rawEmps); } catch (e) { empList = []; }
          }
          if (!Array.isArray(empList)) empList = [];

          var rawWs = localStorage.getItem('verde_emp_workspaces');
          var wsList = [];
          if (rawWs) {
            try { wsList = JSON.parse(rawWs); } catch (e) { wsList = []; }
          }
          if (!Array.isArray(wsList)) wsList = [];

          // Merge employees into a unified map
          var userMap = {};
          empList.forEach(function (e) {
            if (e && e.id) userMap[e.id] = Object.assign({}, e);
          });

          wsList.forEach(function (w) {
            if (!w) return;
            var wId = w.employeeId || w.id;
            if (wId && !userMap[wId]) {
              var wName = (w.employeeName || w.name || '').replace(' Workspace', '').trim();
              if (wName) {
                userMap[wId] = {
                  id: wId,
                  name: wName,
                  email: w.userId || w.email || '',
                  role: w.role || 'Member',
                  department: w.department || 'General',
                  initials: (wName.substring(0, 2)).toUpperCase(),
                  avatarBg: 'var(--primary)'
                };
              }
            }
          });

          // Foundational real team members
          var foundationalEmps = [
            { id: 'EMP-001', name: 'Shahim KP', email: 'shahim091@gmail.com', role: 'Managing Director', department: 'Executive', initials: 'SK', avatarBg: 'var(--primary)' },
            { id: 'EMP-002', name: 'Rahan Kv', email: 'muhammedrahankv@gmail.com', role: 'Co-Founder', department: 'Marketing', initials: 'RK', avatarBg: 'var(--primary)' },
            { id: 'EMP-003', name: 'Midhul Binsal', email: 'midhul2430@gmail.com', role: 'Co-Founder', department: 'Engineering', initials: 'MB', avatarBg: 'var(--primary)' },
            { id: 'EMP-004', name: 'Aiswarya Anil', email: 'aiswaryaanilk@gmail.com', role: 'Intern', department: 'Marketing', initials: 'AA', avatarBg: 'var(--primary)' }
          ];

          foundationalEmps.forEach(function (fe) {
            var exists = Object.values(userMap).some(function (u) {
              return u.id === fe.id || (u.email && u.email.toLowerCase() === fe.email.toLowerCase());
            });
            if (!exists) {
              userMap[fe.id] = fe;
            }
          });

          // STRICT PURGE: Remove any test subjects (Ashwin, Musthafa, Aysha, Rahul Nair, etc.)
          var TEST_USER_IDS = ['EMP-1002', 'EMP-1003', 'EMP-1004', 'EMP-1005'];
          var TEST_NAMES = ['ashwin', 'musthafa', 'aysha', 'rahul nair'];

          var realUsers = Object.values(userMap).filter(function (u) {
            if (!u || !u.id) return false;
            if (TEST_USER_IDS.indexOf(u.id) !== -1) return false;
            var n = (u.name || '').toLowerCase().trim();
            if (TEST_NAMES.indexOf(n) !== -1) return false;
            if (u.email && (u.email.indexOf('ashwin@') !== -1 || u.email.indexOf('musthafa@') !== -1 || u.email.indexOf('aysha@') !== -1 || u.email.indexOf('rahul@') !== -1)) return false;
            return true;
          });

          if (realUsers.length === 0) {
            realUsers = foundationalEmps;
          }

          var tasksRaw = localStorage.getItem('verde_os_tasks');
          var allTasks = [];
          if (tasksRaw) {
            try { allTasks = JSON.parse(tasksRaw); } catch (e) { allTasks = []; }
          }
          if (!Array.isArray(allTasks)) allTasks = [];

          var projsRaw = localStorage.getItem('verde_os_projects');
          var allProjs = [];
          if (projsRaw) {
            try { allProjs = JSON.parse(projsRaw); } catch (e) { allProjs = []; }
          }
          if (!Array.isArray(allProjs)) allProjs = [];

          var logins = self._getLoginsStorage();
          var activities = self._getActivitiesStorage();
          var currentActor = self._getCurrentActor();

          // 2. Load today's attendance records
          var rawAtt = localStorage.getItem('verde_os_team_attendance');
          var allAttendance = [];
          if (rawAtt) {
            try { allAttendance = JSON.parse(rawAtt); } catch (e) { allAttendance = []; }
          }
          if (!Array.isArray(allAttendance)) allAttendance = [];

          var now = new Date();
          var y = now.getFullYear();
          var mo = String(now.getMonth() + 1).padStart(2, '0');
          var da = String(now.getDate()).padStart(2, '0');
          var todayDateStr = y + '-' + mo + '-' + da;

          var wsMap = {};
          wsList.forEach(function (w) {
            if (w.id) wsMap[w.id] = w;
            if (w.employeeId) wsMap[w.employeeId] = w;
            if (w.userId) wsMap[w.userId.toLowerCase()] = w;
            if (w.email) wsMap[w.email.toLowerCase()] = w;
          });

          var progressList = realUsers.map(function (user) {
            var uName = (user.name || '').toLowerCase().trim();
            var uEmail = (user.email || '').toLowerCase().trim();
            var uId = (user.id || user.employeeId || '').trim();
            var uInitials = (user.initials || (user.name ? user.name.substring(0, 2).toUpperCase() : 'ME')).toUpperCase().trim();

            var userTasks = allTasks.filter(function (t) {
              if (!t || t.isDeleted) return false;
              var aName = (t.assignee || '').toLowerCase().trim();
              var aId = (t.assigneeId || '').trim();
              var aInit = (t.assigneeInitials || '').toUpperCase().trim();

              if (!aName && !aId && !aInit) return false;
              if (aId === 'Unassigned' || aName === 'unassigned') return false;

              if (uName && aName.includes(uName)) return true;
              if (uEmail && (aName === uEmail || aId === uEmail)) return true;
              if (uId && aId === uId) return true;
              if (uInitials && (aInit === uInitials || aId === uInitials)) return true;
              return false;
            });

            var totalTasks = userTasks.length;
            var completedTasks = userTasks.filter(function (t) {
              var st = (t.status || '').toLowerCase();
              return st === 'done' || st === 'completed';
            }).length;
            var failedTasks = userTasks.filter(function (t) {
              var st = (t.status || '').toLowerCase();
              return st === 'failed to deliver';
            }).length;
            var inProgressTasks = userTasks.filter(function (t) {
              var st = (t.status || '').toLowerCase();
              return st === 'in progress' || st === 'in_progress' || st === 'review' || st === 'to do';
            }).length;
            var overdueTasks = userTasks.filter(function (t) {
              var st = (t.status || '').toLowerCase();
              if (st === 'done' || st === 'completed' || st === 'archived' || st === 'failed to deliver') return false;
              if (!t.dueDate) return false;
              var due = new Date(t.dueDate);
              return !isNaN(due.getTime()) && due < now;
            }).length;

            var evaluatedTasks = completedTasks + failedTasks;
            var completionRate = evaluatedTasks > 0 ? Math.round((completedTasks / evaluatedTasks) * 100) : (totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 100);
            var efficiencyScore = Math.min(100, Math.max(20, Math.round(completionRate * 0.7 + (failedTasks === 0 && overdueTasks === 0 ? 30 : Math.max(0, 30 - failedTasks * 15 - overdueTasks * 5)))));

            var workloadStatus = 'Optimal';
            var workloadClass = 'status-optimal';
            if (failedTasks > 0) {
              workloadStatus = 'Failed Deliveries (' + failedTasks + ')';
              workloadClass = 'status-danger';
            } else if (overdueTasks > 0) {
              workloadStatus = 'Overdue Alert (' + overdueTasks + ')';
              workloadClass = 'status-overdue';
            } else if (inProgressTasks >= 5) {
              workloadStatus = 'Heavy Workload';
              workloadClass = 'status-heavy';
            } else if (inProgressTasks === 0 && totalTasks === 0) {
              workloadStatus = 'Available';
              workloadClass = 'status-available';
            }

            var userProjects = allProjs.filter(function (p) {
              if (!p || p.isDeleted || p.isArchived) return false;
              if (p.owner && (p.owner.toLowerCase() === uName || p.owner.toLowerCase() === uEmail)) return true;
              if (Array.isArray(p.team)) {
                return p.team.some(function (tm) {
                  var tmStr = String(tm).toLowerCase();
                  return tmStr === uName || tmStr === uEmail || tmStr === uId;
                });
              }
              return userTasks.some(function (t) { return t.projectId === p.id; });
            });

            // 3. User Login Sessions
            var userLogins = logins.filter(function (l) {
              return (l.userId && l.userId === uId) ||
                     (l.email && l.email.toLowerCase() === uEmail) ||
                     (l.userName && l.userName.toLowerCase() === uName);
            });

            // AUTO-CLOSE stale sessions from previous days
            // Any "Active Session" from before today is a stale leftover — close it
            var staleSessionsClosed = false;
            userLogins.forEach(function (l) {
              if (l.status === 'Active Session' && l.loginTime) {
                var sDate = new Date(l.loginTime);
                var isFromToday = sDate.getFullYear() === y && sDate.getMonth() === now.getMonth() && sDate.getDate() === now.getDate();
                if (!isFromToday) {
                  // This session is from a previous day — auto-close it
                  l.status = 'Ended Normally';
                  l.logoutTime = l.logoutTime || new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate(), 17, 0, 0).toISOString();
                  l.duration = 'Auto-closed';
                  staleSessionsClosed = true;
                }
              }
            });
            // Persist the cleanup so stale sessions stay closed
            if (staleSessionsClosed) {
              self._saveLoginsStorage(logins);
            }

            // Sessions on today's calendar date
            var todaySessions = userLogins.filter(function (l) {
              if (!l.loginTime) return false;
              var d = new Date(l.loginTime);
              return d.getFullYear() === y && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
            });

            var latestSessionToday = todaySessions.length > 0 ? todaySessions[0] : null;
            var lastLoginEver = userLogins.length > 0 ? userLogins[0] : null;

            // 4. Attendance Today
            var attendanceToday = allAttendance.find(function (att) {
              if (!att || !att.date) return false;
              if (att.date !== todayDateStr) return false;
              return (att.empId === uId) ||
                     (att.empId === user.employeeId) ||
                     (att.employeeName && att.employeeName.toLowerCase().trim() === uName) ||
                     (att.name && att.name.toLowerCase().trim() === uName);
            });

            var hasCheckedInToday = !!(attendanceToday && attendanceToday.checkIn && attendanceToday.checkIn !== '--' && attendanceToday.status !== 'Absent');

            var currentMinutesNow = now.getHours() * 60 + now.getMinutes();
            var isPast5PM = currentMinutesNow >= (17 * 60 + 30); // 5:30 PM (Office hours 9:30 AM – 5:30 PM)

            // Auto-mark Absent: if someone did not mark attendance between 9:30 AM and 5:30 PM, mark as Absent
            if (isPast5PM && !hasCheckedInToday) {
              if (!attendanceToday) {
                attendanceToday = {
                  id: 'ATT-ABS-' + uId + '-' + todayDateStr.replace(/-/g, ''),
                  empId: uId,
                  employeeName: user.name || uName,
                  date: todayDateStr,
                  checkIn: '--',
                  checkOut: '--',
                  hours: '0h 0m',
                  status: 'Absent'
                };
                allAttendance.push(attendanceToday);
                try {
                  localStorage.setItem('verde_os_team_attendance', JSON.stringify(allAttendance));
                } catch(e) {}
              } else if ((!attendanceToday.checkIn || attendanceToday.checkIn === '--') && attendanceToday.status !== 'Leave') {
                attendanceToday.status = 'Absent';
                attendanceToday.hours = '0h 0m';
              }
            }

            // 5. Active Presence & Current User
            var isCurrentUser = (currentActor && (currentActor.id === uId || (currentActor.email && currentActor.email.toLowerCase() === uEmail)));
            // Only count "Active Session" from TODAY's logins — stale ones are already auto-closed above
            var hasActiveTodaySession = todaySessions.some(function (l) { return l.status === 'Active Session'; });

            // Universal real-time presence check (Firestore cloud heartbeat / broadcast)
            var isPresenceOnline = false;
            if (window.VerdePresence && typeof window.VerdePresence.isUserOnline === 'function') {
              isPresenceOnline = window.VerdePresence.isUserOnline(uId) ||
                                 window.VerdePresence.isUserOnline(user.id) ||
                                 (user.employeeId && window.VerdePresence.isUserOnline(user.employeeId)) ||
                                 (uEmail && window.VerdePresence.isUserOnline(uEmail)) ||
                                 (uName && window.VerdePresence.isUserOnline(uName));
            }

            var isOnline = isCurrentUser || hasActiveTodaySession || isPresenceOnline;

            // 6. Comprehensive "Logged In Today" determination
            // isOnline implies hasLoggedInToday (logical consistency)
            var hasLoggedInToday = (todaySessions.length > 0) || hasCheckedInToday || isCurrentUser || isOnline;

            var loginTimeToday = null;
            var loginTimestampToday = null;
            var loginMethodToday = 'Workspace Auth';
            var deviceToday = '—';
            var ipToday = '—';
            var locationToday = '—';

            if (latestSessionToday) {
              var sDate = new Date(latestSessionToday.loginTime);
              loginTimeToday = sDate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
              loginTimestampToday = latestSessionToday.loginTime;
              loginMethodToday = latestSessionToday.loginMethod || 'Workspace Auth';
              deviceToday = latestSessionToday.device || 'Web Browser';
              ipToday = latestSessionToday.ip || '122.172.84.19';
              locationToday = latestSessionToday.location || 'Calicut, Kerala, IN';
            } else if (hasCheckedInToday) {
              loginTimeToday = attendanceToday.checkIn;
              loginTimestampToday = todayDateStr + ' ' + attendanceToday.checkIn;
              loginMethodToday = 'Attendance Check-in';
              deviceToday = isCurrentUser ? self._getDeviceDetails().deviceStr : 'Office Terminal / Mobile';
              ipToday = '122.172.84.19';
              locationToday = 'Calicut, Kerala, IN';
            } else if (isCurrentUser || isPresenceOnline) {
              loginTimeToday = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
              loginTimestampToday = now.toISOString();
              loginMethodToday = isCurrentUser ? 'Active Direct Session' : 'Cloud Workspace Session';
              deviceToday = isCurrentUser ? self._getDeviceDetails().deviceStr : 'Active Terminal';
              ipToday = '122.172.84.19';
              locationToday = 'Calicut, Kerala, IN';
            }

            var sessionStatusToday = 'Not Logged In Today';
            if (isOnline) {
              sessionStatusToday = 'Active Session';
            } else if (hasLoggedInToday) {
              if (attendanceToday && attendanceToday.checkOut && attendanceToday.checkOut !== '--') {
                sessionStatusToday = 'Checked Out (' + attendanceToday.checkOut + ')';
              } else if (latestSessionToday && latestSessionToday.status) {
                sessionStatusToday = latestSessionToday.status;
              } else {
                sessionStatusToday = 'Ended Normally';
              }
            }

            var todayLoginDetails = {
              hasLoggedIn: hasLoggedInToday,
              time: loginTimeToday,
              timestamp: loginTimestampToday,
              status: sessionStatusToday,
              isOnline: isOnline,
              device: deviceToday,
              ip: ipToday,
              location: locationToday,
              method: loginMethodToday,
              attendance: attendanceToday ? {
                checkIn: attendanceToday.checkIn || '--',
                checkOut: attendanceToday.checkOut || '--',
                status: attendanceToday.status || 'Present',
                hours: attendanceToday.hours || '--'
              } : null
            };

            var userActs = activities.filter(function (a) {
              return a.actor && ((a.actor.id && a.actor.id === uId) || (a.actor.email && a.actor.email.toLowerCase() === uEmail) || (a.actor.name && a.actor.name.toLowerCase() === uName));
            });
            var lastActivity = userActs.length > 0 ? userActs[0] : null;

            var wsInfo = wsMap[uId] || wsMap[uEmail] || {};
            var canLogin = wsInfo.canLogin !== 'No';

            return {
              id: user.id || uId,
              name: user.name || 'Member',
              email: user.email || '',
              role: user.role || 'Member',
              department: user.department || 'General',
              initials: user.initials || uInitials,
              avatarBg: user.avatarBg || 'var(--primary)',
              isOnline: isOnline,
              canLogin: canLogin,
              hasLoggedInToday: hasLoggedInToday,
              loginTimeToday: loginTimeToday,
              todayLogin: todayLoginDetails,
              todayDevice: deviceToday,
              todayIp: ipToday,
              tasks: {
                total: totalTasks,
                completed: completedTasks,
                inProgress: inProgressTasks,
                overdue: overdueTasks,
                failed: failedTasks,
                completionRate: completionRate,
                list: userTasks
              },
              projects: {
                count: userProjects.length,
                list: userProjects
              },
              efficiencyScore: efficiencyScore,
              workloadStatus: workloadStatus,
              workloadClass: workloadClass,
              lastLogin: lastLoginEver,
              lastActivity: lastActivity,
              totalActions: userActs.length
            };
          });

          return progressList;
        });
      },

      getSystemAnalytics: function () {
        var self = this;
        var logins = self._getLoginsStorage();
        var activities = self._getActivitiesStorage();

        return self.getMemberProgress().then(function (members) {
          var now = new Date();
          var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

          var loginsToday = members.filter(function (m) {
            return m.hasLoggedInToday;
          }).length;

          var activeSessions = members.filter(function (m) {
            return m.isOnline;
          }).length;

          var activitiesToday = activities.filter(function (a) {
            return new Date(a.timestamp).getTime() >= todayStart;
          }).length;

          var timeline = [];
          for (var i = 6; i >= 0; i--) {
            var dayDate = new Date(now.getTime() - (i * 86400000));
            var dayKey = dayDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
            var dayShort = dayDate.toLocaleDateString('en-US', { weekday: 'short' });
            var dStart = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate()).getTime();
            var dEnd = dStart + 86400000;

            var dLogins = logins.filter(function (l) {
              var t = new Date(l.loginTime).getTime();
              return t >= dStart && t < dEnd;
            }).length;

            var dActs = activities.filter(function (a) {
              var t = new Date(a.timestamp).getTime();
              return t >= dStart && t < dEnd;
            }).length;

            timeline.push({
              date: dayKey,
              day: dayShort,
              logins: Math.max(dLogins, (i === 0 ? loginsToday : 0)),
              activities: Math.max(dActs, (i === 0 ? activitiesToday : 0))
            });
          }

          var moduleCounts = { tasks: 0, crm: 0, projects: 0, finance: 0, team: 0, system: 0, ai: 0 };
          activities.forEach(function (a) {
            var m = (a.module || 'system').toLowerCase();
            if (m.indexOf('task') !== -1) moduleCounts.tasks++;
            else if (m.indexOf('crm') !== -1 || m.indexOf('lead') !== -1 || m.indexOf('partner') !== -1) moduleCounts.crm++;
            else if (m.indexOf('proj') !== -1) moduleCounts.projects++;
            else if (m.indexOf('fin') !== -1) moduleCounts.finance++;
            else if (m.indexOf('team') !== -1) moduleCounts.team++;
            else if (m.indexOf('ai') !== -1) moduleCounts.ai++;
            else moduleCounts.system++;
          });

          var totalModuleActs = Object.values(moduleCounts).reduce(function (a, b) { return a + b; }, 0);
          if (totalModuleActs === 0) totalModuleActs = 1;

          var hourlyDistribution = new Array(24).fill(0);
          activities.forEach(function (a) {
            var h = new Date(a.timestamp).getHours();
            if (!isNaN(h) && h >= 0 && h < 24) hourlyDistribution[h]++;
          });

          var leaderboard = members.slice().sort(function (a, b) {
            return (b.tasks.completed * 3 + b.totalActions) - (a.tasks.completed * 3 + a.totalActions);
          });

          return {
            totalLogins: logins.length,
            loginsToday: loginsToday,
            activeSessions: activeSessions,
            totalActivities: activities.length,
            activitiesToday: activitiesToday,
            activeMembersToday: members.filter(function (m) { return m.hasLoggedInToday; }).length,
            totalMembers: members.length,
            timeline: timeline,
            moduleBreakdown: moduleCounts,
            totalModuleActs: totalModuleActs,
            hourlyDistribution: hourlyDistribution,
            leaderboard: leaderboard
          };
        });
      }
    }
  };

  // ── TASK SERVICES INITIALIZED ──
})();
