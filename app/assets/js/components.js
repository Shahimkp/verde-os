/* ==========================================================================
   VERDE OS — APPLICATION INTEGRATION LAYER (SPEC 011)
   Unified Shell, Global Search Modal, Notifications, Profile & Overlays
   ========================================================================== */

(function () {
  'use strict';

  /* ==========================================================================
     VERDE THEME & COLOR SYSTEM ENGINE (Universal Reactive Palette)
     ========================================================================== */
  function hexToRgb(hex) {
    if (!hex) return null;
    hex = hex.replace('#', '').trim();
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    var num = parseInt(hex, 16);
    if (isNaN(num) || hex.length !== 6) return null;
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }

  function adjustBrightness(hex, percent) {
    var rgb = hexToRgb(hex);
    if (!rgb) return hex;
    var r = Math.min(255, Math.max(0, Math.round(rgb.r + (percent / 100) * 255)));
    var g = Math.min(255, Math.max(0, Math.round(rgb.g + (percent / 100) * 255)));
    var b = Math.min(255, Math.max(0, Math.round(rgb.b + (percent / 100) * 255)));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function applyColorPalette(hexColor) {
    if (!hexColor) return;
    hexColor = hexColor.trim();
    if (!hexColor.startsWith('#')) hexColor = '#' + hexColor;
    if (!/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hexColor)) return;

    var rgb = hexToRgb(hexColor);
    if (!rgb) return;

    var root = document.documentElement;
    var r = rgb.r, g = rgb.g, b = rgb.b;
    var rgbStr = r + ', ' + g + ', ' + b;

    var hover = adjustBrightness(hexColor, -14);
    var active = adjustBrightness(hexColor, -24);

    // Primary base & interactive states
    root.style.setProperty('--primary', hexColor);
    root.style.setProperty('--primary-rgb', rgbStr);
    root.style.setProperty('--primary-hover', hover);
    root.style.setProperty('--primary-active', active);

    // Dynamic tints & transparencies
    root.style.setProperty('--primary-light', 'rgba(' + rgbStr + ', 0.10)');
    root.style.setProperty('--primary-50', 'rgba(' + rgbStr + ', 0.05)');
    root.style.setProperty('--primary-100', 'rgba(' + rgbStr + ', 0.12)');
    root.style.setProperty('--primary-200', 'rgba(' + rgbStr + ', 0.22)');
    root.style.setProperty('--primary-border', 'rgba(' + rgbStr + ', 0.28)');
    root.style.setProperty('--primary-10', 'rgba(' + rgbStr + ', 0.10)');

    // Design system mapped tokens
    root.style.setProperty('--color-primary', hexColor);
    root.style.setProperty('--color-primary-hover', hover);
    root.style.setProperty('--color-border-focus', hexColor);
    root.style.setProperty('--border-focus', hexColor);
    root.style.setProperty('--focus-ring', '0 0 0 3px rgba(' + rgbStr + ', 0.22)');
  }

  function applyThemeMode(theme) {
    var root = document.documentElement;
    if (!theme || theme === 'System') {
      var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
    } else {
      root.setAttribute('data-theme', theme.toLowerCase());
    }
  }

  function applyLayoutSettings(settings) {
    if (!settings) return;
    var root = document.documentElement;
    if (settings.appAnims === false) {
      root.style.setProperty('--transition-speed', '0s');
    } else {
      root.style.removeProperty('--transition-speed');
    }
    if (document.body) {
      if (settings.appCompact === true) {
        document.body.classList.add('compact-mode');
      } else {
        document.body.classList.remove('compact-mode');
      }
    }
  }

  window.VERDE_THEME = {
    hexToRgb: hexToRgb,
    adjustBrightness: adjustBrightness,
    applyColorPalette: applyColorPalette,
    applyThemeMode: applyThemeMode,
    applyLayoutSettings: applyLayoutSettings
  };

  // Immediate execution on parse to guarantee zero flash of unstyled theme
  try {
    var _initRaw = localStorage.getItem('verde_admin_settings');
    if (_initRaw) {
      var _initSettings = JSON.parse(_initRaw);
      if (_initSettings.appColor) applyColorPalette(_initSettings.appColor);
      if (_initSettings.appTheme) applyThemeMode(_initSettings.appTheme);
    }
  } catch (e) {}

  // 1. Universal Sidebar Template String (SPEC 011 Unified Links)
  const SIDEBAR_HTML = `
<div class="sidebar-backdrop" id="sidebar-backdrop"></div>
<aside class="app-sidebar sidebar" id="app-sidebar">
  <div class="sidebar-top-content">
    <!-- Brand Header -->
    <div class="sidebar-header sidebar-brand">
      <div class="sidebar-logo" id="global-sidebar-logo"><img src="../assets/icons/favicon-32-v2.png?v=2" alt="Verde Labs" /></div>
      <div class="sidebar-title">
        <span class="sidebar-name" id="global-sidebar-name">VERDE LABS</span>
        <span class="sidebar-subtitle" id="global-sidebar-subtitle">MISSION CONTROL</span>
      </div>
      <button class="sidebar-collapse-btn" id="sidebar-collapse-btn" title="Toggle Sidebar (Ctrl+B)" type="button">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="pointer-events: none;">
          <polyline points="15 18 9 12 15 6"></polyline>
        </svg>
      </button>
      <button class="sidebar-close-btn" id="sidebar-close-btn" title="Close Menu" type="button">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="6" x2="6" y2="18"></line>
          <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
      </button>
    </div>

    <!-- Navigation Scroll Area -->
    <nav class="sidebar-nav">

      <!-- GROUP 1: MAIN -->
      <div class="sidebar-section-title">MAIN</div>

      <a href="../dashboard/index.html" class="sidebar-item nav-item" data-page="dashboard" title="Mission Control">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="7" height="7"></rect>
          <rect x="14" y="3" width="7" height="7"></rect>
          <rect x="14" y="14" width="7" height="7"></rect>
          <rect x="3" y="14" width="7" height="7"></rect>
        </svg>
        <span>Mission Control</span>
      </a>

      <a href="../my-work/index.html" class="sidebar-item nav-item" data-page="my-work" title="My Work">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
          <polyline points="22 4 12 14.01 9 11.01"></polyline>
        </svg>
        <span>My Work</span>
        <span id="badge-nav-my-work" class="badge badge-primary nav-badge" style="display:none;"></span>
      </a>

      <a href="../crm/index.html" class="sidebar-item nav-item" data-page="crm" title="CRM & Sales">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
          <circle cx="9" cy="7" r="4"></circle>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
        </svg>
        <span>CRM & Sales</span>
      </a>

      <a href="../projects/index.html" class="sidebar-item nav-item" data-page="projects" title="Projects">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
        </svg>
        <span>Projects</span>
        <span id="badge-nav-projects" class="badge badge-neutral nav-badge" style="display:none;"></span>
      </a>

      <a href="../tasks/index.html" class="sidebar-item nav-item" data-page="tasks" title="Tasks">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 11l3 3L22 4"></path>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </svg>
        <span>Tasks</span>
        <span id="badge-nav-tasks" class="badge badge-warning nav-badge" style="display:none;"></span>
      </a>

      <a href="../team/index.html" class="sidebar-item nav-item" data-page="team" title="Team">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
          <circle cx="9" cy="7" r="4"></circle>
          <line x1="19" y1="8" x2="19" y2="14"></line>
          <line x1="22" y1="11" x2="16" y2="11"></line>
        </svg>
        <span>Team</span>
      </a>

      <!-- GROUP 2: BUSINESS -->
      <div class="sidebar-section-title">BUSINESS</div>

      <a href="../finance/index.html" class="sidebar-item nav-item" data-page="finance" title="Finance">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="1" x2="12" y2="23"></line>
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
        </svg>
        <span>Finance</span>
      </a>

      <a href="../marketing/index.html" class="sidebar-item nav-item" data-page="marketing" title="Marketing">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <circle cx="12" cy="12" r="6"></circle>
          <circle cx="12" cy="12" r="2"></circle>
        </svg>
        <span>Marketing</span>
      </a>

      <a href="../ai-hub/index.html" class="sidebar-item nav-item" data-page="ai-hub" title="AI Hub">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
        </svg>
        <span>AI Hub</span>
      </a>

      <!-- GROUP 3: SYSTEM -->
      <div class="sidebar-section-title">SYSTEM</div>

      <a href="../admin/index.html" class="sidebar-item nav-item" data-page="admin" title="Admin Panel">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          <path d="M9 12l2 2 4-4"></path>
        </svg>
        <span>Admin Panel</span>
      </a>

      <a href="../workspace/index.html" class="sidebar-item nav-item" data-page="workspace" title="Workspace">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect>
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path>
        </svg>
        <span>Workspace</span>
      </a>

      <a href="../reports/index.html" class="sidebar-item nav-item" data-page="reports" title="Reports">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="18" y1="20" x2="18" y2="10"></line>
          <line x1="12" y1="20" x2="12" y2="4"></line>
          <line x1="6" y1="20" x2="6" y2="14"></line>
        </svg>
        <span>Reports</span>
      </a>

      <a href="../global/settings.html" class="sidebar-item nav-item" data-page="settings" title="Settings">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3"></circle>
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
        </svg>
        <span>Settings</span>
      </a>
    </nav>
  </div>

  <!-- User Profile Footer -->
  <div class="sidebar-footer">
    <div class="sidebar-user-avatar" id="sidebar-user-avatar">SH</div>
    <div class="sidebar-user-info">
      <span class="sidebar-user-name" id="sidebar-user-name">Shahim</span>
      <span class="sidebar-user-role" id="sidebar-user-role">CEO • Admin</span>
    </div>
  </div>
</aside>
`;

  // 2. Universal Topbar Template String (SPEC 011 Integration Topbar)
  const TOPBAR_HTML = `
<div class="app-topbar page-header">
  <div class="topbar-left">
    <button class="mobile-toggle" id="mobile-sidebar-toggle" title="Toggle Sidebar">
      <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="3" y1="12" x2="21" y2="12"></line>
        <line x1="3" y1="6" x2="21" y2="6"></line>
        <line x1="3" y1="18" x2="21" y2="18"></line>
      </svg>
    </button>
    <span class="topbar-page" id="topbar-page-title">Verde Labs</span>
    <div class="topbar-search" id="topbar-search-trigger" title="Global Search (Ctrl+K)">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="8"></circle>
        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
      </svg>
      <span>Search workspace (Ctrl+K)…</span>
      <kbd>⌘K</kbd>
    </div>
  </div>

  <div class="topbar-right">
    <span class="topbar-date" id="topbar-date-display">Sunday, July 27, 2026</span>

    <button class="tb-btn tb-btn-primary" title="Quick Create (+)" id="topbar-quick-create" onclick="window.location.href='../create-project/index.html'">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="12" y1="5" x2="12" y2="19"></line>
        <line x1="5" y1="12" x2="19" y2="12"></line>
      </svg>
    </button>

    <!-- AI Assistant Floating Button with Glow & Pulse -->
    <button class="topbar-ai pulse-glow" title="AI Copilot Assistant" id="topbar-ai-btn">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
      </svg>
      <span>AI</span>
    </button>

    <!-- Notifications Toggle -->
    <div style="position: relative;">
      <button class="tb-btn" title="Notifications" id="topbar-notifications-toggle" aria-label="Open notifications sidebar">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
          <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
        </svg>
        <span class="dot"></span>
      </button>
    </div>

    <!-- Profile Dropdown Menu -->
    <div style="position: relative;">
      <div class="tb-avatar" id="topbar-profile-toggle">SH</div>
      <div class="dropdown-menu" id="profile-dropdown">
        <div style="padding: 10px 14px; border-bottom: 1px solid var(--border-subtle);">
          <div style="font-weight: 700; font-size: 13px;" id="profile-dropdown-name">Shahim</div>
          <div style="font-size: 11px; color: var(--text-3);" id="profile-dropdown-email">shahim091@gmail.com • SuperAdmin</div>
        </div>
        <a href="../create-project/index.html" class="dropdown-item">Create New Project</a>
        <a href="../finance/index.html" class="dropdown-item">Billing & Subscription</a>
        <a href="../global/settings.html" class="dropdown-item">Workspace Settings</a>
        <a href="#" onclick="if(window.VERDE_SESSION) { window.VERDE_SESSION.clearSession(); } return false;" class="dropdown-item" id="topbar-signout" style="color:var(--danger);">Sign Out</a>
      </div>
    </div>
  </div>
</div>
`;

  // 3. Statusbar Component Template String
  const STATUSBAR_HTML = `
<footer class="app-statusbar" id="app-statusbar">
  <div style="display: flex; align-items: center; gap: 8px;">
    <span class="status-dot"></span>
    <span>Verde Labs v2.0 Enterprise • Operational</span>
  </div>
  <div style="display: flex; align-items: center; gap: 16px;">
    <span>Workspace: VERDE LABS</span>
    <span>Latency: 18ms</span>
  </div>
</footer>
`;

  // 4. Overlays & Global Search Modal Template String (SPEC 011 Global Search Modal)
  const OVERLAYS_HTML = `
<div class="app-overlays" id="app-overlays">
  <div class="v-toast-container" id="v-toast-container"></div>

  <!-- Unified Global Search Modal (⌘K / Ctrl+K) -->
  <div class="modal-overlay" id="global-search-modal">
    <div class="modal-content modal-lg">
      <div style="display:flex;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--border-subtle);">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" id="global-search-input" placeholder="Type a command or search across Projects, Tasks, Clients, Team…" style="width:100%;border:none;outline:none;font-size:15px;font-weight:600;color:var(--text-1);" autofocus />
        <kbd style="font-size:10px;padding:2px 6px;border:1px solid var(--border);border-radius:4px;">ESC to close</kbd>
      </div>

      <div style="max-height:360px;overflow-y:auto;padding-top:12px;display:flex;flex-direction:column;gap:8px;" id="global-search-results">
        <div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;">Quick Navigation</div>
        <a href="../dashboard/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg> Mission Control Dashboard</a>
        <a href="../projects/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg> Projects Workspace</a>
        <a href="../tasks/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg> Task Board</a>
        <a href="../crm/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> CRM & Sales Pipeline</a>
        <a href="../team/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> Team Directory & Roster</a>
        <a href="../finance/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg> Finance & Invoicing</a>
      </div>
    </div>
  </div>

  <!-- Notification Right Sidebar Drawer -->
  <div class="v-drawer-backdrop" id="notification-drawer-backdrop" title="Click to close notifications"></div>
  <aside class="v-drawer-panel" id="notification-sidebar-drawer" aria-label="Notifications Panel">
    <div class="v-drawer-header">
      <div class="v-drawer-title-row">
        <div class="v-drawer-title-group">
          <div class="v-drawer-icon-wrap">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
          </div>
          <div>
            <div class="v-drawer-title">Notifications</div>
            <div class="v-drawer-subtitle" id="notif-drawer-subtitle">Loading updates...</div>
          </div>
        </div>
        <div class="v-drawer-actions">
          <button class="v-drawer-icon-btn" id="notif-drawer-sound-btn" title="Toggle sound"></button>
          <button class="v-drawer-text-btn" id="notif-drawer-mark-all" title="Mark all notifications as read">Mark all read</button>
          <button class="v-drawer-close-btn" id="notif-drawer-close-btn" title="Close notifications (ESC)">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </div>

      <!-- Filter Tabs -->
      <div class="v-drawer-tabs">
        <button class="v-drawer-tab active" data-tab="all" id="notif-tab-all">All <span class="v-drawer-tab-pill" id="notif-pill-all">0</span></button>
        <button class="v-drawer-tab" data-tab="unread" id="notif-tab-unread">Unread <span class="v-drawer-tab-pill unread" id="notif-pill-unread">0</span></button>
      </div>
    </div>

    <!-- Scrollable Feed -->
    <div class="v-drawer-body" id="notif-drawer-feed"></div>

    <!-- Drawer Footer -->
    <div class="v-drawer-footer">
      <button class="btn btn-sm btn-ghost" id="notif-drawer-clear-btn" style="color:var(--text-3); font-size:12px; padding:4px 8px;">Clear Read</button>
      <a href="/app/global/notifications.html" class="v-drawer-footer-link">Open Notification Center &rarr;</a>
    </div>
  </aside>
</div>
`;

  // 5. Mobile Bottom Navigation Bar (SPEC 012 Mobile Ergonomics)
  const BOTTOM_NAV_HTML = `
<nav class="mobile-bottom-nav" id="mobile-bottom-nav" aria-label="Mobile Navigation">
  <a href="../dashboard/index.html" class="mobile-nav-item" data-page="dashboard" title="Mission Control">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="7" height="7"></rect>
      <rect x="14" y="3" width="7" height="7"></rect>
      <rect x="14" y="14" width="7" height="7"></rect>
      <rect x="3" y="14" width="7" height="7"></rect>
    </svg>
    <span>Mission</span>
  </a>
  <a href="../projects/index.html" class="mobile-nav-item" data-page="projects" title="Projects">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
    </svg>
    <span>Projects</span>
  </a>
  <a href="../tasks/index.html" class="mobile-nav-item" data-page="tasks" title="Tasks">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 11l3 3L22 4"></path>
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
    </svg>
    <span>Tasks</span>
  </a>
  <a href="../finance/index.html" class="mobile-nav-item" data-page="finance" title="Finance">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="12" y1="1" x2="12" y2="23"></line>
      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
    </svg>
    <span>Finance</span>
  </a>
  <button class="mobile-nav-item" id="mobile-menu-trigger" title="Full Navigation Menu" type="button">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="4" y1="6" x2="20" y2="6"></line>
      <line x1="4" y1="12" x2="20" y2="12"></line>
      <line x1="4" y1="18" x2="20" y2="18"></line>
    </svg>
    <span>Menu</span>
  </button>
</nav>
`;

  window.VERDE_COMPONENTS = {
    render: function () {
      const sidebarContainer = document.getElementById('sidebar-container');
      const topbarContainer = document.getElementById('topbar-container');
      const statusbarContainer = document.getElementById('statusbar-container');
      const overlaysContainer = document.getElementById('overlays-container');

      if (sidebarContainer && !sidebarContainer.innerHTML.trim()) sidebarContainer.innerHTML = SIDEBAR_HTML;
      if (topbarContainer && !topbarContainer.innerHTML.trim()) topbarContainer.innerHTML = TOPBAR_HTML;
      if (statusbarContainer && !statusbarContainer.innerHTML.trim()) statusbarContainer.innerHTML = STATUSBAR_HTML;
      if (overlaysContainer && !overlaysContainer.innerHTML.trim()) overlaysContainer.innerHTML = OVERLAYS_HTML;

      // Never render mobile bottom navigation on login / auth pages
      const isAuthPage = document.body && (
        document.body.classList.contains('auth-page') ||
        document.getElementById('authShell') !== null ||
        /\/auth(\/|$|\.html)/i.test(window.location.pathname)
      );

      if (isAuthPage) {
        const existingNav = document.getElementById('mobile-bottom-nav');
        if (existingNav) existingNav.remove();
      } else if (!document.getElementById('mobile-bottom-nav')) {
        const bottomNavDiv = document.createElement('div');
        bottomNavDiv.innerHTML = BOTTOM_NAV_HTML;
        if (bottomNavDiv.firstElementChild) {
          document.body.appendChild(bottomNavDiv.firstElementChild);
        }
      }
      
      if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBranding === 'function') {
        window.VERDE_COMPONENTS.syncBranding();
      } else if (typeof this.syncBranding === 'function') {
        this.syncBranding();
      }
      if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
        window.VERDE_COMPONENTS.syncBadges();
      } else if (typeof this.syncBadges === 'function') {
        this.syncBadges();
      }
      if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
        window.VERDE_COMPONENTS.applySidebarPermissions();
      } else if (typeof this.applySidebarPermissions === 'function') {
        this.applySidebarPermissions();
      }
    },
    applySidebarPermissions: function () {
      var p = window.VERDE_PERMISSIONS;
      if (!p || !p.modules) return;

      // 1. Filter desktop sidebar items
      document.querySelectorAll('.app-sidebar .sidebar-item[data-page]').forEach(function (item) {
        var page = item.getAttribute('data-page');
        if (page) {
          if (p.modules[page] !== true) {
            item.style.display = 'none';
          } else {
            item.style.display = '';
          }
        }
      });

      // 2. Filter mobile bottom navigation items
      document.querySelectorAll('.mobile-bottom-nav .mobile-nav-item[data-page]').forEach(function (item) {
        var page = item.getAttribute('data-page');
        if (page) {
          if (p.modules[page] !== true) {
            item.style.display = 'none';
          } else {
            item.style.display = '';
          }
        }
      });

      // 3. Hide empty sidebar section headers
      document.querySelectorAll('.sidebar-section-title').forEach(function (titleEl) {
        var sibling = titleEl.nextElementSibling;
        var hasVisible = false;
        while (sibling && !sibling.classList.contains('sidebar-section-title')) {
          if (sibling.classList.contains('sidebar-item') && sibling.style.display !== 'none') {
            hasVisible = true;
            break;
          }
          sibling = sibling.nextElementSibling;
        }
        titleEl.style.display = hasVisible ? '' : 'none';
      });

      // 4. Filter profile dropdown items
      var profileDropdown = document.getElementById('profile-dropdown');
      if (profileDropdown) {
        profileDropdown.querySelectorAll('a.dropdown-item').forEach(function (link) {
          var text = (link.textContent || '').toLowerCase();
          if (text.includes('project') && p.modules.projects !== true) {
            link.style.display = 'none';
          }
          if (text.includes('billing') && p.modules.finance !== true) {
            link.style.display = 'none';
          }
          if (text.includes('setting') && p.modules.settings !== true) {
            link.style.display = 'none';
          }
        });
      }

      // 5. Hide Topbar Quick Create (+) if projects cannot be created
      var quickCreateBtn = document.getElementById('topbar-quick-create');
      if (quickCreateBtn && p.modules.projects !== true) {
        quickCreateBtn.style.display = 'none';
      }
    },
    syncBranding: function () {
      try {
        var s = localStorage.getItem('verde_admin_settings');
        if (s) {
          var settings = JSON.parse(s);
          
          if (settings.appColor) {
            applyColorPalette(settings.appColor);
          }
          if (settings.appTheme) {
            applyThemeMode(settings.appTheme);
          }
          applyLayoutSettings(settings);

          var logoEl = document.getElementById('global-sidebar-logo');
          if (logoEl) {
            if (settings.coLogo) {
              logoEl.innerHTML = '<img src="' + settings.coLogo + '" style="width:100%; height:100%; object-fit:cover; border-radius:8px;">';
              logoEl.style.background = 'transparent';
              logoEl.style.color = 'transparent';
            } else {
              logoEl.innerHTML = 'V';
              logoEl.style.background = 'var(--primary)';
              logoEl.style.color = '#fff';
            }
          }
          
          var nameEl = document.getElementById('global-sidebar-name');
          if (nameEl && settings.coName) {
            nameEl.textContent = settings.coName.toUpperCase();
          }
        }
      } catch (e) {
        console.error('Failed to sync global branding', e);
      }
    },
    syncBadges: function () {
      try {
        var taskBadge = document.getElementById('badge-nav-tasks');
        var myWorkBadge = document.getElementById('badge-nav-my-work');
        var projBadge = document.getElementById('badge-nav-projects');

        var demoTaskTitles = [
          'review cabo homepage',
          'approve invoice #inv-204',
          'finalize proposal',
          'client meeting preparation',
          'deploy landing page',
          'database schema review',
          'implement login flow',
          'setup ci/cd pipeline'
        ];

        var tasksRaw = localStorage.getItem('verde_os_tasks');
        var activeTasks = [];
        var myTasks = [];

        if (tasksRaw) {
          try {
            var parsed = JSON.parse(tasksRaw);
            if (Array.isArray(parsed)) {
              // Self-heal: filter out any demo tasks that lingered in local storage
              var cleaned = parsed.filter(function(t) {
                if (!t || !t.title) return false;
                var tTitle = (t.title || '').toLowerCase().trim();
                var tId = (t.id || '').toUpperCase().trim();
                if (demoTaskTitles.includes(tTitle)) return false;
                if (tId.startsWith('TSK-00') || tId.startsWith('TSK-100') || tId === 'TSK-1810' || tId === 'TSK-4593' || tId === 'TSK-4597' || tId === 'TSK-5127' || tId === 'TSK-5631' || tId === 'TSK-7080' || tId === 'TSK-9511') return false;
                return true;
              });

              if (cleaned.length !== parsed.length) {
                localStorage.setItem('verde_os_tasks', JSON.stringify(cleaned));
                parsed = cleaned;
              }

              activeTasks = parsed.filter(function (t) {
                if (!t || t.isDeleted) return false;
                var st = (t.status || '').toLowerCase().trim();
                return st !== 'done' && st !== 'completed' && st !== 'archived';
              });
            }
          } catch(e) {}
        }

        // 1. Tasks Badge
        if (taskBadge) {
          if (activeTasks.length > 0) {
            taskBadge.textContent = activeTasks.length > 99 ? '99+' : activeTasks.length;
            taskBadge.style.display = 'inline-flex';
          } else {
            taskBadge.textContent = '';
            taskBadge.style.display = 'none';
          }
        }

        // 2. My Work Badge
        if (myWorkBadge) {
          var currentUser = null;
          try {
            if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
              currentUser = window.VERDE_SESSION.getUser();
            } else {
              var sessionData = localStorage.getItem('verde_session');
              if (sessionData) currentUser = JSON.parse(sessionData);
            }
          } catch (e) {}

          if (currentUser && activeTasks.length > 0) {
            var cName = (currentUser.name || '').toLowerCase().trim();
            var cEmail = (currentUser.email || '').toLowerCase().trim();
            var cInitials = (currentUser.initials || '').toUpperCase().trim();
            var cId = (currentUser.userId || currentUser.id || '').trim();

            myTasks = activeTasks.filter(function (t) {
              var aName = (t.assignee || '').toLowerCase().trim();
              var aId = (t.assigneeId || '').trim();
              var aInit = (t.assigneeInitials || '').toUpperCase().trim();

              // Only tasks explicitly assigned to the current user count as "My Work"
              if (!aName && !aId && !aInit) return false;
              if (aId === 'Unassigned' || aName === 'unassigned') return false;

              if (cName && aName.includes(cName)) return true;
              if (cEmail && (aName === cEmail || aId === cEmail)) return true;
              if (cId && aId === cId) return true;
              if (cInitials && (aInit === cInitials || aId === cInitials)) return true;
              return false;
            });
          }

          if (myTasks.length > 0) {
            myWorkBadge.textContent = myTasks.length > 99 ? '99+' : myTasks.length;
            myWorkBadge.style.display = 'inline-flex';
          } else {
            myWorkBadge.textContent = '';
            myWorkBadge.style.display = 'none';
          }
        }

        // 3. Projects Badge
        var activeProjects = [];
        var projRaw = localStorage.getItem('verde_os_projects');
        if (projRaw) {
          try {
            var pList = JSON.parse(projRaw);
            if (Array.isArray(pList)) {
              activeProjects = pList.filter(function (p) {
                if (!p || p.isDeleted) return false;
                var st = (p.status || '').toLowerCase().trim();
                return st === 'in_progress' || st === 'active' || st === 'in progress';
              });
            }
          } catch(e) {}
        }

        if (projBadge) {
          if (activeProjects.length > 0) {
            projBadge.textContent = activeProjects.length > 99 ? '99+' : activeProjects.length;
            projBadge.style.display = 'inline-flex';
          } else {
            projBadge.textContent = '';
            projBadge.style.display = 'none';
          }
        }
      } catch (e) {
        console.warn('Failed to sync navigation badges', e);
      }
    }
  };

  window.addEventListener('verde:company-updated', function() {
    if (window.VERDE_COMPONENTS) window.VERDE_COMPONENTS.syncBranding();
  });

  window.addEventListener('verde:permissions-updated', function() {
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
      window.VERDE_COMPONENTS.applySidebarPermissions();
    }
  });

  window.addEventListener('verde:tasks-updated', function() {
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
      window.VERDE_COMPONENTS.syncBadges();
    }
  });

  window.addEventListener('verde:projects-updated', function() {
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
      window.VERDE_COMPONENTS.syncBadges();
    }
  });

  window.addEventListener('verde:badge-sync', function() {
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
      window.VERDE_COMPONENTS.syncBadges();
    }
  });

  window.addEventListener('storage', function(e) {
    if (e.key === 'verde_admin_settings' && window.VERDE_COMPONENTS) {
      window.VERDE_COMPONENTS.syncBranding();
    }
    if (e.key === 'verde_permissions' || e.key === 'verde_admin_user_roles' || e.key === 'verde_session') {
      if (window.VERDE_SESSION && window.VERDE_SESSION.getUser) {
        var u = window.VERDE_SESSION.getUser();
        if (u) window.VERDE_SESSION.loadPermissions(u);
      }
      if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
        window.VERDE_COMPONENTS.applySidebarPermissions();
      }
    }
    if (!e.key || e.key === 'verde_os_tasks' || e.key === 'verde_os_projects' || e.key.indexOf('verde_') !== -1) {
      if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
        window.VERDE_COMPONENTS.syncBadges();
      }
    }
  });

  // Reactive periodic heartbeat to ensure badges always reflect real active tasks
  setInterval(function() {
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
      window.VERDE_COMPONENTS.syncBadges();
    }
  }, 1500);

  // Execute immediately to inject layout before first paint!
  window.VERDE_COMPONENTS.render();
})();
