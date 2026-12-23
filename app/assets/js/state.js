/* ==========================================================================
   VERDE OS — GLOBAL REACTION APPLICATION STATE STORE
   Subscribable State Management for REST Integration
   ========================================================================== */

(function () {
  'use strict';

  // ── ZERO-localStorage CLOUD-FIRST IN-MEMORY STORAGE LAYER ──────────────────
  // All ERP business data lives strictly in RAM (hydrated from Supabase/Firestore)
  // so nothing uses slow disk localStorage. Lightweight tab session & UI flags
  // stay in sessionStorage (surviving F5 reloads without touching localStorage).
  window._verdeMemoryStorage = window._verdeMemoryStorage || {};

  var TAB_PERSISTENT_KEYS = {
    verde_session: true,
    verde_device_user: true,
    verde_last_user_email: true,
    verde_theme: true,
    verde_admin_settings: true,
    verde_datas_deleted_ids: true,
    verde_deleted_ids: true,
    verde_sidebar_collapsed: true,
    verde_sound_enabled: true,
    verde_proj_view_mode: true,
    verde_push_banner_v194_dismissed: true,
    verde_push_endpoint: true
  };

  if (typeof Storage !== 'undefined' && Storage.prototype && !window.__verdeNoLocalStorageInstalled) {
    window.__verdeNoLocalStorageInstalled = true;
    var nativeGetItem = Storage.prototype.getItem;
    var nativeSetItem = Storage.prototype.setItem;
    var nativeRemoveItem = Storage.prototype.removeItem;
    var nativeClear = Storage.prototype.clear;
    var nativeKey = Storage.prototype.key;

    // Purge any stale data left in browser localStorage from older versions
    try {
      var nativeLen = window.localStorage.length;
      if (nativeLen > 0) {
        Object.keys(TAB_PERSISTENT_KEYS).forEach(function (tk) {
          try {
            var oldVal = nativeGetItem.call(window.localStorage, tk);
            if (oldVal !== null && nativeGetItem.call(window.sessionStorage, tk) === null) {
              nativeSetItem.call(window.sessionStorage, tk, oldVal);
            }
          } catch (e2) {}
        });
        nativeClear.call(window.localStorage);
      }
    } catch (e) {}

    Storage.prototype.getItem = function (key) {
      if (this === window.localStorage) {
        var k = String(key);
        if (Object.prototype.hasOwnProperty.call(window._verdeMemoryStorage, k)) {
          return window._verdeMemoryStorage[k];
        }
        if (TAB_PERSISTENT_KEYS[k]) {
          try {
            var sv = nativeGetItem.call(window.sessionStorage, k);
            if (sv !== null) window._verdeMemoryStorage[k] = sv;
            return sv;
          } catch (e) {}
        }
        return null;
      }
      return nativeGetItem.apply(this, arguments);
    };

    Storage.prototype.setItem = function (key, value) {
      if (this === window.localStorage) {
        var k = String(key);
        var val = String(value);
        window._verdeMemoryStorage[k] = val;
        if (TAB_PERSISTENT_KEYS[k]) {
          try { nativeSetItem.call(window.sessionStorage, k, val); } catch (e) {}
        }
        return;
      }
      return nativeSetItem.apply(this, arguments);
    };

    Storage.prototype.removeItem = function (key) {
      if (this === window.localStorage) {
        var k = String(key);
        delete window._verdeMemoryStorage[k];
        if (TAB_PERSISTENT_KEYS[k]) {
          try { nativeRemoveItem.call(window.sessionStorage, k); } catch (e) {}
        }
        return;
      }
      return nativeRemoveItem.apply(this, arguments);
    };

    Storage.prototype.clear = function () {
      if (this === window.localStorage) {
        window._verdeMemoryStorage = {};
        try { nativeClear.call(window.localStorage); } catch (e) {}
        return;
      }
      return nativeClear.apply(this, arguments);
    };

    Storage.prototype.key = function (index) {
      if (this === window.localStorage) {
        var keys = Object.keys(window._verdeMemoryStorage);
        return keys[index] !== undefined ? keys[index] : null;
      }
      return nativeKey.apply(this, arguments);
    };
  }

  var state = {
    user: null,
    token: null,
    isAuthenticated: false,
    workspace: {
      id: 'WS-VERDE',
      name: 'VERDE LABS',
      plan: 'Enterprise',
      timezone: 'UTC-08:00 (Pacific Time)',
      currency: 'USD ($)'
    },
    theme: 'light',
    sidebarCollapsed: false,
    notifications: [],
    unreadNotificationCount: 0,
    permissions: []
  };

  var listeners = {};

  window.VerdeState = {
    init: function () {
      if (window.VerdeMockData) {
        state.user = window.VerdeMockData.user;
        state.token = 'mock-jwt-token-verde-labs';
        state.isAuthenticated = true;
        state.notifications = window.VerdeMockData.notifications || [];
        state.unreadNotificationCount = state.notifications.filter(function (n) { return !n.read; }).length;
      }
      this.notify('*', state);
    },

    get: function (key) {
      if (!key) return state;
      return state[key];
    },

    set: function (key, value) {
      state[key] = value;
      this.notify(key, value);
      this.notify('*', state);
    },

    subscribe: function (key, callback) {
      if (typeof callback !== 'function') return;
      if (!listeners[key]) listeners[key] = [];
      listeners[key].push(callback);
    },

    notify: function (key, value) {
      if (listeners[key]) {
        listeners[key].forEach(function (cb) {
          try { cb(value); } catch (e) { console.error('State subscriber error:', e); }
        });
      }
    },

    toggleSidebar: function () {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      this.notify('sidebarCollapsed', state.sidebarCollapsed);
      this.notify('*', state);
    }
  };

})();
