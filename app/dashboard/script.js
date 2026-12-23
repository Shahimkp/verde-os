/* ==========================================================================
   VERDE OS — MISSION CONTROL: EXECUTIVE COMMAND CENTER SCRIPT
   Pure Data-Driven Dashboard Synchronization & Cross-Module Intelligence
   ========================================================================== */

(function () {
  'use strict';

  // ── Session & Permission Helpers ──
  function getUser() {
    if (window.VERDE_SESSION && window.VERDE_SESSION.getUser) {
      var u = window.VERDE_SESSION.getUser();
      if (u) return u;
    }
    try {
      var raw = localStorage.getItem('verde_session');
      if (raw) return JSON.parse(raw);
    } catch (e) { }
    return null;
  }

  function getUserFirstName() {
    var user = getUser();
    if (user && user.name) return user.name.split(' ')[0];
    return 'Executive';
  }

  function getUserId() {
    var user = getUser();
    if (!user) return '';
    return user.userId || user.id || '';
  }

  function getUserInitials() {
    var user = getUser();
    if (user && user.initials) return user.initials;
    var name = getUserFirstName();
    return name.substring(0, 2).toUpperCase();
  }

  function isSuperAdmin() {
    var user = getUser();
    return user && user.role === 'SuperAdmin';
  }

  function canAccessModule(mod) {
    if (isSuperAdmin()) return true;
    if (window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.modules) {
      return window.VERDE_PERMISSIONS.modules[mod] !== false;
    }
    return true;
  }

  function esc(s) {
    if (s === undefined || s === null) return '';
    var d = document.createElement('div');
    d.textContent = String(s);
    return d.innerHTML;
  }

  function parseAmount(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    if (!val) return 0;
    var clean = String(val).replace(/[^0-9.-]+/g, '');
    var num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  }

  function fmtMoney(n) {
    var num = parseAmount(n);
    return '₹' + Math.round(num).toLocaleString('en-IN');
  }

  function fmtLakhs(n) {
    var num = parseAmount(n);
    if (Math.abs(num) >= 10000000) {
      var cr = (num / 10000000).toFixed(1).replace(/\.0$/, '');
      return '₹' + cr + 'Cr';
    } else if (Math.abs(num) >= 100000) {
      var l = (num / 100000).toFixed(1).replace(/\.0$/, '');
      return '₹' + l + 'L';
    } else if (Math.abs(num) >= 1000) {
      var k = (num / 1000).toFixed(num % 1000 === 0 ? 0 : 1).replace(/\.0$/, '');
      return '₹' + k + 'k';
    } else if (Math.abs(num) > 0) {
      return '₹' + Math.round(num);
    }
    return '₹0';
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 1 — RIGHT SIDEBAR PULL BAR & COLLAPSE
  // ══════════════════════════════════════════════════════════════════════════
  function initSidebarToggle() {
    var pullBar = document.getElementById('mc-sidebar-pull');
    var layout = document.querySelector('.mc-dashboard-layout');
    if (!pullBar || !layout) return;

    var wasCollapsed = sessionStorage.getItem('verde_mc_sidebar_collapsed') === '1';
    if (wasCollapsed) {
      layout.classList.add('mc-sidebar-collapsed');
    }

    pullBar.addEventListener('click', function () {
      layout.classList.toggle('mc-sidebar-collapsed');
      var collapsed = layout.classList.contains('mc-sidebar-collapsed');
      sessionStorage.setItem('verde_mc_sidebar_collapsed', collapsed ? '1' : '0');
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 2 — AUTHENTICATED USER GREETING & DATES
  // ══════════════════════════════════════════════════════════════════════════
  function updateGreeting() {
    var h = new Date().getHours();
    var greeting = 'Good Evening';
    if (h < 12) greeting = 'Good Morning';
    else if (h < 17) greeting = 'Good Afternoon';

    var el = document.getElementById('mc-hero-greeting');
    if (el) el.textContent = greeting + ', ' + getUserFirstName();
  }

  function updateHeroDate() {
    var now = new Date();
    var dateStr = now.toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
    var el = document.getElementById('mc-hero-date');
    if (el) {
      var user = getUser();
      if (isSuperAdmin()) {
        el.textContent = dateStr + ' · Executive Command Center Briefing';
      } else if (user) {
        var ws = user.workspace || (user.name + ' Workspace');
        var role = user.role || 'Member';
        var dept = user.department ? (' • ' + user.department) : '';
        el.textContent = dateStr + ' · ' + ws + ' (' + role + dept + ')';
      } else {
        el.textContent = dateStr + ' · Workspace Briefing';
      }
    }
  }

  function updateClock() {
    var clockEl = document.getElementById('mc-clock');
    if (clockEl) {
      clockEl.textContent = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
      });
    }
  }

  function updateTopbarDate() {
    var dateEl = document.querySelector('.topbar-date');
    if (dateEl) {
      dateEl.textContent = new Date().toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
      });
    }
  }

  function updateFooterTime() {
    var el = document.getElementById('mc-footer-time');
    if (el) {
      el.textContent = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit', minute: '2-digit', hour12: true
      });
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 3 — CALENDAR & EVENT DOTS
  // ══════════════════════════════════════════════════════════════════════════
  var calViewYear, calViewMonth;

  function renderCalendar(year, month, eventDates) {
    var now = new Date();
    if (year === undefined) year = now.getFullYear();
    if (month === undefined) month = now.getMonth();
    calViewYear = year;
    calViewMonth = month;

    eventDates = eventDates || [];

    var monthLabel = document.getElementById('mc-cal-month');
    if (monthLabel) {
      var display = new Date(year, month, 1);
      monthLabel.textContent = display.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }

    var grid = document.getElementById('mc-cal-grid');
    if (!grid) return;

    var calSig = year + '-' + month + '|' + eventDates.slice().sort().join(',');
    if (grid.getAttribute('data-cal-sig') === calSig) {
      return;
    }
    grid.setAttribute('data-cal-sig', calSig);

    var firstDay = new Date(year, month, 1).getDay();
    var startOffset = (firstDay === 0) ? 6 : firstDay - 1;
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var daysInPrevMonth = new Date(year, month, 0).getDate();

    var todayYear = now.getFullYear();
    var todayMonth = now.getMonth();
    var todayDate = now.getDate();

    var html = '';

    // Previous month trailing days
    for (var p = startOffset - 1; p >= 0; p--) {
      html += '<div class="mc-cal-day fade">' + (daysInPrevMonth - p) + '</div>';
    }

    // Current month days
    for (var d = 1; d <= daysInMonth; d++) {
      var cls = 'mc-cal-day';
      if (year === todayYear && month === todayMonth && d === todayDate) cls += ' active';
      var dateStr = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      if (eventDates.indexOf(dateStr) !== -1) cls += ' has-event';
      html += '<div class="' + cls + '" data-date="' + dateStr + '">' + d + '</div>';
    }

    // Fill remaining cells
    var totalCells = startOffset + daysInMonth;
    var remaining = (totalCells % 7 === 0) ? 0 : 7 - (totalCells % 7);
    for (var n = 1; n <= remaining; n++) {
      html += '<div class="mc-cal-day fade">' + n + '</div>';
    }

    grid.innerHTML = html;
  }

  function initCalendarNav() {
    var prevBtn = document.getElementById('mc-cal-prev');
    var nextBtn = document.getElementById('mc-cal-next');
    var grid = document.getElementById('mc-cal-grid');

    if (prevBtn) {
      prevBtn.addEventListener('click', function (e) {
        e.preventDefault();
        var m = calViewMonth - 1;
        var y = calViewYear;
        if (m < 0) { m = 11; y--; }
        renderCalendar(y, m, collectEventDates());
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function (e) {
        e.preventDefault();
        var m = calViewMonth + 1;
        var y = calViewYear;
        if (m > 11) { m = 0; y++; }
        renderCalendar(y, m, collectEventDates());
      });
    }

    if (grid) {
      grid.addEventListener('click', function (e) {
        var dayEl = e.target.closest('.mc-cal-day:not(.fade)');
        if (dayEl) {
          grid.querySelectorAll('.mc-cal-day').forEach(function (el) { el.classList.remove('active'); });
          dayEl.classList.add('active');
        }
      });
    }
  }

  function collectEventDates() {
    var dates = [];
    try {
      var rawTasks = localStorage.getItem('verde_os_tasks');
      if (rawTasks) {
        var tList = JSON.parse(rawTasks);
        (tList || []).forEach(function (t) {
          if (t.dueDate && t.status !== 'Completed' && t.status !== 'Archived') {
            try {
              var dt = new Date(t.dueDate);
              if (!isNaN(dt.getTime())) {
                dates.push(dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'));
              }
            } catch (e) { }
          }
        });
      }

      var rawM = localStorage.getItem('verde_os_meetings');
      var mList = rawM ? JSON.parse(rawM) : (window.VerdeMockData ? window.VerdeMockData.meetings : []);
      (mList || []).forEach(function (m) {
        if (m.date) {
          try {
            var dm = new Date(m.date);
            if (!isNaN(dm.getTime())) {
              dates.push(dm.getFullYear() + '-' + String(dm.getMonth() + 1).padStart(2, '0') + '-' + String(dm.getDate()).padStart(2, '0'));
            }
          } catch (e) { }
        }
      });
    } catch (e) { }
    return dates;
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PERSONAL ATTENDANCE CARD SYNC & REALTIME FIRESTORE INTEGRATION
  // ══════════════════════════════════════════════════════════════════════════
  var _updatingAttendanceCard = false;
  function updateAttendanceCard(userParam, userIdentitiesParam) {
    if (_updatingAttendanceCard) return;
    _updatingAttendanceCard = true;
    try {
      _doUpdateAttendanceCard(userParam, userIdentitiesParam);
    } finally {
      _updatingAttendanceCard = false;
    }
  }

  function _doUpdateAttendanceCard(userParam, userIdentitiesParam) {
    var attRing = document.getElementById('mc-stat-ring-attendance');
    var attRingPct = document.getElementById('mc-ring-pct-attendance');
    var attEl = document.getElementById('mc-stat-attendance');
    var attCard = document.getElementById('mc-stat-card-attendance');
    var attLabel = attCard ? attCard.querySelector('.mc-stat-label') : null;

    if (!attRing && !attEl) return;

    var sessionUser = userParam || getUser();
    var userName = (sessionUser && sessionUser.name) || getUserFirstName();
    var userId = (sessionUser && (sessionUser.userId || sessionUser.id || sessionUser.employeeId || sessionUser.empId)) || getUserId();
    var userEmail = (sessionUser && sessionUser.email) || '';

    // Collect all identity keys for matching
    var userIds = new Set();
    if (userIdentitiesParam && typeof userIdentitiesParam.forEach === 'function') {
      userIdentitiesParam.forEach(function (id) {
        if (id) userIds.add(String(id).trim().toLowerCase());
      });
    }

    if (userId) userIds.add(String(userId).trim().toLowerCase());
    if (userEmail) userIds.add(String(userEmail).trim().toLowerCase());
    if (userName) {
      var fullN = String(userName).trim().toLowerCase();
      userIds.add(fullN);
      fullN.split(/\s+/).forEach(function (p) { if (p.length > 1) userIds.add(p); });
    }

    // Load team employees to resolve exact empId
    var teamEmployees = [];
    try {
      var rawEmps = localStorage.getItem('verde_os_team_employees');
      if (rawEmps) teamEmployees = JSON.parse(rawEmps);
    } catch (e) { }

    var resolvedEmpId = null;
    if (Array.isArray(teamEmployees) && teamEmployees.length > 0) {
      var sIdLower = String(userId || '').trim().toLowerCase();
      var sEmailLower = String(userEmail || '').trim().toLowerCase();
      var sNameLower = String(userName || '').trim().toLowerCase();
      var sNum = sIdLower ? sIdLower.replace(/\D/g, '') : null;

      var matchedEmp = teamEmployees.find(function (e) {
        if (!e) return false;
        var eId = String(e.id || '').trim().toLowerCase();
        var eEmail = String(e.email || '').trim().toLowerCase();
        var eName = String(e.name || '').trim().toLowerCase();

        if (eId && (eId === sIdLower || (sNum && eId.replace(/\D/g, '') === sNum))) return true;
        if (eEmail && sEmailLower && eEmail === sEmailLower) return true;
        if (eName && sNameLower && (eName === sNameLower || eName.includes(sNameLower) || sNameLower.includes(eName))) return true;
        return false;
      });

      if (matchedEmp && matchedEmp.id) {
        resolvedEmpId = matchedEmp.id;
        userIds.add(String(matchedEmp.id).trim().toLowerCase());
        if (matchedEmp.name) {
          var meName = String(matchedEmp.name).trim().toLowerCase();
          userIds.add(meName);
          meName.split(/\s+/).forEach(function (p) { if (p.length > 1) userIds.add(p); });
        }
        if (matchedEmp.email) userIds.add(String(matchedEmp.email).trim().toLowerCase());
      }
    }

    // Load attendance records
    var attRecords = [];
    try {
      var rawAtt = localStorage.getItem('verde_os_team_attendance');
      if (rawAtt) attRecords = JSON.parse(rawAtt);
    } catch (e) { }

    // Auto-checkout check for today & past records (auto 5:00 PM cutoff)
    if (typeof window.verdeApplyAttendanceAutoCheckout === 'function') {
      window.verdeApplyAttendanceAutoCheckout(attRecords);
    } else {
      var nowD = new Date();
      var tStr = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
      var curM = nowD.getHours() * 60 + nowD.getMinutes();
      var CUTOFF_MINS = 17 * 60 + 30; // 5:30 PM
      var hasMod = false;
      (attRecords || []).forEach(function (r) {
        if (!r || !r.date || !r.checkIn || r.checkIn === '--') return;
        if (r.status === 'Absent' || r.status === 'Leave') return;
        if (!r.checkOut || r.checkOut === '--') {
          var mMatch = String(r.checkIn).match(/(\d+):(\d+)\s*(AM|PM)/i);
          if (mMatch) {
            var h = parseInt(mMatch[1], 10), min = parseInt(mMatch[2], 10), ap = mMatch[3].toUpperCase();
            if (ap === 'PM' && h < 12) h += 12;
            if (ap === 'AM' && h === 12) h = 0;
            var inM = h * 60 + min;
            if ((r.date < tStr || (r.date === tStr && curM >= CUTOFF_MINS)) && inM < CUTOFF_MINS) {
              r.checkOut = '5:30 PM';
              var diff = CUTOFF_MINS - inM;
              r.hours = Math.floor(diff / 60) + 'h ' + (diff % 60) + 'm';
              hasMod = true;
            }
          }
        }
      });
      if (hasMod) {
        localStorage.setItem('verde_os_team_attendance', JSON.stringify(attRecords));
        try { window.dispatchEvent(new CustomEvent('verde:attendance-updated', { detail: attRecords })); } catch (e) { }
      }
    }

    // Filter to current user's records
    var userAttRecords = (attRecords || []).filter(function (r) {
      if (!r) return false;
      var rEmpId = String(r.empId || r.employeeId || '').trim().toLowerCase();
      var rName = String(r.employeeName || r.name || '').trim().toLowerCase();
      var rEmail = String(r.email || '').trim().toLowerCase();

      if (resolvedEmpId && rEmpId && rEmpId === String(resolvedEmpId).trim().toLowerCase()) return true;
      if (rEmpId && userIds.has(rEmpId)) return true;
      if (rName && userIds.has(rName)) return true;
      if (rEmail && userIds.has(rEmail)) return true;
      if (userName) {
        var uName = userName.toLowerCase();
        if (rName && (rName === uName || rName.includes(uName) || uName.includes(rName))) return true;
      }
      if (userEmail && rEmail && rEmail === userEmail.toLowerCase()) return true;
      return false;
    });

    // Check today's date in local time (YYYY-MM-DD)
    var now = new Date();
    var todayStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    var todayRecord = userAttRecords.find(function (r) { return r && r.date === todayStr; });

    var attPct = 0;
    var attColor = 'var(--warning)';
    var attLabelColor = 'var(--warning)';
    var attText = '<span style="color:var(--warning);font-weight:700;">Not Marked</span> (Pending Check-In)';

    if (!todayRecord) {
      var isPastCutoff = (curM >= CUTOFF_MINS);
      if (isPastCutoff) {
        attPct = 0;
        attColor = 'var(--danger)';
        attLabelColor = 'var(--danger)';
        attText = '<span style="color:var(--danger);font-weight:700;">Absent Today</span> (No Check-In by 5:30 PM)';
        if (attCard) {
          attCard.title = "Marked absent: no check-in between 9:30 AM and 5:30 PM. Click to manage.";
        }
      } else {
        attPct = 0;
        attColor = 'var(--warning)';
        attLabelColor = 'var(--warning)';
        var nowObj = new Date();
        var nowMins = nowObj.getHours() * 60 + nowObj.getMinutes();
        var isWithinWindow = (nowMins >= (9 * 60 + 25) && nowMins <= (17 * 60 + 25));
        attText = '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
          '<span><span style="color:var(--warning);font-weight:700;">Not Marked</span> (Pending)</span>' +
          (isWithinWindow ? (
            '<button type="button" id="btn-mc-att-action" class="btn btn-sm btn-primary" style="padding:4px 10px;font-size:11px;height:26px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;" onclick="event.stopPropagation(); window.VERDE_WIFI_ATTENDANCE && window.VERDE_WIFI_ATTENDANCE.checkInNow();">' +
            '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M12 20h.01"/></svg> Check In' +
            '</button>'
          ) : (
            '<button type="button" class="btn btn-sm btn-secondary" style="padding:4px 8px;font-size:10px;height:26px;border-radius:6px;opacity:0.75;cursor:not-allowed;" title="Attendance opens at 9:25 AM (Office timings: 9:30 AM – 5:30 PM)" onclick="event.stopPropagation(); window.VerdeToast && window.VerdeToast.warning(\'Attendance opens at 9:25 AM (Office timings: 9:30 AM – 5:30 PM)\');">' +
            'Opens 9:25 AM' +
            '</button>'
          )) +
          '</div>';
        if (attCard) {
          attCard.title = "Today's attendance is not marked yet. Click to check in with WiFi detection.";
        }
      }
    } else {
      // User HAS marked attendance today!
      var st = String(todayRecord.status || 'Present').toLowerCase();
      var checkIn = todayRecord.checkIn || '--';
      var checkOut = todayRecord.checkOut || '--';
      var hours = todayRecord.hours || '--';
      var isCompleted = checkOut && checkOut !== '--';

      if (st === 'present' || st === 'remote') {
        var isOffice = (st === 'present');
        attPct = 100;
        attColor = isOffice ? 'var(--success)' : '#6366F1';
        attLabelColor = attColor;
        var badgeText = isOffice ? 'Office' : 'Remote';
        var badgeStyle = isOffice
          ? 'background:rgba(16,185,129,0.12); color:#10b981; border:1px solid rgba(16,185,129,0.25);'
          : 'background:rgba(99,102,241,0.12); color:#818cf8; border:1px solid rgba(99,102,241,0.25);';

        if (isCompleted) {
          attText = '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
            '<span><span style="color:' + attColor + ';font-weight:700;">' + (isOffice ? 'Present' : 'Remote') + '</span> (' + (hours !== '--' ? hours : checkOut) + ')</span>' +
            '</div>';
        } else {
          attText = '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">' +
            '<span><span style="color:' + attColor + ';font-weight:700;">' + (isOffice ? 'Present' : 'Remote') + '</span> (' + checkIn + ')</span>' +
            '<div style="display:flex;align-items:center;gap:4px;">' +
            '<button type="button" id="btn-mc-att-action" class="btn btn-sm btn-ghost" style="padding:2px 8px;font-size:11px;height:24px;border-radius:6px;border:1px solid var(--border);" onclick="event.stopPropagation(); window.VERDE_WIFI_ATTENDANCE && window.VERDE_WIFI_ATTENDANCE.checkOutNow();" title="Check out for today">Out</button>' +
            '</div>' +
            '</div>';
        }
        if (attCard) {
          attCard.title = isCompleted ? ("Attendance completed for today (" + hours + "). Click to manage.") : ("Checked in at " + checkIn + " via " + badgeText + ". Click to view details.");
        }
      } else if (st === 'late') {
        attPct = 85;
        attColor = 'var(--warning)';
        attLabelColor = 'var(--warning)';
        if (isCompleted) {
          attText = '<span style="color:var(--warning);font-weight:700;">Late (Completed)</span> (' + (hours !== '--' ? hours : checkOut) + ')';
        } else {
          attText = '<span style="color:var(--warning);font-weight:700;">Late Check-In</span> (' + (checkIn !== '--' ? checkIn : 'Late') + ')';
        }
        if (attCard) {
          attCard.title = "Late check-in recorded for today. Click to view team register.";
        }
      } else if (st === 'half day') {
        attPct = 50;
        attColor = 'var(--warning)';
        attLabelColor = 'var(--warning)';
        attText = '<span style="color:var(--warning);font-weight:700;">Half Day</span> (' + (checkIn !== '--' ? checkIn : 'Half Day') + ')';
        if (attCard) {
          attCard.title = "Half day recorded for today. Click to view team register.";
        }
      } else if (st === 'absent') {
        attPct = 0;
        attColor = 'var(--danger)';
        attLabelColor = 'var(--danger)';
        attText = '<span style="color:var(--danger);font-weight:700;">Absent Today</span>';
        if (attCard) {
          attCard.title = "Marked absent today. Contact administrator if adjustments are needed.";
        }
      } else {
        attPct = 100;
        attColor = 'var(--success)';
        attLabelColor = 'var(--success)';
        attText = '<span style="color:var(--success);font-weight:700;">' + (todayRecord.status || 'Present') + '</span>';
      }
    }

    if (attRing) {
      attRing.style.setProperty('--percentage', attPct);
      attRing.style.setProperty('--ring-color', attColor);
    }
    if (attRingPct) attRingPct.textContent = attPct + '%';
    if (attEl) attEl.innerHTML = attText;
    if (attLabel) attLabel.style.color = attLabelColor;

    if (attCard) {
      attCard.onclick = function (e) {
        if (e.target && e.target.closest('#btn-mc-att-action')) return;
        if (window.VERDE_WIFI_ATTENDANCE && typeof window.VERDE_WIFI_ATTENDANCE.openAttendanceModal === 'function') {
          window.VERDE_WIFI_ATTENDANCE.openAttendanceModal();
        } else {
          window.location.href = '../team/index.html';
        }
      };
    }
  }
  window.updateMissionControlAttendance = updateAttendanceCard;

  function syncAttendanceFromCloud() {
    function mergeAttendanceRecords(items) {
      if (!items || !items.length) return;
      var localRaw = localStorage.getItem('verde_os_team_attendance');
      var localItems = [];
      try { if (localRaw) localItems = JSON.parse(localRaw); } catch (e) { }
      var uniqueMap = {};
      items.forEach(function (it) {
        if (it && it.empId && it.date) uniqueMap[it.empId + '|' + it.date] = it;
        else if (it && it.id) uniqueMap[it.id] = it;
      });
      (localItems || []).forEach(function (localRec) {
        if (localRec && localRec.empId && localRec.date) {
          var key = localRec.empId + '|' + localRec.date;
          if (!uniqueMap[key]) {
            uniqueMap[key] = localRec;
          } else {
            var rem = uniqueMap[key];
            if ((!rem.checkIn || rem.checkIn === '--') && localRec.checkIn && localRec.checkIn !== '--') {
              uniqueMap[key] = Object.assign({}, rem, localRec);
            }
          }
        } else if (localRec && localRec.id && !uniqueMap[localRec.id]) {
          uniqueMap[localRec.id] = localRec;
        }
      });
      var merged = Object.values(uniqueMap);
      localStorage.setItem('verde_os_team_attendance', JSON.stringify(merged));
      updateAttendanceCard();
    }

    // 1. Try Supabase first
    if (window.verdeSupabase) {
      window.verdeSupabase.from('team_attendance').select('*').then(function (res) {
        if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
          mergeAttendanceRecords(res.data);
        } else if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
          fetchFromFirestoreAttendance();
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Dashboard Supabase attendance fetch error:', err);
        if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) fetchFromFirestoreAttendance();
      });

      window.verdeSupabase.from('team_employees').select('*').then(function (res) {
        if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
          var delIds = [];
          try { delIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
          if (!Array.isArray(delIds)) delIds = [];
          var emps = res.data.filter(function (e) { return e && e.id && !e.isDeleted && delIds.indexOf(e.id) === -1; });
          localStorage.setItem('verde_os_team_employees', JSON.stringify(emps));
          updateAttendanceCard();
        }
      }).catch(function () { });
      return;
    }

    // 2. Fallback to Supabase direct REST or Firestore if Supabase client not initialized yet
    var sbConfig = window.VERDE_SUPABASE_CONFIG || {
      url: 'https://jsabkdspqhfuaievmwie.supabase.co',
      anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ'
    };
    if (sbConfig && sbConfig.url && sbConfig.anonKey) {
      fetch(sbConfig.url + '/rest/v1/team_attendance?select=*', {
        headers: { 'apikey': sbConfig.anonKey, 'Authorization': 'Bearer ' + sbConfig.anonKey }
      }).then(function (r) { return r.json(); }).then(function (data) {
        if (Array.isArray(data) && data.length > 0) {
          mergeAttendanceRecords(data);
        } else {
          fetchFromFirestoreAttendance();
        }
      }).catch(function () {
        fetchFromFirestoreAttendance();
      });
    } else {
      fetchFromFirestoreAttendance();
    }

    function fetchFromFirestoreAttendance() {
      if (!window.verdeFirestore || window.verdeFirestoreQuotaExceeded) return;
      window.verdeFirestore.collection('team_attendance').get().then(function (snapshot) {
        if (snapshot && !snapshot.empty) {
          var items = [];
          snapshot.forEach(function (doc) {
            var d = doc.data();
            if (d) { d.id = d.id || doc.id; items.push(d); }
          });
          mergeAttendanceRecords(items);
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Dashboard attendance fetch error:', err);
      });

      window.verdeFirestore.collection('team_employees').get().then(function (snapshot) {
        if (snapshot && !snapshot.empty) {
          var delIds = [];
          try { delIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
          if (!Array.isArray(delIds)) delIds = [];
          var emps = [];
          snapshot.forEach(function (doc) {
            var d = doc.data();
            if (d && d.id && !d.isDeleted && delIds.indexOf(d.id) === -1) emps.push(d);
          });
          if (emps.length > 0) {
            var localEmpsRaw = localStorage.getItem('verde_os_team_employees');
            var localEmps = [];
            try { if (localEmpsRaw) localEmps = JSON.parse(localEmpsRaw); } catch (e) { }
            var empMap = {};
            emps.forEach(function (e) { if (e && e.id) empMap[e.id] = e; });
            var mergedEmps = [...emps];
            (localEmps || []).forEach(function (le) {
              if (le && le.id && !empMap[le.id] && delIds.indexOf(le.id) === -1) mergedEmps.push(le);
            });
            localStorage.setItem('verde_os_team_employees', JSON.stringify(mergedEmps));
            updateAttendanceCard();
          }
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Dashboard employees fetch error:', err);
      });
    }
  }
  var syncAttendanceFromFirestore = syncAttendanceFromCloud;

  // ══════════════════════════════════════════════════════════════════════════
  // PART 4 — REAL TASKS: HERO STATS, TODAY'S MISSION, AI RECOMMENDATION
  // ══════════════════════════════════════════════════════════════════════════
  function syncHeroAndMission() {
    var userName = getUserFirstName();
    var userId = getUserId();
    var userInitials = getUserInitials();

    var pTasks = (window.VerdeServices && window.VerdeServices.Tasks)
      ? window.VerdeServices.Tasks.getTasks()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_tasks') || '[]'));

    var pProjects = (window.VerdeServices && window.VerdeServices.Projects)
      ? window.VerdeServices.Projects.getProjects()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_projects') || '[]'));

    Promise.all([pTasks, pProjects]).then(function (results) {
      var now = new Date();
      var todayIsoStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      var tasks = (results[0] || []).filter(function (t) {
        if (t.isDeleted || t.isArchived || t.status === 'Archived') return false;
        if (t.recurrence === 'Daily' && t.status !== 'Completed') {
          var d = t.dueDate ? String(t.dueDate).split('T')[0] : '';
          if (d && d > todayIsoStr) return false;
        }
        return true;
      });
      var projects = (results[1] || []).filter(function (p) { return !p.isDeleted && !p.isArchived; });

      var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      var todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

      function isDueToday(t) {
        if (!t) return false;
        var todayIso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
        if (t.recurrence === 'Daily') {
          if (!t.dueDate) return true;
          var tDue = String(t.dueDate).split('T')[0];
          if (tDue <= todayIso) return true;
        }

        if (!t.dueDate) return false;
        var dd = String(t.dueDate).trim().toLowerCase();
        if (dd === 'today') return true;
        try {
          var dt = new Date(t.dueDate);
          if (!isNaN(dt.getTime())) {
            return dt >= todayStart && dt <= todayEnd;
          }
        } catch (e) { }
        return false;
      }

      function isOverdue(t) {
        if (!t.dueDate || t.status === 'Completed') return false;
        var dd = String(t.dueDate).trim().toLowerCase();
        if (dd === 'today' || dd === 'tomorrow') return false;
        try {
          var dt = new Date(t.dueDate);
          if (!isNaN(dt.getTime())) {
            return dt < todayStart;
          }
        } catch (e) { }
        return false;
      }

      function resolveUserIdentities() {
        var ids = new Set();
        var u = null;
        try {
          if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
            u = window.VERDE_SESSION.getUser();
          } else {
            var raw = localStorage.getItem('verde_session');
            if (raw) u = JSON.parse(raw);
          }
        } catch (e) { }

        if (!u) {
          u = { id: userId, name: userName, initials: userInitials };
        }

        if (u.id) ids.add(String(u.id).trim().toLowerCase());
        if (u.employeeId) ids.add(String(u.employeeId).trim().toLowerCase());
        if (u.userId) ids.add(String(u.userId).trim().toLowerCase());
        if (u.email) ids.add(String(u.email).trim().toLowerCase());
        if (u.initials) ids.add(String(u.initials).trim().toLowerCase());
        if (u.name) {
          var fullName = String(u.name).trim().toLowerCase();
          ids.add(fullName);
          fullName.split(/\s+/).forEach(function (p) { if (p.length > 1) ids.add(p); });
        }

        try {
          var rawEmps = localStorage.getItem('verde_os_team_employees');
          if (rawEmps) {
            var emps = JSON.parse(rawEmps);
            var uEmail = (u.email || '').toLowerCase();
            var uName = (u.name || '').toLowerCase();
            var isSuper = (u.role === 'SuperAdmin') || uEmail.includes('shahim') || uName.includes('shahim');

            emps.forEach(function (emp) {
              var eEmail = (emp.email || '').toLowerCase();
              var eName = (emp.name || '').toLowerCase();
              var isMatch = (uEmail && eEmail === uEmail) ||
                (uName && (eName === uName || eName.includes(uName) || uName.includes(eName))) ||
                (isSuper && (emp.id === 'EMP-001' || eName.includes('shahim') || eEmail.includes('shahim')));
              if (isMatch) {
                if (emp.id) ids.add(String(emp.id).trim().toLowerCase());
                if (emp.employeeId) ids.add(String(emp.employeeId).trim().toLowerCase());
                if (emp.name) {
                  var eFull = String(emp.name).trim().toLowerCase();
                  ids.add(eFull);
                  eFull.split(/\s+/).forEach(function (p) { if (p.length > 1) ids.add(p); });
                }
                if (emp.initials) ids.add(String(emp.initials).trim().toLowerCase());
              }
            });
          }
        } catch (e) { }

        var uEmail2 = (u.email || u.userId || '').toLowerCase();
        var uName2 = (u.name || '').toLowerCase();
        if (u.role === 'SuperAdmin' || uEmail2.includes('shahim') || uName2.includes('shahim')) {
          ids.add('emp-001');
          ids.add('shahim');
          ids.add('shahim kp');
          ids.add('sh');
          ids.add('sk');
          ids.add('shahim091@gmail.com');
        }

        if (u.employeeId === 'EMP-004' || uEmail2.includes('aiswarya') || uName2.includes('aiswarya')) {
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

      var userIdentities = resolveUserIdentities();

      function isMyTask(t) {
        if (!t) return false;
        var aId = String(t.assigneeId || '').trim().toLowerCase();
        if (aId && aId !== 'unassigned' && userIdentities.has(aId)) return true;

        var aEmail = String(t.assigneeEmail || '').trim().toLowerCase();
        if (aEmail && userIdentities.has(aEmail)) return true;

        var aName = String(t.assignee || t.assigneeName || '').trim().toLowerCase();
        if (aName && aName !== 'unassigned') {
          if (userIdentities.has(aName)) return true;
          var matched = false;
          userIdentities.forEach(function (id) {
            if (id.length > 2 && aName.includes(id)) matched = true;
          });
          if (matched) return true;
        }

        var aInit = String(t.assigneeInitials || '').trim().toLowerCase();
        if (aInit && userIdentities.has(aInit)) return true;

        return false;
      }

      var relevantTasks = tasks.filter(isMyTask);
      var completedTasks = relevantTasks.filter(function (t) { return t.status === 'Completed' || t.status === 'Done'; });
      var failedTasks = relevantTasks.filter(function (t) { return t.status === 'Failed to Deliver'; });
      var activeTasks = relevantTasks.filter(function (t) { return t.status !== 'Completed' && t.status !== 'Done'; });
      var dueTodayTasks = activeTasks.filter(isDueToday);
      var overdueTasks = activeTasks.filter(function (t) { return isOverdue(t) || t.status === 'Failed to Deliver'; });
      var criticalTasks = activeTasks.filter(function (t) {
        return t.priority === 'Critical' || t.priority === 'High';
      });

      var total = relevantTasks.length;
      var done = completedTasks.length;
      var failed = failedTasks.length;
      var remaining = total - done;
      var evaluated = done + failed;
      var pct = evaluated > 0 ? Math.round((done / evaluated) * 100) : (total > 0 ? Math.round((done / total) * 100) : 100);
      if (isNaN(pct)) pct = 100;
      pct = Math.max(0, Math.min(100, pct));

      // ── 1. Your Performance (Hero Card 1) ──
      var perfRing = document.getElementById('mc-stat-ring-performance');
      var perfRingPct = document.getElementById('mc-ring-pct-performance');
      var perfEl = document.getElementById('mc-stat-performance');

      var perfColor = 'var(--primary)';
      if (total === 0) {
        perfColor = 'var(--success)';
      } else if (failed > 0 || overdueTasks.length > 0) {
        perfColor = 'var(--danger)';
      } else if (pct >= 80) {
        perfColor = 'var(--success)';
      } else if (pct >= 50) {
        perfColor = 'var(--primary)';
      } else {
        perfColor = 'var(--warning)';
      }

      if (perfRing) {
        perfRing.style.setProperty('--percentage', pct);
        perfRing.style.setProperty('--ring-color', perfColor);
      }
      if (perfRingPct) {
        perfRingPct.textContent = pct + '%';
      }

      if (perfEl) {
        if (total === 0) {
          perfEl.textContent = 'Optimal (No pending tasks)';
        } else if (failed > 0) {
          perfEl.innerHTML = '<span style="color:var(--danger);font-weight:700;">Needs Attention</span> (' + failed + ' failed deliverable' + (failed > 1 ? 's' : '') + ')';
        } else if (overdueTasks.length > 0) {
          perfEl.innerHTML = '<span style="color:var(--danger);font-weight:700;">Needs Attention</span> (' + overdueTasks.length + ' overdue)';
        } else if (pct >= 80) {
          perfEl.innerHTML = '<span style="color:var(--success);font-weight:700;">Excellent Pace</span> (' + done + '/' + total + ' done)';
        } else if (pct >= 50) {
          perfEl.innerHTML = '<span style="color:var(--primary);font-weight:700;">On Track</span> (' + done + '/' + total + ' done)';
        } else {
          perfEl.innerHTML = '<span style="color:var(--warning);font-weight:700;">In Progress</span> (' + done + '/' + total + ' done)';
        }
      }

      // ── 2. Productivity (Hero Card 2) ──
      var prodRing = document.getElementById('mc-stat-ring-productivity');
      var prodRingPct = document.getElementById('mc-ring-pct-productivity');
      var prodHeroEl = document.getElementById('mc-stat-productivity-hero');

      if (prodRing) {
        prodRing.style.setProperty('--percentage', pct);
        prodRing.style.setProperty('--ring-color', '#6366F1');
      }
      if (prodRingPct) {
        prodRingPct.textContent = pct + '%';
      }

      if (prodHeroEl) {
        if (total === 0) {
          prodHeroEl.textContent = 'All caught up';
        } else if (activeTasks.length === 0) {
          prodHeroEl.innerHTML = '<span style="color:var(--success);font-weight:700;">All ' + done + ' completed</span>';
        } else {
          prodHeroEl.innerHTML = '<span style="font-weight:700;">' + done + '/' + total + ' completed</span>';
        }
      }

      // ── 3. Personal Attendance (Hero Card 3) ──
      updateAttendanceCard(getUser(), userIdentities);

      // ── 3. Today's Focus (Hero Card 3) ──
      var focusEl = document.getElementById('mc-stat-focus');
      if (focusEl) {
        if (overdueTasks.length > 0) {
          focusEl.textContent = overdueTasks.length + ' overdue deliverable' + (overdueTasks.length > 1 ? 's' : '') + ' require attention';
        } else if (dueTodayTasks.length > 0) {
          focusEl.textContent = dueTodayTasks.length + ' client deliverable' + (dueTodayTasks.length > 1 ? 's' : '') + ' due today';
        } else if (activeTasks.length > 0) {
          focusEl.textContent = activeTasks.length + ' active task' + (activeTasks.length > 1 ? 's' : '') + ' in progress';
        } else {
          focusEl.textContent = 'All deliverables on schedule';
        }
      }

      // ── 4. AI Recommendation (Hero Card 4) ──
      var aiStatEl = document.getElementById('mc-stat-ai');
      var aiBannerEl = document.getElementById('mc-ai-text');
      var topTask = overdueTasks.length > 0 ? overdueTasks[0] : (dueTodayTasks.length > 0 ? dueTodayTasks[0] : (criticalTasks.length > 0 ? criticalTasks[0] : (activeTasks.length > 0 ? activeTasks[0] : null)));

      var aiCardText = '';
      if (overdueTasks.length > 0 && topTask) {
        aiCardText = 'Overdue: Resolve "' + esc(topTask.title || topTask.name) + '" first';
      } else if (dueTodayTasks.length > 0 && topTask) {
        aiCardText = 'Due Today: Finish "' + esc(topTask.title || topTask.name) + '"';
      } else if (criticalTasks.length > 0 && topTask) {
        aiCardText = 'High Priority: Focus on "' + esc(topTask.title || topTask.name) + '"';
      } else if (activeTasks.length > 0 && topTask) {
        aiCardText = 'On Track: Continue "' + esc(topTask.title || topTask.name) + '"';
      } else {
        aiCardText = 'All deliverables completed — roadmap clear';
      }

      if (aiStatEl) {
        aiStatEl.textContent = aiCardText;
      }
      if (aiBannerEl) {
        aiBannerEl.innerHTML = '<strong>AI RECOMMENDATION</strong><br>' + aiCardText;
      }

      // ── 5. Today's Mission ──
      var pctMission = total > 0 ? Math.round((done / total) * 100) : 100;
      if (isNaN(pctMission)) pctMission = 100;
      pctMission = Math.max(0, Math.min(100, pctMission));
      var pctEl = document.getElementById('mc-progress-pct');
      if (pctEl) pctEl.textContent = pctMission + '%';

      var ringEl = document.getElementById('mc-progress-ring');
      if (ringEl) ringEl.style.setProperty('--percentage', pctMission);

      var doneEl = document.getElementById('mc-tasks-done');
      if (doneEl) doneEl.innerHTML = (total === 0 ? '0' : done) + '<span style="font-size:14px;color:var(--text-3);font-weight:600;">/' + total + '</span>';

      var remEl = document.getElementById('mc-tasks-remaining');
      if (remEl) remEl.textContent = remaining;

      var prodEl = document.getElementById('mc-productivity');
      if (prodEl) prodEl.textContent = pctMission;

      // ── 6. Pinned Tasks ──
      renderPinnedTasks(activeTasks);

      // ── 7. Event Dots for Calendar ──
      var allEventDates = collectEventDates();
      renderCalendar(calViewYear, calViewMonth, allEventDates);

    }).catch(function () {
      var perfEl = document.getElementById('mc-stat-performance');
      if (perfEl) perfEl.textContent = 'Optimal (No pending tasks)';
      var perfRing = document.getElementById('mc-stat-ring-performance');
      if (perfRing) perfRing.style.setProperty('--percentage', 100);
      var perfRingPct = document.getElementById('mc-ring-pct-performance');
      if (perfRingPct) perfRingPct.textContent = '100%';

      var prodHeroEl = document.getElementById('mc-stat-productivity-hero');
      if (prodHeroEl) prodHeroEl.textContent = 'All caught up';
      var prodRing = document.getElementById('mc-stat-ring-productivity');
      if (prodRing) prodRing.style.setProperty('--percentage', 100);
      var prodRingPct = document.getElementById('mc-ring-pct-productivity');
      if (prodRingPct) prodRingPct.textContent = '100%';

      updateAttendanceCard(getUser(), null);

      var focusEl = document.getElementById('mc-stat-focus');
      if (focusEl) focusEl.textContent = 'All deliverables on schedule';
      var aiStatEl = document.getElementById('mc-stat-ai');
      if (aiStatEl) aiStatEl.textContent = 'All deliverables on schedule';
    });
  }

  function renderPinnedTasks(activeTasks) {
    var container = document.getElementById('mc-pinned-tasks');
    var countEl = document.getElementById('mc-pinned-count');
    if (!container) return;

    var priorityOrder = { 'Critical': 0, 'High': 1, 'Medium': 2, 'Low': 3 };
    var sorted = activeTasks.slice().sort(function (a, b) {
      var pa = priorityOrder[a.priority] !== undefined ? priorityOrder[a.priority] : 4;
      var pb = priorityOrder[b.priority] !== undefined ? priorityOrder[b.priority] : 4;
      if (pa !== pb) return pa - pb;
      var da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
      var db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
      return da - db;
    });

    var topTasks = sorted.slice(0, 4);
    if (countEl) countEl.textContent = topTasks.length + ' task' + (topTasks.length !== 1 ? 's' : '');

    var pinnedSig = topTasks.map(function (t) { return t.id + ':' + t.status + ':' + (t.title || t.name); }).join('|');
    if (container.getAttribute('data-pinned-sig') === pinnedSig) return;
    container.setAttribute('data-pinned-sig', pinnedSig);

    if (topTasks.length === 0) {
      container.innerHTML = '<div style="font-size:12px;color:var(--text-3);padding:12px 0;">No active deliverables pinned</div>';
      return;
    }

    container.innerHTML = topTasks.map(function (t) {
      var isDone = t.status === 'Completed';
      var checkCls = isDone ? 'mc-pinned-check checked' : 'mc-pinned-check';
      var titleStyle = isDone ? 'text-decoration:line-through;color:var(--text-3);' : '';
      return '<div class="mc-pinned-task" data-id="' + esc(t.id) + '" style="cursor:pointer;">' +
        '<div class="' + checkCls + '"></div>' +
        '<div class="mc-pinned-title" style="' + titleStyle + '">' + esc(t.title || t.name || 'Untitled') + '</div>' +
        '</div>';
    }).join('');

    container.querySelectorAll('.mc-pinned-task').forEach(function (item) {
      item.addEventListener('click', function () {
        var taskId = this.getAttribute('data-id');
        var check = this.querySelector('.mc-pinned-check');
        var title = this.querySelector('.mc-pinned-title');
        if (check && taskId && window.VerdeServices && window.VerdeServices.Tasks) {
          var isChecked = check.classList.contains('checked');
          var newStatus = isChecked ? 'To Do' : 'Completed';
          if (!isChecked) {
            check.classList.add('checked');
            if (title) { title.style.textDecoration = 'line-through'; title.style.color = 'var(--text-3)'; }
          } else {
            check.classList.remove('checked');
            if (title) { title.style.textDecoration = 'none'; title.style.color = 'var(--text-1)'; }
          }
          window.VerdeServices.Tasks.updateTask(taskId, { status: newStatus }).then(function () {
            syncHeroAndMission();
          }).catch(function () { });
        }
      });
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 5 — MEETINGS SYNCHRONIZATION
  // ══════════════════════════════════════════════════════════════════════════
  function syncMeetings() {
    var listEl = document.getElementById('mc-meetings-list');
    var heroMeetingsEl = document.getElementById('mc-stat-meetings');
    if (!listEl) return;

    var pMeetings = (window.VerdeServices && window.VerdeServices.Meetings)
      ? window.VerdeServices.Meetings.getMeetings()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_meetings') || '[]'));

    var pLeads = (window.VerdeServices && window.VerdeServices.Crm)
      ? window.VerdeServices.Crm.getLeads()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_crm_leads') || '[]'));

    var pPartners = (window.VerdeServices && window.VerdeServices.Crm && window.VerdeServices.Crm.getPartners)
      ? window.VerdeServices.Crm.getPartners()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_crm_partners') || '[]'));

    Promise.all([pMeetings, pLeads, pPartners]).then(function (results) {
      var baseMeetings = results[0] || [];
      var leads = results[1] || [];
      var partners = results[2] || [];

      var allMeetings = [];
      baseMeetings.forEach(function (m) {
        if (m.status !== 'Completed' && m.status !== 'Cancelled') {
          allMeetings.push({
            time: m.time || '10:00',
            title: m.purpose || m.title || 'Meeting',
            sub: (m.isPartner ? '[Partner] ' : '') + (m.client || m.attendees || 'Team'),
            status: m.status || 'Confirmed',
            date: m.date || ''
          });
        }
      });

      leads.forEach(function (lead) {
        if (lead.meetings && lead.meetings.length > 0) {
          lead.meetings.forEach(function (m) {
            if (m.status !== 'Completed' && m.status !== 'Cancelled') {
              allMeetings.push({
                time: m.time || '14:00',
                title: m.notes || m.purpose || 'Client Discussion',
                sub: lead.company || lead.name || 'Client',
                status: m.status || 'Scheduled',
                date: m.date || ''
              });
            }
          });
        }
      });

      partners.forEach(function (partner) {
        if (partner.meetings && partner.meetings.length > 0) {
          partner.meetings.forEach(function (m) {
            if (m.status !== 'Completed' && m.status !== 'Cancelled') {
              allMeetings.push({
                time: m.time || '11:00',
                title: m.notes || m.purpose || 'Partner Sync',
                sub: (partner.company || partner.contactPerson) + ' (Partner)',
                status: m.status || 'Scheduled',
                date: m.date || ''
              });
            }
          });
        }
      });

      var topMeetings = allMeetings.slice(0, 4);

      if (heroMeetingsEl) {
        if (topMeetings.length === 0) {
          heroMeetingsEl.textContent = 'No meetings scheduled for today';
        } else if (topMeetings.length === 1) {
          heroMeetingsEl.textContent = '1 scheduled — ' + topMeetings[0].time + ' ' + topMeetings[0].title;
        } else {
          heroMeetingsEl.textContent = topMeetings.length + ' scheduled — ' + topMeetings[0].time + ' ' + topMeetings[0].title + ', ' + topMeetings[1].time + ' ' + topMeetings[1].title;
        }
      }

      var meetSig = topMeetings.map(function (m) { return m.time + ':' + m.title + ':' + m.sub; }).join('|');
      if (listEl.getAttribute('data-meet-sig') === meetSig) return;
      listEl.setAttribute('data-meet-sig', meetSig);

      if (topMeetings.length === 0) {
        listEl.innerHTML = '<div style="font-size:12px;color:var(--text-3);padding:12px 0;">No upcoming meetings scheduled</div>';
        return;
      }

      listEl.innerHTML = topMeetings.map(function (m) {
        return '<div class="mc-meeting-item">' +
          '<div class="mc-meeting-time">' + esc(m.time) + '</div>' +
          '<div>' +
          '<div class="mc-meeting-title">' + esc(m.title) + '</div>' +
          '<div class="mc-meeting-sub">' + esc(m.sub) + '</div>' +
          '</div>' +
          '</div>';
      }).join('');
    }).catch(function () {
      if (heroMeetingsEl) heroMeetingsEl.textContent = 'No meetings scheduled for today';
      listEl.innerHTML = '<div style="font-size:12px;color:var(--text-3);padding:12px 0;">No upcoming meetings scheduled</div>';
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 6 — FINANCE & REVENUE (STRICT SOURCE OF TRUTH)
  // ══════════════════════════════════════════════════════════════════════════
  function syncDashboardWithFinance() {
    if (!canAccessModule('finance') && !isSuperAdmin()) return;

    var totalRevenue = 0;
    var pendingInvoiceCount = 0;
    var countedPaidInvoices = new Set();
    var deletedIds = [];
    try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
    if (!Array.isArray(deletedIds)) deletedIds = [];

    // 1. Primary: Invoices store
    try {
      var rawInvoices = localStorage.getItem('verde_finance_invoices');
      if (rawInvoices) {
        var invoices = JSON.parse(rawInvoices);
        if (Array.isArray(invoices)) {
          invoices.forEach(function (inv) {
            if (!inv) return;
            var id = inv.id || inv.invoiceNumber || '';
            if (deletedIds.includes(id) || id === 'INV-1001' || id === 'INV-1002') return;
            var c = (inv.clientName || '').toLowerCase();
            if (c.includes('nexus tech') || c.includes('apex brand')) return;

            var isPaid = inv.status === 'Paid' || inv.status === 'Completed';
            if (isPaid) {
              totalRevenue += parseAmount(inv.total || inv.amount || 0);
              if (inv.invoiceNumber) countedPaidInvoices.add(inv.invoiceNumber);
              if (inv.id) countedPaidInvoices.add(inv.id);
            } else if (inv.status !== 'Cancelled') {
              pendingInvoiceCount++;
            }
          });
        }
      }
    } catch (e) { }

    // 2. Payments store (Primary & Backup)
    try {
      var payments = [];
      var rawPay = localStorage.getItem('verde_finance_payments');
      if (rawPay) {
        try { payments = JSON.parse(rawPay); } catch (e) { }
      }
      if (!Array.isArray(payments) || payments.length === 0) {
        try {
          var rawBak = localStorage.getItem('verde_finance_payments_backup');
          if (rawBak) payments = JSON.parse(rawBak);
        } catch (e) { }
      }
      if (Array.isArray(payments)) {
        payments.forEach(function (pay) {
          if (!pay) return;
          var pid = pay.id || pay.paymentId || '';
          if (deletedIds.includes(pid) || deletedIds.includes(pay.id) || deletedIds.includes(pay.paymentId)) return;

          var isCompleted = pay.status === 'Completed' || pay.status === 'Paid';
          if (isCompleted) {
            if (pay.type === 'Income') {
              totalRevenue += parseAmount(pay.amount || 0);
            } else if (pay.type === 'Invoice') {
              if (!pay.refNumber || !countedPaidInvoices.has(pay.refNumber)) {
                totalRevenue += parseAmount(pay.amount || 0);
                if (pay.refNumber) countedPaidInvoices.add(pay.refNumber);
              }
            } else if (pay.type !== 'Expense') {
              totalRevenue += parseAmount(pay.amount || 0);
            }
          } else if (pay.status === 'Pending' || pay.status === 'Processing') {
            if (pay.type === 'Invoice' || pay.type === 'Income') {
              pendingInvoiceCount++;
            }
          }
        });
      }
    } catch (e) { }

    // 3. Transactions store (legacy fallback)
    try {
      var rawTx = localStorage.getItem('verde_os_finance_transactions');
      if (rawTx) {
        var transactions = JSON.parse(rawTx);
        if (Array.isArray(transactions)) {
          transactions.forEach(function (t) {
            if (!t || t.isDeleted) return;
            var tid = t.id || t.transactionId || '';
            if (deletedIds.includes(tid)) return;
            if (t.type === 'Income' && t.status === 'Completed') {
              if (!tid || !countedPaidInvoices.has(tid)) {
                totalRevenue += parseAmount(t.amount || 0);
              }
            }
            if (t.type === 'Income' && (t.status === 'Processing' || t.status === 'Pending')) {
              pendingInvoiceCount++;
            }
          });
        }
      }
    } catch (e) { }

    var invEl = document.getElementById('dashboard-kpi-invoices');
    if (invEl) invEl.textContent = pendingInvoiceCount;

    var revKpiEl = document.getElementById('dashboard-kpi-revenue');
    if (revKpiEl) revKpiEl.textContent = fmtLakhs(totalRevenue);

    var heroRevEl = document.getElementById('mc-stat-revenue');
    if (heroRevEl) {
      heroRevEl.innerHTML = fmtLakhs(totalRevenue) + ' this month · <span style="color:var(--success);">Settled Revenue</span>';
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 7 — PROJECTS & CRM SYNC (COMPANY HEALTH & ACTIVE PROJECTS)
  // ══════════════════════════════════════════════════════════════════════════
  function syncDashboardWithProjects() {
    var pProjects = (window.VerdeServices && window.VerdeServices.Projects)
      ? window.VerdeServices.Projects.getProjects()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_projects') || '[]'));

    pProjects.then(function (projects) {
      projects = projects || [];
      var activeProjects = projects.filter(function (p) { return !p.isDeleted && !p.isArchived; });

      var kpiEl = document.getElementById('dashboard-kpi-projects');
      if (kpiEl) kpiEl.textContent = activeProjects.length;

      var projListEl = document.getElementById('dashboard-active-projects');
      if (projListEl) {
        if (activeProjects.length === 0) {
          if (projListEl.getAttribute('data-proj-sig') !== 'empty') {
            projListEl.setAttribute('data-proj-sig', 'empty');
            projListEl.innerHTML = '<div style="padding:24px; text-align:center; color:var(--text-3); font-size:13px;">No active projects available</div>';
          }
        } else {
          var topProjects = activeProjects.slice(0, 4);
          var cachedEmps = [];
          try {
            var rawEmps = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_team_employees']) || localStorage.getItem('verde_os_team_employees') || '[]';
            cachedEmps = JSON.parse(rawEmps);
            if (!Array.isArray(cachedEmps)) cachedEmps = [];
          } catch (e) { cachedEmps = []; }

          function resolveMemberAvatar(memberRef) {
            var refStr = typeof memberRef === 'object' && memberRef
              ? String(memberRef.id || memberRef.employeeId || memberRef.email || memberRef.name || '').trim()
              : String(memberRef || '').trim();
            var refLow = refStr.toLowerCase();
            var matched = cachedEmps.find(function (emp) {
              if (!emp || emp.isDeleted) return false;
              var eid = String(emp.id || '').trim().toLowerCase();
              var ee = String(emp.email || '').trim().toLowerCase();
              var en = String(emp.name || '').trim().toLowerCase();
              var ei = String(emp.initials || '').trim().toLowerCase();
              return (eid && eid === refLow) || (ee && ee === refLow) || (en && en === refLow) || (ei && ei === refLow);
            });
            var displayName = (matched && matched.name) || (typeof memberRef === 'object' && memberRef && memberRef.name) || refStr || 'Member';
            var initials = '';
            if (matched && matched.initials) {
              initials = String(matched.initials).trim().substring(0, 2).toUpperCase();
            } else if (matched && matched.name) {
              initials = matched.name.trim().split(/\s+/).map(function (w) { return w[0] || ''; }).join('').substring(0, 2).toUpperCase();
            } else if (/^emp-\d+$/i.test(refStr)) {
              initials = 'E' + refStr.replace(/^emp-0*/i, '');
            } else {
              initials = refStr.split(/\s+/).map(function (w) { return w[0] || ''; }).join('').substring(0, 2).toUpperCase() || refStr.substring(0, 2).toUpperCase() || 'TM';
            }
            var avUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl)
              ? window.VERDE_SESSION.getEmployeeAvatarUrl(matched || memberRef)
              : '';
            var inner = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent)
              ? window.VERDE_SESSION.renderAvatarContent(avUrl, esc(initials))
              : esc(initials);
            return '<div class="mc-avatar" title="' + esc(displayName) + '"' + (avUrl ? ' style="background:transparent;"' : '') + '>' + inner + '</div>';
          }

          var cardsData = topProjects.map(function (p) {
            var teamList = (Array.isArray(p.team) && p.team.length > 0) ? p.team : ['SH'];
            var visibleTeam = teamList.slice(0, 4);
            var extraCount = teamList.length - visibleTeam.length;
            var avatarsHtml = visibleTeam.map(resolveMemberAvatar).join('') +
              (extraCount > 0 ? '<div class="mc-avatar" title="' + extraCount + ' more">+' + extraCount + '</div>' : '');
            return { proj: p, avatarsHtml: avatarsHtml };
          });

          var projSig = cardsData.map(function (d) {
            return d.proj.id + ':' + d.proj.progress + ':' + d.proj.status + ':' + (d.proj.name || '') + ':' + d.avatarsHtml;
          }).join('|');

          if (projListEl.getAttribute('data-proj-sig') !== projSig) {
            projListEl.setAttribute('data-proj-sig', projSig);
            projListEl.innerHTML = cardsData.map(function (d) {
              var p = d.proj;
              var pct = p.progress || 0;
              var color = pct > 80 ? 'var(--success)' : (pct > 40 ? 'var(--primary)' : 'var(--warning)');
              var badgeText = p.status === 'Completed' ? 'Done' : (pct > 80 ? 'On Track' : (pct > 40 ? 'In Progress' : 'Review'));
              var badgeClass = p.status === 'Completed' ? 'badge-success' : (pct > 80 ? 'badge-success' : (pct > 40 ? 'badge-primary' : 'badge-warning'));

              return '<div class="mc-project-card" style="cursor:pointer;" onclick="localStorage.setItem(\'verde_pending_project_view\',\'' + esc(p.id) + '\'); window.location.href=\'../projects/index.html\';">' +
                '<div>' +
                '<div class="mc-project-title">' + esc(p.name) + '</div>' +
                '<div class="mc-project-client">' + esc(p.client || 'Client') + '</div>' +
                '</div>' +
                '<div class="mc-project-meta">' +
                '<span style="color:' + color + ';font-weight:700;">' + pct + '%</span>' +
                '<span style="color:var(--text-3);">' + esc(p.dueDate || 'Ongoing') + '</span>' +
                '</div>' +
                '<div class="mc-project-bar">' +
                '<div class="mc-project-bar-fill" style="width:' + pct + '%;background:' + color + ';"></div>' +
                '</div>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;">' +
                '<div class="mc-avatars">' + d.avatarsHtml + '</div>' +
                '<span class="badge ' + badgeClass + '">' + badgeText + '</span>' +
                '</div>' +
                '</div>';
            }).join('');
          }
        }
      }

      syncTeamActivity(projects);
    }).catch(function () { });
  }

  function syncDashboardWithCRM() {
    if (!canAccessModule('crm') && !isSuperAdmin()) return;
    var pClients = (window.VerdeServices && window.VerdeServices.Crm)
      ? window.VerdeServices.Crm.getClients()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_crm_clients') || '[]'));

    pClients.then(function (clients) {
      clients = clients || [];
      var activeClients = clients.filter(function (c) { return !c.isDeleted && (c.status === 'Active' || !c.status); }).length;
      var clientKpiEl = document.getElementById('dashboard-kpi-clients');
      if (clientKpiEl) clientKpiEl.textContent = activeClients;
    }).catch(function () { });
  }
  window.syncDashboardWithCRM = syncDashboardWithCRM;

  // ══════════════════════════════════════════════════════════════════════════
  // PART 8 — TEAM ACTIVITY FEED
  // ══════════════════════════════════════════════════════════════════════════
  function syncTeamActivity(projectsList) {
    var activityFeedEl = document.getElementById('dashboard-recent-activity');
    if (!activityFeedEl) return;

    var allActivities = [];

    (projectsList || []).forEach(function (p) {
      if (p.activities) {
        p.activities.forEach(function (a) {
          allActivities.push({
            target: p.name,
            action: a.action,
            details: a.details,
            user: a.user || 'Team',
            date: new Date(a.date || Date.now())
          });
        });
      }
    });

    try {
      var rawLeads = localStorage.getItem('verde_os_crm_leads');
      if (rawLeads) {
        var leads = JSON.parse(rawLeads);
        (leads || []).forEach(function (l) {
          (l.activities || []).forEach(function (a) {
            allActivities.push({
              target: l.company || l.name,
              action: a.action,
              details: a.details,
              user: a.user || 'Team',
              date: new Date(a.date || Date.now())
            });
          });
        });
      }
    } catch (e) { }

    if (allActivities.length === 0) {
      if (activityFeedEl.getAttribute('data-act-sig') !== 'empty') {
        activityFeedEl.setAttribute('data-act-sig', 'empty');
        activityFeedEl.innerHTML = '<div style="font-size:12px;color:var(--text-3);padding:24px;text-align:center;">No recent audit activity recorded</div>';
      }
      return;
    }

    allActivities.sort(function (a, b) { return b.date.getTime() - a.date.getTime(); });
    var recentActs = allActivities.slice(0, 5);
    var actSig = recentActs.map(function (a) { return a.user + ':' + a.action + ':' + a.target + ':' + a.date.getTime(); }).join('|');
    if (activityFeedEl.getAttribute('data-act-sig') === actSig) return;
    activityFeedEl.setAttribute('data-act-sig', actSig);

    var bgColors = ['#6366F1', '#EC4899', '#F59E0B', '#10B981', '#8B5CF6'];
    activityFeedEl.innerHTML = recentActs.map(function (act, idx) {
      var diffMs = Date.now() - act.date.getTime();
      var diffMins = Math.floor(diffMs / 60000);
      var timeStr = diffMins < 1 ? 'Just now' : (diffMins < 60 ? diffMins + ' min ago' : (Math.floor(diffMins / 60) + ' hour' + (Math.floor(diffMins / 60) > 1 ? 's' : '') + ' ago'));
      var initials = act.user ? act.user.substring(0, 2).toUpperCase() : '??';
      var color = bgColors[idx % bgColors.length];
      var actAvatarUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(act.user) : '';
      var actAvatarInner = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(actAvatarUrl, initials) : initials;

      return '<div class="mc-activity-item">' +
        '<div class="mc-avatar" style="width:32px;height:32px;font-size:11px;background:' + (actAvatarUrl ? 'transparent' : color) + ';color:#fff;overflow:hidden;">' + actAvatarInner + '</div>' +
        '<div>' +
        '<div class="mc-activity-text"><strong>' + esc(act.user) + '</strong>: ' + esc(act.action) + ' on <strong>' + esc(act.target) + '</strong></div>' +
        '<div class="mc-activity-time">' + timeStr + (act.details ? ' • ' + esc(act.details) : '') + '</div>' +
        '</div>' +
        '</div>';
    }).join('');
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 9 — PENDING APPROVALS
  // ══════════════════════════════════════════════════════════════════════════
  function syncPendingApprovals() {
    var container = document.getElementById('dashboard-pending-approvals');
    var badge = document.getElementById('dashboard-approvals-count');
    if (!container) return;

    var approvals = [];

    try {
      var rawInvoices = localStorage.getItem('verde_finance_invoices');
      if (rawInvoices) {
        var invoices = JSON.parse(rawInvoices);
        invoices.filter(function (inv) { return inv.status === 'Sent' || inv.status === 'Draft' || inv.status === 'Overdue'; }).forEach(function (inv) {
          approvals.push({
            id: inv.id || inv.invoiceNumber,
            type: 'invoice',
            title: 'Invoice ' + (inv.invoiceNumber || inv.id),
            sub: fmtMoney(inv.total || inv.amount || 0) + ' · ' + (inv.clientName || 'Client'),
            invoiceNumber: inv.invoiceNumber
          });
        });
      }
    } catch (e) { }

    try {
      var rawLeaves = localStorage.getItem('verde_os_team_leaves');
      if (rawLeaves) {
        var leaves = JSON.parse(rawLeaves);
        leaves.filter(function (l) { return l.status === 'Pending'; }).forEach(function (l) {
          approvals.push({
            id: l.id,
            type: 'leave',
            title: 'Leave Request (' + l.type + ')',
            sub: l.empId + ' - ' + l.days + ' days'
          });
        });
      }
    } catch (e) { }

    if (badge) badge.textContent = approvals.length;

    var apprSig = approvals.map(function (a) { return a.id + ':' + a.type + ':' + a.title + ':' + a.sub; }).join('|');
    if (container.getAttribute('data-appr-sig') === apprSig) return;
    container.setAttribute('data-appr-sig', apprSig);

    if (approvals.length === 0) {
      container.innerHTML = '<div style="font-size:12px;color:var(--text-3);padding:20px 0;text-align:center;">No pending approvals</div>';
      return;
    }

    container.innerHTML = approvals.map(function (item) {
      var iconColor = item.type === 'invoice' ? 'background:var(--success-50);color:var(--success);' : 'background:var(--primary-light);color:var(--primary);';
      var iconSvg = item.type === 'invoice'
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>';

      return '<div class="mc-approval-item" data-appr-id="' + esc(item.id) + '" data-appr-type="' + esc(item.type) + '">' +
        '<div class="mc-approval-icon" style="' + iconColor + '">' + iconSvg + '</div>' +
        '<div class="mc-approval-info">' +
        '<div class="mc-approval-title">' + esc(item.title) + '</div>' +
        '<div class="mc-approval-sub">' + esc(item.sub) + '</div>' +
        '</div>' +
        '<div class="mc-approval-actions">' +
        '<button class="mc-btn-sm mc-btn-approve">Approve</button>' +
        '<button class="mc-btn-sm mc-btn-reject">Reject</button>' +
        '</div>' +
        '</div>';
    }).join('');

    container.querySelectorAll('.mc-approval-item').forEach(function (el) {
      var id = el.getAttribute('data-appr-id');
      var type = el.getAttribute('data-appr-type');
      var approveBtn = el.querySelector('.mc-btn-approve');
      var rejectBtn = el.querySelector('.mc-btn-reject');

      if (approveBtn) {
        approveBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (type === 'invoice') {
            try {
              var raw = localStorage.getItem('verde_finance_invoices');
              if (raw) {
                var invs = JSON.parse(raw);
                invs.forEach(function (i) { if (i.id === id || i.invoiceNumber === id) i.status = 'Paid'; });
                localStorage.setItem('verde_finance_invoices', JSON.stringify(invs));
              }
            } catch (err) { }
          }
          if (window.VerdeToast) window.VerdeToast.success('Approved successfully');
          el.remove();
          var remaining = container.querySelectorAll('.mc-approval-item').length;
          if (badge) badge.textContent = remaining;
          if (remaining === 0) {
            container.innerHTML = '<div style="font-size:12px;color:var(--text-3);padding:20px 0;text-align:center;">No pending approvals</div>';
          }
          syncDashboardWithFinance();
        });
      }

      if (rejectBtn) {
        rejectBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (type === 'invoice') {
            try {
              var raw = localStorage.getItem('verde_finance_invoices');
              if (raw) {
                var invs = JSON.parse(raw);
                invs.forEach(function (i) { if (i.id === id || i.invoiceNumber === id) i.status = 'Cancelled'; });
                localStorage.setItem('verde_finance_invoices', JSON.stringify(invs));
              }
            } catch (err) { }
          }
          if (window.VerdeToast) window.VerdeToast.info('Item rejected');
          el.remove();
          var remaining = container.querySelectorAll('.mc-approval-item').length;
          if (badge) badge.textContent = remaining;
          if (remaining === 0) {
            container.innerHTML = '<div style="font-size:12px;color:var(--text-3);padding:20px 0;text-align:center;">No pending approvals</div>';
          }
          syncDashboardWithFinance();
        });
      }
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 10 — TEAM PERFORMANCE (DYNAMIC ROUND RATIO GRAPHS & TASK SYNC)
  // ══════════════════════════════════════════════════════════════════════════
  function matchTasksForEmployee(emp, allTasks) {
    if (!emp || !Array.isArray(allTasks)) return [];

    var empIdentities = new Set();
    if (emp.id) empIdentities.add(String(emp.id).trim().toLowerCase());
    if (emp.employeeId) empIdentities.add(String(emp.employeeId).trim().toLowerCase());
    if (emp.userId) empIdentities.add(String(emp.userId).trim().toLowerCase());
    if (emp.email) empIdentities.add(String(emp.email).trim().toLowerCase());
    if (emp.initials) empIdentities.add(String(emp.initials).trim().toLowerCase());

    var empName = String(emp.name || emp.displayName || '').trim().toLowerCase();
    if (empName) {
      empIdentities.add(empName);
      empName.split(/\s+/).forEach(function (part) {
        if (part.length > 1) empIdentities.add(part);
      });
    }

    // Known alias mappings for foundational ERP members
    if (empName.includes('shahim') || (emp.id && emp.id === 'EMP-001')) {
      empIdentities.add('emp-001');
      empIdentities.add('shahim');
      empIdentities.add('shahim kp');
      empIdentities.add('sk');
      empIdentities.add('sh');
      empIdentities.add('shahim091@gmail.com');
    }
    if (empName.includes('rahan') || (emp.id && emp.id === 'EMP-002')) {
      empIdentities.add('emp-002');
      empIdentities.add('rahan');
      empIdentities.add('rahan kv');
      empIdentities.add('rk');
      empIdentities.add('muhammedrahankv@gmail.com');
    }
    if (empName.includes('midhul') || (emp.id && emp.id === 'EMP-003')) {
      empIdentities.add('emp-003');
      empIdentities.add('midhul');
      empIdentities.add('midhul binsal');
      empIdentities.add('mb');
      empIdentities.add('midhul2430@gmail.com');
    }
    if (empName.includes('aiswarya') || empName.includes('aishwarya') || (emp.id && emp.id === 'EMP-004')) {
      empIdentities.add('emp-004');
      empIdentities.add('aiswarya');
      empIdentities.add('aishwarya');
      empIdentities.add('aiswarya anil');
      empIdentities.add('aishwarya anil');
      empIdentities.add('aa');
      empIdentities.add('aiswaryaanilk@gmail.com');
    }

    return allTasks.filter(function (t) {
      if (!t) return false;
      if (t.isDeleted || t.isArchived || t.status === 'Archived') return false;

      // 1. Assignee ID
      var aId = String(t.assigneeId || '').trim().toLowerCase();
      if (aId && aId !== 'unassigned') {
        if (empIdentities.has(aId)) return true;
        if (emp.id && aId === String(emp.id).toLowerCase()) return true;
      }

      // 2. Assignee / Assignee Name / Assigned To
      var aName = String(t.assignee || t.assigneeName || t.assignedTo || '').trim().toLowerCase();
      if (aName && aName !== 'unassigned') {
        if (empIdentities.has(aName)) return true;
        if (empName && (aName.includes(empName) || empName.includes(aName))) return true;
        var parts = aName.split(/\s+/);
        for (var p = 0; p < parts.length; p++) {
          if (parts[p].length > 2 && empIdentities.has(parts[p])) return true;
        }
      }

      // 3. Assignee Initials
      var aInit = String(t.assigneeInitials || '').trim().toLowerCase();
      if (aInit && empIdentities.has(aInit)) return true;

      // 4. Assignee Email
      var aEmail = String(t.assigneeEmail || '').trim().toLowerCase();
      if (aEmail && empIdentities.has(aEmail)) return true;

      return false;
    });
  }

  function syncTeamPerformance() {
    var grid = document.getElementById('mc-performance-grid');
    if (!grid) return;
    if (!canAccessModule('team') && !isSuperAdmin()) return;

    var pTeam = (window.VerdeServices && window.VerdeServices.Team && typeof window.VerdeServices.Team.getMembers === 'function')
      ? window.VerdeServices.Team.getMembers()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]'));

    var pTasks = (window.VerdeServices && window.VerdeServices.Tasks)
      ? window.VerdeServices.Tasks.getTasks()
      : Promise.resolve(JSON.parse(localStorage.getItem('verde_os_tasks') || '[]'));

    Promise.all([pTeam, pTasks]).then(function (results) {
      var teamEmps = (results[0] || []).filter(function (e) { return !e.isDeleted && e.status !== 'Inactive'; });
      var tasks = results[1] || [];

      // Foundational fallback if team is not yet loaded
      if (teamEmps.length === 0) {
        teamEmps = [
          { id: 'EMP-001', name: 'Shahim KP', role: 'Managing Director', department: 'Executive', initials: 'SK', status: 'Online' },
          { id: 'EMP-002', name: 'Rahan Kv', role: 'Co-Founder', department: 'Marketing', initials: 'RK', status: 'Active' },
          { id: 'EMP-003', name: 'Midhul Binsal', role: 'Co-Founder', department: 'Engineering', initials: 'MB', status: 'Active' }
        ];
      }

      // Fallback query from Firestore if tasks are empty in localStorage
      if (tasks.length === 0 && window.verdeFirestore) {
        window.verdeFirestore.collection('tasks').get().then(function (snapshot) {
          if (!snapshot.empty) {
            var items = [];
            snapshot.forEach(function (doc) {
              var d = doc.data();
              if (d) { d.id = d.id || doc.id; items.push(d); }
            });
            if (items.length > 0) {
              try { localStorage.setItem('verde_os_tasks', JSON.stringify(items)); } catch (e) { }
              syncTeamPerformance();
            }
          }
        }).catch(function () { });
      }

      var activeTasks = (tasks || []).filter(function (t) {
        return t && !t.isDeleted && t.status !== 'Archived';
      });
      var nowD = new Date();
      var todayYmd = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');

      var perfItems = buildTeamPerfSnapshot(teamEmps, activeTasks, 'all');
      window._latestMcTeamContext = { teamEmps: teamEmps, activeTasks: activeTasks };
      window._latestMcTeamPerf = perfItems;
      var totalTeamTasks = perfItems.reduce(function (s, m) { return s + m.totalTasks; }, 0);
      var totalTeamCompleted = perfItems.reduce(function (s, m) { return s + m.completedTasks; }, 0);

      var cardsHtml = perfItems.slice(0, 6).map(function (m) {
        var circumference = 213.63;
        var dashOffset = Math.max(0, circumference - (circumference * m.prodPct / 100));
        var empAvatarInner = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(m.avatarUrl, m.initials) : m.initials;

        return '<div class="mc-perf-card" data-emp-id="' + esc(m.id) + '">' +
          '<div class="mc-perf-card-header">' +
          '<div class="mc-perf-avatar-wrap">' +
          '<div class="mc-perf-avatar" style="background:' + (m.avatarUrl ? 'transparent' : m.bgColor) + ';overflow:hidden;">' + empAvatarInner + '</div>' +
          '<span class="mc-perf-status-dot' + (m.isOnline ? ' online' : '') + '"></span>' +
          '</div>' +
          '<div class="mc-perf-user-info">' +
          '<div class="mc-perf-name">' + esc(m.name) + '</div>' +
          '<div class="mc-perf-role-badge">' + esc(m.department) + (m.role ? ' • ' + esc(m.role) : '') + '</div>' +
          '</div>' +
          '</div>' +

          '<div class="mc-perf-graph-container">' +
          '<div class="mc-perf-ring-chart">' +
          '<svg class="mc-perf-svg" viewBox="0 0 84 84">' +
          '<circle cx="42" cy="42" r="34" class="mc-perf-ring-bg" />' +
          '<circle cx="42" cy="42" r="34" class="mc-perf-ring-bar" ' +
          'style="stroke:' + m.ringColor + '; stroke-dasharray:' + circumference.toFixed(2) + '; stroke-dashoffset:' + dashOffset.toFixed(2) + ';" />' +
          '</svg>' +
          '<div class="mc-perf-ring-inner">' +
          '<span class="mc-perf-ring-pct">' + m.prodPct + '%</span>' +
          '<span class="mc-perf-ring-label">Ratio</span>' +
          '</div>' +
          '</div>' +
          '</div>' +

          '<div class="mc-perf-metrics">' +
          '<div class="mc-perf-ratio-line">' +
          '<span><strong>' + m.completedTasks + '</strong> of ' + m.totalTasks + ' done' + (m.failedTasks > 0 ? ' &bull; <span style="color:var(--danger,#ef4444);font-weight:700;">' + m.failedTasks + ' failed</span>' : '') + '</span>' +
          '</div>' +
          '<div class="mc-perf-pill-row">' +
          '<span class="mc-perf-pill mc-pill-done">' + m.completedTasks + ' Done</span>' +
          '<span class="mc-perf-pill mc-pill-pending">' + m.pendingTasks + ' Pending</span>' +
          (m.failedTasks > 0 ? '<span class="mc-perf-pill mc-pill-overdue" style="background:rgba(239,68,68,0.15); color:var(--danger,#ef4444); font-weight:700;">' + m.failedTasks + ' Failed</span>' : '') +
          (m.backlogTasks > 0 ? '<span class="mc-perf-pill" style="background:rgba(153,27,27,0.14); color:#7F1D1D; font-weight:800;">' + m.backlogTasks + ' Backlog</span>' : '') +
          (m.overdueTasks > 0 ? '<span class="mc-perf-pill mc-pill-overdue">' + m.overdueTasks + ' Overdue</span>' : '') +
          '</div>' +
          '<div class="mc-perf-status-badge ' + m.statusBadgeClass + '">' +
          '<span class="mc-perf-badge-dot" style="background:' + m.ringColor + ';"></span>' +
          m.statusText +
          '</div>' +
          '</div>' +
          '</div>';
      }).join('');

      var teamSig = perfItems.slice(0, 6).map(function (m) {
        var avLen = (m.avatarUrl || '').length;
        return m.id + ':' + m.totalTasks + ':' + m.completedTasks + ':' + m.failedTasks + ':' + m.overdueTasks + ':' + avLen;
      }).join('|');

      if (grid.getAttribute('data-perf-sig') !== teamSig) {
        grid.setAttribute('data-perf-sig', teamSig);
        grid.innerHTML = cardsHtml;
      }

      // Update Section Header Summary Badge
      var teamVelocity = totalTeamTasks > 0 ? Math.round((totalTeamCompleted / totalTeamTasks) * 100) : 0;
      var summaryEl = document.getElementById('mc-perf-team-summary');
      if (summaryEl) {
        summaryEl.textContent = 'Team Velocity: ' + teamVelocity + '% (' + totalTeamCompleted + '/' + totalTeamTasks + ' tasks)';
        summaryEl.style.display = 'inline-block';
      }
    }).catch(function (err) {
      console.warn('[VERDE OS] syncTeamPerformance error:', err);
    });
  }

  /* ── Export Performance Report (Period Filter + Full Task Details + Ranked Leaderboard) ── */
  function extractTaskYmd(val) {
    if (!val) return '';
    var s = String(val).trim();
    var m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
    if (m) return m[1];
    var d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function getPeriodRange(period, customFrom, customTo) {
    var now = new Date();
    var y = now.getFullYear(), mo = now.getMonth(), da = now.getDate();
    var toYmd = function (dt) {
      return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
    };
    var today = toYmd(now);
    if (period === 'daily') return { from: today, to: today, label: 'Daily (' + today + ')' };
    if (period === 'weekly') {
      var day = now.getDay();
      var diffMon = (day === 0 ? -6 : 1 - day);
      var start = new Date(y, mo, da + diffMon);
      var end = new Date(y, mo, da + diffMon + 6);
      return { from: toYmd(start), to: toYmd(end), label: 'Weekly (' + toYmd(start) + ' to ' + toYmd(end) + ')' };
    }
    if (period === 'monthly') {
      var mStart = new Date(y, mo, 1);
      var mEnd = new Date(y, mo + 1, 0);
      return { from: toYmd(mStart), to: toYmd(mEnd), label: 'Monthly (' + now.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) + ')' };
    }
    if (period === 'custom') {
      var f = customFrom || today;
      var t = customTo || today;
      return { from: f, to: t, label: 'Custom (' + f + ' to ' + t + ')' };
    }
    return { from: '', to: '', label: 'All Time (Full History)' };
  }

  function filterTasksForPeriod(empTasks, period, customFrom, customTo, todayYmd) {
    if (!period || period === 'all') return empTasks;
    var range = getPeriodRange(period, customFrom, customTo);
    return empTasks.filter(function (t) {
      if (!t) return false;
      var isDone = t.status === 'Completed' || t.status === 'Done';
      var due = extractTaskYmd(t.dueDate);
      var comp = extractTaskYmd(t.completedAt);
      var upd = extractTaskYmd(t.updatedAt);
      var created = extractTaskYmd(t.createdAt);
      var keyDate = isDone ? (comp || upd || due || created) : (due || created);
      return !!(keyDate && keyDate >= range.from && keyDate <= range.to);
    });
  }

  function buildTeamPerfSnapshot(teamEmps, activeTasks, period, customFrom, customTo) {
    var nowD = new Date();
    var todayYmd = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
    var bgColors = ['#00008A', '#6366F1', '#EC4899', '#F59E0B', '#10B981', '#8B5CF6'];

    return (teamEmps || []).map(function (emp, i) {
      var allEmpTasks = matchTasksForEmployee(emp, activeTasks);
      var empTasks = filterTasksForPeriod(allEmpTasks, period, customFrom, customTo, todayYmd);

      var totalTasks = empTasks.length;
      var completedTasks = empTasks.filter(function (t) { return t.status === 'Completed' || t.status === 'Done'; }).length;
      var inProgressTasks = empTasks.filter(function (t) { return t.status === 'In Progress'; }).length;
      var backlogTasks = empTasks.filter(function (t) { return t.status === 'Backlog'; }).length;
      var blockedTasks = empTasks.filter(function (t) {
        if (t.status === 'Completed' || t.status === 'Done' || t.status === 'Archived') return false;
        if (t.status === 'Blocked' || (t.blockedBy && String(t.blockedBy).trim() !== '')) return true;
        if (Array.isArray(t.dependencies) && t.dependencies.length > 0) {
          return t.dependencies.some(function (depId) {
            if (!depId || depId === t.id) return false;
            var depT = activeTasks.find(function (tx) { return tx.id === depId && !tx.isDeleted; });
            return depT && depT.status !== 'Completed' && depT.status !== 'Done';
          });
        }
        return false;
      }).length;
      var failedTasks = empTasks.filter(function (t) { return t.status === 'Failed to Deliver'; }).length;
      var additionalTasks = empTasks.filter(function (t) { return Array.isArray(t.tags) && t.tags.indexOf('__additional_task') !== -1 && (t.status === 'Completed' || t.status === 'Done'); }).length;
      var overdueTasks = empTasks.filter(function (t) {
        if (t.status === 'Completed' || t.status === 'Done' || t.status === 'Failed to Deliver' || t.status === 'Backlog') return false;
        var dueYmd = extractTaskYmd(t.dueDate);
        return !!dueYmd && dueYmd < todayYmd;
      }).length;
      var pendingTasks = Math.max(0, totalTasks - completedTasks - failedTasks - backlogTasks);

      var prodPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 100;
      var initials = emp.initials || (emp.name || '??').split(' ').map(function (w) { return w[0]; }).join('').substring(0, 2).toUpperCase();
      var bgColor = bgColors[i % bgColors.length];

      var ringColor = 'var(--primary, #00008A)';
      var ringHex = '#00008A';
      var statusBadgeClass = 'mc-badge-primary';
      var statusText = 'On Track';

      if (totalTasks === 0) {
        ringColor = 'var(--success, #10B981)'; ringHex = '#10B981'; statusBadgeClass = 'mc-badge-success'; statusText = 'All Clear';
      } else if (failedTasks > 0) {
        ringColor = 'var(--danger, #EF4444)'; ringHex = '#EF4444'; statusBadgeClass = 'mc-badge-danger'; statusText = failedTasks + ' Failed';
      } else if (overdueTasks > 0) {
        ringColor = 'var(--danger, #EF4444)'; ringHex = '#EF4444'; statusBadgeClass = 'mc-badge-danger'; statusText = overdueTasks + ' Overdue';
      } else if (prodPct >= 80) {
        ringColor = 'var(--success, #10B981)'; ringHex = '#10B981'; statusBadgeClass = 'mc-badge-success'; statusText = prodPct === 100 ? 'All Completed' : 'Excellent Pace';
      } else if (prodPct >= 50) {
        ringColor = '#6366F1'; ringHex = '#6366F1'; statusBadgeClass = 'mc-badge-primary'; statusText = 'On Track';
      } else if (prodPct >= 20) {
        ringColor = 'var(--warning, #F59E0B)'; ringHex = '#F59E0B'; statusBadgeClass = 'mc-badge-warning'; statusText = 'In Progress';
      } else {
        ringColor = 'var(--danger, #EF4444)'; ringHex = '#EF4444'; statusBadgeClass = 'mc-badge-danger'; statusText = 'Needs Attention';
      }

      var sortedTasks = empTasks.slice().sort(function (a, b) {
        return (extractTaskYmd(a.dueDate) || '9999-12-31').localeCompare(extractTaskYmd(b.dueDate) || '9999-12-31');
      }).map(function (t) {
        return {
          title: t.title || 'Untitled Task',
          status: t.status || 'To Do',
          priority: t.priority || 'Medium',
          dueDate: extractTaskYmd(t.dueDate) || 'No date',
          project: t.projectName || t.taskField || 'General',
          isAdditional: Array.isArray(t.tags) && t.tags.indexOf('__additional_task') !== -1
        };
      });

      var empAvatarUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(emp) : '';
      return {
        emp: emp,
        id: emp.id || emp.name || String(i),
        name: emp.name || 'Member',
        role: emp.role || '',
        department: emp.department || 'General',
        initials: initials,
        avatarUrl: empAvatarUrl,
        bgColor: bgColor,
        totalTasks: totalTasks,
        completedTasks: completedTasks,
        inProgressTasks: inProgressTasks,
        pendingTasks: pendingTasks,
        backlogTasks: backlogTasks,
        blockedTasks: blockedTasks,
        failedTasks: failedTasks,
        overdueTasks: overdueTasks,
        additionalTasks: additionalTasks,
        tasksList: sortedTasks,
        prodPct: prodPct,
        ringColor: ringColor,
        ringHex: ringHex,
        statusBadgeClass: statusBadgeClass,
        statusText: statusText,
        isOnline: (emp.status === 'Online' || emp.status === 'Active')
      };
    });
  }

  function rankPerformanceMembers(list) {
    return (list || []).slice().sort(function (a, b) {
      var aHas = a.totalTasks > 0 ? 1 : 0;
      var bHas = b.totalTasks > 0 ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      if (b.prodPct !== a.prodPct) return b.prodPct - a.prodPct;
      if (a.failedTasks !== b.failedTasks) return a.failedTasks - b.failedTasks;
      if (a.backlogTasks !== b.backlogTasks) return a.backlogTasks - b.backlogTasks;
      if (a.overdueTasks !== b.overdueTasks) return a.overdueTasks - b.overdueTasks;
      if (b.completedTasks !== a.completedTasks) return b.completedTasks - a.completedTasks;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  }

  function loadCanvasAvatar(url) {
    return new Promise(function (resolve) {
      if (!url) { resolve(null); return; }
      var img = new Image();
      if (!String(url).startsWith('data:')) img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function exportRankedPerformancePNG(ranked, titleText, periodLabel, includeDetails) {
    if (!ranked || ranked.length === 0) return;
    var scale = 2;
    var width = 980;
    var headerH = 126;
    var footerH = 42;
    var padX = 28;
    var maxTasksPerMember = 14;

    var blockHeights = ranked.map(function (m) {
      var taskCount = includeDetails ? Math.min(m.tasksList.length, maxTasksPerMember) : 0;
      var extraNote = (includeDetails && m.tasksList.length > maxTasksPerMember) ? 24 : 0;
      return 104 + (taskCount > 0 ? (32 + taskCount * 24 + extraNote + 12) : 0);
    });
    var totalBodyH = blockHeights.reduce(function (s, h) { return s + h + 14; }, 0);
    var height = headerH + totalBodyH + footerH + 12;

    var canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    var ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#00008A';
    ctx.fillRect(0, 0, width, 96);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 21px Inter, Arial, sans-serif';
    ctx.fillText(titleText || 'Verde Labs — Team Performance Report', padX, 40);

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '500 12.5px Inter, Arial, sans-serif';
    ctx.fillText('Period: ' + periodLabel + '  •  Ranked by Performance  •  ' + ranked.length + ' Member(s)', padX, 66);

    var totT = ranked.reduce(function (s, m) { return s + m.totalTasks; }, 0);
    var totDone = ranked.reduce(function (s, m) { return s + m.completedTasks; }, 0);
    var totBacklog = ranked.reduce(function (s, m) { return s + m.backlogTasks; }, 0);
    var avgVel = totT > 0 ? Math.round((totDone / totT) * 100) : 0;

    drawRoundedRect(ctx, width - padX - 210, 20, 210, 56, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 19px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(avgVel + '% Team Ratio', width - padX - 105, 45);
    ctx.font = '600 11px Inter, Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.fillText(totDone + '/' + totT + ' Done  •  ' + totBacklog + ' Backlog', width - padX - 105, 64);
    ctx.textAlign = 'left';

    Promise.all(ranked.map(function (m) { return loadCanvasAvatar(m.avatarUrl); })).then(function (imgs) {
      var curY = headerH;
      ranked.forEach(function (m, idx) {
        var boxH = blockHeights[idx];
        drawRoundedRect(ctx, padX, curY, width - padX * 2, boxH, 12);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = idx === 0 ? '#F59E0B' : '#E2E8F0';
        ctx.lineWidth = idx === 0 ? 1.8 : 1;
        ctx.stroke();

        // Rank Medal
        var rankColors = ['#F59E0B', '#64748B', '#B45309'];
        drawRoundedRect(ctx, padX + 14, curY + 26, 36, 36, 18);
        ctx.fillStyle = idx < 3 ? rankColors[idx] : '#CBD5E1';
        ctx.fill();
        ctx.fillStyle = idx < 3 ? '#FFFFFF' : '#1E293B';
        ctx.font = '800 13.5px Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('#' + (idx + 1), padX + 32, curY + 49);
        ctx.textAlign = 'left';

        // Avatar
        var avX = padX + 64, avY = curY + 21, avR = 23;
        ctx.save();
        ctx.beginPath();
        ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        if (imgs[idx]) {
          ctx.drawImage(imgs[idx], avX, avY, avR * 2, avR * 2);
        } else {
          ctx.fillStyle = m.bgColor || '#00008A';
          ctx.fillRect(avX, avY, avR * 2, avR * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 14px Inter, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(m.initials || 'TM', avX + avR, avY + avR + 5);
          ctx.textAlign = 'left';
        }
        ctx.restore();

        // Name & Dept
        var tx = avX + avR * 2 + 14;
        ctx.fillStyle = '#0F172A';
        ctx.font = '700 16px Inter, Arial, sans-serif';
        ctx.fillText(m.name, tx, curY + 34);
        ctx.fillStyle = '#64748B';
        ctx.font = '500 12px Inter, Arial, sans-serif';
        ctx.fillText(m.department + (m.role ? ' • ' + m.role : ''), tx, curY + 53);

        // Progress Bar + Full Metrics
        var barX = 395, barW = 360;
        drawRoundedRect(ctx, barX, curY + 22, barW, 9, 4.5);
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();
        drawRoundedRect(ctx, barX, curY + 22, Math.max(6, Math.round((barW * Math.min(100, m.prodPct)) / 100)), 9, 4.5);
        ctx.fillStyle = m.ringHex || '#00008A';
        ctx.fill();

        ctx.fillStyle = '#334155';
        ctx.font = '600 11.5px Inter, Arial, sans-serif';
        var metricPrefix = 'Done: ' + m.completedTasks + '/' + m.totalTasks +
          '   |   In Prog: ' + m.inProgressTasks +
          '   |   Pending: ' + m.pendingTasks +
          '   |   ';
        ctx.fillText(metricPrefix, barX, curY + 52);
        var prefixW = ctx.measureText(metricPrefix).width;
        ctx.fillStyle = m.backlogTasks > 0 ? '#7F1D1D' : '#64748B';
        ctx.font = '800 11.5px Inter, Arial, sans-serif';
        ctx.fillText('Backlog: ' + m.backlogTasks, barX + prefixW, curY + 52);
        ctx.fillStyle = '#64748B';
        ctx.fillText(
          'Overdue: ' + m.overdueTasks +
          '   |   Blocked: ' + m.blockedTasks +
          '   |   Failed: ' + m.failedTasks +
          '   |   Additional: ' + m.additionalTasks,
          barX, curY + 71
        );

        // Right Ratio
        ctx.textAlign = 'right';
        ctx.fillStyle = m.ringHex || '#00008A';
        ctx.font = '800 22px Inter, Arial, sans-serif';
        ctx.fillText(m.prodPct + '%', width - padX - 18, curY + 42);
        ctx.fillStyle = '#475569';
        ctx.font = '700 11.5px Inter, Arial, sans-serif';
        ctx.fillText(m.statusText, width - padX - 18, curY + 62);
        ctx.textAlign = 'left';

        // Detailed Task Rows
        if (includeDetails && m.tasksList.length > 0) {
          var tY = curY + 96;
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(padX + 16, tY);
          ctx.lineTo(width - padX - 16, tY);
          ctx.stroke();

          ctx.fillStyle = '#475569';
          ctx.font = '700 10.5px Inter, Arial, sans-serif';
          ctx.fillText('TASKS (' + m.tasksList.length + ')', padX + 18, tY + 18);

          var shown = m.tasksList.slice(0, maxTasksPerMember);
          shown.forEach(function (tk, ti) {
            var ry = tY + 38 + ti * 24;
            var isBacklog = tk.status === 'Backlog';
            if (isBacklog) {
              drawRoundedRect(ctx, padX + 12, ry - 15, width - padX * 2 - 24, 21, 5);
              ctx.fillStyle = '#FEF2F2';
              ctx.fill();
              ctx.fillStyle = '#991B1B';
              ctx.fillRect(padX + 12, ry - 15, 3, 21);
            }
            var stColor = (tk.status === 'Completed' || tk.status === 'Done') ? '#059669'
              : (tk.status === 'Failed to Deliver' ? '#DC2626'
              : (isBacklog ? '#7F1D1D' : '#00008A'));
            ctx.fillStyle = stColor;
            ctx.font = (isBacklog ? '800 ' : '700 ') + '10.5px Inter, Arial, sans-serif';
            ctx.fillText('[' + tk.status + ']', padX + 18, ry);

            ctx.fillStyle = isBacklog ? '#7F1D1D' : '#0F172A';
            ctx.font = (isBacklog ? '700 ' : '500 ') + '12px Inter, Arial, sans-serif';
            var titleTxt = (tk.isAdditional ? '[Additional] ' : '') + tk.title;
            if (titleTxt.length > 62) titleTxt = titleTxt.slice(0, 59) + '...';
            ctx.fillText(titleTxt, padX + 138, ry);

            ctx.fillStyle = isBacklog ? '#991B1B' : '#64748B';
            ctx.font = '500 11px Inter, Arial, sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(tk.project + '  •  ' + tk.dueDate, width - padX - 18, ry);
            ctx.textAlign = 'left';
          });
          if (m.tasksList.length > maxTasksPerMember) {
            ctx.fillStyle = '#64748B';
            ctx.font = '600 11px Inter, Arial, sans-serif';
            ctx.fillText('+ ' + (m.tasksList.length - maxTasksPerMember) + ' more task(s) — see PDF / CSV for full list', padX + 18, tY + 38 + maxTasksPerMember * 24);
          }
        }
        curY += boxH + 14;
      });

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 11px Inter, Arial, sans-serif';
      ctx.fillText('VERDE OS — Detailed Ranked Performance Report (' + periodLabel + ')', padX, height - 16);

      var a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'verde_performance_report_' + new Date().toISOString().split('T')[0] + '.png';
      a.click();
      if (window.VerdeToast) window.VerdeToast.success('Detailed Performance PNG downloaded!');
    });
  }

  function exportRankedPerformancePDF(ranked, titleText, periodLabel, includeDetails) {
    if (!ranked || ranked.length === 0) return;
    var totT = ranked.reduce(function (s, m) { return s + m.totalTasks; }, 0);
    var totDone = ranked.reduce(function (s, m) { return s + m.completedTasks; }, 0);
    var avgVel = totT > 0 ? Math.round((totDone / totT) * 100) : 0;

    var rowsHtml = ranked.map(function (m, idx) {
      return '<tr>' +
        '<td style="font-weight:800;">#' + (idx + 1) + '</td>' +
        '<td><div style="font-weight:700;">' + esc(m.name) + '</div><div style="font-size:11px;color:#64748b;">' + esc(m.department) + (m.role ? ' &bull; ' + esc(m.role) : '') + '</div></td>' +
        '<td style="font-weight:800;color:' + m.ringHex + ';">' + m.prodPct + '%</td>' +
        '<td>' + m.completedTasks + ' / ' + m.totalTasks + '</td>' +
        '<td>' + m.inProgressTasks + '</td>' +
        '<td>' + m.pendingTasks + '</td>' +
        '<td style="color:#7F1D1D;font-weight:800;' + (m.backlogTasks > 0 ? 'background:#FEF2F2;' : '') + '">' + m.backlogTasks + '</td>' +
        '<td>' + m.overdueTasks + '</td>' +
        '<td>' + m.blockedTasks + '</td>' +
        '<td style="color:#dc2626;font-weight:700;">' + m.failedTasks + '</td>' +
        '<td>' + m.additionalTasks + '</td>' +
        '<td><strong>' + esc(m.statusText) + '</strong></td>' +
        '</tr>';
    }).join('');

    var detailsHtml = includeDetails ? ranked.map(function (m, idx) {
      var tRows = m.tasksList.length === 0
        ? '<tr><td colspan="5" style="color:#64748b;text-align:center;">No tasks in selected period</td></tr>'
        : m.tasksList.map(function (t, ti) {
            var isBl = t.status === 'Backlog';
            var trStyle = isBl ? ' style="background:#FEF2F2;color:#7F1D1D;"' : '';
            var stHtml = isBl ? '<span style="background:#991B1B;color:#fff;padding:2px 7px;border-radius:4px;font-weight:800;font-size:11px;">Backlog</span>' : esc(t.status);
            return '<tr' + trStyle + '><td>' + (ti + 1) + '</td><td><strong>' + esc(t.title) + '</strong>' + (t.isAdditional ? ' <span style="font-size:10px;background:#dcfce7;color:#166534;padding:1px 6px;border-radius:4px;">Additional</span>' : '') + '</td><td>' + stHtml + '</td><td>' + esc(t.priority) + '</td><td>' + esc(t.project) + '</td><td>' + esc(t.dueDate) + '</td></tr>';
          }).join('');
      return '<div style="margin-top:26px;page-break-inside:avoid;">' +
        '<h3 style="margin:0 0 8px;font-size:15px;">#' + (idx + 1) + ' ' + esc(m.name) + ' — ' + m.prodPct + '% (' + m.completedTasks + '/' + m.totalTasks + ' Done, ' + m.backlogTasks + ' Backlog)</h3>' +
        '<table><thead><tr><th>#</th><th>Task</th><th>Status</th><th>Priority</th><th>Project / Field</th><th>Due Date</th></tr></thead><tbody>' + tRows + '</tbody></table>' +
        '</div>';
    }).join('') : '';

    var win = window.open('', '_blank');
    if (!win) { if (window.VerdeToast) window.VerdeToast.error('Please allow popups to print/save PDF.'); return; }
    win.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' + esc(titleText) + '</title><style>body{font-family:Inter,sans-serif;padding:28px;color:#0f172a;}h1{margin:0 0 4px;font-size:21px;}p{margin:0 0 18px;color:#64748b;font-size:12.5px;}table{width:100%;border-collapse:collapse;margin-bottom:8px;}th,td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left;font-size:12px;}th{background:#f8fafc;font-size:10.5px;text-transform:uppercase;color:#475569;}@media print{button{display:none!important;}}</style></head><body><div style="display:flex;justify-content:space-between;align-items:flex-start;"><div><h1>' + esc(titleText) + '</h1><p>Period: ' + esc(periodLabel) + ' &bull; Team Ratio: ' + avgVel + '% (' + totDone + '/' + totT + ' tasks) &bull; ' + new Date().toLocaleString('en-IN') + '</p></div><button onclick="window.print()" style="padding:8px 16px;background:#00008A;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">Print / Save PDF</button></div><table><thead><tr><th>Rank</th><th>Member</th><th>Ratio</th><th>Done/Total</th><th>In Prog</th><th>Pending</th><th>Backlog</th><th>Overdue</th><th>Blocked</th><th>Failed</th><th>Additional</th><th>Status</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' + detailsHtml + '</body></html>');
    win.document.close();
  }

  function exportRankedPerformanceCSV(ranked, titleText, periodLabel, includeDetails) {
    if (!ranked || ranked.length === 0) return;
    var lines = [
      'Report Period,"' + String(periodLabel).replace(/"/g, '""') + '"',
      '',
      'Rank,Member,Department,Role,Completion Ratio (%),Completed,Total Tasks,In Progress,Pending,Backlog,Overdue,Blocked,Failed,Additional Done,Status'
    ];
    ranked.forEach(function (m, idx) {
      lines.push([
        idx + 1,
        '"' + String(m.name).replace(/"/g, '""') + '"',
        '"' + String(m.department).replace(/"/g, '""') + '"',
        '"' + String(m.role).replace(/"/g, '""') + '"',
        m.prodPct, m.completedTasks, m.totalTasks, m.inProgressTasks, m.pendingTasks, m.backlogTasks, m.overdueTasks, m.blockedTasks, m.failedTasks, m.additionalTasks,
        '"' + String(m.statusText).replace(/"/g, '""') + '"'
      ].join(','));
    });

    if (includeDetails) {
      lines.push('', 'DETAILED TASK BREAKDOWN', 'Rank,Member,Task Title,Status,Priority,Project / Field,Due Date,Additional Work');
      ranked.forEach(function (m, idx) {
        m.tasksList.forEach(function (t) {
          lines.push([
            idx + 1,
            '"' + String(m.name).replace(/"/g, '""') + '"',
            '"' + String(t.title).replace(/"/g, '""') + '"',
            '"' + String(t.status).replace(/"/g, '""') + '"',
            '"' + String(t.priority).replace(/"/g, '""') + '"',
            '"' + String(t.project).replace(/"/g, '""') + '"',
            t.dueDate,
            t.isAdditional ? 'Yes' : 'No'
          ].join(','));
        });
      });
    }

    var blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (titleText || 'verde_performance_report').toLowerCase().replace(/[^a-z0-9]+/g, '_') + '_' + new Date().toISOString().split('T')[0] + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    if (window.VerdeToast) window.VerdeToast.success('Detailed Performance CSV downloaded!');
  }

  window.openTeamPerformanceExportModal = function () {
    var ctxData = window._latestMcTeamContext;
    var baseList = window._latestMcTeamPerf || [];
    if (!ctxData && baseList.length === 0) {
      if (window.VerdeToast) window.VerdeToast.info('Team performance data is still loading...');
      return;
    }

    var nowYmd = new Date().toISOString().split('T')[0];
    var currentRanked = rankPerformanceMembers(baseList);

    var body = '<div style="display:flex;flex-direction:column;gap:12px;">' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">' +
      '<div>' +
      '<label style="font-size:12px;font-weight:700;color:var(--text-3);display:block;margin-bottom:4px;">Report Title</label>' +
      '<input id="mc-perf-report-title" type="text" class="modal-table-input" style="padding:7px 10px;" value="Verde Labs — Team Performance Report" />' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px;font-weight:700;color:var(--text-3);display:block;margin-bottom:4px;">Report Timeframe</label>' +
      '<select id="mc-perf-period" class="modal-table-input" style="padding:7px 10px;">' +
      '<option value="daily">Daily (Today)</option>' +
      '<option value="weekly">Weekly (This Week)</option>' +
      '<option value="monthly">Monthly (This Month)</option>' +
      '<option value="all" selected>All Time (Full History)</option>' +
      '<option value="custom">Custom Date Range</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div id="mc-perf-custom-dates" style="display:none;grid-template-columns:1fr 1fr;gap:10px;">' +
      '<div><label style="font-size:11px;font-weight:700;color:var(--text-3);">From</label><input id="mc-perf-from" type="date" class="modal-table-input" value="' + nowYmd + '" /></div>' +
      '<div><label style="font-size:11px;font-weight:700;color:var(--text-3);">To</label><input id="mc-perf-to" type="date" class="modal-table-input" value="' + nowYmd + '" /></div>' +
      '</div>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;color:var(--text-1);cursor:pointer;">' +
      '<input type="checkbox" id="mc-perf-include-details" checked style="width:15px;height:15px;" />' +
      '<span>Include full task details (Done, Pending, Backlog, Overdue, Blocked, Failed, Additional)</span>' +
      '</label>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
      '<span style="font-size:12.5px;font-weight:700;color:var(--text-2);">Select Members (Ranked by Performance)</span>' +
      '<div style="display:flex;gap:8px;">' +
      '<button type="button" id="mc-perf-sel-all" class="btn btn-ghost btn-sm" style="border:1px solid var(--border);font-size:11px;padding:3px 8px;">Select All</button>' +
      '<button type="button" id="mc-perf-sel-none" class="btn btn-ghost btn-sm" style="border:1px solid var(--border);font-size:11px;padding:3px 8px;">Clear</button>' +
      '</div>' +
      '</div>' +
      '<div id="mc-perf-members-list" style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;"></div>' +
      '<div style="display:flex;gap:10px;padding-top:4px;">' +
      '<button type="button" id="mc-perf-go-pdf" class="btn btn-ghost btn-sm" style="flex:1;border:1px solid var(--border);">Print / Save PDF</button>' +
      '<button type="button" id="mc-perf-go-csv" class="btn btn-ghost btn-sm" style="flex:1;border:1px solid var(--border);">Download CSV</button>' +
      '</div>' +
      '</div>';

    window.VerdeModal.confirm({
      title: 'Export Detailed Performance Report',
      body: body,
      confirmText: 'Download PNG',
      confirmClass: 'btn-primary',
      cancelText: 'Close',
      onConfirm: function () {
        var picked = getSelectedRanked();
        if (!picked) return false;
        exportRankedPerformancePNG(picked.items, picked.title, picked.periodLabel, picked.includeDetails);
      }
    });

    function computeCurrentPeriodList() {
      var pEl = document.getElementById('mc-perf-period');
      var period = pEl ? pEl.value : 'all';
      var fEl = document.getElementById('mc-perf-from');
      var tEl = document.getElementById('mc-perf-to');
      var cFrom = fEl ? fEl.value : '';
      var cTo = tEl ? tEl.value : '';
      if (ctxData) {
        currentRanked = rankPerformanceMembers(buildTeamPerfSnapshot(ctxData.teamEmps, ctxData.activeTasks, period, cFrom, cTo));
      } else {
        currentRanked = rankPerformanceMembers(baseList);
      }
      return { period: period, range: getPeriodRange(period, cFrom, cTo) };
    }

    function renderMemberCheckboxes(preserveSelection) {
      var prevChecked = {};
      if (preserveSelection) {
        document.querySelectorAll('.mc-perf-exp-chk').forEach(function (c) { prevChecked[c.value] = c.checked; });
      }
      computeCurrentPeriodList();
      var wrap = document.getElementById('mc-perf-members-list');
      if (!wrap) return;
      wrap.innerHTML = currentRanked.map(function (m, idx) {
        var isChk = preserveSelection && prevChecked[m.id] !== undefined ? prevChecked[m.id] : true;
        return '<label style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 11px;border:1px solid var(--border);border-radius:10px;cursor:pointer;background:var(--surface);">' +
          '<span style="display:flex;align-items:center;gap:10px;min-width:0;">' +
          '<input type="checkbox" class="mc-perf-exp-chk" value="' + esc(m.id) + '"' + (isChk ? ' checked' : '') + ' style="width:16px;height:16px;cursor:pointer;" />' +
          '<span style="font-size:11px;font-weight:800;color:var(--primary);min-width:22px;">#' + (idx + 1) + '</span>' +
          '<span style="font-weight:700;color:var(--text-1);">' + esc(m.name) + '</span>' +
          '</span>' +
          '<span style="font-size:11.5px;font-weight:700;color:' + m.ringHex + ';white-space:nowrap;">' +
          m.prodPct + '% (' + m.completedTasks + '/' + m.totalTasks + ')' +
          (m.backlogTasks > 0 ? ' • <span style="color:#7F1D1D;font-weight:800;">' + m.backlogTasks + ' Backlog</span>' : '') +
          '</span>' +
          '</label>';
      }).join('');
    }

    function getSelectedRanked() {
      var meta = computeCurrentPeriodList();
      var selectedIds = [];
      document.querySelectorAll('.mc-perf-exp-chk:checked').forEach(function (chk) { selectedIds.push(chk.value); });
      if (selectedIds.length === 0) {
        if (window.VerdeToast) window.VerdeToast.error('Select at least one team member.');
        return null;
      }
      var titleEl = document.getElementById('mc-perf-report-title');
      var incEl = document.getElementById('mc-perf-include-details');
      var title = (titleEl && titleEl.value.trim()) || 'Verde Labs — Team Performance Report';
      var filtered = currentRanked.filter(function (m) { return selectedIds.indexOf(String(m.id)) !== -1; });
      return {
        items: rankPerformanceMembers(filtered),
        title: title,
        periodLabel: meta.range.label,
        includeDetails: incEl ? !!incEl.checked : true
      };
    }

    setTimeout(function () {
      renderMemberCheckboxes(false);
      var pEl = document.getElementById('mc-perf-period');
      var cWrap = document.getElementById('mc-perf-custom-dates');
      var fEl = document.getElementById('mc-perf-from');
      var tEl = document.getElementById('mc-perf-to');
      if (pEl) pEl.addEventListener('change', function () {
        if (cWrap) cWrap.style.display = pEl.value === 'custom' ? 'grid' : 'none';
        renderMemberCheckboxes(true);
      });
      if (fEl) fEl.addEventListener('change', function () { renderMemberCheckboxes(true); });
      if (tEl) tEl.addEventListener('change', function () { renderMemberCheckboxes(true); });

      var btnAll = document.getElementById('mc-perf-sel-all');
      var btnNone = document.getElementById('mc-perf-sel-none');
      var btnPdf = document.getElementById('mc-perf-go-pdf');
      var btnCsv = document.getElementById('mc-perf-go-csv');
      if (btnAll) btnAll.addEventListener('click', function () {
        document.querySelectorAll('.mc-perf-exp-chk').forEach(function (c) { c.checked = true; });
      });
      if (btnNone) btnNone.addEventListener('click', function () {
        document.querySelectorAll('.mc-perf-exp-chk').forEach(function (c) { c.checked = false; });
      });
      if (btnPdf) btnPdf.addEventListener('click', function () {
        var p = getSelectedRanked();
        if (p) {
          exportRankedPerformancePDF(p.items, p.title, p.periodLabel, p.includeDetails);
          var cls = document.querySelector('.modal-close-btn');
          if (cls) cls.click();
        }
      });
      if (btnCsv) btnCsv.addEventListener('click', function () {
        var p = getSelectedRanked();
        if (p) {
          exportRankedPerformanceCSV(p.items, p.title, p.periodLabel, p.includeDetails);
          var cls = document.querySelector('.modal-close-btn');
          if (cls) cls.click();
        }
      });
    }, 30);
  };

  // ══════════════════════════════════════════════════════════════════════════
  // PART 11 — QUICK NOTES (PER-USER PERSISTENCE)
  // ══════════════════════════════════════════════════════════════════════════
  function initQuickNotes() {
    var textarea = document.getElementById('mc-quick-note');
    if (!textarea) return;
    var key = 'verde_mc_notes_' + getUserId();
    try {
      var saved = localStorage.getItem(key);
      if (saved) textarea.value = saved;
    } catch (e) { }

    textarea.addEventListener('input', function () {
      try { localStorage.setItem(key, this.value); } catch (e) { }
    });
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 12 — HOURS WORKED
  // ══════════════════════════════════════════════════════════════════════════
  function syncHoursWorked() {
    try {
      var sessionStr = localStorage.getItem('verde_mywork_focus_session');
      var historyStr = localStorage.getItem('verde_mywork_focus_history');
      var currentSessionSeconds = 0;
      if (sessionStr) {
        var session = JSON.parse(sessionStr);
        if (session && session.status === 'active') {
          currentSessionSeconds = Math.floor((Date.now() - session.startedAt) / 1000);
        }
      }
      var historyElapsed = 0;
      if (historyStr) {
        var history = JSON.parse(historyStr);
        historyElapsed = history.reduce(function (total, s) { return total + (s.elapsedSeconds || 0); }, 0);
      }
      var totalHours = (historyElapsed + currentSessionSeconds) / 3600;
      var hoursEl = document.getElementById('mc-hours-worked');
      if (hoursEl) {
        var valStr = totalHours.toFixed(1);
        if (hoursEl.getAttribute('data-val') !== valStr) {
          hoursEl.setAttribute('data-val', valStr);
          hoursEl.innerHTML = valStr + '<span style="font-size:14px;color:var(--text-3);font-weight:600;">h</span>';
        }
      }
    } catch (e) { }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PART 13 — ROLE PERMISSION APPLICATION
  // ══════════════════════════════════════════════════════════════════════════
  function applyPermissions() {
    var healthSection = document.querySelector('.mc-health-grid');
    if (healthSection && !canAccessModule('finance') && !isSuperAdmin()) {
      var sec = healthSection.closest('section');
      if (sec) sec.style.display = 'none';
    }

    var perfGrid = document.getElementById('mc-performance-grid');
    if (perfGrid && !canAccessModule('team') && !isSuperAdmin()) {
      var sec2 = perfGrid.closest('section');
      if (sec2) sec2.style.display = 'none';
    }

    if (!isSuperAdmin()) {
      var apprSec = document.getElementById('mc-approvals-section');
      if (apprSec) apprSec.style.display = 'none';
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // MASTER REFRESH & CROSS-MODULE SYNC (DEBOUNCED & LIFECYCLE MANAGED)
  // ══════════════════════════════════════════════════════════════════════════
  var _refreshDebounceTimer = null;
  function debouncedRefresh(delay) {
    if (_refreshDebounceTimer) clearTimeout(_refreshDebounceTimer);
    _refreshDebounceTimer = setTimeout(function () {
      refreshAllDashboardData();
    }, delay || 150);
  }

  function refreshAllDashboardData() {
    updateGreeting();
    updateHeroDate();
    updateAttendanceCard();
    syncHeroAndMission();
    syncMeetings();
    syncDashboardWithProjects();
    syncDashboardWithCRM();
    syncDashboardWithFinance();
    syncHoursWorked();
    syncTeamPerformance();
    syncPendingApprovals();
    applyPermissions();
  }
  window.refreshMissionControl = refreshAllDashboardData;

  // Cleanup references to avoid memory leaks & duplicate listeners across PJAX navigations
  var _mcIntervals = [];
  var _mcListeners = [];

  function registerMcInterval(fn, ms) {
    var id = setInterval(fn, ms);
    _mcIntervals.push(id);
    return id;
  }

  function registerMcListener(target, type, fn, opts) {
    if (!target) return;
    target.addEventListener(type, fn, opts);
    _mcListeners.push({ target: target, type: type, fn: fn, opts: opts });
  }

  function cleanupMissionControl() {
    _mcIntervals.forEach(function (id) { clearInterval(id); });
    _mcIntervals = [];
    _mcListeners.forEach(function (l) {
      try { l.target.removeEventListener(l.type, l.fn, l.opts); } catch (e) { }
    });
    _mcListeners = [];
    if (_refreshDebounceTimer) {
      clearTimeout(_refreshDebounceTimer);
      _refreshDebounceTimer = null;
    }
  }

  // Hook into VERDE_APP if available
  if (window.VERDE_APP) {
    var prevClear = window.VERDE_APP.clearIntervals;
    window.VERDE_APP.clearIntervals = function () {
      cleanupMissionControl();
      if (typeof prevClear === 'function') prevClear.call(window.VERDE_APP);
    };
  }

  function init() {
    cleanupMissionControl();

    initSidebarToggle();
    renderCalendar();
    initCalendarNav();
    initQuickNotes();

    refreshAllDashboardData();
    syncAttendanceFromFirestore();
    setTimeout(syncAttendanceFromFirestore, 1500);
    setTimeout(syncAttendanceFromFirestore, 4000);

    updateClock();
    // Check for expired tasks on dashboard load
    if (window.VerdeServices && window.VerdeServices.Tasks && typeof window.VerdeServices.Tasks.checkExpiredTasks === 'function') {
      window.VerdeServices.Tasks.checkExpiredTasks();
    }

    updateTopbarDate();
    updateFooterTime();

    registerMcInterval(updateClock, 1000);
    registerMcInterval(updateGreeting, 60000);
    registerMcInterval(updateFooterTime, 60000);
    registerMcInterval(syncHoursWorked, 1000);

    // Heartbeat sync ensures cards never stay stale
    registerMcInterval(function () {
      syncHeroAndMission();
      syncTeamPerformance();
      syncDashboardWithFinance();
    }, 10000);

    registerMcListener(window, 'focus', function () { debouncedRefresh(200); });
    registerMcListener(document, 'visibilitychange', function () {
      if (!document.hidden) debouncedRefresh(200);
    });

    var RELEVANT_KEYS = {
      'verde_os_tasks': true,
      'verde_os_projects': true,
      'verde_finance_invoices': true,
      'verde_finance_payments': true,
      'verde_finance_payments_backup': true,
      'verde_os_finance_transactions': true,
      'verde_os_team_attendance': true,
      'verde_os_team_employees': true,
      'verde_os_crm_leads': true,
      'verde_session': true,
      'verde_deleted_ids': true
    };

    registerMcListener(window, 'storage', function (e) {
      if (!e || !e.key || RELEVANT_KEYS[e.key]) {
        debouncedRefresh(250);
      }
    });

    if (window.VerdeState && typeof window.VerdeState.subscribe === 'function') {
      window.VerdeState.subscribe('*', function () { debouncedRefresh(200); });
    }

    // Direct event subscriptions for cross-tab and cross-module sync
    registerMcListener(window, 'verde:tasks-updated', function () {
      debouncedRefresh(100);
    });
    registerMcListener(window, 'verde:attendance-updated', function () {
      debouncedRefresh(100);
    });
    registerMcListener(window, 'verde:projects-updated', function () {
      debouncedRefresh(100);
    });
    registerMcListener(window, 'verde:team-updated', function () {
      debouncedRefresh(100);
    });
    registerMcListener(window, 'verde:employees-updated', function () {
      debouncedRefresh(100);
    });
    registerMcListener(window, 'verde:supabase-ready', function () {
      debouncedRefresh(100);
    });
    registerMcListener(window, 'verde:payments-updated', function () {
      syncDashboardWithFinance();
    });
    registerMcListener(window, 'verde:invoices-updated', function () {
      syncDashboardWithFinance();
    });
    registerMcListener(window, 'verde:finance-updated', function () {
      syncDashboardWithFinance();
    });
    registerMcListener(window, 'verde:data-synced', function (ev) {
      if (ev && ev.detail && (ev.detail.table === 'finance_payments' || ev.detail.table === 'finance_invoices')) {
        syncDashboardWithFinance();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();