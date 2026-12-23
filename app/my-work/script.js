/* ==========================================================================
   VERDE OS — MY WORK MODULE CONTROLLER
   ========================================================================== */

(function () {
  'use strict';

  function initializeMyWork() {
    // 1. Dynamic Greeting & Date
    const h = new Date().getHours();
    const greeting = h < 12 ? 'Good Morning' : h < 17 ? 'Good Afternoon' : 'Good Evening';
    const currentUser = window.VERDE_SESSION ? window.VERDE_SESSION.getUser() : null;
    const userName = (currentUser && currentUser.name) ? currentUser.name.split(' ')[0] : 'User';
    const userInitials = (currentUser && currentUser.initials) ? currentUser.initials : '';
    const userId = currentUser ? (currentUser.userId || currentUser.id || '') : '';
    const greetingEl = document.querySelector('.my-header-title');
    if (greetingEl) {
      greetingEl.textContent = greeting + ', ' + userName;
    }

    const d = new Date();
    const opts = { weekday: 'short', month: 'long', day: 'numeric' };
    const dateEl = document.querySelector('.my-header-desc');
    if (dateEl) {
      dateEl.textContent = d.toLocaleDateString('en-US', opts);
    }

    // Comprehensive User Identity Resolver
    function resolveUserIdentities() {
      const u = window.VERDE_SESSION ? window.VERDE_SESSION.getUser() : currentUser;
      const ids = new Set();
      if (!u) return ids;

      if (u.id) ids.add(String(u.id).trim().toLowerCase());
      if (u.userId) ids.add(String(u.userId).trim().toLowerCase());
      if (u.employeeId) ids.add(String(u.employeeId).trim().toLowerCase());
      if (u.email) ids.add(String(u.email).trim().toLowerCase());
      if (u.initials) ids.add(String(u.initials).trim().toLowerCase());
      if (u.name) {
        const full = String(u.name).trim().toLowerCase();
        ids.add(full);
        full.split(/\s+/).forEach(p => { if (p.length > 1) ids.add(p); });
      }

      // Check team employees list in localStorage
      try {
        const rawEmps = localStorage.getItem('verde_os_team_employees');
        if (rawEmps) {
          const emps = JSON.parse(rawEmps);
          const uEmail = (u.email || u.userId || '').toLowerCase();
          const uName = (u.name || '').toLowerCase();
          const isSuper = (u.role === 'SuperAdmin') || uEmail.includes('shahim') || uName.includes('shahim');

          emps.forEach(emp => {
            const eEmail = (emp.email || '').toLowerCase();
            const eName = (emp.name || '').toLowerCase();
            const isMatch = (uEmail && eEmail === uEmail) ||
                            (uName && (eName === uName || eName.includes(uName) || uName.includes(eName))) ||
                            (isSuper && (emp.id === 'EMP-001' || eName.includes('shahim') || eEmail.includes('shahim')));
            if (isMatch) {
              if (emp.id) ids.add(String(emp.id).trim().toLowerCase());
              if (emp.employeeId) ids.add(String(emp.employeeId).trim().toLowerCase());
              if (emp.name) {
                const eFull = String(emp.name).trim().toLowerCase();
                ids.add(eFull);
                eFull.split(/\s+/).forEach(p => { if (p.length > 1) ids.add(p); });
              }
              if (emp.initials) ids.add(String(emp.initials).trim().toLowerCase());
            }
          });
        }
      } catch(e) {}

      // Hardened fallback for Shahim / SuperAdmin
      const uEmail = (u.email || u.userId || '').toLowerCase();
      const uName = (u.name || '').toLowerCase();
      if (u.role === 'SuperAdmin' || uEmail.includes('shahim') || uName.includes('shahim')) {
        ids.add('emp-001');
        ids.add('shahim');
        ids.add('shahim kp');
        ids.add('sh');
        ids.add('sk');
        ids.add('shahim091@gmail.com');
      }

      if (u.employeeId === 'EMP-004' || uEmail.includes('aiswarya') || uName.includes('aiswarya')) {
        ids.add('emp-004');
        ids.add('aiswarya');
        ids.add('aishwarya');
        ids.add('aiswarya anil');
        ids.add('aishwarya anil');
        ids.add('aa');
        ids.add('aiswaryaanilk@gmail.com');
      }

      return ids;
    }

    // Helper: Check if task is due today
    function isDueToday(task) {
      if (!task) return false;
      const today = new Date();
      const todayIso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');

      // Daily recurring tasks are always due today (unless scheduled for a future date)
      if (task.recurrence === 'Daily') {
        if (!task.dueDate) return true;
        const taskDueIso = String(task.dueDate).split('T')[0];
        if (taskDueIso <= todayIso) return true;
      }

      if (!task.dueDate) return false;
      const dd = String(task.dueDate).trim().toLowerCase();
      if (dd === 'today') return true;
      if (dd.includes(todayIso)) return true;
      try {
        const dt = new Date(task.dueDate);
        if (!isNaN(dt.getTime())) {
          return dt.getFullYear() === today.getFullYear() && 
                 dt.getMonth() === today.getMonth() && 
                 dt.getDate() === today.getDate();
        }
      } catch(e) {}
      return false;
    }

    // Helper: Check if task is assigned to current user
    function isMyTask(task) {
      if (!task) return false;
      const userIds = resolveUserIdentities();

      const aId = String(task.assigneeId || '').trim().toLowerCase();
      if (aId && aId !== 'unassigned' && userIds.has(aId)) return true;

      const aEmail = String(task.assigneeEmail || '').trim().toLowerCase();
      if (aEmail && userIds.has(aEmail)) return true;

      const aName = String(task.assignee || task.assigneeName || '').trim().toLowerCase();
      if (aName && aName !== 'unassigned' && userIds.has(aName)) return true;

      const aInit = String(task.assigneeInitials || '').trim().toLowerCase();
      if (aInit && userIds.has(aInit)) return true;

      if (aName && aName !== 'unassigned') {
        for (const id of userIds) {
          if (id.length > 2 && aName.includes(id)) return true;
        }
      }

      return false;
    }

    // STATE KEYS
    const TASKS_STATE_KEY = 'verde_mywork_tasks_state';
    const SESSION_KEY = 'verde_mywork_focus_session';
    const HISTORY_KEY = 'verde_mywork_focus_history';
    const NOTES_KEY = 'verde_mywork_notes';

    // ── KPI DASHBOARD CENTRAL UPDATER ──
    function updateMyWorkDashboard() {
      // Find DOM Elements safely
      let tasksEl = null, dueEl = null, compEl = null, focusEl = null;
      document.querySelectorAll('.my-kpi-card').forEach(card => {
        const label = card.querySelector('.my-kpi-label');
        const val = card.querySelector('.my-kpi-value');
        if (!label || !val) return;
        const text = label.textContent.trim().toLowerCase();
        if (text === 'my tasks today') tasksEl = val;
        else if (text === 'due today') dueEl = val;
        else if (text === 'completed today') compEl = val;
        else if (text === 'focus time') focusEl = val;
      });

      // A. COMPLETED TODAY (will be computed accurately from task records in processTasks)
      if (compEl && !compEl.textContent) compEl.textContent = '0';

      // B. FOCUS TIME
      try {
        let currentSessionSeconds = 0;
        const activeSession = JSON.parse(localStorage.getItem(SESSION_KEY));
        if (activeSession && activeSession.status === 'active') {
          currentSessionSeconds = Math.floor((Date.now() - activeSession.startedAt) / 1000);
        }

        let historyElapsed = 0;
        const history = JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
        historyElapsed = history.reduce((acc, s) => acc + (s.elapsedSeconds || 0), 0);

        const totalHours = (historyElapsed + currentSessionSeconds) / 3600;
        const displayHours = Number(totalHours.toFixed(2));
        if (focusEl) focusEl.textContent = displayHours + 'h';
      } catch(e) {
        if (focusEl) focusEl.textContent = '0h';
      }

      // C. MY TASKS TODAY, DUE TODAY, & COMPLETED TODAY
      function processTasks(tasks) {
        let myTasksCount = 0;
        let dueTodayCount = 0;
        let completedTodayCount = 0;
        const today = new Date();
        const todayIso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
        
        (tasks || []).forEach(t => {
          if (t.status !== 'Archived' && isMyTask(t)) {
            const dueToday = isDueToday(t);
            if (t.status === 'Completed' || t.status === 'Done') {
              const rawComp = t.completedAt || t.updatedAt;
              let compDate = '';
              if (rawComp) {
                const cd = new Date(rawComp);
                if (!isNaN(cd.getTime())) {
                  compDate = cd.getFullYear() + '-' + String(cd.getMonth() + 1).padStart(2, '0') + '-' + String(cd.getDate()).padStart(2, '0');
                } else {
                  compDate = String(rawComp).split('T')[0];
                }
              }
              if (compDate === todayIso) {
                completedTodayCount++;
              }
              if (dueToday) {
                myTasksCount++;
              }
            } else {
              myTasksCount++;
              if (dueToday) {
                dueTodayCount++;
              }
            }
          }
        });

        if (tasksEl) tasksEl.textContent = myTasksCount;
        if (dueEl) dueEl.textContent = dueTodayCount;
        if (compEl) compEl.textContent = completedTodayCount;
        
        renderTasks(tasks); // Render lists dynamically
      }

      // Try fetching from the actual service layer first
      if (window.VerdeServices && window.VerdeServices.Tasks && window.VerdeServices.Tasks.getTasks) {
        window.VerdeServices.Tasks.getTasks().then(processTasks).catch(() => {
           if (tasksEl) tasksEl.textContent = '0';
           if (dueEl) dueEl.textContent = '0';
        });
      } else if (window.VerdeMockData && window.VerdeMockData.tasks) {
        processTasks(window.VerdeMockData.tasks);
      } else {
        if (tasksEl) tasksEl.textContent = '0';
        if (dueEl) dueEl.textContent = '0';
      }
    }

    // Expose update function so other parts of the module can call it
    window.updateMyWorkDashboard = updateMyWorkDashboard;

    // 2. Render Tasks Dynamically
    function renderTasks(tasks) {
      const today = new Date();
      
      const tasksList = document.getElementById('my-work-tasks-list');
      const deadlinesList = document.getElementById('my-work-deadlines-list');
      
      if (!tasksList || !deadlinesList) return;
      
      tasksList.innerHTML = '';
      deadlinesList.innerHTML = '';
      
      // We only care about our tasks (and daily recurring tasks scheduled for the future should only appear on their due date)
      const todayIsoStr = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      const myTasks = (tasks || []).filter(t => {
        if (t.status === 'Archived' || !isMyTask(t)) return false;
        if (t.recurrence === 'Daily' && t.status !== 'Completed') {
          const d = t.dueDate ? t.dueDate.split('T')[0] : '';
          if (d && d > todayIsoStr) return false;
        }
        return true;
      });
      
      // Render Today's Focus (Pending Tasks)
      const focusTasks = myTasks.filter(t => t.status !== 'Completed');
      if (focusTasks.length === 0) {
        tasksList.innerHTML = '<div style="color:var(--text-3); font-size:14px; padding:16px;">No tasks for today! Enjoy your focus time.</div>';
      } else {
        focusTasks.slice(0, 8).forEach(t => {
          const isCritical = t.priority === 'Critical';
          const isHigh = t.priority === 'High';
          const badgeClass = isCritical ? 'badge-critical' : (isHigh ? 'badge-high' : 'badge-medium');
          
          let projectName = t.project || '';
          if (!projectName || projectName.startsWith('PRJ-')) {
            const pId = t.projectId || (projectName.startsWith('PRJ-') ? projectName : null);
            if (pId && window.cachedProjects && Array.isArray(window.cachedProjects)) {
              const matchedProj = window.cachedProjects.find(p => p.id === pId);
              if (matchedProj && matchedProj.name) projectName = matchedProj.name;
            }
            if (!projectName || projectName.startsWith('PRJ-')) {
              try {
                const raw = localStorage.getItem('verde_projects');
                if (raw) {
                  const list = JSON.parse(raw);
                  const matchedProj = list.find(p => p.id === pId);
                  if (matchedProj && matchedProj.name) projectName = matchedProj.name;
                }
              } catch(e) {}
            }
          }
          if (!projectName) projectName = 'General';

          const item = document.createElement('div');
          item.className = 'my-list-item';
          item.dataset.taskId = t.id;
          item.innerHTML = `
            <div class="my-list-content">
              <input type="checkbox" class="focus-check" />
              <div>
                <div class="my-item-text">${t.title}</div>
                <div class="my-item-sub">${projectName} • ${t.estimatedHours ? t.estimatedHours + 'h' : '30m'}</div>
              </div>
            </div>
            <span class="badge ${badgeClass}">${t.priority}</span>
          `;
          
          // Wire up checkbox
          const check = item.querySelector('.focus-check');
          item.addEventListener('click', function(e) {
            if (e.target.closest('.btn')) return;
            if (e.target.tagName !== 'INPUT') {
              check.checked = !check.checked;
            }
            const isCompleted = check.checked;
            this.style.opacity = isCompleted ? '0.5' : '1';
            this.style.textDecoration = isCompleted ? 'line-through' : 'none';
            if (window.VerdeServices && window.VerdeServices.Tasks) {
              window.VerdeServices.Tasks.updateTask(t.id, { status: isCompleted ? 'Completed' : 'In Progress' }).then(function() {
                updateMyWorkDashboard();
              });
            }
          });
          tasksList.appendChild(item);
        });
      }
      
      // Render Upcoming Deadlines
      const dueTasks = myTasks.filter(t => t.status !== 'Completed' && t.dueDate).sort((a,b) => new Date(a.dueDate) - new Date(b.dueDate));
      if (dueTasks.length === 0) {
        deadlinesList.innerHTML = '<div style="color:var(--text-3); font-size:14px; padding:16px;">No upcoming deadlines!</div>';
      } else {
        dueTasks.slice(0, 5).forEach(t => {
          let dueStr = t.dueDate;
          let dotClass = '';
          let textStyle = '';
          try {
            const dt = new Date(t.dueDate);
            if (!isNaN(dt.getTime())) {
              if (dt < today && dt.toDateString() !== today.toDateString()) {
                dueStr = 'Overdue';
                dotClass = 'danger';
                textStyle = 'color:var(--danger); font-weight:700;';
              } else if (dt.toDateString() === today.toDateString()) {
                dueStr = t.recurrence === 'Daily' ? 'Due Today (Daily)' : 'Due Today';
                dotClass = 'warning';
                textStyle = 'color:var(--warning); font-weight:700;';
              } else {
                dueStr = 'Due ' + dt.toLocaleDateString();
              }
            }
          } catch(e) {}
          
          const dItem = document.createElement('div');
          dItem.className = 'timeline-item';
          dItem.innerHTML = `
            <div class="timeline-dot ${dotClass}"></div>
            <div class="timeline-content">
              <div class="timeline-title">${t.title}</div>
              <div class="timeline-meta" style="${textStyle}">${dueStr}</div>
              <div class="timeline-meta">Priority: ${t.priority}</div>
            </div>
          `;
          deadlinesList.appendChild(dItem);
        });
      }
    }

    // Call initially
    updateMyWorkDashboard();

    // 3. Search Functionality
    const searchInput = document.querySelector('.my-search input');
    if (searchInput) {
      searchInput.addEventListener('input', function(e) {
        const term = e.target.value.toLowerCase().trim();
        document.querySelectorAll('.my-list-item').forEach(item => {
          const text = item.textContent.toLowerCase();
          item.style.display = text.includes(term) ? '' : 'none';
        });
      });
    }

    // 4. Filter Button using VerdeModal
    const filterBtn = Array.from(document.querySelectorAll('.btn')).find(b => b.textContent.includes('Filter'));
    if (filterBtn) {
      filterBtn.addEventListener('click', function() {
        if (window.VerdeModal) {
          const bodyHtml = `
            <div style="margin-bottom:8px;">Select task status to filter:</div>
            <select id="myWorkFilterSelect" style="width:100%; padding:8px; border:1px solid var(--border); border-radius:4px; background:var(--bg-1); color:var(--text-1);">
              <option value="all">All Tasks</option>
              <option value="critical">Critical Priority</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
            </select>
          `;
          window.VerdeModal.confirm({
            title: 'Filter Tasks',
            body: bodyHtml,
            confirmText: 'Apply Filter',
            confirmClass: 'btn-primary',
            onConfirm: function() {
              const select = document.getElementById('myWorkFilterSelect');
              if (!select) return;
              const filterValue = select.value;
              
              document.querySelectorAll('.my-list-item').forEach(item => {
                const text = item.textContent.toLowerCase();
                const isCompleted = item.querySelector('.focus-check')?.checked;
                
                let show = true;
                if (filterValue === 'critical' && !text.includes('critical')) show = false;
                if (filterValue === 'high' && !text.includes('high')) show = false;
                if (filterValue === 'medium' && !text.includes('medium')) show = false;
                if (filterValue === 'completed' && !isCompleted) show = false;
                if (filterValue === 'pending' && isCompleted) show = false;
                
                item.style.display = show ? '' : 'none';
              });
            }
          });
        }
      });
    }

    // 5. Focus Session Persistence & Timer Logic
    let timerInterval = null;
    
    function getFocusHistory() {
      try {
        return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
      } catch(e) {
        return [];
      }
    }
    
    function saveFocusHistory(history) {
      if (history.length > 50) history = history.slice(-50);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    }

    function getActiveSession() {
      try {
        const session = JSON.parse(localStorage.getItem(SESSION_KEY));
        if (session && session.status === 'active') return session;
        return null;
      } catch(e) {
        return null;
      }
    }
    
    function updateTimerUI(activeSession) {
      let displaySeconds = 0;
      if (activeSession) {
        displaySeconds = Math.floor((Date.now() - activeSession.startedAt) / 1000);
      }
      
      const hrs = Math.floor(displaySeconds / 3600).toString().padStart(2, '0');
      const mins = Math.floor((displaySeconds % 3600) / 60).toString().padStart(2, '0');
      const secs = (displaySeconds % 60).toString().padStart(2, '0');
      
      const timerEl = document.getElementById('workTimer');
      if (timerEl) {
        timerEl.textContent = `${hrs}:${mins}:${secs}`;
      }
      
      // Update the KPI dashboard to reflect elapsed Focus Time
      updateMyWorkDashboard();
    }

    // Safely find the focus button regardless of its current text state
    const focusBtn = Array.from(document.querySelectorAll('.btn')).find(b => b.textContent.includes('Focus Session'));
    
    // Resume session on page load if active
    let activeSession = getActiveSession();
    if (activeSession && focusBtn) {
      focusBtn.textContent = 'Stop Focus Session';
      focusBtn.classList.remove('btn-primary');
      focusBtn.classList.add('btn-danger');
      updateTimerUI(activeSession);
      if (timerInterval) clearInterval(timerInterval);
      timerInterval = setInterval(() => updateTimerUI(getActiveSession()), 1000);
    } else if (focusBtn) {
      focusBtn.textContent = 'Start Focus Session';
      focusBtn.classList.remove('btn-danger');
      focusBtn.classList.add('btn-primary');
      updateTimerUI(null);
    } else {
      updateTimerUI(null);
    }

    if (focusBtn) {
      // Avoid duplicate listeners
      const newFocusBtn = focusBtn.cloneNode(true);
      if (focusBtn.parentNode) {
        focusBtn.parentNode.replaceChild(newFocusBtn, focusBtn);
      }
      
      newFocusBtn.addEventListener('click', function() {
        let currentSession = getActiveSession();
        
        if (!currentSession) {
          // START SESSION
          currentSession = {
            id: 'fs_' + Date.now(),
            user: userName,
            status: 'active',
            startedAt: Date.now(),
            elapsedSeconds: 0
          };
          localStorage.setItem(SESSION_KEY, JSON.stringify(currentSession));
          
          this.textContent = 'Stop Focus Session';
          this.classList.remove('btn-primary');
          this.classList.add('btn-danger');
          
          if (timerInterval) clearInterval(timerInterval);
          updateTimerUI(currentSession);
          timerInterval = setInterval(() => updateTimerUI(getActiveSession()), 1000);
        } else {
          // STOP SESSION
          currentSession.status = 'completed';
          currentSession.endedAt = Date.now();
          currentSession.elapsedSeconds = Math.floor((Date.now() - currentSession.startedAt) / 1000);
          
          const history = getFocusHistory();
          history.push(currentSession);
          saveFocusHistory(history);
          
          localStorage.removeItem(SESSION_KEY);
          
          this.textContent = 'Start Focus Session';
          this.classList.remove('btn-danger');
          this.classList.add('btn-primary');
          
          if (timerInterval) clearInterval(timerInterval);
          updateTimerUI(null);
          
          // One final KPI update to lock in the completed session
          updateMyWorkDashboard();
        }
      });
    }

    // Helper: Determine if a project belongs to current user
    function isMyProject(p, userIds, allTasks) {
      if (!p || p.isDeleted || p.isArchived) return false;

      // 1. Check simple team array (contains employee IDs like EMP-001, initials, or names)
      if (Array.isArray(p.team)) {
        for (let i = 0; i < p.team.length; i++) {
          const m = String(p.team[i] || '').trim().toLowerCase();
          if (m && userIds.has(m)) return true;
        }
      }

      // 2. Check detailedTeam array (objects: { id, name, role })
      if (Array.isArray(p.detailedTeam)) {
        for (let i = 0; i < p.detailedTeam.length; i++) {
          const dt = p.detailedTeam[i];
          if (!dt) continue;
          const dtId = String(dt.id || '').trim().toLowerCase();
          const dtName = String(dt.name || '').trim().toLowerCase();
          if (dtId && userIds.has(dtId)) return true;
          if (dtName && userIds.has(dtName)) return true;
        }
      }

      // 3. Check owner field (e.g. 'Shahim')
      if (p.owner) {
        const o = String(p.owner).trim().toLowerCase();
        if (userIds.has(o)) return true;
        for (const id of userIds) {
          if (id.length > 2 && o.includes(id)) return true;
        }
      }

      // 4. Check manager / managingPerson / lead
      const mgr = p.manager || p.managingPerson || p.lead;
      if (mgr) {
        const m = String(mgr).trim().toLowerCase();
        if (userIds.has(m)) return true;
        for (const id of userIds) {
          if (id.length > 2 && m.includes(id)) return true;
        }
      }

      // 5. Check createdBy
      if (p.createdBy) {
        const c = String(p.createdBy).trim().toLowerCase();
        if (userIds.has(c)) return true;
      }

      // 6. Check assignedTo
      if (p.assignedTo) {
        const a = String(p.assignedTo).trim().toLowerCase();
        if (userIds.has(a)) return true;
      }

      // 7. Check if user is assigned any task within this project
      if (Array.isArray(allTasks)) {
        const hasTaskInProject = allTasks.some(t => {
          if (t.status === 'Archived') return false;
          const isThisProject = (t.projectId && t.projectId === p.id) ||
                                (t.project && (t.project === p.name || t.project === p.id));
          return isThisProject && isMyTask(t);
        });
        if (hasTaskInProject) return true;
      }

      return false;
    }

    // 6. My Projects — Dynamic Rendering from Real Data
    function renderMyProjects(allProjects, allTasks) {
      const grid = document.getElementById('my-projects-grid');
      if (!grid) return;

      const userIds = resolveUserIdentities();

      // Filter to current user's projects
      const myProjects = (allProjects || []).filter(p => isMyProject(p, userIds, allTasks));

      // Clear existing content
      grid.innerHTML = '';

      if (myProjects.length === 0) {
        grid.innerHTML = '<div style="grid-column:1/-1;color:var(--text-3);font-size:14px;padding:24px 0;text-align:center;">No projects assigned yet.</div>';
        return;
      }

      myProjects.forEach(project => {
        const progressRaw = parseInt(project.progress, 10);
        const progress = isNaN(progressRaw) ? 0 : Math.max(0, Math.min(100, progressRaw));
        
        let dueLabel = 'Not set';
        if (project.dueDate) {
          try {
            const dt = new Date(project.dueDate);
            dueLabel = isNaN(dt.getTime()) ? project.dueDate : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
          } catch(e) {
            dueLabel = project.dueDate;
          }
        }
        const name = project.name || 'Unnamed Project';

        // Determine progress bar colour
        let barColor = '';
        if (progress >= 80) barColor = 'background:var(--success);';
        else if (progress >= 50) barColor = ''; // default primary colour
        else if (progress >= 30) barColor = 'background:var(--warning);';
        else if (progress < 30) barColor = 'background:var(--danger);';

        // Find the next open task for this project (first non-completed, non-archived task)
        const nextTask = (allTasks || []).find(t =>
          (t.projectId === project.id || t.project === project.name || t.project === project.client) &&
          t.status !== 'Completed' && t.status !== 'Archived'
        );
        const nextLabel = nextTask ? nextTask.title : 'Not set';

        // Build card HTML matching the exact existing template
        const card = document.createElement('div');
        card.className = 'proj-card';
        card.dataset.projectId = project.id;
        card.style.cursor = 'pointer';
        card.innerHTML = `
          <div>
            <div class="proj-title">${name}</div>
            <div class="proj-due">Due: ${dueLabel}</div>
          </div>
          <div class="proj-progress">
            <div class="proj-prog-label"><span>Progress</span> <span>${progress}%</span></div>
            <div class="proj-prog-bar">
              <div class="proj-prog-fill" style="width: ${progress}%; ${barColor}"></div>
            </div>
          </div>
          <div class="proj-next">Next: ${nextLabel}</div>
          <button class="btn btn-ghost btn-sm proj-view-btn"
            style="border:1px solid var(--border); width:100%; margin-top:4px;">View Project</button>
        `;

        function openProject() {
          localStorage.setItem('verde_pending_project_view', project.id);
          const a = document.createElement('a');
          a.href = '../projects/index.html';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }

        card.addEventListener('click', openProject);
        const viewBtn = card.querySelector('.proj-view-btn');
        if (viewBtn) {
          viewBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            openProject();
          });
        }

        grid.appendChild(card);
      });
    }

    // Load real project data and render
    function loadAndRenderProjects() {
      const getProjPromise = (window.VerdeServices && window.VerdeServices.Projects)
        ? window.VerdeServices.Projects.getProjects({ includeArchived: false })
        : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_projects') || '[]'));

      const getTasksPromise = (window.VerdeServices && window.VerdeServices.Tasks)
        ? window.VerdeServices.Tasks.getTasks()
        : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_tasks') || '[]'));

      Promise.all([getProjPromise, getTasksPromise])
        .then(([projects, tasks]) => {
          window.cachedProjects = projects || [];
          renderMyProjects(projects, tasks);
        })
        .catch(err => {
          console.error("Failed to fetch data for My Projects:", err);
          const p = JSON.parse(localStorage.getItem('verde_os_projects') || '[]');
          const t = JSON.parse(localStorage.getItem('verde_os_tasks') || '[]');
          renderMyProjects(p, t);
        });
    }
    
    // Call load once directly
    loadAndRenderProjects();

    // 9. Real-time Synchronization Listeners
    window.addEventListener('verde:projects-updated', function() {
      loadAndRenderProjects();
    });

    window.addEventListener('verde:tasks-updated', function() {
      updateMyWorkDashboard();
      loadAndRenderProjects();
    });

    window.addEventListener('verde:team-updated', function() {
      updateMyWorkDashboard();
      loadAndRenderProjects();
    });

    window.addEventListener('storage', function(e) {
      if (!e.key || e.key === 'verde_os_projects' || e.key === 'verde_os_tasks' || e.key === 'verde_os_team_employees' || e.key === 'verde_session') {
        updateMyWorkDashboard();
        loadAndRenderProjects();
      }
    });

    // 7. Personal Notes
    const notesInput = document.querySelector('.notes-input');
    const clearNotesBtn = Array.from(document.querySelectorAll('.btn')).find(b => b.textContent.includes('Clear'));
    
    if (notesInput) {
      const savedNote = localStorage.getItem(NOTES_KEY);
      if (savedNote) {
        notesInput.value = savedNote;
      }
      
      notesInput.addEventListener('input', function() {
        localStorage.setItem(NOTES_KEY, this.value);
      });
    }
    
    if (clearNotesBtn && notesInput) {
      clearNotesBtn.addEventListener('click', function() {
        notesInput.value = '';
        localStorage.removeItem(NOTES_KEY);
      });
    }

    // 8. Quick Access Cards
    document.querySelectorAll('.quick-card').forEach(card => {
      card.addEventListener('click', function() {
        const title = this.querySelector('.quick-text')?.textContent.trim();
        let targetHref = '';
        if (title === 'Pinned Projects') targetHref = '../projects/index.html';
        else if (title === 'Recent Files') targetHref = '../workspace/index.html';
        else if (title === 'Bookmarked Tasks') targetHref = '../tasks/index.html';
        else if (title === 'Draft Documents') targetHref = '../workspace/index.html';

        if (targetHref) {
          const a = document.createElement('a');
          a.href = targetHref;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
      });
    });

    // Additional Work Modal (log unscheduled completed work)
    (function initAdditionalWorkModal() {
      const openBtn = document.getElementById('btn-log-additional-work');
      const modal = document.getElementById('additional-work-modal');
      const closeBtn = document.getElementById('btn-close-add-work');
      const cancelBtn = document.getElementById('btn-cancel-add-work');
      const form = document.getElementById('form-additional-work');
      const projSel = document.getElementById('sel-add-work-project');
      const titleInp = document.getElementById('inp-add-work-title');
      const hoursInp = document.getElementById('inp-add-work-hours');
      const notesInp = document.getElementById('inp-add-work-notes');
      const submitBtn = document.getElementById('btn-submit-add-work');

      function closeModal() {
        if (modal) {
          modal.classList.remove('active');
          modal.style.display = 'none';
        }
      }

      function populateProjects() {
        if (!projSel) return;
        const pListPromise = (window.VerdeServices && window.VerdeServices.Projects && window.VerdeServices.Projects.getProjects)
          ? window.VerdeServices.Projects.getProjects().catch(() => [])
          : Promise.resolve([]);
        pListPromise.then(projs => {
          projSel.innerHTML = '<option value="">General / Unlinked</option>';
          (projs || []).filter(p => p && !p.isDeleted).forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.id;
            opt.textContent = p.name || p.id;
            projSel.appendChild(opt);
          });
        });
      }

      if (openBtn && modal) {
        openBtn.addEventListener('click', function () {
          if (titleInp) titleInp.value = '';
          if (hoursInp) hoursInp.value = '0.5';
          if (notesInp) notesInp.value = '';
          populateProjects();
          modal.style.display = 'flex';
          modal.classList.add('active');
          if (titleInp) setTimeout(() => titleInp.focus(), 50);
        });
      }
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
      if (modal) {
        modal.addEventListener('click', function (e) {
          if (e.target === modal) closeModal();
        });
      }

      if (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const title = titleInp ? titleInp.value.trim() : '';
          if (!title) {
            if (window.VerdeToast) window.VerdeToast.error('Please enter the work done.');
            return;
          }
          if (!window.VerdeServices || !window.VerdeServices.Tasks) return;

          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Saving...';
          }

          try {
            const now = new Date();
            const todayIso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
            const u = (window.VERDE_SESSION && window.VERDE_SESSION.getUser && window.VERDE_SESSION.getUser()) || currentUser || {};
            const primaryName = u.name || u.email || 'Member';
            const primaryId = u.employeeId || u.id || u.userId || 'EMP-001';
            const projId = projSel ? projSel.value : '';
            const projName = (projSel && projSel.selectedOptions[0] && projId) ? projSel.selectedOptions[0].textContent : '';

            window.VerdeServices.Tasks.createTask({
              title: title,
              description: notesInp ? notesInp.value.trim() : '',
              projectId: projId || null,
              project: projName,
              assigneeId: primaryId,
              assignee: primaryName,
              status: 'Completed',
              priority: 'Medium',
              dueDate: todayIso,
              estimatedHours: parseFloat(hoursInp ? hoursInp.value : 0) || 0,
              tags: ['__additional_task'],
              completedAt: now.toISOString(),
              completedBy: primaryName
            }).then(function () {
              if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Mark as Done';
              }
              closeModal();
              if (window.VerdeToast) window.VerdeToast.success('Additional work logged as done!');
              updateMyWorkDashboard();
            }).catch(function (err) {
              if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Mark as Done';
              }
              if (window.VerdeToast) window.VerdeToast.error((err && err.message) || 'Could not log additional work.');
            });
          } catch (err) {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = 'Mark as Done';
            }
            if (window.VerdeToast) window.VerdeToast.error((err && err.message) || 'Could not log additional work.');
          }
        });
      }
    })();

    // Realtime Supabase task listeners
    if (!window._verdeMyWorkListenerBound) {
      window._verdeMyWorkListenerBound = true;
      window.addEventListener('verde:tasks-updated', function () {
        if (typeof updateMyWorkDashboard === 'function') {
          updateMyWorkDashboard();
        }
      });
      window.addEventListener('verde:supabase-ready', function () {
        if (typeof updateMyWorkDashboard === 'function') {
          updateMyWorkDashboard();
        }
      });
    }
  }

  // Safe Initialization
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeMyWork);
  } else {
    initializeMyWork();
  }

})();