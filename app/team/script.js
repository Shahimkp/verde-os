/* ==========================================================================
   VERDE OS — TEAM MANAGEMENT WORKSPACE CONTROLLER (SPEC 010)
   Employee Search, Department Filtering & Quick Actions
   ========================================================================== */

(function () {
  'use strict';

  let teamEmployees = [];
  let teamAttendance = [];
  let teamLeaves = [];
  let teamPayroll = [];

  function normalizePayrollRecord(p) {
    if (!p) return p;
    // For Co-Founders, standard payroll schedule is 30 days per month
    if (p.workingDays !== 30) {
      p.workingDays = 30;
      if (p.base || p.basic) {
        p.dailyRate = Math.round((p.base || p.basic) / 30);
        p.hourlyRate = Math.round(p.dailyRate / 8);
        const absentDec = Math.round((p.absentDays || 0) * p.dailyRate);
        const wfhDec = Math.round((p.wfhDays || 0) * (p.dailyRate * 0.5));
        const lateDec = Math.round((p.lateHours || 0) * p.hourlyRate);
        p.absentDeduction = absentDec;
        p.wfhDeduction = wfhDec;
        p.lateDeduction = lateDec;
        p.deductions = absentDec + wfhDec + lateDec;
        p.net = Math.max(0, Math.round((p.base || p.basic) - p.deductions));
      }
    }
    return p;
  }

  function loadPayrollData() {
    const stored = localStorage.getItem('verde_os_team_payroll');
    if (stored) {
      try {
        teamPayroll = JSON.parse(stored);
      } catch (e) {
        teamPayroll = [];
      }
      let changed = false;
      if (Array.isArray(teamPayroll)) {
        teamPayroll.forEach(p => {
          if (p && p.workingDays !== 30) {
            normalizePayrollRecord(p);
            changed = true;
          }
        });
      }
      if (changed) savePayrollData();
    } else {
      teamPayroll = [];
      savePayrollData();
    }
  }

  function savePayrollData() {
    localStorage.setItem('verde_os_team_payroll', JSON.stringify(teamPayroll));
    if (typeof window.verdeSupabaseUpsert === 'function') {
      window.verdeSupabaseUpsert('finance_payroll', teamPayroll).catch(err => {
        console.warn('[VERDE OS] Error saving payroll to Supabase:', err);
      });
    }
    if (window.verdeFirestore) {
      teamPayroll.forEach(p => {
        if (p && p.id) {
          window.verdeFirestore.collection('finance_payroll').doc(p.id).set(p).catch(err => {
            console.warn('[VERDE OS] Error saving payroll to Firestore:', err);
          });
        }
      });
    }
  }

  function loadLeaveData() {
    const stored = localStorage.getItem('verde_os_team_leaves');
    if (stored) {
      try {
        teamLeaves = JSON.parse(stored);
      } catch (e) {
        teamLeaves = [];
      }
    } else {
      teamLeaves = [];
      saveLeaveData();
    }
  }

  function saveLeaveData() {
    localStorage.setItem('verde_os_team_leaves', JSON.stringify(teamLeaves));
    if (window.verdeFirestore) {
      teamLeaves.forEach(l => {
        if (l && l.id) {
          window.verdeFirestore.collection('team_leaves').doc(l.id).set(l).catch(err => {
            console.warn('[VERDE OS] Error saving leave to Firestore:', err);
          });
        }
      });
    }
    if (typeof updateDashboardKPIs === 'function') {
      updateDashboardKPIs();
    }
    if (typeof renderLeaveKPIs === 'function') {
      renderLeaveKPIs();
    }
  }

  function loadTeamData() {
    const stored = localStorage.getItem('verde_os_team_employees');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        teamEmployees = (Array.isArray(parsed) && parsed.length > 0) ? parsed : [{ id: 'EMP-001', name: 'Shahim KP', role: 'Managing Director', department: 'Executive', initials: 'SK', avatarBg: 'var(--primary)', status: 'Online', workload: '0%', email: 'shahim091@gmail.com' }];
      } catch (e) {
        teamEmployees = [{ id: 'EMP-001', name: 'Shahim KP', role: 'Managing Director', department: 'Executive', initials: 'SK', avatarBg: 'var(--primary)', status: 'Online', workload: '0%', email: 'shahim091@gmail.com' }];
      }
    } else {
      teamEmployees = window.VerdeMockData && window.VerdeMockData.employees && window.VerdeMockData.employees.length > 0 ? [...window.VerdeMockData.employees] : [{ id: 'EMP-001', name: 'Shahim KP', role: 'Managing Director', department: 'Executive', initials: 'SK', avatarBg: 'var(--primary)', status: 'Online', workload: '0%', email: 'shahim091@gmail.com' }];
    }

    // Seamlessly merge members from Employee Workspaces (settings/emp_workspaces)
    const wsStored = localStorage.getItem('verde_emp_workspaces');
    if (wsStored) {
      try {
        const wsList = JSON.parse(wsStored);
        if (Array.isArray(wsList)) {
          let updated = false;
          wsList.forEach(w => {
            if (!w) return;
            const wId = w.employeeId || w.id;
            const wEmail = (w.userId || w.email || '').toLowerCase().trim();
            const wName = (w.employeeName || w.name || '').replace(' Workspace', '').trim();
            if (!wName) return;

            let deletedIds = [];
            try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
            if (wId && Array.isArray(deletedIds) && deletedIds.includes(wId)) return;

            const existing = teamEmployees.find(e => {
              if (wId && e.id === wId) return true;
              if (wEmail && e.email && e.email.toLowerCase().trim() === wEmail) return true;
              if (e.name && e.name.toLowerCase().trim() === wName.toLowerCase()) return true;
              return false;
            });

            if (existing) {
              if (!existing.department && w.department) existing.department = w.department;
              if ((!existing.role || existing.role === 'Member' || existing.role === 'Employee') && w.role) existing.role = w.role;
              if (!existing.email && wEmail) existing.email = wEmail;
            } else {
              const fn = wName.split(' ')[0] || '';
              const ln = wName.split(' ').slice(1).join(' ') || '';
              const initials = (fn.substring(0, 1) + ln.substring(0, 1)).toUpperCase() || wName.substring(0, 2).toUpperCase();
              teamEmployees.push({
                id: wId || ('EMP-' + Math.floor(1000 + Math.random() * 9000)),
                name: wName,
                role: w.role || 'Member',
                department: w.department || 'General',
                initials: initials,
                avatarBg: 'var(--primary)',
                status: (w.status && w.status.toLowerCase() === 'active') ? 'Active' : (w.status || 'Active'),
                workload: '0%',
                email: wEmail
              });
              updated = true;
            }
          });
          if (updated) {
            saveTeamData();
          }
        }
      } catch (e) {
        console.warn('[VERDE OS] Error merging workspace members into team:', e);
      }
    }

    const foundationalEmps = [
      { id: 'EMP-001', name: 'Shahim KP', role: 'Managing Director', department: 'Executive', initials: 'SK', avatarBg: 'var(--primary)', status: 'Online', workload: '0%', email: 'shahim091@gmail.com' },
      { id: 'EMP-002', name: 'Rahan Kv', role: 'Co-Founder', department: 'Marketing', initials: 'RK', avatarBg: 'var(--primary)', status: 'Active', workload: '0%', email: 'muhammedrahankv@gmail.com' },
      { id: 'EMP-003', name: 'Midhul Binsal', role: 'Co-Founder', department: 'Engineering', initials: 'MB', avatarBg: 'var(--primary)', status: 'Active', workload: '0%', email: 'midhul2430@gmail.com' }
    ];
    let deletedEmpIds = [];
    try { deletedEmpIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
    foundationalEmps.forEach(fe => {
      if (Array.isArray(deletedEmpIds) && deletedEmpIds.includes(fe.id)) return;
      if (!teamEmployees.some(e => e.id === fe.id || (e.email && e.email.toLowerCase() === fe.email.toLowerCase()))) {
        teamEmployees.push(fe);
      }
    });

    localStorage.setItem('verde_os_team_employees', JSON.stringify(teamEmployees));
  }

  function loadAttendanceData() {
    const stored = localStorage.getItem('verde_os_team_attendance');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        const unique = {};
        parsed.forEach(record => {
          if (record && record.empId && record.date) {
            unique[record.empId + '|' + record.date] = record;
          }
        });
        teamAttendance = Object.values(unique);
      } catch (e) {
        teamAttendance = [];
      }
    } else {
      teamAttendance = [];
    }

    // Foundational historical and current live attendance for team members
    const foundationalAttendance = [
      // 2026-11-21 (Today - verified live records)
      { id: 'ATT-1795237533113', empId: 'EMP-001', date: '2026-11-21', checkIn: '10:35 AM', checkOut: '--', hours: '--', status: 'Remote' },
      { id: 'ATT-1795200650832', empId: 'EMP-002', date: '2026-11-21', checkIn: '12:20 AM', checkOut: '--', hours: '--', status: 'Remote' },
      // 2026-10-06 (Verified live records from Supabase)
      { id: 'ATT-1791261401513', empId: 'EMP-002', date: '2026-10-06', checkIn: '10:06 AM', checkOut: '--', hours: '--', status: 'Present' },
      { id: 'ATT-1791261223941', empId: 'EMP-001', date: '2026-10-06', checkIn: '10:03 AM', checkOut: '--', hours: '--', status: 'Present' },
      { id: 'ATT-1791257934633', empId: 'EMP-003', date: '2026-10-06', checkIn: '9:08 AM', checkOut: '--', hours: '--', status: 'Remote' },
      // 2026-10-05 (Yesterday - completed)
      { id: 'ATT-1791176400001', empId: 'EMP-001', date: '2026-10-05', checkIn: '9:00 AM', checkOut: '5:00 PM', hours: '8h 0m', status: 'Present' },
      { id: 'ATT-1791183420002', empId: 'EMP-002', date: '2026-10-05', checkIn: '10:57 AM', checkOut: '5:00 PM', hours: '6h 3m', status: 'Present' },
      { id: 'ATT-1791176400003', empId: 'EMP-003', date: '2026-10-05', checkIn: '--', checkOut: '--', hours: '0h 0m', status: 'Absent' },
      // 2026-10-04 (Completed)
      { id: 'ATT-1791090660001', empId: 'EMP-001', date: '2026-10-04', checkIn: '9:51 AM', checkOut: '5:00 PM', hours: '7h 9m', status: 'Remote' },
      { id: 'ATT-1791087600002', empId: 'EMP-002', date: '2026-10-04', checkIn: '9:00 AM', checkOut: '5:00 PM', hours: '8h 0m', status: 'Remote' },
      { id: 'ATT-1791087600003', empId: 'EMP-003', date: '2026-10-04', checkIn: '9:00 AM', checkOut: '5:00 PM', hours: '8h 0m', status: 'Remote' },
      // 2026-10-03 (Completed)
      { id: 'ATT-1791002519110', empId: 'EMP-001', date: '2026-10-03', checkIn: '9:30 AM', checkOut: '5:00 PM', hours: '7h 30m', status: 'Present' },
      { id: 'ATT-1791007359636', empId: 'EMP-002', date: '2026-10-03', checkIn: '11:32 AM', checkOut: '5:00 PM', hours: '5h 28m', status: 'Present' },
      { id: 'ATT-1791007465803', empId: 'EMP-003', date: '2026-10-03', checkIn: '11:34 AM', checkOut: '6:00 PM', hours: '6h 26m', status: 'Remote' },
      // 2026-10-02 (Completed)
      { id: 'ATT-1790941126060', empId: 'EMP-001', date: '2026-10-02', checkIn: '3:00 PM', checkOut: '10:00 PM', hours: '7h 0m', status: 'Present' },
      { id: 'ATT-1790941157723', empId: 'EMP-002', date: '2026-10-02', checkIn: '2:00 PM', checkOut: '10:00 PM', hours: '8h 0m', status: 'Present' },
      { id: 'ATT-1790941167760', empId: 'EMP-003', date: '2026-10-02', checkIn: '--', checkOut: '--', hours: '0h 0m', status: 'Absent' },
      // 2026-10-01 (Completed)
      { id: 'ATT-1790941021860', empId: 'EMP-001', date: '2026-10-01', checkIn: '9:01 AM', checkOut: '8:10 PM', hours: '11h 9m', status: 'Present' },
      { id: 'ATT-1790941038269', empId: 'EMP-002', date: '2026-10-01', checkIn: '9:00 AM', checkOut: '8:10 PM', hours: '11h 10m', status: 'Present' },
      { id: 'ATT-1790941091652', empId: 'EMP-003', date: '2026-10-01', checkIn: '9:00 AM', checkOut: '5:00 PM', hours: '8h 0m', status: 'Remote' }
    ];

    foundationalAttendance.forEach(fa => {
      const existing = teamAttendance.find(r => r.empId === fa.empId && r.date === fa.date);
      if (!existing) {
        teamAttendance.push(fa);
      } else if (fa.date === '2026-10-06') {
        if (existing.checkIn === '9:00 AM' || existing.checkIn === '9:30 AM') {
          existing.checkIn = fa.checkIn;
          existing.status = fa.status;
          existing.id = fa.id;
        }
      }
    });

    if (typeof applyAutoCheckout === 'function') {
      applyAutoCheckout(teamAttendance, { silent: true });
    }
    localStorage.setItem('verde_os_team_attendance', JSON.stringify(teamAttendance));
  }

  function getPendingAttendanceQueue() {
    try {
      const raw = localStorage.getItem('verde_pending_attendance_records');
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

  function queuePendingAttendance(record) {
    if (!record || !record.id) return;
    try {
      const q = getPendingAttendanceQueue();
      const idx = q.findIndex(r => r.id === record.id);
      if (idx >= 0) q[idx] = record;
      else q.push(record);
      localStorage.setItem('verde_pending_attendance_records', JSON.stringify(q));
      updateAttendanceCloudStatus(false, 'Queued (' + q.length + ')');
    } catch (e) { }
  }

  function dequeuePendingAttendance(recordId) {
    try {
      let q = getPendingAttendanceQueue();
      q = q.filter(r => r.id !== recordId);
      localStorage.setItem('verde_pending_attendance_records', JSON.stringify(q));
      if (q.length === 0) updateAttendanceCloudStatus(true);
      else updateAttendanceCloudStatus(false, 'Queued (' + q.length + ')');
    } catch (e) { }
  }

  function flushPendingAttendance() {
    const q = getPendingAttendanceQueue();
    if (!q || q.length === 0) return;

    // 1. Primary: Flush to Supabase (reliable, zero quota cap)
    if (typeof window.verdeSupabaseUpsert === 'function') {
      window.verdeSupabaseUpsert('team_attendance', q).then(function (res) {
        if (!res || !res.error) {
          q.forEach(function (rec) { if (rec && rec.id) dequeuePendingAttendance(rec.id); });
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Supabase pending attendance flush warning:', err);
      });
    } else if (window.verdeSupabase) {
      window.verdeSupabase.from('team_attendance').upsert(q, { onConflict: 'id' }).then(function (res) {
        if (!res || !res.error) {
          q.forEach(function (rec) { if (rec && rec.id) dequeuePendingAttendance(rec.id); });
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Supabase pending attendance flush warning:', err);
      });
    }

    // 2. Secondary: Attempt Firestore only if quota not exceeded
    if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
      q.forEach(function (rec) {
        if (!rec || !rec.id) return;
        window.verdeFirestore.collection('team_attendance').doc(rec.id).set(rec).then(function () {
          dequeuePendingAttendance(rec.id);
        }).catch(function (err) {
          var isQuota = err && (err.code === 'resource-exhausted' || (err.message && err.message.includes('Quota exceeded')));
          if (isQuota) window.verdeFirestoreQuotaExceeded = true;
        });
      });
    }
  }

  function updateAttendanceCloudStatus(isSynced, extraMsg) {
    const el = document.getElementById('att-cloud-status');
    if (!el) return;
    if (isSynced) {
      el.className = 'badge badge-success';
      const label = extraMsg || (window.verdeSupabase ? 'Supabase Realtime' : 'Cloud Synced');
      el.innerHTML = '<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--success);margin-right:4px;"></span>' + label;
      el.title = 'Database synchronized with zero daily write limits.';
    } else {
      el.className = 'badge badge-warning';
      el.innerHTML = '<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--warning);margin-right:4px;"></span>' + (extraMsg || 'Local Only');
      el.title = 'Records saved locally on this machine.';
    }
  }

  function parseCheckInMinutes(timeStr) {
    if (!timeStr || timeStr === '--') return null;
    const match12 = String(timeStr).match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (match12) {
      let h = parseInt(match12[1], 10);
      const m = parseInt(match12[2], 10);
      const ampm = match12[3].toUpperCase();
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
      return h * 60 + m;
    }
    const match24 = String(timeStr).match(/^(\d{1,2}):(\d{2})/);
    if (match24) {
      return parseInt(match24[1], 10) * 60 + parseInt(match24[2], 10);
    }
    return null;
  }

  function calculateAttendanceDuration(inMinutes, outMinutes) {
    if (inMinutes === null || outMinutes === null) return '--';
    let diff = outMinutes - inMinutes;
    if (diff < 0) diff += 24 * 60;
    const h = Math.floor(diff / 60);
    const m = diff % 60;
    return `${h}h ${m}m`;
  }

  var isAutoCheckoutRunning = false;
  function applyAutoCheckout(records, options) {
    if (isAutoCheckoutRunning) return false;
    isAutoCheckoutRunning = true;
    try {
      options = options || {};
      if (!Array.isArray(records)) return false;
      const now = new Date();
      const todayStr = getLocalDateString(now);
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const CUTOFF_MINUTES = 18 * 60; // 6:00 PM (1080 minutes) - Office timings 10:00 AM – 6:00 PM
      const CUTOFF_TIME_STR = '6:00 PM';
      const AUTO_ABSENT_MORNING_MINS = 11 * 60; // 11:00 AM (1 hour after 10:00 AM start)

      let hasModified = false;
      const modifiedRecords = [];

      // 1. Auto checkout: Any checked-in member without a checkout is checked out at 5:00 PM
      records.forEach(function (r) {
        if (!r || !r.date || !r.checkIn || r.checkIn === '--') return;
        if (['Absent', 'Leave'].includes(r.status)) return;

        const hasNoCheckout = !r.checkOut || r.checkOut === '--';
        if (!hasNoCheckout) return;

        const inM = parseCheckInMinutes(r.checkIn);
        if (inM === null) return;

        const isPastDate = r.date < todayStr;
        const isTodayPastCutoff = (r.date === todayStr && currentMinutes >= CUTOFF_MINUTES);

        if ((isPastDate || isTodayPastCutoff) && inM < CUTOFF_MINUTES) {
          r.checkOut = CUTOFF_TIME_STR;
          r.hours = calculateAttendanceDuration(inM, CUTOFF_MINUTES);
          hasModified = true;
          modifiedRecords.push(r);
        }
      });

      // 2. Auto-Absent: If someone doesn't mark attendance within 1 hour of 10:00 AM (by 11:00 AM),
      // mark them Absent until they enter their attendance (or for any past recorded date).
      let empSourceList = (Array.isArray(teamEmployees) && teamEmployees.length > 0) ? teamEmployees.slice() : [];
      if (empSourceList.length === 0) {
        try {
          const rawEmps = localStorage.getItem('verde_os_team_employees');
          if (rawEmps) empSourceList = JSON.parse(rawEmps);
        } catch (e) { }
      }
      const foundationalEmps = [
        { id: 'EMP-001', name: 'Shahim KP' },
        { id: 'EMP-002', name: 'Rahan Kv' },
        { id: 'EMP-003', name: 'Midhul Binsal' }
      ];
      foundationalEmps.forEach(function (fe) {
        if (!empSourceList.some(function (e) { return e && e.id === fe.id; })) {
          empSourceList.push(fe);
        }
      });

      // Collect all past dates from existing records + yesterday
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const yesterdayStr = getLocalDateString(yesterday);

      const datesToCheck = new Set();
      records.forEach(function (r) {
        if (r && r.date && r.date < todayStr) {
          datesToCheck.add(r.date);
        }
      });
      datesToCheck.add(yesterdayStr);

      // If today is past 11:00 AM (1 hour after 10:00 AM start), also evaluate today
      if (currentMinutes >= AUTO_ABSENT_MORNING_MINS) {
        datesToCheck.add(todayStr);
      }

      datesToCheck.forEach(function (dStr) {
        empSourceList.forEach(function (emp) {
          if (!emp || !emp.id) return;
          var existing = records.find(function (r) {
            if (!r || r.date !== dStr) return false;
            return r.empId === emp.id || (r.employeeName && r.employeeName.toLowerCase().trim() === (emp.name || '').toLowerCase().trim());
          });

          if (!existing) {
            var newAbsent = {
              id: 'ATT-ABS-' + emp.id + '-' + dStr.replace(/-/g, ''),
              empId: emp.id,
              employeeName: emp.name || 'Member',
              date: dStr,
              checkIn: '--',
              checkOut: '--',
              hours: '0h 0m',
              status: 'Absent'
            };
            records.push(newAbsent);
            modifiedRecords.push(newAbsent);
            hasModified = true;
          } else if ((!existing.checkIn || existing.checkIn === '--') && existing.status !== 'Leave' && existing.status !== 'Absent') {
            existing.status = 'Absent';
            existing.checkIn = '--';
            existing.checkOut = '--';
            existing.hours = '0h 0m';
            modifiedRecords.push(existing);
            hasModified = true;
          }
        });
      });

      if (hasModified) {
        localStorage.setItem('verde_os_team_attendance', JSON.stringify(records));
        // Direct background sync to Supabase without re-triggering event recursion
        var payloadToSync = modifiedRecords.length === 1 ? modifiedRecords[0] : modifiedRecords;
        if (typeof window.verdeSupabaseUpsert === 'function' && payloadToSync) {
          window.verdeSupabaseUpsert('team_attendance', payloadToSync).catch(function () { });
        }
      }

      return hasModified;
    } finally {
      isAutoCheckoutRunning = false;
    }
  }
  window.verdeApplyAttendanceAutoCheckout = applyAutoCheckout;

  function saveAttendanceData(singleRecord) {
    localStorage.setItem('verde_os_team_attendance', JSON.stringify(teamAttendance));
    try {
      window.dispatchEvent(new CustomEvent('verde:attendance-updated', { detail: teamAttendance }));
    } catch (e) { }

    // Direct Supabase upsert (instant, zero write cap, auto-sanitized)
    var payloadToSync = singleRecord || teamAttendance;
    if (typeof window.verdeSupabaseUpsert === 'function' && payloadToSync) {
      window.verdeSupabaseUpsert('team_attendance', payloadToSync)
        .then(function (res) {
          if (res && res.error) console.warn('[VERDE OS] Supabase attendance upsert warning:', res.error);
          else updateAttendanceCloudStatus(true, 'Supabase Realtime');
        });
    } else if (window.verdeSupabase && payloadToSync) {
      var arr = Array.isArray(payloadToSync) ? payloadToSync : [payloadToSync];
      window.verdeSupabase
        .from('team_attendance')
        .upsert(arr, { onConflict: 'id' })
        .then(function (res) {
          if (res && res.error) console.warn('[VERDE OS] Supabase attendance upsert warning:', res.error);
          else updateAttendanceCloudStatus(true, 'Supabase Realtime');
        });
    }

    if (singleRecord && singleRecord.id && window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
      function writeToFirestore(attempts) {
        attempts = attempts || 0;
        if (window.verdeFirestore) {
          window.verdeFirestore.collection('team_attendance').doc(singleRecord.id).set(singleRecord).then(function () {
            dequeuePendingAttendance(singleRecord.id);
          }).catch(function (err) {
            console.warn('[VERDE OS] Error saving attendance to Firestore:', err);
            var isQuota = err && (err.code === 'resource-exhausted' || (err.message && err.message.includes('Quota exceeded')));
            if (isQuota) {
              window.verdeFirestoreQuotaExceeded = true;
              if (!window.verdeSupabase) updateAttendanceCloudStatus(false, 'Quota Paused (Local Safe)');
            } else {
              queuePendingAttendance(singleRecord);
            }
          });
        } else if (attempts < 5) {
          setTimeout(function () { writeToFirestore(attempts + 1); }, 300);
        } else {
          queuePendingAttendance(singleRecord);
        }
      }
      writeToFirestore();
    }
  }

  function applyRemoteAttendanceList(items) {
    if (!Array.isArray(items) || items.length === 0) return;
    const uniqueMap = {};
    items.forEach(function (r) {
      if (r && r.empId && r.date) {
        uniqueMap[r.empId + '|' + r.date] = r;
      } else if (r && r.id) {
        uniqueMap[r.id] = r;
      }
    });
    (teamAttendance || []).forEach(function (loc) {
      if (loc && loc.empId && loc.date) {
        var key = loc.empId + '|' + loc.date;
        if (!uniqueMap[key]) {
          uniqueMap[key] = loc;
        } else {
          var rem = uniqueMap[key];
          if ((!rem.checkIn || rem.checkIn === '--') && loc.checkIn && loc.checkIn !== '--') {
            uniqueMap[key] = Object.assign({}, rem, loc);
          } else if ((!rem.checkOut || rem.checkOut === '--') && loc.checkOut && loc.checkOut !== '--') {
            uniqueMap[key] = Object.assign({}, rem, loc);
          }
        }
      } else if (loc && loc.id && !uniqueMap[loc.id]) {
        uniqueMap[loc.id] = loc;
      }
    });

    teamAttendance = Object.values(uniqueMap);
    teamAttendance.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.checkIn || '').localeCompare(a.checkIn || ''));
    try {
      localStorage.setItem('verde_os_team_attendance', JSON.stringify(teamAttendance));
    } catch (storageErr) {
      console.warn('[VERDE OS] Storage quota handled in applyRemoteAttendanceList:', storageErr);
    }

    renderAttendanceTable();
    renderAttendanceKPIs();
    renderPerformanceOverview();
    updateAttendanceCloudStatus(true, 'Supabase Realtime');
    flushPendingAttendance();
  }

  window.syncAttendanceCloud = function () {
    updateAttendanceCloudStatus(false, 'Syncing...');
    if (window.VerdeToast) window.VerdeToast.info('Connecting to Supabase to sync attendance...');

    // 1. Flush offline queue first
    flushPendingAttendance();

    var sbConfig = window.VERDE_SUPABASE_CONFIG || {
      url: 'https://jsabkdspqhfuaievmwie.supabase.co',
      anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ'
    };

    function doRestFetch() {
      if (sbConfig && sbConfig.url && sbConfig.anonKey) {
        return fetch(sbConfig.url + '/rest/v1/team_attendance?select=*', {
          headers: {
            'apikey': sbConfig.anonKey,
            'Authorization': 'Bearer ' + sbConfig.anonKey
          }
        }).then(function (r) { return r.json(); }).then(function (data) {
          if (Array.isArray(data) && data.length > 0) {
            applyRemoteAttendanceList(data);
            if (window.VerdeToast) window.VerdeToast.success('Attendance synced successfully! (' + teamAttendance.length + ' records verified).');
            return true;
          }
          return false;
        });
      }
      return Promise.resolve(false);
    }

    // 2. Primary Realtime client sync
    if (window.verdeSupabase) {
      window.verdeSupabase
        .from('team_attendance')
        .select('*')
        .then(function (res) {
          if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
            applyRemoteAttendanceList(res.data);
            if (window.VerdeToast) window.VerdeToast.success('Attendance synced successfully! (' + teamAttendance.length + ' records verified).');
          } else {
            doRestFetch();
          }
        })
        .catch(function (err) {
          console.warn('[VERDE OS] Supabase client exception, trying direct REST:', err);
          doRestFetch().catch(function () {
            updateAttendanceCloudStatus(true, 'Supabase Realtime');
          });
        });
      return;
    }

    // 3. Direct REST sync fallback (zero external dependencies)
    doRestFetch().catch(function (err) {
      console.warn('[VERDE OS] REST sync error:', err);
      updateAttendanceCloudStatus(true, 'Supabase Realtime');
    });
  };

  window.quickMarkMemberAttendance = function (empId, status, customCheckIn) {
    status = status || 'Present';
    const today = getLocalDateString(new Date());
    const existing = teamAttendance.find(r => r.empId === empId && r.date === today);
    if (existing && existing.status !== 'Absent' && existing.checkIn && existing.checkIn !== '--') {
      if (window.VerdeToast) window.VerdeToast.info('Member already has an attendance record for today.');
      return;
    }

    // ── Office hours enforcement: 9:55 AM – 5:55 PM (Office hours 10:00 AM – 6:00 PM; Super Admin exempt) ──
    const sessionUserMark = window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function' ? window.VERDE_SESSION.getUser() : null;
    const markRole = String((sessionUserMark && sessionUserMark.role) || '').toLowerCase();
    const isSuperAdminMark = markRole === 'superadmin' || markRole === 'super admin' || markRole === 'managing director' || (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.isSuperAdmin === 'function' && window.VERDE_PERMISSIONS.isSuperAdmin());
    const now = new Date();
    const curMins = now.getHours() * 60 + now.getMinutes();
    const EARLIEST = 9 * 60 + 55;  // 9:55 AM
    const LATEST = 17 * 60 + 55;   // 5:55 PM
    if (!isSuperAdminMark) {
      if (curMins < EARLIEST) {
        if (window.VerdeToast) window.VerdeToast.warning('Attendance cannot be marked before 9:55 AM. Office hours: 10:00 AM – 6:00 PM.');
        return;
      }
      if (curMins > LATEST) {
        if (window.VerdeToast) window.VerdeToast.warning('Attendance cannot be marked after 5:55 PM. Office hours: 10:00 AM – 6:00 PM.');
        return;
      }
    }

    const emp = teamEmployees.find(e => e.id === empId);
    const empName = emp ? emp.name : empId;

    // If marked between 9:55 AM and 10:00 AM, record from 10:00 AM
    let liveTimeStr;
    if (!customCheckIn && curMins >= (9 * 60 + 55) && curMins < (10 * 60)) {
      liveTimeStr = '10:00 AM';
    } else {
      liveTimeStr = customCheckIn || formatAMPM(now);
    }

    const newRecord = {
      id: (existing && existing.id) ? existing.id : ('ATT-' + Date.now()),
      empId: empId,
      date: today,
      checkIn: liveTimeStr,
      checkOut: '--',
      hours: '--',
      status: status
    };
    teamAttendance.push(newRecord);
    saveAttendanceData(newRecord);

    const attDateInput = document.getElementById('attendance-date-filter');
    if (attDateInput) attDateInput.value = today;

    renderAttendanceTable();
    renderAttendanceKPIs();
    if (window.VerdeToast) window.VerdeToast.success('Attendance recorded for ' + empName + ' (' + liveTimeStr + ')');
  };

  window.openAttendanceImportExportModal = function () {
    const today = getLocalDateString(new Date());
    const todayRecords = teamAttendance.filter(r => r.date === today);
    let exportCode = '';
    try {
      exportCode = btoa(unescape(encodeURIComponent(JSON.stringify(todayRecords))));
    } catch (e) {
      exportCode = JSON.stringify(todayRecords);
    }

    const modalBody = `
      <div style="font-size:13px; color:var(--text-2); margin-bottom:16px;">
        Directly sync attendance records between team devices without waiting for cloud quota:
      </div>

      <div style="background:var(--bg-2); border:1px solid var(--border); border-radius:10px; padding:14px; margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <div style="font-size:11px; font-weight:700; color:var(--primary); text-transform:uppercase;">
            1. Share Your Device's Attendance (${today})
          </div>
          <span class="badge badge-success" style="font-size:10px;">${todayRecords.length} Today's Record(s)</span>
        </div>
        <div style="display:flex; gap:8px;">
          <input type="text" id="att-share-code-input" class="form-input" readonly value="${exportCode}" style="font-size:11px; font-family:monospace; background:var(--surface); flex:1;" />
          <button class="btn btn-primary btn-sm" onclick="navigator.clipboard.writeText(document.getElementById('att-share-code-input').value).then(() => window.VerdeToast && window.VerdeToast.success('Attendance code copied to clipboard!'));">Copy Code</button>
        </div>
      </div>

      <div style="background:var(--bg-2); border:1px solid var(--border); border-radius:10px; padding:14px;">
        <div style="font-size:11px; font-weight:700; color:var(--text-1); text-transform:uppercase; margin-bottom:8px;">
          2. Import Record from Teammate (Midhul / Member)
        </div>
        <textarea id="att-import-code-input" class="form-input" rows="3" placeholder="Paste the code sent by Midhul here..." style="font-size:11px; font-family:monospace; width:100%; box-sizing:border-box; margin-bottom:10px;"></textarea>
        <button class="btn btn-success btn-sm" id="btn-do-import-att" style="font-weight:700;">Import &amp; Merge Record</button>
      </div>
    `;

    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: 'Attendance Peer Share & Import',
        body: modalBody,
        confirmText: 'Done',
        cancelText: 'Close'
      });

      setTimeout(function () {
        const importBtn = document.getElementById('btn-do-import-att');
        if (importBtn) {
          importBtn.onclick = function () {
            const raw = (document.getElementById('att-import-code-input').value || '').trim();
            if (!raw) {
              if (window.VerdeToast) window.VerdeToast.error('Please paste an attendance code.');
              return;
            }
            try {
              let parsed;
              try {
                parsed = JSON.parse(decodeURIComponent(escape(atob(raw))));
              } catch (e1) {
                parsed = JSON.parse(raw);
              }
              const recs = Array.isArray(parsed) ? parsed : [parsed];
              let addedCount = 0;
              recs.forEach(function (r) {
                if (r && r.empId && r.date) {
                  const existingIdx = teamAttendance.findIndex(function (x) { return x.empId === r.empId && x.date === r.date; });
                  if (existingIdx >= 0) {
                    teamAttendance[existingIdx] = Object.assign({}, teamAttendance[existingIdx], r);
                  } else {
                    teamAttendance.push(r);
                  }
                  saveAttendanceData(r);
                  addedCount++;
                }
              });
              renderAttendanceTable();
              renderAttendanceKPIs();
              if (window.VerdeToast) window.VerdeToast.success('Successfully imported ' + addedCount + ' attendance record(s)!');
              const overlay = document.querySelector('.modal-overlay.active');
              if (overlay) { overlay.classList.remove('active'); setTimeout(function () { overlay.remove(); }, 200); }
            } catch (err) {
              if (window.VerdeToast) window.VerdeToast.error('Invalid attendance code format.');
            }
          };
        }
      }, 50);
    }
  };

  function saveTeamData() {
    localStorage.setItem('verde_os_team_employees', JSON.stringify(teamEmployees));
    if (window.verdeFirestore) {
      teamEmployees.forEach(e => {
        if (e && e.id) {
          window.verdeFirestore.collection('team_employees').doc(e.id).set(e).catch(err => {
            console.warn('[VERDE OS] Error saving employee to Firestore:', err);
          });
        }
      });
    }
  }

  function renderTeamDirectory() {
    const grid = document.querySelector('.team-dir-grid');
    if (!grid) return;

    grid.innerHTML = '';

    const emptyState = document.querySelector('.team-section .empty-state');
    if (!Array.isArray(teamEmployees) || teamEmployees.length === 0) {
      if (emptyState) emptyState.style.display = 'block';
      if (typeof updateDashboardKPIs === 'function') updateDashboardKPIs();
      return;
    }
    if (emptyState) emptyState.style.display = 'none';

    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const onLeaveEmpIds = new Set();
    if (typeof teamLeaves !== 'undefined' && Array.isArray(teamLeaves)) {
      teamLeaves.forEach(lv => {
        if (lv && lv.status === 'Approved' && lv.startDate <= today && lv.endDate >= today) {
          onLeaveEmpIds.add(lv.empId);
        }
      });
    }

    let allDirectoryTasks = [];
    try {
      const rawTasks = localStorage.getItem('verde_os_tasks');
      if (rawTasks) allDirectoryTasks = JSON.parse(rawTasks) || [];
    } catch (e) { }

    teamEmployees.forEach(emp => {
      if (!emp) return;
      const empName = emp.name || 'Unknown Member';
      const fn = empName.split(' ')[0] || '';
      const ln = empName.split(' ')[1] || '';
      const initials = (emp.initials || (fn.substring(0, 1) + ln.substring(0, 1)) || 'XX').toUpperCase();
      const statusVal = (emp.status || 'Active').trim();
      const isEmpOnLeave = onLeaveEmpIds.has(emp.id) || statusVal.toLowerCase() === 'on leave' || statusVal.toLowerCase() === 'leave';
      const isOnline = (window.VerdePresence && typeof window.VerdePresence.isUserOnline === 'function')
        ? window.VerdePresence.isUserOnline(emp.id)
        : (emp.id === resolveCurrentUserEmpId());

      const empTasks = allDirectoryTasks.filter(t => {
        if (!t || t.isDeleted || t.status === 'Archived') return false;
        const aId = String(t.assigneeId || '').trim().toLowerCase();
        const aName = String(t.assignee || t.assigneeName || '').trim().toLowerCase();
        const eId = String(emp.id || '').trim().toLowerCase();
        const eName = String(emp.name || '').trim().toLowerCase();
        const eEmail = String(emp.email || '').trim().toLowerCase();
        if (aId && aId !== 'unassigned' && (aId === eId || aId.replace(/\D/g, '') === eId.replace(/\D/g, ''))) return true;
        if (aName && aName !== 'unassigned' && (aName === eName || aName.includes(eName) || eName.includes(aName))) return true;
        if (t.assigneeEmail && t.assigneeEmail.toLowerCase() === eEmail) return true;
        return false;
      });
      const failedCount = empTasks.filter(t => t.status === 'Failed to Deliver').length;

      const card = document.createElement('div');
      card.className = 'team-dir-card';
      card.setAttribute('data-emp-id', emp.id);
      const empAvatarUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(emp) : '';
      const empAvatarHtml = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(empAvatarUrl, initials) : initials;
      card.innerHTML = `
          <div class="team-status-dot ${isEmpOnLeave ? 'status-busy' : (isOnline ? 'status-online' : 'status-offline')}" title="${isEmpOnLeave ? 'On Leave' : (isOnline ? 'Online now (active in app)' : 'Offline')}"></div>
          <div class="team-avatar-lg" style="background:${empAvatarUrl ? 'transparent' : (emp.avatarBg && !emp.avatarBg.includes('var(--primary)') ? emp.avatarBg + '20' : 'var(--primary-10)')}; color:${emp.avatarBg || 'var(--primary)'}; overflow:hidden;">${empAvatarHtml}</div>
          <div>
            <div class="team-dir-name">${empName}</div>
            <div class="team-dir-role">${emp.role || 'Member'}</div>
          </div>
          <div class="team-dir-dept">${emp.department || 'General'}</div>
          <div class="team-dir-workload">
            <div class="team-wl-label"><span>Current Workload</span> <span>${isEmpOnLeave ? 'On Leave' : (emp.workload || '0%')}</span></div>
            <div class="team-wl-bar">
              <div class="team-wl-fill" style="width: ${isEmpOnLeave ? '0%' : (emp.workload || '0%')}; background:${isEmpOnLeave ? 'var(--warning)' : 'var(--primary)'};"></div>
            </div>
            ${failedCount > 0 ? `
              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; font-size:11px; font-weight:700;">
                <span style="color:var(--text-3);">Deliveries</span>
                <span class="badge" style="background:rgba(239,68,68,0.12); color:var(--danger,#ef4444); border:1px solid rgba(239,68,68,0.25); padding:2px 8px; border-radius:6px;">${failedCount} Failed</span>
              </div>
            ` : ''}
          </div>
          <div style="display:flex; gap:8px;">
            <button class="btn btn-ghost btn-sm team-dir-action" style="border:1px solid var(--border); flex:1;" onclick="window.openEmployeeProfile && window.openEmployeeProfile('${emp.id}')">View Profile</button>
            <button class="btn btn-ghost btn-sm team-dir-action" style="border:1px solid var(--border); width: 36px; display:flex; justify-content:center; align-items:center;" onclick="window.openAddEmployeeModal && window.openAddEmployeeModal('${emp.id}')" title="Edit Member">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
            <button class="btn btn-ghost btn-sm team-dir-action" style="border:1px solid var(--danger-10); color:var(--danger); width: 36px; display:flex; justify-content:center; align-items:center;" onclick="window.deleteEmployee && window.deleteEmployee('${emp.id}')" title="Delete Member">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>
      `;
      grid.appendChild(card);
    });

    if (typeof updateDashboardKPIs === 'function') {
      updateDashboardKPIs();
    }
  }

  function updateDashboardKPIs() {
    const totalEl = document.getElementById('kpi-total-employees');
    const onlineEl = document.getElementById('kpi-online-now');
    const leaveEl = document.getElementById('kpi-on-leave');
    const prodEl = document.getElementById('kpi-avg-productivity');

    if (totalEl) totalEl.textContent = teamEmployees.length;

    // Realtime Live Online Now count from VerdePresence engine
    const onlineCount = (window.VerdePresence && typeof window.VerdePresence.getOnlineCount === 'function')
      ? window.VerdePresence.getOnlineCount()
      : 1;

    let leaveCount = 0;
    let totalProd = 0;
    let countProd = 0;

    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const onLeaveEmpIds = new Set();

    if (typeof teamLeaves !== 'undefined' && Array.isArray(teamLeaves)) {
      teamLeaves.forEach(lv => {
        if (lv && lv.status === 'Approved' && lv.startDate <= today && lv.endDate >= today) {
          onLeaveEmpIds.add(lv.empId);
        }
      });
    }

    teamEmployees.forEach(emp => {
      if (!emp) return;
      const status = (emp.status || 'Active').toLowerCase().trim();
      const isMemberOnLeave = onLeaveEmpIds.has(emp.id) || status === 'on leave' || status === 'leave';
      if (isMemberOnLeave) {
        leaveCount++;
      }

      if (emp.productivity !== undefined && emp.productivity !== null) {
        const val = parseInt(emp.productivity);
        if (!isNaN(val)) {
          totalProd += val;
          countProd++;
        }
      }
    });

    if (onlineEl) onlineEl.textContent = onlineCount;
    if (leaveEl) leaveEl.textContent = leaveCount;

    if (prodEl) {
      if (countProd > 0) {
        prodEl.textContent = Math.round(totalProd / countProd) + '%';
      } else {
        prodEl.textContent = '0%';
      }
    }

    renderPerformanceOverview();
  }

  function renderPerformanceOverview() {
    const prodEl = document.getElementById('perf-productivity');
    const tasksEl = document.getElementById('perf-tasks-completed');
    const hoursEl = document.getElementById('perf-hours-worked');
    const badgeEl = document.getElementById('perf-badge');

    if (!prodEl && !tasksEl && !hoursEl && !badgeEl) return;

    // 1. Tasks Completed & Total Tasks from verde_os_tasks
    let tasksCompleted = 0;
    let totalTasks = 0;
    let hasTasks = false;
    try {
      const rawTasks = localStorage.getItem('verde_os_tasks');
      if (rawTasks) {
        const tasks = JSON.parse(rawTasks) || [];
        if (Array.isArray(tasks) && tasks.length > 0) {
          hasTasks = true;
          const activeTasks = tasks.filter(t => !t.isDeleted && !t.isArchived && t.status !== 'Archived');
          totalTasks = activeTasks.length;
          tasksCompleted = activeTasks.filter(t => t.status === 'Completed' || t.status === 'Done').length;
          var tasksFailed = activeTasks.filter(t => t.status === 'Failed to Deliver').length;
        }
      }
    } catch (e) { }

    // If tasks not found in localStorage yet, query directly from Firestore
    if (!hasTasks && window.verdeFirestore) {
      window.verdeFirestore.collection('tasks').get().then(function (snapshot) {
        if (!snapshot.empty) {
          var items = [];
          snapshot.forEach(function (doc) {
            var d = doc.data();
            if (d) { d.id = d.id || doc.id; items.push(d); }
          });
          if (items.length > 0) {
            localStorage.setItem('verde_os_tasks', JSON.stringify(items));
            renderPerformanceOverview();
          }
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Error fetching tasks in renderPerformanceOverview:', err);
      });
    }

    // 2. Hours Worked across team from teamAttendance
    let totalMins = 0;
    try {
      (teamAttendance || []).forEach(r => {
        if (r && r.hours && r.hours !== '--') {
          const match = r.hours.match(/(\d+)h\s*(\d+)m/);
          if (match) {
            totalMins += parseInt(match[1]) * 60 + parseInt(match[2]);
          } else {
            const hMatch = r.hours.match(/(\d+)h/);
            if (hMatch) totalMins += parseInt(hMatch[1]) * 60;
          }
        } else if (r && r.checkIn && r.checkOut && r.checkIn !== '--' && r.checkOut !== '--') {
          try {
            const parseTime = (tStr) => {
              const m = tStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
              if (!m) return null;
              let h = parseInt(m[1]), min = parseInt(m[2]), ap = m[3].toUpperCase();
              if (ap === 'PM' && h < 12) h += 12;
              if (ap === 'AM' && h === 12) h = 0;
              return h * 60 + min;
            };
            const inM = parseTime(r.checkIn);
            const outM = parseTime(r.checkOut);
            if (inM !== null && outM !== null && outM >= inM) {
              totalMins += (outM - inM);
            }
          } catch (e) { }
        }
      });
    } catch (e) { }
    const totalHours = Math.round(totalMins / 60);

    // 3. Productivity Calculation
    let productivity = 0;
    if (totalTasks > 0) {
      const evaluated = tasksCompleted + (tasksFailed || 0);
      productivity = evaluated > 0 ? Math.round((tasksCompleted / evaluated) * 100) : (totalTasks > 0 ? Math.round((tasksCompleted / totalTasks) * 100) : 100);
    } else {
      // Calculate from attendance presence & on-time performance
      let attended = 0;
      let logs = 0;
      (teamAttendance || []).forEach(r => {
        if (r && r.status) {
          logs++;
          if (['Present', 'Remote', 'Half Day'].includes(r.status)) {
            attended += (r.status === 'Half Day' ? 0.5 : 1);
          }
        }
      });
      if (logs > 0) {
        productivity = Math.min(100, Math.round((attended / logs) * 100));
      } else {
        // Fallback to average employee productivity if available
        let totalEmpProd = 0, countEmpProd = 0;
        (teamEmployees || []).forEach(e => {
          if (e && e.productivity !== undefined && e.productivity !== null) {
            const p = parseInt(e.productivity);
            if (!isNaN(p)) {
              totalEmpProd += p;
              countEmpProd++;
            }
          }
        });
        productivity = countEmpProd > 0 ? Math.round(totalEmpProd / countEmpProd) : 0;
      }
    }

    // 4. Performance Badge
    let badgeText = 'Active';
    if ((tasksFailed || 0) > 0 && tasksCompleted === 0) badgeText = 'At Risk';
    else if ((tasksFailed || 0) > 2) badgeText = 'Needs Review';
    else if (productivity >= 85) badgeText = 'Elite';
    else if (productivity >= 70) badgeText = 'Optimal';
    else if (productivity >= 50) badgeText = 'Active';
    else if (productivity > 0) badgeText = 'Consistent';
    else badgeText = 'Active';

    if (prodEl) prodEl.textContent = productivity + '%';
    if (tasksEl) tasksEl.textContent = tasksCompleted;
    if (hoursEl) hoursEl.textContent = totalHours + 'h';
    if (badgeEl) badgeEl.textContent = badgeText;
    const failedEl = document.getElementById('perf-tasks-failed');
    if (failedEl) failedEl.textContent = (tasksFailed || 0);

    const avgProdEl = document.getElementById('kpi-avg-productivity');
    if (avgProdEl && (avgProdEl.textContent === '0%' || !avgProdEl.textContent || avgProdEl.textContent === '0')) {
      avgProdEl.textContent = productivity + '%';
    }
  }

  function updateDirectoryOnlineDots() {
    const cards = document.querySelectorAll('.team-dir-card');
    cards.forEach(card => {
      const empId = card.getAttribute('data-emp-id');
      if (!empId) return;
      const dot = card.querySelector('.team-status-dot');
      if (!dot || dot.classList.contains('status-busy')) return;
      const isOnline = (window.VerdePresence && typeof window.VerdePresence.isUserOnline === 'function')
        ? window.VerdePresence.isUserOnline(empId)
        : (empId === resolveCurrentUserEmpId());
      if (isOnline) {
        dot.className = 'team-status-dot status-online';
        dot.title = 'Online now (active in app)';
      } else {
        dot.className = 'team-status-dot status-offline';
        dot.title = 'Offline';
      }
    });
  }

  window.addEventListener('verde:presence-updated', function () {
    updateDashboardKPIs();
    updateDirectoryOnlineDots();
  });

  function getLocalDateString(d = new Date()) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function renderAttendanceKPIs() {
    const today = getLocalDateString();
    const todayMap = {};
    // Ensure active check-ins take precedence over absent records for today's KPIs
    const sortedToday = [...(teamAttendance || [])].sort((a, b) => {
      const aHasCheckIn = a && a.checkIn && a.checkIn !== '--';
      const bHasCheckIn = b && b.checkIn && b.checkIn !== '--';
      if (aHasCheckIn !== bHasCheckIn) return bHasCheckIn ? 1 : -1;
      return (b.id || '').localeCompare(a.id || '');
    });
    sortedToday.forEach(r => {
      if (r && r.date === today && r.empId) {
        if (!todayMap[r.empId]) todayMap[r.empId] = r;
      }
    });
    const todaysRecords = Object.values(todayMap);

    let present = 0, absent = 0, onLeave = 0;
    const treatRemoteAsAbsent = (window.VERDE_WIFI_ATTENDANCE && window.VERDE_WIFI_ATTENDANCE.getConfig)
      ? (window.VERDE_WIFI_ATTENDANCE.getConfig().treatRemoteAsAbsent !== false)
      : true;
    todaysRecords.forEach(r => {
      if (r.status === 'Present' || r.status === 'Half Day' || (!treatRemoteAsAbsent && r.status === 'Remote')) present++;
      if (r.status === 'Absent' || (treatRemoteAsAbsent && r.status === 'Remote')) absent++;
      if (r.status === 'Leave') onLeave++;
    });

    const elPresent = document.getElementById('kpi-present');
    const elAbsent = document.getElementById('kpi-absent');
    const elLeave = document.getElementById('kpi-leave');

    if (elPresent) elPresent.textContent = present;
    if (elAbsent) elAbsent.textContent = absent;
    if (elLeave) elLeave.textContent = onLeave;

    let totalMins = 0;
    let count = 0;
    teamAttendance.forEach(r => {
      if (r.hours && r.hours !== '0h 0m' && r.hours !== '--') {
        const parts = r.hours.split(' ');
        if (parts.length === 2) {
          const h = parseInt(parts[0]) || 0;
          const m = parseInt(parts[1]) || 0;
          totalMins += (h * 60 + m);
          count++;
        }
      }
    });
    const avgMins = count > 0 ? Math.floor(totalMins / count) : 0;
    const avgH = Math.floor(avgMins / 60);
    const avgM = avgMins % 60;
    const elAvgHours = document.getElementById('kpi-avg-hours');
    if (elAvgHours) elAvgHours.textContent = `${avgH}h ${avgM}m`;
  }


  // Attendance Period Roll-Down / Dropdown Helpers
  window.attCurrentPeriod = window.attCurrentPeriod || 'all';
  const PERIOD_SEQUENCE = ['today', 'week', 'month', 'all'];
  const PERIOD_LABELS = {
    today: 'Today',
    week: 'This Week',
    month: 'This Month',
    all: 'All Attendance',
    custom: 'Custom Date'
  };

  function getWeekRange() {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0: Sun, 1: Mon...
    const diffToMon = (dayOfWeek === 0 ? -6 : 1) - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diffToMon);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return {
      start: getLocalDateString(monday),
      end: getLocalDateString(sunday)
    };
  }

  function getMonthPrefix() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  window.setAttendancePeriodFilter = function (period, direction) {
    window.attCurrentPeriod = period || 'all';
    const dateFilterEl = document.getElementById('attendance-date-filter');
    const todayStr = getLocalDateString();

    if (window.attCurrentPeriod === 'today') {
      if (dateFilterEl) dateFilterEl.value = todayStr;
    } else if (window.attCurrentPeriod !== 'custom') {
      if (dateFilterEl) dateFilterEl.value = '';
    }

    // Update label text & vertical roll animation
    const labelEl = document.getElementById('att-period-label');
    if (labelEl) {
      labelEl.textContent = PERIOD_LABELS[window.attCurrentPeriod] || 'All Attendance';
      if (direction === 'down') {
        labelEl.classList.remove('rolling-down', 'rolling-up');
        void labelEl.offsetWidth;
        labelEl.classList.add('rolling-down');
      } else if (direction === 'up') {
        labelEl.classList.remove('rolling-down', 'rolling-up');
        void labelEl.offsetWidth;
        labelEl.classList.add('rolling-up');
      }
    }

    // Sync menu items active state
    document.querySelectorAll('.att-period-item').forEach(item => {
      const p = item.getAttribute('data-period');
      if (p === window.attCurrentPeriod) {
        item.classList.add('active');
        item.setAttribute('aria-selected', 'true');
      } else {
        item.classList.remove('active');
        item.setAttribute('aria-selected', 'false');
      }
    });

    if (typeof renderAttendanceTable === 'function') {
      renderAttendanceTable();
    }
  };

  window.handleAttendanceDateChange = function () {
    const dateFilterEl = document.getElementById('attendance-date-filter');
    const val = dateFilterEl ? dateFilterEl.value.trim() : '';
    const todayStr = getLocalDateString();

    if (!val) {
      window.setAttendancePeriodFilter('all');
    } else if (val === todayStr) {
      window.setAttendancePeriodFilter('today', 'down');
    } else {
      window.attCurrentPeriod = 'custom';
      const labelEl = document.getElementById('att-period-label');
      if (labelEl) labelEl.textContent = 'Custom Date';
      document.querySelectorAll('.att-period-item').forEach(item => {
        item.classList.remove('active');
        item.setAttribute('aria-selected', 'false');
      });
      renderAttendanceTable();
    }
  };

  function renderAttendanceTable() {
    const tbody = document.getElementById('attendance-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (typeof applyAutoCheckout === 'function') {
      applyAutoCheckout(teamAttendance);
    }

    const dateFilterEl = document.getElementById('attendance-date-filter');
    const searchFilterEl = document.getElementById('attendance-search-input');
    const clearBtn = document.getElementById('btn-att-clear-date');
    const allBtn = document.getElementById('btn-att-all');
    const todayBtn = document.getElementById('btn-att-today');

    const selectedDate = dateFilterEl ? dateFilterEl.value.trim() : '';
    const searchQuery = searchFilterEl ? searchFilterEl.value.trim().toLowerCase() : '';
    const todayStr = getLocalDateString();

    // Determine active period
    if (!window.attCurrentPeriod) {
      window.attCurrentPeriod = selectedDate ? (selectedDate === todayStr ? 'today' : 'custom') : 'all';
    } else if (selectedDate && selectedDate !== todayStr && window.attCurrentPeriod !== 'custom') {
      window.attCurrentPeriod = 'custom';
    }
    const currentPeriod = window.attCurrentPeriod;

    // Sync clear button & period dropdown
    const hasFilter = Boolean(selectedDate || (currentPeriod && currentPeriod !== 'all'));
    if (clearBtn) clearBtn.style.display = hasFilter ? 'flex' : 'none';

    const labelEl = document.getElementById('att-period-label');
    if (labelEl) {
      labelEl.textContent = PERIOD_LABELS[currentPeriod] || (selectedDate ? 'Custom Date' : 'All Attendance');
    }
    document.querySelectorAll('.att-period-item').forEach(item => {
      const p = item.getAttribute('data-period');
      if (p === currentPeriod) {
        item.classList.add('active');
        item.setAttribute('aria-selected', 'true');
      } else {
        item.classList.remove('active');
        item.setAttribute('aria-selected', 'false');
      }
    });

    // Deduplicate by empId + date, keeping real check-in over absent
    const recordMap = {};
    const sortedRaw = [...teamAttendance].sort((a, b) => {
      const aHasCheckIn = a && a.checkIn && a.checkIn !== '--';
      const bHasCheckIn = b && b.checkIn && b.checkIn !== '--';
      if (aHasCheckIn !== bHasCheckIn) return bHasCheckIn ? 1 : -1;
      return (b.id || '').localeCompare(a.id || '');
    });
    sortedRaw.forEach(r => {
      if (r && r.empId && r.date) {
        if (teamEmployees.length > 0 && !teamEmployees.some(e => e && e.id === r.empId)) return;
        const key = r.empId + '|' + r.date;
        if (!recordMap[key]) {
          recordMap[key] = r;
        } else {
          const existing = recordMap[key];
          if ((!existing.checkIn || existing.checkIn === '--') && r.checkIn && r.checkIn !== '--') {
            recordMap[key] = r;
          }
        }
      }
    });
    let records = Object.values(recordMap);

    // Filter by period or calendar date
    if (currentPeriod === 'today') {
      records = records.filter(r => r.date === todayStr);
    } else if (currentPeriod === 'week') {
      const weekRange = getWeekRange();
      records = records.filter(r => r.date && r.date >= weekRange.start && r.date <= weekRange.end);
    } else if (currentPeriod === 'month') {
      const monthPrefix = getMonthPrefix();
      records = records.filter(r => r.date && r.date.startsWith(monthPrefix));
    } else if (selectedDate) {
      records = records.filter(r => r.date === selectedDate);
    }

    // Filter by member search
    if (searchQuery) {
      records = records.filter(record => {
        const emp = teamEmployees.find(e => e.id === record.empId);
        const name = emp ? emp.name.toLowerCase() : '';
        const id = String(record.empId || '').toLowerCase();
        const dept = emp && emp.department ? emp.department.toLowerCase() : '';
        return name.includes(searchQuery) || id.includes(searchQuery) || dept.includes(searchQuery);
      });
    }

    if (records.length === 0) {
      const isFiltered = Boolean(selectedDate || searchQuery);
      let msg = 'No attendance records found';
      let subMsg = 'No attendance logs have been recorded yet.';
      if (selectedDate && searchQuery) {
        subMsg = `No records matching "${searchQuery}" on ${selectedDate}.`;
      } else if (currentPeriod === 'today' || selectedDate === todayStr) {
        subMsg = `No attendance records recorded for today (${todayStr}).`;
      } else if (currentPeriod === 'week') {
        const weekRange = getWeekRange();
        subMsg = `No attendance records recorded for this week (${weekRange.start} to ${weekRange.end}).`;
      } else if (currentPeriod === 'month') {
        const now = new Date();
        const monthName = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
        subMsg = `No attendance records recorded for this month (${monthName}).`;
      } else if (selectedDate) {
        subMsg = `No attendance records recorded for ${selectedDate}.`;
      } else if (searchQuery) {
        subMsg = `No members found matching "${searchQuery}".`;
      }

      tbody.innerHTML = `
        <tr>
          <td colspan="9" style="text-align:center; padding:48px 16px; color:var(--text-3);">
            <div style="font-weight:700; font-size:14px; color:var(--text-2); margin-bottom:6px;">${msg}</div>
            <div style="font-size:12px; margin-bottom:16px;">${subMsg}</div>
            ${isFiltered ? `
              <div style="display:flex; justify-content:center; gap:8px;">
                ${selectedDate ? `<button type="button" class="btn btn-ghost btn-sm" onclick="window.clearAttendanceDateFilter && window.clearAttendanceDateFilter()" style="border:1px solid var(--border); font-size:12px;">Clear Date Filter</button>` : ''}
                <button type="button" class="btn btn-primary btn-sm" onclick="window.openMarkAttendanceModal && window.openMarkAttendanceModal()" style="font-size:12px;">Mark Attendance</button>
              </div>
            ` : `
              <button type="button" class="btn btn-primary btn-sm" onclick="window.openMarkAttendanceModal && window.openMarkAttendanceModal()" style="font-size:12px;">Mark First Attendance</button>
            `}
          </td>
        </tr>
      `;
      return;
    }

    // Sort: newest date first, then newest check-in
    const sorted = records.sort((a, b) => {
      const dateA = a.date || '';
      const dateB = b.date || '';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return (b.id || '').localeCompare(a.id || '');
    });

    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');

    const formatDateWithDay = (dateStr) => {
      if (!dateStr) return '--';
      const parts = String(dateStr).split('-');
      if (parts.length !== 3) return dateStr;
      const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      if (isNaN(dObj.getTime())) return dateStr;
      const dayName = dObj.toLocaleDateString('en-US', { weekday: 'short' });
      return `${dateStr} <span style="color:var(--text-3); font-weight:500; font-size:12px;">(${dayName})</span>`;
    };

    sorted.forEach(record => {
      const emp = teamEmployees.find(e => e.id === record.empId) || { name: 'Unknown', id: record.empId, department: 'N/A', initials: 'XX', avatarBg: 'var(--text-3)' };
      const treatRemoteAsAbsent = (window.VERDE_WIFI_ATTENDANCE && window.VERDE_WIFI_ATTENDANCE.getConfig)
        ? (window.VERDE_WIFI_ATTENDANCE.getConfig().treatRemoteAsAbsent !== false)
        : true;
      const statusColor = (record.status === 'Present' || (!treatRemoteAsAbsent && record.status === 'Remote')) ? 'success' : record.status === 'Leave' || record.status === 'Half Day' ? 'warning' : 'danger';
      const statusLabel = (treatRemoteAsAbsent && record.status === 'Remote') ? 'Absent' : record.status;

      const isToday = record.date === todayStr;
      const isAbsentOrLeave = record.status === 'Absent' || record.status === 'Leave';
      const dispCheckIn = isAbsentOrLeave ? '--' : (record.checkIn || '--');
      const dispCheckOut = isAbsentOrLeave ? '--' : (record.checkOut || '--');
      const dispHours = isAbsentOrLeave ? '0h 0m' : (record.hours && record.hours !== '--' ? record.hours : '0h 0m');
      const isCheckedInOnly = !isAbsentOrLeave && dispCheckIn !== '--' && dispCheckOut === '--';
      const attAvUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(emp) : '';
      const attAvHtml = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(attAvUrl, emp.initials || 'XX') : (emp.initials || 'XX');

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td style="white-space: nowrap;">
          <div style="display:flex; align-items:center; gap:12px; white-space: nowrap;">
            <div class="team-avatar-lg" style="width:32px; height:32px; font-size:11px; border-radius:50%; overflow:hidden; background:${attAvUrl ? 'transparent' : (emp.avatarBg || 'var(--primary)') + '-10'}; color:${emp.avatarBg || 'var(--primary)'};">${attAvHtml}</div>
            <div style="white-space: nowrap;">
              <span style="font-weight:700;">${emp.name}</span>
              ${isToday ? `<span style="font-size:10px; margin-left:6px; padding:1px 6px; border-radius:10px; background:rgba(0,0,138,0.08); color:var(--primary); font-weight:700;">Today</span>` : ''}
            </div>
          </div>
        </td>
        <td style="color:var(--text-2); font-size:13px; white-space: nowrap;">${emp.id}</td>
        <td style="color:var(--text-2); font-size:13px; white-space: nowrap;">${emp.department || 'N/A'}</td>
        <td style="color:var(--text-1); font-size:13px; font-weight:600; white-space: nowrap;">${formatDateWithDay(record.date)}</td>
        <td style="color:var(--text-1); font-size:13px; font-weight:600; white-space: nowrap;">
          ${dispCheckIn}
          ${dispCheckIn !== '--' ? `<span title="Verified live timestamp locked" style="font-size:10px; color:var(--success); margin-left:4px;">●</span>` : ''}
        </td>
        <td style="color:var(--text-2); font-size:13px; white-space: nowrap;">
          ${dispCheckOut}
        </td>
        <td style="color:var(--text-1); font-size:13px; font-weight:700; white-space: nowrap;">
          ${isCheckedInOnly ? `<span style="font-size:11px; color:var(--primary); font-weight:700; background:rgba(0,0,138,0.08); padding:2px 8px; border-radius:12px;">In Progress</span>` : dispHours}
        </td>
        <td style="white-space: nowrap;">
          <span class="badge badge-${statusColor}">${statusLabel}</span>
          ${record.status === 'Present' ? `
            <span style="font-size:10px; font-weight:700; color:var(--primary); background:rgba(16,185,129,0.1); border:1px solid rgba(16,185,129,0.2); padding:2px 6px; border-radius:10px; margin-left:4px; display:inline-flex; align-items:center; gap:3px;" title="Connected to Office">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M12 20h.01"/></svg> Office
            </span>
          ` : record.status === 'Remote' ? `
            <span style="font-size:10px; font-weight:700; color:#818cf8; background:rgba(99,102,241,0.1); border:1px solid rgba(99,102,241,0.2); padding:2px 6px; border-radius:10px; margin-left:4px; display:inline-flex; align-items:center; gap:3px;" title="Connected Remotely (Work from Home)">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg> Remote
            </span>
          ` : ''}
          ${(() => {
          if (!window.VERDE_ONSITE) return '';
          const dayOnsite = window.VERDE_ONSITE.getForDate(record.date).find(o => String(o.empId || '').toUpperCase() === String(record.empId || '').toUpperCase());
          if (!dayOnsite) return '';
          const rangeStr = `${window.VERDE_ONSITE.formatTime12(dayOnsite.startTime)} – ${window.VERDE_ONSITE.formatTime12(dayOnsite.endTime)}`;
          return `<span title="Onsite Work: ${rangeStr}${dayOnsite.location ? ' (' + dayOnsite.location + ')' : ''}" style="font-size:10px; font-weight:700; color:#0369a1; background:#e0f2fe; border:1px solid #bae6fd; padding:2px 6px; border-radius:10px; margin-left:4px; display:inline-flex; align-items:center; gap:3px;">Onsite</span>`;
        })()}
          ${record.checkedOutVia === 'inactivity_auto_checkout' ? `<span title="Auto-checked out because ERP was closed with no engagement" style="font-size:10px; font-weight:700; color:#b45309; background:#fef3c7; border:1px solid #fde68a; padding:2px 6px; border-radius:10px; margin-left:4px;">Auto-out</span>` : ''}
        </td>
        <td style="text-align: right; white-space: nowrap;">
          ${isAdmin ? `
          ${isCheckedInOnly ? `<button class="btn btn-sm btn-primary" style="margin-right:4px;" onclick="window.quickCheckOutAttendance && window.quickCheckOutAttendance('${record.id}')" title="Check out now">Check Out</button>` : ''}
          <button class="btn btn-sm btn-ghost" style="margin-right:4px;" onclick="window.openMarkAttendanceModal('${record.id}')">Edit</button>
          <button class="btn btn-sm btn-ghost" style="color:var(--danger);" onclick="window.deleteAttendanceRecord('${record.id}')">Delete</button>
          ` : (isCheckedInOnly && (record.empId === resolveCurrentUserEmpId() || !resolveCurrentUserEmpId()) && isToday ? `
          <button class="btn btn-sm btn-primary" onclick="window.quickCheckOutAttendance && window.quickCheckOutAttendance('${record.id}')">Check Out</button>
          ` : '')}
        </td>
      `;
      tbody.appendChild(tr);
    });
  }
  window.renderAttendanceTable = renderAttendanceTable;
  window.renderAttendanceKPIs = renderAttendanceKPIs;

  function renderLeaveTable() {
    const tbody = document.getElementById('leave-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
    const myEmpId = window.resolveCurrentUserEmpId ? window.resolveCurrentUserEmpId() : (window.VERDE_SESSION ? window.VERDE_SESSION.getUser().id : null);

    let filteredLeaves = isAdmin ? teamLeaves : teamLeaves.filter(r => r.empId === myEmpId);

    if (filteredLeaves.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:32px; color:var(--text-3);">No leave requests found</td></tr>`;
      return;
    }

    const sorted = [...filteredLeaves].reverse();

    sorted.forEach(record => {
      const emp = teamEmployees.find(e => e.id === record.empId) || { name: 'Unknown', id: record.empId, department: 'N/A', initials: 'XX', avatarBg: 'var(--text-3)' };
      const statusColor = record.status === 'Approved' ? 'success' : record.status === 'Pending' ? 'warning' : record.status === 'Cancelled' ? 'text-3' : 'danger';
      const lvAvUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(emp) : '';
      const lvAvHtml = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(lvAvUrl, emp.initials || 'XX') : (emp.initials || 'XX');

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="team-avatar-lg" style="width:32px; height:32px; font-size:11px; border-radius:50%; overflow:hidden; background:${lvAvUrl ? 'transparent' : (emp.avatarBg || 'var(--primary)') + '-10'}; color:${emp.avatarBg || 'var(--primary)'};">${lvAvHtml}</div>
            <span style="font-weight:700;">${emp.name}</span>
          </div>
        </td>
        <td style="color:var(--text-2); font-size:13px;">${emp.id}</td>
        <td style="color:var(--text-2); font-size:13px;">${emp.department || 'N/A'}</td>
        <td style="color:var(--text-2); font-size:13px;">${record.type}</td>
        <td style="color:var(--text-2); font-size:13px;">${record.startDate}</td>
        <td style="color:var(--text-2); font-size:13px;">${record.endDate}</td>
        <td style="font-weight:700;">${record.days}</td>
        <td style="color:var(--text-2); font-size:13px;">${record.reason || '--'}</td>
        <td><span class="badge badge-${statusColor}" style="${record.status === 'Cancelled' ? 'background:var(--bg-2); color:var(--text-2);' : ''}">${record.status}</span></td>
        <td style="text-align: right;">
          ${isAdmin ? `
            ${record.status === 'Pending' ? `
              <button class="btn btn-sm btn-ghost" style="color:var(--success); margin-right:4px;" onclick="window.approveLeave('${record.id}')">Approve</button>
              <button class="btn btn-sm btn-ghost" style="color:var(--danger); margin-right:4px;" onclick="window.rejectLeave('${record.id}')">Reject</button>
            ` : record.status === 'Approved' ? `
              <button class="btn btn-sm btn-ghost" style="color:var(--warning); margin-right:4px;" onclick="window.cancelLeave('${record.id}')">Cancel</button>
            ` : ''}
            <button class="btn btn-sm btn-ghost" style="margin-right:4px;" onclick="window.openLeaveModal('${record.id}')">Edit</button>
            <button class="btn btn-sm btn-ghost" style="color:var(--danger);" onclick="window.deleteLeaveRecord('${record.id}')">Delete</button>
          ` : ''}
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function renderLeaveKPIs() {
    let pending = 0, approvedToday = 0, active = 0;
    const today = new Date().toISOString().split('T')[0];

    teamLeaves.forEach(r => {
      if (r.status === 'Pending') pending++;
      if (r.status === 'Approved' && r.startDate <= today && r.endDate >= today) active++;
      if (r.status === 'Approved') approvedToday++;
    });

    const elPending = document.getElementById('kpi-leave-pending');
    const elApproved = document.getElementById('kpi-leave-approved');
    const elActive = document.getElementById('kpi-leave-active');

    if (elPending) elPending.textContent = pending;
    if (elApproved) elApproved.textContent = approvedToday;
    if (elActive) elActive.textContent = active;
  }

  function formatCurrency(num) {
    return '₹' + Number(num).toLocaleString('en-IN');
  }

  function renderPayrollTable() {
    const tbody = document.getElementById('payroll-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (teamPayroll.length === 0) {
      tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:32px; color:var(--text-3);">No payroll records yet. Generate a salary report from the month selector above.</td></tr>`;
      return;
    }

    const sorted = [...teamPayroll].sort((a, b) => (b.month || '').localeCompare(a.month || ''));

    sorted.forEach(record => {
      const emp = teamEmployees.find(e => e.id === record.empId) || { name: 'Unknown', id: record.empId, initials: 'XX', avatarBg: 'var(--text-3)' };
      const statusColor = record.status === 'Paid' ? 'success' : record.status === 'Processed' ? 'info' : 'warning';

      const monthStr = record.month ? new Date(record.month + '-01').toLocaleString('default', { month: 'short', year: 'numeric' }) : '—';
      const prAvUrl = (window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl) ? window.VERDE_SESSION.getEmployeeAvatarUrl(emp) : '';
      const prAvHtml = (window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(prAvUrl, emp.initials || 'XX') : (emp.initials || 'XX');

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <div style="display:flex; align-items:center; gap:12px;">
            <div class="team-avatar-lg" style="width:32px; height:32px; font-size:11px; border-radius:50%; overflow:hidden; background:${prAvUrl ? 'transparent' : (emp.avatarBg || 'var(--primary)') + '-10'}; color:${emp.avatarBg || 'var(--primary)'};">${prAvHtml}</div>
            <span style="font-weight:700;">${emp.name}</span>
          </div>
        </td>
        <td style="color:var(--text-2); font-size:13px; font-weight:600;">${monthStr}</td>
        <td style="color:var(--text-2); font-size:13px;">${formatCurrency(record.basic || record.base || 0)}</td>
        <td style="color:var(--text-2); font-size:13px;">${record.workedDays != null ? record.workedDays : '—'}</td>
        <td style="color:${(record.absentDays || 0) > 0 ? 'var(--danger)' : 'var(--text-3)'}; font-size:13px; font-weight:600;">${record.absentDays || 0}</td>
        <td style="color:${(record.wfhDays || 0) > 0 ? 'var(--warning)' : 'var(--text-3)'}; font-size:13px;">${record.wfhDays || 0}</td>
        <td style="color:${(record.lateHours || 0) > 0 ? 'var(--warning)' : 'var(--text-3)'}; font-size:13px;">${record.lateHours != null ? (record.lateHours + 'h') : '—'}</td>
        <td style="color:var(--danger); font-size:13px; font-weight:600;">${formatCurrency(record.deductions || 0)}</td>
        <td style="font-weight:800; color:var(--text-1); font-size:14px;">${formatCurrency(record.net || 0)}</td>
        <td><span class="badge badge-${statusColor}">${record.status || 'Pending'}</span></td>
        <td style="text-align: right; min-width: 200px;">
          <button class="btn btn-sm btn-ghost" style="color:var(--primary); margin-right:4px;" onclick="window.generatePayslip('${record.id}')">View Payslip</button>
          <button class="btn btn-sm btn-ghost" style="color:var(--success); margin-right:4px; ${record.status === 'Paid' ? 'opacity:0.5; cursor:not-allowed;' : ''}" onclick="window.markPayrollPaid('${record.id}')" ${record.status === 'Paid' ? 'disabled' : ''}>Mark Paid</button>
          <button class="btn btn-sm btn-ghost" style="color:var(--danger);" onclick="window.deletePayrollRecord('${record.id}')">Delete</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  /* ==========================================================================
     AUTOMATED CO-FOUNDER SALARY ENGINE
     ========================================================================== */

  function parseCheckInMinutes(timeStr) {
    if (!timeStr || timeStr === '--') return null;
    const match12 = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (match12) {
      let h = parseInt(match12[1], 10);
      const m = parseInt(match12[2], 10);
      const ampm = match12[3].toUpperCase();
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
      return h * 60 + m;
    }
    const match24 = timeStr.match(/^(\d{1,2}):(\d{2})/);
    if (match24) {
      return parseInt(match24[1], 10) * 60 + parseInt(match24[2], 10);
    }
    return null;
  }

  function formatHoursToDays(hours) {
    const roundedHours = Math.round(hours * 10) / 10;
    const days = Math.floor(roundedHours / 24);
    const remHours = Math.round((roundedHours % 24) * 10) / 10;
    if (days > 0 && remHours > 0) {
      return `${roundedHours} hours = ${days} day${days > 1 ? 's' : ''} + ${remHours} hrs`;
    } else if (days > 0) {
      return `${roundedHours} hours = ${days} day${days > 1 ? 's' : ''}`;
    } else {
      return `${roundedHours} hours`;
    }
  }

  function getWorkingDaysInMonth(year, month) {
    // For Co-Founders, the monthly payroll schedule is 30 days per month
    return 30;
  }

  function getPaidRevenueForMonth(monthStr) {
    let totalRevenue = 0;

    // 1. Check verde_finance_invoices
    try {
      const rawInvoices = localStorage.getItem('verde_finance_invoices');
      if (rawInvoices) {
        const invoices = JSON.parse(rawInvoices);
        if (Array.isArray(invoices)) {
          invoices.forEach(inv => {
            if (!inv) return;
            const isPaid = (inv.status || '').toLowerCase() === 'paid' || (inv.status || '').toLowerCase() === 'completed';
            if (isPaid) {
              const dStr = inv.issueDate || inv.dueDate || inv.date || '';
              if (dStr.startsWith(monthStr)) {
                totalRevenue += (parseFloat(inv.total || inv.amount || 0) || 0);
              }
            }
          });
        }
      }
    } catch (e) {
      console.warn('[VERDE OS] Error reading invoices for payroll:', e);
    }

    // 2. Check verde_os_finance_transactions
    try {
      const rawTx = localStorage.getItem('verde_os_finance_transactions');
      if (rawTx) {
        const txs = JSON.parse(rawTx);
        if (Array.isArray(txs)) {
          txs.forEach(tx => {
            if (!tx || tx.isDeleted) return;
            const isPaid = (tx.status || '').toLowerCase() === 'completed' || (tx.status || '').toLowerCase() === 'paid';
            const isIncome = (tx.type || '').toLowerCase() === 'income';
            if (isPaid && isIncome) {
              const dStr = tx.date || tx.issueDate || '';
              if (dStr.startsWith(monthStr)) {
                let alreadyCounted = false;
                try {
                  const rawInvs = localStorage.getItem('verde_finance_invoices');
                  if (rawInvs) {
                    const invs = JSON.parse(rawInvs);
                    if (invs.some(i => i && (i.id === tx.id || i.invoiceNumber === tx.invoiceNumber))) {
                      alreadyCounted = true;
                    }
                  }
                } catch (err) { }
                if (!alreadyCounted) {
                  totalRevenue += (parseFloat(tx.amount || tx.total || 0) || 0);
                }
              }
            }
          });
        }
      }
    } catch (e) {
      console.warn('[VERDE OS] Error reading transactions for payroll:', e);
    }

    // 3. Check verde_finance_payments & backup
    try {
      let payments = [];
      const rawPay = localStorage.getItem('verde_finance_payments');
      if (rawPay) {
        try { payments = JSON.parse(rawPay); } catch (e) { }
      }
      if (!Array.isArray(payments) || payments.length === 0) {
        try {
          const rawBak = localStorage.getItem('verde_finance_payments_backup');
          if (rawBak) payments = JSON.parse(rawBak);
        } catch (e) { }
      }
      if (Array.isArray(payments)) {
        payments.forEach(pay => {
          if (!pay) return;
          const isCompleted = (pay.status || '').toLowerCase() === 'completed' || (pay.status || '').toLowerCase() === 'paid';
          if (isCompleted) {
            const dStr = pay.date || pay.paidAt || '';
            if (dStr.startsWith(monthStr)) {
              if (pay.type === 'Income') {
                totalRevenue += (parseFloat(pay.amount || 0) || 0);
              } else if (pay.type === 'Invoice') {
                let alreadyCounted = false;
                try {
                  const rawInvs = localStorage.getItem('verde_finance_invoices');
                  if (rawInvs) {
                    const invs = JSON.parse(rawInvs);
                    if (invs.some(i => i && (i.id === pay.refNumber || i.invoiceNumber === pay.refNumber))) {
                      alreadyCounted = true;
                    }
                  }
                } catch (err) { }
                if (!alreadyCounted) {
                  totalRevenue += (parseFloat(pay.amount || 0) || 0);
                }
              } else if (pay.type !== 'Expense') {
                totalRevenue += (parseFloat(pay.amount || 0) || 0);
              }
            }
          }
        });
      }
    } catch (e) {
      console.warn('[VERDE OS] Error reading payments for payroll:', e);
    }

    return totalRevenue;
  }

  function renderSalaryBreakdownCards(records, selectedMonth) {
    const container = document.getElementById('payroll-salary-cards');
    if (!container) return;

    if (!records || records.length === 0) {
      container.innerHTML = `
        <div style="padding:40px 24px; text-align:center; color:var(--text-3); font-size:13px; background:var(--surface); border:1px dashed var(--border); border-radius:12px;">
          Click <strong style="color:var(--primary);">"Generate Salary Report"</strong> above to auto-calculate salaries for ${selectedMonth} based on attendance and monthly revenue.
        </div>
      `;
      return;
    }

    let cardsHtml = '';
    records.forEach(r => {
      const emp = teamEmployees.find(e => e.id === r.empId) || { name: 'Unknown', id: r.empId, initials: 'CF', role: 'Co-Founder', department: 'Executive', avatarBg: 'var(--primary)' };
      const statusColor = r.status === 'Paid' ? 'success' : r.status === 'Processed' ? 'info' : 'warning';
      const workedHoursFormatted = r.workedHoursDisplay || formatHoursToDays(r.workedHours || ((r.workedDays || 0) * 8));

      cardsHtml += `
        <div class="team-card" style="padding:22px 24px; border:1px solid var(--border); border-radius:12px; background:var(--surface); display:flex; flex-direction:column; gap:18px; box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <!-- Top Row: Member profile & Net Salary -->
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:16px;">
            <div style="display:flex; align-items:center; gap:14px;">
              <div class="team-avatar-lg" style="width:46px; height:46px; font-size:15px; font-weight:800; border-radius:50%; overflow:hidden; background:${((window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl && window.VERDE_SESSION.getEmployeeAvatarUrl(emp)) ? 'transparent' : (emp.avatarBg || 'var(--primary)') + '-10')}; color:${emp.avatarBg || 'var(--primary)'}; display:flex; align-items:center; justify-content:center;">
                ${(window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(window.VERDE_SESSION.getEmployeeAvatarUrl(emp), emp.initials || 'CF') : (emp.initials || 'CF')}
              </div>
              <div>
                <div style="display:flex; align-items:center; gap:8px;">
                  <h3 style="font-size:16px; font-weight:800; color:var(--text-1); margin:0;">${emp.name}</h3>
                  <span class="badge badge-primary" style="font-size:10px; padding:2px 8px; text-transform:uppercase; font-weight:700;">Co-Founder (10%)</span>
                </div>
                <div style="font-size:12px; color:var(--text-3); margin-top:2px;">
                  ${emp.id} &bull; ${emp.role || 'Co-Founder'} &bull; ${emp.department || 'Executive'}
                </div>
              </div>
            </div>

            <div style="display:flex; align-items:center; gap:16px;">
              <div style="text-align:right;">
                <div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; letter-spacing:0.5px;">Net Payable</div>
                <div style="font-size:22px; font-weight:900; color:var(--text-1); letter-spacing:-0.5px;">
                  ${formatCurrency(r.net || 0)}
                </div>
              </div>
              <span class="badge badge-${statusColor}" style="padding:6px 12px; font-size:12px; font-weight:700;">${r.status || 'Pending'}</span>
            </div>
          </div>

          <!-- Middle Stats Grid -->
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:12px; background:var(--bg-2, rgba(255,255,255,0.02)); padding:12px 16px; border-radius:8px; border:1px solid var(--border);">
            <div>
              <div style="font-size:11px; font-weight:600; color:var(--text-3); text-transform:uppercase;">Base Share (10%)</div>
              <div style="font-size:15px; font-weight:800; color:var(--text-1); margin-top:2px;">${formatCurrency(r.basic || r.base || 0)}</div>
            </div>
            <div>
              <div style="font-size:11px; font-weight:600; color:var(--text-3); text-transform:uppercase;">Total Worked</div>
              <div style="font-size:13px; font-weight:800; color:var(--success); margin-top:2px;" title="${r.workedDays || 0} worked days recorded">
                ${workedHoursFormatted}
              </div>
            </div>
            <div>
              <div style="font-size:11px; font-weight:600; color:var(--text-3); text-transform:uppercase;">Daily / Hourly Rate</div>
              <div style="font-size:13px; font-weight:700; color:var(--text-2); margin-top:2px;">
                ${formatCurrency(r.dailyRate || 0)} / ${formatCurrency(r.hourlyRate || 0)}
              </div>
            </div>
            <div>
              <div style="font-size:11px; font-weight:600; color:var(--text-3); text-transform:uppercase;">Total Deductions</div>
              <div style="font-size:15px; font-weight:800; color:${(r.deductions || 0) > 0 ? 'var(--danger)' : 'var(--text-2)'}; margin-top:2px;">
                ${(r.deductions || 0) > 0 ? ('-' + formatCurrency(r.deductions)) : '₹0'}
              </div>
            </div>
          </div>

          <!-- Bottom Breakdown Chips & Actions -->
          <div style="display:flex; flex-wrap:wrap; gap:10px; align-items:center; justify-content:space-between;">
            <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
              <span style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase;">Attendance:</span>
              <span class="badge" style="background:${(r.absentDays || 0) > 0 ? 'rgba(239,68,68,0.1)' : 'var(--bg-2)'}; color:${(r.absentDays || 0) > 0 ? 'var(--danger)' : 'var(--text-3)'}; border:1px solid ${(r.absentDays || 0) > 0 ? 'rgba(239,68,68,0.2)' : 'var(--border)'}; font-size:12px; padding:3px 8px; border-radius:6px;">
                Absent: <strong>${r.absentDays || 0}d</strong> ${(r.absentDeduction || 0) > 0 ? `(-${formatCurrency(r.absentDeduction)})` : ''}
              </span>
              <span class="badge" style="background:${(r.wfhDays || 0) > 0 ? 'rgba(245,158,11,0.1)' : 'var(--bg-2)'}; color:${(r.wfhDays || 0) > 0 ? 'var(--warning)' : 'var(--text-3)'}; border:1px solid ${(r.wfhDays || 0) > 0 ? 'rgba(245,158,11,0.2)' : 'var(--border)'}; font-size:12px; padding:3px 8px; border-radius:6px;">
                WFH (50%): <strong>${r.wfhDays || 0}d</strong> ${(r.wfhDeduction || 0) > 0 ? `(-${formatCurrency(r.wfhDeduction)})` : ''}
              </span>
              <span class="badge" style="background:${(r.lateHours || 0) > 0 ? 'rgba(245,158,11,0.1)' : 'var(--bg-2)'}; color:${(r.lateHours || 0) > 0 ? 'var(--warning)' : 'var(--text-3)'}; border:1px solid ${(r.lateHours || 0) > 0 ? 'rgba(245,158,11,0.2)' : 'var(--border)'}; font-size:12px; padding:3px 8px; border-radius:6px;">
                Late Check-In: <strong>${r.lateHours || 0}h</strong> ${(r.lateDeduction || 0) > 0 ? `(-${formatCurrency(r.lateDeduction)})` : ''}
              </span>
            </div>

            <div style="display:flex; align-items:center; gap:8px;">
              <button class="btn btn-sm btn-ghost" style="color:var(--primary); font-size:12px;" onclick="window.generatePayslip('${r.id}')">
                View Payslip
              </button>
              <button class="btn btn-sm ${r.status === 'Paid' ? 'btn-ghost' : 'btn-primary'}" style="font-size:12px; ${r.status === 'Paid' ? 'color:var(--success); opacity:0.8;' : ''}" onclick="window.markPayrollPaid('${r.id}')" ${r.status === 'Paid' ? 'disabled' : ''}>
                ${r.status === 'Paid' ? '✓ Paid' : 'Mark Paid'}
              </button>
            </div>
          </div>
        </div>
      `;
    });

    container.innerHTML = cardsHtml;
  }

  function renderPayrollViewForMonth(selectedMonth) {
    if (!selectedMonth) return;
    const [yearStr, monthStr] = selectedMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const workingDays = getWorkingDaysInMonth(year, month);
    const totalRevenue = getPaidRevenueForMonth(selectedMonth);
    const salaryPool = Math.round(totalRevenue * 0.30);
    const basePerPerson = Math.round(totalRevenue * 0.10);

    const elRev = document.getElementById('kpi-payroll-revenue');
    const elPool = document.getElementById('kpi-payroll-pool');
    const elBase = document.getElementById('kpi-payroll-per-person');
    const elWd = document.getElementById('kpi-payroll-working-days');

    if (elRev) elRev.textContent = formatCurrency(totalRevenue);
    if (elPool) elPool.textContent = formatCurrency(salaryPool);
    if (elBase) elBase.textContent = formatCurrency(basePerPerson);
    if (elWd) elWd.textContent = workingDays;

    const cofounderIds = ['EMP-001', 'EMP-002', 'EMP-003'];
    const monthRecords = teamPayroll.filter(r => r.month === selectedMonth && cofounderIds.includes(r.empId));
    renderSalaryBreakdownCards(monthRecords, selectedMonth);
  }

  function renderPayrollKPIs() {
    const currentMonth = new Date().toISOString().substring(0, 7);
    const monthSel = document.getElementById('payroll-month-selector');
    if (monthSel) {
      if (!monthSel.value) monthSel.value = currentMonth;
      if (!monthSel.hasAttribute('data-has-listener')) {
        monthSel.setAttribute('data-has-listener', 'true');
        monthSel.addEventListener('change', function () {
          renderPayrollViewForMonth(this.value);
        });
      }
      renderPayrollViewForMonth(monthSel.value || currentMonth);
    }
  }

  function resolveCurrentUserEmpId() {
    const sessionUser = window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function' ? window.VERDE_SESSION.getUser() : null;
    if (!sessionUser) return null;

    const sId = sessionUser.userId || sessionUser.id;

    let matched = sId ? teamEmployees.find(e => e.id === sId) : null;
    if (matched) return matched.id;

    const sessionNum = sId ? String(sId).replace(/\D/g, '') : null;
    if (sessionNum) {
      matched = teamEmployees.find(e => e.id && String(e.id).replace(/\D/g, '') === sessionNum);
      if (matched) return matched.id;
    }

    if (sessionUser.email) {
      matched = teamEmployees.find(e => e.email && e.email.toLowerCase() === sessionUser.email.toLowerCase());
      if (matched) return matched.id;
    }

    if (sessionUser.name) {
      matched = teamEmployees.find(e => e.name && e.name.toLowerCase() === sessionUser.name.toLowerCase());
      if (matched) return matched.id;
    }

    return null;
  }

  window.openMarkAttendanceModal = function (recordId = null) {
    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
    let myEmpId = resolveCurrentUserEmpId();

    const sessionUser = window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function' ? window.VERDE_SESSION.getUser() : null;
    if (!myEmpId && sessionUser) {
      const uName = sessionUser.name || 'Member';
      const uId = sessionUser.userId || sessionUser.id || ('EMP-' + Math.floor(1000 + Math.random() * 9000));
      teamEmployees.push({
        id: uId,
        name: uName,
        role: sessionUser.role || 'Member',
        department: 'General',
        initials: uName.substring(0, 2).toUpperCase(),
        avatarBg: 'var(--primary)',
        status: 'Active',
        workload: '0%',
        email: sessionUser.email || ''
      });
      saveTeamData();
      myEmpId = uId;
    }

    if (!isAdmin && !myEmpId) {
      if (window.VerdeToast) window.VerdeToast.error('Access Denied: Unable to identify member profile.');
      return;
    }

    let editRecord = null;
    if (recordId) {
      editRecord = teamAttendance.find(r => r.id === recordId);
      if (!editRecord) return;
      if (!isAdmin) {
        if (window.VerdeToast) window.VerdeToast.error('Only administrators can edit attendance records.');
        return;
      }
    }

    // Capture the exact moment the register was opened
    const modalOpenedDate = new Date();
    const today = getLocalDateString(modalOpenedDate);
    let liveHours = String(modalOpenedDate.getHours()).padStart(2, '0');
    let liveMinutes = String(modalOpenedDate.getMinutes()).padStart(2, '0');
    let liveTimeInput = `${liveHours}:${liveMinutes}`;
    let liveTimeAMPM = formatAMPM(modalOpenedDate);

    // Office hours rule: 10:00 AM – 6:00 PM
    // Allowed attendance window: 9:55 AM (595m) – 5:55 PM (1075m)
    const nowOpenedMins = modalOpenedDate.getHours() * 60 + modalOpenedDate.getMinutes();
    const EARLIEST_MINS = 9 * 60 + 55; // 9:55 AM
    const OFFICE_START_MINS = 10 * 60; // 10:00 AM
    const LATEST_MINS = 17 * 60 + 55; // 5:55 PM
    const isEarly925Window = (nowOpenedMins >= EARLIEST_MINS && nowOpenedMins < OFFICE_START_MINS);

    // If marked at/after 9:55 AM and before 10:00 AM, record from 10:00 AM
    if (isEarly925Window && !recordId) {
      liveTimeInput = '10:00';
      liveTimeAMPM = '10:00 AM';
    }

    const userRole = String((sessionUser && sessionUser.role) || '').toLowerCase();
    const isSuperAdmin = userRole === 'superadmin' || userRole === 'super admin' || userRole === 'managing director' || (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.isSuperAdmin === 'function' && window.VERDE_PERMISSIONS.isSuperAdmin());

    // Strict office hours check: 9:55 AM – 5:55 PM (Admin Edit & Super Admin are always allowed)
    const bypassTimeWindow = Boolean(editRecord) || isSuperAdmin;
    if (!bypassTimeWindow) {
      if (nowOpenedMins < EARLIEST_MINS) {
        if (window.VerdeToast) window.VerdeToast.warning('Attendance cannot be marked before 9:55 AM. Office hours: 10:00 AM – 6:00 PM.');
        if (window.VerdeModal && window.VerdeModal.alert) {
          window.VerdeModal.alert('Attendance Window Not Open', 'Attendance can only be marked between <strong>9:55 AM</strong> and <strong>5:55 PM</strong>.<br><br>Office Timings: <strong>10:00 AM – 6:00 PM</strong>.<br><br>No employee or admin can mark attendance before 9:55 AM.');
        }
        return;
      }
      if (nowOpenedMins > LATEST_MINS) {
        if (window.VerdeToast) window.VerdeToast.warning('Attendance cannot be marked after 5:55 PM. Office hours: 10:00 AM – 6:00 PM.');
        if (window.VerdeModal && window.VerdeModal.alert) {
          window.VerdeModal.alert('Attendance Window Closed', 'Attendance cannot be marked after <strong>5:55 PM</strong>.<br><br>Office Timings: <strong>10:00 AM – 6:00 PM</strong>.<br><br>Attendance marking is closed for today.');
        }
        return;
      }
    }

    // Identify member and check today's status
    const targetEmpId = editRecord ? editRecord.empId : myEmpId;
    let existingToday = (!editRecord && targetEmpId)
      ? teamAttendance.find(r => r.empId === targetEmpId && r.date === today)
      : null;

    const isEditMode = Boolean(editRecord);
    let isCompletedToday = Boolean(!editRecord && existingToday && existingToday.checkOut && existingToday.checkOut !== '--');
    let isCheckOutMode = Boolean(!editRecord && existingToday && (!existingToday.checkOut || existingToday.checkOut === '--'));

    if (isCompletedToday && !isAdmin) {
      if (window.VerdeModal && window.VerdeModal.confirm) {
        window.VerdeModal.confirm({
          title: 'Attendance Completed for Today',
          body: `
            <div style="background:var(--bg-2); border:1px solid var(--border); border-radius:12px; padding:16px; margin-bottom:12px;">
              <div style="display:flex; align-items:center; gap:8px; font-weight:700; color:var(--success); margin-bottom:12px;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                Attendance successfully completed for today (${today})
              </div>
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; font-size:13px;">
                <div><span style="color:var(--text-3);">Check-In:</span> <strong>${existingToday.checkIn}</strong></div>
                <div><span style="color:var(--text-3);">Check-Out:</span> <strong>${existingToday.checkOut}</strong></div>
                <div><span style="color:var(--text-3);">Total Worked:</span> <strong>${existingToday.hours}</strong></div>
                <div><span style="color:var(--text-3);">Status:</span> <strong>${existingToday.status}</strong></div>
              </div>
            </div>
            <div style="font-size:12px; color:var(--text-3);">
              Your attendance times are locked and static. Contact an administrator if adjustments are required.
            </div>
          `,
          confirmText: 'Done',
          confirmClass: 'btn-primary',
          cancelText: 'Close'
        });
      }
      return;
    }

    let empOptions = '';
    if (isAdmin) {
      empOptions = teamEmployees.map(e => `<option value="${e.id}" ${editRecord && editRecord.empId === e.id ? 'selected' : (!editRecord && targetEmpId === e.id ? 'selected' : '')}>${e.name} (${e.id})</option>`).join('');
    } else {
      const myEmp = teamEmployees.find(e => e.id === myEmpId);
      if (myEmp) {
        empOptions = `<option value="${myEmp.id}" selected>${myEmp.name} (${myEmp.id})</option>`;
      }
    }

    let modalTitle = 'Mark Attendance';
    let confirmBtnText = 'Confirm Check-In';
    if (isEditMode) {
      modalTitle = 'Edit Attendance Record';
      confirmBtnText = 'Save Changes';
    } else if (isCheckOutMode) {
      modalTitle = 'Register Work Check-Out';
      confirmBtnText = 'Complete Check-Out';
    }

    let initialCheckIn = liveTimeInput;
    let initialCheckOut = '';
    let checkInDisplayStr = liveTimeAMPM;

    if (isEditMode) {
      initialCheckIn = editRecord.checkIn ? convertToTimeInput(editRecord.checkIn) : liveTimeInput;
      initialCheckOut = editRecord.checkOut && editRecord.checkOut !== '--' ? convertToTimeInput(editRecord.checkOut) : '';
      checkInDisplayStr = editRecord.checkIn || liveTimeAMPM;
    } else if (isCheckOutMode) {
      initialCheckIn = convertToTimeInput(existingToday.checkIn);
      initialCheckOut = liveTimeInput;
      checkInDisplayStr = existingToday.checkIn;
    } else {
      initialCheckIn = liveTimeInput;
      initialCheckOut = '';
      checkInDisplayStr = liveTimeAMPM;
    }

    const detectedNet = (window.VERDE_WIFI_ATTENDANCE && typeof window.VERDE_WIFI_ATTENDANCE.evaluateNetwork === 'function')
      ? window.VERDE_WIFI_ATTENDANCE.evaluateNetwork()
      : { isCompanyWifi: true, status: 'Present' };
    const defaultStatus = editRecord ? editRecord.status : (existingToday ? existingToday.status : (detectedNet.isCompanyWifi ? 'Present' : 'Remote'));

    const formHtml = `
      <style>
        .att-form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
        .att-form-label { font-size: 12px; font-weight: 700; color: var(--text-3); text-transform: uppercase; }
        .att-form-input, .att-form-select { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; outline: none; background: var(--bg); color: var(--text-1); font-family: inherit; font-size: 13px; width: 100%; box-sizing: border-box; }
        .att-form-input:focus, .att-form-select:focus { border-color: var(--primary); }
        .att-live-pill { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 700; color: var(--primary); background: var(--primary-10, rgba(0,0,138,0.08)); padding: 3px 10px; border-radius: 12px; }
        .att-live-dot { width: 7px; height: 7px; border-radius: 50%; background: #10B981; box-shadow: 0 0 6px #10B981; }
      </style>
      <div id="attendance-modal-form">
        <!-- Status Banner -->
        <div id="att-banner-status" style="background:var(--bg-2); border:1px solid var(--border); border-radius:10px; padding:10px 14px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="att-live-dot"></span>
            <span id="att-banner-label" style="font-size:12px; font-weight:700; color:var(--text-1);">${isCheckOutMode ? 'Check-Out In Progress:' : 'Live Timestamp:'}</span>
            <span style="font-size:13px; font-weight:800; color:var(--primary);">${liveTimeAMPM}</span>
          </div>
          <span id="att-banner-pill" class="att-live-pill">${isCheckOutMode ? 'Check-Out Mode' : 'Check-In Mode'}</span>
        </div>

        <!-- WiFi Network Detection Banner -->
        <div id="att-modal-wifi-banner" style="background:var(--bg-2); border:1px solid var(--border); border-radius:10px; padding:8px 12px; margin-bottom:16px; font-size:12px; display:flex; align-items:center; justify-content:space-between;">
          <div id="att-modal-wifi-banner-left" style="display:flex; align-items:center; gap:6px;">
            ${detectedNet.isCompanyWifi
        ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:var(--primary);"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M12 20h.01"/></svg> <span style="color:var(--primary); font-weight:700;">Office WiFi Detected</span>`
        : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:#818cf8;"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg> <span style="color:#818cf8; font-weight:700;">Remote Network</span>`}
          </div>
          <span id="att-modal-wifi-banner-right" style="font-size:11px; color:var(--text-3);">Default: <strong>${defaultStatus}</strong></span>
        </div>

        <div class="att-form-group">
          <label class="att-form-label">Member</label>
          ${isAdmin && !editRecord
        ? `<select id="att-empId" class="att-form-select">${empOptions}</select>`
        : `<input type="text" class="att-form-input" value="${(teamEmployees.find(e => e.id === targetEmpId) || {}).name || 'Member'} (${targetEmpId})" readonly style="background:var(--bg-2); font-weight:600; cursor:not-allowed;">
               <input type="hidden" id="att-empId" value="${targetEmpId}">`
      }
        </div>

        <div class="att-form-group">
          <label class="att-form-label">Date</label>
          ${isAdmin && editRecord
        ? `<input type="date" id="att-date" class="att-form-input" value="${editRecord.date}">`
        : `<input type="date" id="att-date" class="att-form-input" value="${today}" ${!isAdmin ? 'readonly style="background:var(--bg-2); font-weight:600; cursor:not-allowed;"' : ''}>`
      }
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
          <div class="att-form-group">
            <label class="att-form-label" style="display:flex; justify-content:space-between; align-items:center;">
              <span>Check-in Time</span>
              <span id="att-checkin-badge" style="font-size:10px; font-weight:700; color:var(--success);">LIVE STATIC</span>
            </label>
            <input type="time" id="att-checkin" class="att-form-input" value="${initialCheckIn}"
              ${(!isAdmin && isCheckOutMode) ? 'readonly style="background:var(--bg-2); font-weight:700; color:var(--text-1); cursor:not-allowed;"' : ''}
              title="Check-in time">
            <div id="att-checkin-hint" style="font-size:11px; color:var(--text-3); margin-top:2px;">
              ${isCheckOutMode ? `Checked in at <strong>${existingToday.checkIn}</strong>` : `Current: <strong>${liveTimeAMPM}</strong>`}
            </div>
          </div>

          <div class="att-form-group">
            <label class="att-form-label" style="display:flex; justify-content:space-between; align-items:center;">
              <span>Check-out Time</span>
              <span id="att-checkout-badge" style="font-size:10px; font-weight:700; color:${isCheckOutMode ? 'var(--primary)' : 'var(--text-3)'};">${isCheckOutMode ? 'LIVE STATIC' : 'PENDING'}</span>
            </label>
            <input type="time" id="att-checkout" class="att-form-input" value="${initialCheckOut}"
              ${(!isCheckOutMode && !isEditMode) ? 'style="background:var(--bg-2); color:var(--text-3);"' : ''}>
            <div id="att-checkout-hint" style="font-size:11px; color:var(--text-3); margin-top:2px;">
              ${isCheckOutMode ? `Recorded at <strong>${liveTimeAMPM}</strong>` : 'Leave blank for initial check-in'}
            </div>
          </div>
        </div>

        <div class="att-form-group">
          <label class="att-form-label">Status</label>
          <select id="att-status" class="att-form-select">
            <option value="Present" ${defaultStatus === 'Present' ? 'selected' : ''}>Present</option>
            <option value="Remote" ${defaultStatus === 'Remote' ? 'selected' : ''}>Remote</option>
            <option value="Half Day" ${defaultStatus === 'Half Day' ? 'selected' : ''}>Half Day</option>
            <option value="Absent" ${defaultStatus === 'Absent' ? 'selected' : ''}>Absent</option>
            <option value="Leave" ${defaultStatus === 'Leave' ? 'selected' : ''}>Leave</option>
          </select>
        </div>
      </div>
    `;

    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: modalTitle,
        body: formHtml,
        confirmText: confirmBtnText,
        confirmClass: 'btn-primary',
        cancelText: 'Cancel',
        onConfirm: function () {
          const selectedEmpId = document.getElementById('att-empId') ? document.getElementById('att-empId').value : targetEmpId;
          const selectedDate = document.getElementById('att-date') ? document.getElementById('att-date').value : today;
          const rawCheckin = document.getElementById('att-checkin') ? document.getElementById('att-checkin').value : liveTimeInput;
          const rawCheckout = document.getElementById('att-checkout') ? document.getElementById('att-checkout').value : '';
          const selectedStatus = document.getElementById('att-status') ? document.getElementById('att-status').value : 'Present';

          if (!selectedEmpId || !selectedDate) {
            if (window.VerdeToast) window.VerdeToast.error('Member and Date are required.');
            return;
          }

          // Enforce 9:55 AM – 5:55 PM window for regular live check-in/out (Admin Edit & Super Admin exempt)
          const isHistoricalEditConfirm = Boolean(editRecord && selectedDate && selectedDate < today);
          const bypassTimeWindowConfirm = Boolean(editRecord) || isSuperAdmin;
          if (!bypassTimeWindowConfirm) {
            const submitNow = new Date();
            const submitMins = submitNow.getHours() * 60 + submitNow.getMinutes();
            if (submitMins < (9 * 60 + 55)) {
              if (window.VerdeToast) window.VerdeToast.error('Attendance cannot be marked before 9:55 AM (Office timing: 10:00 AM – 6:00 PM).');
              return;
            }
            if (submitMins > (17 * 60 + 55)) {
              if (window.VerdeToast) window.VerdeToast.error('Attendance cannot be marked after 5:55 PM (Office timing: 10:00 AM – 6:00 PM).');
              return;
            }
          }

          // Format check-in string
          let checkInFormatted = '--';
          if (rawCheckin && !['Absent', 'Leave'].includes(selectedStatus)) {
            const p = rawCheckin.split(':');
            const h = parseInt(p[0], 10);
            const m = parseInt(p[1], 10);
            const checkinMins = h * 60 + m;

            // If marked on or between 9:55 AM and 10:00 AM, record from 10:00 AM
            if (!isHistoricalEditConfirm && checkinMins >= (9 * 60 + 55) && checkinMins < (10 * 60)) {
              checkInFormatted = '10:00 AM';
            } else {
              checkInFormatted = formatAMPM(new Date(2000, 0, 1, h, m));
            }
          }

          // Format check-out string & calculate duration
          let checkOutFormatted = '--';
          let hoursStr = '--';
          if (rawCheckout && rawCheckin && !['Absent', 'Leave'].includes(selectedStatus)) {
            const t1 = rawCheckin.split(':');
            const t2 = rawCheckout.split(':');
            let m1 = parseInt(t1[0]) * 60 + parseInt(t1[1]);
            let m2 = parseInt(t2[0]) * 60 + parseInt(t2[1]);
            if (m2 < m1) m2 += 24 * 60;
            const diff = m2 - m1;
            hoursStr = `${Math.floor(diff / 60)}h ${diff % 60}m`;
            checkOutFormatted = formatAMPM(new Date(2000, 0, 1, t2[0], t2[1]));
          }

          // Find current record for selected member on selected date
          const existingRecordForMember = editRecord || teamAttendance.find(r => r.empId === selectedEmpId && r.date === selectedDate);

          if (existingRecordForMember) {
            // Updating existing record
            existingRecordForMember.empId = selectedEmpId;
            existingRecordForMember.date = selectedDate;
            if (['Absent', 'Leave'].includes(selectedStatus)) {
              existingRecordForMember.checkIn = '--';
              existingRecordForMember.checkOut = '--';
              existingRecordForMember.hours = '0h 0m';
            } else {
              if (checkInFormatted !== '--') existingRecordForMember.checkIn = checkInFormatted;
              if (checkOutFormatted !== '--') existingRecordForMember.checkOut = checkOutFormatted;
              if (hoursStr !== '--') existingRecordForMember.hours = hoursStr;
            }
            existingRecordForMember.status = selectedStatus;
            existingRecordForMember.lastModifiedTimestamp = Date.now();

            saveAttendanceData(existingRecordForMember);
            renderAttendanceTable();
            renderAttendanceKPIs();
            const memberObj = teamEmployees.find(e => e.id === selectedEmpId);
            const memberName = memberObj ? memberObj.name : selectedEmpId;
            if (window.VerdeToast) window.VerdeToast.success('Attendance updated for ' + memberName + '.');
            return;
          }

          // Brand new record
          const newRecord = {
            id: 'ATT-' + Date.now(),
            empId: selectedEmpId,
            date: selectedDate,
            checkIn: checkInFormatted !== '--' ? checkInFormatted : liveTimeAMPM,
            checkOut: checkOutFormatted !== '--' ? checkOutFormatted : '--',
            hours: hoursStr !== '--' ? hoursStr : '--',
            status: selectedStatus
          };
          teamAttendance.push(newRecord);
          saveAttendanceData(newRecord);

          // Sync calendar filter to record's date so it's immediately visible
          const attDateInput = document.getElementById('attendance-date-filter');
          if (attDateInput) attDateInput.value = selectedDate;

          renderAttendanceTable();
          renderAttendanceKPIs();
          const memberObj = teamEmployees.find(e => e.id === selectedEmpId);
          const memberName = memberObj ? memberObj.name : selectedEmpId;
          if (window.VerdeToast) window.VerdeToast.success('Attendance recorded for ' + memberName + ' (' + newRecord.checkIn + ').');
          if (window.VerdeServices && window.VerdeServices.Notifications) {
            window.VerdeServices.Notifications.addNotification('Attendance Recorded', memberName + ' marked ' + selectedStatus + ' at ' + newRecord.checkIn, { type: 'team', soundType: 'success', url: '/app/team/index.html' });
          }
        }
      });

      // Bind dynamic member change listener & live WiFi check so modal always reflects current office network
      setTimeout(function () {
        if (window.VERDE_WIFI_ATTENDANCE && typeof window.VERDE_WIFI_ATTENDANCE.detectPublicIp === 'function') {
          window.VERDE_WIFI_ATTENDANCE.detectPublicIp(false).then(function (ip) {
            if (!ip || typeof window.VERDE_WIFI_ATTENDANCE.evaluateNetwork !== 'function') return;
            var liveNet = window.VERDE_WIFI_ATTENDANCE.evaluateNetwork(ip);
            var bannerLeft = document.getElementById('att-modal-wifi-banner-left');
            var bannerRight = document.getElementById('att-modal-wifi-banner-right');
            var statusSel = document.getElementById('att-status');
            if (bannerLeft) {
              bannerLeft.innerHTML = liveNet.isCompanyWifi
                ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:var(--primary);"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M12 20h.01"/></svg> <span style="color:var(--primary); font-weight:700;">Office WiFi Detected</span>'
                : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:#818cf8;"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg> <span style="color:#818cf8; font-weight:700;">Remote Network</span>';
            }
            if (!editRecord && !existingToday && statusSel) {
              var newDefault = liveNet.isCompanyWifi ? 'Present' : 'Remote';
              statusSel.value = newDefault;
              if (bannerRight) bannerRight.innerHTML = 'Default: <strong>' + newDefault + '</strong>';
            }
          }).catch(function () { });
        }
        const empSelect = document.getElementById('att-empId');
        if (!empSelect || editRecord) return;

        empSelect.addEventListener('change', function () {
          const empId = this.value;
          const memberObj = teamEmployees.find(e => e.id === empId);
          const memberName = memberObj ? memberObj.name : empId;
          const rec = teamAttendance.find(r => r.empId === empId && r.date === today);

          const bannerLabel = document.getElementById('att-banner-label');
          const bannerPill = document.getElementById('att-banner-pill');
          const checkinInput = document.getElementById('att-checkin');
          const checkoutInput = document.getElementById('att-checkout');
          const statusSelect = document.getElementById('att-status');
          const checkinHint = document.getElementById('att-checkin-hint');
          const checkoutHint = document.getElementById('att-checkout-hint');
          const confirmBtn = document.querySelector('.modal-confirm-btn');

          if (!rec) {
            // New check-in mode
            if (bannerLabel) bannerLabel.textContent = 'Check-In for ' + memberName + ':';
            if (bannerPill) { bannerPill.textContent = 'New Check-In'; bannerPill.style.background = 'var(--success-10, rgba(16,185,129,0.1))'; bannerPill.style.color = 'var(--success)'; }
            if (checkinInput) { checkinInput.value = liveTimeInput; checkinInput.readOnly = false; checkinInput.style.background = 'var(--bg)'; }
            if (checkoutInput) { checkoutInput.value = ''; checkoutInput.style.background = 'var(--bg-2)'; }
            if (checkinHint) checkinHint.innerHTML = 'Captured at <strong>' + liveTimeAMPM + '</strong>';
            if (checkoutHint) checkoutHint.textContent = 'Leave blank for initial check-in';
            if (confirmBtn) confirmBtn.textContent = 'Confirm Check-In for ' + memberName;
          } else if (!rec.checkOut || rec.checkOut === '--') {
            // Active check-in -> check-out mode
            if (bannerLabel) bannerLabel.textContent = 'Check-Out for ' + memberName + ':';
            if (bannerPill) { bannerPill.textContent = 'Check-Out Mode'; bannerPill.style.background = 'var(--primary-10, rgba(0,0,138,0.1))'; bannerPill.style.color = 'var(--primary)'; }
            if (checkinInput) { checkinInput.value = convertToTimeInput(rec.checkIn); }
            if (checkoutInput) { checkoutInput.value = liveTimeInput; checkoutInput.style.background = 'var(--bg)'; }
            if (checkinHint) checkinHint.innerHTML = 'Checked in at <strong>' + rec.checkIn + '</strong>';
            if (checkoutHint) checkoutHint.innerHTML = 'Check-out at <strong>' + liveTimeAMPM + '</strong>';
            if (statusSelect && rec.status) statusSelect.value = rec.status;
            if (confirmBtn) confirmBtn.textContent = 'Complete Check-Out for ' + memberName;
          } else {
            // Already completed today
            if (bannerLabel) bannerLabel.textContent = 'Completed for ' + memberName + ':';
            if (bannerPill) { bannerPill.textContent = 'Completed Today'; bannerPill.style.background = 'var(--warning-10, rgba(245,158,11,0.1))'; bannerPill.style.color = 'var(--warning)'; }
            if (checkinInput) { checkinInput.value = convertToTimeInput(rec.checkIn); }
            if (checkoutInput) { checkoutInput.value = convertToTimeInput(rec.checkOut); checkoutInput.style.background = 'var(--bg)'; }
            if (checkinHint) checkinHint.innerHTML = 'Checked in at <strong>' + rec.checkIn + '</strong>';
            if (checkoutHint) checkoutHint.innerHTML = 'Checked out at <strong>' + rec.checkOut + '</strong>';
            if (statusSelect && rec.status) statusSelect.value = rec.status;
            if (confirmBtn) confirmBtn.textContent = 'Save Changes for ' + memberName;
          }
        });
      }, 50);
    }
  };

  window.deleteAttendanceRecord = function (recordId) {
    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_remove');
    const myEmpId = resolveCurrentUserEmpId();

    const record = teamAttendance.find(r => r.id === recordId);
    if (!record) return;

    if (!isAdmin) {
      if (window.VerdeToast) window.VerdeToast.error('Only administrators can delete attendance.');
      return;
    }
    if (window.VerdeModal && window.VerdeModal.delete) {
      window.VerdeModal.delete(
        'Delete Record',
        'Are you sure you want to delete this attendance record?',
        function () {
          teamAttendance = teamAttendance.filter(r => r.id !== recordId);
          saveAttendanceData();
          if (window.verdeSupabase) {
            window.verdeSupabase.from('team_attendance').delete().eq('id', recordId).catch(function (err) {
              console.warn('[VERDE OS] Error deleting attendance from Supabase:', err);
            });
          }
          if (window.verdeFirestore) {
            window.verdeFirestore.collection('team_attendance').doc(recordId).delete().catch(err => {
              console.warn('[VERDE OS] Error deleting attendance from Firestore:', err);
            });
          }
          renderAttendanceTable();
          renderAttendanceKPIs();
          if (window.VerdeToast) window.VerdeToast.success('Record deleted.');
          if (window.VerdeServices && window.VerdeServices.Notifications) {
            window.VerdeServices.Notifications.addNotification('Attendance Record Deleted', 'Attendance record for ' + (record.date || 'date') + ' was deleted', { type: 'team', soundType: 'warning', url: '/app/team/index.html' });
          }
        }
      );
    }
  };

  window.quickCheckOutAttendance = function (recordId) {
    const rec = (teamAttendance || []).find(r => r.id === recordId);
    if (!rec) return;
    const now = new Date();
    const curMinsQ = now.getHours() * 60 + now.getMinutes();

    if (curMinsQ < (9 * 60 + 55)) {
      if (window.VerdeToast) window.VerdeToast.warning('Check-out cannot be marked before 9:55 AM.');
      return;
    }
    if (curMinsQ > (17 * 60 + 55)) {
      if (window.VerdeToast) window.VerdeToast.warning('Check-out cannot be marked after 5:55 PM. Office hours end at 6:00 PM.');
      return;
    }

    const nowTimeStr = formatAMPM(now);
    const rawNow = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    let hoursStr = '--';
    if (rec.checkIn && rec.checkIn !== '--') {
      const rawCheckin = convertToTimeInput(rec.checkIn);
      if (rawCheckin) {
        const t1 = rawCheckin.split(':');
        const t2 = rawNow.split(':');
        let m1 = parseInt(t1[0]) * 60 + parseInt(t1[1]);
        let m2 = parseInt(t2[0]) * 60 + parseInt(t2[1]);
        if (m2 < m1) m2 += 24 * 60;
        const diff = m2 - m1;
        hoursStr = `${Math.floor(diff / 60)}h ${diff % 60}m`;
      }
    }

    const emp = teamEmployees.find(e => e.id === rec.empId);
    const empName = emp ? emp.name : (rec.employeeName || rec.empId);

    function doCheckOut() {
      rec.checkOut = nowTimeStr;
      rec.hours = hoursStr !== '--' ? hoursStr : '0h 0m';
      rec.status = rec.status || 'Present';
      saveAttendanceData(rec);
      renderAttendanceTable();
      renderAttendanceKPIs();
      if (window.VerdeToast) window.VerdeToast.success('Check-out completed for ' + empName + ' (' + nowTimeStr + ').');
      if (window.VerdeServices && window.VerdeServices.Notifications) {
        window.VerdeServices.Notifications.addNotification('Attendance Check-Out', empName + ' checked out at ' + nowTimeStr + ' (' + rec.hours + ' worked)', { type: 'team', soundType: 'success', url: '/app/team/index.html' });
      }
    }

    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: 'Register Work Check-Out',
        body: `
          <div style="font-size:13px; line-height:1.5;">
            Confirm check-out for <strong>${empName}</strong>?
            <div style="margin-top:14px; background:var(--bg-2); border:1px solid var(--border); border-radius:10px; padding:12px 14px; display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div><span style="color:var(--text-3); font-size:11px; text-transform:uppercase; font-weight:700;">Check-In:</span><br><strong>${rec.checkIn}</strong></div>
              <div><span style="color:var(--text-3); font-size:11px; text-transform:uppercase; font-weight:700;">Check-Out:</span><br><strong style="color:var(--primary);">${nowTimeStr}</strong></div>
              <div style="grid-column:1 / -1;"><span style="color:var(--text-3); font-size:11px; text-transform:uppercase; font-weight:700;">Calculated Hours:</span><br><strong style="color:var(--success); font-size:14px;">${hoursStr}</strong></div>
            </div>
          </div>
        `,
        confirmText: 'Complete Check-Out',
        confirmClass: 'btn-primary',
        cancelText: 'Cancel',
        onConfirm: doCheckOut
      });
    } else {
      doCheckOut();
    }
  };

  function formatAMPM(date) {
    let hours = date.getHours();
    let minutes = date.getMinutes();
    let ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    minutes = minutes < 10 ? '0' + minutes : minutes;
    return hours + ':' + minutes + ' ' + ampm;
  }

  function convertToTimeInput(timeStr) {
    if (!timeStr || timeStr === '--') return '';
    const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!match) return '';
    let h = parseInt(match[1]);
    const m = match[2];
    const ampm = match[3].toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return (h < 10 ? '0' + h : h) + ':' + m;
  }

  function switchTeamTab(targetId) {
    if (!targetId) return;
    try {
      const tabs = document.querySelectorAll('.team-main-tab');
      const views = document.querySelectorAll('.view-content');
      tabs.forEach(function (t) {
        if (t.getAttribute('data-target') === targetId) t.classList.add('active');
        else t.classList.remove('active');
      });
      views.forEach(function (v) {
        if (v.id === targetId) v.classList.add('active');
        else v.classList.remove('active');
      });
    } catch (e) {
      console.warn('[VERDE OS] Tab toggle DOM warning:', e);
    }
    try {
      if (targetId === 'view-attendance') {
        if (typeof setupAttendanceControls === 'function') setupAttendanceControls();
        if (typeof renderAttendanceKPIs === 'function') renderAttendanceKPIs();
        if (typeof renderAttendanceTable === 'function') renderAttendanceTable();
      } else if (targetId === 'view-payroll') {
        if (typeof renderPayrollKPIs === 'function') renderPayrollKPIs();
        if (typeof renderPayrollTable === 'function') renderPayrollTable();
      } else if (targetId === 'view-directory') {
        if (typeof renderTeamDirectory === 'function') renderTeamDirectory();
        if (typeof renderPerformanceOverview === 'function') renderPerformanceOverview();
      } else if (targetId === 'view-leave') {
        if (typeof renderLeaveKPIs === 'function') renderLeaveKPIs();
        if (typeof renderLeaveTable === 'function') renderLeaveTable();
      }
    } catch (e) {
      console.warn('[VERDE OS] Tab render warning:', e);
    }
  }
  window.switchTeamTab = switchTeamTab;

  window.toggleAttendanceTodayFilter = function () {
    if (window.attCurrentPeriod === 'today') {
      window.setAttendancePeriodFilter('all');
    } else {
      window.setAttendancePeriodFilter('today');
    }
  };

  window.clearAttendanceDateFilter = function () {
    const attDateInput = document.getElementById('attendance-date-filter');
    if (attDateInput) {
      attDateInput.value = '';
    }
    window.attCurrentPeriod = 'all';
    renderAttendanceTable();
  };

  window.setAttendanceDateFilterToday = function () {
    const attDateInput = document.getElementById('attendance-date-filter');
    if (attDateInput) {
      attDateInput.value = getLocalDateString();
    }
    renderAttendanceTable();
  };

  function setupAttendanceControls() {
    const wrap = document.getElementById('att-period-dropdown-wrap');
    const btn = document.getElementById('att-period-dropdown-btn');
    const menu = document.getElementById('att-period-menu');

    if (btn && !btn._dropdownAttached) {
      btn._dropdownAttached = true;

      // Click to toggle dropdown menu (scroll down)
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!wrap) return;
        const isOpen = wrap.classList.toggle('open');
        btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });

      // Mouse wheel to roll / scroll down through periods
      btn.addEventListener('wheel', function (e) {
        e.preventDefault();
        e.stopPropagation();
        const current = window.attCurrentPeriod || 'all';
        let idx = PERIOD_SEQUENCE.indexOf(current);
        if (idx === -1) idx = 0;

        if (e.deltaY > 0) {
          // Scroll down -> next period
          idx = (idx + 1) % PERIOD_SEQUENCE.length;
          window.setAttendancePeriodFilter(PERIOD_SEQUENCE[idx], 'down');
        } else if (e.deltaY < 0) {
          // Scroll up -> previous period
          idx = (idx - 1 + PERIOD_SEQUENCE.length) % PERIOD_SEQUENCE.length;
          window.setAttendancePeriodFilter(PERIOD_SEQUENCE[idx], 'up');
        }
      }, { passive: false });

      // Keyboard navigation (ArrowDown/ArrowUp, Enter)
      btn.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          const current = window.attCurrentPeriod || 'all';
          let idx = PERIOD_SEQUENCE.indexOf(current);
          if (idx === -1) idx = 0;
          idx = (idx + 1) % PERIOD_SEQUENCE.length;
          window.setAttendancePeriodFilter(PERIOD_SEQUENCE[idx], 'down');
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          const current = window.attCurrentPeriod || 'all';
          let idx = PERIOD_SEQUENCE.indexOf(current);
          if (idx === -1) idx = 0;
          idx = (idx - 1 + PERIOD_SEQUENCE.length) % PERIOD_SEQUENCE.length;
          window.setAttendancePeriodFilter(PERIOD_SEQUENCE[idx], 'up');
        }
      });
    }

    // Click outside to close dropdown
    if (wrap && !document._attPeriodOutsideClick) {
      document._attPeriodOutsideClick = true;
      document.addEventListener('click', function (e) {
        const openWrap = document.getElementById('att-period-dropdown-wrap');
        if (openWrap && openWrap.classList.contains('open')) {
          if (!openWrap.contains(e.target)) {
            openWrap.classList.remove('open');
            const openBtn = document.getElementById('att-period-dropdown-btn');
            if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
          }
        }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          const openWrap = document.getElementById('att-period-dropdown-wrap');
          if (openWrap && openWrap.classList.contains('open')) {
            openWrap.classList.remove('open');
            const openBtn = document.getElementById('att-period-dropdown-btn');
            if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
          }
        }
      });
    }

    // Menu item selection
    if (menu && !menu._itemsAttached) {
      menu._itemsAttached = true;
      menu.querySelectorAll('.att-period-item').forEach(item => {
        item.addEventListener('click', function (e) {
          e.stopPropagation();
          const period = item.getAttribute('data-period');
          const current = window.attCurrentPeriod || 'all';
          const fromIdx = PERIOD_SEQUENCE.indexOf(current);
          const toIdx = PERIOD_SEQUENCE.indexOf(period);
          const dir = toIdx >= fromIdx ? 'down' : 'up';

          window.setAttendancePeriodFilter(period, dir);
          if (wrap) wrap.classList.remove('open');
          if (btn) btn.setAttribute('aria-expanded', 'false');
        });
      });
    }

    const btnAttClear = document.getElementById('btn-att-clear-date');
    if (btnAttClear) {
      btnAttClear.onclick = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        window.clearAttendanceDateFilter();
      };
    }

    const attDateInput = document.getElementById('attendance-date-filter');
    if (attDateInput) {
      attDateInput.onchange = function () {
        window.handleAttendanceDateChange();
      };
      attDateInput.oninput = function () {
        window.handleAttendanceDateChange();
      };
    }

    const attSearch = document.getElementById('attendance-search-input');
    if (attSearch) {
      attSearch.oninput = function () {
        renderAttendanceTable();
      };
    }
  }
  window.setupAttendanceControls = setupAttendanceControls;

  function setupTeamTabs() {
    const tabs = document.querySelectorAll('.team-main-tab');
    tabs.forEach(function (tab) {
      tab.onclick = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        const targetId = tab.getAttribute('data-target');
        if (targetId) switchTeamTab(targetId);
      };
    });
    setupAttendanceControls();
    // Check URL hash or query param on init
    try {
      const hash = (window.location.hash || '').toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab') || (hash.includes('attendance') ? 'view-attendance' : hash.includes('payroll') ? 'view-payroll' : hash.includes('leave') ? 'view-leave' : null);
      if (tabParam) {
        const fullTabId = tabParam.startsWith('view-') ? tabParam : ('view-' + tabParam);
        switchTeamTab(fullTabId);
      }
    } catch (e) { }
  }

  function initTeamWorkspace() {
    setupTeamTabs();
    setupAttendanceControls();
    loadTeamData();
    loadAttendanceData();
    loadLeaveData();
    loadPayrollData();
    if (typeof applyAutoCheckout === 'function') {
      applyAutoCheckout(teamAttendance);
    }
    function initializeTables() {
      if (!window.VERDE_PERMISSIONS) {
        setTimeout(initializeTables, 100);
        return;
      }
      renderTeamDirectory();
      renderAttendanceTable();
      renderAttendanceKPIs();
      renderLeaveTable();
      renderLeaveKPIs();
      renderPayrollTable();
      renderPayrollKPIs();
      renderPerformanceOverview();
    }
    initializeTables();

    window.addEventListener('verde:team-updated', function (e) {
      if (Array.isArray(e.detail) && e.detail.length > 0) {
        teamEmployees = e.detail;
        loadTeamData();
        renderTeamDirectory();
        if (typeof updateDashboardKPIs === 'function') updateDashboardKPIs();
      }
    });

    window.addEventListener('verde:workspaces-updated', function () {
      loadTeamData();
      renderTeamDirectory();
      if (typeof updateDashboardKPIs === 'function') updateDashboardKPIs();
    });

    window.addEventListener('verde:leaves-updated', function (e) {
      if (Array.isArray(e.detail)) {
        teamLeaves = e.detail;
        renderLeaveTable();
        renderLeaveKPIs();
        renderTeamDirectory();
        if (typeof updateDashboardKPIs === 'function') updateDashboardKPIs();
      }
    });

    window.addEventListener('verde:attendance-updated', function (e) {
      if (Array.isArray(e.detail)) {
        teamAttendance = e.detail;
        if (typeof applyAutoCheckout === 'function') {
          applyAutoCheckout(teamAttendance);
        }
        renderAttendanceTable();
        renderAttendanceKPIs();
        renderPerformanceOverview();
      }
    });

    window.addEventListener('verde:tasks-updated', function () {
      renderPerformanceOverview();
    });

    window.addEventListener('storage', function (e) {
      if (!e.key || e.key === 'verde_os_tasks' || e.key === 'verde_os_team_attendance' || e.key === 'verde_os_team_employees') {
        renderPerformanceOverview();
      }
    });

    // ── AUTOMATIC 5:00 PM ATTENDANCE CHECKOUT HEARTBEAT ──
    setInterval(function () {
      try {
        if (typeof applyAutoCheckout === 'function') {
          const mod = applyAutoCheckout(teamAttendance);
          if (mod) {
            renderAttendanceTable();
            renderAttendanceKPIs();
            renderPerformanceOverview();
          }
        }
      } catch (e) { }
    }, 30000);

    window.addEventListener('verde:payroll-updated', function (e) {
      if (Array.isArray(e.detail)) {
        teamPayroll = e.detail.map(normalizePayrollRecord);
        renderPayrollTable();
        renderPayrollKPIs();
      }
    });

    function fetchTeamFromFirestore() {
      if (!window.verdeFirestore) {
        setTimeout(fetchTeamFromFirestore, 200);
        return;
      }
      window.verdeFirestore.collection('team_employees').get().then(function (snapshot) {
        if (!snapshot.empty) {
          let delIds = [];
          try { delIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
          if (!Array.isArray(delIds)) delIds = [];
          var items = [];
          snapshot.forEach(function (doc) {
            var d = doc.data();
            if (d && d.id && delIds.indexOf(d.id) === -1 && !d.isDeleted) items.push(d);
          });
          if (items.length > 0 && teamEmployees.length === 0) {
            teamEmployees = items;
            localStorage.setItem('verde_os_team_employees', JSON.stringify(items));
            loadTeamData();
            renderTeamDirectory();
            renderAttendanceTable();
            renderAttendanceKPIs();
            if (typeof updateDashboardKPIs === 'function') updateDashboardKPIs();
          }
        } else {
          saveTeamData();
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Direct Firestore team fetch error:', err);
      });
    }
    fetchTeamFromFirestore();

    function fetchLeavesFromFirestore() {
      if (!window.verdeFirestore) {
        setTimeout(fetchLeavesFromFirestore, 200);
        return;
      }
      window.verdeFirestore.collection('team_leaves').get().then(function (snapshot) {
        if (!snapshot.empty) {
          var items = [];
          snapshot.forEach(function (doc) {
            items.push(doc.data());
          });
          if (items.length > 0) {
            teamLeaves = items;
            localStorage.setItem('verde_os_team_leaves', JSON.stringify(items));
            renderLeaveTable();
            renderLeaveKPIs();
            renderTeamDirectory();
            if (typeof updateDashboardKPIs === 'function') updateDashboardKPIs();
          }
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Direct Firestore leaves fetch error:', err);
      });
    }
    fetchLeavesFromFirestore();

    function fetchAttendanceFromCloud(attempts) {
      attempts = attempts || 0;

      // 1. Direct native REST query to Supabase (instant, zero library wait, works in all webviews/PWAs)
      var sbConfig = window.VERDE_SUPABASE_CONFIG || {
        url: 'https://jsabkdspqhfuaievmwie.supabase.co',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzYWJrZHNwcWhmdWFpZXZtd2llIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTEwOTEyOTAsImV4cCI6MjEwNjY2NzI5MH0.2j2v5tfcEi32QTNBgke8rSYKtl7ftavvR_vZA9WiVqQ'
      };
      if (sbConfig && sbConfig.url && sbConfig.anonKey) {
        fetch(sbConfig.url + '/rest/v1/team_attendance?select=*', {
          headers: {
            'apikey': sbConfig.anonKey,
            'Authorization': 'Bearer ' + sbConfig.anonKey
          }
        }).then(function (r) { return r.json(); }).then(function (data) {
          if (Array.isArray(data) && data.length > 0) {
            applyRemoteAttendanceList(data);
          }
        }).catch(function (e) { });
      }

      // 2. Prioritize Supabase Realtime client
      if (window.verdeSupabase) {
        window.verdeSupabase.from('team_attendance').select('*').then(function (res) {
          if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
            applyRemoteAttendanceList(res.data);
            return;
          }
          fetchFromFirestoreFallback();
        }).catch(function (err) {
          console.warn('[VERDE OS] Supabase initial attendance fetch error:', err);
          fetchFromFirestoreFallback();
        });
        return;
      }

      if (attempts < 25) {
        setTimeout(function () { fetchAttendanceFromCloud(attempts + 1); }, 200);
        return;
      }

      fetchFromFirestoreFallback();

      function fetchFromFirestoreFallback() {
        if (!window.verdeFirestore || window.verdeFirestoreQuotaExceeded) return;
        window.verdeFirestore.collection('team_attendance').get().then(function (snapshot) {
          if (!snapshot.empty) {
            var items = [];
            snapshot.forEach(function (doc) {
              var d = doc.data();
              if (d) {
                d.id = d.id || doc.id;
                items.push(d);
              }
            });
            if (items.length > 0) {
              items.sort(function (a, b) {
                return (b.id || '').localeCompare(a.id || '');
              });

              var uniqueMap = {};
              items.forEach(function (it) {
                if (it && it.empId && it.date) {
                  var key = it.empId + '|' + it.date;
                  if (!uniqueMap[key]) {
                    uniqueMap[key] = it;
                  }
                }
              });
              (teamAttendance || []).forEach(function (loc) {
                if (loc && loc.empId && loc.date) {
                  var key = loc.empId + '|' + loc.date;
                  if (!uniqueMap[key]) {
                    uniqueMap[key] = loc;
                  }
                }
              });
              teamAttendance = Object.values(uniqueMap);
              localStorage.setItem('verde_os_team_attendance', JSON.stringify(teamAttendance));
              renderAttendanceTable();
              renderAttendanceKPIs();
              renderPerformanceOverview();
              updateAttendanceCloudStatus(true);
              flushPendingAttendance();
            }
          }
        }).catch(function (err) {
          console.warn('[VERDE OS] Direct Firestore attendance fetch error:', err);
          var isQuota = err && (err.code === 'resource-exhausted' || (err.message && err.message.includes('Quota exceeded')));
          if (isQuota) {
            window.verdeFirestoreQuotaExceeded = true;
            if (!window.verdeSupabase) updateAttendanceCloudStatus(false, 'Quota Paused');
          }
        });
      }
    }
    fetchAttendanceFromCloud();

    function setupRealtimeAttendanceSync() {
      if (window.verdeFirestore) {
        try {
          window.verdeFirestore.collection('team_attendance').onSnapshot(function (snapshot) {
            if (snapshot && !snapshot.empty) {
              var items = [];
              snapshot.forEach(function (doc) {
                var d = doc.data();
                if (d) {
                  d.id = d.id || doc.id;
                  items.push(d);
                }
              });
              if (items.length > 0) {
                items.sort(function (a, b) {
                  return (b.id || '').localeCompare(a.id || '');
                });

                var uniqueMap = {};
                items.forEach(function (it) {
                  if (it && it.empId && it.date) {
                    var key = it.empId + '|' + it.date;
                    if (!uniqueMap[key]) {
                      uniqueMap[key] = it;
                    }
                  }
                });
                (teamAttendance || []).forEach(function (loc) {
                  if (loc && loc.empId && loc.date) {
                    var key = loc.empId + '|' + loc.date;
                    if (!uniqueMap[key]) {
                      uniqueMap[key] = loc;
                    }
                  }
                });
                teamAttendance = Object.values(uniqueMap);
                localStorage.setItem('verde_os_team_attendance', JSON.stringify(teamAttendance));
                renderAttendanceTable();
                renderAttendanceKPIs();
                renderPerformanceOverview();
                updateAttendanceCloudStatus(true);
              }
            }
          }, function (err) {
            console.warn('[VERDE OS] Realtime attendance onSnapshot error:', err);
            var isQuota = err && (err.code === 'resource-exhausted' || (err.message && err.message.includes('Quota exceeded')));
            if (isQuota) {
              window.verdeFirestoreQuotaExceeded = true;
              if (!window.verdeSupabase) updateAttendanceCloudStatus(false, 'Quota Paused');
            }
          });
        } catch (e) {
          console.warn('[VERDE OS] Failed to attach attendance onSnapshot:', e);
        }
      } else {
        setTimeout(setupRealtimeAttendanceSync, 300);
      }

      function handleAttendanceUpdate() {
        const stored = localStorage.getItem('verde_os_team_attendance');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) {
              const uniqueMap = {};
              const sortedParsed = [...parsed].sort((a, b) => (b.id || '').localeCompare(a.id || ''));
              sortedParsed.forEach(function (p) {
                if (p && p.empId && p.date) {
                  const key = p.empId + '|' + p.date;
                  if (!uniqueMap[key]) uniqueMap[key] = p;
                }
              });
              (teamAttendance || []).forEach(function (r) {
                if (r && r.empId && r.date) {
                  const key = r.empId + '|' + r.date;
                  if (!uniqueMap[key]) uniqueMap[key] = r;
                }
              });
              teamAttendance = Object.values(uniqueMap);
              renderAttendanceTable();
              renderAttendanceKPIs();
              renderPerformanceOverview();
              updateAttendanceCloudStatus(true, 'Supabase Realtime');
            }
          } catch (e) { }
        }
      }

      window.addEventListener('verde:supabase-ready', function () {
        fetchAttendanceFromCloud(0);
      });
      window.addEventListener('verde:attendance-updated', function (e) {
        if (e && Array.isArray(e.detail) && e.detail.length > 0) {
          applyRemoteAttendanceList(e.detail);
        } else {
          handleAttendanceUpdate();
        }
      });
      window.addEventListener('storage', function (e) {
        if (e.key === 'verde_os_team_attendance') {
          handleAttendanceUpdate();
        }
      });
      window.addEventListener('focus', handleAttendanceUpdate);
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) handleAttendanceUpdate();
      });

      setInterval(handleAttendanceUpdate, 10000);
    }
    setupRealtimeAttendanceSync();

    function fetchTasksFromFirestore() {
      if (!window.verdeFirestore) {
        setTimeout(fetchTasksFromFirestore, 300);
        return;
      }
      window.verdeFirestore.collection('tasks').get().then(function (snapshot) {
        if (!snapshot.empty) {
          var items = [];
          snapshot.forEach(function (doc) {
            var d = doc.data();
            if (d) {
              d.id = d.id || doc.id;
              items.push(d);
            }
          });
          if (items.length > 0) {
            localStorage.setItem('verde_os_tasks', JSON.stringify(items));
            renderPerformanceOverview();
          }
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Direct Firestore tasks fetch error:', err);
      });

      try {
        window.verdeFirestore.collection('tasks').onSnapshot(function (snapshot) {
          if (snapshot && !snapshot.empty) {
            var items = [];
            snapshot.forEach(function (doc) {
              var d = doc.data();
              if (d) {
                d.id = d.id || doc.id;
                items.push(d);
              }
            });
            if (items.length > 0) {
              localStorage.setItem('verde_os_tasks', JSON.stringify(items));
              renderPerformanceOverview();
            }
          }
        });
      } catch (e) { }
    }
    fetchTasksFromFirestore();

    function fetchPayrollFromFirestore() {
      if (!window.verdeFirestore) {
        setTimeout(fetchPayrollFromFirestore, 200);
        return;
      }
      window.verdeFirestore.collection('finance_payroll').get().then(function (snapshot) {
        if (!snapshot.empty) {
          var items = [];
          snapshot.forEach(function (doc) {
            items.push(doc.data());
          });
          if (items.length > 0) {
            teamPayroll = items.map(normalizePayrollRecord);
            localStorage.setItem('verde_os_team_payroll', JSON.stringify(teamPayroll));
            renderPayrollTable();
            renderPayrollKPIs();
          }
        }
      }).catch(function (err) {
        console.warn('[VERDE OS] Direct Firestore payroll fetch error:', err);
      });
    }
    fetchPayrollFromFirestore();

    // 1. Search Filter for Employee Directory
    const searchInput = document.getElementById('team-search-input');

    if (searchInput) {
      searchInput.addEventListener('input', function (e) {
        const query = e.target.value.toLowerCase().trim();
        const memberCards = document.querySelectorAll('.team-dir-card');
        memberCards.forEach(card => {
          const text = card.textContent.toLowerCase();
          if (text.includes(query)) {
            card.style.display = '';
          } else {
            card.style.display = 'none';
          }
        });
      });
    }

    // 2. Action Buttons Triggers
    const btnInvite = document.getElementById('btn-invite-member-main');
    if (btnInvite) {
      btnInvite.addEventListener('click', function () {
        alert('Team Workspace: Opening Team Member Invitation Modal...');
      });
    }

    const btnExport = document.getElementById('btn-export-team');
    if (btnExport) {
      btnExport.addEventListener('click', function () {
        alert('Team Workspace: Exporting Team Roster to CSV...');
      });
    }

    setupTeamTabs();

    // Attendance Calendar Date Filter & Member Search Handlers
    const attDateInput = document.getElementById('attendance-date-filter');
    if (attDateInput) {
      attDateInput.addEventListener('change', function () {
        renderAttendanceTable();
      });
      attDateInput.addEventListener('input', function () {
        renderAttendanceTable();
      });
    }

    const btnAttToday = document.getElementById('btn-att-today');
    if (btnAttToday) {
      btnAttToday.addEventListener('click', function (e) {
        if (e && e.preventDefault) e.preventDefault();
        window.setAttendancePeriodFilter('today');
      });
    }

    const btnAttClear = document.getElementById('btn-att-clear-date');
    if (btnAttClear) {
      btnAttClear.addEventListener('click', function () {
        if (attDateInput) {
          attDateInput.value = '';
          renderAttendanceTable();
        }
      });
    }

    const btnAttAll = document.getElementById('btn-att-all');
    if (btnAttAll) {
      btnAttAll.addEventListener('click', function () {
        if (attDateInput) {
          attDateInput.value = '';
          renderAttendanceTable();
        }
      });
    }

    const attSearch = document.getElementById('attendance-search-input');
    if (attSearch) {
      attSearch.addEventListener('input', function () {
        renderAttendanceTable();
      });
    }

    window.clearAttendanceDateFilter = function () {
      if (attDateInput) {
        attDateInput.value = '';
        renderAttendanceTable();
      }
    };

    window.setAttendanceDateFilterToday = function () {
      if (attDateInput) {
        attDateInput.value = getLocalDateString();
        renderAttendanceTable();
      }
    };

    const lvSearch = document.getElementById('leave-search-input');
    if (lvSearch) {
      lvSearch.addEventListener('input', function (e) {
        const q = e.target.value.toLowerCase().trim();
        const rows = document.querySelectorAll('#leave-table-body tr');
        rows.forEach(r => {
          const text = r.textContent.toLowerCase();
          r.style.display = text.includes(q) ? '' : 'none';
        });
      });
    }

    const prSearch = document.getElementById('payroll-search-input');
    if (prSearch) {
      prSearch.addEventListener('input', function (e) {
        const q = e.target.value.toLowerCase().trim();
        const rows = document.querySelectorAll('#payroll-table-body tr');
        rows.forEach(r => {
          const text = r.textContent.toLowerCase();
          r.style.display = text.includes(q) ? '' : 'none';
        });
      });
    }
  }

  window.openAddEmployeeModal = function (editEmpId = null) {
    if (editEmpId && window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('team_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    if (!editEmpId && window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('team_add')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    let editEmp = null;
    if (editEmpId) {
      editEmp = teamEmployees.find(e => e.id === editEmpId);
      if (!editEmp) return;
    }
    const formHtml = `
      <style>
        .emp-form-section { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid var(--border); }
        .emp-form-section:last-child { border-bottom: none; margin-bottom: 0; padding-bottom: 0; }
        .emp-form-section-title { font-size: 14px; font-weight: 800; color: var(--text-1); margin-bottom: 16px; text-transform: uppercase; letter-spacing: 0.5px; }
        .emp-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        .emp-form-group { display: flex; flex-direction: column; gap: 6px; }
        .emp-form-group.full { grid-column: span 2; }
        .emp-form-label { font-size: 12px; font-weight: 700; color: var(--text-3); text-transform: uppercase; }
        .emp-form-label.req::after { content: '*'; color: var(--danger); margin-left: 4px; }
        .emp-form-input { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; outline: none; background: var(--bg); color: var(--text-1); font-family: inherit; font-size: 13px; transition: border-color 0.2s; }
        .emp-form-input:focus { border-color: var(--primary); }
        .emp-form-error { font-size: 11px; color: var(--danger); display: none; margin-top: 2px; }
      </style>
      <div style="max-height: 60vh; overflow-y: auto; padding-right: 8px;" id="add-emp-scroll-container">
        
        <!-- 1. Personal Information -->
        <div class="emp-form-section">
          <div class="emp-form-section-title">Personal Information</div>
          <div class="emp-form-grid">
            ${editEmp ? `
            <div class="emp-form-group full">
              <label class="emp-form-label">Member ID</label>
              <input type="text" class="emp-form-input" value="${editEmp.id}" readonly style="background: var(--bg-2); cursor: not-allowed;" />
            </div>
            ` : ''}
            <div class="emp-form-group">
              <label class="emp-form-label req">First Name</label>
              <input type="text" class="emp-form-input" id="emp-fn" placeholder="John" />
              <div class="emp-form-error" id="err-fn">First Name is required.</div>
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label req">Last Name</label>
              <input type="text" class="emp-form-input" id="emp-ln" placeholder="Doe" />
              <div class="emp-form-error" id="err-ln">Last Name is required.</div>
            </div>
            <div class="emp-form-group full">
              <label class="emp-form-label">Profile Photo URL (Optional)</label>
              <input type="text" class="emp-form-input" id="emp-photo" placeholder="https://..." />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Gender</label>
              <select class="emp-form-input" id="emp-gender">
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-Binary">Non-Binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Date of Birth</label>
              <input type="date" class="emp-form-input" id="emp-dob" />
            </div>
          </div>
        </div>

        <!-- 2. Work Information -->
        <div class="emp-form-section">
          <div class="emp-form-section-title">Work Information</div>
          <div class="emp-form-grid">
            <div class="emp-form-group">
              <label class="emp-form-label req">Department</label>
              <select class="emp-form-input" id="emp-dept">
                <option value="">Select Department</option>
                <option value="Executive">Executive</option>
                <option value="Engineering">Engineering</option>
                <option value="Design">Design</option>
                <option value="Marketing">Marketing</option>
                <option value="Sales">Sales</option>
                <option value="HR">HR</option>
                <option value="Finance">Finance</option>
                <option value="Operations">Operations</option>
              </select>
              <div class="emp-form-error" id="err-dept">Department is required.</div>
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label req">Designation / Job Title</label>
              <input type="text" class="emp-form-input" id="emp-role" placeholder="e.g. Senior Developer" />
              <div class="emp-form-error" id="err-role">Designation is required.</div>
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Employment Type</label>
              <select class="emp-form-input" id="emp-type">
                <option value="Full Time">Full Time</option>
                <option value="Part Time">Part Time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Reporting Manager</label>
              <input type="text" class="emp-form-input" id="emp-manager" placeholder="e.g. Shahim" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label req">Joining Date</label>
              <input type="date" class="emp-form-input" id="emp-join" />
              <div class="emp-form-error" id="err-join">Joining Date is required.</div>
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Employment Status</label>
              <select class="emp-form-input" id="emp-status">
                <option value="Active">Active</option>
                <option value="On Leave">On Leave</option>
                <option value="Probation">Probation</option>
                <option value="Resigned">Resigned</option>
              </select>
            </div>
          </div>
        </div>

        <!-- 3. Contact Information -->
        <div class="emp-form-section">
          <div class="emp-form-section-title">Contact Information</div>
          <div class="emp-form-grid">
            <div class="emp-form-group">
              <label class="emp-form-label req">Company Email</label>
              <input type="email" class="emp-form-input" id="emp-email" placeholder="john@verdelabs.com" />
              <div class="emp-form-error" id="err-email">Valid Email is required.</div>
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Personal Email</label>
              <input type="email" class="emp-form-input" id="emp-pemail" placeholder="john.doe@gmail.com" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label req">Phone Number</label>
              <input type="tel" class="emp-form-input" id="emp-phone" placeholder="+1 555-0123" />
              <div class="emp-form-error" id="err-phone">Valid Phone Number is required.</div>
            </div>
            <div class="emp-form-group"></div>
            <div class="emp-form-group">
              <label class="emp-form-label">Emergency Contact Name</label>
              <input type="text" class="emp-form-input" id="emp-em-name" placeholder="Jane Doe" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Emergency Contact Number</label>
              <input type="tel" class="emp-form-input" id="emp-em-phone" placeholder="+1 555-0124" />
            </div>
          </div>
        </div>

        <!-- 4. Address -->
        <div class="emp-form-section">
          <div class="emp-form-section-title">Address</div>
          <div class="emp-form-grid">
            <div class="emp-form-group full">
              <label class="emp-form-label">Address Line</label>
              <input type="text" class="emp-form-input" id="emp-addr" placeholder="123 Main St, Apt 4B" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">City</label>
              <input type="text" class="emp-form-input" id="emp-city" placeholder="New York" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">State</label>
              <input type="text" class="emp-form-input" id="emp-state" placeholder="NY" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Country</label>
              <input type="text" class="emp-form-input" id="emp-country" placeholder="USA" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">PIN / Zip Code</label>
              <input type="text" class="emp-form-input" id="emp-pin" placeholder="10001" />
            </div>
          </div>
        </div>

        <!-- 5. Professional Details -->
        <div class="emp-form-section">
          <div class="emp-form-section-title">Professional Details</div>
          <div class="emp-form-grid">
            <div class="emp-form-group full">
              <label class="emp-form-label">Skills (Comma separated)</label>
              <input type="text" class="emp-form-input" id="emp-skills" placeholder="JavaScript, React, Node.js" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Experience (Years)</label>
              <input type="number" class="emp-form-input" id="emp-exp" placeholder="5" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Education</label>
              <input type="text" class="emp-form-input" id="emp-edu" placeholder="B.S. Computer Science" />
            </div>
            <div class="emp-form-group full">
              <label class="emp-form-label">Certifications</label>
              <input type="text" class="emp-form-input" id="emp-certs" placeholder="AWS Certified, PMP" />
            </div>
            <div class="emp-form-group full">
              <label class="emp-form-label">Notes</label>
              <textarea class="emp-form-input" id="emp-notes" placeholder="Any additional notes..." rows="2"></textarea>
            </div>
          </div>
        </div>

        <!-- 6. Salary Information -->
        <div class="emp-form-section">
          <div class="emp-form-section-title">Salary & Banking Information</div>
          <div class="emp-form-grid">
            <div class="emp-form-group">
              <label class="emp-form-label">Monthly Salary (INR)</label>
              <input type="number" class="emp-form-input" id="emp-salary" placeholder="50000" />
              <div class="emp-form-error" id="err-salary">Salary must be numeric.</div>
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Bank Account Number</label>
              <input type="text" class="emp-form-input" id="emp-bank" placeholder="Account Number" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">IFSC Code</label>
              <input type="text" class="emp-form-input" id="emp-ifsc" placeholder="IFSC Code" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">PAN Number</label>
              <input type="text" class="emp-form-input" id="emp-pan" placeholder="ABCDE1234F" />
            </div>
            <div class="emp-form-group">
              <label class="emp-form-label">Aadhaar Number</label>
              <input type="text" class="emp-form-input" id="emp-aadhaar" placeholder="1234 5678 9012" />
            </div>
          </div>
        </div>
      </div>
    `;

    if (window.VerdeModal && window.VerdeModal.create) {
      window.VerdeModal.create(editEmp ? 'Edit Member' : 'Add Member', formHtml, function () { });

      setTimeout(() => {
        const modals = document.querySelectorAll('.modal-overlay.active');
        if (!modals.length) return;
        const modal = modals[modals.length - 1];
        const confirmBtn = modal.querySelector('.modal-confirm-btn');
        if (!confirmBtn) return;

        const newBtn = confirmBtn.cloneNode(true);
        confirmBtn.parentNode.replaceChild(newBtn, confirmBtn);

        if (editEmp) {
          const setVal = (id, val) => { const el = document.getElementById(id); if (el && val !== undefined) el.value = val; };
          setVal('emp-fn', editEmp.name ? editEmp.name.split(' ')[0] : '');
          setVal('emp-ln', editEmp.name ? editEmp.name.split(' ').slice(1).join(' ') : '');
          setVal('emp-photo', editEmp.avatarBg !== 'var(--primary)' ? editEmp.avatarBg : '');
          setVal('emp-gender', editEmp.gender || '');
          setVal('emp-dob', editEmp.dob || '');

          setVal('emp-dept', editEmp.department);
          setVal('emp-role', editEmp.role);
          setVal('emp-type', editEmp.employmentType || '');
          setVal('emp-status', editEmp.status);
          setVal('emp-join', editEmp.joinDate);

          setVal('emp-email', editEmp.email);
          setVal('emp-phone', editEmp.phone);
          setVal('emp-location', editEmp.location || '');

          setVal('emp-salary', editEmp.salary || '');
          setVal('emp-currency', editEmp.currency || 'USD');
          setVal('emp-bank', editEmp.bank || '');

          setVal('emp-skills', editEmp.skills ? editEmp.skills.join(', ') : '');
          setVal('emp-notes', editEmp.notes);
        }

        newBtn.addEventListener('click', function (e) {
          const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
          const fn = val('emp-fn');
          const ln = val('emp-ln');
          const dept = val('emp-dept');
          const role = val('emp-role');
          const join = val('emp-join');
          const email = val('emp-email');
          const phone = val('emp-phone');
          const salary = val('emp-salary');

          let hasError = false;
          const setError = (id, show) => {
            const el = document.getElementById(id);
            if (el) {
              el.style.display = show ? 'block' : 'none';
              if (show) {
                const input = el.previousElementSibling;
                if (input) input.style.borderColor = 'var(--danger)';
              } else {
                const input = el.previousElementSibling;
                if (input) input.style.borderColor = 'var(--border)';
              }
            }
            if (show) hasError = true;
          };

          setError('err-fn', !fn);
          setError('err-ln', !ln);
          setError('err-dept', !dept);
          setError('err-role', !role);
          setError('err-join', !join);

          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          let isEmailValid = email && emailRegex.test(email);
          if (isEmailValid) {
            const duplicateEmail = teamEmployees.find(e => e.email === email && (!editEmp || e.id !== editEmp.id));
            if (duplicateEmail) {
              isEmailValid = false;
              const errEmail = document.getElementById('err-email');
              if (errEmail) errEmail.textContent = 'Company Email is already in use by another member.';
            }
          } else {
            const errEmail = document.getElementById('err-email');
            if (errEmail) errEmail.textContent = 'Valid Company Email is required.';
          }
          setError('err-email', !isEmailValid);

          const phoneRegex = /^[\d\+\-\s\(\)]+$/;
          setError('err-phone', !phone || !phoneRegex.test(phone));

          if (salary !== '') {
            setError('err-salary', isNaN(Number(salary)));
          } else {
            setError('err-salary', false);
          }

          if (hasError) {
            if (window.VerdeToast) window.VerdeToast.error('Please correct the highlighted errors.');
            return; // Do not close modal
          }

          const statusVal = val('emp-status') || 'Active';

          if (editEmp) {
            editEmp.name = fn + ' ' + ln;
            editEmp.department = dept;
            editEmp.role = role;
            editEmp.status = statusVal;
            editEmp.joinDate = join;
            editEmp.email = email;
            editEmp.phone = phone;
            if (val('emp-photo')) editEmp.avatarBg = val('emp-photo');
            editEmp.skills = val('emp-skills') ? val('emp-skills').split(',').map(s => s.trim()) : [];
            editEmp.notes = val('emp-notes');
            editEmp.gender = val('emp-gender');
            editEmp.dob = val('emp-dob');
            editEmp.employmentType = val('emp-type');
            editEmp.location = val('emp-location');
            editEmp.salary = salary;
            editEmp.currency = val('emp-currency');
            editEmp.bank = val('emp-bank');

            saveTeamData();
            if (window.VerdeToast) window.VerdeToast.success('Member ' + editEmp.name + ' updated successfully.');
            if (window.VerdeServices && window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Member Updated', editEmp.name + ' details updated', { type: 'team', soundType: 'chime', url: '/app/team/index.html' });
            }

            modal.classList.remove('active');
            setTimeout(() => { if (modal.parentNode) modal.parentNode.removeChild(modal); }, 200);

            renderTeamDirectory();
          } else {
            const maxId = teamEmployees.reduce((max, e) => {
              if (e.id && e.id.startsWith('EMP-')) {
                const num = parseInt(e.id.replace('EMP-', ''), 10);
                return num > max ? num : max;
              }
              return max;
            }, 0);
            const newId = `EMP-${String(maxId + 1).padStart(3, '0')}`;

            const newEmp = {
              id: newId,
              name: fn + ' ' + ln,
              department: dept,
              role: role,
              status: statusVal,
              joinDate: join,
              email: email,
              phone: phone,
              avatarBg: val('emp-photo') || 'var(--primary)',
              skills: val('emp-skills') ? val('emp-skills').split(',').map(s => s.trim()) : [],
              notes: val('emp-notes'),
              gender: val('emp-gender'),
              dob: val('emp-dob'),
              employmentType: val('emp-type'),
              location: val('emp-location'),
              salary: salary,
              currency: val('emp-currency'),
              bank: val('emp-bank')
            };

            teamEmployees.push(newEmp);
            saveTeamData();

            if (window.VerdeToast) window.VerdeToast.success('Member ' + newEmp.name + ' added successfully.');
            if (window.VerdeServices && window.VerdeServices.Notifications) {
              window.VerdeServices.Notifications.addNotification('Team Member Added', newEmp.name + ' joined as ' + newEmp.role + ' (' + newEmp.department + ')', { type: 'team', soundType: 'success', url: '/app/team/index.html' });
            }

            modal.classList.remove('active');
            setTimeout(() => { if (modal.parentNode) modal.parentNode.removeChild(modal); }, 200);

            renderTeamDirectory();
          }

        });
      }, 10);
    } else {
      alert('Modal system missing!');
    }
  };

  window.openEmployeeProfile = function (empId) {
    const emp = teamEmployees.find(e => e.id === empId);
    if (!emp) {
      if (window.VerdeToast) window.VerdeToast.error('Member details not found.');
      return;
    }

    // Load tasks for member to calculate live metrics
    let allEmpTasks = [];
    try {
      const rawT = localStorage.getItem('verde_os_tasks');
      if (rawT) {
        const parsedT = JSON.parse(rawT);
        if (Array.isArray(parsedT)) {
          allEmpTasks = parsedT.filter(t => {
            if (!t || t.isDeleted || t.status === 'Archived') return false;
            const aId = String(t.assigneeId || '').trim().toLowerCase();
            const aName = String(t.assignee || t.assigneeName || '').trim().toLowerCase();
            const eId = String(emp.id || '').trim().toLowerCase();
            const eName = String(emp.name || '').trim().toLowerCase();
            const eEmail = String(emp.email || '').trim().toLowerCase();
            if (aId && aId !== 'unassigned' && (aId === eId || aId.replace(/\D/g, '') === eId.replace(/\D/g, ''))) return true;
            if (aName && aName !== 'unassigned' && (aName === eName || aName.includes(eName) || eName.includes(aName))) return true;
            if (t.assigneeEmail && t.assigneeEmail.toLowerCase() === eEmail) return true;
            return false;
          });
        }
      }
    } catch (e) { }

    const assignedCount = allEmpTasks.length;
    const completedCount = allEmpTasks.filter(t => t.status === 'Completed' || t.status === 'Done').length;
    const failedCount = allEmpTasks.filter(t => t.status === 'Failed to Deliver').length;
    const inProgressCount = allEmpTasks.filter(t => t.status === 'In Progress' || t.status === 'Review' || t.status === 'To Do').length;

    let memberProductivity = '100%';
    const evaluatedCount = completedCount + failedCount;
    if (evaluatedCount > 0) {
      memberProductivity = Math.round((completedCount / evaluatedCount) * 100) + '%';
    } else if (assignedCount === 0 && emp.productivity) {
      memberProductivity = emp.productivity;
    }

    const ini = emp.initials || (emp.name ? emp.name.substring(0, 2).toUpperCase() : 'XX');
    const bg = emp.avatarBg || 'var(--primary)';

    const status = (emp.status || 'Offline');
    const statusColor = status.toLowerCase() === 'online' || status.toLowerCase() === 'active' ? 'success' : status.toLowerCase() === 'busy' || status.toLowerCase() === 'on leave' ? 'warning' : 'text-3';

    let skillsHtml = '<div style="color: var(--text-3); font-size: 13px; font-weight: 500;">No Data Available</div>';
    if (emp.skills && emp.skills.length > 0) {
      skillsHtml = emp.skills.map(s => `<span class="profile-skill">${s}</span>`).join('');
    }

    const v = (val) => (val !== undefined && val !== null && val !== '') ? val : 'No Data Available';
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const empAttendance = teamAttendance.filter(a => a.empId === empId).reverse();
    let attHtml = '';
    if (empAttendance.length === 0) {
      attHtml = `<div style="text-align: center; padding: 60px 0; color: var(--text-3); font-size: 14px; font-weight: 600;">No Data Available</div>`;
    } else {
      attHtml = `
        <table class="table-enterprise" style="margin-top:0;">
          <thead>
            <tr>
              <th>Date</th>
              <th>Check-in</th>
              <th>Check-out</th>
              <th>Hours</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${empAttendance.map(a => `
              <tr>
                <td style="color:var(--text-2); font-size:13px;">${a.date}</td>
                <td style="color:var(--text-2); font-size:13px;">${a.checkIn || '--'}</td>
                <td style="color:var(--text-2); font-size:13px;">${a.checkOut || '--'}</td>
                <td style="font-weight:700; font-size:13px;">${a.hours || '0h 0m'}</td>
                <td><span class="badge badge-${a.status === 'Present' || a.status === 'Remote' ? 'success' : a.status === 'Leave' || a.status === 'Half Day' ? 'warning' : 'danger'}">${a.status}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }

    const empLeaves = teamLeaves.filter(l => l.empId === empId).reverse();
    let leaveHtml = '';
    if (empLeaves.length === 0) {
      leaveHtml = `<div style="text-align: center; padding: 60px 0; color: var(--text-3); font-size: 14px; font-weight: 600;">No Leave History Available</div>`;
    } else {
      leaveHtml = `
        <table class="table-enterprise" style="margin-top:0;">
          <thead>
            <tr>
              <th>Type</th>
              <th>Start Date</th>
              <th>End Date</th>
              <th>Days</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${empLeaves.map(l => {
        const stColor = l.status === 'Approved' ? 'success' : l.status === 'Pending' ? 'warning' : l.status === 'Cancelled' ? 'text-3' : 'danger';
        return `
              <tr>
                <td style="color:var(--text-2); font-size:13px; font-weight:600;">${l.type}</td>
                <td style="color:var(--text-2); font-size:13px;">${l.startDate}</td>
                <td style="color:var(--text-2); font-size:13px;">${l.endDate}</td>
                <td style="font-weight:700; font-size:13px;">${l.days}</td>
                <td><span class="badge badge-${stColor}" style="${l.status === 'Cancelled' ? 'background:var(--bg-2); color:var(--text-2);' : ''}">${l.status}</span></td>
              </tr>
            `}).join('')}
          </tbody>
        </table>
      `;
    }

    const profileHtml = `
      <style>
        .profile-header { display: flex; align-items: center; gap: 24px; margin-bottom: 24px; }
        .profile-avatar { width: 80px; height: 80px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 800; flex-shrink: 0; }
        .profile-info { flex: 1; }
        .profile-name { font-size: 24px; font-weight: 800; color: var(--text-1); margin-bottom: 4px; display: flex; align-items: center; }
        .profile-role { font-size: 14px; font-weight: 600; color: var(--text-2); margin-bottom: 8px; }
        
        .profile-summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; margin-bottom: 24px; }
        .profile-summary-card { background: var(--bg-2); border: 1px solid var(--border); border-radius: 12px; padding: 14px 8px; text-align: center; }
        .profile-summary-val { font-size: 18px; font-weight: 800; color: var(--text-1); }
        .profile-summary-label { font-size: 10px; font-weight: 700; color: var(--text-3); text-transform: uppercase; margin-top: 4px; }
        
        .profile-tabs { display: flex; border-bottom: 1px solid var(--border); margin-bottom: 24px; gap: 24px; }
        .profile-tab { padding: 8px 0; font-size: 14px; font-weight: 700; color: var(--text-3); cursor: pointer; border-bottom: 2px solid transparent; }
        .profile-tab.active { color: var(--primary); border-bottom-color: var(--primary); }
        
        .profile-tab-content { display: none; }
        .profile-tab-content.active { display: block; }
        
        .profile-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
        .profile-section { display: flex; flex-direction: column; gap: 16px; }
        .profile-field { display: flex; flex-direction: column; gap: 4px; }
        .profile-label { font-size: 11px; font-weight: 700; color: var(--text-3); text-transform: uppercase; }
        .profile-val { font-size: 14px; font-weight: 500; color: var(--text-1); }
        
        .profile-skills { display: flex; flex-wrap: wrap; gap: 8px; }
        .profile-skill { font-size: 11px; font-weight: 600; padding: 4px 10px; background: var(--bg-2); border: 1px solid var(--border); border-radius: 12px; color: var(--text-2); }
      </style>

      <div style="max-height: 70vh; overflow-y: auto; padding-right: 8px; width: 650px; max-width: 100%;" id="employee-profile-container">
        
        <div class="profile-header">
          <div class="profile-avatar" style="overflow:hidden; border-radius:50%; background: ${((window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl && window.VERDE_SESSION.getEmployeeAvatarUrl(emp)) ? 'transparent' : bg + '-10')}; color: ${bg};">${(window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(window.VERDE_SESSION.getEmployeeAvatarUrl(emp), ini) : ini}</div>
          <div class="profile-info">
            <div class="profile-name">
              ${v(emp.name)} 
              <span class="badge" style="margin-left: 12px; font-size:12px; font-weight:700; padding: 4px 10px; border-radius: 12px; background: var(--${statusColor}-10); color: var(--${statusColor}); line-height: 1;">${status}</span>
            </div>
            <div class="profile-role">${v(emp.role)} • ${v(emp.department)}</div>
            <div style="font-size: 13px; font-weight: 600; color: var(--text-3); margin-top: 4px;">Member ID: ${v(emp.id)}</div>
          </div>
        </div>

        <div class="profile-summary-grid">
          <div class="profile-summary-card">
            <div class="profile-summary-val">${v(emp.workload || (assignedCount > 0 ? (Math.min(100, (assignedCount - completedCount) * 20) + '%') : '0%'))}</div>
            <div class="profile-summary-label">Current Workload</div>
          </div>
          <div class="profile-summary-card">
            <div class="profile-summary-val">${v(emp.assignedProjects || '0')}</div>
            <div class="profile-summary-label">Assigned Projects</div>
          </div>
          <div class="profile-summary-card">
            <div class="profile-summary-val">${assignedCount || v(emp.assignedTasks || '0')}</div>
            <div class="profile-summary-label">Assigned Tasks</div>
          </div>
          <div class="profile-summary-card">
            <div class="profile-summary-val" style="color:var(--success);">${completedCount || v(emp.completedTasks || '0')}</div>
            <div class="profile-summary-label">Completed Tasks</div>
          </div>
          <div class="profile-summary-card" style="border: 1px solid rgba(239,68,68,0.25); background: rgba(239,68,68,0.05);">
            <div class="profile-summary-val" style="color: var(--danger, #ef4444);">${failedCount}</div>
            <div class="profile-summary-label" style="color: var(--danger, #ef4444); font-weight:800;">Failed to Deliver</div>
          </div>
          <div class="profile-summary-card" style="${failedCount > 0 ? 'border: 1px solid rgba(239,68,68,0.25);' : ''}">
            <div class="profile-summary-val" style="color: ${failedCount > 0 ? 'var(--danger, #ef4444)' : 'var(--primary)'};">${memberProductivity}</div>
            <div class="profile-summary-label">Overall Performance</div>
          </div>
          <div class="profile-summary-card">
            <div class="profile-summary-val">${v(emp.attendancePct || '95%')}</div>
            <div class="profile-summary-label">Attendance %</div>
          </div>
        </div>

        <div class="profile-tabs">
          <div class="profile-tab active" data-tab="overview">Overview</div>
          <div class="profile-tab" data-tab="projects">Projects</div>
          <div class="profile-tab" data-tab="tasks">Tasks</div>
          <div class="profile-tab" data-tab="attendance">Attendance</div>
          <div class="profile-tab" data-tab="leave">Leaves</div>
          <div class="profile-tab" data-tab="documents">Documents</div>
        </div>
        
        <div class="profile-tab-content active" id="tab-overview">
          <div class="profile-grid">
            <div class="profile-section">
              <div class="profile-field">
                <div class="profile-label">Employment Type</div>
                <div class="profile-val">${v(emp.employmentType)}</div>
              </div>
              <div class="profile-field">
                <div class="profile-label">Reporting Manager</div>
                <div class="profile-val">${v(emp.manager)}</div>
              </div>
              <div class="profile-field">
                <div class="profile-label">Joining Date</div>
                <div class="profile-val">${v(emp.joinDate)}</div>
              </div>
              <div class="profile-field">
                <div class="profile-label">Company Email</div>
                <div class="profile-val">${v(emp.email)}</div>
              </div>
            </div>
            <div class="profile-section">
              <div class="profile-field">
                <div class="profile-label">Personal Email</div>
                <div class="profile-val">${v(emp.personalEmail)}</div>
              </div>
              <div class="profile-field">
                <div class="profile-label">Phone Number</div>
                <div class="profile-val">${v(emp.phone)}</div>
              </div>
              <div class="profile-field">
                <div class="profile-label">Emergency Contact</div>
                <div class="profile-val">${v(emp.emergencyContact)}</div>
              </div>
            </div>
          </div>
          
          <div style="margin-top: 24px;">
            <div class="profile-field" style="margin-bottom: 24px;">
              <div class="profile-label" style="margin-bottom: 8px;">Skills</div>
              <div class="profile-skills">
                ${skillsHtml}
              </div>
            </div>
            <div class="profile-field">
              <div class="profile-label" style="margin-bottom: 8px;">Notes</div>
              <div class="profile-val" style="background: var(--bg-2); padding: 16px; border-radius: 12px; line-height: 1.6;">${v(emp.notes)}</div>
            </div>
          </div>
        </div>

        <div class="profile-tab-content" id="tab-projects">
          <div style="text-align: center; padding: 60px 0; color: var(--text-3); font-size: 14px; font-weight: 600;">No Data Available</div>
        </div>
        <div class="profile-tab-content" id="tab-tasks">
          <div style="text-align: center; padding: 60px 0; color: var(--text-3); font-size: 14px; font-weight: 600;">No Data Available</div>
        </div>
        <div class="profile-tab-content" id="tab-attendance">
          ${attHtml}
        </div>
        <div class="profile-tab-content" id="tab-leave">
          ${leaveHtml}
        </div>
        <div class="profile-tab-content" id="tab-documents">
          <div style="text-align: center; padding: 60px 0; color: var(--text-3); font-size: 14px; font-weight: 600;">No Data Available</div>
        </div>
      </div>
    `;

    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: 'Member Profile',
        body: profileHtml,
        confirmText: 'Close',
        confirmClass: 'btn-ghost',
        cancelText: '', // Hide cancel button
      });

      setTimeout(() => {
        const modals = document.querySelectorAll('.modal-overlay.active');
        if (!modals.length) return;
        const modal = modals[modals.length - 1];

        // Hide cancel button
        const cancelBtn = modal.querySelector('.modal-cancel-btn');
        if (cancelBtn) cancelBtn.style.display = 'none';

        // Fix modal width
        const modalContent = modal.querySelector('.modal-content');
        if (modalContent) {
          modalContent.style.maxWidth = '700px';
          modalContent.style.width = '100%';
        }

        // Tab Switching Logic
        const tabs = modal.querySelectorAll('.profile-tab');
        const contents = modal.querySelectorAll('.profile-tab-content');

        tabs.forEach(tab => {
          tab.addEventListener('click', () => {
            // Remove active from all tabs & contents
            tabs.forEach(t => t.classList.remove('active'));
            contents.forEach(c => c.classList.remove('active'));

            // Add active to clicked tab
            tab.classList.add('active');

            // Show corresponding content
            const targetId = 'tab-' + tab.getAttribute('data-tab');
            const targetContent = modal.querySelector('#' + targetId);
            if (targetContent) {
              targetContent.classList.add('active');
            }
          });
        });

        // Fetch and render assigned projects dynamically
        if (window.VerdeServices && window.VerdeServices.Projects) {
          const tabProjects = modal.querySelector('#tab-projects');
          if (tabProjects) {
            tabProjects.innerHTML = '<div style="text-align: center; padding: 60px 0; color: var(--text-3); font-size: 14px; font-weight: 600;">Loading Projects...</div>';
            window.VerdeServices.Projects.getProjects().then(function (projects) {
              const activeProjects = projects.filter(p => p.status === 'Active' && p.team && p.team.includes(empId));
              if (activeProjects.length > 0) {
                tabProjects.innerHTML = '<div style="display:flex; flex-direction:column; gap:16px; padding-right:4px;">' +
                  activeProjects.map(p =>
                    '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:12px; padding:16px;">' +
                    '<div style="font-weight:800; color:var(--text-1); font-size:16px; margin-bottom:6px;">' + p.name + '</div>' +
                    '<div style="font-size:13px; color:var(--text-2); font-weight:600; margin-bottom:12px;">' + p.client + ' &bull; ' + p.category + '</div>' +
                    '<div style="display:flex; align-items:center; justify-content:space-between;">' +
                    '<span class="badge badge-primary" style="font-size:11px; padding:4px 8px;">' + p.status + '</span>' +
                    '<span style="font-size:12px; color:var(--text-3); font-weight:600;">Due: ' + (p.dueDate || 'N/A') + '</span>' +
                    '</div>' +
                    '</div>'
                  ).join('') +
                  '</div>';
              } else {
                tabProjects.innerHTML = '<div style="text-align: center; padding: 60px 0; color: var(--text-3); font-size: 14px; font-weight: 600;">No Projects Assigned</div>';
              }
              // Update summary count dynamically based on live data
              const summaryCards = modal.querySelectorAll('.profile-summary-card');
              if (summaryCards.length > 1) {
                const projCountEl = summaryCards[1].querySelector('.profile-summary-val');
                if (projCountEl) projCountEl.textContent = activeProjects.length;
              }
            });
          }
        }

        // Render member tasks dynamically in tab-tasks
        const tabTasks = modal.querySelector('#tab-tasks');
        if (tabTasks) {
          if (allEmpTasks.length > 0) {
            tabTasks.innerHTML = `
              <div style="display:flex; gap:8px; margin-bottom:16px; flex-wrap:wrap;">
                <span class="badge" style="background:var(--bg-2); color:var(--text-1); padding:4px 10px; font-size:11px; font-weight:700;">Total: ${assignedCount}</span>
                <span class="badge" style="background:var(--success-10); color:var(--success); padding:4px 10px; font-size:11px; font-weight:700;">Completed: ${completedCount}</span>
                <span class="badge" style="background:var(--primary-10); color:var(--primary); padding:4px 10px; font-size:11px; font-weight:700;">In Progress: ${inProgressCount}</span>
                <span class="badge" style="background:rgba(239,68,68,0.15); color:var(--danger,#ef4444); border:1px solid rgba(239,68,68,0.3); padding:4px 10px; font-size:11px; font-weight:800;">Failed: ${failedCount}</span>
              </div>
              <div style="display:flex; flex-direction:column; gap:12px; padding-right:4px;">
                ${allEmpTasks.map(t => {
              const isFailed = t.status === 'Failed to Deliver';
              const isDone = t.status === 'Completed' || t.status === 'Done';
              const badgeBg = isFailed ? 'rgba(239,68,68,0.15)' : (isDone ? 'var(--success-10)' : 'var(--primary-10)');
              const badgeColor = isFailed ? 'var(--danger,#ef4444)' : (isDone ? 'var(--success)' : 'var(--primary)');
              return `
                    <div style="background:var(--bg-2); border:1px solid ${isFailed ? 'rgba(239,68,68,0.3)' : 'var(--border)'}; border-left:4px solid ${isFailed ? 'var(--danger,#ef4444)' : (isDone ? 'var(--success)' : 'var(--primary)')}; border-radius:10px; padding:14px 16px;">
                      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px;">
                        <div>
                          <div style="font-weight:800; color:var(--text-1); font-size:14px; margin-bottom:4px;">${esc(t.title || 'Untitled Task')}</div>
                          <div style="font-size:12px; color:var(--text-3);">${t.projectId ? ('Project: ' + esc(t.projectId)) : 'General Task'} &bull; Priority: ${esc(t.priority || 'Medium')}</div>
                        </div>
                        <span class="badge" style="background:${badgeBg}; color:${badgeColor}; font-weight:700; font-size:11px; white-space:nowrap; padding:4px 8px;">${esc(t.status || 'To Do')}</span>
                      </div>
                      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px; font-size:12px;">
                        <span style="color:${isFailed ? 'var(--danger,#ef4444)' : 'var(--text-2)'}; font-weight:600;">
                          ${isFailed ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="display:inline; vertical-align:middle; margin-right:4px;"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>Expired Deadline: ' : 'Due Date: '} ${esc(t.dueDate || 'No Due Date')}
                        </span>
                        ${t.estimatedHours ? `<span style="color:var(--text-3); font-weight:600;">${esc(t.estimatedHours)}h est.</span>` : ''}
                      </div>
                      ${isFailed ? `<div style="margin-top:8px; font-size:11px; font-weight:700; color:var(--danger,#ef4444); background:rgba(239,68,68,0.06); padding:6px 10px; border-radius:6px;">Marked in overall performance penalty due to expired delivery deadline.</div>` : ''}
                    </div>
                  `;
            }).join('')}
              </div>
            `;
          } else {
            tabTasks.innerHTML = '<div style="text-align: center; padding: 60px 0; color: var(--text-3); font-size: 14px; font-weight: 600;">No Tasks Assigned to this Member</div>';
          }
        }

      }, 10);
    } else {
      alert('Modal system missing!');
    }
  };

  window.closeEmployeeProfile = function () {
    const drawer = document.getElementById('employee-profile-drawer');
    if (drawer) {
      drawer.style.transform = 'translateX(100%)';
      setTimeout(() => {
        drawer.style.display = 'none';
      }, 300); // Wait for transition
    }
  };

  window.deleteEmployee = function (empId) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('team_remove')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    const emp = teamEmployees.find(e => e.id === empId);
    if (!emp) return;

    const fn = (emp.name || '').split(' ')[0] || '';
    const ln = (emp.name || '').split(' ')[1] || '';
    const initials = (emp.initials || (fn.substring(0, 1) + ln.substring(0, 1)) || 'XX').toUpperCase();

    let liveProjects = [];
    let liveTasks = [];
    try {
      const rp = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_projects']) || localStorage.getItem('verde_os_projects');
      if (rp) liveProjects = JSON.parse(rp);
    } catch (e) { }
    try {
      const rt = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_tasks']) || localStorage.getItem('verde_os_tasks');
      if (rt) liveTasks = JSON.parse(rt);
    } catch (e) { }
    if (!Array.isArray(liveProjects) || liveProjects.length === 0) liveProjects = (window.VerdeMockData && window.VerdeMockData.projects) || [];
    if (!Array.isArray(liveTasks) || liveTasks.length === 0) liveTasks = (window.VerdeMockData && window.VerdeMockData.tasks) || [];

    const hasProjects = liveProjects.some(p => p && !p.isDeleted && p.status === 'Active' && p.team && p.team.includes(initials));
    const hasTasks = liveTasks.some(t => t && !t.isDeleted && t.status !== 'Completed' && (t.assigneeInitials === initials || t.assigneeId === emp.id || t.assignee === emp.name));

    const hasAssignedProjectsField = parseInt(emp.assignedProjects, 10) > 0;
    const hasAssignedTasksField = parseInt(emp.assignedTasks, 10) > 0;

    if (hasProjects || hasTasks || hasAssignedProjectsField || hasAssignedTasksField) {
      if (window.VerdeToast) {
        window.VerdeToast.error('This member is assigned to active work. Reassign or remove assignments before deleting.');
      } else {
        alert('This member is assigned to active work. Reassign or remove assignments before deleting.');
      }
      return;
    }

    const performEmployeeDelete = function () {
      try {
        const delIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]');
        if (Array.isArray(delIds)) {
          if (!delIds.includes(empId)) delIds.push(empId);
          const empEmailLowerTmp = (emp.email || '').toLowerCase().trim();
          const rawWsTmp = localStorage.getItem('verde_emp_workspaces');
          if (rawWsTmp) {
            const wsTmp = JSON.parse(rawWsTmp);
            if (Array.isArray(wsTmp)) {
              wsTmp.forEach(w => {
                if (w && (w.employeeId === empId || (empEmailLowerTmp && ((w.email || w.userId || '').toLowerCase().trim() === empEmailLowerTmp)))) {
                  if (w.id && !delIds.includes(w.id)) delIds.push(w.id);
                }
              });
            }
          }
          localStorage.setItem('verde_deleted_ids', JSON.stringify(delIds.slice(-500)));
        }
      } catch (e) { }

      teamEmployees = teamEmployees.filter(e => e.id !== empId);
      saveTeamData();

      // Remove attendance records for this deleted employee explicitly
      try {
        const removedAttIds = [];
        teamAttendance = (teamAttendance || []).filter(a => {
          if (a && a.empId === empId) {
            if (a.id) removedAttIds.push(a.id);
            return false;
          }
          return true;
        });
        if (removedAttIds.length > 0) {
          saveAttendanceData();
          if (window.verdeSupabaseDelete) {
            removedAttIds.forEach(aid => window.verdeSupabaseDelete('team_attendance', aid));
          }
          if (window.verdeFirestore) {
            removedAttIds.forEach(aid => window.verdeFirestore.collection('team_attendance').doc(aid).delete().catch(() => { }));
          }
        }
      } catch (e) { }

      // Remove linked workspace entry so Workspace Directory doesn't re-seed this deleted member
      try {
        const empEmailLower = (emp.email || '').toLowerCase().trim();
        const rawWs = localStorage.getItem('verde_emp_workspaces');
        if (rawWs) {
          const wsList = JSON.parse(rawWs);
          if (Array.isArray(wsList)) {
            const nextWs = wsList.filter(w => {
              if (!w) return false;
              if (w.employeeId === empId || w.id === empId) return false;
              const wEmail = (w.email || w.userId || '').toLowerCase().trim();
              if (empEmailLower && wEmail === empEmailLower) return false;
              return true;
            });
            localStorage.setItem('verde_emp_workspaces', JSON.stringify(nextWs));
            if (window.verdeFirestore) {
              window.verdeFirestore.collection('settings').doc('emp_workspaces').set({
                _data: nextWs,
                data: nextWs,
                updatedAt: new Date().toISOString()
              }).catch(function () { });
            }
          }
        }
      } catch (e) { }

      if (window.verdeSupabaseDelete) {
        window.verdeSupabaseDelete('team_employees', empId);
      }
      if (window.verdeFirestore) {
        window.verdeFirestore.collection('team_employees').doc(empId).delete().catch(err => {
          console.warn('[VERDE OS] Error deleting employee from Firestore:', err);
        });
      }
      renderTeamDirectory();
      if (window.VerdeToast) window.VerdeToast.success('Member deleted successfully.');
      if (window.VerdeServices && window.VerdeServices.Notifications) {
        window.VerdeServices.Notifications.addNotification('Member Removed', 'Team member was removed', { type: 'team', soundType: 'warning', url: '/app/team/index.html' });
      }
    };

    if (window.VerdeModal && window.VerdeModal.delete) {
      window.VerdeModal.delete(
        'Delete Member',
        'Are you sure you want to permanently delete this member?',
        performEmployeeDelete
      );
    } else {
      if (confirm('Are you sure you want to permanently delete this member?')) {
        performEmployeeDelete();
      }
    }
  };

  window.openLeaveModal = function (recordId = null) {
    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
    const myEmpId = window.resolveCurrentUserEmpId ? window.resolveCurrentUserEmpId() : (window.VERDE_SESSION ? window.VERDE_SESSION.getUser().id : null);

    let editRecord = null;
    if (recordId) {
      editRecord = teamLeaves.find(r => r.id === recordId);
      if (!editRecord) return;
      if (!isAdmin) {
        if (window.VerdeToast) window.VerdeToast.error('Only administrators can edit leave requests.');
        return;
      }
    }

    const today = new Date().toISOString().split('T')[0];
    let empOptions = '';
    if (isAdmin) {
      empOptions = teamEmployees.map(e => `<option value="${e.id}" ${editRecord && editRecord.empId === e.id ? 'selected' : (!editRecord && myEmpId === e.id ? 'selected' : '')}>${e.name} (${e.id})</option>`).join('');
    }

    const formHtml = `
      <style>
        .lv-form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
        .lv-form-label { font-size: 12px; font-weight: 700; color: var(--text-3); text-transform: uppercase; }
        .lv-form-input, .lv-form-select, .lv-form-textarea { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; outline: none; background: var(--bg); color: var(--text-1); font-family: inherit; font-size: 13px; width: 100%; box-sizing: border-box; }
        .lv-form-input:focus, .lv-form-select:focus, .lv-form-textarea:focus { border-color: var(--primary); }
      </style>
      <div id="leave-modal-form">
        <div class="lv-form-group">
          <label class="lv-form-label">Member</label>
          ${isAdmin
        ? `<select id="lv-empId" class="lv-form-select" ${editRecord ? 'disabled' : ''}>${empOptions}</select>`
        : `<input type="text" class="lv-form-input" value="${(teamEmployees.find(e => e.id === myEmpId) || {}).name} (${myEmpId})" readonly>
               <input type="hidden" id="lv-empId" value="${myEmpId}">`
      }
        </div>
        <div class="lv-form-group">
          <label class="lv-form-label">Leave Type</label>
          <select id="lv-type" class="lv-form-select">
            <option value="Sick Leave" ${editRecord && editRecord.type === 'Sick Leave' ? 'selected' : ''}>Sick Leave</option>
            <option value="Annual Leave" ${editRecord && editRecord.type === 'Annual Leave' ? 'selected' : ''}>Annual Leave</option>
            <option value="Casual Leave" ${editRecord && editRecord.type === 'Casual Leave' ? 'selected' : ''}>Casual Leave</option>
            <option value="Unpaid Leave" ${editRecord && editRecord.type === 'Unpaid Leave' ? 'selected' : ''}>Unpaid Leave</option>
          </select>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
          <div class="lv-form-group">
            <label class="lv-form-label">Start Date</label>
            <input type="date" id="lv-start" class="lv-form-input" value="${editRecord ? editRecord.startDate : today}" onchange="window.calculateLeaveDays()">
          </div>
          <div class="lv-form-group">
            <label class="lv-form-label">End Date</label>
            <input type="date" id="lv-end" class="lv-form-input" value="${editRecord ? editRecord.endDate : today}" onchange="window.calculateLeaveDays()">
          </div>
        </div>
        <div class="lv-form-group">
          <label class="lv-form-label">Total Days</label>
          <input type="number" id="lv-days" class="lv-form-input" value="${editRecord ? editRecord.days : 1}" readonly style="background: var(--bg-2);">
        </div>
        <div class="lv-form-group">
          <label class="lv-form-label">Reason</label>
          <textarea id="lv-reason" class="lv-form-textarea" rows="3">${editRecord ? editRecord.reason : ''}</textarea>
        </div>
        ${isAdmin ? `
        <div class="lv-form-group">
          <label class="lv-form-label">Status</label>
          <select id="lv-status" class="lv-form-select">
            <option value="Pending" ${editRecord && editRecord.status === 'Pending' ? 'selected' : ''}>Pending</option>
            <option value="Approved" ${editRecord && editRecord.status === 'Approved' ? 'selected' : ''}>Approved</option>
            <option value="Rejected" ${editRecord && editRecord.status === 'Rejected' ? 'selected' : ''}>Rejected</option>
            <option value="Cancelled" ${editRecord && editRecord.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
        </div>
        ` : ``}
      </div>
    `;

    if (window.VerdeModal && window.VerdeModal.create) {
      window.VerdeModal.create(
        editRecord ? 'Edit Leave Request' : 'Create Leave Request',
        formHtml,
        function () {
          let empId = document.getElementById('lv-empId').value;
          const type = document.getElementById('lv-type').value;
          const start = document.getElementById('lv-start').value;
          const end = document.getElementById('lv-end').value;
          const days = parseInt(document.getElementById('lv-days').value) || 0;
          const reason = document.getElementById('lv-reason').value;
          let statusElement = document.getElementById('lv-status');
          let status = statusElement ? statusElement.value : 'Pending';

          const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
          const myEmpId = window.resolveCurrentUserEmpId ? window.resolveCurrentUserEmpId() : (window.VERDE_SESSION ? window.VERDE_SESSION.getUser().id : null);

          if (!isAdmin) {
            if (empId !== myEmpId) {
              if (window.VerdeToast) window.VerdeToast.error('You can only submit leave for yourself.');
              return;
            }
            empId = myEmpId;
            status = 'Pending';
          }

          if (!empId || !start || !end) {
            if (window.VerdeToast) window.VerdeToast.error('Please fill in all required fields.');
            return;
          }

          if (new Date(end) < new Date(start)) {
            if (window.VerdeToast) window.VerdeToast.error('End Date cannot be before Start Date.');
            return;
          }

          const overlapping = teamLeaves.find(r =>
            r.empId === empId &&
            r.status !== 'Rejected' && r.status !== 'Cancelled' &&
            ((start >= r.startDate && start <= r.endDate) || (end >= r.startDate && end <= r.endDate) || (start <= r.startDate && end >= r.endDate)) &&
            (!editRecord || r.id !== editRecord.id)
          );

          if (overlapping) {
            if (window.VerdeToast) window.VerdeToast.error('Leave request overlaps with an existing request for this employee.');
            return;
          }

          if (editRecord) {
            editRecord.empId = empId;
            editRecord.type = type;
            editRecord.startDate = start;
            editRecord.endDate = end;
            editRecord.days = days;
            editRecord.reason = reason;
            editRecord.status = status;
          } else {
            teamLeaves.push({
              id: 'LV-' + Date.now(),
              empId: empId,
              type: type,
              startDate: start,
              endDate: end,
              days: days,
              reason: reason,
              status: status
            });
          }

          saveLeaveData();
          renderLeaveTable();
          renderLeaveKPIs();

          if (window.VerdeToast) window.VerdeToast.success(editRecord ? 'Leave request updated.' : 'Leave request submitted.');
          if (window.VerdeServices && window.VerdeServices.Notifications) {
            const memberObj = teamEmployees.find(e => e.id === empId);
            const memberName = memberObj ? memberObj.name : empId;
            window.VerdeServices.Notifications.addNotification(editRecord ? 'Leave Request Updated' : 'Leave Requested', memberName + ': ' + type + ' (' + days + ' day' + (days > 1 ? 's' : '') + ')', { type: 'team', soundType: 'chime', url: '/app/team/index.html' });
          }
        }
      );
    }
  };

  window.calculateLeaveDays = function () {
    const start = document.getElementById('lv-start').value;
    const end = document.getElementById('lv-end').value;
    if (start && end) {
      const d1 = new Date(start);
      const d2 = new Date(end);
      if (d2 >= d1) {
        const diffTime = Math.abs(d2 - d1);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
        document.getElementById('lv-days').value = diffDays;
      } else {
        document.getElementById('lv-days').value = 0;
      }
    }
  };

  window.deleteLeaveRecord = function (recordId) {
    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
    if (!isAdmin) { if (window.VerdeToast) window.VerdeToast.error('Only administrators can delete leave requests.'); return; }
    if (window.VerdeModal && window.VerdeModal.delete) {
      window.VerdeModal.delete(
        'Delete Request',
        'Are you sure you want to delete this leave request?',
        function () {
          teamLeaves = teamLeaves.filter(r => r.id !== recordId);
          saveLeaveData();
          if (window.verdeFirestore) {
            window.verdeFirestore.collection('team_leaves').doc(recordId).delete().catch(err => {
              console.warn('[VERDE OS] Error deleting leave from Firestore:', err);
            });
          }
          renderLeaveTable();
          renderLeaveKPIs();
          if (typeof updateDashboardKPIs === 'function') updateDashboardKPIs();
          if (window.VerdeToast) window.VerdeToast.success('Leave request deleted.');
          if (window.VerdeServices && window.VerdeServices.Notifications) {
            window.VerdeServices.Notifications.addNotification('Leave Request Removed', 'Leave record was removed', { type: 'team', soundType: 'warning', url: '/app/team/index.html' });
          }
        }
      );
    }
  };

  window.approveLeave = function (recordId) {
    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
    if (!isAdmin) { if (window.VerdeToast) window.VerdeToast.error('Only administrators can manage leave approvals.'); return; }
    const record = teamLeaves.find(r => r.id === recordId);
    if (record) {
      record.status = 'Approved';
      saveLeaveData();
      renderLeaveTable();
      renderLeaveKPIs();
      if (window.VerdeToast) window.VerdeToast.success('Leave approved.');
      if (window.VerdeServices && window.VerdeServices.Notifications) {
        const memberObj = teamEmployees.find(e => e.id === record.empId);
        const memberName = memberObj ? memberObj.name : record.empId;
        window.VerdeServices.Notifications.addNotification('Leave Approved', 'Leave request for ' + memberName + ' has been approved.', { type: 'team', soundType: 'success', url: '/app/team/index.html' });
      }
    }
  };

  window.rejectLeave = function (recordId) {
    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
    if (!isAdmin) { if (window.VerdeToast) window.VerdeToast.error('Only administrators can manage leave approvals.'); return; }
    const record = teamLeaves.find(r => r.id === recordId);
    if (record) {
      record.status = 'Rejected';
      saveLeaveData();
      renderLeaveTable();
      renderLeaveKPIs();
      if (window.VerdeToast) window.VerdeToast.success('Leave rejected.');
      if (window.VerdeServices && window.VerdeServices.Notifications) {
        const memberObj = teamEmployees.find(e => e.id === record.empId);
        const memberName = memberObj ? memberObj.name : record.empId;
        window.VerdeServices.Notifications.addNotification('Leave Rejected', 'Leave request for ' + memberName + ' was rejected', { type: 'team', soundType: 'warning', url: '/app/team/index.html' });
      }
    }
  };

  window.cancelLeave = function (recordId) {
    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
    if (!isAdmin) { if (window.VerdeToast) window.VerdeToast.error('Only administrators can manage leave requests.'); return; }
    const record = teamLeaves.find(r => r.id === recordId);
    if (record) {
      record.status = 'Cancelled';
      saveLeaveData();
      renderLeaveTable();
      renderLeaveKPIs();
      if (window.VerdeToast) window.VerdeToast.success('Leave cancelled.');
      if (window.VerdeServices && window.VerdeServices.Notifications) {
        const memberObj = teamEmployees.find(e => e.id === record.empId);
        const memberName = memberObj ? memberObj.name : record.empId;
        window.VerdeServices.Notifications.addNotification('Leave Cancelled', 'Leave request for ' + memberName + ' cancelled', { type: 'team', soundType: 'warning', url: '/app/team/index.html' });
      }
    }
  };

  window.generateAutoPayroll = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('team_add')) {
      if (window.VerdeToast) window.VerdeToast.error('Access Denied: Administrator permission required.');
      return;
    }

    const monthInput = document.getElementById('payroll-month-selector');
    let selectedMonth = monthInput ? monthInput.value : '';
    if (!selectedMonth) {
      selectedMonth = new Date().toISOString().substring(0, 7);
      if (monthInput) monthInput.value = selectedMonth;
    }

    const [yearStr, monthStr] = selectedMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const workingDays = getWorkingDaysInMonth(year, month);
    const totalRevenue = getPaidRevenueForMonth(selectedMonth);
    const salaryPool = Math.round(totalRevenue * 0.30);
    const basePerPerson = Math.round(totalRevenue * 0.10);
    const dailyRate = workingDays > 0 ? (basePerPerson / workingDays) : 0;
    const hourlyRate = dailyRate / 8;

    // The 3 Co-Founders
    const cofounders = [
      { id: 'EMP-001', name: 'Shahim KP', role: 'Managing Director', department: 'Executive', initials: 'SK', avatarBg: 'var(--primary)' },
      { id: 'EMP-002', name: 'Rahan Kv', role: 'Co-Founder', department: 'Marketing', initials: 'RK', avatarBg: 'var(--success)' },
      { id: 'EMP-003', name: 'Midhul Binsal', role: 'Co-Founder', department: 'Engineering', initials: 'MB', avatarBg: 'var(--info)' }
    ];

    const generatedRecords = [];

    cofounders.forEach(cf => {
      // Gather attendance for this member and selected month
      const empRecords = teamAttendance.filter(r => r && r.empId === cf.id && r.date && r.date.startsWith(selectedMonth));

      let presentDays = 0;
      let wfhDays = 0;
      let absentDays = 0;
      let totalLateMinutes = 0;
      let totalWorkedHours = 0;

      empRecords.forEach(r => {
        const status = r.status || 'Present';
        if (status === 'Absent') {
          absentDays++;
        } else if (status === 'Remote') {
          wfhDays++;
          let recHours = 8;
          if (r.hours && r.hours !== '--') {
            const matchH = r.hours.match(/(\d+)\s*h/i);
            const matchM = r.hours.match(/(\d+)\s*m/i);
            const h = matchH ? parseInt(matchH[1], 10) : 0;
            const m = matchM ? parseInt(matchM[1], 10) : 0;
            recHours = h + (m / 60);
          }
          totalWorkedHours += recHours;
        } else {
          // Present
          presentDays++;
          let recHours = 8;
          if (r.hours && r.hours !== '--') {
            const matchH = r.hours.match(/(\d+)\s*h/i);
            const matchM = r.hours.match(/(\d+)\s*m/i);
            const h = matchH ? parseInt(matchH[1], 10) : 0;
            const m = matchM ? parseInt(matchM[1], 10) : 0;
            recHours = h + (m / 60);
          } else if (r.checkIn && r.checkIn !== '--' && r.checkOut && r.checkOut !== '--') {
            const cin = parseCheckInMinutes(r.checkIn);
            const cout = parseCheckInMinutes(r.checkOut);
            if (cin != null && cout != null && cout > cin) {
              recHours = (cout - cin) / 60;
            }
          }
          totalWorkedHours += recHours;

          // Late check-in delay (> 9:00 AM)
          if (r.checkIn && r.checkIn !== '--') {
            const cin = parseCheckInMinutes(r.checkIn);
            if (cin != null) {
              const standardStart = 10 * 60; // 10:00 AM
              if (cin > standardStart) {
                const delay = cin - standardStart;
                if (delay >= 5) {
                  totalLateMinutes += delay;
                }
              }
            }
          }
        }
      });

      const workedDays = presentDays + wfhDays;
      const lateHours = Math.round((totalLateMinutes / 60) * 10) / 10;
      const workedHoursFormatted = formatHoursToDays(totalWorkedHours);

      // Deductions:
      // Absent day = full daily rate deducted
      // WFH day = half daily rate deducted
      // Late check-in (1 hour delay) = 1 hour's rate deducted per day (accumulates)
      const absentDeduction = Math.round(absentDays * dailyRate);
      const wfhDeduction = Math.round(wfhDays * (dailyRate * 0.5));
      const lateDeduction = Math.round(lateHours * hourlyRate);
      const totalDeductions = absentDeduction + wfhDeduction + lateDeduction;
      const netSalary = Math.max(0, Math.round(basePerPerson - totalDeductions));

      let existing = teamPayroll.find(p => p.empId === cf.id && p.month === selectedMonth);
      if (existing) {
        existing.basic = basePerPerson;
        existing.base = basePerPerson;
        existing.workedDays = workedDays;
        existing.workedHours = Math.round(totalWorkedHours * 10) / 10;
        existing.workedHoursDisplay = workedHoursFormatted;
        existing.presentDays = presentDays;
        existing.absentDays = absentDays;
        existing.wfhDays = wfhDays;
        existing.lateHours = lateHours;
        existing.deductions = totalDeductions;
        existing.absentDeduction = absentDeduction;
        existing.wfhDeduction = wfhDeduction;
        existing.lateDeduction = lateDeduction;
        existing.dailyRate = Math.round(dailyRate);
        existing.hourlyRate = Math.round(hourlyRate);
        existing.workingDays = workingDays;
        existing.monthRevenue = totalRevenue;
        existing.salaryPool = salaryPool;
        existing.net = netSalary;
        if (!existing.status) existing.status = 'Pending';
        generatedRecords.push(existing);
      } else {
        const newRecord = {
          id: 'PR-' + Date.now() + '-' + cf.id,
          empId: cf.id,
          month: selectedMonth,
          basic: basePerPerson,
          base: basePerPerson,
          allowances: 0,
          bonus: 0,
          workedDays: workedDays,
          workedHours: Math.round(totalWorkedHours * 10) / 10,
          workedHoursDisplay: workedHoursFormatted,
          presentDays: presentDays,
          absentDays: absentDays,
          wfhDays: wfhDays,
          lateHours: lateHours,
          deductions: totalDeductions,
          absentDeduction: absentDeduction,
          wfhDeduction: wfhDeduction,
          lateDeduction: lateDeduction,
          dailyRate: Math.round(dailyRate),
          hourlyRate: Math.round(hourlyRate),
          workingDays: workingDays,
          monthRevenue: totalRevenue,
          salaryPool: salaryPool,
          net: netSalary,
          status: 'Pending'
        };
        teamPayroll.push(newRecord);
        generatedRecords.push(newRecord);
      }
    });

    savePayrollData();
    renderPayrollViewForMonth(selectedMonth);
    renderPayrollTable();

    if (window.VerdeToast) {
      window.VerdeToast.success('Salary report generated for ' + selectedMonth + '. Total Revenue: ' + formatCurrency(totalRevenue));
    }
  };

  window.openPayrollModal = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('team_add')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    const currentMonth = new Date().toISOString().substring(0, 7);
    let empOptions = teamEmployees.map(e => {
      let defaultBasic = e.salary ? e.salary : 0;
      return `<option value="${e.id}" data-basic="${defaultBasic}">${e.name} (${e.id})</option>`;
    }).join('');

    const formHtml = `
      <style>
        .pr-form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
        .pr-form-label { font-size: 12px; font-weight: 700; color: var(--text-3); text-transform: uppercase; }
        .pr-form-input, .pr-form-select { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; outline: none; background: var(--bg); color: var(--text-1); font-family: inherit; font-size: 13px; width: 100%; box-sizing: border-box; }
        .pr-form-input:focus, .pr-form-select:focus { border-color: var(--primary); }
      </style>
      <div id="payroll-modal-form">
        <div class="pr-form-group">
          <label class="pr-form-label">Member</label>
          <select id="pr-empId" class="pr-form-select" onchange="window.updatePayrollBasicFromEmp()">
            <option value="">Select Member</option>
            ${empOptions}
          </select>
        </div>
        <div class="pr-form-group">
          <label class="pr-form-label">Payroll Month</label>
          <input type="month" id="pr-month" class="pr-form-input" value="${currentMonth}">
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
          <div class="pr-form-group">
            <label class="pr-form-label">Basic Salary (₹)</label>
            <input type="number" id="pr-basic" class="pr-form-input" value="0" oninput="window.calculatePayrollNet()">
          </div>
          <div class="pr-form-group">
            <label class="pr-form-label">Allowances (₹)</label>
            <input type="number" id="pr-allowances" class="pr-form-input" value="0" oninput="window.calculatePayrollNet()">
          </div>
          <div class="pr-form-group">
            <label class="pr-form-label">Bonus (₹)</label>
            <input type="number" id="pr-bonus" class="pr-form-input" value="0" oninput="window.calculatePayrollNet()">
          </div>
          <div class="pr-form-group">
            <label class="pr-form-label">Deductions (₹)</label>
            <input type="number" id="pr-deductions" class="pr-form-input" value="0" oninput="window.calculatePayrollNet()">
          </div>
        </div>
        <div class="pr-form-group">
          <label class="pr-form-label">Net Salary (₹)</label>
          <input type="number" id="pr-net" class="pr-form-input" value="0" readonly style="background: var(--bg-2); font-weight:bold; color:var(--text-1); font-size:16px;">
        </div>
      </div>
    `;

    if (window.VerdeModal && window.VerdeModal.create) {
      window.VerdeModal.create('Generate Payroll', formHtml);

      setTimeout(() => {
        const modals = document.querySelectorAll('.modal-overlay.active');
        if (!modals.length) return;
        const modal = modals[modals.length - 1];

        const btnSave = modal.querySelector('.modal-confirm-btn');
        if (btnSave) {
          const clone = btnSave.cloneNode(true);
          clone.textContent = 'Generate Record';
          btnSave.parentNode.replaceChild(clone, btnSave);

          clone.addEventListener('click', function () {
            const empId = document.getElementById('pr-empId').value;
            const month = document.getElementById('pr-month').value;
            const basic = parseFloat(document.getElementById('pr-basic').value) || 0;
            const allowances = parseFloat(document.getElementById('pr-allowances').value) || 0;
            const bonus = parseFloat(document.getElementById('pr-bonus').value) || 0;
            const deductions = parseFloat(document.getElementById('pr-deductions').value) || 0;
            const net = parseFloat(document.getElementById('pr-net').value) || 0;

            if (!empId || !month || !basic) {
              if (window.VerdeToast) window.VerdeToast.error('Member, Payroll Month, and Basic Salary are required.');
              return;
            }

            const exists = teamPayroll.find(r => r.empId === empId && r.month === month);
            if (exists) {
              if (window.VerdeToast) window.VerdeToast.error('Payroll record for this member and month already exists.');
              return;
            }

            teamPayroll.push({
              id: 'PR-' + Date.now(),
              empId: empId,
              month: month,
              basic: basic,
              allowances: allowances,
              bonus: bonus,
              deductions: deductions,
              net: net,
              status: 'Pending'
            });

            savePayrollData();
            renderPayrollTable();
            renderPayrollKPIs();

            if (window.VerdeToast) window.VerdeToast.success('Payroll record generated.');

            modal.classList.remove('active');
            setTimeout(() => { if (modal.parentNode) modal.parentNode.removeChild(modal); }, 200);
          });
        }
      }, 10);
    }
  };

  window.updatePayrollBasicFromEmp = function () {
    const sel = document.getElementById('pr-empId');
    if (!sel) return;
    const option = sel.options[sel.selectedIndex];
    if (option && option.value) {
      const basic = parseFloat(option.getAttribute('data-basic')) || 0;
      document.getElementById('pr-basic').value = basic;
      window.calculatePayrollNet();
    }
  };

  window.calculatePayrollNet = function () {
    const basic = parseFloat(document.getElementById('pr-basic').value) || 0;
    const allowances = parseFloat(document.getElementById('pr-allowances').value) || 0;
    const bonus = parseFloat(document.getElementById('pr-bonus').value) || 0;
    const deductions = parseFloat(document.getElementById('pr-deductions').value) || 0;
    const net = basic + allowances + bonus - deductions;
    const el = document.getElementById('pr-net');
    if (el) el.value = net;
  };

  window.editPayrollModal = function (recordId) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('team_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    const editRecord = teamPayroll.find(r => r.id === recordId);
    if (!editRecord || editRecord.status === 'Paid') return;

    const emp = teamEmployees.find(e => e.id === editRecord.empId) || { name: 'Unknown', id: editRecord.empId };

    const formHtml = `
      <style>
        .pr-form-group { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
        .pr-form-label { font-size: 12px; font-weight: 700; color: var(--text-3); text-transform: uppercase; }
        .pr-form-input { border: 1px solid var(--border); border-radius: 8px; padding: 10px 12px; outline: none; background: var(--bg); color: var(--text-1); font-family: inherit; font-size: 13px; width: 100%; box-sizing: border-box; }
        .pr-form-input:focus { border-color: var(--primary); }
      </style>
      <div id="payroll-edit-form">
        <div class="pr-form-group">
          <label class="pr-form-label">Employee</label>
          <input type="text" class="pr-form-input" value="${emp.name} (${emp.id})" disabled style="background: var(--bg-2);">
        </div>
        <div class="pr-form-group">
          <label class="pr-form-label">Payroll Month</label>
          <input type="month" class="pr-form-input" value="${editRecord.month}" disabled style="background: var(--bg-2);">
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
          <div class="pr-form-group">
            <label class="pr-form-label">Basic Salary (₹)</label>
            <input type="number" id="pr-edit-basic" class="pr-form-input" value="${editRecord.basic}" oninput="window.calculateEditPayrollNet()">
          </div>
          <div class="pr-form-group">
            <label class="pr-form-label">Allowances (₹)</label>
            <input type="number" id="pr-edit-allowances" class="pr-form-input" value="${editRecord.allowances}" oninput="window.calculateEditPayrollNet()">
          </div>
          <div class="pr-form-group">
            <label class="pr-form-label">Bonus (₹)</label>
            <input type="number" id="pr-edit-bonus" class="pr-form-input" value="${editRecord.bonus}" oninput="window.calculateEditPayrollNet()">
          </div>
          <div class="pr-form-group">
            <label class="pr-form-label">Deductions (₹)</label>
            <input type="number" id="pr-edit-deductions" class="pr-form-input" value="${editRecord.deductions}" oninput="window.calculateEditPayrollNet()">
          </div>
        </div>
        <div class="pr-form-group">
          <label class="pr-form-label">Net Salary (₹)</label>
          <input type="number" id="pr-edit-net" class="pr-form-input" value="${editRecord.net}" readonly style="background: var(--bg-2); font-weight:bold; color:var(--text-1); font-size:16px;">
        </div>
      </div>
    `;

    if (window.VerdeModal && window.VerdeModal.edit) {
      window.VerdeModal.edit('Edit Payroll', formHtml);

      setTimeout(() => {
        const modals = document.querySelectorAll('.modal-overlay.active');
        if (!modals.length) return;
        const modal = modals[modals.length - 1];

        const btnSave = modal.querySelector('.modal-confirm-btn');
        if (btnSave) {
          const clone = btnSave.cloneNode(true);
          clone.textContent = 'Save Changes';
          btnSave.parentNode.replaceChild(clone, btnSave);

          clone.addEventListener('click', function () {
            const basic = parseFloat(document.getElementById('pr-edit-basic').value) || 0;
            const allowances = parseFloat(document.getElementById('pr-edit-allowances').value) || 0;
            const bonus = parseFloat(document.getElementById('pr-edit-bonus').value) || 0;
            const deductions = parseFloat(document.getElementById('pr-edit-deductions').value) || 0;
            const net = parseFloat(document.getElementById('pr-edit-net').value) || 0;

            if (basic <= 0) {
              if (window.VerdeToast) window.VerdeToast.error('Basic Salary must be greater than 0.');
              return;
            }

            editRecord.basic = basic;
            editRecord.allowances = allowances;
            editRecord.bonus = bonus;
            editRecord.deductions = deductions;
            editRecord.net = net;

            savePayrollData();
            renderPayrollTable();
            renderPayrollKPIs();

            if (window.VerdeToast) window.VerdeToast.success('Payroll record updated.');

            modal.classList.remove('active');
            setTimeout(() => { if (modal.parentNode) modal.parentNode.removeChild(modal); }, 200);
          });
        }
      }, 10);
    }
  };

  window.calculateEditPayrollNet = function () {
    const basic = parseFloat(document.getElementById('pr-edit-basic').value) || 0;
    const allowances = parseFloat(document.getElementById('pr-edit-allowances').value) || 0;
    const bonus = parseFloat(document.getElementById('pr-edit-bonus').value) || 0;
    const deductions = parseFloat(document.getElementById('pr-edit-deductions').value) || 0;
    const net = basic + allowances + bonus - deductions;
    const el = document.getElementById('pr-edit-net');
    if (el) el.value = net;
  };

  window.markPayrollPaid = function (recordId) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('team_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    const record = teamPayroll.find(r => r.id === recordId);
    if (record && record.status !== 'Paid') {
      record.status = 'Paid';
      savePayrollData();
      renderPayrollTable();
      renderPayrollKPIs();
      if (window.VerdeToast) window.VerdeToast.success('Payroll marked as paid.');
    }
  };

  window.deletePayrollRecord = function (recordId) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('team_remove')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    if (window.VerdeModal && window.VerdeModal.delete) {
      window.VerdeModal.delete(
        'Delete Payroll',
        'Are you sure you want to delete this payroll record?',
        function () {
          teamPayroll = teamPayroll.filter(r => r.id !== recordId);
          savePayrollData();
          if (window.verdeFirestore) {
            window.verdeFirestore.collection('finance_payroll').doc(recordId).delete().catch(err => {
              console.warn('[VERDE OS] Error deleting payroll from Firestore:', err);
            });
          }
          renderPayrollTable();
          renderPayrollKPIs();
          if (window.VerdeToast) window.VerdeToast.success('Payroll record deleted.');
        }
      );
    }
  };

  window.generatePayslip = function (recordId) {
    const record = teamPayroll.find(r => r.id === recordId);
    if (!record) return;
    const emp = teamEmployees.find(e => e.id === record.empId) || { name: 'Unknown', id: record.empId, department: 'Executive', role: 'Co-Founder' };
    const monthStr = record.month ? new Date(record.month + '-01').toLocaleString('default', { month: 'long', year: 'numeric' }) : '—';
    const isAutoRecord = record.absentDeduction != null || record.wfhDeduction != null || record.lateDeduction != null;

    let tableHtml = '';
    if (isAutoRecord) {
      tableHtml = `
        <table class="payslip-table">
          <thead>
            <tr>
              <th style="width:50%;">Earnings & Base Share</th>
              <th class="amount">Amount</th>
              <th style="width:50%; border-left: 2px solid #ddd;">Attendance Deductions</th>
              <th class="amount">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <div style="font-weight:700;">Base Share (10% of Revenue)</div>
                <div style="font-size:11px; color:#666;">Month Paid Revenue: ${formatCurrency(record.monthRevenue || 0)}</div>
              </td>
              <td class="amount">${formatCurrency(record.basic || record.base || 0)}</td>
              <td style="border-left: 2px solid #ddd;">
                <div style="font-weight:700;">Absent Deductions</div>
                <div style="font-size:11px; color:#666;">${record.absentDays || 0} day(s) &times; ${formatCurrency(record.dailyRate || 0)}/day</div>
              </td>
              <td class="amount" style="color:#b91c1c;">${(record.absentDeduction || 0) > 0 ? ('-' + formatCurrency(record.absentDeduction)) : '₹0'}</td>
            </tr>
            <tr>
              <td>
                <div style="font-weight:700;">Total Worked Time</div>
                <div style="font-size:11px; color:#666;">${record.workedHoursDisplay || (record.workedDays + ' days')} (${record.workedDays || 0} worked days)</div>
              </td>
              <td class="amount">—</td>
              <td style="border-left: 2px solid #ddd;">
                <div style="font-weight:700;">WFH Deductions (50%)</div>
                <div style="font-size:11px; color:#666;">${record.wfhDays || 0} day(s) &times; ${formatCurrency(Math.round((record.dailyRate || 0) * 0.5))}/day</div>
              </td>
              <td class="amount" style="color:#b91c1c;">${(record.wfhDeduction || 0) > 0 ? ('-' + formatCurrency(record.wfhDeduction)) : '₹0'}</td>
            </tr>
            <tr>
              <td>
                <div style="font-weight:700;">Schedule & Rates</div>
                <div style="font-size:11px; color:#666;">${record.workingDays || 30} working days &bull; ${formatCurrency(record.hourlyRate || 0)}/hr</div>
              </td>
              <td class="amount">—</td>
              <td style="border-left: 2px solid #ddd;">
                <div style="font-weight:700;">Late Check-In Delay</div>
                <div style="font-size:11px; color:#666;">${record.lateHours || 0}h late &times; ${formatCurrency(record.hourlyRate || 0)}/hr</div>
              </td>
              <td class="amount" style="color:#b91c1c;">${(record.lateDeduction || 0) > 0 ? ('-' + formatCurrency(record.lateDeduction)) : '₹0'}</td>
            </tr>
            <tr style="background:#f9f9f9; font-weight:700;">
              <td>Total Base Share</td>
              <td class="amount">${formatCurrency(record.basic || record.base || 0)}</td>
              <td style="border-left: 2px solid #ddd;">Total Deductions</td>
              <td class="amount" style="color:#b91c1c;">-${formatCurrency(record.deductions || 0)}</td>
            </tr>
          </tbody>
        </table>
      `;
    } else {
      tableHtml = `
        <table class="payslip-table">
          <thead>
            <tr>
              <th style="width:50%;">Earnings</th>
              <th class="amount">Amount</th>
              <th style="width:50%; border-left: 2px solid #ddd;">Deductions</th>
              <th class="amount">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Basic Salary</td>
              <td class="amount">${formatCurrency(record.basic || record.base || 0)}</td>
              <td style="border-left: 2px solid #ddd;">Tax / Other Deductions</td>
              <td class="amount">${formatCurrency(record.deductions || 0)}</td>
            </tr>
            <tr>
              <td>Allowances</td>
              <td class="amount">${formatCurrency(record.allowances || 0)}</td>
              <td style="border-left: 2px solid #ddd;"></td>
              <td class="amount"></td>
            </tr>
            <tr>
              <td>Bonus</td>
              <td class="amount">${formatCurrency(record.bonus || 0)}</td>
              <td style="border-left: 2px solid #ddd;"></td>
              <td class="amount"></td>
            </tr>
            <tr style="background:#f9f9f9; font-weight:700;">
              <td>Total Earnings</td>
              <td class="amount">${formatCurrency((record.basic || record.base || 0) + (record.allowances || 0) + (record.bonus || 0))}</td>
              <td style="border-left: 2px solid #ddd;">Total Deductions</td>
              <td class="amount">${formatCurrency(record.deductions || 0)}</td>
            </tr>
          </tbody>
        </table>
      `;
    }

    const payslipHtml = `
      <style>
        .payslip-container { padding: 24px; background: #fff; color: #000; border-radius: 8px; }
        .payslip-header { display: flex; justify-content: space-between; border-bottom: 2px solid #eee; padding-bottom: 16px; margin-bottom: 24px; }
        .payslip-logo { font-size: 24px; font-weight: 900; letter-spacing: -1px; color: #111; }
        .payslip-title { font-size: 18px; font-weight: 700; color: #555; text-align: right; }
        .payslip-meta { display: flex; justify-content: space-between; margin-bottom: 32px; }
        .payslip-meta-col { display: flex; flex-direction: column; gap: 8px; }
        .payslip-meta-item { font-size: 13px; }
        .payslip-meta-item strong { font-weight: 700; width: 100px; display: inline-block; }
        .payslip-table { width: 100%; border-collapse: collapse; margin-bottom: 32px; }
        .payslip-table th, .payslip-table td { padding: 12px; border: 1px solid #ddd; font-size: 13px; }
        .payslip-table th { background: #f9f9f9; font-weight: 700; text-align: left; }
        .payslip-table td.amount { text-align: right; font-family: monospace; font-size: 14px; }
        .payslip-table th.amount { text-align: right; }
        .payslip-footer { display: flex; justify-content: space-between; align-items: flex-end; border-top: 2px solid #eee; padding-top: 24px; }
        .payslip-net { font-size: 20px; font-weight: 800; color:#111; }
        .payslip-status { padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: 800; text-transform: uppercase; }
        .status-paid { background: #dcfce7; color: #166534; }
        .status-pending { background: #fef08a; color: #854d0e; }
        .status-processed { background: #e0f2fe; color: #075985; }
        
        @media print {
            body * { visibility: hidden; }
            #payslip-print-area, #payslip-print-area * { visibility: visible; }
            #payslip-print-area { position: absolute; left: 0; top: 0; width: 100%; }
        }
      </style>
      <div id="payslip-print-area" class="payslip-container">
        <div class="payslip-header">
          <div>
            <div class="payslip-logo">VERDE LABS</div>
            <div style="font-size:12px; color:#666; margin-top:4px;">Verde Labs ERP &bull; Executive Payroll System</div>
          </div>
          <div>
            <div class="payslip-title">PAYSLIP</div>
            <div style="font-size:13px; color:#666; margin-top:4px; text-align:right;">${monthStr}</div>
          </div>
        </div>
        
        <div class="payslip-meta">
          <div class="payslip-meta-col">
            <div class="payslip-meta-item"><strong>Employee Name:</strong> ${emp.name}</div>
            <div class="payslip-meta-item"><strong>Employee ID:</strong> ${emp.id}</div>
          </div>
          <div class="payslip-meta-col">
            <div class="payslip-meta-item"><strong>Department:</strong> ${emp.department}</div>
            <div class="payslip-meta-item"><strong>Designation:</strong> ${emp.role}</div>
          </div>
        </div>
        
        ${tableHtml}
        
        <div class="payslip-footer">
          <div>
            <span class="payslip-status status-${(record.status || 'Pending').toLowerCase()}">${record.status || 'Pending'}</span>
          </div>
          <div style="text-align:right;">
            <div style="font-size:12px; color:#666; font-weight:700; text-transform:uppercase; margin-bottom:4px;">Net Payable Salary</div>
            <div class="payslip-net">${formatCurrency(record.net || 0)}</div>
          </div>
        </div>
      </div>
      <div style="display:flex; justify-content:flex-end; gap:12px; margin-top:24px;" id="payslip-custom-footer">
        <button class="btn btn-ghost btn-sm" style="border:1px solid var(--border);" onclick="const m = this.closest('.modal-overlay'); m.classList.remove('active'); setTimeout(()=>m.remove(),200);">Close</button>
        <button class="btn btn-primary btn-sm" onclick="window.print()">Print Payslip</button>
      </div>
    `;

    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: 'Payslip — ' + emp.name + ' (' + monthStr + ')',
        body: payslipHtml,
        confirmText: 'Dummy',
        cancelText: 'Close'
      });

      setTimeout(() => {
        const modals = document.querySelectorAll('.modal-overlay.active');
        if (!modals.length) return;
        const modal = modals[modals.length - 1];

        const modalContent = modal.querySelector('.modal-content');
        if (modalContent) {
          modalContent.style.maxWidth = '800px';
          modalContent.style.width = '100%';

          // Hide default modal buttons footer in favor of custom footer
          const divs = modalContent.querySelectorAll('div');
          const defaultFooter = divs[divs.length - 1];
          if (defaultFooter && defaultFooter.id !== 'payslip-custom-footer' && defaultFooter.style.justifyContent === 'flex-end') {
            defaultFooter.style.display = 'none';
          }
        }
      }, 20);
    }
  };

  // ── ONSITE WORK TODAY UI & SYNC ──
  function renderOnsiteWorkToday() {
    const listEl = document.getElementById('onsite-work-list');
    const badgeEl = document.getElementById('onsite-count-badge');
    const dateBadgeEl = document.getElementById('onsite-date-badge');
    const addBtn = document.getElementById('btn-onsite-add');
    if (!listEl) return;

    const todayStr = getLocalDateString();
    const parts = todayStr.split('-');
    const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    if (dateBadgeEl) dateBadgeEl.textContent = todayStr + ' (' + dObj.toLocaleDateString('en-US', { weekday: 'short' }) + ')';

    const isAdmin = window.VERDE_PERMISSIONS && window.VERDE_PERMISSIONS.can('team_add');
    if (addBtn) addBtn.style.display = isAdmin ? 'inline-flex' : 'none';

    const entries = window.VERDE_ONSITE ? window.VERDE_ONSITE.getForDate(todayStr) : [];
    const nowD = new Date();
    const curMins = nowD.getHours() * 60 + nowD.getMinutes();

    const activeCount = entries.filter(o => {
      const sM = window.VERDE_ONSITE.parseTimeToMins(o.startTime);
      const eM = window.VERDE_ONSITE.parseTimeToMins(o.endTime);
      return (sM === null || eM === null) || (curMins >= sM && curMins <= eM);
    }).length;

    if (badgeEl) {
      badgeEl.textContent = activeCount > 0
        ? `${activeCount} Active · ${entries.length} Total`
        : `${entries.length} Scheduled`;
      badgeEl.style.background = activeCount > 0 ? 'rgba(16,185,129,0.12)' : 'rgba(0,0,138,0.08)';
      badgeEl.style.color = activeCount > 0 ? '#059669' : 'var(--primary)';
    }

    if (!entries.length) {
      listEl.innerHTML = `<div style="padding:14px; text-align:center; font-size:12.5px; color:var(--text-3); border:1px dashed var(--border); border-radius:10px;">No onsite work scheduled for today.</div>`;
      return;
    }

    const sorted = entries.slice().sort((a, b) => String(a.startTime || '').localeCompare(String(b.startTime || '')));
    listEl.innerHTML = sorted.map(o => {
      const emp = teamEmployees.find(e => e.id === o.empId) || { id: o.empId, name: o.empName || o.empId, initials: String(o.empName || o.empId).slice(0, 2).toUpperCase(), avatarBg: 'var(--primary)' };
      const sM = window.VERDE_ONSITE.parseTimeToMins(o.startTime);
      const eM = window.VERDE_ONSITE.parseTimeToMins(o.endTime);
      const isActive = (sM === null || eM === null) || (curMins >= sM && curMins <= eM);
      const isUpcoming = sM !== null && curMins < sM;
      const statusHtml = isActive
        ? `<span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:999px; background:rgba(16,185,129,0.12); color:#059669;">Active · Staying Checked In</span>`
        : isUpcoming
          ? `<span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:999px; background:#fef3c7; color:#b45309;">Upcoming</span>`
          : `<span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:999px; background:var(--bg-2); color:var(--text-3);">Ended</span>`;
      const escPurpose = String(o.purpose || '').replace(/</g, '&lt;');
      const escClient = String(o.client || '').replace(/</g, '&lt;');
      const escLoc = String(o.location || '').replace(/</g, '&lt;');
      const escNote = String(o.note || '').replace(/</g, '&lt;');
      const timeLabel = `${window.VERDE_ONSITE.formatTime12(o.startTime)} – ${window.VERDE_ONSITE.formatTime12(o.endTime)}`;
      const metaParts = [escClient ? `Client: ${escClient}` : '', escLoc, escNote].filter(Boolean);

      return `
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; padding:10px 12px; border:1px solid var(--border); border-radius:10px; background:var(--surface);">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <div class="team-avatar-lg" style="width:32px; height:32px; font-size:11px; border-radius:50%; overflow:hidden; background:${((window.VERDE_SESSION && window.VERDE_SESSION.getEmployeeAvatarUrl && window.VERDE_SESSION.getEmployeeAvatarUrl(emp)) ? 'transparent' : (emp.avatarBg || 'var(--primary)') + '-10')}; color:${emp.avatarBg || 'var(--primary)'};">${(window.VERDE_SESSION && window.VERDE_SESSION.renderAvatarContent) ? window.VERDE_SESSION.renderAvatarContent(window.VERDE_SESSION.getEmployeeAvatarUrl(emp), emp.initials || 'XX') : (emp.initials || 'XX')}</div>
            <div style="min-width:0;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <span style="font-weight:700; font-size:13.5px; color:var(--text-1);">${emp.name}</span>
                ${escPurpose ? `<span style="font-size:11px; font-weight:700; color:#4f46e5; background:#eef2ff; padding:2px 8px; border-radius:999px;">${escPurpose}</span>` : ''}
                <span style="font-size:11.5px; font-weight:700; color:#0369a1; background:#e0f2fe; padding:2px 8px; border-radius:999px;">${timeLabel}</span>
                ${statusHtml}
              </div>
              ${metaParts.length ? `<div style="font-size:12px; color:var(--text-3); margin-top:2px;">${metaParts.join(' · ')}</div>` : ''}
            </div>
          </div>
          ${isAdmin ? `
          <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
            <button type="button" class="btn btn-sm btn-ghost" onclick="window.openOnsiteWorkModal('${o.id}')">Edit</button>
            <button type="button" class="btn btn-sm btn-ghost" style="color:var(--danger);" onclick="window.deleteOnsiteWorkEntry('${o.id}')">Remove</button>
          </div>` : ''}
        </div>
      `;
    }).join('');
  }
  window.renderOnsiteWorkToday = renderOnsiteWorkToday;

  window.openOnsiteWorkModal = function (editId) {
    const existing = editId && window.VERDE_ONSITE ? window.VERDE_ONSITE.getAll().find(o => o.id === editId) : null;
    const todayStr = getLocalDateString();
    const empOpts = teamEmployees.map(e => `<option value="${e.id}" ${existing && existing.empId === e.id ? 'selected' : ''}>${e.name} (${e.id})</option>`).join('');

    const PURPOSES = ['Sales', 'Meeting', 'Video Shoot', 'Photography', 'Client Visit', 'Delivery / Handover', 'Event / Coverage', 'Site Inspection', 'Support / Maintenance', 'Other'];
    const purposeOpts = PURPOSES.map(p => `<option value="${p}" ${existing && existing.purpose === p ? 'selected' : ''}>${p}</option>`).join('');

    let crmClients = [];
    let crmLeads = [];
    try {
      const rc = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_crm_clients']) || localStorage.getItem('verde_os_crm_clients');
      if (rc) crmClients = JSON.parse(rc) || [];
    } catch (e) { }
    try {
      const rl = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_crm_leads']) || localStorage.getItem('verde_os_crm_leads');
      if (rl) crmLeads = JSON.parse(rl) || [];
    } catch (e) { }
    if (!crmClients.length && window.VerdeServices && window.VerdeServices.CRM && typeof window.VerdeServices.CRM.getClients === 'function') {
      try { crmClients = window.VerdeServices.CRM.getClients() || []; } catch (e) { }
    }

    const clientNamesSeen = new Set();
    const clientOptItems = [];
    crmClients.forEach(c => {
      if (!c || c.isDeleted) return;
      const st = String(c.status || '').trim().toLowerCase();
      if (st === 'deleted' || st === 'archived') return;
      const label = String(c.company || c.name || c.contactPerson || '').trim();
      if (!label || clientNamesSeen.has(label.toLowerCase())) return;
      clientNamesSeen.add(label.toLowerCase());
      const escL = label.replace(/"/g, '&quot;').replace(/</g, '&lt;');
      clientOptItems.push(`<option value="${escL}" ${existing && existing.client === label ? 'selected' : ''}>${escL}</option>`);
    });
    const leadOptItems = [];
    crmLeads.forEach(l => {
      if (!l || l.isDeleted) return;
      const st = String(l.status || '').trim().toLowerCase();
      if (st === 'deleted' || st === 'archived' || st === 'lost' || st === 'won' || st === 'completed') return;
      const label = String(l.company || l.name || '').trim();
      if (!label || clientNamesSeen.has(label.toLowerCase())) return;
      clientNamesSeen.add(label.toLowerCase());
      const escL = label.replace(/"/g, '&quot;').replace(/</g, '&lt;');
      leadOptItems.push(`<option value="${escL}" ${existing && existing.client === label ? 'selected' : ''}>${escL}</option>`);
    });
    const existingCustomOpt = (existing && existing.client && !clientNamesSeen.has(existing.client.toLowerCase()))
      ? `<option value="${String(existing.client).replace(/"/g, '&quot;')}" selected>${String(existing.client).replace(/</g, '&lt;')}</option>`
      : '';
    const clientOpts =
      `<option value="">— Select Client (Optional) —</option>` +
      existingCustomOpt +
      (clientOptItems.length ? `<optgroup label="Clients">${clientOptItems.join('')}</optgroup>` : '') +
      (leadOptItems.length ? `<optgroup label="Leads">${leadOptItems.join('')}</optgroup>` : '');

    const body = `
      <div style="display:grid; gap:12px;">
        <div>
          <label class="att-form-label" style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Team Member</label>
          <select id="ons-emp" class="att-form-select" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text-1);">${empOpts}</select>
        </div>
        <div>
          <label class="att-form-label" style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Date</label>
          <input type="date" id="ons-date" class="att-form-input" value="${existing ? existing.date : todayStr}" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text-1);" />
        </div>
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <label class="att-form-label" style="font-size:12px; font-weight:700;">Time Period</label>
            <div style="display:flex; gap:4px;">
              <button type="button" class="btn btn-ghost btn-sm" style="font-size:10.5px; padding:2px 6px; height:22px;" onclick="document.getElementById('ons-start').value='10:00';document.getElementById('ons-end').value='18:00';">Full Day</button>
              <button type="button" class="btn btn-ghost btn-sm" style="font-size:10.5px; padding:2px 6px; height:22px;" onclick="document.getElementById('ons-start').value='10:00';document.getElementById('ons-end').value='14:00';">10–2</button>
              <button type="button" class="btn btn-ghost btn-sm" style="font-size:10.5px; padding:2px 6px; height:22px;" onclick="document.getElementById('ons-start').value='14:00';document.getElementById('ons-end').value='18:00';">2–6</button>
            </div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
            <input type="time" id="ons-start" value="${existing ? existing.startTime : '10:00'}" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text-1);" />
            <input type="time" id="ons-end" value="${existing ? existing.endTime : '18:00'}" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text-1);" />
          </div>
        </div>
        <div>
          <label class="att-form-label" style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Purpose</label>
          <select id="ons-purpose" class="att-form-select" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text-1);">${purposeOpts}</select>
        </div>
        <div>
          <label class="att-form-label" style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Client</label>
          <select id="ons-client" class="att-form-select" style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text-1);">${clientOpts}</select>
        </div>
        <div>
          <label class="att-form-label" style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Location / Site Address (Optional)</label>
          <input type="text" id="ons-loc" value="${existing ? String(existing.location || '').replace(/"/g, '&quot;') : ''}" placeholder="e.g. Client Office, Shoot Site..." style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text-1);" />
        </div>
        <div>
          <label class="att-form-label" style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Work / Notes (Optional)</label>
          <input type="text" id="ons-note" value="${existing ? String(existing.note || '').replace(/"/g, '&quot;') : ''}" placeholder="e.g. Additional details..." style="width:100%; padding:8px 10px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text-1);" />
        </div>
      </div>
    `;

    window.VerdeModal.confirm({
      title: existing ? 'Edit Onsite Work' : 'Assign Onsite Work',
      body: body,
      confirmText: existing ? 'Save Changes' : 'Save Onsite Work',
      onConfirm: function () {
        const empId = document.getElementById('ons-emp').value;
        const date = document.getElementById('ons-date').value || todayStr;
        const startTime = document.getElementById('ons-start').value;
        const endTime = document.getElementById('ons-end').value;
        const purpose = document.getElementById('ons-purpose') ? document.getElementById('ons-purpose').value : '';
        const client = document.getElementById('ons-client') ? document.getElementById('ons-client').value : '';
        const location = document.getElementById('ons-loc').value.trim();
        const note = document.getElementById('ons-note').value.trim();
        if (!empId || !startTime || !endTime) {
          if (window.VerdeToast) window.VerdeToast.error('Select a member and valid time period.');
          return false;
        }
        if (endTime <= startTime) {
          if (window.VerdeToast) window.VerdeToast.error('End time must be after start time.');
          return false;
        }
        const emp = teamEmployees.find(e => e.id === empId);
        const curUser = (window.VERDE_SESSION && window.VERDE_SESSION.getUser()) || {};
        if (window.VERDE_ONSITE) {
          window.VERDE_ONSITE.save({
            id: existing ? existing.id : undefined,
            empId,
            empName: emp ? emp.name : empId,
            date,
            startTime,
            endTime,
            purpose,
            client,
            location,
            note,
            createdBy: curUser.name || 'Admin'
          }).then(() => {
            if (window.VerdeToast) window.VerdeToast.success(`Onsite work saved for ${emp ? emp.name : empId}.`);
            renderOnsiteWorkToday();
            renderAttendanceTable();
          }).catch(() => {
            if (window.VerdeToast) window.VerdeToast.error('Could not sync onsite work.');
          });
        }
      }
    });
  };

  window.deleteOnsiteWorkEntry = function (id) {
    if (!id || !window.VERDE_ONSITE) return;
    window.VerdeModal.delete('Remove Onsite Work', 'Remove this onsite work record? The member will follow normal ERP checkout rules.', function () {
      window.VERDE_ONSITE.remove(id).then(() => {
        if (window.VerdeToast) window.VerdeToast.info('Onsite work entry removed.');
        renderOnsiteWorkToday();
        renderAttendanceTable();
      });
    });
  };

  window.addEventListener('verde:onsite-updated', function () {
    renderOnsiteWorkToday();
    renderAttendanceTable();
  });
  window.addEventListener('verde:employees-updated', renderOnsiteWorkToday);
  setInterval(renderOnsiteWorkToday, 60000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { initTeamWorkspace(); setTimeout(renderOnsiteWorkToday, 200); });
  } else {
    initTeamWorkspace();
    setTimeout(renderOnsiteWorkToday, 200);
  }
})();