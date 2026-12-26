/* ==========================================================================
   VERDE OS — SETTINGS & ADMINISTRATION CONTROLLER
   ========================================================================== */

(function () {
  'use strict';

  var STORAGE_KEY = 'verde_admin_settings';

  var defaults = {
    appName: 'VERDE OS',
    orgName: 'VERDE LABS',
    dashboard: 'Mission Control',
    timezone: 'UTC+05:30',
    weekStart: 'Monday',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    coName: 'VERDE LABS',
    coLogo: '',
    coEmail: 'info@verdelabs.co',
    coPhone: '+91 9876543210',
    coWeb: 'https://verdelabs.co',
    coGst: '',
    coAddr: '',
    coCurrency: 'INR',
    locLang: 'English',
    locCurrency: 'INR',
    locNumFmt: '1,00,000.00',
    locDateFmt: 'DD/MM/YYYY',
    locTz: 'UTC+05:30',
    appTheme: 'System',
    appColor: '#10b981',
    appSidebar: 'Full',
    appCompact: false,
    appAnims: true,
    secTimeout: '30',
    secPwPolicy: 'Standard',
    sec2fa: true,
    secLoginNotif: true,
    secDevTrust: false,
    workStart: '09:00',
    workEnd: '18:00',
    workBreak: '60',
    workDays: ['Monday','Tuesday','Wednesday','Thursday','Friday']
  };

  var settings = {};

  function loadSettings() {
    var s = localStorage.getItem(STORAGE_KEY);
    settings = s ? Object.assign({}, defaults, JSON.parse(s)) : Object.assign({}, defaults);
  }

  function saveSettings() {
    if (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.can === 'function') {
      var canEdit = window.VERDE_PERMISSIONS.can('settings_edit') || window.VERDE_PERMISSIONS.can('settings.manage');
      if (!canEdit) {
        var u = null;
        try { u = JSON.parse(localStorage.getItem('verde_session')); } catch(e){}
        if (u && (u.role === 'SuperAdmin' || u.role === 'Admin' || u.role === 'CEO' || !u.role)) {
          canEdit = true;
        }
      }
      if (!canEdit) {
        if (window.VerdeToast) window.VerdeToast.error('Access Denied');
        return;
      }
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      window.dispatchEvent(new CustomEvent('verde:company-updated'));
    } catch (e) {
      console.error("Failed to save settings. Possibly QuotaExceededError from a large logo.", e);
      if (window.VerdeToast) window.VerdeToast.show("Failed to save settings. Try a smaller image.", "error");
    }
  }

  window.saveCompanyInfo = function() {
    gatherUI();
    if (window.VerdeToast) window.VerdeToast.show('Company Information saved successfully', 'success');
  };

  window.changePersonalPassword = function() {
    const emailInput = document.getElementById('personal-email');
    const oldPwInput = document.getElementById('personal-old-pw');
    const newPwInput = document.getElementById('personal-new-pw');
    const msgBox = document.getElementById('personal-pw-msg');
    
    if (!emailInput || !oldPwInput || !newPwInput || !msgBox) return;
    
    const email = emailInput.value.trim();
    const oldPw = oldPwInput.value;
    const newPw = newPwInput.value;
    
    msgBox.style.display = 'none';

    if (!email || !oldPw) {
      msgBox.style.display = 'block';
      msgBox.style.color = 'var(--danger)';
      msgBox.textContent = 'Please enter your email and current password.';
      return;
    }
    
    if (newPw.length < 8) {
      msgBox.style.display = 'block';
      msgBox.style.color = 'var(--danger)';
      msgBox.textContent = 'New password must be at least 8 characters long.';
      return;
    }
    
    if (!window.verdeAuth) {
      msgBox.style.display = 'block';
      msgBox.style.color = 'var(--danger)';
      msgBox.textContent = 'Firebase Auth is not initialized.';
      return;
    }

    msgBox.style.display = 'block';
    msgBox.style.color = 'var(--text-2)';
    msgBox.textContent = 'Authenticating...';

    // First, authenticate the user to ensure a fresh session
    window.verdeAuth.signInWithEmailAndPassword(email, oldPw)
      .then((userCredential) => {
        // Now update the password
        msgBox.textContent = 'Updating password...';
        return userCredential.user.updatePassword(newPw);
      })
      .then(() => {
        msgBox.style.color = 'var(--success)';
        msgBox.textContent = 'Password updated successfully!';
        oldPwInput.value = '';
        newPwInput.value = '';
        if (window.VerdeToast) window.VerdeToast.success('Password updated successfully');
      })
      .catch((error) => {
        msgBox.style.color = 'var(--danger)';
        if (error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential') {
           msgBox.textContent = 'Invalid email or current password.';
        } else {
           msgBox.textContent = 'Error: ' + error.message;
        }
      });
  };

  // ── TAB SWITCHING ── //
  var SETTINGS_TAB_PERM_MAP = {
    general: 'Settings: General',
    company: 'Settings: Company',
    localization: 'Settings: Localization',
    appearance: 'Settings: Appearance',
    security: 'Settings: Security',
    wifi: 'Settings: Attendance & WiFi',
    backup: 'Settings: Backup',
    roles: 'Settings: Roles & Permissions',
    notifications: 'Settings: Notifications'
  };

  window.canAccessSettingsTab = function (tabId, action) {
    if (isSuperAdminSettings()) return true;
    var act = action || 'View';
    var permKey = SETTINGS_TAB_PERM_MAP[tabId];
    if (!permKey) return true;
    try {
      var u = (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') ? window.VERDE_SESSION.getUser() : null;
      if (!u) return false;
      var actionKey = 'settings_' + tabId + '_' + (act === 'View' ? 'view' : 'edit');
      // 1. Check Workspace Manage Permissions (explicit per-member action flags)
      if (window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.actions && typeof window.VERDE_PERMISSIONS.actions[actionKey] === 'boolean') {
        return window.VERDE_PERMISSIONS.actions[actionKey];
      }
      var myId = String(u.employeeId || u.id || '').toUpperCase();
      var myEmail = String(u.email || '').toLowerCase();
      var myRolesList = Array.isArray(userRoles) ? userRoles : [];
      var assigned = myRolesList.find(function (ur) {
        return (myId && String(ur.empId || ur.employeeId || '').toUpperCase() === myId) || (myEmail && String(ur.email || '').toLowerCase() === myEmail);
      });
      var matchedRole = assigned ? (Array.isArray(roles) ? roles.find(function (r) { return r.id === assigned.roleId || r.name === assigned.roleName; }) : null) : null;
      if (!matchedRole && Array.isArray(roles)) {
        matchedRole = roles.find(function (r) { return String(r.name || '').toLowerCase() === String(u.role || '').toLowerCase(); });
      }
      if (matchedRole && matchedRole.matrix && matchedRole.matrix[permKey]) {
        return Boolean(matchedRole.matrix[permKey][act] || (act === 'Edit' && matchedRole.matrix[permKey].Manage));
      }
      if (matchedRole && matchedRole.matrix && matchedRole.matrix.Settings) {
        return Boolean(matchedRole.matrix.Settings[act] || matchedRole.matrix.Settings.Manage);
      }
    } catch (e) { }
    // Default for non-SuperAdmin: allow Appearance & Notifications viewing only; restrict sensitive tabs
    if (act === 'View' && (tabId === 'appearance' || tabId === 'general')) return true;
    return false;
  };

  function applySettingsTabVisibility() {
    document.querySelectorAll('.set-tab').forEach(function (t) {
      var oc = t.getAttribute('onclick') || '';
      var m = oc.match(/switchSetTab\(['"]([^'"]+)['"]\)/);
      if (!m) return;
      var tid = m[1];
      t.style.display = window.canAccessSettingsTab(tid, 'View') ? '' : 'none';
    });
  }

  window.switchSetTab = function (tabId) {
    if (tabId === 'attendance') tabId = 'wifi';
    applySettingsTabVisibility();
    if (!window.canAccessSettingsTab(tabId, 'View')) {
      if (window.VerdeToast) window.VerdeToast.error('You do not have permission to access this Settings section.');
      return;
    }
    document.querySelectorAll('.set-tab').forEach(function (t) {
      t.classList.remove('active');
      t.style.borderBottomColor = 'transparent';
      t.style.color = 'var(--text-3)';
      t.style.fontWeight = '600';
    });
    document.querySelectorAll('.set-tab-content').forEach(function (v) { v.style.display = 'none'; });

    var viewEl = document.getElementById('stab-' + tabId);
    if (viewEl) viewEl.style.display = 'block';

    document.querySelectorAll('.set-tab').forEach(function (t) {
      var oc = t.getAttribute('onclick') || '';
      var txt = t.textContent.trim().toLowerCase();
      if (oc.indexOf("'" + tabId + "'") !== -1 || oc.indexOf('"' + tabId + '"') !== -1 || txt === tabId || txt.startsWith(tabId)) {
        t.classList.add('active');
        t.style.borderBottomColor = 'var(--primary)';
        t.style.color = 'var(--text-1)';
        t.style.fontWeight = '800';
      }
    });

    if (tabId === 'roles') {
      if (typeof window.renderRolesTable === 'function') window.renderRolesTable();
      if (typeof window.renderUserRolesTable === 'function') window.renderUserRolesTable();
      if (typeof window.renderMemberPermsPanel === 'function') window.renderMemberPermsPanel();
    } else if (tabId === 'notifications') {
      if (typeof window.renderNotifTemplates === 'function') window.renderNotifTemplates();
      if (typeof window.renderNotifChannels === 'function') window.renderNotifChannels();
      if (typeof window.renderNotifEvents === 'function') window.renderNotifEvents();
      if (typeof window.renderNotifDelivery === 'function') window.renderNotifDelivery();
      if (typeof window.renderNotifHistory === 'function') window.renderNotifHistory();
    } else if (tabId === 'wifi') {
      populateWifiUI();
    }
  };

  // ── POPULATE ALL INPUTS FROM STATE ── //
  function populateUI() {
    function setVal(id, val) { var el = document.getElementById(id); if (el) { if (el.type === 'checkbox') el.checked = val; else el.value = val; } }

    setVal('gs-app-name', settings.appName);
    setVal('gs-org-name', settings.orgName);
    setVal('gs-dashboard', settings.dashboard);
    setVal('gs-timezone', settings.timezone);
    setVal('gs-weekstart', settings.weekStart);
    setVal('gs-dateformat', settings.dateFormat);
    setVal('gs-timeformat', settings.timeFormat);

    setVal('gs-co-name', settings.coName);
    setVal('gs-co-email', settings.coEmail);
    setVal('gs-co-phone', settings.coPhone);
    setVal('gs-co-web', settings.coWeb);
    setVal('gs-co-gst', settings.coGst);
    setVal('gs-co-addr', settings.coAddr);
    setVal('gs-co-currency', settings.coCurrency);

    if (settings.coLogo) {
      var prev = document.getElementById('co-logo-preview');
      if (prev) prev.innerHTML = '<img src="' + settings.coLogo + '" style="width:100%; height:100%; object-fit:cover; border-radius:16px;">';
    }

    setVal('gs-loc-lang', settings.locLang);
    setVal('gs-loc-currency', settings.locCurrency);
    setVal('gs-loc-numfmt', settings.locNumFmt);
    setVal('gs-loc-datefmt', settings.locDateFmt);
    setVal('gs-loc-tz', settings.locTz);

    setVal('gs-app-theme', settings.appTheme);
    setVal('gs-app-color', settings.appColor);
    var hexInp = document.getElementById('gs-app-color-text');
    if (hexInp) hexInp.value = (settings.appColor || '#10b981').toUpperCase();
    var colorLabel = document.getElementById('gs-color-label');
    if (colorLabel) colorLabel.textContent = (settings.appColor || '#10b981').toUpperCase();
    var preview = document.getElementById('gs-color-preview-badge');
    if (preview) {
      preview.style.backgroundColor = settings.appColor || '#10b981';
      preview.style.borderColor = settings.appColor || '#10b981';
    }
    document.querySelectorAll('.color-swatch-btn').forEach(function(btn) {
      var sc = btn.getAttribute('data-color');
      if (sc && sc.toLowerCase() === (settings.appColor || '').toLowerCase()) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    setVal('gs-app-sidebar', settings.appSidebar);
    setVal('gs-app-compact', settings.appCompact);
    setVal('gs-app-anims', settings.appAnims);

    setVal('gs-sec-timeout', settings.secTimeout);
    setVal('gs-sec-pwpolicy', settings.secPwPolicy);
    setVal('gs-sec-2fa', settings.sec2fa);
    setVal('gs-sec-loginnotif', settings.secLoginNotif);
    setVal('gs-sec-devtrust', settings.secDevTrust);

    // Working Hours & Days
    setVal('gs-work-start', settings.workStart);
    setVal('gs-work-end', settings.workEnd);
    setVal('gs-work-break', settings.workBreak);
    var dayIds = {Monday:'gs-day-mon',Tuesday:'gs-day-tue',Wednesday:'gs-day-wed',Thursday:'gs-day-thu',Friday:'gs-day-fri',Saturday:'gs-day-sat',Sunday:'gs-day-sun'};
    Object.keys(dayIds).forEach(function(day) {
      var el = document.getElementById(dayIds[day]);
      if (el) el.checked = (settings.workDays || []).indexOf(day) !== -1;
    });
    if (typeof updateWorkChips === 'function') updateWorkChips();
    if (typeof updateWorkSummary === 'function') updateWorkSummary();

    // Apply appearance live
    applyAppearance();

    // Populate WiFi attendance settings if on page
    if (typeof populateWifiUI === 'function') {
      populateWifiUI();
    }
  }

  // ── GATHER ALL INPUTS INTO STATE ── //
  function gatherUI() {
    function getVal(id) { var el = document.getElementById(id); if (!el) return undefined; return el.type === 'checkbox' ? el.checked : el.value; }

    var v;
    v = getVal('gs-app-name'); if (v !== undefined) settings.appName = v;
    v = getVal('gs-org-name'); if (v !== undefined) settings.orgName = v;
    v = getVal('gs-dashboard'); if (v !== undefined) settings.dashboard = v;
    v = getVal('gs-timezone'); if (v !== undefined) settings.timezone = v;
    v = getVal('gs-weekstart'); if (v !== undefined) settings.weekStart = v;
    v = getVal('gs-dateformat'); if (v !== undefined) settings.dateFormat = v;
    v = getVal('gs-timeformat'); if (v !== undefined) settings.timeFormat = v;

    v = getVal('gs-co-name'); if (v !== undefined) settings.coName = v;
    v = getVal('gs-co-email'); if (v !== undefined) settings.coEmail = v;
    v = getVal('gs-co-phone'); if (v !== undefined) settings.coPhone = v;
    v = getVal('gs-co-web'); if (v !== undefined) settings.coWeb = v;
    v = getVal('gs-co-gst'); if (v !== undefined) settings.coGst = v;
    v = getVal('gs-co-addr'); if (v !== undefined) settings.coAddr = v;
    v = getVal('gs-co-currency'); if (v !== undefined) settings.coCurrency = v;

    v = getVal('gs-loc-lang'); if (v !== undefined) settings.locLang = v;
    v = getVal('gs-loc-currency'); if (v !== undefined) settings.locCurrency = v;
    v = getVal('gs-loc-numfmt'); if (v !== undefined) settings.locNumFmt = v;
    v = getVal('gs-loc-datefmt'); if (v !== undefined) settings.locDateFmt = v;
    v = getVal('gs-loc-tz'); if (v !== undefined) settings.locTz = v;

    v = getVal('gs-app-theme'); if (v !== undefined) settings.appTheme = v;
    v = getVal('gs-app-color'); if (v !== undefined) settings.appColor = v;
    v = getVal('gs-app-sidebar'); if (v !== undefined) settings.appSidebar = v;
    v = getVal('gs-app-compact'); if (v !== undefined) settings.appCompact = v;
    v = getVal('gs-app-anims'); if (v !== undefined) settings.appAnims = v;

    v = getVal('gs-sec-timeout'); if (v !== undefined) settings.secTimeout = v;
    v = getVal('gs-sec-pwpolicy'); if (v !== undefined) settings.secPwPolicy = v;
    v = getVal('gs-sec-2fa'); if (v !== undefined) settings.sec2fa = v;
    v = getVal('gs-sec-loginnotif'); if (v !== undefined) settings.secLoginNotif = v;
    v = getVal('gs-sec-devtrust'); if (v !== undefined) settings.secDevTrust = v;

    // Working Hours & Days
    v = getVal('gs-work-start'); if (v !== undefined) settings.workStart = v;
    v = getVal('gs-work-end'); if (v !== undefined) settings.workEnd = v;
    v = getVal('gs-work-break'); if (v !== undefined) settings.workBreak = v;
    var days = [];
    document.querySelectorAll('.gs-day-cb').forEach(function(cb) { if (cb.checked) days.push(cb.value); });
    settings.workDays = days;

    saveSettings();
  }

  // ── APPLY APPEARANCE LIVE ── //
  function applyAppearance() {
    if (window.VERDE_THEME && typeof window.VERDE_THEME.applyColorPalette === 'function') {
      window.VERDE_THEME.applyColorPalette(settings.appColor);
      if (settings.appTheme) window.VERDE_THEME.applyThemeMode(settings.appTheme);
      window.VERDE_THEME.applyLayoutSettings(settings);
    } else if (settings.appColor) {
      document.documentElement.style.setProperty('--primary', settings.appColor);
    }

    // Refresh active tab line
    document.querySelectorAll('.set-tab.active').forEach(function(t) {
      t.style.borderBottomColor = 'var(--primary)';
    });

    // Refresh sidebar logo if not custom logo
    var logoEl = document.getElementById('global-sidebar-logo');
    if (logoEl && !settings.coLogo) {
      logoEl.style.background = 'var(--primary)';
    }

    // Animations toggle
    if (!settings.appAnims) {
      document.documentElement.style.setProperty('--transition-speed', '0s');
    } else {
      document.documentElement.style.removeProperty('--transition-speed');
    }
  }

  // ── REACTIVE COLOR SYSTEM HANDLER ── //
  function applyColor(hex) {
    if (!hex) return;
    hex = hex.trim();
    if (!hex.startsWith('#')) hex = '#' + hex;
    if (!/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex)) return;

    settings.appColor = hex;
    
    var colorInp = document.getElementById('gs-app-color');
    if (colorInp && colorInp.value.toLowerCase() !== hex.toLowerCase()) {
      colorInp.value = hex;
    }
    var hexInp = document.getElementById('gs-app-color-text');
    if (hexInp && hexInp.value.toUpperCase() !== hex.toUpperCase()) {
      hexInp.value = hex.toUpperCase();
    }
    var lbl = document.getElementById('gs-color-label');
    if (lbl) lbl.textContent = hex.toUpperCase();

    var preview = document.getElementById('gs-color-preview-badge');
    if (preview) {
      preview.style.backgroundColor = hex;
      preview.style.borderColor = hex;
    }

    document.querySelectorAll('.color-swatch-btn').forEach(function(btn) {
      var sc = btn.getAttribute('data-color');
      if (sc && sc.toLowerCase() === hex.toLowerCase()) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    applyAppearance();
    saveSettings();
  }

  // ── AUTO-SAVE BINDINGS ── //
  document.querySelectorAll('.gs-inp').forEach(function (inp) {
    inp.addEventListener('change', function () {
      gatherUI();
      applyAppearance();
    });
    inp.addEventListener('input', function () {
      if (inp.id === 'gs-app-color') {
        applyColor(inp.value);
      } else {
        gatherUI();
        applyAppearance();
      }
    });
  });

  // Dedicated Color Controls
  var colorPickerInp = document.getElementById('gs-app-color');
  if (colorPickerInp) {
    colorPickerInp.addEventListener('input', function() { applyColor(this.value); });
    colorPickerInp.addEventListener('change', function() { applyColor(this.value); });
  }

  var colorTextInp = document.getElementById('gs-app-color-text');
  if (colorTextInp) {
    colorTextInp.addEventListener('input', function() {
      if (this.value.length === 7 || this.value.length === 4) {
        applyColor(this.value);
      }
    });
    colorTextInp.addEventListener('change', function() {
      applyColor(this.value);
    });
  }

  document.querySelectorAll('.color-swatch-btn').forEach(function(btn) {
    btn.addEventListener('click', function(e) {
      e.preventDefault();
      var c = this.getAttribute('data-color');
      if (c) applyColor(c);
    });
  });

  // ── LOGO UPLOAD ── //
  var logoInput = document.getElementById('gs-co-logo');
  if (logoInput) {
    logoInput.addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function() {
          var canvas = document.createElement('canvas');
          var ctx = canvas.getContext('2d');
          
          var MAX_WIDTH = 256;
          var MAX_HEIGHT = 256;
          var width = img.width;
          var height = img.height;
          
          if (width > height) {
            if (width > MAX_WIDTH) {
              height = Math.round(height *= MAX_WIDTH / width);
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width = Math.round(width *= MAX_HEIGHT / height);
              height = MAX_HEIGHT;
            }
          }
          
          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);
          
          var dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          settings.coLogo = dataUrl;
          
          var prev = document.getElementById('co-logo-preview');
          if (prev) prev.innerHTML = '<img src="' + dataUrl + '" style="width:100%; height:100%; object-fit:cover; border-radius:16px;">';
          saveSettings();
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ── BACKUP ACTIONS ── //
  window.exportAppSettings = function () {
    var dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(settings, null, 2));
    var a = document.createElement('a');
    a.href = dataStr;
    a.download = 'verde_admin_settings.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (window.VerdeToast) window.VerdeToast.show('Settings Exported', 'success');
  };

  window.importAppSettings = function (e) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var file = e.target.files[0];
    if (!file) return;

    if (window.VerdeModal) {
      window.VerdeModal.confirm('Import Settings', 'This will replace all current settings with the imported file. Continue?', function () {
        var reader = new FileReader();
        reader.onload = function (ev) {
          try {
            var imported = JSON.parse(ev.target.result);
            settings = Object.assign({}, defaults, imported);
            saveSettings();
            populateUI();
            if (window.VerdeToast) window.VerdeToast.show('Settings Imported', 'success');
          } catch (err) {
            if (window.VerdeToast) window.VerdeToast.show('Invalid settings file', 'error');
          }
        };
        reader.readAsText(file);
      });
    }
  };

  window.resetAppSettings = function () {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    if (window.VerdeModal) {
      window.VerdeModal.confirm('Reset Settings', 'Are you sure you want to reset all administration settings to factory defaults? This cannot be undone.', function () {
        settings = Object.assign({}, defaults);
        saveSettings();
        populateUI();
        if (window.VerdeToast) window.VerdeToast.show('Settings Reset to Defaults', 'success');
      });
    }
  };

  // ── WORKING HOURS CHIP STYLING & SUMMARY ── //
  function updateWorkChips() {
    document.querySelectorAll('.day-toggle-chip').forEach(function(chip) {
      var cb = chip.querySelector('input[type="checkbox"]');
      var dot = chip.querySelector('.day-chip-dot');
      if (!cb) return;
      if (cb.checked) {
        chip.style.borderColor = 'var(--primary)';
        chip.style.background = 'color-mix(in srgb, var(--primary) 10%, transparent)';
        chip.style.color = 'var(--primary)';
        if (dot) dot.style.background = 'var(--primary)';
      } else {
        chip.style.borderColor = 'var(--border)';
        chip.style.background = 'transparent';
        chip.style.color = 'var(--text-3)';
        if (dot) dot.style.background = 'var(--border)';
      }
    });
  }

  function updateWorkSummary() {
    var startEl = document.getElementById('gs-work-start');
    var endEl = document.getElementById('gs-work-end');
    var breakEl = document.getElementById('gs-work-break');
    if (!startEl || !endEl || !breakEl) return;

    var sp = (startEl.value || '09:00').split(':');
    var ep = (endEl.value || '18:00').split(':');
    var startMin = parseInt(sp[0],10)*60 + parseInt(sp[1],10);
    var endMin = parseInt(ep[0],10)*60 + parseInt(ep[1],10);
    var breakMin = parseInt(breakEl.value,10) || 0;
    var totalMin = Math.max(0, endMin - startMin - breakMin);
    var h = Math.floor(totalMin / 60);
    var m = totalMin % 60;

    var dailyEl = document.getElementById('gs-work-total-val');
    if (dailyEl) dailyEl.textContent = h + 'h ' + m + 'm';

    var checkedDays = document.querySelectorAll('.gs-day-cb:checked').length;
    var weekTotal = totalMin * checkedDays;
    var wh = Math.floor(weekTotal / 60);
    var wm = weekTotal % 60;
    var weekEl = document.getElementById('gs-work-week-val');
    if (weekEl) weekEl.textContent = wh + 'h ' + wm + 'm';

    var weekSummary = document.getElementById('gs-work-week-summary');
    if (weekSummary) {
      var span = weekSummary.querySelector('span');
      if (span) span.innerHTML = 'Weekly total: <strong id="gs-work-week-val">' + wh + 'h ' + wm + 'm</strong> (' + checkedDays + ' day' + (checkedDays !== 1 ? 's' : '') + ')';
    }
  }

  // Bind day chip toggles
  document.querySelectorAll('.gs-day-cb').forEach(function(cb) {
    cb.addEventListener('change', function() {
      updateWorkChips();
      updateWorkSummary();
      gatherUI();
    });
  });

  // Bind time / break changes
  ['gs-work-start','gs-work-end','gs-work-break'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) {
      el.addEventListener('change', function() { updateWorkSummary(); gatherUI(); });
      el.addEventListener('input', function() { updateWorkSummary(); });
    }
  });

  // ── WIFI ATTENDANCE SETTINGS CONTROLLER ── //
  function isSuperAdminSettings() {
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

  function isBroadIspPattern(ip) {
    var s = String(ip || '').trim();
    if (!s) return false;
    if (s.indexOf('*') !== -1) return true;
    var m = s.match(/\/(\d+)$/);
    if (m && parseInt(m[1], 10) <= 20) return true;
    return false;
  }

  function getUiIpList() {
    var ipsEl = document.getElementById('gs-wifi-ips');
    var raw = ipsEl ? ipsEl.value : '';
    return raw.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function setUiIpList(list) {
    var ipsEl = document.getElementById('gs-wifi-ips');
    var unique = [];
    (list || []).forEach(function (item) {
      var s = String(item || '').trim();
      if (s && unique.indexOf(s) === -1) unique.push(s);
    });
    if (ipsEl) ipsEl.value = unique.join('\n');
    renderWifiIpList();
  }

  function renderWifiIpList() {
    var listEl = document.getElementById('gs-wifi-ip-list');
    var countEl = document.getElementById('gs-wifi-ip-count');
    var selectAllEl = document.getElementById('gs-wifi-select-all');
    var remSelBtn = document.getElementById('btn-remove-selected-ips');
    var remBroadBtn = document.getElementById('btn-remove-broad-ips');
    var ips = getUiIpList();
    var activeIp = window._detectedCurrentOfficeIp || (window.VERDE_WIFI_ATTENDANCE ? (window.VERDE_WIFI_ATTENDANCE.getConfig().activeOfficeIp || '') : '');

    if (countEl) countEl.textContent = ips.length + ' IP' + (ips.length === 1 ? '' : 's');
    if (selectAllEl) selectAllEl.checked = false;
    if (remSelBtn) remSelBtn.style.display = 'none';
    if (remBroadBtn) {
      var hasBroad = ips.some(isBroadIspPattern);
      remBroadBtn.style.display = hasBroad ? 'inline-flex' : 'none';
    }
    if (!listEl) return;
    if (!ips.length) {
      listEl.innerHTML = '<div style="padding:16px; text-align:center; font-size:12px; color:var(--text-3);">No Office WiFi IPs configured. Add your office IP above.</div>';
      return;
    }

    listEl.innerHTML = ips.map(function (ip, idx) {
      var isActive = activeIp && ip.toLowerCase() === String(activeIp).trim().toLowerCase();
      var isBroad = isBroadIspPattern(ip);
      var escIp = ip.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
      return '<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border-bottom:1px solid var(--border); font-size:12.5px;">' +
        '<div style="display:flex; align-items:center; gap:8px; min-width:0;">' +
          '<input type="checkbox" class="gs-wifi-ip-chk" data-ip="' + escIp + '" onchange="window.onWifiIpSelectionChange()">' +
          '<code style="font-weight:700; color:var(--text-1); font-size:12.5px;">' + escIp + '</code>' +
          (isActive ? '<span style="font-size:10px; font-weight:700; padding:1px 6px; border-radius:999px; background:rgba(16,185,129,0.12); color:#059669;">Active Office IP</span>' : '') +
          (isBroad ? '<span style="font-size:10px; font-weight:700; padding:1px 6px; border-radius:999px; background:#fef3c7; color:#b45309;">Broad ISP Range</span>' : '') +
        '</div>' +
        '<div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">' +
          (!isActive && !isBroad ? '<button type="button" onclick="window.setActiveOfficeIp(\'' + escIp + '\')" class="btn btn-ghost btn-sm" style="font-size:10.5px; padding:2px 7px; height:22px; color:var(--primary);">Set Active</button>' : '') +
          '<button type="button" onclick="window.removeWifiIp(' + idx + ')" title="Remove IP" style="border:none; background:rgba(220,38,38,0.08); color:#dc2626; width:22px; height:22px; border-radius:6px; cursor:pointer; font-weight:700; line-height:1;">&times;</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  window.onWifiIpSelectionChange = function () {
    var checked = document.querySelectorAll('.gs-wifi-ip-chk:checked');
    var remSelBtn = document.getElementById('btn-remove-selected-ips');
    if (remSelBtn) {
      remSelBtn.style.display = checked.length > 0 ? 'inline-flex' : 'none';
      remSelBtn.textContent = 'Remove Selected (' + checked.length + ')';
    }
  };

  window.toggleAllWifiIps = function (checked) {
    document.querySelectorAll('.gs-wifi-ip-chk').forEach(function (chk) { chk.checked = !!checked; });
    window.onWifiIpSelectionChange();
  };

  window.addWifiIpFromInput = function () {
    if (!isSuperAdminSettings()) {
      if (window.VerdeToast) window.VerdeToast.error('Only SuperAdmin can modify Office WiFi network settings.');
      return;
    }
    var inp = document.getElementById('gs-wifi-new-ip');
    var val = inp ? inp.value.trim() : '';
    if (!val) return;
    var list = getUiIpList();
    if (list.indexOf(val) !== -1) {
      if (window.VerdeToast) window.VerdeToast.info(val + ' is already in the list.');
      return;
    }
    list.push(val);
    setUiIpList(list);
    if (inp) inp.value = '';
    if (window.VerdeToast) window.VerdeToast.success('Added ' + val + ' — click Save WiFi Settings to apply.');
  };

  window.removeWifiIp = function (idx) {
    if (!isSuperAdminSettings()) {
      if (window.VerdeToast) window.VerdeToast.error('Only SuperAdmin can modify Office WiFi network settings.');
      return;
    }
    var list = getUiIpList();
    var removed = list.splice(idx, 1)[0];
    setUiIpList(list);
    if (removed && window.VerdeToast) window.VerdeToast.info('Removed ' + removed + ' — click Save WiFi Settings to apply.');
  };

  window.removeSelectedWifiIps = function () {
    if (!isSuperAdminSettings()) {
      if (window.VerdeToast) window.VerdeToast.error('Only SuperAdmin can modify Office WiFi network settings.');
      return;
    }
    var toRemove = {};
    document.querySelectorAll('.gs-wifi-ip-chk:checked').forEach(function (c) {
      toRemove[c.getAttribute('data-ip')] = true;
    });
    var list = getUiIpList().filter(function (ip) { return !toRemove[ip]; });
    setUiIpList(list);
    if (window.VerdeToast) window.VerdeToast.info('Selected IPs removed — click Save WiFi Settings to apply.');
  };

  window.removeBroadWifiIps = function () {
    if (!isSuperAdminSettings()) {
      if (window.VerdeToast) window.VerdeToast.error('Only SuperAdmin can modify Office WiFi network settings.');
      return;
    }
    var before = getUiIpList();
    var after = before.filter(function (ip) { return !isBroadIspPattern(ip); });
    setUiIpList(after);
    if (window.VerdeToast) window.VerdeToast.success('Removed ' + (before.length - after.length) + ' broad ISP range(s) — click Save WiFi Settings to apply.');
  };

  window.setActiveOfficeIp = function (ip) {
    if (!isSuperAdminSettings()) {
      if (window.VerdeToast) window.VerdeToast.error('Only SuperAdmin can modify Office WiFi network settings.');
      return;
    }
    window._detectedCurrentOfficeIp = ip;
    renderWifiIpList();
    if (window.VerdeToast) window.VerdeToast.success('Selected ' + ip + ' as Active Office IP — click Save WiFi Settings to apply.');
  };

  function populateWifiUI() {
    if (!window.VERDE_WIFI_ATTENDANCE) return;
    var wCfg = window.VERDE_WIFI_ATTENDANCE.getConfig();
    var enabledEl = document.getElementById('gs-wifi-enabled');
    var autoEl = document.getElementById('gs-wifi-autocheckin');
    var ssidEl = document.getElementById('gs-wifi-ssid');
    var ipsEl = document.getElementById('gs-wifi-ips');

    if (enabledEl) enabledEl.checked = (wCfg.enabled !== false);
    if (autoEl) autoEl.checked = (wCfg.autoCheckIn !== false);
    if (ssidEl) ssidEl.value = wCfg.wifiSsid || 'Verde Studios Office WiFi';
    if (ipsEl) ipsEl.value = Array.isArray(wCfg.allowedIps) ? wCfg.allowedIps.join('\n') : '';
    if (wCfg.activeOfficeIp && !window._detectedCurrentOfficeIp) {
      window._detectedCurrentOfficeIp = wCfg.activeOfficeIp;
    }

    var setVal = function (id, val) { var el = document.getElementById(id); if (el) el.value = val; };
    var setChk = function (id, val) { var el = document.getElementById(id); if (el) el.checked = val; };
    setVal('gs-att-start', wCfg.officeStartTime || '10:00');
    setVal('gs-att-end', wCfg.officeEndTime || '18:00');
    setVal('gs-att-early-snap', wCfg.earlySnapMins != null ? wCfg.earlySnapMins : 5);
    setVal('gs-att-absent-grace', wCfg.absentGraceMins != null ? wCfg.absentGraceMins : 60);
    setVal('gs-att-offline-grace', wCfg.offlineGraceMins != null ? wCfg.offlineGraceMins : 15);
    setVal('gs-att-idle-grace', wCfg.idleGraceMins != null ? wCfg.idleGraceMins : 30);
    setChk('gs-att-autocheckout-close', wCfg.autoCheckoutOnCloseEnabled !== false);
    setChk('gs-att-onsite-exempt', wCfg.onsiteExemptEnabled !== false);
    setChk('gs-att-remote-absent', wCfg.treatRemoteAsAbsent !== false);
    setChk('gs-att-superadmin-wifi', wCfg.superAdminOnlyWifi !== false);

    renderWifiIpList();

    runWifiDiagnostics();
  }

  function runWifiDiagnostics() {
    var ipValEl = document.getElementById('wifi-detected-ip-val');
    var statusValEl = document.getElementById('wifi-detected-status-val');
    var dotEl = document.getElementById('wifi-diag-dot');
    var cardEl = document.getElementById('wifi-diag-card');

    if (!window.VERDE_WIFI_ATTENDANCE) return;

    if (ipValEl) ipValEl.textContent = 'Detecting network...';
    if (statusValEl) statusValEl.textContent = 'Analyzing...';

    window.VERDE_WIFI_ATTENDANCE.detectPublicIp(true).then(function (ip) {
      if (ipValEl) ipValEl.textContent = ip || 'Unable to detect';
      var evalRes = window.VERDE_WIFI_ATTENDANCE.evaluateNetwork(ip);

      if (statusValEl) {
        if (evalRes.isCompanyWifi) {
          statusValEl.innerHTML = '<span style="color:var(--primary); font-weight:700;">Matches Company WiFi (Present)</span>';
          if (dotEl) dotEl.style.background = 'var(--primary)';
          if (cardEl) {
            cardEl.style.borderColor = 'var(--primary)';
            cardEl.style.background = 'color-mix(in srgb, var(--primary) 6%, transparent)';
          }
        } else {
          statusValEl.innerHTML = '<span style="color:var(--text-2); font-weight:700;">External / Remote Network (Remote)</span>';
          if (dotEl) dotEl.style.background = '#6366f1';
          if (cardEl) {
            cardEl.style.borderColor = 'var(--border)';
            cardEl.style.background = 'var(--surface)';
          }
        }
      }
    }).catch(function () {
      if (ipValEl) ipValEl.textContent = 'Detection failed';
      if (statusValEl) statusValEl.textContent = 'Check internet connection';
    });
  }

  window.saveWifiSettings = function () {
    if (!window.VERDE_WIFI_ATTENDANCE) return;
    var curCfg = window.VERDE_WIFI_ATTENDANCE.getConfig() || {};
    var isSuper = isSuperAdminSettings();
    var canManageWifi = isSuper || (!curCfg.superAdminOnlyWifi && window.canAccessSettingsTab && window.canAccessSettingsTab('wifi', 'Edit'));
    if (!canManageWifi) {
      if (window.VerdeToast) window.VerdeToast.error('Only SuperAdmin (or authorized role) can modify Attendance & WiFi settings.');
      return;
    }
    var enabledEl = document.getElementById('gs-wifi-enabled');
    var autoEl = document.getElementById('gs-wifi-autocheckin');
    var ssidEl = document.getElementById('gs-wifi-ssid');
    var ipsEl = document.getElementById('gs-wifi-ips');

    var rawIps = ipsEl ? ipsEl.value : '';
    var ipList = rawIps.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var getVal = function (id, fb) { var el = document.getElementById(id); return el && el.value !== '' ? el.value : fb; };
    var getChk = function (id, fb) { var el = document.getElementById(id); return el ? el.checked : fb; };

    var newConfig = {
      enabled: enabledEl ? enabledEl.checked : true,
      autoCheckIn: autoEl ? autoEl.checked : true,
      wifiSsid: ssidEl ? (ssidEl.value.trim() || 'Verde Studios Office WiFi') : 'Verde Studios Office WiFi',
      allowedIps: ipList,
      officeStartTime: getVal('gs-att-start', '10:00'),
      officeEndTime: getVal('gs-att-end', '18:00'),
      autoCheckoutTime: getVal('gs-att-end', '18:00'),
      earlySnapMins: Math.max(0, parseInt(getVal('gs-att-early-snap', '5'), 10) || 0),
      absentGraceMins: Math.max(0, parseInt(getVal('gs-att-absent-grace', '60'), 10) || 0),
      offlineGraceMins: Math.max(1, parseInt(getVal('gs-att-offline-grace', '15'), 10) || 15),
      idleGraceMins: Math.max(5, parseInt(getVal('gs-att-idle-grace', '30'), 10) || 30),
      autoCheckoutOnCloseEnabled: getChk('gs-att-autocheckout-close', true),
      onsiteExemptEnabled: getChk('gs-att-onsite-exempt', true),
      treatRemoteAsAbsent: getChk('gs-att-remote-absent', true),
      superAdminOnlyWifi: isSuper ? getChk('gs-att-superadmin-wifi', true) : (curCfg.superAdminOnlyWifi !== false)
    };
    if (window._detectedCurrentOfficeIp) {
      newConfig.activeOfficeIp = window._detectedCurrentOfficeIp;
    }

    window.VERDE_WIFI_ATTENDANCE.saveConfig(newConfig);
    runWifiDiagnostics();

    if (window.VerdeToast) {
      window.VerdeToast.success('Attendance & WiFi settings saved and synced across devices!');
    }
  };

  window.detectAndAddCurrentIp = function () {
    if (!window.VERDE_WIFI_ATTENDANCE) return;
    var ipsEl = document.getElementById('gs-wifi-ips');
    var btn = document.getElementById('btn-detect-current-ip');
    if (btn) btn.textContent = 'Detecting...';

    window.VERDE_WIFI_ATTENDANCE.detectPublicIp(true).then(function (ip) {
      if (btn) btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;"><path d="M12 2v20M2 12h20"/></svg> Detect & Add My Current IP';
      if (!ip) {
        if (window.VerdeToast) window.VerdeToast.error('Could not detect public IP address');
        return;
      }
      window._detectedCurrentOfficeIp = ip;

      if (ipsEl) {
        var existing = getUiIpList();
        if (existing.indexOf(ip) === -1) {
          existing.push(ip);
          setUiIpList(existing);
          if (window.VerdeToast) window.VerdeToast.success('Added current IP (' + ip + ') to authorized list!');
        } else {
          renderWifiIpList();
          if (window.VerdeToast) window.VerdeToast.info('Current IP (' + ip + ') is already in the list.');
        }
      }
      runWifiDiagnostics();
    }).catch(function (e) {
      if (btn) btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="margin-right:4px;"><path d="M12 2v20M2 12h20"/></svg> Detect & Add My Current IP';
      if (window.VerdeToast) window.VerdeToast.error('Failed to detect IP: ' + e.message);
    });
  };

  window.testWifiNetworkDetection = function () {
    runWifiDiagnostics();
    if (window.VerdeToast) window.VerdeToast.info('Running live network diagnostic...');
  };

  // ── INIT ── //
  loadSettings();
  populateUI();



  /* ==========================================================================
     ROLES & PERMISSIONS LOGIC
     ========================================================================== */

  var ROLES_KEY = 'verde_admin_roles';
  var USER_ROLES_KEY = 'verde_admin_user_roles';

  var modulesList = [
    'Dashboard', 'CRM & Sales', 'Projects', 'Tasks', 'Team', 'Finance', 'Marketing', 'AI Hub', 'Workspace', 'Reports', 'Settings',
    'Settings: General', 'Settings: Company', 'Settings: Localization', 'Settings: Appearance',
    'Settings: Security', 'Settings: Attendance & WiFi', 'Settings: Backup', 'Settings: Roles & Permissions', 'Settings: Notifications'
  ];

  var permsList = ['View', 'Create', 'Edit', 'Delete', 'Export', 'Manage'];

  var defaultAdminMatrix = {};
  modulesList.forEach(function(m) {
    defaultAdminMatrix[m] = { View: true, Create: true, Edit: true, Delete: true, Export: true, Manage: true };
  });

  var roles = [];
  var userRoles = [];

  function generateId() {
    return Math.random().toString(36).substr(2, 9);
  }

  function parseFsVal(v) {
    if (!v) return null;
    if (v.stringValue !== undefined) return v.stringValue;
    if (v.booleanValue !== undefined) return v.booleanValue;
    if (v.integerValue !== undefined) return Number(v.integerValue);
    if (v.doubleValue !== undefined) return Number(v.doubleValue);
    if (v.arrayValue && Array.isArray(v.arrayValue.values)) {
      return v.arrayValue.values.map(parseFsVal);
    }
    if (v.mapValue && v.mapValue.fields) {
      var obj = {};
      Object.keys(v.mapValue.fields).forEach(function (k) { obj[k] = parseFsVal(v.mapValue.fields[k]); });
      return obj;
    }
    return null;
  }

  function buildDefaultMatrixForRole(roleName) {
    var rn = String(roleName || '').toLowerCase();
    var m = {};
    var isTop = rn === 'administrator' || rn === 'superadmin' || rn === 'ceo';
    var isCoFounder = rn === 'co-founder' || rn === 'admin';
    var isMgr = rn === 'manager' || rn === 'team lead';
    modulesList.forEach(function (mod) {
      if (isTop) {
        m[mod] = { View: true, Create: true, Edit: true, Delete: true, Export: true, Manage: true };
      } else if (isCoFounder) {
        if (mod.indexOf('Settings: ') === 0) {
          var safeSub = (mod === 'Settings: Appearance' || mod === 'Settings: General' || mod === 'Settings: Notifications');
          m[mod] = { View: safeSub, Create: false, Edit: safeSub, Delete: false, Export: false, Manage: false };
        } else {
          m[mod] = { View: true, Create: true, Edit: true, Delete: mod !== 'Settings', Export: true, Manage: mod !== 'Settings' };
        }
      } else if (isMgr) {
        var isSet = mod === 'Settings' || mod.indexOf('Settings: ') === 0;
        m[mod] = { View: !isSet || mod === 'Settings: Appearance', Create: !isSet, Edit: !isSet, Delete: false, Export: !isSet, Manage: false };
      } else {
        var isEmpCore = ['Dashboard', 'Tasks', 'Projects', 'Team', 'Workspace', 'Settings: Appearance'].indexOf(mod) !== -1;
        m[mod] = { View: isEmpCore, Create: mod === 'Tasks', Edit: mod === 'Tasks', Delete: false, Export: false, Manage: false };
      }
    });
    return m;
  }

  function mergeWorkspaceRolesAndAssignments(wsList) {
    var changedRoles = false;
    var changedUR = false;

    // 1. Ensure all Workspace roles exist in `roles`
    var wsRoleNames = ['CEO', 'Co-Founder', 'Administrator', 'Manager', 'Team Lead', 'Employee', 'Intern', 'Guest'];
    try {
      var wsStoredRoles = JSON.parse(localStorage.getItem('verde_settings_roles') || '[]');
      if (Array.isArray(wsStoredRoles)) {
        wsStoredRoles.forEach(function (wr) { if (wr && wr.name && wsRoleNames.indexOf(wr.name) === -1 && wr.name !== 'Owner') wsRoleNames.push(wr.name); });
      }
    } catch (e) { }
    if (Array.isArray(wsList)) {
      wsList.forEach(function (w) { if (w && w.role && wsRoleNames.indexOf(w.role) === -1) wsRoleNames.push(w.role); });
    }

    wsRoleNames.forEach(function (rName) {
      var found = roles.find(function (r) { return r && String(r.name || '').toLowerCase() === String(rName).toLowerCase(); });
      if (!found) {
        roles.push({
          id: 'ROL-' + rName.toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 6) + '-' + Math.floor(100 + Math.random() * 899),
          name: rName,
          desc: (rName === 'Administrator' || rName === 'CEO') ? 'Full system access' : ('Synced Workspace role — ' + rName),
          status: 'Active',
          matrix: buildDefaultMatrixForRole(rName),
          source: 'workspace'
        });
        changedRoles = true;
      } else {
        // Backfill missing Settings sub-option rows without overwriting customized flags
        if (!found.matrix) { found.matrix = buildDefaultMatrixForRole(found.name); changedRoles = true; }
        else {
          var defM = buildDefaultMatrixForRole(found.name);
          modulesList.forEach(function (mod) {
            if (!found.matrix[mod]) { found.matrix[mod] = defM[mod]; changedRoles = true; }
          });
        }
      }
    });

    // Mirror back to Workspace's `verde_settings_roles` key
    try {
      var wsRolesOut = roles.map(function (r) {
        return { id: r.id, name: r.name, description: r.desc || 'System Role', status: r.status || 'Active', permissions: r.permissions || [] };
      });
      localStorage.setItem('verde_settings_roles', JSON.stringify(wsRolesOut));
    } catch (e) { }

    // 2. Sync Workspace member role assignments into `userRoles`
    if (Array.isArray(wsList)) {
      wsList.forEach(function (w) {
        if (!w || !w.employeeId) return;
        var matchedRole = roles.find(function (r) { return r && String(r.name || '').toLowerCase() === String(w.role || 'Employee').toLowerCase(); }) || roles[0];
        if (!matchedRole) return;
        var empId = String(w.employeeId);
        var existingUr = userRoles.find(function (ur) { return ur && String(ur.empId || '').toUpperCase() === empId.toUpperCase(); });
        var assignedDate = w.createdDate || (w.lastUpdated ? new Date(w.lastUpdated).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Synced');
        if (!existingUr) {
          userRoles.push({
            id: 'UR-WS-' + empId,
            empId: empId,
            empName: w.employeeName || w.name || empId,
            email: w.email || '',
            department: w.department || '',
            roleId: matchedRole.id,
            roleName: matchedRole.name,
            assignedDate: assignedDate,
            status: w.status || 'Active',
            source: 'workspace'
          });
          changedUR = true;
        } else {
          if (!existingUr.empName && (w.employeeName || w.name)) { existingUr.empName = w.employeeName || w.name; changedUR = true; }
          if (!existingUr.email && w.email) { existingUr.email = w.email; changedUR = true; }
          if (existingUr.source === 'workspace' && existingUr.roleId !== matchedRole.id) {
            existingUr.roleId = matchedRole.id;
            existingUr.roleName = matchedRole.name;
            changedUR = true;
          }
          if (existingUr.source === 'workspace' && w.status && existingUr.status !== w.status) {
            existingUr.status = w.status;
            changedUR = true;
          }
        }
      });
    }

    if (changedRoles) saveRoles();
    if (changedUR) saveUserRoles();
    if (window.renderRolesTable) window.renderRolesTable();
    if (window.renderUserRolesTable) window.renderUserRolesTable();
  }

  function loadRoles() {
    var r = localStorage.getItem(ROLES_KEY);
    if (r) {
      try { roles = JSON.parse(r) || []; } catch (e) { roles = []; }
    }
    if (!Array.isArray(roles) || roles.length === 0) {
      roles = [{
        id: 'ROL-001',
        name: 'Administrator',
        desc: 'Full system access',
        status: 'Active',
        matrix: defaultAdminMatrix
      }];
    }

    var ur = localStorage.getItem(USER_ROLES_KEY);
    if (ur) {
      try { userRoles = JSON.parse(ur) || []; } catch (e) { userRoles = []; }
    } else {
      userRoles = [];
    }

    // Immediate local merge with Workspace cache
    var localWs = [];
    try { localWs = JSON.parse(localStorage.getItem('verde_emp_workspaces') || '[]') || []; } catch (e) { localWs = []; }
    mergeWorkspaceRolesAndAssignments(localWs);

    // Fetch live from Firestore REST (works even when Firestore SDK isn't loaded)
    var fsBase = 'https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/settings/';
    var pRoles = fetch(fsBase + 'admin_roles').then(function (res) { return res.ok ? res.json() : null; }).then(function (d) {
      if (d && d.fields) {
        var val = parseFsVal(d.fields._data || d.fields.data);
        if (Array.isArray(val) && val.length > 0) {
          roles = val;
          localStorage.setItem(ROLES_KEY, JSON.stringify(roles));
        }
      }
    }).catch(function () {});

    var pUr = fetch(fsBase + 'admin_user_roles').then(function (res) { return res.ok ? res.json() : null; }).then(function (d) {
      if (d && d.fields) {
        var val = parseFsVal(d.fields._data || d.fields.data);
        if (Array.isArray(val)) {
          userRoles = val;
          localStorage.setItem(USER_ROLES_KEY, JSON.stringify(userRoles));
        }
      }
    }).catch(function () {});

    var pWs = fetch(fsBase + 'emp_workspaces').then(function (res) { return res.ok ? res.json() : null; }).then(function (d) {
      if (d && d.fields) {
        var val = parseFsVal(d.fields._data || d.fields.data);
        if (Array.isArray(val)) {
          localStorage.setItem('verde_emp_workspaces', JSON.stringify(val));
          return val;
        }
      }
      return localWs;
    }).catch(function () { return localWs; });

    Promise.all([pRoles, pUr, pWs]).then(function (res) {
      mergeWorkspaceRolesAndAssignments(res[2] || localWs);
      applySettingsTabVisibility();
    });
  }

  function saveRoles() {
    localStorage.setItem(ROLES_KEY, JSON.stringify(roles));
    window.dispatchEvent(new CustomEvent('verde:roles-updated'));
    if (window.verdeFirestore) {
      window.verdeFirestore.collection('settings').doc('admin_roles').set({
        _data: roles,
        data: roles,
        updatedAt: new Date().toISOString()
      }).catch(function(){});
    }
  }

  function saveUserRoles() {
    localStorage.setItem(USER_ROLES_KEY, JSON.stringify(userRoles));
    window.dispatchEvent(new CustomEvent('verde:permissions-updated'));
    if (window.verdeFirestore) {
      window.verdeFirestore.collection('settings').doc('admin_user_roles').set({
        _data: userRoles,
        data: userRoles,
        updatedAt: new Date().toISOString()
      }).catch(function(){});
    }
  }

  // ── RENDER ROLES TABLE ── //
  window.renderRolesTable = function() {
    var tbody = document.getElementById('roles-table-body');
    if (!tbody) return;

    var search = (document.getElementById('role-search').value || '').toLowerCase();
    var filter = document.getElementById('role-filter').value || 'All';

    var html = '';
    roles.forEach(function(role) {
      if (search && !role.name.toLowerCase().includes(search) && !role.desc.toLowerCase().includes(search)) return;
      if (filter !== 'All' && role.status !== filter) return;

      var statusBadge = role.status === 'Active' 
        ? '<span class="badge badge-success">Active</span>' 
        : '<span class="badge badge-neutral">Inactive</span>';

      html += `
        <tr style="border-bottom:1px solid var(--border); transition:background 0.2s;" onmouseover="this.style.background='var(--bg-2)'" onmouseout="this.style.background='transparent'">
          <td style="padding:16px; font-size:14px; font-weight:700; color:var(--text-1);">${role.name}</td>
          <td style="padding:16px; font-size:13px; color:var(--text-2);">${role.desc}</td>
          <td style="padding:16px;">${statusBadge}</td>
          <td style="padding:16px; text-align:right;">
            <button class="btn btn-ghost btn-sm" onclick="window.openRoleActions(event, '${role.id}')" style="padding:4px; color:var(--text-3);">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
            </button>
          </td>
        </tr>
      `;
    });

    if (!html) html = '<tr><td colspan="4" style="padding:32px; text-align:center; color:var(--text-3); font-size:14px;">No roles found</td></tr>';
    tbody.innerHTML = html;
  };

  function getLiveTeamEmployeesList() {
    try {
      var raw = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_team_employees']) || localStorage.getItem('verde_os_team_employees');
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return (window.VerdeMockData && Array.isArray(window.VerdeMockData.employees)) ? window.VerdeMockData.employees : [];
  }

  // ── RENDER USER ROLES TABLE ── //
  window.renderUserRolesTable = function() {
    var tbody = document.getElementById('user-roles-table-body');
    var roleFilterEl = document.getElementById('user-role-filter');
    if (!tbody) return;

    // Always keep role filter dropdown in sync with live roles
    if (roleFilterEl) {
      var prevFilterVal = roleFilterEl.value || 'All';
      roleFilterEl.innerHTML = '<option value="All">All Roles</option>';
      roles.forEach(function(r) {
        var opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = r.name;
        roleFilterEl.appendChild(opt);
      });
      roleFilterEl.value = prevFilterVal;
    }

    var search = ((document.getElementById('user-role-search') && document.getElementById('user-role-search').value) || '').toLowerCase();
    var filter = roleFilterEl ? roleFilterEl.value : 'All';

    var liveEmployees = getLiveTeamEmployeesList();
    var html = '';
    userRoles.forEach(function(ur) {
      var emp = liveEmployees.find(function(e) { return e && String(e.id || '').toUpperCase() === String(ur.empId || '').toUpperCase(); }) || null;
      var empName = (emp && emp.name) || ur.empName || ur.empId || 'Unknown User';
      var initials = (emp && emp.initials) || String(empName).split(' ').map(function(p) { return p[0]; }).join('').slice(0, 2).toUpperCase();
      var avUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(emp || { id: ur.empId, email: ur.email, name: empName }) : '';
      var avHtml = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(avUrl, initials) : initials;

      var role = roles.find(r => r.id === ur.roleId) || roles.find(r => ur.roleName && String(r.name || '').toLowerCase() === String(ur.roleName).toLowerCase());
      var roleName = role ? role.name : (ur.roleName || 'Deleted Role');

      if (search && !empName.toLowerCase().includes(search) && !roleName.toLowerCase().includes(search)) return;
      if (filter !== 'All' && ur.roleId !== filter) return;

      var statusBadge = ur.status === 'Active' 
        ? '<span class="badge badge-success">Active</span>' 
        : '<span class="badge badge-warning">' + (ur.status || 'Suspended') + '</span>';

      html += `
        <tr style="border-bottom:1px solid var(--border); transition:background 0.2s;" onmouseover="this.style.background='var(--bg-2)'" onmouseout="this.style.background='transparent'">
          <td style="padding:16px;">
            <div style="display:flex; align-items:center; gap:12px;">
              <div style="width:32px; height:32px; border-radius:50%; overflow:hidden; background:${avUrl ? 'transparent' : 'var(--primary)'}; color:#fff; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:700;">${avHtml}</div>
              <div>
                <div style="font-size:14px; font-weight:600; color:var(--text-1);">${empName}</div>
                <div style="font-size:11px; color:var(--text-3);">${ur.empId || ''}${ur.department ? ' · ' + ur.department : ''}</div>
              </div>
            </div>
          </td>
          <td style="padding:16px; font-size:13px; font-weight:600; color:var(--text-2);">${roleName}</td>
          <td style="padding:16px; font-size:13px; color:var(--text-3);">${ur.assignedDate || '—'}</td>
          <td style="padding:16px;">${statusBadge}</td>
          <td style="padding:16px; text-align:right; white-space:nowrap;">
            <button class="btn btn-ghost btn-sm" onclick="window.focusMemberPermissions('${ur.empId || ''}')" style="padding:4px 8px; font-size:12px; font-weight:600; color:var(--primary); margin-right:4px;">Permissions</button>
            <button class="btn btn-ghost btn-sm" onclick="window.openAssignModal('${ur.id}')" style="padding:4px; color:var(--text-3);">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
            <button class="btn btn-ghost btn-sm" onclick="window.removeUserRole('${ur.id}')" style="padding:4px; color:var(--danger); margin-left:8px;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </td>
        </tr>
      `;
    });

    if (!html) html = '<tr><td colspan="5" style="padding:32px; text-align:center; color:var(--text-3); font-size:14px;">No assignments found</td></tr>';
    tbody.innerHTML = html;
  };

  // ── ROLE CRUD ── //
  window.openRoleEditor = function(roleId = null, duplicate = false) {
    document.getElementById('roles-list-view').style.display = 'none';
    document.getElementById('roles-editor-view').style.display = 'block';

    var isEdit = roleId && !duplicate;
    document.getElementById('role-editor-title').textContent = duplicate ? 'Duplicate Role' : (isEdit ? 'Edit Role' : 'Create Role');
    
    var role = null;
    if (roleId) {
      role = roles.find(r => r.id === roleId);
    }

    document.getElementById('role-id').value = isEdit ? roleId : '';
    document.getElementById('role-name').value = role ? (duplicate ? role.name + ' (Copy)' : role.name) : '';
    document.getElementById('role-desc').value = role ? role.desc : '';
    document.getElementById('role-status').value = role ? role.status : 'Active';

    var matrixBody = document.getElementById('role-matrix-body');
    var mHtml = '';

    modulesList.forEach(function(m, idx) {
      var view = role && role.matrix && role.matrix[m] && role.matrix[m].View ? 'checked' : '';
      var create = role && role.matrix && role.matrix[m] && role.matrix[m].Create ? 'checked' : '';
      var edit = role && role.matrix && role.matrix[m] && role.matrix[m].Edit ? 'checked' : '';
      var del = role && role.matrix && role.matrix[m] && role.matrix[m].Delete ? 'checked' : '';
      var exp = role && role.matrix && role.matrix[m] && role.matrix[m].Export ? 'checked' : '';
      var manage = role && role.matrix && role.matrix[m] && role.matrix[m].Manage ? 'checked' : '';

      var isSubOpt = m.indexOf('Settings: ') === 0;
      var bg = isSubOpt ? 'rgba(0,0,138,0.025)' : (idx % 2 === 0 ? 'transparent' : 'var(--bg-2)');
      var lblStyle = isSubOpt ? 'padding:9px 16px 9px 32px; text-align:left; font-size:12.5px; font-weight:600; color:var(--text-2);' : 'padding:12px 16px; text-align:left; font-size:13px; font-weight:600; color:var(--text-1);';

      mHtml += `
        <tr style="background:${bg}; border-bottom:1px solid var(--border-light);">
          <td style="${lblStyle}">${isSubOpt ? '↳ ' + m.replace('Settings: ', '') : m}</td>
          <td><input type="checkbox" class="cb-view" data-mod="${m}" ${view}></td>
          <td><input type="checkbox" class="cb-create" data-mod="${m}" ${create}></td>
          <td><input type="checkbox" class="cb-edit" data-mod="${m}" ${edit}></td>
          <td><input type="checkbox" class="cb-del" data-mod="${m}" ${del}></td>
          <td><input type="checkbox" class="cb-exp" data-mod="${m}" ${exp}></td>
          <td><input type="checkbox" class="cb-manage" data-mod="${m}" ${manage}></td>
        </tr>
      `;
    });
    matrixBody.innerHTML = mHtml;

    
  };

  
  window.closeRoleEditor = function() {
    document.getElementById('roles-editor-view').style.display = 'none';
    document.getElementById('roles-list-view').style.display = 'block';
  };

  window.saveRole = function() {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var id = document.getElementById('role-id').value;
    var name = document.getElementById('role-name').value;
    var desc = document.getElementById('role-desc').value;
    var status = document.getElementById('role-status').value;

    if (!name.trim()) {
      if (window.VerdeToast) window.VerdeToast.show('Role Name is required', 'error');
      return;
    }

    var matrix = {};
    modulesList.forEach(function(m) {
      var tr = Array.from(document.getElementById('role-matrix-body').querySelectorAll('tr')).find(r => r.querySelector(`input[data-mod="${m}"]`));
      if (tr) {
        matrix[m] = {
          View: tr.querySelector('.cb-view').checked,
          Create: tr.querySelector('.cb-create').checked,
          Edit: tr.querySelector('.cb-edit').checked,
          Delete: tr.querySelector('.cb-del').checked,
          Export: tr.querySelector('.cb-exp').checked,
          Manage: tr.querySelector('.cb-manage').checked,
        };
      }
    });

    if (id) {
      var idx = roles.findIndex(r => r.id === id);
      if (idx > -1) {
        roles[idx].name = name;
        roles[idx].desc = desc;
        roles[idx].status = status;
        roles[idx].matrix = matrix;
      }
    } else {
      roles.push({
        id: 'ROL-' + generateId().toUpperCase(),
        name: name,
        desc: desc,
        status: status,
        matrix: matrix
      });
    }

    saveRoles();
    window.renderRolesTable();
    window.renderUserRolesTable(); // in case a role name changed
    
    // update assignment dropdown if needed
    var roleFilterEl = document.getElementById('user-role-filter');
    if (roleFilterEl) {
        roleFilterEl.innerHTML = '<option value="All">All Roles</option>';
    }

    window.closeRoleEditor();
    if (window.VerdeToast) window.VerdeToast.show(id ? 'Role Updated' : 'Role Created', 'success');
  };

  window.deleteRole = function(id) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    if (window.VerdeModal) {
      window.VerdeModal.confirm('Delete Role', 'Are you sure you want to delete this role? This will not affect active users immediately, but they will lose permissions.', function() {
        roles = roles.filter(r => r.id !== id);
        saveRoles();
        window.renderRolesTable();
        // update assignment dropdown if needed
        var roleFilterEl = document.getElementById('user-role-filter');
        if (roleFilterEl) {
            roleFilterEl.innerHTML = '<option value="All">All Roles</option>';
        }
        window.renderUserRolesTable();
        if (window.VerdeToast) window.VerdeToast.show('Role Deleted', 'success');
      });
    }
  };

  // ── USER ROLE ASSIGNMENT CRUD ── //
  window.openAssignModal = function(urId = null) {
    var modal = document.getElementById('assign-modal');
    if (!modal) return;

    document.getElementById('assign-modal-title').textContent = urId ? 'Change Assignment' : 'Assign Role';
    document.getElementById('assign-id').value = urId || '';

    var empSelect = document.getElementById('assign-employee');
    var roleSelect = document.getElementById('assign-role');

    // Populate employees from live team roster
    empSelect.innerHTML = '';
    getLiveTeamEmployeesList().forEach(function(e) {
      if (!e || !e.id) return;
      var opt = document.createElement('option');
      opt.value = e.id;
      opt.textContent = (e.name || e.id) + (e.role ? ' (' + e.role + ')' : '');
      empSelect.appendChild(opt);
    });

    // Populate roles
    roleSelect.innerHTML = '';
    roles.forEach(function(r) {
      var opt = document.createElement('option');
      opt.value = r.id;
      opt.textContent = r.name;
      roleSelect.appendChild(opt);
    });

    if (urId) {
      var ur = userRoles.find(u => u.id === urId);
      if (ur) {
        empSelect.value = ur.empId;
        roleSelect.value = ur.roleId;
        document.getElementById('assign-status').value = ur.status;
      }
    } else {
      document.getElementById('assign-status').value = 'Active';
    }

    
  };

  window.saveUserRole = function() {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var id = document.getElementById('assign-id').value;
    var empId = document.getElementById('assign-employee').value;
    var roleId = document.getElementById('assign-role').value;
    var status = document.getElementById('assign-status').value;

    if (!empId || !roleId) {
      if (window.VerdeToast) window.VerdeToast.show('Please select employee and role', 'error');
      return;
    }

    // Check for duplicates if creating new
    if (!id && userRoles.some(u => u.empId === empId)) {
      if (window.VerdeToast) window.VerdeToast.show('This employee already has a role assigned. Please edit the existing assignment.', 'error');
      return;
    }

    if (id) {
      var idx = userRoles.findIndex(u => u.id === id);
      if (idx > -1) {
        userRoles[idx].empId = empId;
        userRoles[idx].roleId = roleId;
        userRoles[idx].status = status;
      }
    } else {
      var today = new Date();
      var dateStr = today.toLocaleString('default', { month: 'short' }) + ' ' + today.getDate() + ', ' + today.getFullYear();
      
      userRoles.push({
        id: 'UR-' + generateId().toUpperCase(),
        empId: empId,
        roleId: roleId,
        assignedDate: dateStr,
        status: status
      });
    }

    saveUserRoles();
    // Mirror role change back to Workspace `verde_emp_workspaces` & Firestore
    try {
      var assignedRoleObj = roles.find(function (r) { return r.id === roleId; });
      if (assignedRoleObj) {
        var wsList = JSON.parse(localStorage.getItem('verde_emp_workspaces') || '[]') || [];
        var wsIdx = wsList.findIndex(function (w) { return w && String(w.employeeId || '').toUpperCase() === String(empId || '').toUpperCase(); });
        if (wsIdx >= 0) {
          wsList[wsIdx].role = assignedRoleObj.name;
          wsList[wsIdx].status = status;
          localStorage.setItem('verde_emp_workspaces', JSON.stringify(wsList));
          if (window.verdeFirestore) {
            window.verdeFirestore.collection('settings').doc('emp_workspaces').set({
              _data: wsList,
              data: wsList,
              updatedAt: new Date().toISOString()
            }).catch(function () {});
          }
        }
      }
    } catch (e) { }
    window.renderUserRolesTable();
    document.getElementById('assign-modal').style.display = 'none';
    if (window.VerdeToast) window.VerdeToast.show('Assignment Saved', 'success');
  };

  window.removeUserRole = function(id) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    if (window.VerdeModal) {
      window.VerdeModal.confirm('Remove Assignment', 'Are you sure you want to remove this role assignment? The employee will lose access.', function() {
        userRoles = userRoles.filter(u => u.id !== id);
        saveUserRoles();
        window.renderUserRolesTable();
        if (window.VerdeToast) window.VerdeToast.show('Assignment Removed', 'success');
      });
    }
  };

  // ── EXTERNAL ACTION MENU (Unclipped) ── //
  var currentActionRole = null;
  var actionMenuEl = null;

  function createActionMenu() {
    if (actionMenuEl) return;
    actionMenuEl = document.createElement('div');
    actionMenuEl.style.position = 'absolute';
    actionMenuEl.style.background = 'var(--bg-1)';
    actionMenuEl.style.border = '1px solid var(--border)';
    actionMenuEl.style.borderRadius = '8px';
    actionMenuEl.style.boxShadow = '0 10px 25px rgba(0,0,0,0.1)';
    actionMenuEl.style.zIndex = '99999';
    actionMenuEl.style.display = 'none';
    actionMenuEl.style.minWidth = '140px';
    actionMenuEl.style.padding = '8px 0';
    
    actionMenuEl.innerHTML = `
      <div onclick="window.closeActionMenu(); window.openRoleEditor(currentActionRole)" style="padding:10px 16px; font-size:13px; font-weight:600; color:var(--text-1); cursor:pointer; display:flex; gap:8px; align-items:center;" onmouseover="this.style.background='var(--bg-2)'" onmouseout="this.style.background='transparent'">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg> View
      </div>
      <div onclick="window.closeActionMenu(); window.openRoleEditor(currentActionRole)" style="padding:10px 16px; font-size:13px; font-weight:600; color:var(--text-1); cursor:pointer; display:flex; gap:8px; align-items:center;" onmouseover="this.style.background='var(--bg-2)'" onmouseout="this.style.background='transparent'">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg> Edit
      </div>
      <div onclick="window.closeActionMenu(); window.openRoleEditor(currentActionRole, true)" style="padding:10px 16px; font-size:13px; font-weight:600; color:var(--text-1); cursor:pointer; display:flex; gap:8px; align-items:center;" onmouseover="this.style.background='var(--bg-2)'" onmouseout="this.style.background='transparent'">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg> Duplicate
      </div>
      <div style="height:1px; background:var(--border); margin:4px 0;"></div>
      <div onclick="window.closeActionMenu(); window.deleteRole(currentActionRole)" style="padding:10px 16px; font-size:13px; font-weight:600; color:var(--danger); cursor:pointer; display:flex; gap:8px; align-items:center;" onmouseover="this.style.background='var(--danger-10)'" onmouseout="this.style.background='transparent'">
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg> Delete
      </div>
    `;
    document.body.appendChild(actionMenuEl);

    document.addEventListener('click', function(e) {
      if (actionMenuEl && actionMenuEl.style.display === 'block' && !e.target.closest('.action-btn')) {
        actionMenuEl.style.display = 'none';
      }
    });
  }

  window.openRoleActions = function(e, id) {
    e.stopPropagation();
    currentActionRole = id;
    if (!actionMenuEl) createActionMenu();
    
    var rect = e.currentTarget.getBoundingClientRect();
    actionMenuEl.style.top = (rect.bottom + window.scrollY + 5) + 'px';
    actionMenuEl.style.left = (rect.right + window.scrollX - 140) + 'px'; // align right
    actionMenuEl.style.display = 'block';
    e.currentTarget.classList.add('action-btn'); // for click outside logic
  };

  window.closeActionMenu = function() {
    if (actionMenuEl) actionMenuEl.style.display = 'none';
  };

  // ── INIT ROLES ── //
  loadRoles();
  setTimeout(function() {
    window.renderRolesTable();
    window.renderUserRolesTable();
  }, 100);

// ==========================================
// NOTIFICATIONS MODULE
// ==========================================

var notifStorageKey = 'verde_admin_notifications';

var DEFAULT_NOTIF_EVENTS = [
  // Tasks
  { name: "Task Created", category: "Tasks", enabled: true },
  { name: "Task Assigned", category: "Tasks", enabled: true },
  { name: "Task Edited / Updated", category: "Tasks", enabled: true },
  { name: "Task Status Changed", category: "Tasks", enabled: true },
  { name: "Task Priority Changed", category: "Tasks", enabled: true },
  { name: "Task Completed", category: "Tasks", enabled: true },
  { name: "Task Deleted", category: "Tasks", enabled: true },
  { name: "Task Reminder", category: "Tasks", enabled: true },
  { name: "Dependency Unblocked", category: "Tasks", enabled: true },
  { name: "Subtask Added", category: "Tasks", enabled: true },
  { name: "Subtask Completed / Reopened", category: "Tasks", enabled: true },
  { name: "Task Comment Added", category: "Tasks", enabled: true },
  { name: "Task Attachment Uploaded", category: "Tasks", enabled: true },

  // CRM & Sales
  { name: "New Lead", category: "CRM & Sales", enabled: true },
  { name: "Lead Updated", category: "CRM & Sales", enabled: true },
  { name: "Lead Converted to Client", category: "CRM & Sales", enabled: true },
  { name: "Lead Deleted", category: "CRM & Sales", enabled: false },
  { name: "Client Created", category: "CRM & Sales", enabled: true },
  { name: "Partner Added", category: "CRM & Sales", enabled: true },
  { name: "Partner Updated", category: "CRM & Sales", enabled: false },
  { name: "Proposal Created", category: "CRM & Sales", enabled: true },
  { name: "Meeting Scheduled", category: "CRM & Sales", enabled: true },
  { name: "Meeting Updated", category: "CRM & Sales", enabled: true },
  { name: "Meeting Cancelled", category: "CRM & Sales", enabled: true },

  // Mail & Outreach
  { name: "Mail Reply Received", category: "Mail & Outreach", enabled: true },
  { name: "New Inbound Email", category: "Mail & Outreach", enabled: true },
  { name: "Cold Mail Sent", category: "Mail & Outreach", enabled: false },
  { name: "Mail Follow-up Reminder", category: "Mail & Outreach", enabled: true },

  // Projects
  { name: "Project Created", category: "Projects", enabled: true },
  { name: "Project Updated", category: "Projects", enabled: true },
  { name: "Project Status Updated", category: "Projects", enabled: true },
  { name: "Project Removed", category: "Projects", enabled: true },
  { name: "Milestone Completed", category: "Projects", enabled: true },
  { name: "Milestone Updated", category: "Projects", enabled: true },
  { name: "Milestone Removed", category: "Projects", enabled: true },
  { name: "Project Note Added", category: "Projects", enabled: true },
  { name: "Project File Uploaded", category: "Projects", enabled: true },

  // Team, Attendance & Chat
  { name: "Team Member Added", category: "Team & Attendance", enabled: true },
  { name: "Team Member Updated", category: "Team & Attendance", enabled: true },
  { name: "Team Member Invited", category: "Team & Attendance", enabled: true },
  { name: "Team Member Removed", category: "Team & Attendance", enabled: true },
  { name: "Attendance Recorded", category: "Team & Attendance", enabled: true },
  { name: "Attendance Check-Out", category: "Team & Attendance", enabled: true },
  { name: "Attendance Record Deleted", category: "Team & Attendance", enabled: false },
  { name: "Leave Request", category: "Team & Attendance", enabled: true },
  { name: "Leave Approved", category: "Team & Attendance", enabled: true },
  { name: "Leave Rejected", category: "Team & Attendance", enabled: true },
  { name: "Leave Cancelled", category: "Team & Attendance", enabled: true },
  { name: "Leave Request Removed", category: "Team & Attendance", enabled: false },
  { name: "Team Chat Message", category: "Team & Attendance", enabled: true },

  // Finance
  { name: "Invoice Paid / Payment Received", category: "Finance", enabled: true },
  { name: "Expense Added", category: "Finance", enabled: true },
  { name: "Transaction Removed", category: "Finance", enabled: true },
  { name: "Payroll Generated", category: "Finance", enabled: true },

  // Marketing, Reports & AI
  { name: "Campaign Published", category: "Marketing & AI", enabled: true },
  { name: "Report Generated", category: "Marketing & AI", enabled: true },
  { name: "AI Workflow Finished", category: "Marketing & AI", enabled: true },
  { name: "Datas Sheet Updated", category: "Marketing & AI", enabled: false },

  // Admin & System
  { name: "Member Signed In", category: "System & Admin", enabled: false },
  { name: "Session Revoked", category: "System & Admin", enabled: true },
  { name: "Login Permission Toggled", category: "System & Admin", enabled: true },
  { name: "Settings Changed", category: "System & Admin", enabled: false },
  { name: "Role Changed", category: "System & Admin", enabled: false },
  { name: "Permission Changed", category: "System & Admin", enabled: false },
  { name: "System Backup", category: "System & Admin", enabled: true }
];

var notifData = JSON.parse(localStorage.getItem(notifStorageKey));
if (!notifData) {
  notifData = {
    templates: [
      { id: "NT-001", title: "System Alert", category: "System", message: "A system event has occurred.", priority: "High", status: "Active" },
      { id: "NT-002", title: "Welcome Onboard", category: "Onboarding", message: "Welcome to VERDE OS!", priority: "Medium", status: "Active" }
    ],
    channels: [
      { name: "Email", enabled: true, isDefault: true },
      { name: "In-App", enabled: true, isDefault: true },
      { name: "SMS", enabled: false, isDefault: false },
      { name: "Push", enabled: false, isDefault: false },
      { name: "Webhook", enabled: false, isDefault: false }
    ],
    events: DEFAULT_NOTIF_EVENTS.map(function (ev) { return { name: ev.name, category: ev.category, enabled: ev.enabled }; }),
    deliveryRule: "Instant",
    history: [
      { id: "NH-001", date: "2026-08-04", title: "System Backup Complete", recipient: "Admin User", channel: "Email", priority: "Low", status: "Sent" },
      { id: "NH-002", date: "2026-08-03", title: "New Lead Assigned", recipient: "Sales Team", channel: "In-App", priority: "Medium", status: "Sent" },
      { id: "NH-003", date: "2026-08-02", title: "Failed Login Attempt", recipient: "Admin User", channel: "Email", priority: "Critical", status: "Pending" }
    ]
  };
  localStorage.setItem(notifStorageKey, JSON.stringify(notifData));
} else {
  // Merge any newly added system events while preserving saved user preferences
  var existingByName = {};
  (notifData.events || []).forEach(function (ev) {
    if (ev && ev.name) existingByName[ev.name.toLowerCase()] = ev;
  });
  var legacyAliasMap = {
    'invoice paid': 'Invoice Paid / Payment Received',
    'task updated': 'Task Edited / Updated',
    'member updated': 'Team Member Updated',
    'member removed': 'Team Member Removed',
    'file uploaded': 'Project File Uploaded'
  };
  var mergedEvents = DEFAULT_NOTIF_EVENTS.map(function (defEv) {
    var existing = existingByName[defEv.name.toLowerCase()];
    if (!existing) {
      for (var oldKey in legacyAliasMap) {
        if (legacyAliasMap[oldKey] === defEv.name && existingByName[oldKey]) {
          existing = existingByName[oldKey];
          break;
        }
      }
    }
    return {
      name: defEv.name,
      category: defEv.category,
      enabled: existing ? Boolean(existing.enabled) : defEv.enabled
    };
  });
  // Preserve any custom user-added event names not in DEFAULT_NOTIF_EVENTS
  var defaultNames = {};
  DEFAULT_NOTIF_EVENTS.forEach(function (d) { defaultNames[d.name.toLowerCase()] = true; });
  (notifData.events || []).forEach(function (ev) {
    if (ev && ev.name && !defaultNames[ev.name.toLowerCase()] && !legacyAliasMap[ev.name.toLowerCase()]) {
      mergedEvents.push({ name: ev.name, category: ev.category || 'Custom', enabled: Boolean(ev.enabled) });
    }
  });
  notifData.events = mergedEvents;
  localStorage.setItem(notifStorageKey, JSON.stringify(notifData));
}

function saveNotifData() {
  localStorage.setItem(notifStorageKey, JSON.stringify(notifData));
}

// ------------------------------------------
// NOTIFICATION TEMPLATES
// ------------------------------------------
window.renderNotifTemplates = function() {
  const tbody = document.getElementById('notif-templates-body');
  if (!tbody) return;
  let html = '';
  if (notifData.templates.length === 0) {
    html = `<tr><td colspan="5" style="padding:24px; text-align:center; color:var(--text-3);">No templates found.</td></tr>`;
  } else {
    notifData.templates.forEach(t => {
      let badgeColor = 'var(--primary)';
      if (t.priority === 'Critical') badgeColor = '#ff4d4f';
      if (t.priority === 'High') badgeColor = '#faad14';
      if (t.priority === 'Low') badgeColor = 'var(--text-3)';
      
      let statusColor = t.status === 'Active' ? '#52c41a' : 'var(--text-3)';

      html += `
        <tr style="border-bottom:1px solid var(--border-light);">
          <td style="padding:16px; font-size:13px; font-weight:600; color:var(--text-1);">${t.title}</td>
          <td style="padding:16px; font-size:13px; color:var(--text-2);">${t.category}</td>
          <td style="padding:16px; font-size:13px;"><span style="background:${badgeColor}20; color:${badgeColor}; padding:4px 8px; border-radius:4px; font-weight:700; font-size:11px;">${t.priority}</span></td>
          <td style="padding:16px; font-size:13px;"><span style="color:${statusColor}; font-weight:600;">${t.status}</span></td>
          <td style="padding:16px; position:relative; text-align:right;">
            <button class="btn btn-ghost" onclick="window.toggleActionMenu(event, 'notif-tpl-action-${t.id}')" style="padding:4px;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
            </button>
            <div id="notif-tpl-action-${t.id}" class="action-menu" style="display:none; position:fixed; background:var(--bg-1); border:1px solid var(--border); border-radius:8px; box-shadow:0 4px 12px rgba(0,0,0,0.1); padding:8px; z-index:99999; width:140px; text-align:left;">
              <div class="action-item" onclick="window.openNotifTemplateModal('${t.id}')">Edit</div>
              <div class="action-item" onclick="window.openNotifTemplateModal('${t.id}', true)">Duplicate</div>
              <div class="action-item" style="color:#ff4d4f;" onclick="window.deleteNotifTemplate('${t.id}')">Delete</div>
            </div>
          </td>
        </tr>
      `;
    });
  }
  tbody.innerHTML = html;
};

window.openNotifTemplateModal = function(id = null, duplicate = false) {
  const modal = document.getElementById('notif-template-modal');
  if (!modal) return;
  document.getElementById('notif-template-modal-title').innerText = id && !duplicate ? 'Edit Template' : 'Create Template';
  
  if (id) {
    const t = notifData.templates.find(x => x.id === id);
    if (t) {
      document.getElementById('notif-tpl-id').value = duplicate ? '' : t.id;
      document.getElementById('notif-tpl-title').value = t.title + (duplicate ? ' (Copy)' : '');
      document.getElementById('notif-tpl-category').value = t.category;
      document.getElementById('notif-tpl-status').value = t.status;
      document.getElementById('notif-tpl-priority').value = t.priority;
      document.getElementById('notif-tpl-message').value = t.message;
    }
  } else {
    document.getElementById('notif-tpl-id').value = '';
    document.getElementById('notif-tpl-title').value = '';
    document.getElementById('notif-tpl-category').value = '';
    document.getElementById('notif-tpl-status').value = 'Active';
    document.getElementById('notif-tpl-priority').value = 'Medium';
    document.getElementById('notif-tpl-message').value = '';
  }
  modal.style.display = 'flex';
};

window.saveNotifTemplate = function() {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
  const id = document.getElementById('notif-tpl-id').value;
  const title = document.getElementById('notif-tpl-title').value.trim();
  const category = document.getElementById('notif-tpl-category').value.trim();
  const status = document.getElementById('notif-tpl-status').value;
  const priority = document.getElementById('notif-tpl-priority').value;
  const message = document.getElementById('notif-tpl-message').value.trim();

  if (!title) {
    if (window.VerdeToast) window.VerdeToast.show('Title is required.', 'error');
    return;
  }

  if (id) {
    const idx = notifData.templates.findIndex(x => x.id === id);
    if (idx !== -1) {
      notifData.templates[idx] = { id, title, category, status, priority, message };
    }
  } else {
    const newId = 'NT-' + Math.random().toString(36).substr(2, 6).toUpperCase();
    notifData.templates.push({ id: newId, title, category, status, priority, message });
  }

  saveNotifData();
  window.renderNotifTemplates();
  document.getElementById('notif-template-modal').style.display = 'none';
  if (window.VerdeToast) window.VerdeToast.show('Template saved.', 'success');
};

window.deleteNotifTemplate = function(id) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
  if (window.VerdeModal && window.VerdeModal.confirm) {
    window.VerdeModal.confirm('Delete Template', 'Are you sure you want to delete this template?', () => {
      notifData.templates = notifData.templates.filter(x => x.id !== id);
      saveNotifData();
      window.renderNotifTemplates();
      if (window.VerdeToast) window.VerdeToast.show('Template deleted.', 'success');
    });
  } else {
    if(confirm("Are you sure?")) {
      notifData.templates = notifData.templates.filter(x => x.id !== id);
      saveNotifData();
      window.renderNotifTemplates();
    }
  }
};

// ------------------------------------------
// CHANNELS & EVENTS
// ------------------------------------------
window.renderNotifChannels = function() {
  const cont = document.getElementById('notif-channels-body');
  if (!cont) return;
  let html = `<div style="display:flex; flex-direction:column; gap:16px;">`;
  notifData.channels.forEach((c, idx) => {
    html += `
      <div style="display:flex; justify-content:space-between; align-items:center; padding-bottom:12px; border-bottom:1px solid var(--border-light);">
        <div style="font-size:13px; font-weight:600; color:var(--text-1);">${c.name}</div>
        <div style="display:flex; gap:24px;">
          <label style="display:flex; align-items:center; gap:8px; font-size:12px; color:var(--text-2); cursor:pointer;">
            <input type="checkbox" onchange="window.updateChannel(${idx}, 'enabled', this.checked)" ${c.enabled ? 'checked' : ''}>
            Enabled
          </label>
          <label style="display:flex; align-items:center; gap:8px; font-size:12px; color:var(--text-2); cursor:pointer;">
            <input type="checkbox" onchange="window.updateChannel(${idx}, 'isDefault', this.checked)" ${c.isDefault ? 'checked' : ''}>
            Default
          </label>
        </div>
      </div>
    `;
  });
  html += `</div>`;
  cont.innerHTML = html;
};

window.updateChannel = function(idx, field, val) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
  notifData.channels[idx][field] = val;
  saveNotifData();
  if (window.VerdeToast) window.VerdeToast.show('Channel settings updated.', 'success');
};

var notifEventsSearchQuery = '';

window.filterNotifEvents = function(val) {
  notifEventsSearchQuery = String(val || '').trim().toLowerCase();
  window.renderNotifEvents();
};

window.toggleAllNotifEvents = function(enabled) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
  notifData.events.forEach(function (ev) { ev.enabled = Boolean(enabled); });
  saveNotifData();
  window.renderNotifEvents();
  if (window.VerdeToast) window.VerdeToast.show((enabled ? 'Enabled' : 'Disabled') + ' all notification events.', 'success');
};

window.toggleNotifCategory = function(categoryName, enabled) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
  notifData.events.forEach(function (ev) {
    if ((ev.category || 'General') === categoryName) ev.enabled = Boolean(enabled);
  });
  saveNotifData();
  window.renderNotifEvents();
  if (window.VerdeToast) window.VerdeToast.show(categoryName + ' events ' + (enabled ? 'enabled.' : 'disabled.'), 'success');
};

window.renderNotifEvents = function() {
  const cont = document.getElementById('notif-events-body');
  if (!cont) return;
  const enabledCount = notifData.events.filter(function (e) { return e.enabled; }).length;
  const totalCount = notifData.events.length;
  const q = notifEventsSearchQuery;

  const grouped = {};
  const categoryOrder = [];
  notifData.events.forEach(function (e, idx) {
    const cat = e.category || 'General';
    if (q && e.name.toLowerCase().indexOf(q) === -1 && cat.toLowerCase().indexOf(q) === -1) return;
    if (!grouped[cat]) {
      grouped[cat] = [];
      categoryOrder.push(cat);
    }
    grouped[cat].push({ ev: e, idx: idx });
  });

  let html = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
      <input type="search" id="notif-events-search" class="form-input" value="${notifEventsSearchQuery.replace(/"/g, '&quot;')}" oninput="window.filterNotifEvents(this.value)" placeholder="Search events (e.g. Task, Lead, Mail)..." style="flex:1 1 180px; min-width:150px; height:32px; font-size:12px; padding:4px 10px;" />
      <div style="display:flex; align-items:center; gap:6px;">
        <span style="font-size:11px; font-weight:700; color:var(--text-3); margin-right:4px;">${enabledCount}/${totalCount} on</span>
        <button type="button" class="btn btn-sm btn-secondary" onclick="window.toggleAllNotifEvents(true)" style="padding:4px 9px; font-size:11px;">All On</button>
        <button type="button" class="btn btn-sm btn-ghost" onclick="window.toggleAllNotifEvents(false)" style="padding:4px 9px; font-size:11px; border:1px solid var(--border);">All Off</button>
      </div>
    </div>
    <div style="display:flex; flex-direction:column; gap:14px; max-height:420px; overflow-y:auto; padding-right:8px;">
  `;

  if (categoryOrder.length === 0) {
    html += `<div style="padding:20px; text-align:center; font-size:12px; color:var(--text-3);">No matching events found.</div>`;
  } else {
    categoryOrder.forEach(function (cat) {
      const rows = grouped[cat];
      const allCatOn = rows.every(function (r) { return r.ev.enabled; });
      const safeCatAttr = cat.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      html += `
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; padding:5px 8px; border-radius:6px; background:var(--bg-2); margin-bottom:8px;">
            <span style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.05em; color:var(--text-2);">${cat} (${rows.length})</span>
            <button type="button" onclick="window.toggleNotifCategory('${safeCatAttr}', ${!allCatOn})" style="border:none; background:transparent; color:var(--primary); font-size:11px; font-weight:700; cursor:pointer; padding:0;">${allCatOn ? 'Disable group' : 'Enable group'}</button>
          </div>
          <div style="display:flex; flex-direction:column; gap:10px; padding:0 4px;">
      `;
      rows.forEach(function (item) {
        const e = item.ev;
        html += `
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div style="font-size:13px; font-weight:600; color:var(--text-1);">${e.name}</div>
            <label style="display:flex; align-items:center; cursor:pointer;">
              <input type="checkbox" onchange="window.updateEvent(${item.idx}, this.checked)" ${e.enabled ? 'checked' : ''}>
            </label>
          </div>
        `;
      });
      html += `</div></div>`;
    });
  }

  html += `</div>`;
  cont.innerHTML = html;
  if (q) {
    const inp = document.getElementById('notif-events-search');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
};

window.updateEvent = function(idx, val) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
  notifData.events[idx].enabled = val;
  saveNotifData();
  window.renderNotifEvents();
  if (window.VerdeToast) window.VerdeToast.show('Event settings updated.', 'success');
};

// ------------------------------------------
// DELIVERY RULES
// ------------------------------------------
window.renderNotifDelivery = function() {
  const radios = document.getElementsByName('notif-delivery');
  radios.forEach(r => {
    if (r.value === notifData.deliveryRule) {
      r.checked = true;
    }
  });
};

window.saveNotifDelivery = function() {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
  const radios = document.getElementsByName('notif-delivery');
  let val = 'Instant';
  radios.forEach(r => { if(r.checked) val = r.value; });
  notifData.deliveryRule = val;
  saveNotifData();
  if (window.VerdeToast) window.VerdeToast.show('Delivery rule updated.', 'success');
};

// ------------------------------------------
// NOTIFICATION HISTORY
// ------------------------------------------
window.renderNotifHistory = function() {
  const tbody = document.getElementById('notif-hist-body');
  if (!tbody) return;
  
  const search = (document.getElementById('notif-hist-search')?.value || '').toLowerCase();
  const pri = document.getElementById('notif-hist-filter-pri')?.value || 'All';
  const stat = document.getElementById('notif-hist-filter-stat')?.value || 'All';
  const chan = document.getElementById('notif-hist-filter-chan')?.value || 'All';

  let filtered = notifData.history.filter(h => {
    if (search && !h.title.toLowerCase().includes(search) && !h.recipient.toLowerCase().includes(search)) return false;
    if (pri !== 'All' && h.priority !== pri) return false;
    if (stat !== 'All' && h.status !== stat) return false;
    if (chan !== 'All' && h.channel !== chan) return false;
    return true;
  });

  let html = '';
  if (filtered.length === 0) {
    html = `<tr><td colspan="7" style="padding:24px; text-align:center; color:var(--text-3);">No history found.</td></tr>`;
  } else {
    filtered.forEach(h => {
      let badgeColor = 'var(--primary)';
      if (h.priority === 'Critical') badgeColor = '#ff4d4f';
      if (h.priority === 'High') badgeColor = '#faad14';
      if (h.priority === 'Low') badgeColor = 'var(--text-3)';
      
      let statusColor = h.status === 'Sent' ? '#52c41a' : (h.status === 'Failed' ? '#ff4d4f' : '#faad14');

      html += `
        <tr style="border-bottom:1px solid var(--border-light);">
          <td style="padding:16px; font-size:13px; color:var(--text-2);">${h.date}</td>
          <td style="padding:16px; font-size:13px; font-weight:600; color:var(--text-1);">${h.title}</td>
          <td style="padding:16px; font-size:13px; color:var(--text-2);">${h.recipient}</td>
          <td style="padding:16px; font-size:13px; color:var(--text-2);">${h.channel}</td>
          <td style="padding:16px; font-size:13px;"><span style="background:${badgeColor}20; color:${badgeColor}; padding:4px 8px; border-radius:4px; font-weight:700; font-size:11px;">${h.priority}</span></td>
          <td style="padding:16px; font-size:13px;"><span style="color:${statusColor}; font-weight:600;">${h.status}</span></td>
          <td style="padding:16px; position:relative; text-align:right;">
            <button class="btn btn-ghost" onclick="window.toggleActionMenu(event, 'notif-hist-action-${h.id}')" style="padding:4px;">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
            </button>
            <div id="notif-hist-action-${h.id}" class="action-menu" style="display:none; position:fixed; background:var(--bg-1); border:1px solid var(--border); border-radius:8px; box-shadow:0 4px 12px rgba(0,0,0,0.1); padding:8px; z-index:99999; width:120px; text-align:left;">
              <div class="action-item" onclick="if(window.VerdeToast) window.VerdeToast.show('Viewing details...', 'info');">View</div>
              <div class="action-item" onclick="window.resendNotifHistory('${h.id}')">Resend</div>
              <div class="action-item" style="color:#ff4d4f;" onclick="window.deleteNotifHistory('${h.id}')">Delete</div>
            </div>
          </td>
        </tr>
      `;
    });
  }
  tbody.innerHTML = html;
};

window.resendNotifHistory = function(id) {
  if (window.VerdeToast) window.VerdeToast.show('Notification resent.', 'success');
};

window.deleteNotifHistory = function(id) {
  if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('settings_edit')) { if(window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
  if (window.VerdeModal && window.VerdeModal.confirm) {
    window.VerdeModal.confirm('Delete History', 'Are you sure you want to delete this record?', () => {
      notifData.history = notifData.history.filter(x => x.id !== id);
      saveNotifData();
      window.renderNotifHistory();
      if (window.VerdeToast) window.VerdeToast.show('Record deleted.', 'success');
    });
  } else {
    if(confirm("Are you sure?")) {
      notifData.history = notifData.history.filter(x => x.id !== id);
      saveNotifData();
      window.renderNotifHistory();
    }
  }
};

  // ── NOTIFICATIONS & LISTENERS INIT ── //
  function initNotifications() {
    if (typeof window.renderNotifTemplates === 'function') window.renderNotifTemplates();
    if (typeof window.renderNotifChannels === 'function') window.renderNotifChannels();
    if (typeof window.renderNotifEvents === 'function') window.renderNotifEvents();
    if (typeof window.renderNotifDelivery === 'function') window.renderNotifDelivery();
    if (typeof window.renderNotifHistory === 'function') window.renderNotifHistory();
  }


  // Logo file upload handler
  var logoInput = document.getElementById('gs-co-logo');
  if (logoInput) {
    logoInput.addEventListener('change', function(e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function(ev) {
        settings.coLogo = ev.target.result;
        var prev = document.getElementById('co-logo-preview');
        if (prev) {
          prev.innerHTML = '<img src="' + settings.coLogo + '" style="width:100%; height:100%; object-fit:cover; border-radius:16px;">';
        }
        saveSettings();
        if (window.VerdeToast) window.VerdeToast.show('Company logo updated', 'success');
      };
      reader.readAsDataURL(file);
    });
  }

  // ── MEMBER PERMISSIONS PANEL (Synced 2-Way with Workspace `settings/permissions`) ── //
  var MP_MODULES = [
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

  var MP_ACTIONS = [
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

  var _mpPermsCache = null;

  function toFsVal(val) {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
    if (typeof val === 'string') return { stringValue: val };
    if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsVal) } };
    if (typeof val === 'object') {
      var f = {};
      Object.keys(val).forEach(function (k) { f[k] = toFsVal(val[k]); });
      return { mapValue: { fields: f } };
    }
    return { stringValue: String(val) };
  }

  function getWorkspaceMembersForPerms() {
    var wsList = [];
    try { wsList = JSON.parse(localStorage.getItem('verde_emp_workspaces') || '[]') || []; } catch (e) { }
    if (!wsList.length) {
      getLiveTeamEmployeesList().forEach(function (e) {
        if (!e || !e.id) return;
        wsList.push({ id: 'WS-' + e.id, employeeId: e.id, employeeName: e.name, name: e.name + ' Workspace', role: e.role || 'Employee', email: e.email || '', department: e.department || '' });
      });
    }
    return wsList.filter(function (w) { return w && (w.employeeId || w.id); });
  }

  function readAllPermsLocal() {
    if (_mpPermsCache) return _mpPermsCache;
    var allPerms = {};
    try {
      var raw = localStorage.getItem('verde_permissions');
      if (raw) allPerms = JSON.parse(raw) || {};
      if (allPerms && allPerms._data && typeof allPerms._data === 'object' && !Array.isArray(allPerms._data)) {
        allPerms = Object.assign({}, allPerms._data, allPerms);
      }
    } catch (e) { }
    return allPerms;
  }

  function fetchCloudPermsIfNeeded() {
    return fetch('https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/settings/permissions')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.fields) {
          var val = parseFsVal(d.fields._data || d.fields.data);
          if (val && typeof val === 'object' && !Array.isArray(val)) {
            _mpPermsCache = val;
            try { localStorage.setItem('verde_permissions', JSON.stringify(val)); } catch (e) { }
          }
        }
      }).catch(function () {});
  }

  function findUserPermsInMap(w, allPerms) {
    var cands = [
      w.userId, w.email, w.employeeId, w.id, w.employeeName, w.name,
      w.userId ? w.userId.toLowerCase() : null,
      w.email ? w.email.toLowerCase() : null,
      w.employeeId ? w.employeeId.toLowerCase() : null
    ].filter(Boolean);
    for (var i = 0; i < cands.length; i++) {
      if (allPerms[cands[i]]) return allPerms[cands[i]];
    }
    var lowCands = cands.map(function (c) { return String(c).toLowerCase().trim(); });
    for (var pk in allPerms) {
      var lpk = String(pk).toLowerCase().trim();
      if (lowCands.indexOf(lpk) !== -1) return allPerms[pk];
    }
    return null;
  }

  window.focusMemberPermissions = function (empId) {
    var sec = document.getElementById('member-perms-section');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.renderMemberPermsPanel(empId);
  };

  window.toggleAllMemberPerms = function (checked) {
    document.querySelectorAll('.mp-mod-cb, .mp-act-cb').forEach(function (el) { el.checked = !!checked; });
    if (checked) {
      var ownEl = document.getElementById('mp-act-tasks_view_own');
      if (ownEl) ownEl.checked = false;
    }
  };

  window.renderMemberPermsPanel = function (selectedEmpId) {
    var sel = document.getElementById('mp-member-select');
    var sumEl = document.getElementById('mp-member-summary');
    var modCol = document.getElementById('mp-modules-col');
    var actCol = document.getElementById('mp-actions-col');
    if (!sel || !modCol || !actCol) return;

    var members = getWorkspaceMembersForPerms();
    if (!members.length) {
      sel.innerHTML = '<option value="">No members found</option>';
      if (sumEl) sumEl.innerHTML = '<span style="font-size:13px; color:var(--text-3);">No workspace members synced yet.</span>';
      return;
    }

    var targetId = selectedEmpId || sel.value || members[0].employeeId;
    var member = members.find(function (m) { return String(m.employeeId || m.id).toUpperCase() === String(targetId).toUpperCase(); }) || members[0];
    sel.innerHTML = members.map(function (m) {
      var nm = m.employeeName || m.name || m.employeeId;
      return '<option value="' + m.employeeId + '"' + (m.employeeId === member.employeeId ? ' selected' : '') + '>' + nm + ' — ' + (m.role || 'Member') + '</option>';
    }).join('');

    var empName = member.employeeName || member.name || member.employeeId;
    var avUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl({ id: member.employeeId, email: member.email, name: empName }) : '';
    var ini = String(empName).split(' ').map(function (p) { return p[0]; }).join('').slice(0, 2).toUpperCase();
    var avHtml = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(avUrl, ini) : ini;

    if (sumEl) {
      sumEl.innerHTML =
        '<div style="width:36px; height:36px; border-radius:50%; overflow:hidden; background:' + (avUrl ? 'transparent' : 'var(--primary)') + '; color:#fff; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:700;">' + avHtml + '</div>' +
        '<div>' +
          '<div style="font-size:14px; font-weight:800; color:var(--text-1);">' + empName + '</div>' +
          '<div style="font-size:12px; color:var(--text-3);">' + (member.name || (empName + ' Workspace')) + ' &bull; ' + (member.role || 'Member') + (member.employeeId ? ' &bull; ' + member.employeeId : '') + '</div>' +
        '</div>';
    }

    var allPerms = readAllPermsLocal();
    var userPerms = findUserPermsInMap(member, allPerms);
    if (!userPerms) {
      userPerms = { modules: {}, actions: {} };
      var isMgmt = ['SuperAdmin', 'Admin', 'CEO', 'Co-Founder', 'Managing Director'].indexOf(member.role) > -1;
      MP_MODULES.forEach(function (m) { userPerms.modules[m.id] = isMgmt; });
      MP_ACTIONS.forEach(function (a) { userPerms.actions[a.id] = isMgmt; });
      if (!isMgmt) {
        ['dashboard', 'my-work', 'tasks', 'projects'].forEach(function (m) { userPerms.modules[m] = true; });
        ['tasks_view', 'tasks_view_own', 'tasks_edit', 'projects_view'].forEach(function (a) { userPerms.actions[a] = true; });
      } else {
        userPerms.actions.tasks_view_all = true;
        userPerms.actions.tasks_view_own = false;
      }
    }

    var MP_MOD_TO_GROUP = {
      crm: 'CRM', projects: 'Projects', tasks: 'Tasks', team: 'Team',
      finance: 'Finance', datas: 'Datas', workspace: 'Workspace',
      reports: 'Reports', settings: 'Settings'
    };

    modCol.innerHTML = MP_MODULES.map(function (m) {
      var chk = (userPerms.modules && userPerms.modules[m.id] === true) ? ' checked' : '';
      var hasSub = Boolean(MP_MOD_TO_GROUP[m.id]);
      return '<div class="mp-mod-row" data-mod-id="' + m.id + '" style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; border:1px solid var(--border); border-radius:10px; cursor:pointer; background:var(--surface); transition:all 0.15s;">' +
        '<span style="display:flex; align-items:center; gap:6px; font-weight:600; font-size:13px; color:var(--text-1); flex:1;">' + m.name + (hasSub ? ' <span style="font-size:12px; color:var(--text-3);">&rsaquo;</span>' : '') + '</span>' +
        '<input type="checkbox" class="mp-mod-cb" id="mp-mod-' + m.id + '" value="' + m.id + '"' + chk + ' onclick="event.stopPropagation();" style="accent-color:var(--primary); width:16px; height:16px; cursor:pointer;">' +
      '</div>';
    }).join('');

    var groupedMp = {};
    MP_ACTIONS.forEach(function (a) {
      if (!groupedMp[a.group]) groupedMp[a.group] = [];
      groupedMp[a.group].push(a);
    });

    var actHtml = '<div id="mp-empty-hint" style="display:none; padding:24px; text-align:center; border:1px dashed var(--border); border-radius:10px; font-size:12.5px; color:var(--text-3);">Access for this module is controlled by the checkbox on the left.</div>';
    Object.keys(groupedMp).forEach(function (grp) {
      var isSettingsGrp = grp === 'Settings';
      actHtml += '<div class="mp-group-panel" data-perm-group="' + grp + '" style="display:none;">';
      actHtml += '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding-bottom:8px; border-bottom:1px solid var(--border);">' +
        '<span style="font-size:12px; font-weight:800; color:var(--text-1); text-transform:uppercase; letter-spacing:0.04em;">' + grp + ' Permissions</span>' +
        '<span style="font-size:11px; color:var(--text-3);">' + groupedMp[grp].length + ' option(s)</span></div>';
      actHtml += '<div style="display:grid; grid-template-columns:' + (isSettingsGrp ? '1fr 1fr' : '1fr') + '; gap:8px;">';
      groupedMp[grp].forEach(function (a) {
        var isHl = a.id === 'tasks_view_own' || a.id === 'tasks_view_all';
        var chk = (userPerms.actions && userPerms.actions[a.id] === true) ? ' checked' : '';
        actHtml += '<label style="display:flex; align-items:center; gap:10px; cursor:pointer; padding:' + (isHl ? '8px 10px' : '7px 10px') + '; border:1px solid var(--border); border-radius:8px; background:' + (isHl ? 'var(--bg-2)' : 'var(--surface)') + ';">' +
          '<input type="checkbox" class="mp-act-cb" id="mp-act-' + a.id + '" value="' + a.id + '"' + chk + ' style="accent-color:var(--primary); width:15px; height:15px; cursor:pointer; flex-shrink:0;">' +
          '<span style="font-weight:' + (isHl ? '700' : '500') + '; font-size:12.5px; color:' + (isHl ? 'var(--text-1)' : 'var(--text-2)') + ';">' + a.name + '</span>' +
        '</label>';
      });
      actHtml += '</div></div>';
    });
    actCol.innerHTML = actHtml;

    function selectMpModule(modId) {
      var grp = MP_MOD_TO_GROUP[modId] || '';
      modCol.querySelectorAll('.mp-mod-row').forEach(function (row) {
        var isAct = row.getAttribute('data-mod-id') === modId;
        row.style.borderColor = isAct ? 'var(--primary)' : 'var(--border)';
        row.style.background = isAct ? 'rgba(0,0,138,0.06)' : 'var(--surface)';
      });
      var shownAny = false;
      actCol.querySelectorAll('.mp-group-panel').forEach(function (panel) {
        var match = grp && panel.getAttribute('data-perm-group') === grp;
        panel.style.display = match ? 'block' : 'none';
        if (match) shownAny = true;
      });
      var emptyEl = document.getElementById('mp-empty-hint');
      if (emptyEl) emptyEl.style.display = shownAny ? 'none' : 'block';
    }
    modCol.querySelectorAll('.mp-mod-row').forEach(function (row) {
      row.addEventListener('click', function () {
        selectMpModule(row.getAttribute('data-mod-id'));
      });
    });
    selectMpModule(window._mpActiveModId || 'settings');

    var cOwn = document.getElementById('mp-act-tasks_view_own');
    var cAll = document.getElementById('mp-act-tasks_view_all');
    if (cOwn && cAll) {
      cOwn.addEventListener('change', function () { if (cOwn.checked) cAll.checked = false; });
      cAll.addEventListener('change', function () { if (cAll.checked) cOwn.checked = false; });
    }
  };

  window.saveMemberPermsFromSettings = function () {
    if (!isSuperAdminSettings() && !(window.canAccessSettingsTab && window.canAccessSettingsTab('roles', 'Edit'))) {
      if (window.VerdeToast) window.VerdeToast.error('Only SuperAdmin (or authorized role) can modify member permissions.');
      return;
    }
    var sel = document.getElementById('mp-member-select');
    var empId = sel ? sel.value : '';
    var members = getWorkspaceMembersForPerms();
    var w = members.find(function (m) { return String(m.employeeId || m.id).toUpperCase() === String(empId).toUpperCase(); });
    if (!w) return;

    var userPerms = { modules: {}, actions: {} };
    MP_MODULES.forEach(function (m) {
      var el = document.getElementById('mp-mod-' + m.id);
      if (el) userPerms.modules[m.id] = el.checked;
    });
    MP_ACTIONS.forEach(function (a) {
      var el = document.getElementById('mp-act-' + a.id);
      if (el) userPerms.actions[a.id] = el.checked;
    });
    if (userPerms.actions.tasks_view_own && userPerms.actions.tasks_view_all) {
      userPerms.actions.tasks_view_all = false;
    }

    var allPerms = Object.assign({}, readAllPermsLocal());
    var keys = [
      w.userId, w.userId ? w.userId.toLowerCase() : null,
      w.employeeId, w.employeeId ? w.employeeId.toLowerCase() : null,
      w.email, w.email ? w.email.toLowerCase() : null,
      w.id, w.employeeName, w.employeeName ? w.employeeName.toLowerCase() : null,
      w.name, w.name ? w.name.toLowerCase() : null
    ].filter(Boolean);
    keys.forEach(function (k) { allPerms[k] = userPerms; });

    _mpPermsCache = allPerms;
    try { localStorage.setItem('verde_permissions', JSON.stringify(allPerms)); } catch (e) { }
    window.dispatchEvent(new CustomEvent('verde:permissions-updated', { detail: allPerms }));

    // Sync to Firestore `settings/permissions` via REST PATCH (same doc as Workspace!)
    var nowIso = new Date().toISOString();
    fetch('https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/settings/permissions?updateMask.fieldPaths=_data&updateMask.fieldPaths=data&updateMask.fieldPaths=updatedAt', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          _data: toFsVal(allPerms),
          data: toFsVal(allPerms),
          updatedAt: { stringValue: nowIso }
        }
      })
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      if (window.VerdeToast) window.VerdeToast.success('Permissions saved for ' + (w.employeeName || w.name || empId) + ' and synced with Workspace!');
    }).catch(function () {
      if (window.VerdeToast) window.VerdeToast.warning('Saved locally — cloud sync will retry.');
    });
  };

  window.addEventListener('verde:roles-updated', applySettingsTabVisibility);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initNotifications();
      applySettingsTabVisibility();
      fetchCloudPermsIfNeeded().then(function () { window.renderMemberPermsPanel(); });
    });
  } else {
    setTimeout(function () {
      initNotifications();
      applySettingsTabVisibility();
      fetchCloudPermsIfNeeded().then(function () { window.renderMemberPermsPanel(); });
    }, 50);
  }

})();
