import re

with open('c:/verde studios/verde labs erp/app/assets/js/components.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Replace hardcoded badges with ID-tagged empty badges
# My Work
content = content.replace('<span class="badge badge-primary nav-badge">4</span>', '<span id="badge-nav-my-work" class="badge badge-primary nav-badge" style="display:none;"></span>')
# Projects
content = content.replace('<span class="badge badge-neutral nav-badge">8</span>', '<span id="badge-nav-projects" class="badge badge-neutral nav-badge" style="display:none;"></span>')
# Tasks
content = content.replace('<span class="badge badge-warning nav-badge">18</span>', '<span id="badge-nav-tasks" class="badge badge-warning nav-badge" style="display:none;"></span>')

# Add syncBadges function
new_sync_func = '''    syncBranding: function () {
      try {
        var s = localStorage.getItem('verde_admin_settings');
        if (s) {
          var settings = JSON.parse(s);
          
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
          
          if (settings.appColor) {
            document.documentElement.style.setProperty('--primary', settings.appColor);
          }
          if (!settings.appAnims) {
            document.documentElement.style.setProperty('--transition-speed', '0s');
          } else {
            document.documentElement.style.removeProperty('--transition-speed');
          }
        }
      } catch (e) {
      }
    },
    syncBadges: function () {
      try {
        // Tasks
        var rawTasks = localStorage.getItem('verde_os_tasks');
        var tasks = [];
        if (rawTasks) {
          tasks = JSON.parse(rawTasks).filter(function(t) { return !t.isDeleted; });
        }
        
        var openTasks = tasks.filter(function(t) { return t.status !== 'Completed' && t.status !== 'Archived'; });
        var badgeTasks = document.getElementById('badge-nav-tasks');
        if (badgeTasks) {
          if (openTasks.length > 0) {
            badgeTasks.textContent = openTasks.length;
            badgeTasks.style.display = 'inline-flex';
          } else {
            badgeTasks.style.display = 'none';
          }
        }

        // My Work (Tasks assigned to current user, mock 'SH' for now or get from session)
        var currentUser = window.VERDE_SESSION ? window.VERDE_SESSION.getUser().id : 'SH';
        var myTasks = openTasks.filter(function(t) { return t.assigneeId === currentUser || (t.assignee && t.assignee === currentUser); });
        var badgeMyWork = document.getElementById('badge-nav-my-work');
        if (badgeMyWork) {
          if (myTasks.length > 0) {
            badgeMyWork.textContent = myTasks.length;
            badgeMyWork.style.display = 'inline-flex';
          } else {
            badgeMyWork.style.display = 'none';
          }
        }

        // Projects
        var rawProjects = localStorage.getItem('verde_os_projects');
        var projects = [];
        if (rawProjects) {
          projects = JSON.parse(rawProjects).filter(function(p) { return !p.isDeleted; });
        }
        var activeProjects = projects.filter(function(p) { return p.status === 'Active' || p.status === 'In Progress'; });
        var badgeProjects = document.getElementById('badge-nav-projects');
        if (badgeProjects) {
          if (activeProjects.length > 0) {
            badgeProjects.textContent = activeProjects.length;
            badgeProjects.style.display = 'inline-flex';
          } else {
            badgeProjects.style.display = 'none';
          }
        }
      } catch (e) {
        console.error("Error syncing badges", e);
      }
    },'''

old_sync_func = '''    syncBranding: function () {
      try {
        var s = localStorage.getItem('verde_admin_settings');
        if (s) {
          var settings = JSON.parse(s);
          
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
          
          if (settings.appColor) {
            document.documentElement.style.setProperty('--primary', settings.appColor);
          }
          if (!settings.appAnims) {
            document.documentElement.style.setProperty('--transition-speed', '0s');
          } else {
            document.documentElement.style.removeProperty('--transition-speed');
          }
        }
      } catch (e) {
      }
    },'''

content = content.replace(old_sync_func, new_sync_func)

# Call syncBadges in init
old_init = '''      if (overlaysContainer && !overlaysContainer.innerHTML.trim()) overlaysContainer.innerHTML = OVERLAYS_HTML;
      
      this.syncBranding();
    },'''

new_init = '''      if (overlaysContainer && !overlaysContainer.innerHTML.trim()) overlaysContainer.innerHTML = OVERLAYS_HTML;
      
      this.syncBranding();
      this.syncBadges();
    },'''

content = content.replace(old_init, new_init)

with open('c:/verde studios/verde labs erp/app/assets/js/components.js', 'w', encoding='utf-8') as f:
    f.write(content)
print('Updated components.js')
