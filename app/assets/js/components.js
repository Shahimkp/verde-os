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
  } catch (e) { }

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

      <a href="../mail/index.html" class="sidebar-item nav-item" data-page="mail" title="Mail">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
          <polyline points="22,6 12,13 2,6"></polyline>
        </svg>
        <span>Mail</span>
      </a>

      <a href="../projects/index.html" class="sidebar-item nav-item" data-page="projects" title="Projects">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path>
        </svg>
        <span>Projects</span>
        <span id="badge-nav-projects" class="badge badge-neutral nav-badge" style="display:none;"></span>
      </a>

      <a href="../create-project/index.html" class="sidebar-item nav-item" data-page="create-project" title="Create New Project">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
        <span>Create Project</span>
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

      <a href="../team-chat/index.html" class="sidebar-item nav-item" data-page="team-chat" title="Internal Chat">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
        </svg>
        <span>Internal Chat</span>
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

      <a href="../datas/index.html" class="sidebar-item nav-item" data-page="datas" title="Datas &amp; Sheets">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="3" y1="9" x2="21" y2="9"></line>
          <line x1="3" y1="15" x2="21" y2="15"></line>
          <line x1="9" y1="3" x2="9" y2="21"></line>
        </svg>
        <span>Datas</span>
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

  // 2. Universal Topbar + Horizontal Two-Tier Navigation Template String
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
    <a href="../dashboard/index.html" class="topbar-brand" title="Verde Labs Home">
      <div class="topbar-brand-logo" id="global-topbar-logo"><img src="../assets/icons/favicon-32-v2.png?v=2" alt="Verde Labs" /></div>
      <div class="topbar-brand-text">
        <span class="topbar-brand-name" id="global-topbar-name">VERDE LABS</span>
      </div>
    </a>
    <span class="topbar-brand-sep" aria-hidden="true"></span>
    <span class="topbar-page" id="topbar-page-title">Verde Labs</span>
    <button type="button" class="topbar-search" id="topbar-search-trigger" title="Search workspace (Ctrl+K)" aria-label="Search workspace">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="11" cy="11" r="8"></circle>
        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
      </svg>
    </button>
  </div>

  <div class="topbar-right">
    <button id="topbar-attendance-indicator" class="topbar-att-pill" style="display:none;" onclick="window.VERDE_WIFI_ATTENDANCE && window.VERDE_WIFI_ATTENDANCE.openAttendanceModal()" title="WiFi Attendance Status"></button>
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
        <a href="../global/profile.html" class="dropdown-item" id="topbar-edit-profile">Edit Profile</a>
        <a href="../create-project/index.html" class="dropdown-item">Create New Project</a>
        <a href="../finance/index.html" class="dropdown-item">Billing & Subscription</a>
        <a href="../global/settings.html" class="dropdown-item">Workspace Settings</a>
        <a href="#" onclick="if(window.VERDE_SESSION) { window.VERDE_SESSION.clearSession(); } return false;" class="dropdown-item" id="topbar-signout" style="color:var(--danger);">Sign Out</a>
      </div>
    </div>
  </div>
</div>

<!-- Row 1: Primary Horizontal Navigation Tabs (All 13 Modules, Google Sheets-style Sub-Page Dropdowns) -->
<nav class="verde-top-nav-tabs" id="verde-top-nav-tabs" aria-label="Primary Navigation">
  <a href="../dashboard/index.html" class="top-nav-item" data-page="dashboard">Mission Control</a>

  <a href="../my-work/index.html" class="top-nav-item" data-page="my-work">
    <span>My Work</span>
    <span id="top-badge-my-work" class="top-nav-badge" style="display:none;"></span>
  </a>

  <div class="verde-top-nav-group" data-group="crm">
    <button type="button" class="top-nav-item verde-top-nav-trigger" data-page="crm">
      <span>CRM &amp; Sales</span>
      <svg class="top-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>
    <div class="verde-top-nav-dropdown">
      <a href="../crm/index.html?tab=tab-leads" class="top-nav-dd-item" data-page="crm" data-subtab="tab-leads"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg><span>Leads Pipeline</span></a>
      <a href="../crm/index.html?tab=tab-clients" class="top-nav-dd-item" data-page="crm" data-subtab="tab-clients"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg><span>Clients</span></a>
      <a href="../crm/index.html?tab=tab-partners" class="top-nav-dd-item" data-page="crm" data-subtab="tab-partners"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path></svg><span>Partners</span></a>
      <div class="top-nav-dd-divider"></div>
      <a href="../crm/index.html?tab=tab-meetings" class="top-nav-dd-item" data-page="crm" data-subtab="tab-meetings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg><span>Meetings</span></a>
      <a href="../crm/index.html?tab=tab-proposals" class="top-nav-dd-item" data-page="crm" data-subtab="tab-proposals"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg><span>Proposals</span></a>
      <a href="../crm/index.html?tab=tab-activity" class="top-nav-dd-item" data-page="crm" data-subtab="tab-activity"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg><span>Activity Log</span></a>
    </div>
  </div>

  <div class="verde-top-nav-group" data-group="projects">
    <button type="button" class="top-nav-item verde-top-nav-trigger" data-page="projects">
      <span>Projects</span>
      <span id="top-badge-projects" class="top-nav-badge" style="display:none;"></span>
      <svg class="top-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>
    <div class="verde-top-nav-dropdown">
      <a href="../projects/index.html" class="top-nav-dd-item" data-page="projects"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg><span>All Projects</span></a>
      <a href="../create-project/index.html" class="top-nav-dd-item" data-page="create-project"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg><span>Create New Project</span></a>
    </div>
  </div>

  <a href="../tasks/index.html" class="top-nav-item" data-page="tasks">
    <span>Tasks</span>
    <span id="top-badge-tasks" class="top-nav-badge top-nav-badge-warn" style="display:none;"></span>
  </a>

  <div class="verde-top-nav-group" data-group="team">
    <button type="button" class="top-nav-item verde-top-nav-trigger" data-page="team">
      <span>Team</span>
      <svg class="top-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>
    <div class="verde-top-nav-dropdown">
      <a href="../team/index.html?tab=view-directory" class="top-nav-dd-item" data-page="team" data-subtab="view-directory"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg><span>Directory</span></a>
      <a href="../team/index.html?tab=view-attendance" class="top-nav-dd-item" data-page="team" data-subtab="view-attendance"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg><span>Attendance</span></a>
      <a href="../team/index.html?tab=view-leave" class="top-nav-dd-item" data-page="team" data-subtab="view-leave"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg><span>Leave</span></a>
      <a href="../team/index.html?tab=view-payroll" class="top-nav-dd-item" data-page="team" data-subtab="view-payroll"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg><span>Payroll</span></a>
      <div class="top-nav-dd-divider"></div>
      <a href="../team-chat/index.html" class="top-nav-dd-item" data-page="team-chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg><span>Internal Chat</span></a>
    </div>
  </div>

  <div class="verde-top-nav-group" data-group="finance">
    <button type="button" class="top-nav-item verde-top-nav-trigger" data-page="finance">
      <span>Finance</span>
      <svg class="top-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>
    <div class="verde-top-nav-dropdown">
      <a href="../finance/index.html?tab=dashboard" class="top-nav-dd-item" data-page="finance" data-subtab="dashboard"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg><span>Dashboard</span></a>
      <a href="../finance/index.html?tab=invoices" class="top-nav-dd-item" data-page="finance" data-subtab="invoices"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg><span>Invoices</span></a>
      <a href="../finance/index.html?tab=expenses" class="top-nav-dd-item" data-page="finance" data-subtab="expenses"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg><span>Expenses</span></a>
      <a href="../finance/index.html?tab=payments" class="top-nav-dd-item" data-page="finance" data-subtab="payments"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg><span>Payments</span></a>
      <div class="top-nav-dd-divider"></div>
      <a href="../finance/index.html?tab=reports" class="top-nav-dd-item" data-page="finance" data-subtab="reports"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg><span>Finance Reports</span></a>
    </div>
  </div>

  <div class="verde-top-nav-group" data-group="marketing">
    <button type="button" class="top-nav-item verde-top-nav-trigger" data-page="marketing">
      <span>Marketing</span>
      <svg class="top-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>
    <div class="verde-top-nav-dropdown">
      <a href="../marketing/index.html?tab=dashboard" class="top-nav-dd-item" data-page="marketing" data-subtab="dashboard"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg><span>Dashboard</span></a>
      <a href="../marketing/index.html?tab=campaigns" class="top-nav-dd-item" data-page="marketing" data-subtab="campaigns"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg><span>Campaigns</span></a>
      <a href="../marketing/index.html?tab=social" class="top-nav-dd-item" data-page="marketing" data-subtab="social"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line></svg><span>Social Scheduler</span></a>
      <a href="../marketing/index.html?tab=analytics" class="top-nav-dd-item" data-page="marketing" data-subtab="analytics"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg><span>Analytics &amp; Reports</span></a>
    </div>
  </div>

  <div class="verde-top-nav-group" data-group="ai-hub">
    <button type="button" class="top-nav-item verde-top-nav-trigger" data-page="ai-hub">
      <span>AI Hub</span>
      <svg class="top-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>
    <div class="verde-top-nav-dropdown">
      <a href="../ai-hub/index.html?tab=dashboard" class="top-nav-dd-item" data-page="ai-hub" data-subtab="dashboard"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg><span>AI Dashboard</span></a>
      <a href="../ai-hub/index.html?tab=chat" class="top-nav-dd-item" data-page="ai-hub" data-subtab="chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg><span>AI Chat</span></a>
      <a href="../ai-hub/index.html?tab=documents" class="top-nav-dd-item" data-page="ai-hub" data-subtab="documents"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path></svg><span>Document Studio</span></a>
      <a href="../ai-hub/index.html?tab=tools" class="top-nav-dd-item" data-page="ai-hub" data-subtab="tools"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path></svg><span>AI Tools</span></a>
      <div class="top-nav-dd-divider"></div>
      <a href="../ai-hub/index.html?tab=workflows" class="top-nav-dd-item" data-page="ai-hub" data-subtab="workflows"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line></svg><span>Workflow Automation</span></a>
      <a href="../ai-hub/index.html?tab=prompts" class="top-nav-dd-item" data-page="ai-hub" data-subtab="prompts"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg><span>Prompt Library</span></a>
      <a href="../ai-hub/index.html?tab=settings" class="top-nav-dd-item" data-page="ai-hub" data-subtab="settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle></svg><span>AI Settings</span></a>
      <a href="../ai-hub/index.html?tab=history" class="top-nav-dd-item" data-page="ai-hub" data-subtab="history"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg><span>AI History</span></a>
    </div>
  </div>

  <div class="verde-top-nav-group" data-group="admin">
    <button type="button" class="top-nav-item verde-top-nav-trigger" data-page="admin">
      <span>Admin Panel</span>
      <svg class="top-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>
    <div class="verde-top-nav-dropdown">
      <a href="../admin/index.html?tab=analytics" class="top-nav-dd-item" data-page="admin" data-subtab="analytics"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg><span>Overview &amp; Analytics</span></a>
      <a href="../admin/index.html?tab=members" class="top-nav-dd-item" data-page="admin" data-subtab="members"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg><span>Member Progress</span></a>
      <a href="../admin/index.html?tab=logins" class="top-nav-dd-item" data-page="admin" data-subtab="logins"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path><polyline points="10 17 15 12 10 7"></polyline><line x1="15" y1="12" x2="3" y2="12"></line></svg><span>Logins &amp; Sessions</span></a>
      <a href="../admin/index.html?tab=activities" class="top-nav-dd-item" data-page="admin" data-subtab="activities"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg><span>Activity &amp; Audit Trail</span></a>
    </div>
  </div>

  <a href="../datas/index.html" class="top-nav-item" data-page="datas">Datas</a>

  <a href="../mail/index.html" class="top-nav-item" data-page="mail">Mail</a>

  <a href="../workspace/index.html" class="top-nav-item" data-page="workspace">Workspace</a>

  <a href="../reports/index.html" class="top-nav-item" data-page="reports">Reports</a>

  <div class="verde-top-nav-group" data-group="settings">
    <button type="button" class="top-nav-item verde-top-nav-trigger" data-page="settings">
      <span>Settings</span>
      <svg class="top-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
    </button>
    <div class="verde-top-nav-dropdown">
      <a href="../global/profile.html" class="top-nav-dd-item" data-page="profile"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg><span>Personal Profile Settings</span></a>
      <div class="top-nav-dd-divider"></div>
      <a href="../global/settings.html?tab=general" class="top-nav-dd-item" data-page="settings" data-subtab="general"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle></svg><span>General</span></a>
      <a href="../global/settings.html?tab=company" class="top-nav-dd-item" data-page="settings" data-subtab="company"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg><span>Company</span></a>
      <a href="../global/settings.html?tab=localization" class="top-nav-dd-item" data-page="settings" data-subtab="localization"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line></svg><span>Localization</span></a>
      <a href="../global/settings.html?tab=appearance" class="top-nav-dd-item" data-page="settings" data-subtab="appearance"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="13.5" cy="6.5" r=".5"></circle><circle cx="17.5" cy="10.5" r=".5"></circle><circle cx="8.5" cy="7.5" r=".5"></circle><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"></path></svg><span>Appearance</span></a>
      <div class="top-nav-dd-divider"></div>
      <a href="../global/settings.html?tab=security" class="top-nav-dd-item" data-page="settings" data-subtab="security"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg><span>Security</span></a>
      <a href="../global/settings.html?tab=wifi" class="top-nav-dd-item" data-page="settings" data-subtab="wifi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12.55a11 11 0 0 1 14.08 0"></path><path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path><line x1="12" y1="20" x2="12.01" y2="20"></line></svg><span>WiFi &amp; Attendance</span></a>
      <a href="../global/settings.html?tab=roles" class="top-nav-dd-item" data-page="settings" data-subtab="roles"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg><span>Roles &amp; Permissions</span></a>
      <a href="../global/settings.html?tab=notifications" class="top-nav-dd-item" data-page="settings" data-subtab="notifications"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path></svg><span>Notifications</span></a>
      <a href="../global/settings.html?tab=backup" class="top-nav-dd-item" data-page="settings" data-subtab="backup"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg><span>Backup</span></a>
      <div class="top-nav-dd-divider"></div>
      <a href="../global/help.html" class="top-nav-dd-item" data-page="help"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg><span>Help &amp; Docs</span></a>
      <a href="../global/shortcuts.html" class="top-nav-dd-item" data-page="shortcuts"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"></rect><line x1="6" y1="10" x2="6" y2="10"></line><line x1="10" y1="10" x2="10" y2="10"></line></svg><span>Keyboard Shortcuts</span></a>
    </div>
  </div>
</nav>
`;

  // 3. Statusbar Component (Removed per design cleanup)
  const STATUSBAR_HTML = '';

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
        <kbd class="global-search-kbd" style="font-size:10px;padding:2px 6px;border:1px solid var(--border);border-radius:4px;white-space:nowrap;flex-shrink:0;">ESC to close</kbd>
      </div>

      <div style="max-height:360px;overflow-y:auto;padding-top:12px;display:flex;flex-direction:column;gap:8px;" id="global-search-results">
        <div style="font-size:11px;font-weight:700;color:var(--text-3);text-transform:uppercase;">Quick Navigation</div>
        <a href="../dashboard/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg> Mission Control Dashboard</a>
        <a href="../projects/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg> Projects Workspace</a>
        <a href="../tasks/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg> Task Board</a>
        <a href="../crm/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> CRM & Sales Pipeline</a>
        <a href="../team/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg> Team Directory & Roster</a>
        <a href="../finance/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg> Finance & Invoicing</a>
        <a href="../datas/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="3" x2="9" y2="21"></line></svg> Datas &amp; Sheets Hub</a>
        <a href="../mail/index.html" class="dropdown-item" style="border-radius:6px;display:flex;align-items:center;gap:10px;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg> Mail Workspace</a>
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

      <!-- Background Push Status Bar (Phone & Laptop Outside-App Alerts) -->
      <div id="notif-push-status-bar" style="margin-top:10px; padding:8px 10px; border-radius:10px; background:var(--bg-2); border:1px solid var(--border); display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <div style="min-width:0; flex:1;">
          <div id="notif-push-status-text" style="font-size:11.5px; font-weight:700; color:var(--text-1);">Background Push Alerts</div>
          <div id="notif-push-status-sub" style="font-size:10.5px; color:var(--text-3);">Notify phone &amp; laptop even when closed</div>
        </div>
        <div style="display:flex; gap:6px; flex-shrink:0;">
          <button type="button" class="btn btn-sm btn-primary" id="notif-push-enable-btn" style="font-size:11px; padding:4px 10px;">Enable</button>
          <button type="button" class="btn btn-sm btn-ghost" id="notif-push-test-btn" style="display:none; font-size:11px; padding:4px 10px; border:1px solid var(--border);">Test</button>
        </div>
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

      if (sidebarContainer && !sidebarContainer.innerHTML.trim()) {
        const isCollapsed = localStorage.getItem('verde_sidebar_collapsed') === 'true';
        if (isCollapsed) {
          sidebarContainer.classList.add('collapsed');
        }
        sidebarContainer.innerHTML = SIDEBAR_HTML;
        if (isCollapsed) {
          const sb = sidebarContainer.querySelector('.app-sidebar');
          if (sb) sb.classList.add('collapsed');
        }
      }
      if (topbarContainer && !topbarContainer.innerHTML.trim()) topbarContainer.innerHTML = TOPBAR_HTML;
      if (statusbarContainer) {
        statusbarContainer.innerHTML = '';
        statusbarContainer.style.display = 'none';
      }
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

      var aliasMap = { 'mail': 'crm', 'cold-mail': 'crm', 'create-project': 'projects', 'team-chat': 'team', 'help': 'settings', 'shortcuts': 'settings' };
      function isPagePermitted(page) {
        if (!page) return true;
        var mapped = aliasMap[page] || page;
        if (mapped in p.modules) return p.modules[mapped] === true;
        return p.modules[page] !== false;
      }

      // 1. Filter desktop/mobile drawer sidebar items
      document.querySelectorAll('.app-sidebar .sidebar-item[data-page]').forEach(function (item) {
        var page = item.getAttribute('data-page');
        if (page) {
          item.style.display = isPagePermitted(page) ? '' : 'none';
        }
      });

      // 1b. Filter horizontal top navigation & quick-pill items
      document.querySelectorAll('.verde-top-nav-tabs [data-page], .verde-top-subnav [data-page]').forEach(function (item) {
        var page = item.getAttribute('data-page');
        if (!page) return;
        if (!isPagePermitted(page)) {
          item.style.display = 'none';
        } else if (!item.classList.contains('top-subnav-ctx')) {
          item.style.display = '';
        }
      });

      document.querySelectorAll('.verde-top-nav-group').forEach(function (grp) {
        var ddItems = grp.querySelectorAll('.top-nav-dd-item');
        var hasVisible = false;
        ddItems.forEach(function (it) {
          if (it.style.display !== 'none') hasVisible = true;
        });
        grp.style.display = hasVisible ? '' : 'none';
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
          var topLogoEl = document.getElementById('global-topbar-logo');
          [logoEl, topLogoEl].forEach(function (el) {
            if (!el) return;
            if (settings.coLogo) {
              el.innerHTML = '<img src="' + settings.coLogo + '" style="width:100%; height:100%; object-fit:cover; border-radius:8px;">';
              el.style.background = 'transparent';
              el.style.color = 'transparent';
            }
          });

          var nameEl = document.getElementById('global-sidebar-name');
          var topNameEl = document.getElementById('global-topbar-name');
          if (nameEl && settings.coName) {
            nameEl.textContent = settings.coName.toUpperCase();
          }
          if (topNameEl && settings.coName) {
            topNameEl.textContent = settings.coName.toUpperCase();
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
              var cleaned = parsed.filter(function (t) {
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
          } catch (e) { }
        }

        function setBadgeCount(el, count) {
          if (!el) return;
          var nextText = count > 0 ? (count > 99 ? '99+' : String(count)) : '';
          var nextDisplay = count > 0 ? 'inline-flex' : 'none';
          if (el.textContent !== nextText) el.textContent = nextText;
          if (el.style.display !== nextDisplay) el.style.display = nextDisplay;
        }

        // 1. Tasks Badge
        var topTaskBadge = document.getElementById('top-badge-tasks');
        [taskBadge, topTaskBadge].forEach(function (el) {
          setBadgeCount(el, activeTasks.length);
        });

        // 2. My Work Badge
        var topMyWorkBadge = document.getElementById('top-badge-my-work');
        if (myWorkBadge || topMyWorkBadge) {
          var currentUser = null;
          try {
            if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
              currentUser = window.VERDE_SESSION.getUser();
            } else {
              var sessionData = localStorage.getItem('verde_session');
              if (sessionData) currentUser = JSON.parse(sessionData);
            }
          } catch (e) { }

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

          [myWorkBadge, topMyWorkBadge].forEach(function (el) {
            setBadgeCount(el, myTasks.length);
          });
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
          } catch (e) { }
        }

        var topProjBadge = document.getElementById('top-badge-projects');
        [projBadge, topProjBadge].forEach(function (el) {
          setBadgeCount(el, activeProjects.length);
        });
      } catch (e) {
        console.warn('Failed to sync navigation badges', e);
      }
    }
  };

  window.addEventListener('verde:company-updated', function () {
    if (window.VERDE_COMPONENTS) window.VERDE_COMPONENTS.syncBranding();
  });

  window.addEventListener('verde:permissions-updated', function () {
    if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
      var u = window.VERDE_SESSION.getUser();
      if (u) window.VERDE_SESSION.loadPermissions(u);
    }
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
      window.VERDE_COMPONENTS.applySidebarPermissions();
    }
  });

  window.addEventListener('verde:tasks-updated', function () {
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
      window.VERDE_COMPONENTS.syncBadges();
    }
  });

  window.addEventListener('verde:projects-updated', function () {
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
      window.VERDE_COMPONENTS.syncBadges();
    }
  });

  window.addEventListener('verde:badge-sync', function () {
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
      window.VERDE_COMPONENTS.syncBadges();
    }
  });

  window.addEventListener('storage', function (e) {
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

  // Sync badges cleanly after hydration or session changes (without mutating unchanged DOM)
  ['verde:session-ready', 'verde:supabase-ready', 'verde:page-loaded'].forEach(function (evtName) {
    window.addEventListener(evtName, function () {
      if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
        window.VERDE_COMPONENTS.syncBadges();
      }
    });
  });

  // Low-frequency fallback check (only updates DOM when a count actually changes)
  setInterval(function () {
    if (document.hidden) return;
    if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.syncBadges === 'function') {
      window.VERDE_COMPONENTS.syncBadges();
    }
  }, 15000);

  // Universal Native Control Portal (prevents transparent/blank <select>, <input type="date">,
  // <input type="time">, and <input type="month"> native popups in Windows Chromium PWA)
  (function initNativeInputPortals() {
    var activePortal = null;
    var activeControl = null;

    function closePortal() {
      if (activePortal && activePortal.parentNode) {
        activePortal.parentNode.removeChild(activePortal);
      }
      activePortal = null;
      activeControl = null;
    }

    function positionPortal(portal, targetEl) {
      var rect = targetEl.getBoundingClientRect();
      var menuH = portal.offsetHeight || 260;
      var menuW = portal.offsetWidth || rect.width;
      var spaceBelow = window.innerHeight - rect.bottom - 8;
      var spaceAbove = rect.top - 8;
      var top = (spaceBelow >= menuH || spaceBelow >= spaceAbove)
        ? Math.min(rect.bottom + 4, window.innerHeight - menuH - 8)
        : Math.max(8, rect.top - menuH - 4);
      var left = Math.max(8, Math.min(rect.left, window.innerWidth - menuW - 8));
      portal.style.top = top + 'px';
      portal.style.left = left + 'px';
    }

    function emitControlChange(el, val) {
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function pad2(n) { return n < 10 ? '0' + n : String(n); }

    function openSelectPortal(selectEl) {
      if (!selectEl || selectEl.disabled || selectEl.multiple || (selectEl.size && selectEl.size > 1)) return;
      if (activeControl === selectEl && activePortal) { closePortal(); return; }
      closePortal();

      var rect = selectEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      var portal = document.createElement('div');
      portal.id = 'verde-select-portal-menu';
      portal.setAttribute('role', 'listbox');
      portal.style.cssText =
        'position:fixed;z-index:999999;background:#ffffff;color:#0f172a;' +
        'border:1px solid #cbd5e1;border-radius:10px;' +
        'box-shadow:0 12px 32px rgba(15,23,42,0.16),0 2px 8px rgba(15,23,42,0.08);' +
        'padding:4px;max-height:260px;overflow-y:auto;box-sizing:border-box;' +
        'min-width:' + Math.max(rect.width, 140) + 'px;max-width:min(420px,calc(100vw - 16px));' +
        'font-family:var(--font,Inter,sans-serif);';

      var opts = Array.from(selectEl.options || []);
      if (opts.length === 0) return;

      opts.forEach(function (opt, idx) {
        var row = document.createElement('div');
        var isSel = idx === selectEl.selectedIndex;
        var isDis = !!opt.disabled;
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', isSel ? 'true' : 'false');
        row.textContent = opt.textContent || opt.label || '';
        row.style.cssText =
          'padding:8px 12px;font-size:13px;border-radius:7px;cursor:' + (isDis ? 'not-allowed' : 'pointer') + ';' +
          'display:flex;align-items:center;justify-content:space-between;gap:8px;white-space:nowrap;' +
          'overflow:hidden;text-overflow:ellipsis;transition:background-color 120ms ease;' +
          'font-weight:' + (isSel ? '700' : '500') + ';' +
          'color:' + (isDis ? '#94a3b8' : (isSel ? '#00008A' : '#0f172a')) + ';' +
          'background:' + (isSel ? '#EEF2FF' : 'transparent') + ';';

        if (!isDis) {
          row.addEventListener('mouseenter', function () {
            if (!isSel) row.style.background = '#f1f5f9';
          });
          row.addEventListener('mouseleave', function () {
            row.style.background = isSel ? '#EEF2FF' : 'transparent';
          });
          row.addEventListener('mousedown', function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            selectEl.selectedIndex = idx;
            closePortal();
            emitControlChange(selectEl, opt.value);
            try { selectEl.focus(); } catch (err) {}
          });
        }
        portal.appendChild(row);
      });

      document.body.appendChild(portal);
      activePortal = portal;
      activeControl = selectEl;
      positionPortal(portal, selectEl);

      var selectedItem = portal.querySelector('[aria-selected="true"]');
      if (selectedItem && selectedItem.scrollIntoView) {
        selectedItem.scrollIntoView({ block: 'nearest' });
      }
    }

    function openDatePortal(inputEl) {
      if (!inputEl || inputEl.disabled || inputEl.readOnly) return;
      if (activeControl === inputEl && activePortal) { closePortal(); return; }
      closePortal();

      var rect = inputEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      var now = new Date();
      var todayStr = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
      var selStr = /^\d{4}-\d{2}-\d{2}$/.test(inputEl.value) ? inputEl.value : '';
      var initParts = (selStr || todayStr).split('-');
      var viewYear = parseInt(initParts[0], 10);
      var viewMonth = parseInt(initParts[1], 10) - 1;
      var minStr = inputEl.min && /^\d{4}-\d{2}-\d{2}$/.test(inputEl.min) ? inputEl.min : '';
      var maxStr = inputEl.max && /^\d{4}-\d{2}-\d{2}$/.test(inputEl.max) ? inputEl.max : '';

      var portal = document.createElement('div');
      portal.id = 'verde-date-portal-menu';
      portal.style.cssText =
        'position:fixed;z-index:999999;background:#ffffff;color:#0f172a;width:276px;' +
        'border:1px solid #cbd5e1;border-radius:12px;padding:12px;box-sizing:border-box;' +
        'box-shadow:0 14px 34px rgba(15,23,42,0.18),0 2px 8px rgba(15,23,42,0.08);' +
        'font-family:var(--font,Inter,sans-serif);user-select:none;';

      var monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      var dayNames = ['Su','Mo','Tu','We','Th','Fr','Sa'];

      function renderCalendar() {
        portal.innerHTML = '';

        var header = document.createElement('div');
        header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:6px;';

        function navBtn(label, title, onClick) {
          var b = document.createElement('button');
          b.type = 'button';
          b.textContent = label;
          b.title = title;
          b.style.cssText = 'width:28px;height:28px;border:1px solid #e2e8f0;background:#f8fafc;color:#0f172a;border-radius:7px;cursor:pointer;font-weight:700;font-size:13px;display:inline-flex;align-items:center;justify-content:center;';
          b.addEventListener('mousedown', function (ev) { ev.preventDefault(); ev.stopPropagation(); onClick(); });
          return b;
        }

        var prevBtn = navBtn('‹', 'Previous month', function () {
          viewMonth--;
          if (viewMonth < 0) { viewMonth = 11; viewYear--; }
          renderCalendar();
        });
        var nextBtn = navBtn('›', 'Next month', function () {
          viewMonth++;
          if (viewMonth > 11) { viewMonth = 0; viewYear++; }
          renderCalendar();
        });

        var titleWrap = document.createElement('div');
        titleWrap.style.cssText = 'font-size:13px;font-weight:700;color:#0f172a;text-align:center;flex:1;';
        titleWrap.textContent = monthNames[viewMonth] + ' ' + viewYear;

        header.appendChild(prevBtn);
        header.appendChild(titleWrap);
        header.appendChild(nextBtn);
        portal.appendChild(header);

        var grid = document.createElement('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(7,1fr);gap:2px;';

        dayNames.forEach(function (dn) {
          var h = document.createElement('div');
          h.textContent = dn;
          h.style.cssText = 'text-align:center;font-size:11px;font-weight:700;color:#64748b;padding:4px 0;';
          grid.appendChild(h);
        });

        var firstDay = new Date(viewYear, viewMonth, 1).getDay();
        var daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        var prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

        function makeDayCell(y, m, d, outside) {
          var ds = y + '-' + pad2(m + 1) + '-' + pad2(d);
          var isSel = ds === selStr;
          var isToday = ds === todayStr;
          var isDis = (minStr && ds < minStr) || (maxStr && ds > maxStr);
          var cell = document.createElement('button');
          cell.type = 'button';
          cell.textContent = String(d);
          cell.disabled = !!isDis;
          cell.style.cssText =
            'height:32px;border-radius:7px;font-size:12px;border:1px solid ' + (isToday && !isSel ? '#93c5fd' : 'transparent') + ';' +
            'cursor:' + (isDis ? 'not-allowed' : 'pointer') + ';' +
            'font-weight:' + (isSel || isToday ? '700' : '500') + ';' +
            'background:' + (isSel ? '#00008A' : 'transparent') + ';' +
            'color:' + (isDis ? '#cbd5e1' : (isSel ? '#ffffff' : (outside ? '#94a3b8' : '#0f172a'))) + ';';
          if (!isDis) {
            cell.addEventListener('mouseenter', function () { if (!isSel) cell.style.background = '#EEF2FF'; });
            cell.addEventListener('mouseleave', function () { cell.style.background = isSel ? '#00008A' : 'transparent'; });
            cell.addEventListener('mousedown', function (ev) {
              ev.preventDefault();
              ev.stopPropagation();
              closePortal();
              emitControlChange(inputEl, ds);
              try { inputEl.focus(); } catch (err) {}
            });
          }
          return cell;
        }

        for (var i = firstDay - 1; i >= 0; i--) {
          var pm = viewMonth - 1;
          var py = pm < 0 ? viewYear - 1 : viewYear;
          if (pm < 0) pm = 11;
          grid.appendChild(makeDayCell(py, pm, prevMonthDays - i, true));
        }
        for (var d = 1; d <= daysInMonth; d++) {
          grid.appendChild(makeDayCell(viewYear, viewMonth, d, false));
        }
        var totalCells = firstDay + daysInMonth;
        var trailing = (7 - (totalCells % 7)) % 7;
        for (var t = 1; t <= trailing; t++) {
          var nm = viewMonth + 1;
          var ny = nm > 11 ? viewYear + 1 : viewYear;
          if (nm > 11) nm = 0;
          grid.appendChild(makeDayCell(ny, nm, t, true));
        }

        portal.appendChild(grid);

        var footer = document.createElement('div');
        footer.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:8px;border-top:1px solid #e2e8f0;';

        var clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.textContent = 'Clear';
        clrBtn.style.cssText = 'font-size:12px;font-weight:600;color:#64748b;background:none;border:none;cursor:pointer;padding:4px 8px;border-radius:6px;';
        clrBtn.addEventListener('mousedown', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          closePortal();
          emitControlChange(inputEl, '');
        });

        var todBtn = document.createElement('button');
        todBtn.type = 'button';
        todBtn.textContent = 'Today';
        todBtn.style.cssText = 'font-size:12px;font-weight:700;color:#00008A;background:#EEF2FF;border:none;cursor:pointer;padding:4px 10px;border-radius:6px;';
        todBtn.addEventListener('mousedown', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          if ((minStr && todayStr < minStr) || (maxStr && todayStr > maxStr)) return;
          closePortal();
          emitControlChange(inputEl, todayStr);
        });

        footer.appendChild(clrBtn);
        footer.appendChild(todBtn);
        portal.appendChild(footer);
      }

      renderCalendar();
      document.body.appendChild(portal);
      activePortal = portal;
      activeControl = inputEl;
      positionPortal(portal, inputEl);
    }

    function openMonthPortal(inputEl) {
      if (!inputEl || inputEl.disabled || inputEl.readOnly) return;
      if (activeControl === inputEl && activePortal) { closePortal(); return; }
      closePortal();

      var now = new Date();
      var curMonthStr = now.getFullYear() + '-' + pad2(now.getMonth() + 1);
      var selStr = /^\d{4}-\d{2}$/.test(inputEl.value) ? inputEl.value : '';
      var viewYear = parseInt((selStr || curMonthStr).split('-')[0], 10);
      var shortMonths = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

      var portal = document.createElement('div');
      portal.id = 'verde-month-portal-menu';
      portal.style.cssText =
        'position:fixed;z-index:999999;background:#ffffff;color:#0f172a;width:248px;' +
        'border:1px solid #cbd5e1;border-radius:12px;padding:12px;box-sizing:border-box;' +
        'box-shadow:0 14px 34px rgba(15,23,42,0.18),0 2px 8px rgba(15,23,42,0.08);' +
        'font-family:var(--font,Inter,sans-serif);user-select:none;';

      function renderMonths() {
        portal.innerHTML = '';
        var header = document.createElement('div');
        header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;';
        function yBtn(lbl, delta) {
          var b = document.createElement('button');
          b.type = 'button';
          b.textContent = lbl;
          b.style.cssText = 'width:28px;height:28px;border:1px solid #e2e8f0;background:#f8fafc;color:#0f172a;border-radius:7px;cursor:pointer;font-weight:700;';
          b.addEventListener('mousedown', function (ev) { ev.preventDefault(); ev.stopPropagation(); viewYear += delta; renderMonths(); });
          return b;
        }
        var yrLbl = document.createElement('div');
        yrLbl.textContent = String(viewYear);
        yrLbl.style.cssText = 'font-size:14px;font-weight:700;color:#0f172a;';
        header.appendChild(yBtn('‹', -1));
        header.appendChild(yrLbl);
        header.appendChild(yBtn('›', 1));
        portal.appendChild(header);

        var grid = document.createElement('div');
        grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;';
        shortMonths.forEach(function (mName, idx) {
          var ms = viewYear + '-' + pad2(idx + 1);
          var isSel = ms === selStr;
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = mName;
          btn.style.cssText =
            'padding:8px 4px;border-radius:7px;font-size:12px;border:1px solid ' + (ms === curMonthStr && !isSel ? '#93c5fd' : 'transparent') + ';' +
            'cursor:pointer;font-weight:' + (isSel ? '700' : '500') + ';' +
            'background:' + (isSel ? '#00008A' : '#f8fafc') + ';color:' + (isSel ? '#ffffff' : '#0f172a') + ';';
          btn.addEventListener('mousedown', function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            closePortal();
            emitControlChange(inputEl, ms);
          });
          grid.appendChild(btn);
        });
        portal.appendChild(grid);

        var footer = document.createElement('div');
        footer.style.cssText = 'display:flex;justify-content:space-between;margin-top:10px;padding-top:8px;border-top:1px solid #e2e8f0;';
        var clr = document.createElement('button');
        clr.type = 'button'; clr.textContent = 'Clear';
        clr.style.cssText = 'font-size:12px;font-weight:600;color:#64748b;background:none;border:none;cursor:pointer;';
        clr.addEventListener('mousedown', function (ev) { ev.preventDefault(); ev.stopPropagation(); closePortal(); emitControlChange(inputEl, ''); });
        var cur = document.createElement('button');
        cur.type = 'button'; cur.textContent = 'This Month';
        cur.style.cssText = 'font-size:12px;font-weight:700;color:#00008A;background:#EEF2FF;border:none;cursor:pointer;padding:4px 10px;border-radius:6px;';
        cur.addEventListener('mousedown', function (ev) { ev.preventDefault(); ev.stopPropagation(); closePortal(); emitControlChange(inputEl, curMonthStr); });
        footer.appendChild(clr);
        footer.appendChild(cur);
        portal.appendChild(footer);
      }

      renderMonths();
      document.body.appendChild(portal);
      activePortal = portal;
      activeControl = inputEl;
      positionPortal(portal, inputEl);
    }

    function openTimePortal(inputEl) {
      if (!inputEl || inputEl.disabled || inputEl.readOnly) return;
      if (activeControl === inputEl && activePortal) { closePortal(); return; }
      closePortal();

      var now = new Date();
      var valMatch = /^(\d{2}):(\d{2})/.exec(inputEl.value || '');
      var h24 = valMatch ? parseInt(valMatch[1], 10) : now.getHours();
      var mVal = valMatch ? parseInt(valMatch[2], 10) : now.getMinutes();
      var ampm = h24 >= 12 ? 'PM' : 'AM';
      var h12 = h24 % 12 || 12;

      var portal = document.createElement('div');
      portal.id = 'verde-time-portal-menu';
      portal.style.cssText =
        'position:fixed;z-index:999999;background:#ffffff;color:#0f172a;width:230px;' +
        'border:1px solid #cbd5e1;border-radius:12px;padding:10px;box-sizing:border-box;' +
        'box-shadow:0 14px 34px rgba(15,23,42,0.18),0 2px 8px rgba(15,23,42,0.08);' +
        'font-family:var(--font,Inter,sans-serif);user-select:none;';

      function commitTime() {
        var outH = h12 % 12;
        if (ampm === 'PM') outH += 12;
        emitControlChange(inputEl, pad2(outH) + ':' + pad2(mVal));
      }

      function renderTime() {
        portal.innerHTML = '';
        var cols = document.createElement('div');
        cols.style.cssText = 'display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;height:184px;';

        function makeCol(items, activeVal, onPick) {
          var col = document.createElement('div');
          col.style.cssText = 'overflow-y:auto;border:1px solid #f1f5f9;border-radius:8px;padding:3px;display:flex;flex-direction:column;gap:2px;';
          items.forEach(function (it) {
            var isSel = it.val === activeVal;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = it.lbl;
            btn.style.cssText =
              'padding:5px 4px;border-radius:6px;font-size:12px;border:none;cursor:pointer;flex-shrink:0;' +
              'font-weight:' + (isSel ? '700' : '500') + ';' +
              'background:' + (isSel ? '#00008A' : 'transparent') + ';color:' + (isSel ? '#ffffff' : '#0f172a') + ';';
            if (isSel) btn.dataset.selected = '1';
            btn.addEventListener('mousedown', function (ev) {
              ev.preventDefault(); ev.stopPropagation();
              onPick(it.val);
            });
            col.appendChild(btn);
          });
          return col;
        }

        var hrs = [];
        for (var i = 1; i <= 12; i++) hrs.push({ val: i, lbl: pad2(i) });
        var mins = [];
        for (var j = 0; j < 60; j++) mins.push({ val: j, lbl: pad2(j) });
        var aps = [{ val: 'AM', lbl: 'AM' }, { val: 'PM', lbl: 'PM' }];

        cols.appendChild(makeCol(hrs, h12, function (v) { h12 = v; commitTime(); renderTime(); }));
        cols.appendChild(makeCol(mins, mVal, function (v) { mVal = v; commitTime(); renderTime(); }));
        cols.appendChild(makeCol(aps, ampm, function (v) { ampm = v; commitTime(); renderTime(); }));
        portal.appendChild(cols);

        var footer = document.createElement('div');
        footer.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid #e2e8f0;';
        var nowBtn = document.createElement('button');
        nowBtn.type = 'button'; nowBtn.textContent = 'Now';
        nowBtn.style.cssText = 'font-size:12px;font-weight:700;color:#00008A;background:#EEF2FF;border:none;cursor:pointer;padding:4px 10px;border-radius:6px;';
        nowBtn.addEventListener('mousedown', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          var d = new Date();
          h24 = d.getHours(); mVal = d.getMinutes(); ampm = h24 >= 12 ? 'PM' : 'AM'; h12 = h24 % 12 || 12;
          commitTime(); closePortal();
        });
        var doneBtn = document.createElement('button');
        doneBtn.type = 'button'; doneBtn.textContent = 'Done';
        doneBtn.style.cssText = 'font-size:12px;font-weight:700;color:#ffffff;background:#00008A;border:none;cursor:pointer;padding:4px 12px;border-radius:6px;';
        doneBtn.addEventListener('mousedown', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          commitTime(); closePortal();
        });
        footer.appendChild(nowBtn);
        footer.appendChild(doneBtn);
        portal.appendChild(footer);

        setTimeout(function () {
          portal.querySelectorAll('[data-selected="1"]').forEach(function (el) {
            if (el.scrollIntoView) el.scrollIntoView({ block: 'center' });
          });
        }, 0);
      }

      renderTime();
      document.body.appendChild(portal);
      activePortal = portal;
      activeControl = inputEl;
      positionPortal(portal, inputEl);
    }

    document.addEventListener('mousedown', function (e) {
      if (activePortal && activePortal.contains(e.target)) return;
      var target = e.target;
      var sel = target && target.closest ? target.closest('select') : null;
      var inp = target && target.closest ? target.closest('input') : null;
      var isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 768;

      if (sel) {
        if (isCoarse || sel.disabled || sel.multiple || (sel.size && sel.size > 1)) {
          closePortal();
          return;
        }
        e.preventDefault();
        try { sel.focus(); } catch (err) {}
        openSelectPortal(sel);
        return;
      }

      if (inp && (inp.type === 'date' || inp.type === 'month' || inp.type === 'time')) {
        if (isCoarse || inp.disabled || inp.readOnly) {
          closePortal();
          return;
        }
        e.preventDefault();
        try { inp.focus(); } catch (err) {}
        if (inp.type === 'date') openDatePortal(inp);
        else if (inp.type === 'month') openMonthPortal(inp);
        else openTimePortal(inp);
        return;
      }

      if (activePortal) closePortal();
    }, true);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && activePortal) closePortal();
    });
    window.addEventListener('resize', closePortal);
    document.addEventListener('scroll', function (e) {
      if (activePortal && !activePortal.contains(e.target)) closePortal();
    }, true);
  })();

  // Execute immediately to inject layout before first paint!
  window.VERDE_COMPONENTS.render();
})();
