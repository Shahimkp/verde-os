/* ==========================================================================
   VERDE OS — SPEC 011 INTEGRATED NAVIGATION & ROUTING CONTROLLER
   Dynamic Breadcrumbs, Global Search Modal (Ctrl+K), Smooth Transitions & Session
   ========================================================================== */

(function () {
  'use strict';

  var routeHtmlCache = window.__verdeRouteHtmlCache || (window.__verdeRouteHtmlCache = new Map());
  var prefetchedAssetSet = window.__verdePrefetchedAssets || (window.__verdePrefetchedAssets = new Set());

  function normalizeRouteUrl(url) {
    try {
      var u = new URL(url, window.location.href);
      return u.origin + u.pathname + u.search;
    } catch (e) {
      return String(url || '');
    }
  }

  function warmAssetPrefetch(href, asType) {
    if (!href || prefetchedAssetSet.has(href)) return;
    prefetchedAssetSet.add(href);
    try {
      var link = document.createElement('link');
      link.rel = 'prefetch';
      if (asType) link.as = asType;
      link.href = href;
      document.head.appendChild(link);
    } catch (e) {}
  }

  function prefetchRoute(url) {
    try {
      var u = new URL(url, window.location.href);
      if (u.origin !== window.location.origin) return;
      if (u.pathname.indexOf('/auth/') !== -1) return;
      var key = normalizeRouteUrl(u.href);
      if (routeHtmlCache.has(key)) return;
      var p = fetch(u.href, { credentials: 'same-origin', headers: { 'Accept': 'text/html' } })
        .then(function (res) { return res.ok ? res.text() : null; })
        .then(function (html) {
          if (!html) {
            routeHtmlCache.delete(key);
            return null;
          }
          try {
            var parser = new DOMParser();
            var doc = parser.parseFromString(html, 'text/html');
            doc.querySelectorAll('link[rel="stylesheet"]').forEach(function (l) {
              var attr = l.getAttribute('href');
              if (attr && !attr.includes('/assets/css/') && !attr.includes('fonts.googleapis.com')) {
                warmAssetPrefetch(new URL(attr, u.href).href, 'style');
              }
            });
            doc.querySelectorAll('script[src]').forEach(function (s) {
              var src = s.getAttribute('src');
              if (src && !src.includes('/assets/js/')) {
                warmAssetPrefetch(new URL(src, u.href).href, 'script');
              }
            });
          } catch (e) {}
          return html;
        })
        .catch(function () {
          routeHtmlCache.delete(key);
          return null;
        });
      routeHtmlCache.set(key, p);
    } catch (e) {}
  }

  function initIntegratedNavigation() {
    const sidebar = document.getElementById('app-sidebar');
    const collapseBtn = document.getElementById('sidebar-collapse-btn');
    const mobileToggle = document.getElementById('mobile-sidebar-toggle');
    const shellContainer = document.querySelector('.shell-container');
    const searchModal = document.getElementById('global-search-modal');
    const searchTrigger = document.getElementById('topbar-search-trigger');
    const searchInput = document.getElementById('global-search-input');
    const searchResults = document.getElementById('global-search-results');

    // 1. Sidebar Collapse State Persisted with localStorage
    const SAVED_STATE_KEY = 'verde_sidebar_collapsed';

    function setSidebarCollapse(isCollapsed) {
      if (!sidebar) return;
      const sidebarContainer = document.getElementById('sidebar-container');
      if (isCollapsed) {
        sidebar.classList.add('collapsed');
        if (sidebarContainer) sidebarContainer.classList.add('collapsed');
        localStorage.setItem(SAVED_STATE_KEY, 'true');
        const cBtn = document.getElementById('sidebar-collapse-btn');
        if (cBtn) cBtn.setAttribute('title', 'Expand Sidebar (Ctrl+B)');
      } else {
        sidebar.classList.remove('collapsed');
        if (sidebarContainer) sidebarContainer.classList.remove('collapsed');
        localStorage.setItem(SAVED_STATE_KEY, 'false');
        const cBtn = document.getElementById('sidebar-collapse-btn');
        if (cBtn) cBtn.setAttribute('title', 'Collapse Sidebar (Ctrl+B)');
      }
    }

    const savedCollapsed = localStorage.getItem(SAVED_STATE_KEY);
    if (savedCollapsed === 'true') {
      setSidebarCollapse(true);
    }

    if (collapseBtn && !collapseBtn.dataset.hasListener) {
      collapseBtn.dataset.hasListener = 'true';
      collapseBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const isCurrentlyCollapsed = sidebar.classList.contains('collapsed');
        setSidebarCollapse(!isCurrentlyCollapsed);
      });
    }

    // Global keyboard shortcut: Ctrl+B / Cmd+B to toggle sidebar
    if (!document.__verdeSidebarKeyBound) {
      document.__verdeSidebarKeyBound = true;
      document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && (e.key === 'b' || e.key === 'B')) {
          const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
          if (activeTag === 'input' || activeTag === 'textarea' || document.activeElement.isContentEditable) {
            return;
          }
          e.preventDefault();
          const sb = document.getElementById('app-sidebar');
          if (sb) {
            setSidebarCollapse(!sb.classList.contains('collapsed'));
          }
        }
      });
    }

    const mobileBackdrop = document.getElementById('sidebar-backdrop');
    const mobileCloseBtn = document.getElementById('sidebar-close-btn');
    const mobileMenuTrigger = document.getElementById('mobile-menu-trigger');

    function closeSidebarDrawer() {
      if (shellContainer) shellContainer.classList.remove('sidebar-open');
      document.body.classList.remove('drawer-open');
    }

    function toggleSidebarDrawer() {
      if (shellContainer) {
        shellContainer.classList.toggle('sidebar-open');
        if (shellContainer.classList.contains('sidebar-open')) {
          document.body.classList.add('drawer-open');
        } else {
          document.body.classList.remove('drawer-open');
        }
      }
    }

    if (mobileToggle && !mobileToggle.dataset.hasListener) {
      mobileToggle.dataset.hasListener = 'true';
      mobileToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleSidebarDrawer();
      });
    }

    if (mobileMenuTrigger && !mobileMenuTrigger.dataset.hasListener) {
      mobileMenuTrigger.dataset.hasListener = 'true';
      mobileMenuTrigger.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleSidebarDrawer();
      });
    }

    if (mobileBackdrop && !mobileBackdrop.dataset.hasListener) {
      mobileBackdrop.dataset.hasListener = 'true';
      mobileBackdrop.addEventListener('click', function () {
        closeSidebarDrawer();
      });
    }

    if (mobileCloseBtn && !mobileCloseBtn.dataset.hasListener) {
      mobileCloseBtn.dataset.hasListener = 'true';
      mobileCloseBtn.addEventListener('click', function () {
        closeSidebarDrawer();
      });
    }

    // Dismiss drawer when clicking any sidebar navigation link on mobile
    if (sidebar && !sidebar.dataset.hasDrawerLinks) {
      sidebar.dataset.hasDrawerLinks = 'true';
      sidebar.querySelectorAll('.sidebar-item').forEach(function(item) {
        item.addEventListener('click', function() {
          if (window.innerWidth <= 1024) {
            closeSidebarDrawer();
          }
        });
      });
    }

    // 1.5 Enforce Sidebar Permissions
    if (window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.modules) {
      document.querySelectorAll('.sidebar-item').forEach(function(item) {
        const page = item.getAttribute('data-page');
        let mod = page;
        if (mod === 'global') mod = 'settings';
        if (mod === 'cold-mail' || mod === 'mail') mod = 'crm';
        if (mod && window.VERDE_PERMISSIONS.modules[mod] === false) {
          item.style.display = 'none';
        }
      });
    }

    // 2. Dynamic Active Page Matching & Breadcrumb Generation
    const currentPath = window.location.pathname.toLowerCase();
    const topbarPageTitle = document.getElementById('topbar-page-title');
    const pageTitlesMap = {
      'dashboard': 'Mission Control',
      'my-work': 'My Work Workspace',
      'projects': 'Projects Workspace',
      'tasks': 'Tasks Workspace',
      'crm': 'CRM & Sales Workspace',
      'mail': 'Mail — Verde OS',
      'cold-mail': 'Cold Mail — CRM & Sales',
      'finance': 'Finance Workspace',
      'reports': 'Reports & Analytics',
      'team': 'Team Management',
      'create-project': 'Create Project',
      'ai-hub': 'VERDE Copilot',
      'datas': 'Datas & Sheets',
      'workspace': 'Organization Workspace',
      'marketing': 'Digital Marketing Command Center',
      'team-chat': 'Internal Chat',
      'admin': 'Admin Panel & Governance',
      'settings': 'System Settings',
      'profile': 'User Profile',
      'notifications': 'Notifications Hub',
      'help': 'Help & Documentation',
      'shortcuts': 'Keyboard Shortcuts',
      'migration': 'Data Migration'
    };

    function resolvePageKey(p) {
      const pathStr = String(p || window.location.pathname || '').toLowerCase();
      if (pathStr.includes('settings')) return 'settings';
      if (pathStr.includes('profile')) return 'profile';
      if (pathStr.includes('notifications')) return 'notifications';
      if (pathStr.includes('shortcuts')) return 'shortcuts';
      if (pathStr.includes('help')) return 'help';
      if (pathStr.includes('migration')) return 'migration';
      if (pathStr.includes('/team-chat/')) return 'team-chat';
      if (pathStr.includes('/cold-mail/')) return 'cold-mail';
      if (pathStr.includes('/create-project/')) return 'create-project';
      if (pathStr.includes('/my-work/')) return 'my-work';
      if (pathStr.includes('/ai-hub/')) return 'ai-hub';
      let found = '';
      Object.keys(pageTitlesMap).forEach(key => {
        if (pathStr.includes('/' + key + '/') || pathStr.includes(key)) {
          if (key === 'team' && pathStr.includes('team-chat')) return;
          found = key;
        }
      });
      if (!found && (pathStr.includes('dashboard') || pathStr.endsWith('/') || pathStr.endsWith('/index.html'))) {
        found = 'dashboard';
      }
      return found;
    }
    window.__verdeGetCurrentPageKey = resolvePageKey;

    let activePageKey = resolvePageKey(currentPath);
    window.__verdeActivePageKey = activePageKey;

    if (!activePageKey && (currentPath.includes('dashboard') || currentPath.endsWith('/') || currentPath.endsWith('/index.html'))) {
      activePageKey = 'dashboard';
    }

    if (topbarPageTitle) {
      topbarPageTitle.textContent = pageTitlesMap[activePageKey] || 'Verde Labs';
    }

    const navItems = document.querySelectorAll('.sidebar-item');
    navItems.forEach(item => {
      const page = item.getAttribute('data-page');
      if (page === activePageKey) {
        item.classList.add('active');
      } else if (page === 'dashboard' && (currentPath.endsWith('/dashboard/') || currentPath.endsWith('/dashboard/index.html'))) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    // Sync Row 1 Horizontal Nav Tabs + Dropdown Groups
    document.querySelectorAll('.verde-top-nav-tabs .top-nav-item[data-page]').forEach(item => {
      const page = item.getAttribute('data-page');
      if (page === activePageKey) item.classList.add('active');
      else item.classList.remove('active');
    });

    document.querySelectorAll('.verde-top-nav-group').forEach(grp => {
      let groupActive = false;
      const trigger = grp.querySelector('.verde-top-nav-trigger');
      const trigPage = trigger ? trigger.getAttribute('data-page') : '';
      if (trigPage && trigPage === activePageKey) groupActive = true;
      grp.querySelectorAll('.top-nav-dd-item').forEach(dd => {
        const page = dd.getAttribute('data-page');
        if (page === activePageKey && !dd.getAttribute('data-subtab')) {
          dd.classList.add('active');
          groupActive = true;
        } else if (page === activePageKey && activePageKey === 'create-project') {
          dd.classList.add('active');
          groupActive = true;
        } else if (page !== activePageKey) {
          dd.classList.remove('active');
        }
      });
      if (trigger) {
        if (groupActive) trigger.classList.add('active');
        else trigger.classList.remove('active');
      }
      grp.classList.remove('open');
    });

    // Keep the active horizontal module tab scrolled into view on mobile/tablet
    const activeTopTab = document.querySelector('.verde-top-nav-tabs .top-nav-item.active');
    if (activeTopTab && typeof activeTopTab.scrollIntoView === 'function') {
      requestAnimationFrame(() => {
        try {
          activeTopTab.scrollIntoView({ inline: 'center', block: 'nearest' });
        } catch (err) { }
      });
    }

    function positionTopNavDropdown(grp) {
      if (!grp) return;
      const trigger = grp.querySelector('.verde-top-nav-trigger');
      const dd = grp.querySelector('.verde-top-nav-dropdown');
      if (!trigger || !dd) return;
      const rect = trigger.getBoundingClientRect();
      const top = Math.max(8, rect.bottom + 4);
      const isMobile = window.innerWidth <= 768;
      const bottomOffset = isMobile ? 70 : 16;
      const availHeight = Math.max(180, window.innerHeight - top - bottomOffset);
      dd.style.position = 'fixed';
      dd.style.top = top + 'px';
      dd.style.maxHeight = availHeight + 'px';
      const menuW = Math.min(Math.max(dd.offsetWidth || 215, 215), window.innerWidth - 16);
      const maxLeft = Math.max(8, window.innerWidth - menuW - 8);
      dd.style.left = Math.max(8, Math.min(rect.left, maxLeft)) + 'px';
      dd.style.right = 'auto';
    }

    if (!document.__verdeTopNavBound) {
      document.__verdeTopNavBound = true;
      document.addEventListener('click', function (e) {
        const trigger = e.target.closest ? e.target.closest('.verde-top-nav-trigger') : null;
        if (trigger) {
          e.preventDefault();
          e.stopPropagation();
          const grp = trigger.closest('.verde-top-nav-group');
          const wasOpen = grp && grp.classList.contains('open');
          document.querySelectorAll('.verde-top-nav-group.open').forEach(g => g.classList.remove('open'));
          if (grp && !wasOpen) {
            grp.classList.add('open');
            positionTopNavDropdown(grp);
          }
          return;
        }
        if (!e.target.closest || !e.target.closest('.verde-top-nav-dropdown')) {
          document.querySelectorAll('.verde-top-nav-group.open').forEach(g => g.classList.remove('open'));
        }
      });
      const topTabsBar = document.getElementById('verde-top-nav-tabs');
      if (topTabsBar) {
        topTabsBar.addEventListener('scroll', function () {
          document.querySelectorAll('.verde-top-nav-group.open').forEach(g => g.classList.remove('open'));
        }, { passive: true });
      }
      window.addEventListener('resize', function () {
        document.querySelectorAll('.verde-top-nav-group.open').forEach(g => g.classList.remove('open'));
      });
    }

    function activateModuleSubTab(pageKey, subtab) {
      if (!subtab) return false;
      let switched = false;
      if (pageKey === 'crm') {
        const btn = document.querySelector('.crm-tab[data-target="' + subtab + '"]');
        if (btn) { btn.click(); switched = true; }
      } else if (pageKey === 'admin') {
        const btn = document.querySelector('.adm-tab[data-target="' + subtab + '"]');
        if (btn) { btn.click(); switched = true; }
      } else if (pageKey === 'team' && typeof window.switchTeamTab === 'function') {
        window.switchTeamTab(subtab); switched = true;
      } else if (pageKey === 'finance' && typeof window.switchFinanceTab === 'function') {
        window.switchFinanceTab(subtab); switched = true;
      } else if (pageKey === 'marketing' && typeof window.switchMarketingTab === 'function') {
        window.switchMarketingTab(subtab); switched = true;
      } else if (pageKey === 'ai-hub' && typeof window.switchAiTab === 'function') {
        window.switchAiTab(subtab); switched = true;
      } else if (pageKey === 'settings' && typeof window.switchSetTab === 'function') {
        window.switchSetTab(subtab); switched = true;
      }
      if (switched) {
        document.querySelectorAll('.top-nav-dd-item').forEach(el => {
          if (el.getAttribute('data-page') === pageKey && el.getAttribute('data-subtab') === subtab) {
            el.classList.add('active');
          } else if (el.getAttribute('data-page') === pageKey) {
            el.classList.remove('active');
          }
        });
      }
      return switched;
    }

    function applySubTabFromLocation() {
      try {
        const params = new URLSearchParams(window.location.search);
        const subtab = params.get('tab');
        if (!subtab) return;
        const liveKey = resolvePageKey(window.location.pathname);
        let attempts = 0;
        const tryApply = function () {
          attempts++;
          if (activateModuleSubTab(liveKey, subtab) || attempts >= 15) return;
          setTimeout(tryApply, 60);
        };
        tryApply();
      } catch (e) {}
    }
    applySubTabFromLocation();
    window.__verdeActivateSubTab = activateModuleSubTab;

    const mobileNavItems = document.querySelectorAll('.mobile-nav-item');
    mobileNavItems.forEach(item => {
      const page = item.getAttribute('data-page');
      if (page && page === activePageKey) {
        item.classList.add('active');
      } else if (page === 'dashboard' && (currentPath.endsWith('/dashboard/') || currentPath.endsWith('/dashboard/index.html'))) {
        item.classList.add('active');
      } else if (page) {
        item.classList.remove('active');
      }
    });

    // 3. Global Search Modal (⌘K / Ctrl+K)
    function openGlobalSearch() {
      if (searchModal) {
        searchModal.classList.add('active');
        if (searchInput) searchInput.focus();
      }
    }

    function closeGlobalSearch() {
      if (searchModal) searchModal.classList.remove('active');
    }

    if (searchTrigger && !searchTrigger.dataset.listener) {
      searchTrigger.dataset.listener = 'true';
      searchTrigger.addEventListener('click', function () {
        openGlobalSearch();
      });
    }

    // Live search input filtering within global search modal
    if (searchInput && searchResults && !searchInput.dataset.listener) {
      searchInput.dataset.listener = 'true';
      const resultItems = searchResults.querySelectorAll('a');
      searchInput.addEventListener('input', function (e) {
        const query = e.target.value.toLowerCase().trim();
        resultItems.forEach(item => {
          const text = item.textContent.toLowerCase();
          if (text.includes(query)) {
            item.style.display = '';
          } else {
            item.style.display = 'none';
          }
        });
      });
    }

    // 4. Notifications Right Sidebar Drawer & Profile Dropdown
    const notifToggle = document.getElementById('topbar-notifications-toggle');
    const profileToggle = document.getElementById('topbar-profile-toggle');
    const profileDropdown = document.getElementById('profile-dropdown');

    window.openNotificationSidebar = function () {
      closeAllDropdowns();
      const drawer = document.getElementById('notification-sidebar-drawer');
      const backdrop = document.getElementById('notification-drawer-backdrop');
      if (drawer) drawer.classList.add('active');
      if (backdrop) backdrop.classList.add('active');
      document.body.style.overflow = 'hidden';
      if (window.updateNotificationUI) window.updateNotificationUI();
    };

    window.closeNotificationSidebar = function () {
      const drawer = document.getElementById('notification-sidebar-drawer');
      const backdrop = document.getElementById('notification-drawer-backdrop');
      if (drawer) drawer.classList.remove('active');
      if (backdrop) backdrop.classList.remove('active');
      document.body.style.overflow = '';
    };

    window.toggleNotificationSidebar = function () {
      const drawer = document.getElementById('notification-sidebar-drawer');
      if (drawer && drawer.classList.contains('active')) {
        window.closeNotificationSidebar();
      } else {
        window.openNotificationSidebar();
      }
    };

    function closeAllDropdowns() {
      if (profileDropdown) profileDropdown.classList.remove('active');
      document.querySelectorAll('.verde-top-nav-group.open').forEach(g => g.classList.remove('open'));
      closeGlobalSearch();
    }

    if (notifToggle && !notifToggle.dataset.listener) {
      notifToggle.dataset.listener = 'true';
      notifToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        window.toggleNotificationSidebar();
      });
    }

    const drawerBackdrop = document.getElementById('notification-drawer-backdrop');
    if (drawerBackdrop && !drawerBackdrop.dataset.listener) {
      drawerBackdrop.dataset.listener = 'true';
      drawerBackdrop.addEventListener('click', function () {
        window.closeNotificationSidebar();
      });
    }

    const drawerCloseBtn = document.getElementById('notif-drawer-close-btn');
    if (drawerCloseBtn && !drawerCloseBtn.dataset.listener) {
      drawerCloseBtn.dataset.listener = 'true';
      drawerCloseBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        window.closeNotificationSidebar();
      });
    }

    if (profileToggle && profileDropdown && !profileToggle.dataset.listener) {
      profileToggle.dataset.listener = 'true';
      profileToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        const isOpen = profileDropdown.classList.contains('active');
        closeAllDropdowns();
        if (window.closeNotificationSidebar) window.closeNotificationSidebar();
        if (!isOpen) profileDropdown.classList.add('active');
      });
    }

    if (!document.__verdeGlobalClickBound) {
      document.__verdeGlobalClickBound = true;
      document.addEventListener('click', function (e) {
        if (searchModal && e.target === searchModal) {
          closeGlobalSearch();
        }
        
        if (profileDropdown && profileDropdown.classList.contains('active') && !profileDropdown.contains(e.target) && !profileToggle.contains(e.target)) {
          profileDropdown.classList.remove('active');
        }
      });
    }

    // 5. Keyboard Shortcuts: CTRL+K (Search), ESC (Close)
    if (!document.__verdeGlobalKeydownBound) {
      document.__verdeGlobalKeydownBound = true;
      document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          openGlobalSearch();
        }
        if (e.key === 'Escape') {
          closeAllDropdowns();
          closeSidebarDrawer();
        }
      });
    }

    // 5.5 Reveal layout only after everything is fully injected
    requestAnimationFrame(function () {
      const appContent = document.querySelector('.app-content');
      if (appContent) {
        appContent.classList.add('layout-ready');
      }
    });

    // 6. SPA (PJAX) Router with Hover Prefetch & Instant Transitions
    if (!window.__verdeRouterInitialized) {
      // Warm up destination HTML/CSS/JS as soon as pointer hovers over a nav link
      document.addEventListener('pointerenter', function (e) {
        if (!e.target || !e.target.closest) return;
        var a = e.target.closest('.verde-top-nav-tabs a[href], .verde-top-nav-dropdown a[href], .app-sidebar a[href]');
        if (!a) return;
        var raw = a.getAttribute('href');
        if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || a.getAttribute('target') === '_blank') return;
        prefetchRoute(a.href);
      }, { capture: true, passive: true });

      // Warm core top-level module routes quietly after initial page settles
      setTimeout(function () {
        var seenMods = new Set();
        var candidates = Array.from(document.querySelectorAll('.verde-top-nav-tabs a[href]'));
        var idx = 0;
        candidates.forEach(function (el) {
          try {
            var u = new URL(el.href, window.location.href);
            var clean = u.pathname;
            if (seenMods.has(clean) || clean === window.location.pathname) return;
            seenMods.add(clean);
            if (idx < 10) {
              (function (href, delay) {
                setTimeout(function () { prefetchRoute(href); }, delay);
              })(u.href, idx * 90);
              idx++;
            }
          } catch (e) {}
        });
      }, 900);

      document.addEventListener('click', function (e) {
        // Find closest anchor tag
        let target = e.target;
        while (target && target.tagName !== 'A') {
          target = target.parentNode;
        }
        if (!target) return;

        const rawHref = target.getAttribute('href');
        if (!rawHref || rawHref.startsWith('mailto') || rawHref.startsWith('#')) {
          return;
        }
        
        if (target.getAttribute('target') === '_blank') {
          return;
        }

        if (target.origin !== window.location.origin) {
          return;
        }

        const href = target.href; // fully resolved absolute URL
        if (href.includes('#') && href.split('#')[0] === window.location.href.split('#')[0]) {
          return; // same page hash link
        }

        const subtab = target.getAttribute('data-subtab');
        const targetPage = target.getAttribute('data-page');
        document.querySelectorAll('.verde-top-nav-group.open').forEach(g => g.classList.remove('open'));

        const livePageKey = window.__verdeGetCurrentPageKey ? window.__verdeGetCurrentPageKey(window.location.pathname) : window.__verdeActivePageKey;
        const isSameHtmlPage = target.pathname === window.location.pathname;
        if (subtab && targetPage && targetPage === livePageKey && isSameHtmlPage && typeof window.__verdeActivateSubTab === 'function') {
          e.preventDefault();
          history.replaceState(null, '', href);
          window.__verdeActivateSubTab(targetPage, subtab);
          return;
        }

        e.preventDefault();
        navigateTo(href);
      });

      window.addEventListener('popstate', function () {
        navigateTo(location.pathname + location.search, true);
      });

      function navigateTo(url, isPopState = false) {
        if (window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.modules) {
          const match = url.match(/\/app\/([^/]+)\//);
          if (match) {
            let mod = match[1];
            if (mod === 'global') {
              if (url.includes('settings.html')) mod = 'settings';
              else mod = null;
            }
            if (mod === 'create-project') mod = 'projects';
            if (mod === 'cold-mail' || mod === 'mail') mod = 'crm';
            if (mod && window.VERDE_PERMISSIONS.modules[mod] !== true) {
              if (window.VerdeToast) window.VerdeToast.error('Access Denied: You do not have permission to access this module.');
              return;
            }
          }
        }

        if (window.VERDE_APP && typeof window.VERDE_APP.clearIntervals === 'function') {
          window.VERDE_APP.clearIntervals();
        }

        closeAllDropdowns();
        closeSidebarDrawer();

        const mainContent = document.querySelector('.app-content');
        const routeKey = normalizeRouteUrl(url);
        const cachedHtmlPromise = routeHtmlCache.get(routeKey);
        const htmlPromise = cachedHtmlPromise
          ? cachedHtmlPromise.then(function (txt) { return txt || fetch(url, { headers: { 'Accept': 'text/html' } }).then(function (r) { return r.text(); }); })
          : fetch(url, { headers: { 'Accept': 'text/html' } }).then(function (res) { return res.text(); });

        htmlPromise
          .then(html => {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            const newMain = doc.querySelector('.app-content');
            
            if (newMain && mainContent) {
              const newUrlObj = new URL(url, window.location.href);
              function getAbsPath(attr) {
                if (!attr) return '';
                try { return new URL(attr, newUrlObj.href).pathname; } catch(e) { return attr; }
              }
              function getAbsHref(attr) {
                if (!attr) return '';
                try { return new URL(attr, newUrlObj.href).href; } catch(e) { return attr; }
              }

              // 1. Identify Module-Specific CSS in fetched document
              const newLinks = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'))
                .filter(link => {
                  const href = link.getAttribute('href');
                  return href && !href.includes('/assets/css/') && !href.includes('fonts.googleapis.com');
                });
              
              let cssPromises = [];
              const mobileCssLink = document.querySelector('link[href*="/assets/css/mobile.css"]');
              
              newLinks.forEach(link => {
                const absHref = getAbsPath(link.getAttribute('href'));
                const fullHref = getAbsHref(link.getAttribute('href'));
                
                let exists = false;
                document.querySelectorAll('link[rel="stylesheet"]').forEach(existingLink => {
                  if (existingLink.href && existingLink.href.includes(absHref)) exists = true;
                });
                
                if (!exists) {
                  const p = new Promise(resolve => {
                    const newLink = document.createElement('link');
                    newLink.rel = 'stylesheet';
                    newLink.href = fullHref || absHref;
                    newLink.className = 'pjax-module-style';
                    newLink.onload = resolve;
                    newLink.onerror = resolve;
                    if (mobileCssLink && mobileCssLink.parentNode) {
                      mobileCssLink.parentNode.insertBefore(newLink, mobileCssLink);
                    } else {
                      document.head.appendChild(newLink);
                    }
                  });
                  cssPromises.push(p);
                }
              });

              // 2. Wait briefly for new CSS (capped at 300ms so slow styles never stall tab switching)
              const cssWait = cssPromises.length
                ? Promise.race([
                    Promise.all(cssPromises),
                    new Promise(function (resolve) { setTimeout(resolve, 300); })
                  ])
                : Promise.resolve();

              cssWait.then(() => {
                // 3. Cleanup old module CSS before DOM swap so conflicting classes never collide
                const currentModuleLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
                  .filter(l => {
                    const href = l.getAttribute('href');
                    return href && !href.includes('/assets/css/') && !href.includes('fonts.googleapis.com');
                  });
                
                const newAbsHrefs = newLinks.map(l => getAbsPath(l.getAttribute('href')));
                
                currentModuleLinks.forEach(l => {
                  let keep = false;
                  newAbsHrefs.forEach(newAbs => {
                    if (newAbs && l.href.includes(newAbs)) keep = true;
                  });
                  
                  if (!keep && l.parentNode) {
                    l.parentNode.removeChild(l);
                  }
                });

                // 4. Swap DOM (sync page-specific main classes e.g. mail-main / datas-main)
                const nextClass = (newMain.className || 'app-content')
                  .replace(/\bfade-out\b|\bfade-in\b|\blayout-ready\b/g, '')
                  .replace(/\s+/g, ' ')
                  .trim();
                mainContent.className = nextClass ? `${nextClass} layout-ready` : 'app-content layout-ready';
                mainContent.innerHTML = newMain.innerHTML;
                document.title = doc.title;
                
                if (!isPopState) {
                  history.pushState(null, '', url);
                }

                initIntegratedNavigation();

                // Scroll to top
                window.scrollTo(0, 0);
                if (document.querySelector('.shell-main')) {
                  document.querySelector('.shell-main').scrollTo(0, 0);
                }

                // 4b. Cleanup old module overlays / drawers
                document.querySelectorAll('.pjax-module-overlay').forEach(el => {
                  if (el && el.parentNode) el.parentNode.removeChild(el);
                });

                // 4c. Carry over any page modals/drawers outside .shell-container
                if (doc.body) {
                  const bodyChildren = Array.from(doc.body.children);
                  bodyChildren.forEach(child => {
                    if (child.classList && child.classList.contains('shell-container')) return;
                    if (child.tagName === 'SCRIPT') return;
                    if (child.id === 'statusbar-container' || child.id === 'overlays-container') return;
                    if (child.id) {
                      const existing = document.getElementById(child.id);
                      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
                    }
                    const clone = child.cloneNode(true);
                    clone.classList.add('pjax-module-overlay');
                    document.body.appendChild(clone);
                  });
                }

                // 5. Cleanup old module scripts
                document.querySelectorAll('script.pjax-module-script').forEach(s => s.parentNode.removeChild(s));

                // 6. Execute new module scripts
                const scripts = Array.from(doc.querySelectorAll('script'))
                  .filter(s => !s.getAttribute('src') || !s.getAttribute('src').includes('/assets/js/'));
                
                scripts.forEach(s => {
                  const newScript = document.createElement('script');
                  newScript.className = 'pjax-module-script';
                  const srcAttr = s.getAttribute('src');
                  if (srcAttr) {
                    newScript.async = false;
                    newScript.src = getAbsHref(srcAttr); // Keep version param & resolve relative to destination URL
                    newScript.addEventListener('load', function () {
                      applySubTabFromLocation();
                    });
                  } else {
                    newScript.textContent = s.textContent;
                  }
                  document.body.appendChild(newScript);
                });

                mainContent.classList.remove('fade-out');
                mainContent.classList.remove('fade-in');
                mainContent.style.minHeight = '';
                try { window.dispatchEvent(new CustomEvent('verde:page-loaded', { detail: { url: url } })); } catch (e) {}

                if (window.VERDE_SESSION && typeof window.VERDE_SESSION.enforceGlobalPermissions === 'function') {
                  window.VERDE_SESSION.enforceGlobalPermissions();
                }
                if (window.VERDE_COMPONENTS && typeof window.VERDE_COMPONENTS.applySidebarPermissions === 'function') {
                  window.VERDE_COMPONENTS.applySidebarPermissions();
                }
              });
            } else {
              window.location.href = url;
            }
          })
          .catch(err => {
            console.error('Navigation failed', err);
            window.location.href = url;
          });
      }
      window.__verdeRouterInitialized = true;
    }
  }

  window.VERDE_NAVIGATION = {
    init: initIntegratedNavigation
  };

  // Execute immediately to inject layout before first paint!
  initIntegratedNavigation();
})();

