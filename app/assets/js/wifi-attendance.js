/* ==========================================================================
   VERDE OS — SMART WIFI & NETWORK-BASED ATTENDANCE ENGINE
   Automatically detects office network / WiFi IP, marks Present vs Remote,
   and synchronizes live across all employee workspaces & Firestore/Supabase.
   ========================================================================== */

(function () {
  'use strict';

  var STORAGE_KEY_CONFIG = 'verde_wifi_attendance_config';
  var STORAGE_KEY_ATTENDANCE = 'verde_os_team_attendance';
  var FIRESTORE_DOC_PATH = 'settings/wifi_attendance';

  // Default configuration (preloaded with Verde Studios office network IPs)
  // NOTE: ISP assigns dynamic public IPs from multiple subnets (223.181.x.x, 223.185.x.x, etc.)
  // We use broad wildcard patterns and bitwise CIDR to handle ISP-level dynamic IP rotations.
  var DEFAULT_CONFIG = {
    enabled: true,
    autoCheckIn: true,
    wifiSsid: 'Verde Studios Office WiFi',
    officeName: 'Verde Studios Main HQ',
    activeOfficeIp: '106.219.183.194', // Current active office beacon public IP (2026-11-25)
    allowedIps: [
      '106.219.183.194',   // Current office WiFi public IP (2026-11-25)
      '223.185.25.0',      // Previous office WiFi public IP (2026-11-24)
      '89.116.218.6',      // Previous office WiFi public IP (2026-10-13)
      '223.181.14.140',    // Previous office WiFi public IP (2026-10-11)
      '223.185.24.112',    // Previous office WiFi public IP (2026-10-10)
      '106.219.176.0/20',  // Bharti Airtel Telemedia Broadband pool (106.219.176.0 - 106.219.191.255)
      '106.219.*',         // Bharti Airtel Telemedia dynamic subnet
      '106.219.0.0/16',    // Bharti Airtel Telemedia /16 block
      '106.216.0.0/13',    // Bharti Airtel Telemedia regional block (106.216.0.0 - 106.223.255.255)
      '106.215.0.0/16',    // Bharti Airtel DSL / Telemedia block
      '89.116.*',          // ISP dynamic range - previous provider subnet
      '89.116.0.0/16',     // Previous ISP block (full /16)
      '223.181.*',         // ISP dynamic range - Airtel broad subnet 1
      '223.185.*',         // ISP dynamic range - Airtel broad subnet 2
      '223.180.*',         // ISP dynamic range - Airtel broad subnet 3
      '223.182.*',         // ISP dynamic range - Airtel broad subnet 4
      '223.183.*',         // ISP dynamic range - Airtel broad subnet 5
      '223.184.*',         // ISP dynamic range - Airtel broad subnet 6
      '223.186.*',         // ISP dynamic range - Airtel broad subnet 7
      '223.187.*',         // ISP dynamic range - Airtel broad subnet 8
      '223.176.0.0/12',    // Full Bharti Airtel ISP block (223.176.0.0 - 223.191.255.255)
      '122.160.0.0/11',    // Bharti Airtel Broadband India pool (122.160.0.0 - 122.191.255.255)
      '223.181.0.0/16',
      '223.185.0.0/16'
    ],
    autoCheckoutTime: '18:00',
    officeStartTime: '10:00',
    officeEndTime: '18:00',
    earlySnapMins: 5,
    absentGraceMins: 60,
    autoCheckoutOnCloseEnabled: true,
    offlineGraceMins: 15,
    idleGraceMins: 30,
    onsiteExemptEnabled: true,
    treatRemoteAsAbsent: true,
    superAdminOnlyWifi: true
  };

  var cachedIp = null;
  var cachedIpTimestamp = 0;
  var CACHE_TTL = 3 * 60 * 1000; // 3 minutes cache for IP detection

  var _isInitialized = false;
  var _cloudListenerAttached = false;
  var _detectIpPromise = null;
  var _lastIpAttemptTs = 0;
  var _upgradeInFlight = null;
  var _lastUpgradeAttemptTs = 0;

  function fetchWithTimeout(url, options, timeoutMs) {
    var opts = Object.assign({}, options || {});
    if (typeof AbortController === 'undefined') {
      return fetch(url, opts);
    }
    var controller = new AbortController();
    opts.signal = controller.signal;
    var timer = setTimeout(function () {
      try { controller.abort(); } catch (e) {}
    }, timeoutMs || 2500);
    return fetch(url, opts).then(function (res) {
      clearTimeout(timer);
      return res;
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function hasActiveSession() {
    try {
      var p = (window.location && window.location.pathname) ? window.location.pathname : '';
      if (p.indexOf('/auth/') !== -1) return false;
      var raw = localStorage.getItem('verde_session');
      if (!raw) return false;
      var parsed = JSON.parse(raw);
      return !!(parsed && (parsed.email || parsed.userId || parsed.id || parsed.employeeId));
    } catch (e) {
      return false;
    }
  }

  function configFingerprint(cfg) {
    if (!cfg) return '';
    return JSON.stringify({
      enabled: !!cfg.enabled,
      autoCheckIn: !!cfg.autoCheckIn,
      wifiSsid: cfg.wifiSsid || '',
      officeName: cfg.officeName || '',
      activeOfficeIp: cfg.activeOfficeIp || '',
      autoCheckoutTime: cfg.autoCheckoutTime || '18:00',
      officeStartTime: cfg.officeStartTime || '10:00',
      officeEndTime: cfg.officeEndTime || '18:00',
      earlySnapMins: Number(cfg.earlySnapMins != null ? cfg.earlySnapMins : 5),
      absentGraceMins: Number(cfg.absentGraceMins != null ? cfg.absentGraceMins : 60),
      autoCheckoutOnCloseEnabled: cfg.autoCheckoutOnCloseEnabled !== false,
      offlineGraceMins: Number(cfg.offlineGraceMins != null ? cfg.offlineGraceMins : 15),
      idleGraceMins: Number(cfg.idleGraceMins != null ? cfg.idleGraceMins : 30),
      onsiteExemptEnabled: cfg.onsiteExemptEnabled !== false,
      treatRemoteAsAbsent: cfg.treatRemoteAsAbsent !== false,
      superAdminOnlyWifi: cfg.superAdminOnlyWifi !== false,
      allowedIps: (Array.isArray(cfg.allowedIps) ? cfg.allowedIps.slice().sort() : [])
    });
  }

  var currentConfig = Object.assign({}, DEFAULT_CONFIG);

  // Bitwise helpers for robust CIDR matching
  function ipToLong(ip) {
    if (!ip) return null;
    var parts = String(ip).trim().split('.');
    if (parts.length !== 4) return null;
    var a = parseInt(parts[0], 10);
    var b = parseInt(parts[1], 10);
    var c = parseInt(parts[2], 10);
    var d = parseInt(parts[3], 10);
    if (isNaN(a) || isNaN(b) || isNaN(c) || isNaN(d)) return null;
    return ((a << 24) >>> 0) + ((b << 16) >>> 0) + ((c << 8) >>> 0) + (d >>> 0);
  }

  function matchCidr(ip, cidr) {
    var parts = String(cidr || '').trim().split('/');
    if (parts.length !== 2) return false;
    var baseIp = parts[0].trim();
    var prefix = parseInt(parts[1], 10);
    if (isNaN(prefix) || prefix < 0 || prefix > 32) return false;
    var ipLong = ipToLong(ip);
    var baseLong = ipToLong(baseIp);
    if (ipLong === null || baseLong === null) return false;
    if (prefix === 0) return true;
    var mask = ((0xFFFFFFFF << (32 - prefix)) >>> 0);
    return (ipLong & mask) === (baseLong & mask);
  }

  // ──────────────────────────────────────────────────────────
  // 1. CONFIGURATION STORAGE & CLOUD SYNCHRONIZATION
  // ──────────────────────────────────────────────────────────
  function loadConfig() {
    try {
      var localRaw = localStorage.getItem(STORAGE_KEY_CONFIG);
      if (localRaw) {
        var parsed = JSON.parse(localRaw);
        currentConfig = Object.assign({}, DEFAULT_CONFIG, parsed);
        // Union allowedIps so hardcoded defaults/subnets are NEVER excluded by stale local storage
        var set = new Set();
        (DEFAULT_CONFIG.allowedIps || []).forEach(function (ip) { if (ip) set.add(String(ip).trim()); });
        if (Array.isArray(parsed.allowedIps)) {
          parsed.allowedIps.forEach(function (ip) { if (ip) set.add(String(ip).trim()); });
        }
        currentConfig.allowedIps = Array.from(set);
        if (parsed.activeOfficeIp) {
          currentConfig.activeOfficeIp = String(parsed.activeOfficeIp).trim();
        }
      }
    } catch (e) {
      console.warn('[VERDE WIFI] Failed to read local config:', e);
    }
    return currentConfig;
  }

  function saveConfig(newConfig, skipCloud) {
    currentConfig = Object.assign({}, currentConfig, newConfig);
    if (!Array.isArray(currentConfig.allowedIps)) {
      currentConfig.allowedIps = [];
    }
    try {
      localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(currentConfig));
      window.dispatchEvent(new CustomEvent('verde:wifi-config-updated', { detail: currentConfig }));
    } catch (e) {
      console.warn('[VERDE WIFI] Local storage write error:', e);
    }

    if (!skipCloud) {
      syncConfigToCloud(currentConfig);
    }
    return currentConfig;
  }

  function syncConfigToCloud(cfg) {
    // 1. Write via Firestore SDK if available
    if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
      try {
        window.verdeFirestore.collection('settings').doc('wifi_attendance').set({
          enabled: cfg.enabled,
          autoCheckIn: cfg.autoCheckIn,
          wifiSsid: cfg.wifiSsid,
          officeName: cfg.officeName,
          activeOfficeIp: cfg.activeOfficeIp || DEFAULT_CONFIG.activeOfficeIp || '',
          allowedIps: cfg.allowedIps,
          autoCheckoutTime: cfg.autoCheckoutTime || '18:00',
          officeStartTime: cfg.officeStartTime || '10:00',
          officeEndTime: cfg.officeEndTime || '18:00',
          earlySnapMins: Number(cfg.earlySnapMins != null ? cfg.earlySnapMins : 5),
          absentGraceMins: Number(cfg.absentGraceMins != null ? cfg.absentGraceMins : 60),
          autoCheckoutOnCloseEnabled: cfg.autoCheckoutOnCloseEnabled !== false,
          offlineGraceMins: Number(cfg.offlineGraceMins != null ? cfg.offlineGraceMins : 15),
          idleGraceMins: Number(cfg.idleGraceMins != null ? cfg.idleGraceMins : 30),
          onsiteExemptEnabled: cfg.onsiteExemptEnabled !== false,
          treatRemoteAsAbsent: cfg.treatRemoteAsAbsent !== false,
          superAdminOnlyWifi: cfg.superAdminOnlyWifi !== false,
          updatedAt: new Date().toISOString()
        }).catch(function (err) {
          console.warn('[VERDE WIFI] Firestore SDK set failed, using REST fallback:', err);
          writeConfigViaRest(cfg);
        });
      } catch (e) {
        writeConfigViaRest(cfg);
      }
    } else {
      writeConfigViaRest(cfg);
    }
  }

  function writeConfigViaRest(cfg) {
    var projectId = (window.VERDE_FIREBASE_CONFIG && window.VERDE_FIREBASE_CONFIG.projectId) || 'verde-os';
    var url = 'https://firestore.googleapis.com/v1/projects/' + projectId + '/databases/(default)/documents/settings/wifi_attendance';
    var fields = {
      enabled: { booleanValue: !!cfg.enabled },
      autoCheckIn: { booleanValue: !!cfg.autoCheckIn },
      wifiSsid: { stringValue: cfg.wifiSsid || '' },
      officeName: { stringValue: cfg.officeName || '' },
      activeOfficeIp: { stringValue: cfg.activeOfficeIp || DEFAULT_CONFIG.activeOfficeIp || '' },
      autoCheckoutTime: { stringValue: cfg.autoCheckoutTime || '18:00' },
      officeStartTime: { stringValue: cfg.officeStartTime || '10:00' },
      officeEndTime: { stringValue: cfg.officeEndTime || '18:00' },
      earlySnapMins: { integerValue: String(Math.max(0, Number(cfg.earlySnapMins != null ? cfg.earlySnapMins : 5))) },
      absentGraceMins: { integerValue: String(Math.max(0, Number(cfg.absentGraceMins != null ? cfg.absentGraceMins : 60))) },
      autoCheckoutOnCloseEnabled: { booleanValue: cfg.autoCheckoutOnCloseEnabled !== false },
      offlineGraceMins: { integerValue: String(Math.max(1, Number(cfg.offlineGraceMins != null ? cfg.offlineGraceMins : 15))) },
      idleGraceMins: { integerValue: String(Math.max(5, Number(cfg.idleGraceMins != null ? cfg.idleGraceMins : 30))) },
      onsiteExemptEnabled: { booleanValue: cfg.onsiteExemptEnabled !== false },
      treatRemoteAsAbsent: { booleanValue: cfg.treatRemoteAsAbsent !== false },
      superAdminOnlyWifi: { booleanValue: cfg.superAdminOnlyWifi !== false },
      updatedAt: { stringValue: new Date().toISOString() },
      allowedIps: {
        arrayValue: {
          values: (cfg.allowedIps || []).map(function (ip) {
            return { stringValue: String(ip).trim() };
          })
        }
      }
    };

    fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: fields })
    }).then(function (res) {
      if (res.ok) console.log('[VERDE WIFI] Synced wifi config to Firestore REST successfully.');
    }).catch(function (err) {
      console.warn('[VERDE WIFI] REST config write warning:', err);
    });
  }

  function fetchConfigFromCloud(options) {
    // Try Firestore SDK
    if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
      try {
        return window.verdeFirestore.collection('settings').doc('wifi_attendance').get()
          .then(function (doc) {
            if (doc.exists) {
              applyCloudConfig(doc.data(), options);
              return doc.data();
            } else {
              return fetchConfigViaRest(options);
            }
          })
          .catch(function () {
            return fetchConfigViaRest(options);
          });
      } catch (e) { }
    }
    return fetchConfigViaRest(options);
  }

  function fetchConfigViaRest(options) {
    var projectId = (window.VERDE_FIREBASE_CONFIG && window.VERDE_FIREBASE_CONFIG.projectId) || 'verde-os';
    var url = 'https://firestore.googleapis.com/v1/projects/' + projectId + '/databases/(default)/documents/settings/wifi_attendance';
    return fetchWithTimeout(url, { cache: 'no-cache' }, 3000)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (data && data.fields) {
          var cfg = {
            enabled: data.fields.enabled ? data.fields.enabled.booleanValue : true,
            autoCheckIn: data.fields.autoCheckIn ? data.fields.autoCheckIn.booleanValue : true,
            wifiSsid: data.fields.wifiSsid ? data.fields.wifiSsid.stringValue : DEFAULT_CONFIG.wifiSsid,
            officeName: data.fields.officeName ? data.fields.officeName.stringValue : DEFAULT_CONFIG.officeName,
            activeOfficeIp: data.fields.activeOfficeIp ? data.fields.activeOfficeIp.stringValue : DEFAULT_CONFIG.activeOfficeIp,
            autoCheckoutTime: data.fields.autoCheckoutTime ? data.fields.autoCheckoutTime.stringValue : '18:00',
            officeStartTime: data.fields.officeStartTime ? data.fields.officeStartTime.stringValue : '10:00',
            officeEndTime: data.fields.officeEndTime ? data.fields.officeEndTime.stringValue : '18:00',
            earlySnapMins: data.fields.earlySnapMins ? Number(data.fields.earlySnapMins.integerValue) : 5,
            absentGraceMins: data.fields.absentGraceMins ? Number(data.fields.absentGraceMins.integerValue) : 60,
            autoCheckoutOnCloseEnabled: data.fields.autoCheckoutOnCloseEnabled ? data.fields.autoCheckoutOnCloseEnabled.booleanValue : true,
            offlineGraceMins: data.fields.offlineGraceMins ? Number(data.fields.offlineGraceMins.integerValue) : 15,
            idleGraceMins: data.fields.idleGraceMins ? Number(data.fields.idleGraceMins.integerValue) : 30,
            onsiteExemptEnabled: data.fields.onsiteExemptEnabled ? data.fields.onsiteExemptEnabled.booleanValue : true,
            treatRemoteAsAbsent: data.fields.treatRemoteAsAbsent ? data.fields.treatRemoteAsAbsent.booleanValue : true,
            superAdminOnlyWifi: data.fields.superAdminOnlyWifi ? data.fields.superAdminOnlyWifi.booleanValue : true,
            allowedIps: []
          };
          if (data.fields.allowedIps && data.fields.allowedIps.arrayValue && data.fields.allowedIps.arrayValue.values) {
            cfg.allowedIps = data.fields.allowedIps.arrayValue.values.map(function (v) { return v.stringValue; }).filter(Boolean);
          }
          applyCloudConfig(cfg, options);
          return cfg;
        }
        return null;
      })
      .catch(function (e) {
        console.warn('[VERDE WIFI] REST config fetch warning:', e);
        return null;
      });
  }

  function applyCloudConfig(remote, options) {
    if (!remote) return;
    var prevFp = configFingerprint(currentConfig);
    var merged = Object.assign({}, currentConfig, remote);
    // Respect the cloud allowedIps list directly so removed IPs / broad ranges stay removed!
    if (Array.isArray(remote.allowedIps)) {
      var seenIp = {};
      merged.allowedIps = remote.allowedIps
        .map(function (ip) { return String(ip || '').trim(); })
        .filter(function (ip) { if (!ip || seenIp[ip]) return false; seenIp[ip] = true; return true; });
    }
    if (remote.activeOfficeIp) {
      merged.activeOfficeIp = String(remote.activeOfficeIp).trim();
    }
    currentConfig = merged;
    var changed = configFingerprint(currentConfig) !== prevFp;
    try {
      localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(currentConfig));
      if (changed && !(options && options.silent)) {
        window.dispatchEvent(new CustomEvent('verde:wifi-config-updated', { detail: currentConfig }));
      }
    } catch (e) { }
  }

  // Real-time Firestore listener for live office IP changes across all devices
  function initCloudListener() {
    if (_cloudListenerAttached || !hasActiveSession()) return;
    if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
      _cloudListenerAttached = true;
      try {
        window.verdeFirestore.collection('settings').doc('wifi_attendance').onSnapshot(function (doc) {
          if (doc && doc.exists) {
            applyCloudConfig(doc.data());
          }
        }, function (err) { });
      } catch (e) { }
    }
  }

  // ──────────────────────────────────────────────────────────
  // 2. PUBLIC IP & NETWORK DETECTION
  // ──────────────────────────────────────────────────────────
  function parseCloudflareTrace(text) {
    if (!text) return null;
    var lines = String(text).split('\n');
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (line.startsWith('ip=')) {
        return line.substring(3).trim();
      }
    }
    return null;
  }

  function detectPublicIp(forceRefresh) {
    var now = Date.now();
    if (!forceRefresh && cachedIp && (now - cachedIpTimestamp) < CACHE_TTL) {
      return Promise.resolve(cachedIp);
    }
    if (_detectIpPromise) {
      return _detectIpPromise;
    }
    if (forceRefresh && (now - _lastIpAttemptTs) < 3000 && cachedIp) {
      return Promise.resolve(cachedIp);
    }
    _lastIpAttemptTs = now;

    // Attempt 1: Cloudflare 1.1.1.1 Trace (Zero tracking, fastest DNS/anycast edge, unblockable)
    _detectIpPromise = fetchWithTimeout('https://1.1.1.1/cdn-cgi/trace', { cache: 'no-cache' }, 2500)
      .then(function (res) {
        if (!res.ok) throw new Error('1.1.1.1 status ' + res.status);
        return res.text();
      })
      .then(function (txt) {
        var ip = parseCloudflareTrace(txt);
        if (ip) {
          cachedIp = ip;
          cachedIpTimestamp = Date.now();
          return cachedIp;
        }
        throw new Error('No IP in 1.1.1.1 trace');
      })
      .catch(function () {
        // Attempt 2: api4.ipify.org (Explicit IPv4 endpoint, avoiding IPv6 confusion)
        return fetchWithTimeout('https://api4.ipify.org?format=json', { cache: 'no-cache' }, 2500)
          .then(function (r) { if (!r.ok) throw new Error('api4 failed'); return r.json(); })
          .then(function (d) {
            if (d && d.ip) {
              cachedIp = String(d.ip).trim();
              cachedIpTimestamp = Date.now();
              return cachedIp;
            }
            throw new Error('api4 empty');
          });
      })
      .catch(function () {
        // Attempt 3: AWS checkip (Plain text IPv4)
        return fetchWithTimeout('https://checkip.amazonaws.com', { cache: 'no-cache' }, 2500)
          .then(function (r) { if (!r.ok) throw new Error('aws checkip failed'); return r.text(); })
          .then(function (txt) {
            var ip = String(txt || '').trim();
            if (ip) {
              cachedIp = ip;
              cachedIpTimestamp = Date.now();
              return cachedIp;
            }
            throw new Error('aws empty');
          });
      })
      .catch(function () {
        // Attempt 4: api.ipify.org
        return fetchWithTimeout('https://api.ipify.org?format=json', { cache: 'no-cache' }, 2500)
          .then(function (r) { if (!r.ok) throw new Error('ipify failed'); return r.json(); })
          .then(function (d) {
            if (d && d.ip) {
              cachedIp = String(d.ip).trim();
              cachedIpTimestamp = Date.now();
              return cachedIp;
            }
            throw new Error('ipify empty');
          });
      })
      .catch(function () {
        // Attempt 5: Secondary Cloudflare Trace
        return fetchWithTimeout('https://cloudflare.com/cdn-cgi/trace', { cache: 'no-cache' }, 2500)
          .then(function (r) { return r.text(); })
          .then(function (txt) {
            var ip = parseCloudflareTrace(txt);
            if (ip) {
              cachedIp = ip;
              cachedIpTimestamp = Date.now();
              return cachedIp;
            }
            throw new Error('cloudflare.com trace empty');
          });
      })
      .catch(function (err) {
        console.warn('[VERDE WIFI] All IP detection endpoints failed:', err);
        return cachedIp || null;
      })
      .then(function (resIp) {
        _detectIpPromise = null;
        return resIp;
      });
    return _detectIpPromise;
  }

  function isIpMatching(clientIp, allowedList) {
    if (!clientIp) {
      return false;
    }
    var cleanClient = String(clientIp).trim().toLowerCase();
    var cfg = currentConfig || DEFAULT_CONFIG;

    // 1. Direct Office Router Beacon Match
    // If the client's public IP matches the active office beacon IP, they are 100% on the office router!
    if (cfg.activeOfficeIp) {
      var activeBeacon = String(cfg.activeOfficeIp).trim().toLowerCase();
      if (activeBeacon && activeBeacon === cleanClient) {
        console.log('[VERDE WIFI] ✅ Matched Active Office Beacon IP: ' + activeBeacon);
        return true;
      }
    }

    var list = Array.isArray(allowedList) && allowedList.length > 0 ? allowedList : (cfg.allowedIps || DEFAULT_CONFIG.allowedIps);
    if (!Array.isArray(list) || list.length === 0) {
      return false;
    }

    console.log('[VERDE WIFI] IP Match Check — Client IP: "' + cleanClient + '", Allowed List:', JSON.stringify(list));

    for (var i = 0; i < list.length; i++) {
      var candidate = String(list[i] || '').trim().toLowerCase();
      if (!candidate) continue;

      // Exact match
      if (candidate === cleanClient) {
        console.log('[VERDE WIFI] ✅ Exact IP match: ' + candidate);
        return true;
      }

      // Wildcard / prefix match (e.g., "223.181.*", "223.185.*", or "103.12.")
      if (candidate.endsWith('*')) {
        var prefix = candidate.slice(0, -1);
        if (cleanClient.startsWith(prefix)) {
          console.log('[VERDE WIFI] ✅ Wildcard match: ' + candidate + ' matched ' + cleanClient);
          return true;
        }
      }
      if (candidate.endsWith('.')) {
        if (cleanClient.startsWith(candidate)) {
          console.log('[VERDE WIFI] ✅ Prefix match: ' + candidate + ' matched ' + cleanClient);
          return true;
        }
      }

      // Full bitwise CIDR match (handles /12, /16, /24, /28, etc.)
      if (candidate.includes('/')) {
        if (matchCidr(cleanClient, candidate)) {
          console.log('[VERDE WIFI] ✅ Bitwise CIDR match: ' + candidate + ' matched ' + cleanClient);
          return true;
        }
      }
    }
    console.log('[VERDE WIFI] ❌ No IP match found for: ' + cleanClient);
    return false;
  }

  function evaluateNetwork(clientIp) {
    var ipToEvaluate = clientIp || cachedIp;
    var cfg = loadConfig();
    var isOffice = isIpMatching(ipToEvaluate, cfg.allowedIps);
    return {
      isCompanyWifi: isOffice,
      clientIp: ipToEvaluate || 'unknown',
      networkName: isOffice ? (cfg.wifiSsid || 'Office') : 'Remote',
      officeName: cfg.officeName || 'Verde Studios HQ',
      status: isOffice ? 'Present' : 'Remote'
    };
  }

  // ──────────────────────────────────────────────────────────
  // 3. EMPLOYEE & ATTENDANCE RESOLUTION
  // ──────────────────────────────────────────────────────────
  function getTodayLocalDate() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function formatTimeAMPM(date) {
    var d = date || new Date();
    var hours = d.getHours();
    var minutes = d.getMinutes();
    var ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    var strMin = minutes < 10 ? '0' + minutes : minutes;
    return hours + ':' + strMin + ' ' + ampm;
  }

  function isSuperAdminUser() {
    var u = null;
    try {
      if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
        u = window.VERDE_SESSION.getUser();
      } else if (window.VerdeSession && typeof window.VerdeSession.getCurrentUser === 'function') {
        u = window.VerdeSession.getCurrentUser();
      } else {
        var rawSess = localStorage.getItem('verde_session') || localStorage.getItem('verde_os_session');
        if (rawSess) u = JSON.parse(rawSess);
      }
    } catch (e) { }
    if (!u) return false;
    var role = String(u.role || '').trim();
    var email = String(u.email || '').trim().toLowerCase();
    var empId = String(u.employeeId || u.id || '').trim().toUpperCase();
    return role === 'SuperAdmin' || email.indexOf('shahim') !== -1 || empId === 'EMP-001';
  }

  function resolveCurrentEmployee() {
    if (!hasActiveSession()) return null;
    var u = null;
    try {
      u = JSON.parse(localStorage.getItem('verde_session'));
    } catch (e) { }
    if (!u && window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
      u = window.VERDE_SESSION.getUser();
    }
    if (!u) return null;

    var empId = u.employeeId || u.id;
    var empName = u.name || 'Team Member';
    var empEmail = (u.email || '').toLowerCase();

    // Cross-verify with team_employees
    try {
      var rawEmps = localStorage.getItem('verde_os_team_employees');
      if (rawEmps) {
        var emps = JSON.parse(rawEmps);
        var match = emps.find(function (e) {
          if (!e) return false;
          var eId = (e.id || '').toLowerCase();
          var eEmail = (e.email || '').toLowerCase();
          var eName = (e.name || '').toLowerCase();
          if (empId && eId === String(empId).toLowerCase()) return true;
          if (empEmail && eEmail === empEmail) return true;
          if (empName && eName === empName.toLowerCase()) return true;
          return false;
        });
        if (match) {
          empId = match.id || empId;
          empName = match.name || empName;
        }
      }
    } catch (e) { }

    return {
      id: empId || 'EMP-001',
      name: empName,
      email: empEmail
    };
  }

  function getAttendanceRecords() {
    try {
      var memRaw = (window._verdeMemoryStorage && window._verdeMemoryStorage[STORAGE_KEY_ATTENDANCE]) || '';
      if (memRaw) {
        var memList = JSON.parse(memRaw);
        if (Array.isArray(memList) && memList.length > 0) return memList;
      }
      var lsRaw = localStorage.getItem(STORAGE_KEY_ATTENDANCE) || '';
      var lsList = lsRaw ? JSON.parse(lsRaw) : [];
      return Array.isArray(lsList) ? lsList : [];
    } catch (e) {
      return [];
    }
  }

  function getTodayRecordForEmployee(empId) {
    var today = getTodayLocalDate();
    var list = getAttendanceRecords();
    var targetId = String(empId || '').trim().toLowerCase();
    return list.find(function (r) {
      if (!r || r.date !== today) return false;
      var rEmp = String(r.empId || r.employeeId || '').trim().toLowerCase();
      return rEmp === targetId;
    });
  }

  function saveAttendanceRecord(record, skipCloudWrite) {
    var list = getAttendanceRecords();
    var recEmp = String(record.empId || '').trim().toLowerCase();
    var existingIdx = list.findIndex(function (r) {
      if (!r) return false;
      if (r.id === record.id) return true;
      var rEmp = String(r.empId || r.employeeId || '').trim().toLowerCase();
      return recEmp && rEmp === recEmp && r.date === record.date;
    });
    if (existingIdx !== -1) {
      list[existingIdx] = record;
    } else {
      list.push(record);
    }

    try {
      var serialized = JSON.stringify(list);
      if (window._verdeMemoryStorage) window._verdeMemoryStorage[STORAGE_KEY_ATTENDANCE] = serialized;
      localStorage.setItem(STORAGE_KEY_ATTENDANCE, serialized);
      window.dispatchEvent(new CustomEvent('verde:attendance-updated', { detail: list }));
    } catch (e) {
      console.warn('[VERDE WIFI] Local attendance save warning:', e);
    }

    if (skipCloudWrite) {
      if (typeof window.updateMissionControlAttendance === 'function') {
        window.updateMissionControlAttendance();
      }
      return;
    }

    // 1. Supabase Instant Realtime Sync (Filtered to schema: id, empId, date, checkIn, checkOut, hours, status)
    if (typeof window.verdeSupabaseUpsert === 'function') {
      window.verdeSupabaseUpsert('team_attendance', record).catch(function () { });
    } else if (window.verdeSupabase) {
      var sbPayload = {
        id: record.id,
        empId: record.empId,
        date: record.date,
        checkIn: record.checkIn,
        checkOut: record.checkOut || '--',
        hours: record.hours || '--',
        status: record.status
      };
      window.verdeSupabase.from('team_attendance').upsert([sbPayload], { onConflict: 'id' }).then(function () { });
    }

    // 2. Firestore Sync (Retains full record including network metadata)
    if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
      try {
        window.verdeFirestore.collection('team_attendance').doc(record.id).set(record).catch(function (err) {
          console.warn('[VERDE WIFI] Firestore attendance write error:', err);
        });
      } catch (e) { }
    }

    // 3. Trigger Dashboard Attendance Refresh
    if (typeof window.updateMissionControlAttendance === 'function') {
      window.updateMissionControlAttendance();
    }
  }

  // ──────────────────────────────────────────────────────────
  // 4. SMART ATTENDANCE ACTIONS (CHECK IN / CHECK OUT)
  // ──────────────────────────────────────────────────────────
  var isCheckingIn = false;

  function performCheckIn(options) {
    options = options || {};
    if (isCheckingIn) return Promise.resolve(null);
    isCheckingIn = true;

    var emp = resolveCurrentEmployee();
    if (!emp || !emp.id) {
      isCheckingIn = false;
      return Promise.reject(new Error('User session not active'));
    }

    var today = getTodayLocalDate();
    var existing = getTodayRecordForEmployee(emp.id);

    // Office timing window enforcement: 9:55 AM – 5:55 PM (Office hours 10:00 AM – 6:00 PM)
    var nowObj = new Date();
    var curMins = nowObj.getHours() * 60 + nowObj.getMinutes();
    var EARLIEST_ATT_MINS = 9 * 60 + 55; // 9:55 AM (595 mins)
    var OFFICE_START_MINS = 10 * 60;     // 10:00 AM (600 mins)
    var LATEST_ATT_MINS   = 17 * 60 + 55; // 5:55 PM (1075 mins)

    if (curMins < EARLIEST_ATT_MINS) {
      isCheckingIn = false;
      if (options.showToast !== false && window.VerdeToast) {
        window.VerdeToast.warning('Attendance cannot be marked before 9:55 AM. Office hours: 10:00 AM – 6:00 PM.');
      }
      return Promise.resolve({ blocked: true, reason: 'before_window' });
    }
    if (curMins > LATEST_ATT_MINS) {
      isCheckingIn = false;
      if (options.showToast !== false && window.VerdeToast) {
        window.VerdeToast.warning('Attendance cannot be marked after 5:55 PM. Office hours: 10:00 AM – 6:00 PM.');
      }
      return Promise.resolve({ blocked: true, reason: 'after_window' });
    }

    // If already checked in (not auto-Absent) and not forcing an update
    if (existing && existing.status !== 'Absent' && existing.checkIn && existing.checkIn !== '--' && !options.force) {
      isCheckingIn = false;
      return Promise.resolve({
        record: existing,
        alreadyCheckedIn: true,
        message: 'Already checked in for today at ' + existing.checkIn
      });
    }

    // Always verify against Supabase before creating a new check-in time so a slow
    // initial hydration never overwrites an earlier check-in (e.g. 10:00 AM) with nowStr.
    var checkCloudExisting = function () {
      if (!window.verdeSupabase) return Promise.resolve(existing || null);
      return window.verdeSupabase
        .from('team_attendance')
        .select('id,empId,date,checkIn,checkOut,hours,status')
        .eq('empId', emp.id)
        .eq('date', today)
        .limit(1)
        .then(function (res) {
          if (res && !res.error && Array.isArray(res.data) && res.data.length > 0) {
            return res.data[0];
          }
          return existing || null;
        })
        .catch(function () {
          return existing || null;
        });
    };

    return checkCloudExisting()
      .then(function (cloudExisting) {
        if (cloudExisting) {
          existing = cloudExisting;
          if (existing.status !== 'Absent' && existing.checkIn && existing.checkIn !== '--' && !options.force) {
            saveAttendanceRecord(existing, true);
            updateTopbarPill();
            isCheckingIn = false;
            return {
              _earlyStop: true,
              record: existing,
              alreadyCheckedIn: true,
              message: 'Already checked in for today at ' + existing.checkIn
            };
          }
        }
        return fetchConfigFromCloud().catch(function () { return null; }).then(function () {
          return detectPublicIp(options.forceRefreshIp);
        });
      })
      .then(function (ipOrEarly) {
        if (ipOrEarly && ipOrEarly._earlyStop) {
          return ipOrEarly;
        }
        var ip = ipOrEarly;
        var evalResult = evaluateNetwork(ip);
        var finalStatus = options.statusOverride || evalResult.status;
        var nowDate = new Date();
        var nowStr = formatTimeAMPM(nowDate);
        var nMin = nowDate.getHours() * 60 + nowDate.getMinutes();
        // If marked on or between 9:55 AM and 10:00 AM, record from 10:00 AM
        if (nMin >= (9 * 60 + 55) && nMin < (10 * 60)) {
          nowStr = '10:00 AM';
        }

        var recordId = (existing && existing.id) ? existing.id : ('ATT-' + Date.now());
        var existingCheckOut = (existing && existing.checkOut && existing.checkOut !== '--') ? existing.checkOut : '--';
        var existingHours = (existing && existing.hours && existing.hours !== '--') ? existing.hours : '--';
        var record = {
          id: recordId,
          empId: emp.id,
          date: today,
          checkIn: (existing && existing.checkIn && existing.checkIn !== '--') ? existing.checkIn : nowStr,
          checkOut: existingCheckOut,
          hours: existingHours,
          status: finalStatus,
          networkType: evalResult.isCompanyWifi ? 'office_wifi' : 'remote',
          networkName: evalResult.networkName,
          clientIp: ip || 'unknown',
          checkedInVia: 'wifi_auto_engine',
          updatedAt: new Date().toISOString()
        };

        saveAttendanceRecord(record);
        updateTopbarPill();
        isCheckingIn = false;

        // Auto-beacon office IP ONLY if SuperAdmin verified company WiFi
        if (evalResult.isCompanyWifi && ip && ip.includes('.') && isSuperAdminUser()) {
          if (currentConfig.activeOfficeIp !== ip) {
            currentConfig.activeOfficeIp = ip;
            saveConfig({ activeOfficeIp: ip });
          }
        }

        // Show friendly user toast
        if (options.showToast !== false && window.VerdeToast) {
          if (evalResult.isCompanyWifi) {
            window.VerdeToast.success('Marked Present (Office) (' + record.checkIn + ')');
          } else {
            window.VerdeToast.info('Marked Remote (' + record.checkIn + ')');
          }
        }

        return {
          record: record,
          evalResult: evalResult,
          isNew: !existing
        };
      })
      .catch(function (err) {
        isCheckingIn = false;
        console.warn('[VERDE WIFI] Check-in error:', err);
        throw err;
      });
  }

  function performCheckOut() {
    var emp = resolveCurrentEmployee();
    if (!emp || !emp.id) return Promise.reject(new Error('No active user'));

    var existing = getTodayRecordForEmployee(emp.id);
    if (!existing || !existing.checkIn || existing.checkIn === '--') {
      if (window.VerdeToast) window.VerdeToast.warning('You have not checked in for today yet.');
      return Promise.resolve(null);
    }

    var nowObjCO = new Date();
    var coMins = nowObjCO.getHours() * 60 + nowObjCO.getMinutes();
    if (coMins < (9 * 60 + 55)) {
      if (window.VerdeToast) window.VerdeToast.warning('Check-out cannot be marked before 9:55 AM.');
      return Promise.resolve(null);
    }
    if (coMins > (17 * 60 + 55)) {
      if (window.VerdeToast) window.VerdeToast.warning('Check-out cannot be marked after 5:55 PM. Office hours end at 6:00 PM.');
      return Promise.resolve(null);
    }

    var now = new Date();
    var outStr = formatTimeAMPM(now);

    // Compute hours worked
    var diffMinutes = 0;
    try {
      var inMatch = String(existing.checkIn).match(/(\d+):(\d+)\s*(AM|PM)/i);
      if (inMatch) {
        var h = parseInt(inMatch[1], 10);
        var m = parseInt(inMatch[2], 10);
        var ap = inMatch[3].toUpperCase();
        if (ap === 'PM' && h < 12) h += 12;
        if (ap === 'AM' && h === 12) h = 0;
        var inTotal = h * 60 + m;
        var outTotal = now.getHours() * 60 + now.getMinutes();
        diffMinutes = Math.max(0, outTotal - inTotal);
      }
    } catch (e) { }

    var hWorked = Math.floor(diffMinutes / 60);
    var mWorked = diffMinutes % 60;
    var hoursStr = hWorked + 'h ' + mWorked + 'm';

    existing.checkOut = outStr;
    existing.hours = hoursStr;
    existing.updatedAt = new Date().toISOString();

    saveAttendanceRecord(existing);
    updateTopbarPill();

    if (window.VerdeToast) {
      window.VerdeToast.success('Checked out successfully at ' + outStr + ' (' + hoursStr + ' worked)');
    }

    return Promise.resolve(existing);
  }

  // ──────────────────────────────────────────────────────────
  // 5. AUTOMATIC BACKGROUND BOOTSTRAPPER (ON APP OPEN)
  // ──────────────────────────────────────────────────────────

  // Track the retry interval so we only run one at a time per session
  var _upgradeRetryInterval = null;

  function stopUpgradeRetry() {
    if (_upgradeRetryInterval) {
      clearInterval(_upgradeRetryInterval);
      _upgradeRetryInterval = null;
    }
  }

  // Attempt to upgrade a Remote record to Present.
  // Returns true if upgrade succeeded, false otherwise.
  function attemptRemoteUpgrade(emp, existingRecord) {
    if (!hasActiveSession()) return Promise.resolve(false);
    if (_upgradeInFlight) return _upgradeInFlight;
    var now = Date.now();
    if ((now - _lastUpgradeAttemptTs) < 10000) {
      return Promise.resolve(false);
    }
    _lastUpgradeAttemptTs = now;

    _upgradeInFlight = fetchConfigFromCloud({ silent: true }).catch(function () { return null; }).then(function () {
      return detectPublicIp(true);
    }).then(function (ip) {
      var evalRes = evaluateNetwork(ip);
      if (evalRes.isCompanyWifi) {
        console.log('[VERDE WIFI] 🚀 Auto-upgrading ' + emp.name + ' from Remote → Present (Office WiFi verified, IP: ' + ip + ')');

        // Re-fetch the record in case it was updated in the meantime
        var current = getTodayRecordForEmployee(emp.id);
        if (!current || current.status !== 'Remote') {
          stopUpgradeRetry();
          return true; // Already fixed by another path
        }

        current.status = 'Present';
        current.networkType = 'office_wifi';
        current.networkName = evalRes.networkName;
        current.clientIp = ip;
        current.updatedAt = new Date().toISOString();

        saveAttendanceRecord(current);
        updateTopbarPill();
        stopUpgradeRetry();

        // Auto-beacon office IP ONLY for SuperAdmin
        if (ip && ip.includes('.') && currentConfig.activeOfficeIp !== ip && isSuperAdminUser()) {
          currentConfig.activeOfficeIp = ip;
          saveConfig({ activeOfficeIp: ip });
        }

        if (window.VerdeToast) {
          window.VerdeToast.success('Office WiFi detected — upgraded to Present (' + current.checkIn + ')');
        }
        return true;
      }
      console.log('[VERDE WIFI] Still on remote network (IP: ' + (ip || 'unknown') + '). Will retry...');
      return false;
    }).then(function (res) {
      _upgradeInFlight = null;
      return res;
    }, function (err) {
      _upgradeInFlight = null;
      throw err;
    });
    return _upgradeInFlight;
  }

  function startUpgradeRetry(emp, existingRecord) {
    stopUpgradeRetry(); // Clear any previous retry loop

    var attempts = 0;
    var MAX_ATTEMPTS = 10; // 10 × 60s = 10 minutes of retrying

    // First attempt immediately (after a short settle delay)
    setTimeout(function () {
      attemptRemoteUpgrade(emp, existingRecord).catch(function (e) {
        console.warn('[VERDE WIFI] Upgrade attempt warning:', e);
      });
    }, 1500);

    // Then retry every 60 seconds for up to 10 minutes
    _upgradeRetryInterval = setInterval(function () {
      attempts++;
      if (attempts >= MAX_ATTEMPTS) {
        console.log('[VERDE WIFI] Max upgrade retries reached for ' + emp.name + '. Stopping.');
        stopUpgradeRetry();
        return;
      }
      // Check if already upgraded by now (e.g., user manually fixed, or config update triggered it)
      var rec = getTodayRecordForEmployee(emp.id);
      if (!rec || rec.status !== 'Remote') {
        stopUpgradeRetry();
        return;
      }
      attemptRemoteUpgrade(emp, rec).catch(function (e) {
        console.warn('[VERDE WIFI] Upgrade retry warning:', e);
      });
    }, 60000);
  }

  function runAutoCheckInOnAppOpen() {
    var cfg = loadConfig();
    if (cfg.enabled === false || cfg.autoCheckIn === false) {
      return;
    }

    // Ensure session is available
    var emp = resolveCurrentEmployee();
    if (!emp || !emp.id) {
      return; // Not logged in yet or on auth page
    }

    var existing = getTodayRecordForEmployee(emp.id);
    if (existing && existing.checkIn && existing.checkIn !== '--') {
      updateTopbarPill();

      // AUTO-UPGRADE: If marked Remote, start a persistent retry loop that checks
      // every 60 seconds for up to 10 minutes. This handles:
      // (a) ISP IP rotation detected late
      // (b) A colleague checking in as Office beacons a new IP → config updates → next retry succeeds
      if (existing.status === 'Remote') {
        console.log('[VERDE WIFI] Employee ' + emp.name + ' is Remote — starting persistent upgrade monitor...');
        startUpgradeRetry(emp, existing);
      }
      return;
    }

    // Only auto-check-in during the valid office window: 9:55 AM – 5:55 PM
    var stNow = new Date();
    var stMins = stNow.getHours() * 60 + stNow.getMinutes();
    if (stMins < (9 * 60 + 55) || stMins > (17 * 60 + 55)) {
      console.log('[VERDE WIFI] Outside active attendance window (9:55 AM – 5:55 PM). Auto check-in paused.');
      return;
    }

    // Run check-in silently in background with a forced fresh IP lookup
    setTimeout(function () {
      performCheckIn({ showToast: true, forceRefreshIp: true }).then(function (res) {
        if (res && res.record) {
          console.log('[VERDE WIFI] Auto check-in completed for ' + emp.name + ' (' + res.record.status + ')');
          // If still Remote after check-in, start the upgrade retry loop
          if (res.record.status === 'Remote') {
            console.log('[VERDE WIFI] Checked in as Remote — starting upgrade monitor for ' + emp.name);
            startUpgradeRetry(emp, res.record);
          }
        }
      }).catch(function (e) {
        console.warn('[VERDE WIFI] Auto check-in skipped:', e.message);
      });
    }, 1200);
  }

  // ──────────────────────────────────────────────────────────
  // 6. TOPBAR ATTENDANCE PILL CONTROLLER
  // ──────────────────────────────────────────────────────────
  function updateTopbarPill() {
    var pill = document.getElementById('topbar-attendance-indicator');
    if (!pill) {
      // Look for container in topbar-right to inject
      var topbarRight = document.querySelector('.topbar-right');
      if (topbarRight) {
        pill = document.createElement('button');
        pill.id = 'topbar-attendance-indicator';
        pill.className = 'topbar-att-pill';
        pill.title = 'WiFi Attendance Status (Click for details)';
        pill.onclick = function () { window.VERDE_WIFI_ATTENDANCE.openAttendanceModal(); };
        
        // Insert right before date display or quick create
        var dateEl = document.getElementById('topbar-date-display');
        if (dateEl) {
          topbarRight.insertBefore(pill, dateEl);
        } else {
          topbarRight.prepend(pill);
        }
      }
    }
    if (!pill) return;

    var emp = resolveCurrentEmployee();
    if (!emp || !emp.id) {
      pill.style.display = 'none';
      return;
    }

    pill.style.display = 'inline-flex';
    var record = getTodayRecordForEmployee(emp.id);

    if (!record || !record.checkIn || record.checkIn === '--' || record.status === 'Absent') {
      pill.innerHTML = `
        <span class="att-dot att-dot-pending"></span>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        <span class="att-pill-text">Check In</span>
      `;
      pill.setAttribute('data-status', 'pending');
      pill.title = 'You have not checked in today. Click to check in.';
    } else if (record.checkOut && record.checkOut !== '--') {
      pill.innerHTML = `
        <span class="att-dot att-dot-complete"></span>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        <span class="att-pill-text">Completed (${record.hours || 'Done'})</span>
      `;
      pill.setAttribute('data-status', 'completed');
      pill.title = 'Attendance completed for today. Click to view.';
    } else if (record.status === 'Present') {
      pill.innerHTML = `
        <span class="att-dot att-dot-wifi"></span>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>
        <span class="att-pill-text">Present (${record.checkIn})</span>
      `;
      pill.setAttribute('data-status', 'present');
      pill.title = 'Present via Office (' + (record.networkName || 'Office') + '). Click to manage.';
    } else if (record.status === 'Remote') {
      pill.innerHTML = `
        <span class="att-dot att-dot-remote"></span>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        <span class="att-pill-text">Remote (${record.checkIn})</span>
      `;
      pill.setAttribute('data-status', 'remote');
      pill.title = 'Working Remotely / WFH. Click to manage.';
    } else {
      pill.innerHTML = `
        <span class="att-dot att-dot-present"></span>
        <span class="att-pill-text">${record.status} (${record.checkIn})</span>
      `;
      pill.setAttribute('data-status', record.status.toLowerCase());
    }
  }

  // ──────────────────────────────────────────────────────────
  // 7. INTERACTIVE ATTENDANCE & NETWORK MODAL
  // ──────────────────────────────────────────────────────────
  function openAttendanceModal() {
    var emp = resolveCurrentEmployee();
    if (!emp) return;

    var record = getTodayRecordForEmployee(emp.id);
    var isCheckedIn = record && record.checkIn && record.checkIn !== '--';
    var isCheckedOut = isCheckedIn && record.checkOut && record.checkOut !== '--';

    var nowForModal = new Date();
    var curMinsForModal = nowForModal.getHours() * 60 + nowForModal.getMinutes();
    var isInsideAttendanceWindow = (curMinsForModal >= (9 * 60 + 55) && curMinsForModal <= (17 * 60 + 55));

    // Show loading modal first, then detect IP live
    var overlayId = 'verde-wifi-att-modal-overlay';
    var existingModal = document.getElementById(overlayId);
    if (existingModal) existingModal.remove();

    var overlay = document.createElement('div');
    overlay.id = overlayId;
    overlay.className = 'modal-backdrop active';
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.65);backdrop-filter:blur(6px);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;animation:fadeIn 0.2s ease;';

    overlay.innerHTML = `
      <div style="background:var(--surface, #1e293b); border:1px solid var(--border); border-radius:18px; width:100%; max-width:480px; box-shadow:0 25px 50px -12px rgba(0,0,0,0.4); overflow:hidden;">
        <div style="padding:20px 24px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:10px;">
            <div style="width:36px; height:36px; border-radius:10px; background:var(--primary-10, rgba(16,185,129,0.1)); color:var(--primary, #10b981); display:flex; align-items:center; justify-content:center;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>
            </div>
            <div>
              <div style="font-weight:800; font-size:16px; color:var(--text-1, #fff);">WiFi Attendance & Network</div>
              <div style="font-size:12px; color:var(--text-3, #94a3b8);">${emp.name} (${emp.id})</div>
            </div>
          </div>
          <button type="button" onclick="document.getElementById('${overlayId}').remove()" style="background:none; border:none; color:var(--text-3); font-size:24px; cursor:pointer; line-height:1;">&times;</button>
        </div>

        <div style="padding:24px; display:flex; flex-direction:column; gap:20px;">
          <!-- Network Diagnostic Card -->
          <div id="modal-net-status-card" style="padding:16px; border-radius:12px; background:var(--bg-2, rgba(255,255,255,0.04)); border:1px solid var(--border); display:flex; flex-direction:column; gap:10px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:12px; font-weight:700; color:var(--text-3); text-transform:uppercase; letter-spacing:0.05em;">Network Connection</span>
              <span id="modal-ip-detecting" style="font-size:11px; color:var(--primary); font-weight:600; display:flex; align-items:center; gap:4px;">
                <span class="loading-spinner-sm"></span> Detecting network...
              </span>
            </div>
            <div id="modal-net-details" style="font-size:13px; color:var(--text-2);">
              Checking IP address and office WiFi status...
            </div>
          </div>

          <!-- Current Attendance Status -->
          <div style="padding:16px; border-radius:12px; background:var(--bg-2, rgba(255,255,255,0.04)); border:1px solid var(--border);">
            <div style="font-size:12px; font-weight:700; color:var(--text-3); text-transform:uppercase; letter-spacing:0.05em; margin-bottom:8px;">Today's Attendance Status</div>
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <div>
                <div style="font-size:16px; font-weight:800; color:var(--text-1);">
                  ${isCheckedOut ? '<span style="color:var(--primary);">Completed</span>' : isCheckedIn ? ('<span style="color:var(--success);">' + record.status + '</span>') : '<span style="color:var(--warning);">Not Checked In</span>'}
                </div>
                <div style="font-size:12px; color:var(--text-3); margin-top:2px;">
                  ${isCheckedIn ? ('Check-In: ' + record.checkIn + (record.checkOut && record.checkOut !== '--' ? (' • Check-Out: ' + record.checkOut) : '')) : 'Record attendance for today'}
                </div>
              </div>
              <div>
                ${isCheckedIn ? ('<span class="badge badge-success" style="font-size:11px;">' + (record.hours !== '--' ? record.hours : 'Active') + '</span>') : '<span class="badge badge-warning" style="font-size:11px;">Pending</span>'}
              </div>
            </div>
          </div>

          <!-- Attendance Window Alert if Closed -->
          ${!isCheckedIn && !isInsideAttendanceWindow ? `
            <div style="background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.25); border-radius:10px; padding:12px 14px; font-size:12px; color:var(--text-1); line-height:1.4;">
              <strong style="color:var(--danger, #ef4444);">Attendance Window Closed:</strong> Office hours are <strong>10:00 AM – 6:00 PM</strong>. Attendance can only be marked between <strong>9:55 AM</strong> and <strong>5:55 PM</strong>.
            </div>
          ` : ''}

          <!-- Action Buttons -->
          <div id="modal-action-row" style="display:flex; gap:12px; justify-content:flex-end; margin-top:8px;">
            ${!isCheckedIn ? (isInsideAttendanceWindow ? `
              <button class="btn btn-secondary" onclick="window.VERDE_WIFI_ATTENDANCE.checkInNow('Remote').then(function(){ document.getElementById('${overlayId}').remove(); })">Check In as Remote</button>
              <button class="btn btn-primary" id="modal-btn-checkin" onclick="window.VERDE_WIFI_ATTENDANCE.checkInNow().then(function(){ document.getElementById('${overlayId}').remove(); })">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:6px;"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M12 20h.01"/></svg>
                Auto Check-In
              </button>
            ` : `
              <button class="btn btn-secondary" onclick="document.getElementById('${overlayId}').remove()">Close</button>
            `) : !isCheckedOut ? `
              ${record && record.status === 'Remote' && isInsideAttendanceWindow ? `
                <button class="btn btn-secondary" id="modal-btn-switch-present" style="display:none;" onclick="window.VERDE_WIFI_ATTENDANCE.checkInNow('Present').then(function(){ document.getElementById('${overlayId}').remove(); })">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M12 20h.01"/></svg>
                  Switch to Present (Office)
                </button>
              ` : ''}
              <button class="btn btn-primary" onclick="window.VERDE_WIFI_ATTENDANCE.checkOutNow().then(function(){ document.getElementById('${overlayId}').remove(); })">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:6px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/></svg>
                Check Out Now
              </button>
            ` : `
              <button class="btn btn-secondary" onclick="document.getElementById('${overlayId}').remove()">Close</button>
            `}
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Live detect network for modal
    detectPublicIp(true).then(function (ip) {
      var evalRes = evaluateNetwork(ip);
      var netDetailsEl = document.getElementById('modal-net-details');
      var detectingEl = document.getElementById('modal-ip-detecting');
      var netCard = document.getElementById('modal-net-status-card');

      if (detectingEl) detectingEl.style.display = 'none';

      if (netDetailsEl) {
        if (evalRes.isCompanyWifi) {
          var switchBtn = document.getElementById('modal-btn-switch-present');
          if (switchBtn) switchBtn.style.display = 'inline-flex';

          netCard.style.borderColor = 'var(--primary)';
          netCard.style.background = 'color-mix(in srgb, var(--primary) 8%, transparent)';
          netDetailsEl.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; font-weight:700; color:var(--primary); font-size:14px;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M12 20h.01"/></svg>
              <span>Connected to ${evalRes.networkName}</span>
            </div>
            <div style="font-size:12px; color:var(--text-2); margin-top:4px;">
              Public IP: <code style="font-weight:700;">${ip}</code> • Matches authorized office network. Attendance will mark as <strong>Present</strong>.
            </div>
          `;
        } else {
          var isSuperUser = isSuperAdminUser();
          var trustBtnHtml = (isSuperUser && ip && ip.indexOf('.') !== -1)
            ? '<div style="margin-top:10px;"><button type="button" id="modal-btn-trust-office-ip" class="btn btn-sm btn-primary" style="font-size:11px; padding:5px 10px;">Set This WiFi IP (' + ip + ') as Office Network</button></div>'
            : '';
          netDetailsEl.innerHTML = `
            <div style="display:flex; align-items:center; gap:8px; font-weight:700; color:var(--text-1); font-size:14px;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
              <span>External Network (${evalRes.networkName})</span>
            </div>
            <div style="font-size:12px; color:var(--text-3); margin-top:4px;">
              Public IP: <code style="font-weight:700;">${ip || 'Unknown'}</code> • Connected outside office WiFi. Attendance will mark as <strong>Remote</strong>.
            </div>
            ${trustBtnHtml}
          `;
          var trustBtn = document.getElementById('modal-btn-trust-office-ip');
          if (trustBtn) {
            trustBtn.onclick = function () {
              if (!isSuperAdminUser()) return;
              var cfgNow = loadConfig();
              var parts = String(ip).trim().split('.');
              var list = Array.isArray(cfgNow.allowedIps) ? cfgNow.allowedIps.slice() : [];
              if (list.indexOf(ip) === -1) list.push(ip);
              if (parts.length === 4) {
                var subnetCidr = parts[0] + '.' + parts[1] + '.' + parts[2] + '.0/24';
                if (list.indexOf(subnetCidr) === -1) list.push(subnetCidr);
              }
              saveConfig({ activeOfficeIp: ip, allowedIps: list });
              if (window.VerdeToast) window.VerdeToast.success('Authorized ' + ip + ' as Office WiFi and synced across devices!');
              var el = document.getElementById(overlayId);
              if (el) el.remove();
              openAttendanceModal();
            };
          }
        }
      }
    }).catch(function () {
      var detectingEl = document.getElementById('modal-ip-detecting');
      if (detectingEl) detectingEl.textContent = 'IP lookup failed';
    });
  }

  // ──────────────────────────────────────────────────────────
  // 8. CSS STYLES FOR ATTENDANCE PILL & NETWORK BADGES
  // ──────────────────────────────────────────────────────────
  function injectAttendanceStyles() {
    if (document.getElementById('verde-wifi-attendance-styles')) return;
    var style = document.createElement('style');
    style.id = 'verde-wifi-attendance-styles';
    style.textContent = `
      .topbar-att-pill {
        display: inline-flex;
        align-items: center;
        padding: 5px 12px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text-1);
        transition: all 0.2s ease;
        user-select: none;
        margin-right: 8px;
        box-shadow: 0 1px 2px rgba(0,0,0,0.05);
      }
      .topbar-att-pill:hover {
        transform: translateY(-1px);
        border-color: var(--primary);
        box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      }
      .topbar-att-pill[data-status="present"] {
        border-color: rgba(16, 185, 129, 0.3);
        background: color-mix(in srgb, var(--primary, #10b981) 12%, transparent);
        color: var(--primary, #10b981);
      }
      .topbar-att-pill[data-status="remote"] {
        border-color: rgba(99, 102, 241, 0.3);
        background: rgba(99, 102, 241, 0.1);
        color: #818cf8;
      }
      .topbar-att-pill[data-status="pending"] {
        border-color: rgba(245, 158, 11, 0.3);
        background: rgba(245, 158, 11, 0.1);
        color: #f59e0b;
      }
      .topbar-att-pill[data-status="completed"] {
        border-color: var(--border);
        background: var(--bg-2);
        color: var(--text-2);
      }
      .att-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        margin-right: 6px;
        display: inline-block;
      }
      .att-dot-wifi, .att-dot-present {
        background: #10b981;
        box-shadow: 0 0 8px rgba(16, 185, 129, 0.6);
      }
      .att-dot-remote {
        background: #6366f1;
        box-shadow: 0 0 8px rgba(99, 102, 241, 0.6);
      }
      .att-dot-pending {
        background: #f59e0b;
        box-shadow: 0 0 8px rgba(245, 158, 11, 0.6);
        animation: pulse 2s infinite;
      }
      .att-dot-complete {
        background: var(--text-3);
      }
      .loading-spinner-sm {
        display: inline-block;
        width: 10px;
        height: 10px;
        border: 2px solid var(--primary);
        border-top-color: transparent;
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
      }
      @keyframes spin {
        to { transform: rotate(360deg); }
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.5; transform: scale(0.9); }
      }
    `;
    document.head.appendChild(style);
  }

  // ──────────────────────────────────────────────────────────
  // 8B. ONSITE WORK MANAGER & INACTIVITY AUTO-CHECKOUT ENGINE
  // ──────────────────────────────────────────────────────────
  var ONSITE_COLLECTION_URL = 'https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/onsite_work';
  var PRESENCE_COLLECTION_URL = 'https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/user_presence';
  var _onsiteWorkList = [];
  var _onsiteListenerAttached = false;
  var _autoCheckoutMeta = {}; // recId -> { checkedOutVia }
  var _inactivityCheckRunning = false;

  function parseFsDocFields(doc) {
    if (!doc || !doc.fields) return null;
    var out = {};
    var f = doc.fields;
    Object.keys(f).forEach(function (k) {
      var v = f[k];
      if (!v) return;
      if (v.stringValue !== undefined) out[k] = v.stringValue;
      else if (v.integerValue !== undefined) out[k] = Number(v.integerValue);
      else if (v.doubleValue !== undefined) out[k] = Number(v.doubleValue);
      else if (v.booleanValue !== undefined) out[k] = Boolean(v.booleanValue);
    });
    if (!out.id && doc.name) {
      var parts = doc.name.split('/');
      out.id = parts[parts.length - 1];
    }
    return out;
  }

  function toFsFields(obj) {
    var fields = {};
    Object.keys(obj || {}).forEach(function (k) {
      var val = obj[k];
      if (val === undefined || val === null) return;
      if (typeof val === 'boolean') fields[k] = { booleanValue: val };
      else if (typeof val === 'number' && isFinite(val)) fields[k] = { integerValue: String(Math.round(val)) };
      else fields[k] = { stringValue: String(val) };
    });
    return fields;
  }

  function parseTimeToMins(tStr) {
    if (!tStr) return null;
    var s = String(tStr).trim();
    var m24 = s.match(/^(\d{1,2}):(\d{2})$/);
    if (m24) return parseInt(m24[1], 10) * 60 + parseInt(m24[2], 10);
    var m12 = s.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    if (m12) {
      var h = parseInt(m12[1], 10);
      var m = parseInt(m12[2], 10);
      var ap = m12[3].toUpperCase();
      if (ap === 'PM' && h < 12) h += 12;
      if (ap === 'AM' && h === 12) h = 0;
      return h * 60 + m;
    }
    return null;
  }

  function format24To12(t24) {
    var mins = parseTimeToMins(t24);
    if (mins === null) return t24 || '--';
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    var ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return h + ':' + String(m).padStart(2, '0') + ' ' + ap;
  }

  function dispatchOnsiteUpdate() {
    try {
      window._verdeOnsiteWork = _onsiteWorkList.slice();
      window.dispatchEvent(new CustomEvent('verde:onsite-updated', { detail: _onsiteWorkList.slice() }));
    } catch (e) { }
  }

  function fetchOnsiteWorkFromCloud() {
    if (typeof fetch !== 'function') return Promise.resolve(_onsiteWorkList);
    return fetch(ONSITE_COLLECTION_URL + '?pageSize=200')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data) return _onsiteWorkList;
        var docs = Array.isArray(data.documents) ? data.documents : [];
        _onsiteWorkList = docs.map(parseFsDocFields).filter(function (d) { return d && d.id && !d.isDeleted; });
        dispatchOnsiteUpdate();
        return _onsiteWorkList;
      })
      .catch(function () { return _onsiteWorkList; });
  }

  function attachOnsiteListener() {
    if (_onsiteListenerAttached) return;
    if (window.verdeFirestore) {
      _onsiteListenerAttached = true;
      try {
        window.verdeFirestore.collection('onsite_work').onSnapshot(function (snap) {
          var next = [];
          snap.forEach(function (doc) {
            var d = doc.data();
            if (d && !d.isDeleted) {
              if (!d.id) d.id = doc.id;
              next.push(d);
            }
          });
          _onsiteWorkList = next;
          dispatchOnsiteUpdate();
        }, function () { });
      } catch (e) { _onsiteListenerAttached = false; }
    }
  }

  function getOnsiteForDate(dateStr) {
    var target = dateStr || getTodayLocalDate();
    return _onsiteWorkList.filter(function (o) { return o && o.date === target && !o.isDeleted; });
  }

  function getActiveOnsiteForEmployee(empId, dateStr, nowMins) {
    var targetDate = dateStr || getTodayLocalDate();
    var targetEmp = String(empId || '').trim().toLowerCase();
    var nowD = new Date();
    var curMins = (typeof nowMins === 'number') ? nowMins : (nowD.getHours() * 60 + nowD.getMinutes());
    return _onsiteWorkList.find(function (o) {
      if (!o || o.isDeleted || o.date !== targetDate) return false;
      if (String(o.empId || '').trim().toLowerCase() !== targetEmp) return false;
      var sM = parseTimeToMins(o.startTime);
      var eM = parseTimeToMins(o.endTime);
      if (sM === null || eM === null) return true;
      return curMins >= sM && curMins <= eM;
    }) || null;
  }

  function saveOnsiteEntry(entry) {
    if (!entry || !entry.empId || !entry.date) return Promise.reject(new Error('Invalid onsite entry'));
    var id = entry.id || ('ONS-' + Date.now() + '-' + entry.empId);
    var payload = {
      id: id,
      empId: String(entry.empId),
      empName: String(entry.empName || entry.empId),
      date: String(entry.date),
      startTime: String(entry.startTime || '10:00'),
      endTime: String(entry.endTime || '18:00'),
      purpose: String(entry.purpose || ''),
      client: String(entry.client || ''),
      location: String(entry.location || ''),
      note: String(entry.note || ''),
      createdBy: String(entry.createdBy || 'Admin'),
      updatedAt: new Date().toISOString()
    };

    var idx = _onsiteWorkList.findIndex(function (x) { return x && x.id === id; });
    if (idx >= 0) _onsiteWorkList[idx] = payload;
    else _onsiteWorkList.push(payload);
    dispatchOnsiteUpdate();

    // If employee was auto-checked-out today and now has active onsite work, resume their check-in
    var today = getTodayLocalDate();
    if (payload.date === today && getActiveOnsiteForEmployee(payload.empId, today)) {
      var rec = getTodayRecordForEmployee(payload.empId);
      if (rec && rec.checkOut && rec.checkOut !== '--' && (rec.checkedOutVia === 'inactivity_auto_checkout' || (_autoCheckoutMeta[rec.id] === 'inactivity_auto_checkout'))) {
        rec = Object.assign({}, rec, { checkOut: '--', hours: '--', checkedOutVia: '', updatedAt: new Date().toISOString() });
        delete _autoCheckoutMeta[rec.id];
        saveAttendanceRecord(rec);
      }
    }

    var savePromise;
    if (window.verdeFirestore) {
      savePromise = window.verdeFirestore.collection('onsite_work').doc(id).set(payload);
    } else {
      savePromise = fetch(ONSITE_COLLECTION_URL + '/' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: toFsFields(payload) })
      }).then(function (r) { if (!r.ok) throw new Error('Failed to save onsite work'); });
    }
    return savePromise.then(function () { return payload; });
  }

  function removeOnsiteEntry(id) {
    if (!id) return Promise.resolve();
    _onsiteWorkList = _onsiteWorkList.filter(function (x) { return x && x.id !== id; });
    dispatchOnsiteUpdate();
    if (window.verdeFirestore) {
      return window.verdeFirestore.collection('onsite_work').doc(id).delete().catch(function () {});
    }
    return fetch(ONSITE_COLLECTION_URL + '/' + encodeURIComponent(id), { method: 'DELETE' }).catch(function () {});
  }

  function fetchAllPresenceMap() {
    var map = {};
    var pFs = (typeof fetch === 'function')
      ? fetch(PRESENCE_COLLECTION_URL + '?pageSize=100').then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
          if (data && Array.isArray(data.documents)) {
            data.documents.forEach(function (doc) {
              var d = parseFsDocFields(doc);
              if (d && (d.empId || d.id)) {
                var key = String(d.empId || d.id).toUpperCase();
                map[key] = {
                  status: d.status || 'offline',
                  lastSeen: Number(d.lastEngagementAt || d.lastSeen || 0) || 0
                };
              }
            });
          }
        }).catch(function () {})
      : Promise.resolve();

    var pSb = (window.verdeSupabase)
      ? window.verdeSupabase.from('user_presence').select('id,empId,status,lastSeen').then(function (res) {
          if (res && !res.error && Array.isArray(res.data)) {
            res.data.forEach(function (row) {
              var key = String(row.empId || row.id || '').toUpperCase();
              var ts = Number(row.lastSeen) || (row.lastSeen ? new Date(row.lastSeen).getTime() : 0) || 0;
              if (!key) return;
              if (!map[key] || ts > map[key].lastSeen) {
                map[key] = { status: row.status || 'offline', lastSeen: ts };
              }
            });
          }
        }).catch(function () {})
      : Promise.resolve();

    return Promise.all([pFs, pSb]).then(function () { return map; });
  }

  function tsToLocalDateStr(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function runInactivityAutoCheckout() {
    if (!hasActiveSession() || _inactivityCheckRunning) return Promise.resolve();
    _inactivityCheckRunning = true;

    return Promise.all([fetchOnsiteWorkFromCloud(), fetchAllPresenceMap()]).then(function (results) {
      var cfg = loadConfig();
      if (cfg.autoCheckoutOnCloseEnabled === false) return;
      var presenceMap = results[1] || {};
      var today = getTodayLocalDate();
      var now = Date.now();
      var nowD = new Date(now);
      var curMins = nowD.getHours() * 60 + nowD.getMinutes();
      var list = getAttendanceRecords();
      var OFFLINE_GRACE_MS = Math.max(1, Number(cfg.offlineGraceMins != null ? cfg.offlineGraceMins : 15)) * 60 * 1000;
      var IDLE_GRACE_MS = Math.max(5, Number(cfg.idleGraceMins != null ? cfg.idleGraceMins : 30)) * 60 * 1000;
      var onsiteExemptOn = cfg.onsiteExemptEnabled !== false;

      var myEmp = resolveCurrentEmployee();
      var myEmpId = myEmp ? String(myEmp.id || '').toUpperCase() : '';

      list.forEach(function (rec) {
        if (!rec || rec.date !== today || !rec.empId) return;
        if (rec.status !== 'Present' && rec.status !== 'Remote') return;
        if (!rec.checkIn || rec.checkIn === '--') return;

        var empKey = String(rec.empId).toUpperCase();
        var activeOnsite = onsiteExemptOn ? getActiveOnsiteForEmployee(rec.empId, today, curMins) : null;

        // If THIS user just returned/engaged and was previously auto-checked out -> resume!
        var isAutoOut = rec.checkedOutVia === 'inactivity_auto_checkout' || _autoCheckoutMeta[rec.id] === 'inactivity_auto_checkout';
        if (rec.checkOut && rec.checkOut !== '--') {
          if (isAutoOut && (activeOnsite || (empKey === myEmpId && !document.hidden))) {
            var resumed = Object.assign({}, rec, { checkOut: '--', hours: '--', checkedOutVia: '', updatedAt: new Date().toISOString() });
            delete _autoCheckoutMeta[rec.id];
            saveAttendanceRecord(resumed);
          }
          return;
        }

        // Exempt employees with active onsite work today! Stay checked in.
        if (activeOnsite) return;

        // Require a real presence timestamp from TODAY before auto-checking out
        var pres = presenceMap[empKey];
        if (!pres || !pres.lastSeen || tsToLocalDateStr(pres.lastSeen) !== today) return;

        // Grace window after check-in itself
        var inMins = parseTimeToMins(rec.checkIn);
        if (inMins === null) return;
        var inDate = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate(), Math.floor(inMins / 60), inMins % 60, 0);
        if (now - inDate.getTime() < OFFLINE_GRACE_MS) return;

        // If employee had an onsite window earlier today that ALREADY ended, keep them active through endTime
        var endedOnsiteList = getOnsiteForDate(today).filter(function (o) {
          return String(o.empId || '').toUpperCase() === empKey && parseTimeToMins(o.endTime) !== null && parseTimeToMins(o.endTime) < curMins;
        });
        var effectiveLastTs = pres.lastSeen;
        endedOnsiteList.forEach(function (o) {
          var em = parseTimeToMins(o.endTime);
          var endD = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate(), Math.floor(em / 60), em % 60, 0);
          if (endD.getTime() > effectiveLastTs) effectiveLastTs = endD.getTime();
        });

        var inactiveMs = now - effectiveLastTs;
        var shouldAutoOut = (pres.status === 'offline' && inactiveMs >= OFFLINE_GRACE_MS) || (inactiveMs >= IDLE_GRACE_MS);
        if (!shouldAutoOut) return;

        var outDate = new Date(Math.max(effectiveLastTs, inDate.getTime() + 60000));
        var outMins = outDate.getHours() * 60 + outDate.getMinutes();
        var diffMins = Math.max(0, outMins - inMins);
        var updated = Object.assign({}, rec, {
          checkOut: formatTimeAMPM(outDate),
          hours: Math.floor(diffMins / 60) + 'h ' + (diffMins % 60) + 'm',
          checkedOutVia: 'inactivity_auto_checkout',
          updatedAt: new Date().toISOString()
        });
        _autoCheckoutMeta[rec.id] = 'inactivity_auto_checkout';
        saveAttendanceRecord(updated);
      });
    }).catch(function () {}).then(function () {
      _inactivityCheckRunning = false;
    });
  }

  window.VERDE_ONSITE = {
    getAll: function () { return _onsiteWorkList.slice(); },
    getForDate: getOnsiteForDate,
    getActiveForEmployee: getActiveOnsiteForEmployee,
    isEmployeeExempt: function (empId, dateStr, nowMins) { return Boolean(getActiveOnsiteForEmployee(empId, dateStr, nowMins)); },
    save: saveOnsiteEntry,
    remove: removeOnsiteEntry,
    refresh: fetchOnsiteWorkFromCloud,
    runAutoCheckoutCheck: runInactivityAutoCheckout,
    formatTime12: format24To12,
    parseTimeToMins: parseTimeToMins
  };

  // ──────────────────────────────────────────────────────────
  // 9. PUBLIC API & EXPORT
  // ──────────────────────────────────────────────────────────
  window.VERDE_WIFI_ATTENDANCE = {
    init: function () {
      if (_isInitialized) return;
      _isInitialized = true;

      loadConfig();
      injectAttendanceStyles();

      if (hasActiveSession()) {
        fetchConfigFromCloud({ silent: true });
        initCloudListener();
        fetchOnsiteWorkFromCloud();
        attachOnsiteListener();
        setTimeout(runInactivityAutoCheckout, 5000);
        setInterval(runInactivityAutoCheckout, 120000);
        detectPublicIp(false).then(function () {
          updateTopbarPill();
        }).catch(function () {});
      }

      // Listen for session and attendance changes
      window.addEventListener('verde:session-ready', function () {
        if (!hasActiveSession()) return;
        initCloudListener();
        fetchOnsiteWorkFromCloud();
        attachOnsiteListener();
        updateTopbarPill();
        runAutoCheckInOnAppOpen();
        setTimeout(runInactivityAutoCheckout, 4000);
      });
      window.addEventListener('verde:user-engaged', function () {
        if (!hasActiveSession()) return;
        runInactivityAutoCheckout();
      });
      window.addEventListener('verde:attendance-updated', function () {
        updateTopbarPill();
      });

      // When wifi config actually changes remotely, re-check if Remote record can be upgraded.
      window.addEventListener('verde:wifi-config-updated', function () {
        updateTopbarPill();
        if (!hasActiveSession()) return;
        var emp = resolveCurrentEmployee();
        if (emp && emp.id) {
          var rec = getTodayRecordForEmployee(emp.id);
          if (rec && rec.status === 'Remote') {
            console.log('[VERDE WIFI] Config updated — re-checking if Remote employee can be upgraded...');
            attemptRemoteUpgrade(emp, rec).catch(function () {});
          }
        }
      });

      // Re-check on window focus (handles tab switching back after network change)
      window.addEventListener('focus', function () {
        if (!hasActiveSession()) return;
        var emp = resolveCurrentEmployee();
        if (emp && emp.id) {
          var rec = getTodayRecordForEmployee(emp.id);
          if (rec && rec.status === 'Remote') {
            console.log('[VERDE WIFI] Window focused — re-checking Remote status...');
            attemptRemoteUpgrade(emp, rec).catch(function () {});
          }
        }
      });
      window.addEventListener('online', function () {
        if (!hasActiveSession()) return;
        runAutoCheckInOnAppOpen();
      });

      // Update pill once DOM is ready
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
          updateTopbarPill();
          if (hasActiveSession()) runAutoCheckInOnAppOpen();
        });
      } else {
        updateTopbarPill();
        if (hasActiveSession()) runAutoCheckInOnAppOpen();
      }
    },
    getConfig: loadConfig,
    saveConfig: saveConfig,
    detectPublicIp: detectPublicIp,
    evaluateNetwork: evaluateNetwork,
    checkInNow: function (statusOverride) {
      return performCheckIn({ force: true, statusOverride: statusOverride, showToast: true });
    },
    checkOutNow: performCheckOut,
    getTodayAttendance: function (empId) {
      var eId = empId;
      if (!eId) {
        var emp = resolveCurrentEmployee();
        eId = emp ? emp.id : null;
      }
      return getTodayRecordForEmployee(eId);
    },
    openAttendanceModal: openAttendanceModal,
    updateUI: updateTopbarPill,
    refreshPill: updateTopbarPill,
    forceUpgradeCheck: function () {
      var emp = resolveCurrentEmployee();
      if (!emp || !emp.id) return Promise.resolve(false);
      var rec = getTodayRecordForEmployee(emp.id);
      if (!rec || rec.status !== 'Remote') return Promise.resolve(false);
      return attemptRemoteUpgrade(emp, rec);
    }
  };

  // Auto-init immediately
  window.VERDE_WIFI_ATTENDANCE.init();

})();
