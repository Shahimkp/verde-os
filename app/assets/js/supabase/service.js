/* ==========================================================================
   VERDE OS — SUPABASE REALTIME SYNC SERVICE
   High-speed PostgreSQL sync engine with zero write limits & instant WebSockets
   Includes automatic schema normalization & column filtering (PGRST102/204 immunity)
   ========================================================================== */

(function () {
  'use strict';
  if (window.__VERDE_SUPABASE_SERVICE_LOADED__) return;
  window.__VERDE_SUPABASE_SERVICE_LOADED__ = true;

  var TABLE_SCHEMAS = {
    team_employees: ['id', 'name', 'email', 'role', 'department', 'initials', 'avatarBg', 'status', 'workload', 'phone', 'location', 'joinDate', 'salary', 'currency', 'employmentType', 'gender', 'dob', 'skills', 'notes', 'bank', 'migratedAt'],
    team_attendance: ['id', 'empId', 'date', 'checkIn', 'checkOut', 'hours', 'status'],
    team_leaves: ['id', 'empId', 'type', 'startDate', 'endDate', 'days', 'reason', 'status', 'appliedOn', 'actionedBy', 'actionedOn'],
    finance_payroll: ['id', 'empId', 'month', 'year', 'baseSalary', 'deductions', 'bonuses', 'netSalary', 'status', 'paidAt'],
    projects: ['id', 'name', 'client', 'category', 'status', 'priority', 'progress', 'startDate', 'dueDate', 'budget', 'department', 'manager', 'managingPerson', 'owner', 'tags', 'isDraft', 'isDeleted', 'team', 'detailedTeam', 'deliverables', 'milestones', 'activities', 'files', 'notes', 'internalNotes', 'createdAt', 'updatedAt'],
    tasks: ['id', 'title', 'description', 'projectId', 'project', 'assigneeId', 'assignee', 'status', 'priority', 'dueDate', 'estimatedHours', 'tags', 'subtasks', 'attachments', 'attachmentsCount', 'comments', 'commentsCount', 'dependencies', 'timeline', 'recurrence', 'reminder', 'recurringParentId', 'isDeleted', 'isArchived', 'completedBy', 'completedAt', 'lastModifiedBy', 'lastModifiedTimestamp', 'lastModifiedClient', 'lastModifiedAction', 'createdAt', 'updatedAt'],
    crm_leads: ['id', 'name', 'company', 'email', 'phone', 'source', 'value', 'status', 'priority', 'assignedTo', 'contactPerson', 'clientId', 'notes', 'activities', 'meetings', 'createdAt', 'updatedAt'],
    crm_clients: ['id', 'company', 'contactPerson', 'email', 'phone', 'industry', 'status', 'revenue', 'leadId', 'notes', 'projects', 'proposals', 'meetings', 'activities', 'createdAt', 'updatedAt'],
    crm_partners: ['id', 'company', 'contactPerson', 'email', 'phone', 'type', 'status', 'dealsCount', 'notes', 'activities', 'meetings', 'createdAt', 'updatedAt'],
    crm_proposals: ['id', 'title', 'clientId', 'value', 'status', 'validUntil', 'items', 'notes'],
    finance_invoices: ['id', 'invoiceNumber', 'clientName', 'issueDate', 'dueDate', 'total', 'status'],
    finance_expenses: ['id', 'expenseId', 'title', 'category', 'amount', 'gst', 'gstRate', 'gstApplied', 'total', 'date', 'vendor', 'paymentMethod', 'status', 'notes', 'receiptName', 'receiptAttached'],
    finance_payments: ['id', 'invoiceId', 'amount', 'method', 'reference', 'paidAt', 'notes'],
    finance_payroll: ['id', 'empId', 'month', 'year', 'baseSalary', 'deductions', 'bonuses', 'netSalary', 'status', 'paidAt'],
    marketing_campaigns: ['id', 'name', 'platform', 'budget', 'status', 'perf', 'migratedAt'],
    meetings: ['id', 'title', 'purpose', 'owner', 'client', 'clientId', 'partnerId', 'leadId', 'targetType', 'date', 'time', 'duration', 'status', 'notes', 'createdAt'],
    reports: ['id', 'title', 'type', 'period', 'author', 'content', 'createdAt'],
    team_chat_messages: ['id', 'conversationId', 'message', 'senderName', 'senderId', 'timestamp', 'readBy', 'notifiedTo'],
    user_presence: ['id', 'empId', 'name', 'email', 'role', 'page', 'status', 'lastSeen', 'updatedAt'],
    cold_mail_niches: ['id', 'name', 'description', 'isDeleted', 'createdAt', 'updatedAt', 'lastModifiedBy', 'lastModifiedTimestamp', 'lastModifiedClient'],
    cold_mail_templates: ['id', 'nicheId', 'nicheName', 'name', 'subject', 'bodyHtml', 'bodyText', 'fileName', 'isDeleted', 'createdBy', 'createdAt', 'updatedAt', 'lastModifiedBy', 'lastModifiedTimestamp', 'lastModifiedClient'],
    cold_mail_logs: ['id', 'nicheId', 'nicheName', 'templateId', 'templateName', 'toEmail', 'toName', 'company', 'subject', 'bodyPreview', 'status', 'error', 'providerMessageId', 'sentBy', 'sentAt', 'createdAt', 'updatedAt', 'lastModifiedTimestamp', 'lastModifiedClient'],
    mail_messages: ['id', 'uid', 'folder', 'direction', 'mailbox', 'messageId', 'inReplyTo', 'fromName', 'fromEmail', 'toEmail', 'subject', 'snippet', 'bodyText', 'date', 'isRead', 'isStarred', 'isReply', 'isBounce', 'isTargetClient', 'convertedLeadId', 'reminderAt', 'reminderNote', 'reminderNotified', 'isDeleted', 'createdAt', 'updatedAt']
  };

  var MODULE_SYNC_MAP = [
    { key: 'verde_os_crm_leads', table: 'crm_leads', event: 'verde:leads-updated' },
    { key: 'verde_os_crm_clients', table: 'crm_clients', event: 'verde:clients-updated' },
    { key: 'verde_os_crm_partners', table: 'crm_partners', event: 'verde:partners-updated' },
    { key: 'verde_os_crm_proposals', table: 'crm_proposals', event: 'verde:proposals-updated' },
    { key: 'verde_os_projects', table: 'projects', event: 'verde:projects-updated' },
    { key: 'verde_os_tasks', table: 'tasks', event: 'verde:tasks-updated' },
    { key: 'verde_finance_invoices', table: 'finance_invoices', event: 'verde:invoices-updated', altKey: 'verde_os_finance_transactions' },
    { key: 'verde_finance_expenses', table: 'finance_expenses', event: 'verde:expenses-updated' },
    { key: 'verde_finance_payments', table: 'finance_payments', event: 'verde:payments-updated' },
    { key: 'verde_os_team_employees', table: 'team_employees', event: 'verde:employees-updated' },
    { key: 'verde_os_team_attendance', table: 'team_attendance', event: 'verde:attendance-updated' },
    { key: 'verde_os_team_leaves', table: 'team_leaves', event: 'verde:leaves-updated' },
    { key: 'verde_os_team_payroll', table: 'finance_payroll', event: 'verde:payroll-updated' },
    { key: 'verde_os_marketing', table: 'marketing_campaigns', event: 'verde:marketing-updated' },
    { key: 'verde_os_meetings', table: 'meetings', event: 'verde:meetings-updated' },
    { key: 'verde_os_reports', table: 'reports', event: 'verde:reports-updated' },
    { key: 'verde_os_team_chat_messages', table: 'team_chat_messages', event: 'verde:chat-updated' },
    { key: 'verde_cold_mail_niches', table: 'cold_mail_niches', event: 'verde:cold-mail-updated' },
    { key: 'verde_cold_mail_templates', table: 'cold_mail_templates', event: 'verde:cold-mail-updated' },
    { key: 'verde_cold_mail_logs', table: 'cold_mail_logs', event: 'verde:cold-mail-updated' },
    { key: 'verde_os_data_workbooks', table: 'data_workbooks', event: 'verde:datas-updated' },
    { key: 'verde_os_mail_messages', table: 'mail_messages', event: 'verde:mail-updated' }
  ];

  var TASKS_RESET_EPOCH = '2026-10-05T08:15:00.000Z';
  var isSyncingFromRemote = false;
  var seenRemoteTaskNotifs = new Set();
  var previousTableData = {};

  function notifyRemoteTaskChange(eventType, row, prevRow) {
    try {
      if (!row || !row.id || !window.VerdeServices || !window.VerdeServices.Notifications) return;
      var dedupeKey = row.id + ':' + (row.lastModifiedTimestamp || row.updatedAt || eventType);
      if (seenRemoteTaskNotifs.has(dedupeKey)) return;
      seenRemoteTaskNotifs.add(dedupeKey);
      if (seenRemoteTaskNotifs.size > 200) seenRemoteTaskNotifs.clear();

      var curSess = null;
      try { curSess = JSON.parse(localStorage.getItem('verde_session') || 'null'); } catch (e) {}
      var curEmpId = curSess ? String(curSess.employeeId || curSess.id || '').toLowerCase() : '';
      var curName = curSess ? String(curSess.name || '').toLowerCase() : '';
      var actor = row.lastModifiedBy || 'Teammate';
      if (curName && actor.toLowerCase() === curName) return;

      var rowAssigneeId = String(row.assigneeId || '').toLowerCase();
      var rowAssigneeName = String(row.assignee || '').toLowerCase();
      var isForMe = (curEmpId && rowAssigneeId === curEmpId) || (curName && rowAssigneeName === curName);
      var action = row.lastModifiedAction || (eventType === 'INSERT' ? 'created' : 'updated');
      var url = '/app/tasks/index.html?taskId=' + encodeURIComponent(row.id);

      if (eventType === 'INSERT' || action === 'assigned') {
        if (row.assigneeId && row.assigneeId !== 'Unassigned' && !isForMe) return;
        var tTitle = action === 'assigned' ? 'Task Assigned' : 'New Task Created';
        var tDesc = action === 'assigned'
          ? ('"' + row.title + '" was assigned to ' + (row.assignee || 'you') + ' by ' + actor)
          : ('"' + row.title + '" was created by ' + actor);
        window.VerdeServices.Notifications.addNotification(tTitle, tDesc, { type: 'task', soundType: 'chime', url: url, remotePush: false });
      } else if (prevRow && prevRow.status !== row.status) {
        if (row.status === 'Completed') {
          window.VerdeServices.Notifications.addNotification('Task Completed', '"' + row.title + '" was completed by ' + actor + '.', { type: 'task', soundType: 'success', url: url, remotePush: false });
        } else if (isForMe) {
          window.VerdeServices.Notifications.addNotification('Task Status Updated', '"' + row.title + '" moved to ' + row.status + ' by ' + actor, { type: 'task', soundType: 'chime', url: url, remotePush: false });
        }
      }
    } catch (e) { }
  }

  function schemaValuesEqual(table, a, b) {
    if (!a || !b) return false;
    var cols = TABLE_SCHEMAS[table];
    if (!cols || !Array.isArray(cols)) {
      return JSON.stringify(a) === JSON.stringify(b);
    }
    for (var i = 0; i < cols.length; i++) {
      var k = cols[i];
      if (k === 'lastModifiedTimestamp' || k === 'lastModifiedClient' || k === 'updatedAt' || k === 'createdAt') continue;
      var va = (a[k] === undefined || a[k] === null) ? null : a[k];
      var vb = (b[k] === undefined || b[k] === null) ? null : b[k];
      if (va !== vb && JSON.stringify(va) !== JSON.stringify(vb)) return false;
    }
    return true;
  }

  function getRowDiffKey(table, row) {
    if (!row || typeof row !== 'object') return '';
    var cols = TABLE_SCHEMAS[table];
    if (!cols || !Array.isArray(cols)) {
      return JSON.stringify(row);
    }
    var snap = {};
    for (var i = 0; i < cols.length; i++) {
      var k = cols[i];
      if (k === 'lastModifiedTimestamp' || k === 'lastModifiedClient' || k === 'updatedAt' || k === 'createdAt') continue;
      var v = row[k];
      if (v !== undefined && v !== null) snap[k] = v;
    }
    return JSON.stringify(snap);
  }

  function getRecordTimestamp(rec) {
    if (!rec) return 0;
    var ts = 0;
    if (rec.lastModifiedTimestamp) {
      ts = Number(rec.lastModifiedTimestamp);
    }
    if (!ts && rec.updatedAt) {
      ts = new Date(rec.updatedAt).getTime();
    }
    if (!ts && rec.createdAt) {
      ts = new Date(rec.createdAt).getTime();
    }
    if (!ts && rec.created_at) {
      ts = new Date(rec.created_at).getTime();
    }
    return isNaN(ts) ? 0 : ts;
  }

  function enqueuePendingUpsert(table, data) {
    if (!data) return;
    try {
      var key = 'verde_pending_upserts_' + table;
      window._verdeMemoryStorage = window._verdeMemoryStorage || {};
      var existing = [];
      // Read from memory first, then localStorage fallback
      var raw = window._verdeMemoryStorage[key] || localStorage.getItem(key);
      if (raw) existing = JSON.parse(raw);
      if (!Array.isArray(existing)) existing = [];
      var items = Array.isArray(data) ? data : [data];
      var map = {};
      existing.forEach(function (it) { if (it && it.id) map[it.id] = it; });
      items.forEach(function (it) { if (it && it.id) map[it.id] = it; });
      var merged = Object.keys(map).map(function (k) { return map[k]; });
      // Cap at 50 to prevent unbounded growth
      if (merged.length > 50) merged = merged.slice(-50);
      window._verdeMemoryStorage[key] = JSON.stringify(merged);
    } catch (e) { }
  }

  function dequeuePendingUpsert(table, successfulItems) {
    if (!successfulItems) return;
    try {
      var key = 'verde_pending_upserts_' + table;
      window._verdeMemoryStorage = window._verdeMemoryStorage || {};
      var raw = window._verdeMemoryStorage[key] || localStorage.getItem(key);
      if (!raw) return;
      var existing = JSON.parse(raw);
      if (!Array.isArray(existing)) return;
      var items = Array.isArray(successfulItems) ? successfulItems : [successfulItems];
      var successIds = new Set(items.map(function (it) { return it && it.id; }).filter(Boolean));
      var remaining = existing.filter(function (it) { return it && !successIds.has(it.id); });
      if (remaining.length > 0) {
        window._verdeMemoryStorage[key] = JSON.stringify(remaining);
      } else {
        delete window._verdeMemoryStorage[key];
        try { localStorage.removeItem(key); } catch(e) {}
      }
    } catch (e) { }
  }

  function flushPendingUpserts(table) {
    if (!window.verdeSupabase) return;
    try {
      var key = 'verde_pending_upserts_' + table;
      window._verdeMemoryStorage = window._verdeMemoryStorage || {};
      var raw = window._verdeMemoryStorage[key] || localStorage.getItem(key);
      if (!raw) return;
      var pending = JSON.parse(raw);
      if (Array.isArray(pending) && pending.length > 0) {
        console.log('[VERDE OS Supabase] Flushing ' + pending.length + ' pending offline record(s) for ' + table + '...');
        upsertToSupabase(table, pending);
      }
    } catch (e) { }
  }

  function sanitizeAndNormalizeRows(table, rawRows) {
    if (!rawRows) return [];
    var rows = Array.isArray(rawRows) ? rawRows : [rawRows];

    if (table === 'finance_invoices') {
      return rows.map(function (r) {
        if (!r || typeof r !== 'object') return null;
        var invId = r.id || ('INV-' + Date.now());
        return {
          id: String(invId),
          invoiceNumber: String(r.invoiceNumber || invId),
          clientName: String(r.clientName || ''),
          issueDate: r.issueDate ? String(r.issueDate) : null,
          dueDate: r.dueDate ? String(r.dueDate) : null,
          total: String(r.total !== undefined && r.total !== null ? r.total : 0),
          status: r.status || 'Draft'
        };
      }).filter(Boolean);
    }

    if (table === 'finance_payments') {
      return rows.map(function (r) {
        if (!r || typeof r !== 'object') return null;
        var payId = r.id || ('PAY-' + Date.now());
        return {
          id: String(payId),
          invoiceId: r.paymentId || r.refNumber || r.invoiceId || null,
          amount: String(r.amount !== undefined ? r.amount : 0),
          method: r.method || null,
          reference: r.refNumber || r.transactionId || r.reference || null,
          paidAt: r.date || r.paidAt || null,
          notes: JSON.stringify(r)
        };
      }).filter(Boolean);
    }

    if (table === 'finance_payroll') {
      return rows.map(function (r) {
        if (!r || typeof r !== 'object') return null;
        var rId = r.id || ('PR-' + Date.now() + '-' + (r.empId || 'EMP'));
        return {
          id: String(rId),
          empId: String(r.empId || ''),
          month: String(r.month || ''),
          year: r.year ? String(r.year) : (r.month ? String(r.month).split('-')[0] : null),
          baseSalary: String(r.baseSalary || r.basic || r.base || 0),
          deductions: String(r.deductions || 0),
          bonuses: String(r.bonuses || 0),
          netSalary: String(r.netSalary || r.net || 0),
          status: r.status || 'Pending',
          paidAt: r.paidAt || null
        };
      }).filter(Boolean);
    }

    var allowed = TABLE_SCHEMAS[table];

    var sanitized = rows.map(function (r) {
      if (!r || typeof r !== 'object') return null;
      var clean = {};
      if (allowed && Array.isArray(allowed)) {
        allowed.forEach(function (k) {
          if (k in r && r[k] !== undefined) clean[k] = r[k];
        });
      } else {
        Object.keys(r).forEach(function (k) {
          if (r[k] !== undefined) clean[k] = r[k];
        });
      }
      if (!clean.id && r.id) clean.id = String(r.id);
      return clean;
    }).filter(Boolean);

    if (sanitized.length === 0) return [];

    // Ensure all objects in the batch share identical keys (avoids PostgREST PGRST102)
    var allBatchKeys = new Set();
    sanitized.forEach(function (r) {
      Object.keys(r).forEach(function (k) { allBatchKeys.add(k); });
    });

    return sanitized.map(function (r) {
      var norm = {};
      allBatchKeys.forEach(function (k) {
        norm[k] = (r[k] === undefined || r[k] === null) ? null : r[k];
      });
      return norm;
    });
  }

  function upsertToSupabase(table, data) {
    if (!data) return Promise.resolve(null);
    var items = Array.isArray(data) ? data : [data];
    if (items.length === 0) return Promise.resolve(null);

    if (!window.verdeSupabase) {
      enqueuePendingUpsert(table, items);
      return new Promise(function (resolve) {
        var attempts = 0;
        var checkInterval = setInterval(function () {
          attempts++;
          if (window.verdeSupabase) {
            clearInterval(checkInterval);
            resolve(upsertToSupabase(table, items));
          } else if (attempts > 20) {
            clearInterval(checkInterval);
            resolve(null);
          }
        }, 200);
      });
    }
    // For team_attendance: deduplicate within the batch by (empId + date) to prevent duplicate key violations
    if (table === 'team_attendance') {
      var attBatchMap = {};
      items.forEach(function(r) {
        if (!r) return;
        var k = (r.empId || '') + '_' + (r.date || '');
        attBatchMap[k] = r;
      });
      items = Object.keys(attBatchMap).map(function(k) { return attBatchMap[k]; });
    }

    var REPORTS_PACK_TYPES = {
      data_workbooks: 'verde_data_workbook',
      mail_messages: 'verde_mail_message'
    };

    if (REPORTS_PACK_TYPES[table]) {
      var packType = REPORTS_PACK_TYPES[table];
      var packedRows = items.filter(function (it) { return it && it.id; }).map(function (it) {
        var titleStr = it.title || it.subject || it.fromEmail || 'Untitled';
        var periodStr = it.department || it.folder || 'General';
        var byStr = it.updatedBy || it.createdBy || it.fromName || 'User';
        var atStr = it.updatedAt || it.date || new Date().toISOString();
        return {
          id: String(it.id),
          title: String(titleStr),
          type: packType,
          period: String(periodStr),
          data: it,
          generatedBy: String(byStr),
          generatedAt: String(atStr)
        };
      });
      if (packedRows.length === 0) return Promise.resolve(null);
      return window.verdeSupabase
        .from('reports')
        .upsert(packedRows, { onConflict: 'id' })
        .then(function (res) {
          if (res && res.error) {
            console.warn('[VERDE OS Supabase] Upsert warning for ' + table + ':', res.error);
            enqueuePendingUpsert(table, items);
          } else {
            dequeuePendingUpsert(table, items);
          }
          return res;
        })
        .catch(function (err) {
          console.warn('[VERDE OS Supabase] Upsert exception for ' + table + ':', err);
          enqueuePendingUpsert(table, items);
        });
    }

    var cleanBatch = sanitizeAndNormalizeRows(table, items);
    if (!cleanBatch || cleanBatch.length === 0) return Promise.resolve(null);

    var onConflictOption = (table === 'team_attendance') ? 'empId,date' : 'id';

    return window.verdeSupabase
      .from(table)
      .upsert(cleanBatch, { onConflict: onConflictOption })
      .then(function (res) {
        if (res && res.error) {
          if (table === 'team_attendance' && res.error.code === '23505') {
            return window.verdeSupabase.from(table).upsert(cleanBatch, { onConflict: 'id' });
          }
          if (res.error.code === 'PGRST204' && res.error.message) {
            var mCol = res.error.message.match(/Could not find the '([^']+)' column/);
            if (mCol && mCol[1] && Array.isArray(TABLE_SCHEMAS[table])) {
              TABLE_SCHEMAS[table] = TABLE_SCHEMAS[table].filter(function (c) { return c !== mCol[1]; });
              var retryBatch = sanitizeAndNormalizeRows(table, items);
              if (retryBatch && retryBatch.length > 0) {
                return window.verdeSupabase.from(table).upsert(retryBatch, { onConflict: onConflictOption }).then(function (r2) {
                  if (r2 && !r2.error) dequeuePendingUpsert(table, items);
                  return r2;
                });
              }
            }
          }
          if (res.error.code === 'PGRST205') {
            dequeuePendingUpsert(table, items);
            return res;
          }
          console.warn('[VERDE OS Supabase] Upsert warning for ' + table + ':', res.error);
          enqueuePendingUpsert(table, items);
        } else {
          dequeuePendingUpsert(table, items);
        }
        return res;
      })
      .catch(function (err) {
        console.warn('[VERDE OS Supabase] Upsert exception for ' + table + ':', err);
        enqueuePendingUpsert(table, items);
      });
  }
  window.verdeSupabaseUpsert = upsertToSupabase;

  function recordDeletedIdLocally(id) {
    if (!id) return;
    try {
      var raw = localStorage.getItem('verde_deleted_ids') || '[]';
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) arr = [];
      var sId = String(id);
      if (arr.indexOf(sId) === -1) {
        arr.push(sId);
        localStorage.setItem('verde_deleted_ids', JSON.stringify(arr.slice(-500)));
      }
    } catch (e) { }
  }

  function deleteFromSupabase(table, id) {
    if (id) {
      recordDeletedIdLocally(id);
      try { dequeuePendingUpsert(table, [{ id: id }]); } catch (e) { }
      if (previousTableData[table]) {
        delete previousTableData[table][id];
      }
    }
    if (!window.verdeSupabase || !id) return Promise.resolve(null);
    try {
      if (table === 'data_workbooks') {
        var delTs = new Date().toISOString();
        var tombRow = {
          id: String(id),
          title: 'Deleted Sheet',
          type: 'verde_data_workbook',
          period: 'Deleted',
          data: { id: String(id), isDeleted: true, deletedAt: delTs },
          generatedBy: 'User',
          generatedAt: delTs
        };
        var tQuery = window.verdeSupabase.from('reports').upsert([tombRow], { onConflict: 'id' });
        if (tQuery && typeof tQuery.then === 'function') {
          return tQuery.then(function(res) { return res; }, function() { return null; });
        }
        return Promise.resolve(null);
      }
      var targetTable = (table === 'mail_messages') ? 'reports' : table;
      var query = window.verdeSupabase
        .from(targetTable)
        .delete()
        .eq('id', id);
      if (query && typeof query.then === 'function') {
        return query.then(function(res) { return res; }, function(err) {
          console.warn('[VERDE OS Supabase] Delete exception for ' + table + ':', err);
          return null;
        });
      }
      return Promise.resolve(null);
    } catch(e) {
      console.warn('[VERDE OS Supabase] Delete exception for ' + table + ':', e);
      return Promise.resolve(null);
    }
  }
  window.verdeSupabaseDelete = deleteFromSupabase;

  var _initRetries = 0;
  var _missingTables = {};

  function initSupabase() {
    if (window.verdeSupabase) return;
    if (!window.isSupabaseConfigured || !window.isSupabaseConfigured()) {
      console.info('[VERDE OS] Supabase not configured yet. Running in offline/Firebase fallback mode.');
      return;
    }

    if (typeof window.supabase === 'undefined' || typeof window.supabase.createClient !== 'function') {
      if (_initRetries < 40) {
        _initRetries++;
        setTimeout(initSupabase, 50);
      } else {
        console.warn('[VERDE OS] Supabase JS library unavailable.');
      }
      return;
    }

    var client = window.supabase.createClient(
      window.VERDE_SUPABASE_CONFIG.url,
      window.VERDE_SUPABASE_CONFIG.anonKey
    );
    window.verdeSupabase = client;
    console.log('[VERDE OS] Supabase Realtime Client initialized successfully!');

    // On the unauthenticated sign-in page, keep client ready for login lookup
    // without pulling all 22 ERP tables or opening 22 realtime WebSocket channels.
    var isUnauthLoginScreen = false;
    try {
      var pPath = (window.location && window.location.pathname) ? window.location.pathname : '';
      if (pPath.indexOf('/auth/') !== -1 && !localStorage.getItem('verde_session')) {
        isUnauthLoginScreen = true;
      }
    } catch (e) {}
    if (isUnauthLoginScreen) {
      try { window.dispatchEvent(new CustomEvent('verde:supabase-ready', { detail: client })); } catch (e) {}
      return;
    }
    try {
      if (!localStorage.getItem('verde_cold_mail_logs_cleared_v227')) {
        localStorage.removeItem('verde_cold_mail_logs');
        localStorage.removeItem('verde_pending_upserts_cold_mail_logs');
        if (window._verdeMemoryStorage) {
          delete window._verdeMemoryStorage['verde_cold_mail_logs'];
          delete window._verdeMemoryStorage['verde_pending_upserts_cold_mail_logs'];
        }
        localStorage.setItem('verde_cold_mail_logs_cleared_v227', '1');
      }
    } catch (e) { }
    // Track hydration: dispatch verde:supabase-ready after all tables are loaded
    var _hydrationCount = 0;
    var _totalTables = MODULE_SYNC_MAP.length;

    // Initialize unique tab session ID for self-originated change suppression
    var currentTabId = null;
    try {
      if (typeof sessionStorage !== 'undefined') {
        currentTabId = sessionStorage.getItem('verde_client_tab_id');
        if (!currentTabId) {
          currentTabId = 'tab_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
          sessionStorage.setItem('verde_client_tab_id', currentTabId);
        }
      }
    } catch (e) { }

    // In-memory shadow cache for diffing changed rows
    window._verdeMemoryStorage = window._verdeMemoryStorage || {};
    try {
      if (!localStorage.getItem('verde_tasks_del_cleanup_v183')) {
        var delRaw = localStorage.getItem('verde_deleted_ids');
        if (delRaw) {
          var delArr = JSON.parse(delRaw);
          if (Array.isArray(delArr)) {
            var cleanedDel = delArr.filter(function (id) { return String(id).indexOf('TSK-') !== 0; });
            localStorage.setItem('verde_deleted_ids', JSON.stringify(cleanedDel));
          }
        }
        localStorage.setItem('verde_tasks_del_cleanup_v183', '1');
      }
      if (!localStorage.getItem('verde_emp004_cleanup_v184')) {
        var delRaw2 = localStorage.getItem('verde_deleted_ids');
        var delArr2 = [];
        try { delArr2 = delRaw2 ? JSON.parse(delRaw2) : []; } catch (e2) { delArr2 = []; }
        if (!Array.isArray(delArr2)) delArr2 = [];
        ['EMP-004', 'WS-004', 'WS-1004'].forEach(function (did) {
          if (delArr2.indexOf(did) === -1) delArr2.push(did);
        });
        localStorage.setItem('verde_deleted_ids', JSON.stringify(delArr2.slice(-500)));

        var isEmp4 = function (r) {
          if (!r) return false;
          var rid = String(r.id || r.employeeId || '').toUpperCase();
          var empId = String(r.empId || r.employeeId || '').toUpperCase();
          var nm = String(r.name || r.employeeName || r.empName || '').toLowerCase();
          var em = String(r.email || r.userId || '').toLowerCase();
          return rid === 'EMP-004' || rid === 'WS-004' || rid === 'WS-1004' || empId === 'EMP-004' ||
            nm.indexOf('aiswarya') !== -1 || nm.indexOf('aishwarya') !== -1 ||
            em.indexOf('aiswarya') !== -1 || em.indexOf('aishwarya') !== -1;
        };

        ['verde_os_team_employees', 'verde_os_team_attendance', 'verde_emp_workspaces'].forEach(function (k) {
          try {
            var rawK = localStorage.getItem(k);
            if (rawK) {
              var arrK = JSON.parse(rawK);
              if (Array.isArray(arrK)) {
                var nextK = arrK.filter(function (r) { return !isEmp4(r); });
                if (nextK.length !== arrK.length) {
                  var jsonK = JSON.stringify(nextK);
                  localStorage.setItem(k, jsonK);
                  if (window._verdeMemoryStorage) window._verdeMemoryStorage[k] = jsonK;
                }
              }
            }
          } catch (e3) {}
        });
        localStorage.setItem('verde_emp004_cleanup_v184', '1');
      }
    } catch (e) {}
    previousTableData = {};
    MODULE_SYNC_MAP.forEach(function (m) {
      previousTableData[m.table] = {};
      try {
        // Check memory store first, then localStorage fallback
        var raw = window._verdeMemoryStorage[m.key] || localStorage.getItem(m.key);
        if (raw) {
          var arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.forEach(function (it) {
              if (it && it.id) previousTableData[m.table][it.id] = getRowDiffKey(m.table, it);
            });
          }
        }
      } catch (e) { }
    });

    // Note: localStorage is now kept as a cache; Supabase is source of truth for synced tables.

    var _hydratedTables = {};
    function markTableHydrated(tableName) {
      if (tableName) _hydratedTables[tableName] = true;
      if (tableName === 'tasks') window._verdeTasksHydrated = true;
      _hydrationCount++;
      if (_hydrationCount >= _totalTables) {
        try { window.dispatchEvent(new CustomEvent('verde:supabase-ready', { detail: client })); } catch (e) {}
        console.log('[VERDE OS] All tables hydrated. verde:supabase-ready dispatched.');
      }
    }

    // 1. Initial pull from Supabase for all tables
    MODULE_SYNC_MAP.forEach(function (m) {
      if (_missingTables[m.table]) {
        markTableHydrated(m.table);
        return;
      }
      var PACK_TYPES_PULL = {
        data_workbooks: 'verde_data_workbook',
        mail_messages: 'verde_mail_message'
      };
      var pullQuery = PACK_TYPES_PULL[m.table]
        ? client.from('reports').select('*').eq('type', PACK_TYPES_PULL[m.table])
        : client.from(m.table).select('*');
      pullQuery
        .then(function (res) {
          if (res.error) {
            if (res.error.code === 'PGRST205') {
              _missingTables[m.table] = true;
            } else {
              console.warn('[VERDE OS] Error fetching table ' + m.table + ':', res.error);
            }
            markTableHydrated(m.table);
            return;
          }
          if (Array.isArray(res.data)) {
            var rawRows = res.data;
            if (PACK_TYPES_PULL[m.table]) {
              rawRows = rawRows.map(function (r) {
                if (!r || !r.data) return null;
                var unpacked = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
                if (unpacked && !unpacked.id && r.id) unpacked.id = r.id;
                if (m.table === 'data_workbooks' && unpacked && unpacked.isDeleted === true && unpacked.id) {
                  try {
                    var dtRaw = localStorage.getItem('verde_datas_deleted_ids') || '[]';
                    var dtArr = JSON.parse(dtRaw);
                    if (!Array.isArray(dtArr)) dtArr = [];
                    if (dtArr.indexOf(unpacked.id) === -1) {
                      dtArr.push(unpacked.id);
                      localStorage.setItem('verde_datas_deleted_ids', JSON.stringify(dtArr.slice(-500)));
                    }
                  } catch (e) {}
                }
                return unpacked;
              }).filter(Boolean);
            } else if (m.table === 'reports') {
              rawRows = rawRows.filter(function (r) {
                return !r || (r.type !== 'verde_data_workbook' && r.type !== 'verde_mail_message');
              });
            }
            var deletedIds = [];
            try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch(e){}
            if (!Array.isArray(deletedIds)) deletedIds = [];

            var cleanRows = rawRows.filter(function(r) {
              if (!r || !r.id) return false;
              if (r.isDeleted === true) return false;
              if (deletedIds.indexOf(r.id) !== -1 || deletedIds.indexOf(String(r.id)) !== -1) {
                deleteFromSupabase(m.table, r.id);
                return false;
              }
              if (m.table === 'finance_invoices' && (r.id === 'INV-1001' || r.id === 'INV-1002')) return false;
              if (m.table === 'crm_leads' && r.id === 'LD-3173' && r.updatedAt === '2026-11-16T07:29:16.723Z') {
                deleteFromSupabase('crm_leads', r.id);
                return false;
              }
              if (m.table === 'tasks') {
                if (r.lastModifiedAction === 'recurrence_spawn' || (r.recurringParentId && r.recurringParentId !== r.id)) {
                  deleteFromSupabase('tasks', r.id);
                  return false;
                }
                if (r.timeline && Array.isArray(r.timeline) && r.timeline.some(function(a) { return a && a.action === 'Task Auto-Generated'; })) {
                  deleteFromSupabase('tasks', r.id);
                  return false;
                }
                var cAt = r.createdAt || r.created_at;
                if (cAt && cAt < TASKS_RESET_EPOCH) {
                  deleteFromSupabase('tasks', r.id);
                  return false;
                }
              }
              var cName = (r.clientName || '').toLowerCase();
              if (cName.indexOf('nexus tech') !== -1 || cName.indexOf('apex brand') !== -1) return false;
              return true;
            });

            if (m.table === 'finance_payments') {
              cleanRows = cleanRows.map(function (r) {
                if (r.notes && typeof r.notes === 'string' && r.notes.trim().startsWith('{') && r.notes.trim().endsWith('}')) {
                  try {
                    var parsed = JSON.parse(r.notes);
                    if (parsed && parsed.id) return parsed;
                  } catch (e) { }
                }
                return {
                  id: r.id,
                  paymentId: r.invoiceId || r.id,
                  type: 'Income',
                  refNumber: r.reference || '—',
                  clientVendor: 'Client Income',
                  date: r.paidAt || (r.created_at ? r.created_at.split('T')[0] : new Date().toISOString().split('T')[0]),
                  method: r.method || 'Bank Transfer',
                  amount: parseFloat(r.amount || 0),
                  transactionId: r.reference || '—',
                  notes: r.notes || '',
                  status: 'Completed'
                };
              });
            }

            // Update diff shadow cache
            previousTableData[m.table] = {};
            cleanRows.forEach(function (r) {
              if (r && r.id) previousTableData[m.table][r.id] = JSON.stringify(r);
            });

            // For team_attendance: preserve any local check-in records (e.g. marked on phone/offline) and push to Supabase
            if (m.table === 'team_attendance') {
              var localAtt = [];
              try {
                var rawLoc = window._verdeMemoryStorage['verde_os_team_attendance'] || localStorage.getItem('verde_os_team_attendance');
                if (rawLoc) localAtt = JSON.parse(rawLoc);
              } catch(e) {}

              var pendingAtt = [];
              try {
                var rawPend = localStorage.getItem('verde_pending_attendance_records');
                if (rawPend) pendingAtt = JSON.parse(rawPend);
              } catch(e) {}

              var allLoc = [].concat(localAtt, pendingAtt).filter(Boolean);
              var unsynced = allLoc.filter(function(loc) {
                if (!loc || !loc.empId || !loc.date) return false;
                if (deletedIds.indexOf(loc.id) !== -1) return false;
                var inRemote = cleanRows.some(function(rem) {
                  return (rem.id === loc.id) || (rem.empId === loc.empId && rem.date === loc.date);
                });
                return !inRemote;
              });

              if (unsynced.length > 0) {
                console.log('[VERDE OS Supabase] Auto-syncing ' + unsynced.length + ' local attendance record(s) to Supabase...');
                upsertToSupabase('team_attendance', unsynced).then(function() {
                  try { localStorage.removeItem('verde_pending_attendance_records'); } catch(e) {}
                });
                unsynced.forEach(function(u) { cleanRows.push(u); });
              }

              // Auto-checkout rule: Automatically set checkout to 5:00 PM for past dates or today >= 5:00 PM
              var nowD = new Date();
              var y = nowD.getFullYear();
              var mo = String(nowD.getMonth() + 1).padStart(2, '0');
              var da = String(nowD.getDate()).padStart(2, '0');
              var tStr = y + '-' + mo + '-' + da;
              var curM = nowD.getHours() * 60 + nowD.getMinutes();
              var CUTOFF_MINS = 17 * 60 + 30; // 5:30 PM = 1050 mins (Office hours 9:30 AM – 5:30 PM)
              var autoCheckoutRows = [];

              cleanRows.forEach(function(r) {
                if (!r || !r.date || !r.checkIn || r.checkIn === '--') return;
                if (r.status === 'Absent' || r.status === 'Leave') return;
                var hasNoOut = !r.checkOut || r.checkOut === '--';
                if (!hasNoOut) return;

                var mMatch = String(r.checkIn).match(/(\d+):(\d+)\s*(AM|PM)/i);
                if (!mMatch) return;
                var h = parseInt(mMatch[1], 10), min = parseInt(mMatch[2], 10), ap = mMatch[3].toUpperCase();
                if (ap === 'PM' && h < 12) h += 12;
                if (ap === 'AM' && h === 12) h = 0;
                var inM = h * 60 + min;

                var isPast = r.date < tStr;
                var isTodayPast = (r.date === tStr && curM >= CUTOFF_MINS);

                if ((isPast || isTodayPast) && inM < CUTOFF_MINS) {
                  r.checkOut = '5:30 PM';
                  var diff = CUTOFF_MINS - inM;
                  r.hours = Math.floor(diff / 60) + 'h ' + (diff % 60) + 'm';
                  autoCheckoutRows.push(r);
                }
              });

              if (autoCheckoutRows.length > 0) {
                console.log('[VERDE OS Supabase] Auto-checking out ' + autoCheckoutRows.length + ' attendance record(s) at 5:30 PM...');
                upsertToSupabase('team_attendance', autoCheckoutRows);
              }

              // Auto-absent rule: Mark absent for any employee without check-in between 9:00 AM and 5:00 PM
              var empList = [];
              try {
                var rawEmps = window._verdeMemoryStorage['verde_os_team_employees'] || localStorage.getItem('verde_os_team_employees');
                if (rawEmps) empList = JSON.parse(rawEmps);
              } catch(e) {}
              if (!Array.isArray(empList) || empList.length === 0) {
                empList = [
                  { id: 'EMP-001', name: 'Shahim KP' },
                  { id: 'EMP-002', name: 'Rahan Kv' },
                  { id: 'EMP-003', name: 'Midhul Binsal' }
                ];
              }

              var yestD = new Date(nowD.getTime() - 24 * 60 * 60 * 1000);
              var yestMo = String(yestD.getMonth() + 1).padStart(2, '0');
              var yestDa = String(yestD.getDate()).padStart(2, '0');
              var yestStr = yestD.getFullYear() + '-' + yestMo + '-' + yestDa;

              var datesToCheck = new Set();
              cleanRows.forEach(function(r) {
                if (r && r.date && r.date < tStr) datesToCheck.add(r.date);
              });
              datesToCheck.add(yestStr);
              if (curM >= CUTOFF_MINS) {
                datesToCheck.add(tStr);
              }

              var autoAbsentRows = [];
              datesToCheck.forEach(function(dStr) {
                empList.forEach(function(emp) {
                  if (!emp || !emp.id) return;
                  var existing = cleanRows.find(function(r) {
                    return r && r.date === dStr && r.empId === emp.id;
                  });
                  if (!existing) {
                    var newAbs = {
                      id: 'ATT-ABS-' + emp.id + '-' + dStr.replace(/-/g, ''),
                      empId: emp.id,
                      date: dStr,
                      checkIn: '--',
                      checkOut: '--',
                      hours: '0h 0m',
                      status: 'Absent'
                    };
                    cleanRows.push(newAbs);
                    autoAbsentRows.push(newAbs);
                  } else if ((!existing.checkIn || existing.checkIn === '--') && existing.status !== 'Leave' && existing.status !== 'Absent') {
                    existing.status = 'Absent';
                    existing.checkIn = '--';
                    existing.checkOut = '--';
                    existing.hours = '0h 0m';
                    autoAbsentRows.push(existing);
                  }
                });
              });

              if (autoAbsentRows.length > 0) {
                console.log('[VERDE OS Supabase] Auto-marking ' + autoAbsentRows.length + ' absent attendance record(s)...');
                upsertToSupabase('team_attendance', autoAbsentRows);
              }
            }

            // Universal Bi-directional Reconciliation: Reconcile and preserve local changes so remote pull NEVER overwrites locally updated data
            var localRows = [];
            try {
              // Check memory store first (data is there after our fix), then localStorage
              var rawLoc = window._verdeMemoryStorage[m.key] || localStorage.getItem(m.key);
              if (rawLoc) localRows = JSON.parse(rawLoc);
            } catch (e) { }
            if (!Array.isArray(localRows)) localRows = [];

            if (m.table === 'finance_payments' && localRows.length === 0) {
              try {
                var bRaw = window._verdeMemoryStorage['verde_finance_payments_backup'] || localStorage.getItem('verde_finance_payments_backup');
                if (bRaw) {
                  var bParsed = JSON.parse(bRaw);
                  if (Array.isArray(bParsed) && bParsed.length > 0) localRows = bParsed;
                }
              } catch (e) { }
            }

            var pendingRows = [];
            try {
              var rawPend = window._verdeMemoryStorage['verde_pending_upserts_' + m.table] || localStorage.getItem('verde_pending_upserts_' + m.table);
              if (rawPend) pendingRows = JSON.parse(rawPend);
            } catch (e) { }
            if (!Array.isArray(pendingRows)) pendingRows = [];
            var pendingIdMap = {};
            pendingRows.forEach(function (pr) { if (pr && pr.id) pendingIdMap[pr.id] = true; });

            var remoteIndex = {};
            var remoteAttDateIndex = {};
            cleanRows.forEach(function (r, idx) {
              if (r && r.id) remoteIndex[r.id] = idx;
              if (m.table === 'team_attendance' && r && r.empId && r.date) {
                remoteAttDateIndex[r.empId + '_' + r.date] = idx;
              }
            });

            var rowsToPushToRemote = [];
            var allLocalCandidates = [].concat(localRows, pendingRows);
            var seenIds = new Set();

            allLocalCandidates.forEach(function (loc) {
              if (!loc || !loc.id) return;
              if (seenIds.has(loc.id)) return;
              seenIds.add(loc.id);

              if (loc.isDeleted || deletedIds.indexOf(loc.id) !== -1 || deletedIds.indexOf(String(loc.id)) !== -1) return;
              if (m.table === 'tasks') {
                var locCAt = loc.createdAt || loc.created_at;
                if (locCAt && locCAt < TASKS_RESET_EPOCH) return;
              }

              if (m.table === 'team_attendance' && loc.empId && loc.date) {
                var _attKey = loc.empId + '_' + loc.date;
                if (remoteAttDateIndex.hasOwnProperty(_attKey)) {
                  var _matchIdx = remoteAttDateIndex[_attKey];
                  loc.id = cleanRows[_matchIdx].id;
                }
              }

              if (remoteIndex.hasOwnProperty(loc.id)) {
                var remIdx = remoteIndex[loc.id];
                var rem = cleanRows[remIdx];
                var locTs = getRecordTimestamp(loc);
                var remTs = getRecordTimestamp(rem);

                // Only push from local if explicitly queued as a pending offline write that differs from remote
                // Never overwrite a Completed task remotely with an uncompleted/expired local cache
                var hasPending = !!pendingIdMap[loc.id];
                var remoteAlreadyCompleted = (m.table === 'tasks' && (rem.status === 'Completed' || rem.status === 'Done'));
                var isLocalNewer = hasPending && !remoteAlreadyCompleted && ((remTs > 0 && locTs >= remTs) || !schemaValuesEqual(m.table, loc, rem));

                if (isLocalNewer) {
                  cleanRows[remIdx] = Object.assign({}, rem, loc);
                  rowsToPushToRemote.push(cleanRows[remIdx]);
                } else {
                  cleanRows[remIdx] = Object.assign({}, loc, rem);
                }
              } else {
                // Only push local-only record if it was explicitly queued offline (never re-upload stale localStorage cache)
                if (pendingIdMap[loc.id]) {
                  cleanRows.unshift(loc);
                  remoteIndex[loc.id] = 0;
                  rowsToPushToRemote.push(loc);
                }
              }
            });

            if (rowsToPushToRemote.length > 0) {
              console.log('[VERDE OS Supabase] Syncing ' + rowsToPushToRemote.length + ' latest local record(s) for ' + m.table + ' to Supabase...');
              upsertToSupabase(m.table, rowsToPushToRemote).then(function () {
                try { localStorage.removeItem('verde_pending_upserts_' + m.table); } catch (e) { }
              });
            }

            // Update diff shadow cache with the finalized rows
            previousTableData[m.table] = {};
            cleanRows.forEach(function (r) {
              if (r && r.id) previousTableData[m.table][r.id] = getRowDiffKey(m.table, r);
            });

            isSyncingFromRemote = true;
            try {
              var serializedRows = JSON.stringify(cleanRows);
              window._verdeMemoryStorage = window._verdeMemoryStorage || {};
              window._verdeMemoryStorage[m.key] = serializedRows;
              if (m.altKey) window._verdeMemoryStorage[m.altKey] = serializedRows;
              if (m.table === 'finance_payments' && cleanRows.length > 0) {
                window._verdeMemoryStorage['verde_finance_payments_backup'] = serializedRows;
              }
              window.dispatchEvent(new CustomEvent(m.event, { detail: cleanRows }));
            } finally {
              isSyncingFromRemote = false;
            }
            // Fire supabase-ready after all tables hydrated
            markTableHydrated(m.table);
          } else {
            markTableHydrated(m.table);
          }
        }, function () {
          markTableHydrated(m.table);
        });
    });

    // 2. Setup ONE multiplexed Realtime channel for live collaborative tables (prevents 22-channel & ping-pong storm)
    var REALTIME_TABLES = ['tasks', 'crm_leads', 'crm_clients', 'team_chat_messages', 'team_employees', 'team_attendance', 'projects', 'meetings'];
    var activeRealtimeChannel = null;
    var realtimeHideTimer = null;

    function handleRealtimePayload(m, payload) {
      // Echo suppression: Ignore changes that originated from THIS browser tab
      if (payload.new && payload.new.lastModifiedClient && currentTabId && payload.new.lastModifiedClient === currentTabId) {
        if (!previousTableData[m.table]) previousTableData[m.table] = {};
        if (payload.new.id) previousTableData[m.table][payload.new.id] = getRowDiffKey(m.table, payload.new);
        return;
      }

      var localData = [];
      try {
        var s = window._verdeMemoryStorage[m.key] || localStorage.getItem(m.key);
        if (s) localData = JSON.parse(s);
      } catch (e) { }

      var deletedIds = [];
      try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch(e){}
      if (!Array.isArray(deletedIds)) deletedIds = [];

      var hasChanged = false;
      var prevTaskRowSnapshot = null;

      if (payload.eventType === 'INSERT') {
        var newRow = payload.new;
        if (m.table === 'finance_payments' && newRow && newRow.notes && typeof newRow.notes === 'string' && newRow.notes.trim().startsWith('{')) {
          try {
            var pUnpacked = JSON.parse(newRow.notes);
            if (pUnpacked && pUnpacked.id) newRow = pUnpacked;
          } catch(e) {}
        }
        if (newRow && newRow.id && !newRow.isDeleted && deletedIds.indexOf(newRow.id) === -1 && deletedIds.indexOf(String(newRow.id)) === -1) {
          if (m.table === 'tasks' && (!newRow.createdAt || newRow.createdAt < TASKS_RESET_EPOCH)) {
            deleteFromSupabase('tasks', newRow.id);
            return;
          }
          if (!(m.table === 'finance_invoices' && (newRow.id === 'INV-1001' || newRow.id === 'INV-1002'))) {
            var existingIdx = localData.findIndex(function (r) { return r.id === newRow.id; });
            if (existingIdx === -1) {
              localData.push(newRow);
              hasChanged = true;
            }
          }
        }
      } else if (payload.eventType === 'UPDATE') {
        var updatedRow = payload.new;
        if (m.table === 'finance_payments' && updatedRow && updatedRow.notes && typeof updatedRow.notes === 'string' && updatedRow.notes.trim().startsWith('{')) {
          try {
            var pUnpacked2 = JSON.parse(updatedRow.notes);
            if (pUnpacked2 && pUnpacked2.id) updatedRow = pUnpacked2;
          } catch(e) {}
        }
        if (updatedRow && (updatedRow.isDeleted === true || deletedIds.indexOf(updatedRow.id) !== -1 || deletedIds.indexOf(String(updatedRow.id)) !== -1)) {
          var prevLen = localData.length;
          localData = localData.filter(function (r) { return r.id !== updatedRow.id; });
          if (localData.length !== prevLen) hasChanged = true;
        } else if (updatedRow && updatedRow.id) {
          var idx = localData.findIndex(function (r) { return r.id === updatedRow.id; });
          if (idx >= 0) {
            var existingRow = localData[idx];
            var localTs = getRecordTimestamp(existingRow);
            var remoteTs = getRecordTimestamp(updatedRow);
            if ((remoteTs === 0 || remoteTs >= localTs) && !schemaValuesEqual(m.table, existingRow, updatedRow)) {
              prevTaskRowSnapshot = Object.assign({}, existingRow);
              localData[idx] = Object.assign({}, existingRow, updatedRow);
              hasChanged = true;
            }
            // Never upsert back to Supabase from inside a Realtime UPDATE listener (prevents infinite ping-pong loops)
          } else {
            localData.push(updatedRow);
            hasChanged = true;
          }
        }
      } else if (payload.eventType === 'DELETE') {
        var oldRow = payload.old;
        var delId = oldRow ? oldRow.id : null;
        if (delId) {
          var prevLen2 = localData.length;
          localData = localData.filter(function (r) { return r.id !== delId; });
          if (localData.length !== prevLen2) hasChanged = true;
        }
      }

      if (!hasChanged) return;

      if (!previousTableData[m.table]) previousTableData[m.table] = {};
      localData.forEach(function (r) {
        if (r && r.id) previousTableData[m.table][r.id] = getRowDiffKey(m.table, r);
      });

      isSyncingFromRemote = true;
      try {
        var serializedLocal = JSON.stringify(localData);
        window._verdeMemoryStorage = window._verdeMemoryStorage || {};
        window._verdeMemoryStorage[m.key] = serializedLocal;
        if (m.altKey) window._verdeMemoryStorage[m.altKey] = serializedLocal;
        if (m.table === 'finance_payments' && localData.length > 0) {
          window._verdeMemoryStorage['verde_finance_payments_backup'] = serializedLocal;
        }
        window.dispatchEvent(new CustomEvent(m.event, { detail: localData }));
      } finally {
        isSyncingFromRemote = false;
      }
      if (m.table === 'tasks' && (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && payload.new) {
        notifyRemoteTaskChange(payload.eventType, payload.new, prevTaskRowSnapshot);
      }
    }

    var lastRealtimeSyncAt = Date.now();
    var wasRealtimeDisconnected = false;
    var lastCatchUpByTable = {};

    function catchUpTableFromSupabase(tableName, forceSinceIso) {
      if (_missingTables[tableName]) return Promise.resolve(false);
      var m = MODULE_SYNC_MAP.find(function (x) { return x.table === tableName; });
      if (!m || !client) return Promise.resolve(false);
      var nowMs = Date.now();
      if (lastCatchUpByTable[tableName] && (nowMs - lastCatchUpByTable[tableName]) < 8000) {
        return Promise.resolve(false);
      }
      lastCatchUpByTable[tableName] = nowMs;

      var sinceIso = forceSinceIso || new Date(Math.max(0, lastRealtimeSyncAt - 120000)).toISOString();
      var q = client.from(tableName).select('*');
      if (TABLE_SCHEMAS[tableName] && TABLE_SCHEMAS[tableName].indexOf('updatedAt') !== -1 && typeof q.gte === 'function') {
        q = q.gte('updatedAt', sinceIso);
      }
      return q.then(function (res) {
        if (!res || res.error || !Array.isArray(res.data) || res.data.length === 0) return false;
        var localData = [];
        try {
          var s = window._verdeMemoryStorage[m.key] || localStorage.getItem(m.key);
          if (s) localData = JSON.parse(s);
        } catch (e) { }
        if (!Array.isArray(localData)) localData = [];

        var deletedIds = [];
        try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
        if (!Array.isArray(deletedIds)) deletedIds = [];

        var changed = false;
        res.data.forEach(function (remoteRow) {
          if (!remoteRow || !remoteRow.id) return;
          if (remoteRow.isDeleted === true || deletedIds.indexOf(remoteRow.id) !== -1 || deletedIds.indexOf(String(remoteRow.id)) !== -1) {
            var beforeLen = localData.length;
            localData = localData.filter(function (r) { return r && r.id !== remoteRow.id; });
            if (localData.length !== beforeLen) changed = true;
            return;
          }
          var idx = localData.findIndex(function (r) { return r && r.id === remoteRow.id; });
          if (idx >= 0) {
            var ex = localData[idx];
            var lTs = getRecordTimestamp(ex);
            var rTs = getRecordTimestamp(remoteRow);
            if ((rTs === 0 || rTs >= lTs) && !schemaValuesEqual(m.table, ex, remoteRow)) {
              localData[idx] = Object.assign({}, ex, remoteRow);
              changed = true;
            }
          } else {
            localData.unshift(remoteRow);
            changed = true;
          }
        });

        if (!changed) return false;
        if (!previousTableData[m.table]) previousTableData[m.table] = {};
        localData.forEach(function (r) {
          if (r && r.id) previousTableData[m.table][r.id] = getRowDiffKey(m.table, r);
        });

        isSyncingFromRemote = true;
        try {
          window._verdeMemoryStorage = window._verdeMemoryStorage || {};
          window._verdeMemoryStorage[m.key] = JSON.stringify(localData);
          if (m.altKey) window._verdeMemoryStorage[m.altKey] = JSON.stringify(localData);
          try {
            localStorage.setItem(m.key, JSON.stringify(localData));
            if (m.altKey) localStorage.setItem(m.altKey, JSON.stringify(localData));
          } catch (saveErr) { }
          window.dispatchEvent(new CustomEvent(m.event, { detail: localData }));
        } finally {
          isSyncingFromRemote = false;
        }
        return true;
      }).catch(function () { return false; });
    }
    window.verdeCatchUpTable = catchUpTableFromSupabase;

    function connectRealtimeChannel() {
      if (activeRealtimeChannel) return;
      var ch = client.channel('verde-erp-realtime');
      MODULE_SYNC_MAP.forEach(function (m) {
        if (REALTIME_TABLES.indexOf(m.table) === -1) return;
        ch.on(
          'postgres_changes',
          { event: '*', schema: 'public', table: m.table },
          function (payload) {
            lastRealtimeSyncAt = Date.now();
            handleRealtimePayload(m, payload);
          }
        );
      });
      ch.subscribe();
      activeRealtimeChannel = ch;
      if (wasRealtimeDisconnected) {
        wasRealtimeDisconnected = false;
        ['tasks', 'crm_leads', 'team_attendance'].forEach(function (tbl) {
          catchUpTableFromSupabase(tbl);
        });
      }
      lastRealtimeSyncAt = Date.now();
    }

    function disconnectRealtimeChannel() {
      if (!activeRealtimeChannel) return;
      wasRealtimeDisconnected = true;
      try { client.removeChannel(activeRealtimeChannel); } catch (e) {
        try { activeRealtimeChannel.unsubscribe(); } catch (e2) {}
      }
      activeRealtimeChannel = null;
    }

    if (!document.hidden) {
      connectRealtimeChannel();
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (realtimeHideTimer) clearTimeout(realtimeHideTimer);
        realtimeHideTimer = setTimeout(disconnectRealtimeChannel, 30000);
      } else {
        if (realtimeHideTimer) { clearTimeout(realtimeHideTimer); realtimeHideTimer = null; }
        connectRealtimeChannel();
      }
    });

    // 3. Intercept localStorage.setItem to auto-upsert ONLY changed records into Supabase
    var nativeSetItem = localStorage.setItem;
    var hookedSetItem = function (key, value) {
      try {
        nativeSetItem.apply(this, arguments);
      } catch (err) {
        window._verdeMemoryStorage = window._verdeMemoryStorage || {};
        window._verdeMemoryStorage[key] = String(value);
      }

      if (this !== localStorage || isSyncingFromRemote || !window.verdeSupabase) return;
      var match = MODULE_SYNC_MAP.find(function (m) {
        return m.key === key || m.altKey === key;
      });
      if (!match) return;
      // Do not enqueue or push writes derived before this table's initial Supabase hydration completes
      if (!_hydratedTables[match.table]) return;

      try {
        var parsed = JSON.parse(value);
        if (Array.isArray(parsed)) {
          var deletedIds = [];
          try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch(e){}
          if (!Array.isArray(deletedIds)) deletedIds = [];

          var prevMap = previousTableData[match.table] || {};
          var changedItems = [];
          var nextMap = {};

          for (var i = 0; i < parsed.length; i++) {
            var it = parsed[i];
            if (!it || !it.id) continue;
            if (it.isDeleted === true) {
              deleteFromSupabase(match.table, it.id);
              continue;
            }
            if (deletedIds.indexOf(it.id) !== -1 || deletedIds.indexOf(String(it.id)) !== -1) continue;
            var itCAt = it.createdAt || it.created_at;
            if (match.table === 'tasks' && itCAt && itCAt < TASKS_RESET_EPOCH) continue;
            if (match.table === 'finance_invoices' && (it.id === 'INV-1001' || it.id === 'INV-1002')) continue;

            var diffKey = getRowDiffKey(match.table, it);
            nextMap[it.id] = diffKey;
            if (prevMap[it.id] !== diffKey) {
              if (!it.lastModifiedClient && currentTabId) {
                it.lastModifiedClient = currentTabId;
              }
              changedItems.push(it);
            }
          }

          // Explicit deletions use verdeSupabaseDelete / verdeDeleteRecord only; never infer deletions from localStorage array diffs.

          previousTableData[match.table] = nextMap;

          if (changedItems.length > 0) {
            enqueuePendingUpsert(match.table, changedItems);
            if (match._timer) clearTimeout(match._timer);
            match._timer = setTimeout(function () {
              upsertToSupabase(match.table, changedItems);
            }, 50);
          }
        }
      } catch (e) { }
    };
    try { localStorage.setItem = hookedSetItem; } catch (e) {}
    if (localStorage.setItem !== hookedSetItem && typeof Storage !== 'undefined' && Storage.prototype) {
      nativeSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = hookedSetItem;
    }

    // Auto-flush pending offline upserts when online event fires
    window.addEventListener('online', function () {
      MODULE_SYNC_MAP.forEach(function (m) {
        flushPendingUpserts(m.table);
      });
    });

    // Flush any pending queued upserts before user leaves or closes the tab
    window.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        MODULE_SYNC_MAP.forEach(function (m) {
          if (m._timer) {
            clearTimeout(m._timer);
            m._timer = null;
          }
          flushPendingUpserts(m.table);
        });
      }
    });

    window.addEventListener('beforeunload', function () {
      MODULE_SYNC_MAP.forEach(function (m) {
        if (m._timer) {
          clearTimeout(m._timer);
          m._timer = null;
        }
        flushPendingUpserts(m.table);
      });
    });
  }

  initSupabase();
})();
