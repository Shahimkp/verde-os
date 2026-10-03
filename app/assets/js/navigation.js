/* ==========================================================================
   VERDE OS — SPEC 011 INTEGRATED NAVIGATION & ROUTING CONTROLLER
   Dynamic Breadcrumbs, Global Search Modal (Ctrl+K), Smooth Transitions & Session
   ========================================================================== */

(function () {
  'use strict';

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
      if (isCollapsed) {
        sidebar.classList.add('collapsed');
        localStorage.setItem(SAVED_STATE_KEY, 'true');
        const cBtn = document.getElementById('sidebar-collapse-btn');
        if (cBtn) cBtn.setAttribute('title', 'Expand Sidebar (Ctrl+B)');
      } else {
        sidebar.classList.remove('collapsed');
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
      'finance': 'Finance Workspace',
      'reports': 'Reports & Analytics',
      'team': 'Team Management',
      'create-project': 'Create Project',
      'ai-hub': 'VERDE Copilot',
      'workspace': 'Organization Workspace',
      'marketing': 'Digital Marketing Command Center',
      'team-chat': 'Internal Chat',
      'admin': 'Admin Panel & Governance'
    };

    let activePageKey = 'dashboard';
    Object.keys(pageTitlesMap).forEach(key => {
      if (currentPath.includes(key)) {
        activePageKey = key;
      }
    });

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

    if (searchTrigger) {
      searchTrigger.addEventListener('click', function () {
        openGlobalSearch();
      });
    }

    // Live search input filtering within global search modal
    if (searchInput && searchResults) {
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

    document.addEventListener('click', function (e) {
      if (searchModal && e.target === searchModal) {
        closeGlobalSearch();
      }
      
      if (profileDropdown && profileDropdown.classList.contains('active') && !profileDropdown.contains(e.target) && !profileToggle.contains(e.target)) {
        profileDropdown.classList.remove('active');
      }
    });

    // 5. Keyboard Shortcuts: CTRL+K (Search), CTRL+B (Sidebar), ESC (Close)
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openGlobalSearch();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (sidebar) {
          setSidebarCollapse(!sidebar.classList.contains('collapsed'));
        }
      }
      if (e.key === 'Escape') {
        closeAllDropdowns();
        closeSidebarDrawer();
      }
    });

    // 5.5 Reveal layout only after everything is fully injected
    requestAnimationFrame(function () {
      const appContent = document.querySelector('.app-content');
      if (appContent) {
        appContent.classList.add('layout-ready');
      }
    });

    // 6. SPA (PJAX) Router
    if (!window.__verdeRouterInitialized) {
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

        e.preventDefault();
        navigateTo(href);
      });

      window.addEventListener('popstate', function () {
        navigateTo(location.pathname, true);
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
        if (mainContent) {
          mainContent.style.minHeight = 'calc(100vh - 80px)'; // prevent layout collapse
          mainContent.classList.add('fade-out');
        }

        fetch(url)
          .then(res => res.text())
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

              // 1. Identify Module-Specific CSS in fetched document
              const newLinks = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'))
                .filter(link => {
                  const href = link.getAttribute('href');
                  return href && !href.includes('/assets/css/');
                });
              
              let cssPromises = [];
              
              newLinks.forEach(link => {
                const absHref = getAbsPath(link.getAttribute('href'));
                
                // Check if it already exists
                let exists = false;
                document.querySelectorAll('link[rel="stylesheet"]').forEach(existingLink => {
                  if (existingLink.href && existingLink.href.includes(absHref)) exists = true;
                });
                
                if (!exists) {
                  const p = new Promise(resolve => {
                    const newLink = document.createElement('link');
                    newLink.rel = 'stylesheet';
                    newLink.href = absHref;
                    newLink.className = 'pjax-module-style';
                    newLink.onload = resolve;
                    newLink.onerror = resolve; // proceed even on error
                    document.head.appendChild(newLink);
                  });
                  cssPromises.push(p);
                }
              });

              // 2. Wait for Fade-Out (0ms) AND new CSS to load (removing artificial delay)
              const fadePromise = new Promise(resolve => setTimeout(resolve, 0));
              
              Promise.all([...cssPromises, fadePromise]).then(() => {
                // 3. Swap DOM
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

                // 4. Cleanup old CSS (remove styles that are module-specific but not in the new document)
                const currentModuleLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
                  .filter(l => l.getAttribute('href') && !l.getAttribute('href').includes('/assets/css/'));
                
                const newAbsHrefs = newLinks.map(l => getAbsPath(l.getAttribute('href')));
                
                currentModuleLinks.forEach(l => {
                  let keep = false;
                  newAbsHrefs.forEach(newAbs => {
                    if (l.href.includes(newAbs)) keep = true;
                  });
                  
                  if (!keep) {
                    l.parentNode.removeChild(l);
                  }
                });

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
                    newScript.src = getAbsPath(srcAttr); // Resolves relative to new URL
                  } else {
                    newScript.textContent = s.textContent;
                  }
                  document.body.appendChild(newScript);
                });

                // 7. Fade In
                mainContent.classList.remove('fade-out');
                mainContent.classList.add('fade-in');
                setTimeout(() => {
                  mainContent.classList.remove('fade-in');
                  mainContent.style.minHeight = ''; // reset constraint
                }, 0);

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

