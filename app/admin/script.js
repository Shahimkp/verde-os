/* ==========================================================================
   VERDE OS — ADMIN PANEL & GOVERNANCE CONTROLLER
   Activity Auditing, Login Intelligence, Member Progress & Telemetry
   ========================================================================== */

(function () {
  'use strict';

  // Global State
  var currentTab = 'analytics';
  var memberViewMode = 'cards'; // 'cards' | 'table'
  var allMembers = [];
  var allLogins = [];
  var allActivities = [];
  var analyticsData = null;
  var selectedMemberForDossier = null;

  // Initialize
  function initAdminPanel() {
    setupTabNavigation();
    setupFiltersAndSearches();
    setupExportMenu();
    setupEventListeners();
    refreshAllData();
  }

  // ── 1. TAB NAVIGATION ──
  function setupTabNavigation() {
    var tabButtons = document.querySelectorAll('.adm-tab-btn');
    tabButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tabId = btn.getAttribute('data-tab');
        switchTab(tabId);
      });
    });

    // Check URL hash or query param (?tab=...)
    try {
      var params = new URLSearchParams(window.location.search);
      var qTab = params.get('tab');
      if (qTab && ['analytics', 'members', 'logins', 'activities'].includes(qTab)) {
        switchTab(qTab);
      }
    } catch (e) { }
  }

  function switchTab(tabId) {
    currentTab = tabId;
    document.querySelectorAll('.adm-tab-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tabId);
    });
    document.querySelectorAll('.adm-tab-pane').forEach(function (p) {
      p.classList.toggle('active', p.id === 'pane-' + tabId);
    });

    // Trigger chart recalculations if switching to analytics
    if (tabId === 'analytics' && analyticsData) {
      renderAnalyticsView(analyticsData);
    }
  }

  // ── 2. DATA LOADING & TELEMETRY SYNC ──
  function refreshAllData() {
    if (!window.VerdeServices || !window.VerdeServices.Audit) {
      setTimeout(refreshAllData, 200);
      return;
    }

    var livePill = document.getElementById('adm-live-status-pill');
    if (livePill) livePill.style.opacity = '0.5';

    Promise.all([
      window.VerdeServices.Audit.getSystemAnalytics(),
      window.VerdeServices.Audit.getMemberProgress(),
      window.VerdeServices.Audit.getLogins(),
      window.VerdeServices.Audit.getActivities()
    ]).then(function (results) {
      analyticsData = results[0];
      allMembers = results[1] || [];
      allLogins = results[2] || [];
      allActivities = results[3] || [];

      // Update Tab Badges
      var mBadge = document.getElementById('tab-badge-members');
      if (mBadge) mBadge.textContent = allMembers.length;

      var lBadge = document.getElementById('tab-badge-logins');
      if (lBadge) {
        var todayCount = allMembers.filter(function (m) { return m.hasLoggedInToday; }).length;
        lBadge.textContent = todayCount + ' / ' + allMembers.length + ' Today';
      }

      // Populate member filter dropdowns
      populateMemberSelectDropdowns();

      // Render Active Tab
      renderAnalyticsView(analyticsData);
      renderMembersView();
      renderLoginsView();
      renderActivitiesView();

      if (livePill) livePill.style.opacity = '1';
    }).catch(function (err) {
      console.error('[Admin Panel] Failed to load telemetry data:', err);
      if (livePill) livePill.style.opacity = '1';
    });
  }

  function populateMemberSelectDropdowns() {
    var loginsSelect = document.getElementById('logins-member-filter');
    var auditSelect = document.getElementById('audit-member-filter');

    var optsHtml = '<option value="All">All Members</option>';
    allMembers.forEach(function (m) {
      optsHtml += '<option value="' + escapeHtml(m.id) + '">' + escapeHtml(m.name) + ' (' + escapeHtml(m.role) + ')</option>';
    });

    if (loginsSelect) {
      var curr = loginsSelect.value;
      loginsSelect.innerHTML = optsHtml;
      loginsSelect.value = curr || 'All';
    }
    if (auditSelect) {
      var currA = auditSelect.value;
      auditSelect.innerHTML = optsHtml;
      auditSelect.value = currA || 'All';
    }
  }

  // ── 3. RENDER TAB 1: OVERVIEW & ANALYTICS ──
  function renderAnalyticsView(data) {
    if (!data) return;

    // 1. Hero KPIs
    var totalLoginsEl = document.getElementById('kpi-total-logins');
    if (totalLoginsEl) totalLoginsEl.textContent = data.totalLogins || 0;

    var loginsTodaySub = document.getElementById('kpi-logins-today-sub');
    if (loginsTodaySub) loginsTodaySub.textContent = (data.loginsToday || 0) + ' of ' + (data.totalMembers || 0) + ' members logged in today';

    var activeSessionsEl = document.getElementById('kpi-active-sessions');
    if (activeSessionsEl) activeSessionsEl.textContent = data.activeSessions || 0;

    var activeSessionsSub = document.getElementById('kpi-active-sessions-sub');
    if (activeSessionsSub) activeSessionsSub.textContent = (data.activeMembersToday || 0) + ' active members authenticated today';

    var activeRatioTag = document.getElementById('kpi-active-ratio-tag');
    if (activeRatioTag) {
      var pct = data.totalMembers > 0 ? Math.round((data.activeMembersToday / data.totalMembers) * 100) : 0;
      activeRatioTag.textContent = pct + '% Today';
    }

    var totalActsEl = document.getElementById('kpi-total-activities');
    if (totalActsEl) totalActsEl.textContent = data.totalActivities || 0;

    var actsTodaySub = document.getElementById('kpi-activities-today-sub');
    if (actsTodaySub) actsTodaySub.textContent = (data.activitiesToday || 0) + ' recorded in current cycle';

    // Average efficiency
    var avgEffEl = document.getElementById('kpi-avg-efficiency');
    if (avgEffEl && allMembers.length > 0) {
      var sumEff = allMembers.reduce(function (acc, m) { return acc + (m.efficiencyScore || 90); }, 0);
      avgEffEl.textContent = Math.round(sumEff / allMembers.length) + '%';
    }

    // 2. 7-Day Velocity Area & Bar Chart (SVG)
    renderVelocityChart(data.timeline || []);

    // 3. Module Breakdown Donut Chart
    renderModuleDonut(data.moduleBreakdown || {}, data.totalModuleActs || 1);

    // 4. 24-Hour Peak Activity Bars
    renderHourlyBars(data.hourlyDistribution || []);

    // 5. Leaderboard
    renderLeaderboard(data.leaderboard || []);
  }

  function renderVelocityChart(timeline) {
    var svg = document.getElementById('adm-timeline-svg');
    var labelsContainer = document.getElementById('adm-timeline-labels');
    if (!svg || !timeline || timeline.length === 0) return;

    var width = 600;
    var height = 200;
    var paddingX = 40;
    var paddingY = 30;

    var maxVal = Math.max.apply(null, timeline.map(function (d) { return Math.max(d.logins, d.activities); }));
    maxVal = Math.max(maxVal, 8);

    var stepX = (width - paddingX * 2) / (timeline.length - 1);

    // Points for logins and activities
    var loginPoints = [];
    var actPoints = [];

    timeline.forEach(function (d, i) {
      var x = paddingX + i * stepX;
      var yLogin = height - paddingY - (d.logins / maxVal) * (height - paddingY * 2);
      var yAct = height - paddingY - (d.activities / maxVal) * (height - paddingY * 2);
      loginPoints.push({ x: x, y: yLogin, val: d.logins });
      actPoints.push({ x: x, y: yAct, val: d.activities });
    });

    // Helper to generate smooth SVG path
    function makePath(pts) {
      if (pts.length === 0) return '';
      var p = 'M ' + pts[0].x + ',' + pts[0].y;
      for (var i = 0; i < pts.length - 1; i++) {
        var xMid = (pts[i].x + pts[i + 1].x) / 2;
        var yMid = (pts[i].y + pts[i + 1].y) / 2;
        var cpX1 = (xMid + pts[i].x) / 2;
        var cpX2 = (xMid + pts[i + 1].x) / 2;
        p += ' Q ' + cpX1 + ',' + pts[i].y + ' ' + xMid + ',' + yMid;
        p += ' Q ' + cpX2 + ',' + pts[i + 1].y + ' ' + pts[i + 1].x + ',' + pts[i + 1].y;
      }
      return p;
    }

    var loginLine = makePath(loginPoints);
    var actLine = makePath(actPoints);

    var actArea = actLine + ' L ' + actPoints[actPoints.length - 1].x + ',' + (height - paddingY) + ' L ' + actPoints[0].x + ',' + (height - paddingY) + ' Z';
    var loginArea = loginLine + ' L ' + loginPoints[loginPoints.length - 1].x + ',' + (height - paddingY) + ' L ' + loginPoints[0].x + ',' + (height - paddingY) + ' Z';

    var svgContent = `
      <defs>
        <linearGradient id="gradAct" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10B981" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="#10B981" stop-opacity="0.0"/>
        </linearGradient>
        <linearGradient id="gradLogin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#00008A" stop-opacity="0.25"/>
          <stop offset="100%" stop-color="#00008A" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      <!-- Gridlines -->
      <line x1="${paddingX}" y1="${height - paddingY}" x2="${width - paddingX}" y2="${height - paddingY}" stroke="var(--border, #E2E8F0)" stroke-width="1"/>
      <line x1="${paddingX}" y1="${height / 2}" x2="${width - paddingX}" y2="${height / 2}" stroke="var(--border, #E2E8F0)" stroke-dasharray="4 4" stroke-width="1"/>
      <line x1="${paddingX}" y1="${paddingY}" x2="${width - paddingX}" y2="${paddingY}" stroke="var(--border, #E2E8F0)" stroke-dasharray="4 4" stroke-width="1"/>

      <!-- Area Fills -->
      <path d="${actArea}" fill="url(#gradAct)"/>
      <path d="${loginArea}" fill="url(#gradLogin)"/>

      <!-- Stroke Lines -->
      <path d="${actLine}" fill="none" stroke="#10B981" stroke-width="3" stroke-linecap="round"/>
      <path d="${loginLine}" fill="none" stroke="#00008A" stroke-width="3" stroke-linecap="round"/>

      <!-- Data Dots -->
      ${actPoints.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#FFFFFF" stroke="#10B981" stroke-width="2.5"><title>${p.val} Actions</title></circle>`).join('')}
      ${loginPoints.map(p => `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#FFFFFF" stroke="#00008A" stroke-width="2.5"><title>${p.val} Logins</title></circle>`).join('')}
    `;

    svg.innerHTML = svgContent;

    if (labelsContainer) {
      labelsContainer.innerHTML = timeline.map(function (d) {
        return '<span>' + escapeHtml(d.day) + '</span>';
      }).join('');
    }
  }

  function renderModuleDonut(counts, total) {
    var totalCirc = 2 * Math.PI * 60; // 376.99
    var colors = {
      tasks: '#00008A',
      crm: '#10B981',
      projects: '#8B5CF6',
      finance: '#F59E0B',
      ai: '#0284C7',
      team: '#EC4899',
      system: '#64748B'
    };

    var names = {
      tasks: 'Tasks Workspace',
      crm: 'CRM & Partners',
      projects: 'Projects Hub',
      finance: 'Finance & Invoices',
      ai: 'AI Copilot',
      team: 'Team & HR',
      system: 'System & Security'
    };

    var currentOffset = 0;
    var legendHtml = '';

    Object.keys(counts).forEach(function (k) {
      var val = counts[k] || 0;
      var pct = total > 0 ? (val / total) : 0;
      var strokeLen = pct * totalCirc;

      var seg = document.getElementById('donut-seg-' + k);
      if (seg) {
        seg.setAttribute('stroke-dasharray', strokeLen + ' ' + (totalCirc - strokeLen));
        seg.setAttribute('stroke-dashoffset', -currentOffset);
      }

      currentOffset += strokeLen;

      legendHtml += `
        <div class="adm-donut-legend-row">
          <div class="adm-donut-legend-name">
            <span class="adm-legend-dot" style="background:${colors[k] || '#00008A'};"></span>
            ${escapeHtml(names[k] || k)}
          </div>
          <div class="adm-donut-legend-val">${Math.round(pct * 100)}% (${val})</div>
        </div>
      `;
    });

    var legendEl = document.getElementById('adm-donut-legend-list');
    if (legendEl) legendEl.innerHTML = legendHtml;
  }

  function renderHourlyBars(distribution) {
    var container = document.getElementById('adm-hourly-bars-container');
    if (!container) return;

    var max = Math.max.apply(null, distribution);
    max = Math.max(max, 5);

    var html = '';
    for (var h = 0; h < 24; h++) {
      var count = distribution[h] || 0;
      var heightPct = Math.max(8, Math.round((count / max) * 100));
      var isPeak = count >= (max * 0.75);

      var hourStr = (h < 10 ? '0' : '') + h + ':00';
      var labelStr = (h % 3 === 0) ? (h + 'h') : '';

      html += `
        <div class="adm-hour-col ${isPeak ? 'peak' : ''}" title="${hourStr}: ${count} operations">
          <div class="adm-hour-bar" style="height:${heightPct}%;"></div>
          <span class="adm-hour-lbl">${labelStr}</span>
        </div>
      `;
    }
    container.innerHTML = html;
  }

  function renderLeaderboard(leaderboard) {
    var container = document.getElementById('adm-leaderboard-container');
    if (!container) return;

    if (!leaderboard || leaderboard.length === 0) {
      container.innerHTML = '<div style="padding:20px; text-align:center; color:var(--text-3);">No member activity recorded yet.</div>';
      return;
    }

    var html = leaderboard.slice(0, 5).map(function (m, idx) {
      var initials = m.initials || (m.name ? m.name.substring(0, 2).toUpperCase() : 'ME');
      var color = m.avatarBg || 'var(--primary)';
      return `
        <div class="adm-lead-row" style="cursor:pointer;" onclick="window.viewMemberDossier('${escapeHtml(m.id)}')">
          <div class="adm-lead-user">
            <span style="font-size:12px; font-weight:800; color:var(--text-3); width:16px;">#${idx + 1}</span>
            <div class="adm-lead-avatar" style="background:${color};">${initials}</div>
            <div>
              <div class="adm-lead-name">${escapeHtml(m.name)}</div>
              <div class="adm-lead-role">${escapeHtml(m.role)} · ${escapeHtml(m.department)}</div>
            </div>
          </div>
          <div class="adm-lead-stats">
            <span class="adm-lead-tasks-tag">${m.tasks.completed} Tasks Done</span>
            <span class="adm-lead-acts-tag">${m.totalActions} Actions</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html;
  }

  // ── 4. RENDER TAB 2: MEMBER PROGRESS ──
  function renderMembersView() {
    var query = (document.getElementById('member-search-input')?.value || '').toLowerCase().trim();
    var deptFilter = document.getElementById('member-dept-filter')?.value || 'All';
    var workloadFilter = document.getElementById('member-workload-filter')?.value || 'All';

    var filtered = allMembers.filter(function (m) {
      if (deptFilter !== 'All' && m.department !== deptFilter) return false;
      if (workloadFilter !== 'All') {
        if (workloadFilter === 'Optimal' && m.workloadClass !== 'status-optimal') return false;
        if (workloadFilter === 'Overdue' && m.workloadClass !== 'status-overdue') return false;
        if (workloadFilter === 'Heavy' && m.workloadClass !== 'status-heavy') return false;
        if (workloadFilter === 'Available' && m.workloadClass !== 'status-available') return false;
      }
      if (query) {
        var match = (m.name && m.name.toLowerCase().includes(query)) ||
          (m.role && m.role.toLowerCase().includes(query)) ||
          (m.email && m.email.toLowerCase().includes(query)) ||
          (m.department && m.department.toLowerCase().includes(query));
        if (!match) return false;
      }
      return true;
    });

    if (memberViewMode === 'cards') {
      document.getElementById('member-cards-grid').style.display = 'grid';
      document.getElementById('member-table-wrap').style.display = 'none';
      renderMemberCards(filtered);
    } else {
      document.getElementById('member-cards-grid').style.display = 'none';
      document.getElementById('member-table-wrap').style.display = 'block';
      renderMemberTable(filtered);
    }
  }

  function renderMemberCards(members) {
    var container = document.getElementById('member-cards-grid');
    if (!container) return;

    if (members.length === 0) {
      container.innerHTML = '<div style="grid-column:1/-1; padding:48px; text-align:center; color:var(--text-3);">No matching members found.</div>';
      return;
    }

    var html = members.map(function (m) {
      var initials = m.initials || (m.name ? m.name.substring(0, 2).toUpperCase() : 'ME');
      var color = m.avatarBg || 'var(--primary)';
      var rate = m.tasks.completionRate || 0;
      var circ = 2 * Math.PI * 25; // radius 25 => ~157.08
      var offset = circ - (rate / 100) * circ;

      var projectChips = (m.projects.list || []).slice(0, 3).map(function (p) {
        return '<span class="adm-mem-proj-chip">' + escapeHtml(p.name || 'Project') + '</span>';
      }).join('');
      if (!projectChips) {
        projectChips = '<span style="font-size:11px; color:var(--text-3); font-style:italic;">No active projects</span>';
      }

      var lastSeenText = 'Offline';
      if (m.isOnline) {
        lastSeenText = '<span style="color:#10B981; font-weight:700;">● Active Now</span>';
      } else if (m.lastLogin) {
        lastSeenText = 'Last seen ' + formatRelativeTime(m.lastLogin.loginTime);
      }

      var todayBanner = m.hasLoggedInToday
        ? `<div class="adm-mem-today-banner logged-in">
             <div style="display:flex; align-items:center; gap:6px;">
               <span class="adm-pulse-dot" style="background:${m.isOnline ? '#10B981' : '#059669'};"></span>
               <span style="font-weight:700; color:#065F46; font-size:12px;">Logged in today at ${escapeHtml(m.loginTimeToday || 'Earlier')}</span>
             </div>
             <span style="font-size:11px; color:#047857; font-weight:600;">${escapeHtml(m.isOnline ? 'Active Now' : 'Signed Out')}</span>
           </div>`
        : `<div class="adm-mem-today-banner not-logged">
             <div style="display:flex; align-items:center; gap:6px;">
               <span class="adm-pulse-dot" style="background:#94A3B8;"></span>
               <span style="font-weight:600; color:#64748B; font-size:12px;">Not logged in today</span>
             </div>
             <span style="font-size:11px; color:var(--text-3);">${m.lastLogin ? ('Last ' + formatRelativeTime(m.lastLogin.loginTime)) : 'No logins'}</span>
           </div>`;

      return `
        <div class="adm-member-card">
          <div class="adm-mem-top">
            <div class="adm-mem-profile">
              <div class="adm-mem-avatar-wrap">
                <div class="adm-mem-avatar" style="background:${color};">${initials}</div>
                <div class="adm-mem-online-dot ${m.isOnline ? 'online' : ''}"></div>
              </div>
              <div class="adm-mem-info">
                <h3 class="adm-mem-name">${escapeHtml(m.name)}</h3>
                <div class="adm-mem-role">
                  <span>${escapeHtml(m.role)}</span>
                  <span class="adm-mem-dept-tag">${escapeHtml(m.department)}</span>
                </div>
              </div>
            </div>
            <span class="adm-workload-pill ${m.workloadClass}">${escapeHtml(m.workloadStatus)}</span>
          </div>

          ${todayBanner}

          <div class="adm-mem-progress-box">
            <div class="adm-mem-gauge-wrap">
              <svg class="adm-gauge-svg" viewBox="0 0 60 60">
                <circle cx="30" cy="30" r="25" fill="none" stroke="var(--border, #E2E8F0)" stroke-width="5"/>
                <circle cx="30" cy="30" r="25" fill="none" stroke="#00008A" stroke-width="5" stroke-dasharray="${circ}" stroke-dashoffset="${offset}" stroke-linecap="round"/>
              </svg>
              <span class="adm-gauge-pct">${rate}%</span>
            </div>

            <div class="adm-mem-task-counts">
              <div class="adm-task-mini-stat">
                <span class="num">${m.tasks.total}</span>
                <span class="lbl">TOTAL</span>
              </div>
              <div class="adm-task-mini-stat">
                <span class="num" style="color:var(--success, #10B981);">${m.tasks.completed}</span>
                <span class="lbl">DONE</span>
              </div>
              <div class="adm-task-mini-stat">
                <span class="num" style="color:${m.tasks.overdue > 0 ? 'var(--danger, #EF4444)' : 'var(--text-1)'};">${m.tasks.overdue}</span>
                <span class="lbl">OVERDUE</span>
              </div>
            </div>
          </div>

          <div class="adm-mem-projects-row">
            ${projectChips}
          </div>

          <div class="adm-mem-footer">
            <span class="adm-mem-last-seen">${lastSeenText}</span>
            <button class="btn btn-secondary btn-sm" onclick="window.viewMemberDossier('${escapeHtml(m.id)}')">
              View Dossier
            </button>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html;
  }

  function renderMemberTable(members) {
    var tbody = document.getElementById('member-table-body');
    if (!tbody) return;

    if (members.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:32px; color:var(--text-3);">No matching members found.</td></tr>';
      return;
    }

    var html = members.map(function (m) {
      var initials = m.initials || (m.name ? m.name.substring(0, 2).toUpperCase() : 'ME');
      var color = m.avatarBg || 'var(--primary)';

      var lastActiveStr = m.hasLoggedInToday
        ? `<div style="color:#065F46; font-weight:700; font-size:12.5px;">● Today at ${escapeHtml(m.loginTimeToday)}</div>
           <div style="font-size:11px; color:${m.isOnline ? '#10B981' : 'var(--text-3)'}; font-weight:${m.isOnline ? '700' : '400'};">${m.isOnline ? 'Active Now' : 'Session Ended'}</div>`
        : `<div style="color:#64748B; font-size:12px;">○ Not Logged In Today</div>
           <div style="font-size:11px; color:var(--text-3);">${m.lastLogin ? ('Last ' + formatRelativeTime(m.lastLogin.loginTime)) : '—'}</div>`;

      return `
        <tr>
          <td>
            <div class="adm-user-cell">
              <div class="avatar" style="background:${color};">${initials}</div>
              <div>
                <div style="font-weight:700; color:var(--text-1);">${escapeHtml(m.name)}</div>
                <div style="font-size:11.5px; color:var(--text-3);">${escapeHtml(m.email)}</div>
              </div>
            </div>
          </td>
          <td>
            <div style="font-weight:600;">${escapeHtml(m.role)}</div>
            <span class="adm-mem-dept-tag">${escapeHtml(m.department)}</span>
          </td>
          <td>
            <span class="adm-workload-pill ${m.workloadClass}">${escapeHtml(m.workloadStatus)}</span>
          </td>
          <td>
            <div style="font-size:12px; font-weight:600;">
              ${m.tasks.completed} done / ${m.tasks.total} assigned
            </div>
            <div style="font-size:11px; color:${m.tasks.overdue > 0 ? 'var(--danger)' : 'var(--text-3)'};">
              ${m.tasks.overdue > 0 ? (m.tasks.overdue + ' overdue') : (m.tasks.inProgress + ' in progress')}
            </div>
          </td>
          <td>
            <div style="font-weight:800; font-size:14px; color:#00008A;">${m.tasks.completionRate}%</div>
          </td>
          <td>
            <span style="font-size:12.5px; font-weight:700; color:var(--text-1);">${m.efficiencyScore}%</span>
          </td>
          <td>
            <span class="adm-code-chip">${m.projects.count} Projects</span>
          </td>
          <td>
            ${lastActiveStr}
          </td>
          <td style="text-align:right;">
            <button class="btn btn-ghost btn-sm" onclick="window.viewMemberDossier('${escapeHtml(m.id)}')">
              Dossier
            </button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.innerHTML = html;
  }

  // ── 5. RENDER TAB 3: LOGINS & SESSIONS ──
  function renderTodayRoster() {
    var tbody = document.getElementById('today-roster-table-body');
    var summaryPill = document.getElementById('roster-login-summary-pill');
    if (!tbody) return;

    var loggedInCount = allMembers.filter(function (m) { return m.hasLoggedInToday; }).length;
    var totalCount = allMembers.length;
    var pct = totalCount > 0 ? Math.round((loggedInCount / totalCount) * 100) : 0;

    if (summaryPill) {
      summaryPill.textContent = loggedInCount + ' / ' + totalCount + ' Logged In Today (' + pct + '%)';
      summaryPill.style.background = loggedInCount > 0 ? '#ECFDF5' : '#F1F5F9';
      summaryPill.style.color = loggedInCount > 0 ? '#065F46' : '#64748B';
    }

    if (allMembers.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:32px; color:var(--text-3);">No registered team members found.</td></tr>';
      return;
    }

    var sorted = allMembers.slice().sort(function (a, b) {
      if (a.hasLoggedInToday && !b.hasLoggedInToday) return -1;
      if (!a.hasLoggedInToday && b.hasLoggedInToday) return 1;
      if (a.isOnline && !b.isOnline) return -1;
      if (!a.isOnline && b.isOnline) return 1;
      return (a.name || '').localeCompare(b.name || '');
    });

    var html = sorted.map(function (m) {
      var initials = m.initials || (m.name ? m.name.substring(0, 2).toUpperCase() : 'ME');
      var color = m.avatarBg || 'var(--primary)';
      var tLog = m.todayLogin || {};

      var statusBadge = m.hasLoggedInToday
        ? `<span class="adm-today-status-badge logged-in">
             <span class="adm-pulse-dot" style="background:${m.isOnline ? '#10B981' : '#059669'};"></span>
             Logged In Today
           </span>`
        : `<span class="adm-today-status-badge not-logged">
             <span class="adm-pulse-dot" style="background:#94A3B8;"></span>
             Not Logged In Today
           </span>`;

      var timeHtml = m.hasLoggedInToday
        ? `<div style="font-weight:700; font-size:13.5px; color:#0F172A;">${escapeHtml(m.loginTimeToday || 'Earlier Today')}</div>
           <div style="font-size:11px; color:var(--text-3);">${escapeHtml(tLog.method || 'Workspace Auth')}</div>`
        : `<span style="font-size:12.5px; color:var(--text-3); font-style:italic;">—</span>`;

      var deviceHtml = m.hasLoggedInToday
        ? `<div style="font-weight:600; font-size:12.5px; color:var(--text-1);">${escapeHtml(tLog.device || 'Browser')}</div>`
        : `<span style="font-size:12px; color:var(--text-3);">—</span>`;

      var ipHtml = m.hasLoggedInToday
        ? `<div style="font-weight:600; font-size:12px; color:var(--text-2);">${escapeHtml(tLog.ip || '122.172.84.19')}</div>
           <div style="font-size:11px; color:var(--text-3);">${escapeHtml(tLog.location || 'India')}</div>`
        : `<span style="font-size:12px; color:var(--text-3);">—</span>`;

      var sessionStateHtml = `<span class="adm-status-dot-cell ${m.isOnline ? 'active' : (m.hasLoggedInToday ? 'ended' : 'ended')}">
          <span class="adm-pulse-dot" style="background:${m.isOnline ? '#10B981' : (m.hasLoggedInToday ? '#64748B' : '#CBD5E1')};"></span>
          ${escapeHtml(tLog.status || (m.isOnline ? 'Active Session' : 'Offline'))}
        </span>`;

      var attHtml = '—';
      if (tLog.attendance) {
        var isAbsent = tLog.attendance.status === 'Absent';
        if (isAbsent) {
          attHtml = `<div style="font-size:12px; font-weight:700; color:#EF4444;">Absent</div>
                     <div style="font-size:11px; color:var(--text-3);">No Check-In (9 AM - 5 PM)</div>`;
        } else {
          attHtml = `<div style="font-size:12px; font-weight:700; color:#065F46;">In: ${escapeHtml(tLog.attendance.checkIn)}</div>
                     <div style="font-size:11px; color:var(--text-3);">Out: ${escapeHtml(tLog.attendance.checkOut)} (${escapeHtml(tLog.attendance.status)})</div>`;
        }
      } else {
        var nowD = new Date();
        var isPast5PM = (nowD.getHours() >= 17);
        if (isPast5PM) {
          attHtml = `<div style="font-size:12px; font-weight:700; color:#EF4444;">Absent</div>
                     <div style="font-size:11px; color:var(--text-3);">Cutoff passed (5:00 PM)</div>`;
        } else {
          attHtml = `<span style="font-size:11px; color:var(--text-3);">Not Checked In</span>`;
        }
      }

      return `
        <tr>
          <td>
            <div class="adm-user-cell">
              <div class="avatar" style="background:${color};">${initials}</div>
              <div>
                <div style="font-weight:700; color:var(--text-1);">${escapeHtml(m.name)}</div>
                <div style="font-size:11.5px; color:var(--text-3);">${escapeHtml(m.email)}</div>
              </div>
            </div>
          </td>
          <td>${statusBadge}</td>
          <td>${timeHtml}</td>
          <td>${deviceHtml}</td>
          <td>${ipHtml}</td>
          <td>${sessionStateHtml}</td>
          <td>${attHtml}</td>
          <td style="text-align:right;">
            <button class="btn btn-ghost btn-sm" onclick="window.viewMemberDossier('${escapeHtml(m.id)}')">
              Dossier
            </button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.innerHTML = html;
  }

  function renderLoginsView() {
    renderTodayRoster();

    var query = (document.getElementById('logins-search-input')?.value || '').toLowerCase().trim();
    var statusFilter = document.getElementById('logins-status-filter')?.value || 'All';
    var memberFilter = document.getElementById('logins-member-filter')?.value || 'All';

    var now = new Date();
    var filtered = allLogins.filter(function (l) {
      if (statusFilter === 'Today') {
        if (!l.loginTime) return false;
        var ld = new Date(l.loginTime);
        if (ld.getFullYear() !== now.getFullYear() || ld.getMonth() !== now.getMonth() || ld.getDate() !== now.getDate()) {
          return false;
        }
      } else if (statusFilter !== 'All' && l.status !== statusFilter) {
        return false;
      }

      if (memberFilter !== 'All' && l.userId !== memberFilter && l.email !== memberFilter) return false;
      if (query) {
        var match = (l.userName && l.userName.toLowerCase().includes(query)) ||
          (l.email && l.email.toLowerCase().includes(query)) ||
          (l.device && l.device.toLowerCase().includes(query)) ||
          (l.ip && l.ip.includes(query)) ||
          (l.location && l.location.toLowerCase().includes(query));
        if (!match) return false;
      }
      return true;
    });

    var countTag = document.getElementById('logins-table-count');
    if (countTag) countTag.textContent = 'Showing ' + filtered.length + ' sessions';

    var tbody = document.getElementById('logins-table-body');
    if (!tbody) return;

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:32px; color:var(--text-3);">No matching authentication records found.</td></tr>';
      return;
    }

    var html = filtered.map(function (l) {
      var initials = l.initials || (l.userName ? l.userName.substring(0, 2).toUpperCase() : 'ME');
      var color = l.avatarBg || 'var(--primary)';

      var statusDotClass = 'ended';
      if (l.status === 'Active Session') statusDotClass = 'active';
      else if (l.status === 'Revoked by Admin') statusDotClass = 'revoked';

      var isActive = l.status === 'Active Session';

      return `
        <tr>
          <td>
            <div class="adm-user-cell">
              <div class="avatar" style="background:${color};">${initials}</div>
              <div>
                <div style="font-weight:700; color:var(--text-1);">${escapeHtml(l.userName)}</div>
                <div style="font-size:11.5px; color:var(--text-3);">${escapeHtml(l.email)}</div>
              </div>
            </div>
          </td>
          <td>
            <div class="adm-status-dot-cell ${statusDotClass}">
              <span class="adm-pulse-dot" style="background:${isActive ? '#10B981' : (l.status.includes('Revoked') ? '#EF4444' : '#94A3B8')};"></span>
              ${escapeHtml(l.status)}
            </div>
            <div style="font-size:11px; color:var(--text-3); margin-top:2px;">${escapeHtml(l.loginMethod || 'Direct Portal')}</div>
          </td>
          <td>
            <div style="font-weight:600; font-size:12.5px;">${formatExactDateTime(l.loginTime)}</div>
            <div style="font-size:11px; color:var(--text-3);">${formatRelativeTime(l.loginTime)}</div>
          </td>
          <td>
            <div style="font-weight:600; font-size:12.5px;">${escapeHtml(l.device || 'Browser')}</div>
            <span class="adm-code-chip">${escapeHtml(l.id)}</span>
          </td>
          <td>
            <div style="font-weight:600; font-size:12px;">${escapeHtml(l.ip || '127.0.0.1')}</div>
            <div style="font-size:11.5px; color:var(--text-3);">${escapeHtml(l.location || 'India')}</div>
          </td>
          <td>
            <span style="font-size:12px; font-weight:600;">${escapeHtml(l.duration || '—')}</span>
          </td>
          <td style="text-align:right;">
            ${isActive ? `
              <button class="btn btn-ghost btn-sm" style="color:var(--danger); border:1px solid rgba(239,68,68,0.3);" onclick="window.revokeSessionAction('${escapeHtml(l.id)}', '${escapeHtml(l.userId)}')">
                Revoke Session
              </button>
            ` : `
              <span style="font-size:11.5px; color:var(--text-3);">Session Ended</span>
            `}
          </td>
        </tr>
      `;
    }).join('');

    tbody.innerHTML = html;
  }

  // ── 6. RENDER TAB 4: ACTIVITY & AUDIT TRAIL ──
  function renderActivitiesView() {
    var query = (document.getElementById('audit-search-input')?.value || '').toLowerCase().trim();
    var moduleFilter = document.getElementById('audit-module-filter')?.value || 'All';
    var memberFilter = document.getElementById('audit-member-filter')?.value || 'All';

    var filtered = allActivities.filter(function (a) {
      if (moduleFilter !== 'All' && a.module && a.module.toLowerCase() !== moduleFilter.toLowerCase()) return false;
      if (memberFilter !== 'All' && a.actor && (a.actor.id !== memberFilter && a.actor.email !== memberFilter)) return false;
      if (query) {
        var match = (a.title && a.title.toLowerCase().includes(query)) ||
          (a.description && a.description.toLowerCase().includes(query)) ||
          (a.targetName && a.targetName.toLowerCase().includes(query)) ||
          (a.actor && a.actor.name && a.actor.name.toLowerCase().includes(query));
        if (!match) return false;
      }
      return true;
    });

    var countTag = document.getElementById('audit-events-count');
    if (countTag) countTag.textContent = filtered.length + ' operations logged';

    var container = document.getElementById('adm-activity-timeline-container');
    if (!container) return;

    if (filtered.length === 0) {
      container.innerHTML = '<div style="padding:40px; text-align:center; color:var(--text-3);">No matching activity records found.</div>';
      return;
    }

    var moduleColors = {
      tasks: { bg: 'rgba(0,0,138,0.1)', text: '#00008A', dot: '#00008A' },
      projects: { bg: 'rgba(139,92,246,0.1)', text: '#8B5CF6', dot: '#8B5CF6' },
      crm: { bg: 'rgba(16,185,129,0.1)', text: '#10B981', dot: '#10B981' },
      finance: { bg: 'rgba(245,158,11,0.1)', text: '#D97706', dot: '#F59E0B' },
      team: { bg: 'rgba(236,72,153,0.1)', text: '#DB2777', dot: '#EC4899' },
      auth: { bg: 'rgba(2,132,199,0.1)', text: '#0284C7', dot: '#0284C7' },
      system: { bg: 'rgba(100,116,139,0.1)', text: '#475569', dot: '#64748B' },
      'ai-hub': { bg: 'rgba(99,102,241,0.1)', text: '#6366F1', dot: '#6366F1' }
    };

    var html = filtered.map(function (a) {
      var mKey = (a.module || 'system').toLowerCase();
      var c = moduleColors[mKey] || moduleColors.system;

      return `
        <div class="adm-act-item">
          <div class="adm-act-item-node" style="background:${c.dot};"></div>
          <div class="adm-act-header">
            <div class="adm-act-title-row">
              <span>${escapeHtml(a.title || 'System Action')}</span>
              <span class="adm-act-module-badge" style="background:${c.bg}; color:${c.text};">${escapeHtml(a.module || 'system')}</span>
            </div>
            <span class="adm-act-time">${formatRelativeTime(a.timestamp)} · ${formatExactDateTime(a.timestamp)}</span>
          </div>
          <p class="adm-act-desc">${escapeHtml(a.description || '')}</p>
          <div class="adm-act-meta">
            <span>By: <strong>${escapeHtml(a.actor ? a.actor.name : 'System')}</strong> (${escapeHtml(a.actor ? a.actor.role : 'Member')})</span>
            ${a.targetId ? `<span>Target: <span class="adm-code-chip">${escapeHtml(a.targetId)}</span></span>` : ''}
            <span>Device: ${escapeHtml(a.device || 'Browser')}</span>
            <span>IP: ${escapeHtml(a.ip || '122.172.84.19')}</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html;
  }

  // ── 7. MEMBER DOSSIER MODAL ──
  window.viewMemberDossier = function (memberId) {
    var member = allMembers.find(function (m) { return m.id === memberId; });
    if (!member) return;

    selectedMemberForDossier = member;

    var modal = document.getElementById('member-dossier-modal');
    if (!modal) return;

    // Header info
    var avatarEl = document.getElementById('dos-avatar');
    if (avatarEl) {
      avatarEl.textContent = member.initials || member.name.substring(0, 2).toUpperCase();
      avatarEl.style.background = member.avatarBg || 'var(--primary)';
    }

    var nameEl = document.getElementById('dos-name');
    if (nameEl) nameEl.textContent = member.name;

    var statusPill = document.getElementById('dos-status-pill');
    if (statusPill) {
      statusPill.textContent = member.isOnline ? 'Online' : 'Offline';
      statusPill.style.background = member.isOnline ? '#ECFDF5' : '#F1F4F9';
      statusPill.style.color = member.isOnline ? '#065F46' : '#64748B';
    }

    var roleDeptEl = document.getElementById('dos-role-dept');
    if (roleDeptEl) roleDeptEl.textContent = member.role + ' · ' + member.department + ' · ' + (member.email || 'No email');

    // Today's Authentication Banner
    var todayAlert = document.getElementById('dos-today-alert');
    if (!todayAlert) {
      todayAlert = document.createElement('div');
      todayAlert.id = 'dos-today-alert';
      var mBody = modal.querySelector('.adm-modal-body');
      if (mBody) mBody.insertBefore(todayAlert, mBody.firstChild);
    }
    if (todayAlert) {
      if (member.hasLoggedInToday) {
        todayAlert.className = 'adm-dos-today-box logged-in';
        todayAlert.innerHTML = `
          <span class="adm-pulse-dot" style="background:#10B981;"></span>
          <div>
            <strong>Logged In Today:</strong> Authenticated at <strong>${escapeHtml(member.loginTimeToday)}</strong> via ${escapeHtml(member.todayLogin.method)} (${escapeHtml(member.todayLogin.device)} · ${escapeHtml(member.todayLogin.ip)}).
            ${member.todayLogin.attendance ? ` · Attendance: Check-In <strong>${escapeHtml(member.todayLogin.attendance.checkIn)}</strong>, Check-Out <strong>${escapeHtml(member.todayLogin.attendance.checkOut)}</strong> (${escapeHtml(member.todayLogin.attendance.status)})` : ''}
          </div>
        `;
      } else {
        todayAlert.className = 'adm-dos-today-box not-logged';
        todayAlert.innerHTML = `
          <span class="adm-pulse-dot" style="background:#94A3B8;"></span>
          <div>
            <strong>Today's Status:</strong> Member has not logged in today. ${member.lastLogin ? ('Last active ' + formatRelativeTime(member.lastLogin.loginTime) + ' (' + formatExactDateTime(member.lastLogin.loginTime) + ')') : 'No recorded activity on file.'}
          </div>
        `;
      }
    }

    // KPIs
    document.getElementById('dos-kpi-tasks').textContent = member.tasks.total;
    document.getElementById('dos-kpi-completed').textContent = member.tasks.completed;
    document.getElementById('dos-kpi-overdue').textContent = member.tasks.overdue;
    document.getElementById('dos-kpi-rate').textContent = member.tasks.completionRate + '%';
    document.getElementById('dos-kpi-projects').textContent = member.projects.count;
    document.getElementById('dos-tab-task-count').textContent = member.tasks.total;

    // Login access toggle button text
    var accessText = document.getElementById('dos-access-status-text');
    var toggleBtn = document.getElementById('dos-toggle-access-btn');
    if (accessText) {
      accessText.textContent = 'Login Permission: ' + (member.canLogin ? 'Enabled' : 'Disabled');
    }
    if (toggleBtn) {
      toggleBtn.textContent = member.canLogin ? 'Disable Login' : 'Enable Login';
      toggleBtn.style.color = member.canLogin ? 'var(--danger)' : 'var(--success)';
    }

    // Populate Subtabs
    renderDossierTasks(member.tasks.list || []);
    renderDossierActivities(member.id, member.email);
    renderDossierSessions(member.id, member.email);

    // Default to tasks subtab
    switchDossierSubTab('tasks');

    modal.style.display = 'flex';
  };

  function switchDossierSubTab(subTabId) {
    document.querySelectorAll('.adm-dos-tab-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-dostab') === subTabId);
    });
    document.querySelectorAll('.adm-dos-pane').forEach(function (pane) {
      pane.classList.toggle('active', pane.id === 'dos-pane-' + subTabId);
    });
  }

  function renderDossierTasks(tasks) {
    var container = document.getElementById('dos-tasks-container');
    if (!container) return;

    if (!tasks || tasks.length === 0) {
      container.innerHTML = '<div style="padding:24px; text-align:center; color:var(--text-3);">No tasks currently assigned to this member.</div>';
      return;
    }

    var html = tasks.map(function (t) {
      var isDone = (t.status || '').toLowerCase() === 'done' || (t.status || '').toLowerCase() === 'completed';
      return `
        <div class="adm-dos-item">
          <div>
            <div style="font-weight:700; color:var(--text-1); display:flex; align-items:center; gap:8px;">
              <span>${escapeHtml(t.title)}</span>
              <span class="adm-code-chip">${escapeHtml(t.id)}</span>
            </div>
            <div style="font-size:11.5px; color:var(--text-3); margin-top:2px;">
              Priority: <strong>${escapeHtml(t.priority || 'Medium')}</strong> · Due: ${escapeHtml(t.dueDate || 'No deadline')}
            </div>
          </div>
          <div>
            <span class="badge ${isDone ? 'badge-primary' : 'badge-neutral'}">${escapeHtml(t.status || 'To Do')}</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html;
  }

  function renderDossierActivities(memberId, memberEmail) {
    var container = document.getElementById('dos-activities-container');
    if (!container) return;

    var acts = allActivities.filter(function (a) {
      return a.actor && (a.actor.id === memberId || (a.actor.email && a.actor.email.toLowerCase() === (memberEmail || '').toLowerCase()));
    });

    if (acts.length === 0) {
      container.innerHTML = '<div style="padding:24px; text-align:center; color:var(--text-3);">No recent activities recorded for this member.</div>';
      return;
    }

    var html = acts.slice(0, 10).map(function (a) {
      return `
        <div class="adm-dos-item">
          <div>
            <div style="font-weight:600; color:var(--text-1);">${escapeHtml(a.title)}</div>
            <div style="font-size:12px; color:var(--text-2);">${escapeHtml(a.description)}</div>
          </div>
          <div style="font-size:11.5px; color:var(--text-3); white-space:nowrap;">
            ${formatRelativeTime(a.timestamp)}
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html;
  }

  function renderDossierSessions(memberId, memberEmail) {
    var container = document.getElementById('dos-sessions-container');
    if (!container) return;

    var sessions = allLogins.filter(function (l) {
      return l.userId === memberId || (l.email && l.email.toLowerCase() === (memberEmail || '').toLowerCase());
    });

    if (sessions.length === 0) {
      container.innerHTML = '<div style="padding:24px; text-align:center; color:var(--text-3);">No login history on record.</div>';
      return;
    }

    var html = sessions.map(function (l) {
      var isActive = l.status === 'Active Session';
      return `
        <div class="adm-dos-item">
          <div>
            <div style="font-weight:600; color:var(--text-1);">${escapeHtml(l.device)} · ${escapeHtml(l.ip)}</div>
            <div style="font-size:11.5px; color:var(--text-3);">${formatExactDateTime(l.loginTime)} (${formatRelativeTime(l.loginTime)})</div>
          </div>
          <div>
            <span class="adm-status-dot-cell ${isActive ? 'active' : 'ended'}">${escapeHtml(l.status)}</span>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = html;
  }

  // ── 8. ADMIN ACTIONS ──
  window.revokeSessionAction = function (sessionId, userId) {
    if (!confirm('Are you sure you want to terminate this active member session?')) return;

    if (window.VerdeServices && window.VerdeServices.Audit) {
      window.VerdeServices.Audit.revokeSession(sessionId, userId).then(function () {
        if (window.VerdeToast) window.VerdeToast.success('Session #' + sessionId + ' revoked successfully.');
        refreshAllData();
      });
    }
  };

  function setupFiltersAndSearches() {
    // Member search and filters
    ['member-search-input', 'member-dept-filter', 'member-workload-filter'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', renderMembersView);
        el.addEventListener('change', renderMembersView);
      }
    });

    // View toggle
    var btnCards = document.getElementById('btn-view-cards');
    var btnTable = document.getElementById('btn-view-table');
    if (btnCards && btnTable) {
      btnCards.addEventListener('click', function () {
        memberViewMode = 'cards';
        btnCards.classList.add('active');
        btnTable.classList.remove('active');
        renderMembersView();
      });
      btnTable.addEventListener('click', function () {
        memberViewMode = 'table';
        btnTable.classList.add('active');
        btnCards.classList.remove('active');
        renderMembersView();
      });
    }

    // Logins search and filters
    ['logins-search-input', 'logins-status-filter', 'logins-member-filter'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', renderLoginsView);
        el.addEventListener('change', renderLoginsView);
      }
    });

    // Audit search and filters
    ['audit-search-input', 'audit-module-filter', 'audit-member-filter'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', renderActivitiesView);
        el.addEventListener('change', renderActivitiesView);
      }
    });

    // Refresh telemetry button
    var refreshBtn = document.getElementById('adm-refresh-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', function () {
        refreshAllData();
        if (window.VerdeToast) window.VerdeToast.info('Telemetry refreshed.');
      });
    }

    // Modal dossier close buttons
    var btnCloseDossier = document.getElementById('btn-close-dossier');
    var btnCloseDossierFooter = document.getElementById('btn-close-dossier-footer');
    var modal = document.getElementById('member-dossier-modal');

    function closeModal() {
      if (modal) modal.style.display = 'none';
      selectedMemberForDossier = null;
    }

    if (btnCloseDossier) btnCloseDossier.addEventListener('click', closeModal);
    if (btnCloseDossierFooter) btnCloseDossierFooter.addEventListener('click', closeModal);
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
      });
    }

    // Dossier subtab buttons
    document.querySelectorAll('.adm-dos-tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var subTab = btn.getAttribute('data-dostab');
        switchDossierSubTab(subTab);
      });
    });

    // Dossier toggle login access button
    var toggleAccessBtn = document.getElementById('dos-toggle-access-btn');
    if (toggleAccessBtn) {
      toggleAccessBtn.addEventListener('click', function () {
        if (!selectedMemberForDossier) return;
        var newCanLogin = !selectedMemberForDossier.canLogin;
        var actionVerb = newCanLogin ? 'enable' : 'suspend';
        if (!confirm('Are you sure you want to ' + actionVerb + ' login access for ' + selectedMemberForDossier.name + '?')) return;

        window.VerdeServices.Audit.toggleLoginAccess(selectedMemberForDossier.id, newCanLogin).then(function () {
          selectedMemberForDossier.canLogin = newCanLogin;
          if (window.VerdeToast) window.VerdeToast.success('Login access ' + (newCanLogin ? 'enabled' : 'disabled') + ' for ' + selectedMemberForDossier.name);
          window.viewMemberDossier(selectedMemberForDossier.id);
          refreshAllData();
        });
      });
    }
  }

  // ── 9. EXPORT CAPABILITIES ──
  function setupExportMenu() {
    var btn = document.getElementById('adm-export-menu-btn');
    var menu = document.getElementById('adm-export-dropdown');
    if (btn && menu) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
      });
      document.addEventListener('click', function () {
        menu.style.display = 'none';
      });
    }

    var expLogins = document.getElementById('adm-export-logins-csv');
    var expLoginsPage = document.getElementById('btn-export-logins-page');
    if (expLogins) expLogins.addEventListener('click', exportLoginsCSV);
    if (expLoginsPage) expLoginsPage.addEventListener('click', exportLoginsCSV);

    var expActs = document.getElementById('adm-export-activities-csv');
    var expActsPage = document.getElementById('btn-export-audit-page');
    if (expActs) expActs.addEventListener('click', exportActivitiesCSV);
    if (expActsPage) expActsPage.addEventListener('click', exportActivitiesCSV);

    var expProg = document.getElementById('adm-export-progress-csv');
    if (expProg) expProg.addEventListener('click', exportMemberProgressCSV);
  }

  function downloadCSV(filename, csvContent) {
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var link = document.createElement('a');
    var url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function exportLoginsCSV() {
    var headers = ['Session ID', 'User Name', 'Email', 'Role', 'Department', 'Login Time', 'Logout Time', 'Status', 'Device', 'IP Address', 'Location'];
    var rows = allLogins.map(function (l) {
      return [
        l.id,
        '"' + (l.userName || '') + '"',
        l.email,
        l.role,
        l.department,
        l.loginTime,
        l.logoutTime || '',
        l.status,
        '"' + (l.device || '') + '"',
        l.ip,
        '"' + (l.location || '') + '"'
      ].join(',');
    });
    var csv = [headers.join(',')].concat(rows).join('\n');
    downloadCSV('verde_logins_audit_' + new Date().toISOString().split('T')[0] + '.csv', csv);
    if (window.VerdeToast) window.VerdeToast.success('Login sessions exported to CSV.');
  }

  function exportActivitiesCSV() {
    var headers = ['Activity ID', 'Actor Name', 'Actor Email', 'Actor Role', 'Module', 'Action', 'Title', 'Description', 'Target ID', 'Target Name', 'Timestamp', 'Device', 'IP'];
    var rows = allActivities.map(function (a) {
      return [
        a.id,
        '"' + (a.actor ? a.actor.name : '') + '"',
        a.actor ? a.actor.email : '',
        a.actor ? a.actor.role : '',
        a.module,
        a.action,
        '"' + (a.title || '') + '"',
        '"' + (a.description || '').replace(/"/g, '""') + '"',
        a.targetId || '',
        '"' + (a.targetName || '') + '"',
        a.timestamp,
        '"' + (a.device || '') + '"',
        a.ip || ''
      ].join(',');
    });
    var csv = [headers.join(',')].concat(rows).join('\n');
    downloadCSV('verde_audit_activities_' + new Date().toISOString().split('T')[0] + '.csv', csv);
    if (window.VerdeToast) window.VerdeToast.success('Audit activities exported to CSV.');
  }

  function exportMemberProgressCSV() {
    var headers = ['Member ID', 'Name', 'Email', 'Role', 'Department', 'Total Tasks', 'Completed Tasks', 'In Progress Tasks', 'Overdue Tasks', 'Completion Rate %', 'Efficiency Score %', 'Workload Status', 'Projects Count'];
    var rows = allMembers.map(function (m) {
      return [
        m.id,
        '"' + m.name + '"',
        m.email,
        m.role,
        m.department,
        m.tasks.total,
        m.tasks.completed,
        m.tasks.inProgress,
        m.tasks.overdue,
        m.tasks.completionRate,
        m.efficiencyScore,
        '"' + m.workloadStatus + '"',
        m.projects.count
      ].join(',');
    });
    var csv = [headers.join(',')].concat(rows).join('\n');
    downloadCSV('verde_member_progress_' + new Date().toISOString().split('T')[0] + '.csv', csv);
    if (window.VerdeToast) window.VerdeToast.success('Member progress exported to CSV.');
  }

  // ── 10. REAL-TIME EVENT LISTENERS ──
  function setupEventListeners() {
    window.addEventListener('verde:admin-updated', function () {
      refreshAllData();
    });

    window.addEventListener('verde:attendance-updated', function () {
      refreshAllData();
    });

    window.addEventListener('verde:employees-updated', function () {
      refreshAllData();
    });

    window.addEventListener('verde:tasks-updated', function () {
      refreshAllData();
    });

    window.addEventListener('verde:projects-updated', function () {
      refreshAllData();
    });

    window.addEventListener('verde:chat-updated', function () {
      refreshAllData();
    });

    var presenceRefreshTimer = null;
    window.addEventListener('verde:presence-updated', function () {
      if (presenceRefreshTimer) clearTimeout(presenceRefreshTimer);
      presenceRefreshTimer = setTimeout(function () {
        refreshAllData();
      }, 400);
    });

    window.addEventListener('storage', function (e) {
      if (e.key === 'verde_os_team_attendance' || e.key === 'verde_os_team_employees' || e.key === 'verde_os_admin_logins' || e.key === 'verde_admin_logins' || e.key === 'verde_active_presence_registry' || e.key === 'verde_os_admin_activities' || e.key === 'verde_os_tasks' || e.key === 'verde_emp_workspaces') {
        refreshAllData();
      }
    });

    // Keyboard ESC to close modal
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var modal = document.getElementById('member-dossier-modal');
        if (modal && modal.style.display !== 'none') {
          modal.style.display = 'none';
        }
      }
    });
  }

  // ── 11. TIME & STRING HELPERS ──
  function formatRelativeTime(dateStr) {
    if (!dateStr) return '—';
    var diff = Date.now() - new Date(dateStr).getTime();
    var mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return mins + 'm ago';
    var hours = Math.floor(mins / 60);
    if (hours < 24) return hours + 'h ago';
    var days = Math.floor(hours / 24);
    if (days === 1) return 'Yesterday';
    if (days < 7) return days + 'd ago';
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function formatExactDateTime(dateStr) {
    if (!dateStr) return '—';
    var d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' ' +
      d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Self-execution on page ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAdminPanel);
  } else {
    initAdminPanel();
  }
})();
