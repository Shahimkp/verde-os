/* ==========================================================================
   VERDE OS — DATAS MODULE CONTROLLER
   View 1: Excel-style File Hub   |   View 2: Google Sheets Editor
   ========================================================================== */
(function () {
  'use strict';

  var STORAGE_KEY = 'verde_os_data_workbooks';
  var TOMBSTONE_KEY = 'verde_deleted_ids';
  var FAVORITES_KEY = 'verde_datas_favorites';
  var DEPTS = ['Executive', 'Sales & CRM', 'Marketing', 'Engineering', 'Finance', 'Operations', 'General'];
  var CATS = ['Credentials', 'Leads', 'Sales', 'Finance', 'Plans', 'Notes & SOPs', 'Custom'];
  var FONTS = [
    { label: 'Inter', value: 'Inter, sans-serif' },
    { label: 'Arial', value: 'Arial, sans-serif' },
    { label: 'Poppins', value: 'Poppins, sans-serif' },
    { label: 'Roboto Mono', value: "'Roboto Mono', monospace" },
    { label: 'Georgia', value: 'Georgia, serif' }
  ];
  var COLOR_PRESETS = [
    { label: 'Navy (#1F3864)', value: '#1F3864' },
    { label: 'Brand Blue (#2F5597)', value: '#2F5597' },
    { label: 'Deep Blue (#0D4DA1)', value: '#0D4DA1' },
    { label: 'Sky Blue (#4472C4)', value: '#4472C4' },
    { label: 'Ice Blue (#BDD7EE)', value: '#BDD7EE' },
    { label: 'Charcoal (#404040)', value: '#404040' },
    { label: 'Gold (#FFD966)', value: '#FFD966' },
    { label: 'Orange (#C55A11)', value: '#C55A11' },
    { label: 'Red (#FF0000)', value: '#FF0000' },
    { label: 'Emerald (#059669)', value: '#059669' }
  ];

  var workbooks = [];
  var homeScope = 'recent'; // 'recent' | 'favorites' | 'shared' | 'all'
  var activeWbId = null;    // null = Home File Hub; non-null = Google Sheets Editor
  var activeSheetIdx = 0;
  var editorLayout = 'sheet'; // 'sheet' (Google Sheets Grid) | 'box' (Card/Box View)
  var maskPasswordsInSheet = false;
  var revealedPwdIds = {};
  var highlightTarget = null;

  // Google Sheets selection & undo/redo state
  var selStart = { r: 0, c: 0 };
  var selEnd = { r: 0, c: 0 };
  var isDraggingRange = false;
  var multiRowSelectMode = false;
  var selectedRowIndices = new Set();
  var undoStack = [];
  var redoStack = [];
  var MIN_COLS = 14;
  var MIN_ROWS = 32;

  /* ── Helpers ── */
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function genId(prefix) {
    return (prefix || 'DAT') + '-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  }

  function colLetter(idx) {
    var s = '';
    var n = idx;
    while (n >= 0) {
      s = String.fromCharCode((n % 26) + 65) + s;
      n = Math.floor(n / 26) - 1;
    }
    return s;
  }

  function cellRefStr(r, c) {
    return colLetter(c) + String(r + 1);
  }

  function parseCellRef(ref) {
    var m = /^([A-Z]+)(\d+)$/i.exec(String(ref || '').trim());
    if (!m) return null;
    var letters = m[1].toUpperCase();
    var col = 0;
    for (var i = 0; i < letters.length; i++) {
      col = col * 26 + (letters.charCodeAt(i) - 64);
    }
    return { r: parseInt(m[2], 10) - 1, c: col - 1 };
  }

  function getUser() {
    if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
      return window.VERDE_SESSION.getUser() || { name: 'Shahim', role: 'SuperAdmin' };
    }
    try { return JSON.parse(localStorage.getItem('verde_session') || 'null') || { name: 'Shahim', role: 'SuperAdmin' }; }
    catch (e) { return { name: 'Shahim', role: 'SuperAdmin' }; }
  }

  function canPerm(action) {
    if (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.can === 'function') {
      return window.VERDE_PERMISSIONS.can(action);
    }
    return true;
  }

  function canAccessWorkbook(wb) {
    if (!wb) return false;
    if (!wb.isSensitive) return true;
    var u = getUser();
    var role = String(u.role || '').trim();
    var email = String(u.email || u.userId || '').toLowerCase();
    if (role === 'SuperAdmin' || email.indexOf('shahim') !== -1) return true;
    var allowed = Array.isArray(wb.allowedRoles) ? wb.allowedRoles : ['SuperAdmin', 'Admin', 'Co-Founder'];
    return allowed.indexOf('*') !== -1 || allowed.indexOf(role) !== -1;
  }

  function isContrastLight(hex) {
    var clean = String(hex || '').replace('#', '');
    if (clean.length === 3) clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    if (clean.length !== 6) return true;
    var r = parseInt(clean.slice(0, 2), 16);
    var g = parseInt(clean.slice(2, 4), 16);
    var b = parseInt(clean.slice(4, 6), 16);
    return ((0.299 * r + 0.587 * g + 0.114 * b) / 255) > 0.62;
  }

  function simpleHash(str) {
    var h = 2166136261;
    var s = 'verde_datas_salt_' + String(str || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'H1_' + (h >>> 0).toString(16);
  }

  function isWorkbookUnlocked(wb) {
    if (!wb || !wb.pinHash) return true;
    try { return sessionStorage.getItem('verde_datas_unlock_' + wb.id) === wb.pinHash; }
    catch (e) { return false; }
  }

  function readFavoritesMap() {
    try { return JSON.parse(localStorage.getItem(FAVORITES_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }

  function isStarred(wb) {
    if (!wb) return false;
    var favs = readFavoritesMap();
    return favs[wb.id] !== undefined ? !!favs[wb.id] : !!wb.isStarred;
  }

  function toggleStar(wb) {
    if (!wb) return;
    var favs = readFavoritesMap();
    var next = !isStarred(wb);
    favs[wb.id] = next;
    wb.isStarred = next;
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs)); } catch (e) { }
    saveWorkbook(wb, true);
    renderCurrentView();
  }

  function normalizeCell(cell) {
    if (cell && typeof cell === 'object' && !Array.isArray(cell)) {
      return Object.assign({ v: '' }, cell, { v: cell.v == null ? '' : String(cell.v) });
    }
    return { v: cell == null ? '' : String(cell) };
  }

  function toast(msg, type) {
    if (!window.VerdeToast) return;
    if (type === 'error' && window.VerdeToast.error) window.VerdeToast.error(msg);
    else if (type === 'info' && window.VerdeToast.info) window.VerdeToast.info(msg);
    else if (window.VerdeToast.success) window.VerdeToast.success(msg);
  }

  function optionsHtml(list, selected, isObj) {
    return list.map(function (item) {
      var val = isObj ? item.value : item;
      var lbl = isObj ? item.label : item;
      return '<option value="' + esc(val) + '"' + (val === selected ? ' selected' : '') + '>' + esc(lbl) + '</option>';
    }).join('');
  }

  function formatRelativeDate(iso) {
    if (!iso) return 'Just now';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    var diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return diffMin + 'm ago';
    var diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr + 'h ago';
    var diffDays = Math.floor(diffHr / 24);
    if (diffDays === 1) return 'Yesterday at ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  /* ── Storage & Sync ── */
  function readTombstones() {
    try {
      var raw = localStorage.getItem(TOMBSTONE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function persistWorkbooksLocally(list) {
    var json = JSON.stringify(list);
    window._verdeMemoryStorage = window._verdeMemoryStorage || {};
    window._verdeMemoryStorage[STORAGE_KEY] = json;
    try { localStorage.setItem(STORAGE_KEY, json); } catch (e) { }
  }

  function loadWorkbooks() {
    var deleted = readTombstones();
    var list = [];
    try {
      var raw = (window._verdeMemoryStorage && window._verdeMemoryStorage[STORAGE_KEY]) || localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = parsed;
      }
    } catch (e) { list = []; }

    list = list.filter(function (w) { return w && w.id && !w.isDeleted && deleted.indexOf(w.id) === -1; });

    if (list.length === 0 && Array.isArray(window.VERDE_DATAS_SEEDS)) {
      var seeds = window.VERDE_DATAS_SEEDS.filter(function (s) { return deleted.indexOf(s.id) === -1; });
      if (seeds.length > 0) {
        list = JSON.parse(JSON.stringify(seeds));
        persistWorkbooksLocally(list);
      }
    } else if (list.length > 0 && Array.isArray(window.VERDE_DATAS_SEEDS)) {
      var existingIds = {};
      list.forEach(function (w) { if (w && w.id) existingIds[w.id] = true; });
      var addedSeed = false;
      window.VERDE_DATAS_SEEDS.forEach(function (s) {
        if (s && s.id && !existingIds[s.id] && deleted.indexOf(s.id) === -1) {
          list.push(JSON.parse(JSON.stringify(s)));
          addedSeed = true;
        }
      });
      if (addedSeed) persistWorkbooksLocally(list);
    }

    workbooks = list;
  }

  function saveWorkbook(wb, skipRender) {
    if (!wb) return;
    var u = getUser();
    wb.updatedAt = new Date().toISOString();
    wb.updatedBy = u.name || 'User';
    wb.lastModifiedBy = u.name || 'User';
    wb.lastModifiedTimestamp = Date.now();

    var idx = workbooks.findIndex(function (w) { return w.id === wb.id; });
    if (idx === -1) workbooks.unshift(wb);
    else workbooks[idx] = wb;

    persistWorkbooksLocally(workbooks);
    if (typeof window.verdeSupabaseUpsert === 'function') {
      window.verdeSupabaseUpsert('data_workbooks', wb).catch(function () { });
    }
    try { window.dispatchEvent(new CustomEvent('verde:datas-updated', { detail: workbooks })); } catch (e) { }
    var st = document.getElementById('gs-status-line');
    if (st) st.textContent = 'Saved just now by ' + wb.updatedBy;
    if (!skipRender) renderCurrentView();
  }

  function getActiveWorkbook() {
    return activeWbId ? (workbooks.find(function (w) { return w.id === activeWbId; }) || null) : null;
  }

  function getActiveSheet(wb) {
    if (!wb || !Array.isArray(wb.sheets) || wb.sheets.length === 0) return null;
    if (activeSheetIdx < 0 || activeSheetIdx >= wb.sheets.length) activeSheetIdx = 0;
    return wb.sheets[activeSheetIdx];
  }

  /* ── Build Google Sheets Grid + Merges From Any Workbook Mode ── */
  function buildSheetMatrix(wb, sh) {
    if (!sh) return { rows: [], merges: [], colWidths: {} };
    // Preserve custom user grid edits if user converted/edited grid directly
    if (wb.sheetMode === 'grid' || (Array.isArray(sh.gridRows) && sh.gridRows.length > 0)) {
      if (wb.sheetMode === 'grid') {
        var hdrRow = Array.isArray(sh.headers) && sh.headers.length > 0
          ? [sh.headers.map(function (h) {
              return { v: h, bg: '#1F3864', color: '#FFFFFF', bold: true, border: 'all' };
            })]
          : [];
        var dataRows = (sh.rows || []).map(function (r) { return (r || []).map(normalizeCell); });
        return {
          rows: hdrRow.concat(dataRows),
          merges: Array.isArray(sh.merges) ? sh.merges : [],
          colWidths: sh.colWidths || {},
          hasHeaderRow: hdrRow.length > 0
        };
      }
      return {
        rows: sh.gridRows.map(function (r, rIdx) {
          return (r || []).map(function (c, cIdx) {
            var obj = normalizeCell(c);
            if (wb.sheetMode === 'credentials' && maskPasswordsInSheet && cIdx >= 3 && obj.v && obj.v !== 'PASSWORD') {
              var mergedFull = Array.isArray(sh.merges) && sh.merges.some(function (m) {
                return rIdx >= m.r1 && rIdx <= m.r2 && m.c1 === 0 && m.c2 >= 5;
              });
              if (!mergedFull) obj = Object.assign({}, obj, { v: '••••••••' });
            }
            return obj;
          });
        }),
        merges: Array.isArray(sh.merges) ? sh.merges : [],
        colWidths: sh.colWidths || {},
        hasHeaderRow: false
      };
    }

    if (wb.sheetMode === 'credentials') {
      var rows = [];
      var merges = [];
      (sh.boxes || []).forEach(function (box) {
        var rBox = rows.length;
        var bg = box.color || '#2F5597';
        var fg = isContrastLight(bg) ? '#111827' : '#FFFFFF';
        rows.push([
          { v: box.title, bg: bg, color: fg, bold: true, align: 'center', fontFamily: box.fontFamily, fontSize: box.fontSize || '14px', border: 'box' },
          { v: '', bg: bg }, { v: '', bg: bg }, { v: '', bg: bg }, { v: '', bg: bg }, { v: '', bg: bg }
        ]);
        merges.push({ r1: rBox, c1: 0, r2: rBox, c2: 5 });

        var rHdr = rows.length;
        rows.push([
          { v: 'ID', bg: '#E7E6E6', color: '#111827', bold: true, align: 'center', border: 'all' },
          { v: '', bg: '#E7E6E6' }, { v: '', bg: '#E7E6E6' },
          { v: 'PASSWORD', bg: '#E7E6E6', color: '#111827', bold: true, align: 'center', border: 'all' },
          { v: '', bg: '#E7E6E6' }, { v: '', bg: '#E7E6E6' }
        ]);
        merges.push({ r1: rHdr, c1: 0, r2: rHdr, c2: 2 });
        merges.push({ r1: rHdr, c1: 3, r2: rHdr, c2: 5 });

        (box.sections || []).forEach(function (sec) {
          var rSec = rows.length;
          var sbg = sec.color || '#BDD7EE';
          var sfg = isContrastLight(sbg) ? '#0F172A' : '#FFFFFF';
          rows.push([
            { v: sec.name, bg: sbg, color: sfg, bold: true, align: 'center', border: 'all' },
            { v: '', bg: sbg }, { v: '', bg: sbg }, { v: '', bg: sbg }, { v: '', bg: sbg }, { v: '', bg: sbg }
          ]);
          merges.push({ r1: rSec, c1: 0, r2: rSec, c2: 5 });

          var items = sec.items || [];
          if (items.length === 0) {
            var rEmpty = rows.length;
            rows.push([{ v: '', border: 'all' }, {}, {}, { v: '', border: 'all' }, {}, {}]);
            merges.push({ r1: rEmpty, c1: 0, r2: rEmpty, c2: 2 });
            merges.push({ r1: rEmpty, c1: 3, r2: rEmpty, c2: 5 });
          } else {
            items.forEach(function (it) {
              var rIt = rows.length;
              var pwdVal = maskPasswordsInSheet && it.password ? '••••••••' : (it.password || '');
              rows.push([
                { v: it.accountId || '', link: it.url || '', comment: it.note || '', border: 'all' },
                {}, {},
                { v: pwdVal, border: 'all' },
                {}, {}
              ]);
              merges.push({ r1: rIt, c1: 0, r2: rIt, c2: 2 });
              merges.push({ r1: rIt, c1: 3, r2: rIt, c2: 5 });
            });
          }
        });
        rows.push([{}, {}, {}, {}, {}, {}]);
      });
      return { rows: rows, merges: merges, colWidths: sh.colWidths || { 0: 150, 1: 90, 2: 90, 3: 150, 4: 90, 5: 90 }, hasHeaderRow: false };
    }

    if (wb.sheetMode === 'sectioned') {
      var sRows = [];
      var sMerges = [];
      sRows.push([
        { v: String(wb.title || 'CAMPAIGN').toUpperCase(), bg: '#0D4DA1', color: '#FFFFFF', bold: true, align: 'center', fontSize: '15px', border: 'box' },
        { v: '', bg: '#0D4DA1' }, { v: '', bg: '#0D4DA1' }, { v: '', bg: '#0D4DA1' }, { v: '', bg: '#0D4DA1' }, { v: '', bg: '#0D4DA1' }, { v: '', bg: '#0D4DA1' }
      ]);
      sMerges.push({ r1: 0, c1: 0, r2: 0, c2: 6 });
      sRows.push([]);

      (sh.sections || []).forEach(function (sec) {
        var rSec = sRows.length;
        var bg = sec.color || '#0D4DA1';
        var fg = isContrastLight(bg) ? '#111827' : '#FFFFFF';
        sRows.push([
          { v: sec.title, bg: bg, color: fg, bold: true, fontSize: '14px', border: 'box' },
          { v: '', bg: bg }, { v: '', bg: bg }, { v: '', bg: bg }
        ]);
        sMerges.push({ r1: rSec, c1: 0, r2: rSec, c2: 3 });

        (sec.tables || []).forEach(function (tbl) {
          sRows.push([{ v: tbl.title, bold: true, bg: '#F1F5F9' }]);
          sRows.push((tbl.headers || []).map(function (h) {
            return { v: h, bg: '#1F3864', color: '#FFFFFF', bold: true, border: 'all' };
          }));
          (tbl.rows || []).forEach(function (r) {
            sRows.push((tbl.headers || []).map(function (_, ci) {
              var c = normalizeCell(r[ci]);
              c.border = c.border || 'all';
              return c;
            }));
          });
          sRows.push([]);
        });
      });
      return { rows: sRows, merges: sMerges, colWidths: sh.colWidths || {}, hasHeaderRow: false };
    }

    return { rows: [], merges: [], colWidths: sh.colWidths || {} };
  }

  /* ── Cross-Sheet Duplicate Name Detector ── */
  var DUP_IGNORE_WORDS = {
    'high': 1, 'medium': 1, 'low': 1, 'new': 1, 'done': 1, 'yes': 1, 'no': 1,
    'true': 1, 'false': 1, 'active': 1, 'inactive': 1, 'pending': 1, 'completed': 1,
    'not contacted': 1, 'not available': 1, 'not published': 1, 'contacted': 1,
    'uae': 1, 'dubai': 1, 'abu dhabi': 1, 'sharjah': 1, 'india': 1, 'general': 1,
    'clothing store': 1, "men's clothing store": 1, 'real estate agency': 1
  };
  var DUP_SKIP_HEADER_RE = /^(status|priority|category|location|area|region|city|country|state|opportunity|website opportunity|notes|remarks|date|month|year|owner|assigned|done by|stage|type)$/i;

  function isNameLikeColumn(rows, colIdx) {
    var hdr = String(normalizeCell((rows[0] || [])[colIdx]).v || '').trim();
    if (!hdr) return colIdx === 0;
    if (DUP_SKIP_HEADER_RE.test(hdr)) return false;
    return true;
  }

  function findCrossSheetDuplicate(rawValue, curWb, curSh, curR, curC) {
    var normVal = String(rawValue == null ? '' : rawValue).trim().toLowerCase().replace(/\s+/g, ' ');
    if (!normVal || normVal.length < 3 || normVal.startsWith('=')) return null;
    if (/^\d+([.,]\d+)?$/.test(normVal)) return null;
    if (DUP_IGNORE_WORDS[normVal]) return null;

    for (var wi = 0; wi < workbooks.length; wi++) {
      var w = workbooks[wi];
      if (!w || w.isDeleted) continue;
      if (w.isSensitive && !isWorkbookUnlocked(w)) continue;
      var sheets = w.sheets || [];
      for (var si = 0; si < sheets.length; si++) {
        var sh = sheets[si];
        var mat = buildSheetMatrix(w, sh);
        var rows = mat.rows || [];
        for (var r = 1; r < rows.length; r++) {
          var rw = rows[r] || [];
          for (var c = 0; c < rw.length; c++) {
            if (curWb && w.id === curWb.id && curSh && sh.id === curSh.id && r === curR && c === curC) continue;
            if (!isNameLikeColumn(rows, c)) continue;
            var cv = String(normalizeCell(rw[c]).v || '').trim().toLowerCase().replace(/\s+/g, ' ');
            if (cv && cv === normVal) {
              return {
                wbTitle: w.title || 'Sheet',
                sheetName: sh.name || 'Sheet1',
                rowNum: r + 1,
                byUser: w.updatedBy || w.createdBy || 'another user',
                sameWorkbook: Boolean(curWb && w.id === curWb.id)
              };
            }
          }
        }
      }
    }
    return null;
  }

  function warnDuplicateMatch(val, match) {
    if (!match) return;
    var locDesc = match.sameWorkbook
      ? ('this workbook (' + match.sheetName + ', Row ' + match.rowNum + ')')
      : ('"' + match.wbTitle + '" (' + match.sheetName + ', Row ' + match.rowNum + ' — by ' + match.byUser + ')');
    var msg = 'Duplicate name: "' + String(val).trim() + '" already exists in ' + locDesc + '.';
    if (window.VerdeToast && typeof window.VerdeToast.warning === 'function') window.VerdeToast.warning(msg);
    else toast(msg, 'warning');
  }

  /* ── Formulas Evaluator ── */
  function evaluateFormula(raw, rows) {
    var wb = getActiveWorkbook();
    if (wb && wb.sheetPrefs && wb.sheetPrefs.formulaAuto === false) return String(raw || '');
    if (typeof window.verdeEvalFormula === 'function') {
      return window.verdeEvalFormula(raw, rows, wb, 0);
    }
    return String(raw || '');
  }

  /* ── Undo / Redo Snapshot ── */
  function pushUndoState(wb) {
    if (!wb) return;
    undoStack.push(JSON.stringify(wb.sheets));
    if (undoStack.length > 25) undoStack.shift();
    redoStack = [];
  }

  function performUndo() {
    var wb = getActiveWorkbook();
    if (!wb || undoStack.length === 0) return;
    redoStack.push(JSON.stringify(wb.sheets));
    wb.sheets = JSON.parse(undoStack.pop());
    saveWorkbook(wb);
  }

  function performRedo() {
    var wb = getActiveWorkbook();
    if (!wb || redoStack.length === 0) return;
    undoStack.push(JSON.stringify(wb.sheets));
    wb.sheets = JSON.parse(redoStack.pop());
    saveWorkbook(wb);
  }

  /* ── Global Search Across Files & Cells ── */
  function searchAllWorkbooks(query) {
    var q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    var hits = [];
    workbooks.forEach(function (wb) {
      if (!canAccessWorkbook(wb)) return;
      var locked = !isWorkbookUnlocked(wb);
      if (String(wb.title || '').toLowerCase().indexOf(q) !== -1) {
        hits.push({ wbId: wb.id, sheetIdx: 0, r: 0, c: 0, path: wb.title + ' (Workbook)', text: wb.department + ' • ' + wb.category });
      }
      if (locked) return;
      (wb.sheets || []).forEach(function (sh, sIdx) {
        if (wb.sheetMode === 'credentials' && Array.isArray(sh.boxes)) {
          sh.boxes.forEach(function (box) {
            if (String(box.title || '').toLowerCase().indexOf(q) !== -1) {
              hits.push({ wbId: wb.id, sheetIdx: sIdx, boxId: box.id, path: wb.title + ' > ' + sh.name, text: box.title });
            }
            (box.sections || []).forEach(function (sec) {
              (sec.items || []).forEach(function (it) {
                var txt = [box.title, sec.name, it.accountId, it.url, it.note].filter(Boolean).join(' • ');
                if (txt.toLowerCase().indexOf(q) !== -1) {
                  hits.push({ wbId: wb.id, sheetIdx: sIdx, boxId: box.id, path: wb.title + ' > ' + box.title + ' > ' + sec.name, text: it.accountId || txt });
                }
              });
            });
          });
        } else {
          var mat = buildSheetMatrix(wb, sh);
          (mat.rows || []).forEach(function (r, rIdx) {
            var line = (r || []).map(function (c) { return normalizeCell(c).v; }).join(' • ');
            if (line.toLowerCase().indexOf(q) !== -1) {
              hits.push({ wbId: wb.id, sheetIdx: sIdx, r: rIdx, c: 0, path: wb.title + ' > ' + sh.name + ' (Row ' + (rIdx + 1) + ')', text: line });
            }
          });
        }
      });
    });
    return hits.slice(0, 28);
  }

  function renderGlobalSearchDropdown() {
    var inp = document.getElementById('datas-global-search');
    var dd = document.getElementById('datas-search-dropdown');
    var clr = document.getElementById('datas-search-clear');
    if (!inp || !dd) return;
    var q = inp.value.trim();
    if (clr) clr.style.display = q ? 'block' : 'none';
    renderFileTable();
    if (!q) { dd.style.display = 'none'; dd.innerHTML = ''; return; }

    var hits = searchAllWorkbooks(q);
    if (hits.length === 0) {
      dd.innerHTML = '<div style="padding:12px; font-size:12.5px; color:var(--text-3); text-align:center;">No matches found across accessible sheets.</div>';
    } else {
      dd.innerHTML = hits.map(function (h, i) {
        return '<div class="datas-search-hit" data-hit="' + i + '">' +
          '<div class="datas-search-hit-path">' + esc(h.path) + '</div>' +
          '<div class="datas-search-hit-val">' + esc(h.text) + '</div>' +
          '</div>';
      }).join('');
      dd.querySelectorAll('.datas-search-hit').forEach(function (el) {
        el.addEventListener('click', function () {
          var hit = hits[parseInt(el.getAttribute('data-hit'), 10)];
          if (!hit) return;
          dd.style.display = 'none';
          openWorkbook(hit.wbId, hit.sheetIdx || 0, hit);
        });
      });
    }
    dd.style.display = 'block';
  }

  /* ==========================================================================
     VIEW 1: EXCEL HOME DIRECTORY
     ========================================================================== */
  function renderGreeting() {
    var el = document.getElementById('datas-home-greeting');
    if (!el) return;
    var hr = new Date().getHours();
    var part = hr < 12 ? 'Good morning' : (hr < 17 ? 'Good afternoon' : 'Good evening');
    el.textContent = part;
  }

  function renderFileTable() {
    var tbody = document.getElementById('datas-file-tbody');
    if (!tbody) return;
    var q = ((document.getElementById('datas-global-search') || {}).value || '').trim().toLowerCase();
    var dept = (document.getElementById('datas-filter-dept') || {}).value || '';
    var cat = (document.getElementById('datas-filter-cat') || {}).value || '';
    var u = getUser();

    var list = workbooks.filter(function (wb) {
      if (dept && wb.department !== dept) return false;
      if (cat && wb.category !== cat) return false;
      if (homeScope === 'favorites' && !isStarred(wb)) return false;
      if (homeScope === 'shared' && wb.createdBy && u.name && wb.createdBy === u.name && workbooks.length > 1) {
        return !wb.isSensitive;
      }
      if (q) {
        var meta = [wb.title, wb.department, wb.category, wb.folderPath].join(' ').toLowerCase();
        var hasContent = searchAllWorkbooks(q).some(function (h) { return h.wbId === wb.id; });
        if (meta.indexOf(q) === -1 && !hasContent) return false;
      }
      return true;
    });

    list.sort(function (a, b) {
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });

    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:42px; color:var(--text-3); font-size:13.5px;">No sheets found. Click <strong>+ New Blank Sheet</strong> or <strong>Import Excel / CSV</strong>.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map(function (wb) {
      var starred = isStarred(wb);
      var tabsCount = (wb.sheets || []).length;
      var folder = wb.folderPath || ('Verde Labs » ' + (wb.department || 'General') + ' » ' + (wb.category || 'General'));
      return '<tr class="datas-file-row" data-open-wb="' + esc(wb.id) + '">' +
        '<td><span class="datas-xlsx-icon">X</span></td>' +
        '<td>' +
          '<div class="datas-file-name">' +
            '<span>' + esc(wb.title) + '</span>' +
            (wb.isSensitive ? '<span class="datas-pill datas-pill-lock">Locked</span>' : '') +
          '</div>' +
          '<div class="datas-file-path">' + esc(folder) + ' • ' + tabsCount + ' sheet' + (tabsCount === 1 ? '' : 's') + '</div>' +
        '</td>' +
        '<td><span class="datas-pill datas-pill-dept">' + esc(wb.department || 'General') + '</span> <span class="datas-pill datas-pill-cat">' + esc(wb.category || 'General') + '</span></td>' +
        '<td style="font-size:12.5px; color:var(--text-3);">' + esc(formatRelativeDate(wb.updatedAt)) + '</td>' +
        '<td style="text-align:right; white-space:nowrap;" onclick="event.stopPropagation();">' +
          '<button type="button" class="datas-row-act-btn' + (starred ? ' starred' : '') + '" data-star-wb="' + esc(wb.id) + '" title="Favorite">' + (starred ? '&#9733;' : '&#9734;') + '</button>' +
          '<button type="button" class="datas-row-act-btn" data-del-wb="' + esc(wb.id) + '" title="Delete" style="color:var(--danger);">&#128465;</button>' +
        '</td>' +
      '</tr>';
    }).join('');

    tbody.querySelectorAll('[data-open-wb]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        openWorkbook(tr.getAttribute('data-open-wb'), 0);
      });
    });
    tbody.querySelectorAll('[data-star-wb]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wb = workbooks.find(function (w) { return w.id === btn.getAttribute('data-star-wb'); });
        toggleStar(wb);
      });
    });
    tbody.querySelectorAll('[data-del-wb]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wb = workbooks.find(function (w) { return w.id === btn.getAttribute('data-del-wb'); });
        deleteWorkbook(wb);
      });
    });
  }

  function openWorkbook(wbId, sheetIdx, hit) {
    activeWbId = wbId;
    activeSheetIdx = sheetIdx || 0;
    editorLayout = 'sheet'; // Always open like Google Sheets!
    selStart = { r: hit && hit.r != null ? hit.r : 0, c: hit && hit.c != null ? hit.c : 0 };
    selEnd = { r: selStart.r, c: selStart.c };
    highlightTarget = hit || null;
    undoStack = [];
    redoStack = [];
    renderCurrentView();
    if (hit) {
      setTimeout(function () {
        var target = document.querySelector('.gs-cell.search-hit') || document.getElementById(hit.boxId || '');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(function () { highlightTarget = null; }, 2800);
      }, 60);
    }
  }

  /* ==========================================================================
     VIEW 2: GOOGLE SHEETS EDITOR
     ========================================================================== */
  function renderEditorHeader(wb) {
    document.getElementById('gs-title-input').value = wb.title || 'Untitled';
    var starBtn = document.getElementById('gs-btn-star');
    var starred = isStarred(wb);
    starBtn.innerHTML = starred ? '&#9733;' : '&#9734;';
    starBtn.classList.toggle('starred', starred);

    document.getElementById('gs-dept-pill').textContent = wb.department || 'General';
    document.getElementById('gs-cat-pill').textContent = wb.category || 'General';
    document.getElementById('gs-lock-pill').style.display = wb.isSensitive ? 'inline-block' : 'none';

    var viewSwitch = document.getElementById('gs-view-switch');
    var hasBox = wb.sheetMode === 'credentials' || wb.sheetMode === 'sectioned';
    viewSwitch.style.display = hasBox ? 'inline-flex' : 'none';
    document.getElementById('gs-view-btn-sheet').classList.toggle('active', editorLayout === 'sheet');
    document.getElementById('gs-view-btn-box').classList.toggle('active', editorLayout === 'box');

    var maskBtn = document.getElementById('gs-btn-mask');
    maskBtn.style.display = (wb.sheetMode === 'credentials' && isWorkbookUnlocked(wb)) ? 'inline-flex' : 'none';
    maskBtn.textContent = maskPasswordsInSheet ? 'Show Passwords' : 'Hide Passwords';

    var pinBtn = document.getElementById('gs-btn-pin');
    pinBtn.style.display = (wb.isSensitive && canAccessWorkbook(wb)) ? 'inline-flex' : 'none';
    pinBtn.textContent = wb.pinHash ? (isWorkbookUnlocked(wb) ? 'Lock / PIN' : 'PIN Locked') : 'Set Vault PIN';

    var fmtGrp = document.getElementById('gs-format-group');
    var fxBar = document.getElementById('gs-formula-bar');
    var menuBar = document.getElementById('gs-menubar');
    var protBadge = document.getElementById('gs-protect-badge');
    var sh = getActiveSheet(wb);
    var prefs = wb.sheetPrefs || {};
    var isGrid = editorLayout === 'sheet' && canAccessWorkbook(wb) && isWorkbookUnlocked(wb);
    fmtGrp.style.display = isGrid ? 'flex' : 'none';
    if (menuBar) menuBar.style.display = isGrid ? 'flex' : 'none';
    fxBar.style.display = (isGrid && prefs.showFormulaBar !== false) ? 'flex' : 'none';
    if (protBadge) protBadge.style.display = (sh && sh.protected) ? 'inline-block' : 'none';
  }

  function buildMergeLookup(merges) {
    var hidden = {};
    var spans = {};
    (merges || []).forEach(function (m) {
      var r1 = Math.min(m.r1, m.r2), r2 = Math.max(m.r1, m.r2);
      var c1 = Math.min(m.c1, m.c2), c2 = Math.max(m.c1, m.c2);
      if (r1 === r2 && c1 === c2) return;
      spans[r1 + ':' + c1] = { colspan: c2 - c1 + 1, rowspan: r2 - r1 + 1 };
      for (var r = r1; r <= r2; r++) {
        for (var c = c1; c <= c2; c++) {
          if (r !== r1 || c !== c1) hidden[r + ':' + c] = true;
        }
      }
    });
    return { hidden: hidden, spans: spans };
  }

  function renderGoogleSheetCanvas(wb, sh) {
    var wrap = document.getElementById('gs-canvas-wrap');
    if (!wrap) return;

    if (!canAccessWorkbook(wb)) {
      wrap.innerHTML = '<div class="datas-gate-card">' +
        '<h3 style="margin:0;">Restricted Sheet</h3>' +
        '<p style="margin:0; font-size:13px; color:var(--text-3);">Only SuperAdmin / Admin / Co-Founders can access <strong>' + esc(wb.title) + '</strong>.</p>' +
        '</div>';
      return;
    }

    if (!isWorkbookUnlocked(wb)) {
      wrap.innerHTML = '<div class="datas-gate-card">' +
        '<h3 style="margin:0;">Vault Locked with PIN</h3>' +
        '<p style="margin:0; font-size:13px; color:var(--text-3);">Enter the PIN to open <strong>' + esc(wb.title) + '</strong>.</p>' +
        '<input type="password" id="datas-unlock-pin-input" class="modal-table-input" style="max-width:220px; text-align:center; padding:8px 12px;" placeholder="Enter PIN..." />' +
        '<button type="button" class="btn btn-primary btn-sm" id="datas-unlock-pin-btn">Unlock Sheet</button>' +
        '</div>';
      var uBtn = document.getElementById('datas-unlock-pin-btn');
      var uInp = document.getElementById('datas-unlock-pin-input');
      var tryUnlock = function () {
        var pin = uInp ? uInp.value : '';
        if (simpleHash(pin) === wb.pinHash) {
          try { sessionStorage.setItem('verde_datas_unlock_' + wb.id, wb.pinHash); } catch (e) { }
          renderCurrentView();
        } else {
          toast('Incorrect PIN.', 'error');
        }
      };
      if (uBtn) uBtn.addEventListener('click', tryUnlock);
      if (uInp) uInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') tryUnlock(); });
      return;
    }

    if (!sh) {
      wrap.innerHTML = '<div style="padding:48px; text-align:center; color:var(--text-3);">No tabs in this workbook. Click <strong>+</strong> below to add a sheet tab.</div>';
      return;
    }

    if (editorLayout === 'box' && (wb.sheetMode === 'credentials' || wb.sheetMode === 'sectioned')) {
      renderBoxLayout(wrap, wb, sh);
      return;
    }

    var mat = buildSheetMatrix(wb, sh);
    var rows = mat.rows || [];
    var merges = mat.merges || [];
    var colWidths = mat.colWidths || {};
    var maxDataCols = rows.reduce(function (m, r) { return Math.max(m, (r || []).length); }, 0);
    var totalCols = Math.max(MIN_COLS, maxDataCols + 2);
    var totalRows = Math.max(MIN_ROWS, rows.length + 12);
    var findQ = ((document.getElementById('gs-find-in-sheet') || {}).value || '').trim().toLowerCase();
    var mLookup = buildMergeLookup(merges);
    var prefs = wb.sheetPrefs || {};
    var colFilters = sh.colFilters || {};
    var slicerBar = document.getElementById('gs-slicer-bar');

    // Render Slicer bar if configured
    if (slicerBar) {
      if (sh.slicerCol !== null && sh.slicerCol !== undefined) {
        var uniq = {};
        for (var sr = 1; sr < rows.length; sr++) {
          var sv = normalizeCell((rows[sr] || [])[sh.slicerCol]).v || '';
          if (sv) uniq[sv] = true;
        }
        var curSl = colFilters[sh.slicerCol] || '';
        slicerBar.style.display = 'flex';
        slicerBar.innerHTML = '<strong>Filter ' + esc(colLetter(sh.slicerCol)) + ':</strong>' +
          '<button type="button" class="gs-slicer-pill' + (!curSl ? ' active' : '') + '" data-sl-val="">All</button>' +
          Object.keys(uniq).slice(0, 14).map(function (v) {
            return '<button type="button" class="gs-slicer-pill' + (curSl === v ? ' active' : '') + '" data-sl-val="' + esc(v) + '">' + esc(v) + '</button>';
          }).join('');
        slicerBar.querySelectorAll('[data-sl-val]').forEach(function (b) {
          b.addEventListener('click', function () {
            if (!sh.colFilters) sh.colFilters = {};
            var nv = b.getAttribute('data-sl-val');
            if (!nv) delete sh.colFilters[sh.slicerCol];
            else sh.colFilters[sh.slicerCol] = nv;
            renderGoogleSheetCanvas(wb, sh);
          });
        });
      } else {
        slicerBar.style.display = 'none';
      }
    }

    var rMin = Math.min(selStart.r, selEnd.r), rMax = Math.max(selStart.r, selEnd.r);
    var cMin = Math.min(selStart.c, selEnd.c), cMax = Math.max(selStart.c, selEnd.c);

    var colgroup = '<colgroup><col style="width:46px;min-width:46px;max-width:46px;" />';
    var totalTableW = 46;
    for (var c = 0; c < totalCols; c++) {
      var cw = colWidths[c] || 132;
      totalTableW += cw;
      colgroup += '<col style="width:' + cw + 'px;min-width:' + cw + 'px;max-width:' + cw + 'px;" />';
    }
    colgroup += '</colgroup>';

    var thead = '<thead><tr><th class="gs-corner-hdr"></th>';
    for (var c2 = 0; c2 < totalCols; c2++) {
      var selColCls = (c2 >= cMin && c2 <= cMax) ? ' selected-col' : '';
      var fBtn = sh.filterEnabled
        ? '<button type="button" class="gs-col-filter-btn' + (colFilters[c2] ? ' filtered' : '') + '" data-filter-col="' + c2 + '" title="Filter column">&#9662;</button>'
        : '';
      var hw = colWidths[c2] || 132;
      thead += '<th class="gs-col-hdr' + selColCls + '" data-col-hdr="' + c2 + '" style="width:' + hw + 'px;">' + colLetter(c2) + fBtn + '<div class="gs-col-resizer" data-resize-col="' + c2 + '" title="Drag to resize or double-click to auto-fit"></div></th>';
    }
    thead += '</tr></thead>';

    var activeFilterCols = Object.keys(colFilters).filter(function (k) { return colFilters[k]; });
    var tbody = '<tbody>';
    for (var r = 0; r < totalRows; r++) {
      if (r > 0 && activeFilterCols.length > 0 && r < rows.length) {
        var rCheck = rows[r] || [];
        var passFilter = activeFilterCols.every(function (fc) {
          var fv = String(normalizeCell(rCheck[fc]).v || '').toLowerCase();
          return fv.indexOf(String(colFilters[fc]).toLowerCase()) !== -1;
        });
        if (!passFilter) continue;
      }
      var selRowCls = ((r >= rMin && r <= rMax) || (multiRowSelectMode && selectedRowIndices.has(r))) ? ' selected-row' : '';
      var frzCls = (sh.freezeRows && r === 0) ? ' gs-frozen-row' : '';
      var chkHtml = multiRowSelectMode ? ('<input type="checkbox" class="gs-row-chk" data-rchk="' + r + '"' + (selectedRowIndices.has(r) ? ' checked' : '') + ' />') : '';
      tbody += '<tr class="' + frzCls + '"><th class="gs-row-hdr' + selRowCls + '" data-row-hdr="' + r + '" title="Click to add, move, or delete row (Shift+Click for range)">' + chkHtml + (r + 1) + '</th>';
      var rowArr = rows[r] || [];
      for (var col = 0; col < totalCols; col++) {
        var key = r + ':' + col;
        if (mLookup.hidden[key]) continue;
        var span = mLookup.spans[key];
        var cell = normalizeCell(rowArr[col]);
        var dispVal = String(cell.v || '').startsWith('=') ? evaluateFormula(cell.v, rows) : cell.v;
        if (cell.numFmt && typeof window.verdeFormatSheetNumber === 'function' && !String(cell.v || '').startsWith('=')) {
          dispVal = window.verdeFormatSheetNumber(dispVal, cell.numFmt);
        }

        var styles = [];
        var bgVal = cell.bg || (sh.alternatingColor && r > 0 && r % 2 === 0 && r < rows.length ? sh.alternatingColor : '');
        var cf = (typeof window.verdeEvalCondFormat === 'function' && sh.condRules)
          ? window.verdeEvalCondFormat(dispVal, sh.condRules, r, col)
          : null;
        if (cf && cf.bg) bgVal = cf.bg;
        var fgVal = (cf && cf.color) ? cf.color : cell.color;

        if (bgVal) styles.push('background:' + bgVal);
        if (fgVal) styles.push('color:' + fgVal);
        if (cell.bold || (cf && cf.bold)) styles.push('font-weight:700');
        if (cell.italic) styles.push('font-style:italic');
        var tDeco = [];
        if (cell.underline) tDeco.push('underline');
        if (cell.strike) tDeco.push('line-through');
        if (tDeco.length) styles.push('text-decoration:' + tDeco.join(' '));
        if (cell.align) styles.push('text-align:' + cell.align);
        if (cell.valign) styles.push('vertical-align:' + cell.valign);
        if (cell.wrap === 'wrap') styles.push('white-space:normal;word-break:break-word');
        else if (cell.wrap === 'clip') styles.push('overflow:hidden;text-overflow:clip;white-space:nowrap');
        if (cell.fontFamily) styles.push('font-family:' + cell.fontFamily);
        if (cell.fontSize) styles.push('font-size:' + cell.fontSize);
        if (cell.border === 'box' || cell.border === 'all') styles.push('border:1.5px solid #334155');
        else if (cell.border === 'bottom') styles.push('border-bottom:2px solid #334155');
        else if (cell.border === 'none') styles.push('border-color:transparent');

        var isAct = (r === selStart.r && col === selStart.c);
        var inRng = (r >= rMin && r <= rMax && col >= cMin && col <= cMax) && !(rMin === rMax && cMin === cMax);
        var isHit = (highlightTarget && highlightTarget.r === r) || (findQ && String(dispVal || '').toLowerCase().indexOf(findQ) !== -1);
        var cls = 'gs-cell' + (isAct ? ' active-cell' : '') + (inRng ? ' in-range' : '') + (isHit ? ' search-hit' : '') + (cell.dupWarn ? ' gs-cell-dup' : '');

        var contentHtml = esc(dispVal);
        if (cell.rotate) {
          contentHtml = '<span style="display:inline-block;transform:rotate(' + parseInt(cell.rotate, 10) + 'deg);">' + contentHtml + '</span>';
        } else if (cell.type === 'checkbox') {
          var isChk = String(cell.v).toUpperCase() === 'TRUE';
          contentHtml = '<input type="checkbox" class="gs-cell-checkbox" data-chk-r="' + r + '" data-chk-c="' + col + '"' + (isChk ? ' checked' : '') + ' />';
        } else if (cell.type === 'dropdown' && Array.isArray(cell.options) && cell.options.length > 0) {
          contentHtml = '<select class="gs-cell-dd" data-dd-r="' + r + '" data-dd-c="' + col + '"><option value="">—</option>' +
            cell.options.map(function (op) { return '<option value="' + esc(op) + '"' + (op === cell.v ? ' selected' : '') + '>' + esc(op) + '</option>'; }).join('') +
            '</select>';
        } else if (cell.image) {
          contentHtml = '<img src="' + esc(cell.image) + '" style="max-height:42px;max-width:100%;object-fit:contain;border-radius:3px;" alt="cell image" />';
        } else if (cell.chip) {
          var chipCls = 'gs-chip gs-chip-' + cell.chip;
          var chipIco = cell.chip === 'person' ? '👤 ' : (cell.chip === 'date' ? '📅 ' : '● ');
          contentHtml = '<span class="' + chipCls + '">' + chipIco + esc(dispVal) + '</span>';
        } else {
          var autoLinkOn = prefs.autoLink !== false;
          var rawDispStr = String(dispVal == null ? '' : dispVal).trim();
          var cleanCellLink = (cell.link && !/^rewritten:\/\//i.test(cell.link)) ? cell.link : '';
          var linkTarget = (rawDispStr !== '' && (cleanCellLink || (autoLinkOn && /^https?:\/\/\S+$/i.test(rawDispStr) ? rawDispStr : ''))) || '';
          if (linkTarget) {
            contentHtml = '<a href="' + esc(linkTarget) + '" target="_blank" rel="noopener" style="color:' + (fgVal || '#1a73e8') + '; text-decoration:underline;" onclick="if(!event.ctrlKey && !event.metaKey) return false;">' + esc(dispVal) + '</a>';
          }
        }

        var hasComments = Array.isArray(cell.comments) && cell.comments.length > 0;
        var tipText = [cell.comment, cell.dupWarn].filter(Boolean).join(' | ');
        tbody += '<td class="' + cls + '" data-r="' + r + '" data-c="' + col + '"' +
          (span ? ' colspan="' + span.colspan + '" rowspan="' + span.rowspan + '"' : '') +
          (styles.length ? ' style="' + styles.join(';') + '"' : '') +
          (tipText ? ' title="' + esc(tipText) + '"' : '') + '>' +
          contentHtml +
          (cell.comment ? '<span class="datas-cell-note-dot"></span>' : '') +
          (hasComments ? '<span class="datas-cell-comment-dot" title="' + cell.comments.length + ' comment(s)"></span>' : '') +
          '</td>';
      }
      tbody += '</tr>';
    }
    tbody += '</tbody>';

    var tblCls = 'gs-sheet-table' + (prefs.gridlines === false ? ' no-gridlines' : '') + (prefs.accessibility ? ' gs-a11y' : '');
    var zoomVal = (prefs.zoom && prefs.zoom !== 100) ? 'zoom:' + (prefs.zoom / 100) + ';' : '';
    wrap.innerHTML = '<table class="' + tblCls + '" style="width:' + totalTableW + 'px;' + zoomVal + '">' + colgroup + thead + tbody + '</table>';
    updateFormulaBar(wb, sh, mat);
    bindGridInteractions(wrap, wb, sh, mat);
  }

  function updateFormulaBar(wb, sh, mat) {
    var nb = document.getElementById('gs-name-box');
    var fx = document.getElementById('gs-fx-input');
    var r1 = Math.min(selStart.r, selEnd.r), r2 = Math.max(selStart.r, selEnd.r);
    var c1 = Math.min(selStart.c, selEnd.c), c2 = Math.max(selStart.c, selEnd.c);
    if (nb) nb.textContent = (r1 === r2 && c1 === c2) ? cellRefStr(r1, c1) : (cellRefStr(r1, c1) + ':' + cellRefStr(r2, c2));

    var cell = normalizeCell(((mat.rows || [])[selStart.r] || [])[selStart.c]);
    if (fx) fx.value = cell.v || '';

    var ff = document.getElementById('gs-font-family');
    var fs = document.getElementById('gs-font-size');
    var fb = document.getElementById('gs-btn-bold');
    var fi = document.getElementById('gs-btn-italic');
    var fu = document.getElementById('gs-btn-underline');
    var fc = document.getElementById('gs-fill-color');
    var bs = document.getElementById('gs-border-style');
    var al = document.getElementById('gs-align');
    if (ff) ff.value = cell.fontFamily || 'Inter, sans-serif';
    if (fs) fs.value = cell.fontSize || '13px';
    if (fb) fb.classList.toggle('active', !!cell.bold);
    if (fi) fi.classList.toggle('active', !!cell.italic);
    if (fu) fu.classList.toggle('active', !!cell.underline);
    if (fc) fc.value = cell.bg || '';
    if (bs) bs.value = cell.border || '';
    if (al) al.value = cell.align || 'left';
  }

  function ensureGridMaterialized(wb, sh, mat) {
    // Converts structured view sheets into editable gridRows on first cell edit in Sheet View
    if (wb.sheetMode !== 'grid') {
      if (!Array.isArray(sh.gridRows)) {
        sh.gridRows = mat.rows.map(function (r) { return (r || []).map(normalizeCell); });
      }
      if (!Array.isArray(sh.merges)) {
        sh.merges = (mat.merges || []).slice();
      }
      return { rows: sh.gridRows, merges: sh.merges, colOffset: 0 };
    }
    if (!Array.isArray(sh.headers)) sh.headers = ['Column 1'];
    if (!Array.isArray(sh.rows)) sh.rows = [];
    if (!Array.isArray(sh.merges)) sh.merges = [];
    return { rows: sh.rows, merges: sh.merges, headers: sh.headers, colOffset: mat.hasHeaderRow ? 1 : 0 };
  }

  function writeCellChange(wb, sh, mat, r, c, mutator, skipFullRender) {
    pushUndoState(wb);
    var target = ensureGridMaterialized(wb, sh, mat);
    if (wb.sheetMode === 'grid' && target.colOffset === 1 && r === 0) {
      while (sh.headers.length <= c) sh.headers.push('Col ' + (sh.headers.length + 1));
      var tmpCell = { v: sh.headers[c] || '' };
      mutator(tmpCell);
      sh.headers[c] = tmpCell.v;
    } else {
      var dataRowIdx = wb.sheetMode === 'grid' ? (r - target.colOffset) : r;
      if (dataRowIdx < 0) return;
      while (target.rows.length <= dataRowIdx) target.rows.push([]);
      while (target.rows[dataRowIdx].length <= c) target.rows[dataRowIdx].push({ v: '' });
      var cObj = normalizeCell(target.rows[dataRowIdx][c]);
      var prevV = cObj.v;
      mutator(cObj);
      if (cObj.v !== prevV) {
        var dup = findCrossSheetDuplicate(cObj.v, wb, sh, r, c);
        if (dup) {
          cObj.dupWarn = 'Already exists in "' + dup.wbTitle + '" (' + dup.sheetName + ', Row ' + dup.rowNum + ' — ' + dup.byUser + ')';
          warnDuplicateMatch(cObj.v, dup);
        } else {
          delete cObj.dupWarn;
        }
      }
      target.rows[dataRowIdx][c] = cObj;
    }
    saveWorkbook(wb, !!skipFullRender);
    if (skipFullRender) renderGoogleSheetCanvas(wb, sh);
  }

  function applyStyleToSelection(mutator) {
    var wb = getActiveWorkbook();
    var sh = getActiveSheet(wb);
    if (!wb || !sh || editorLayout !== 'sheet') return;
    var mat = buildSheetMatrix(wb, sh);
    pushUndoState(wb);
    var target = ensureGridMaterialized(wb, sh, mat);
    var r1 = Math.min(selStart.r, selEnd.r), r2 = Math.max(selStart.r, selEnd.r);
    var c1 = Math.min(selStart.c, selEnd.c), c2 = Math.max(selStart.c, selEnd.c);

    for (var r = r1; r <= r2; r++) {
      var idx = wb.sheetMode === 'grid' ? (r - target.colOffset) : r;
      if (idx < 0) continue;
      while (target.rows.length <= idx) target.rows.push([]);
      for (var c = c1; c <= c2; c++) {
        while (target.rows[idx].length <= c) target.rows[idx].push({ v: '' });
        var cObj = normalizeCell(target.rows[idx][c]);
        mutator(cObj);
        target.rows[idx][c] = cObj;
      }
    }
    saveWorkbook(wb);
  }

  function startInlineCellEdit(td, wb, sh, mat, r, c, initialChar) {
    if (!canPerm('datas_edit') && !canPerm('datas.write')) return;
    if (sh && sh.protected) { toast('This sheet is protected. Unlock under Data menu to edit.', 'info'); return; }
    var existing = normalizeCell(((mat.rows || [])[r] || [])[c]);
    var startVal = initialChar !== undefined ? initialChar : (existing.v || '');
    td.innerHTML = '<input type="text" class="gs-inline-editor" value="' + esc(startVal) + '" />';
    var inp = td.querySelector('.gs-inline-editor');
    inp.focus();
    if (initialChar === undefined) inp.select();

    var finished = false;
    var finish = function (save) {
      if (finished) return;
      finished = true;
      if (save) {
        writeCellChange(wb, sh, mat, r, c, function (cell) {
          cell.v = inp.value;
          if (!inp.value.trim()) cell.link = '';
          else if (/^https?:\/\/\S+$/i.test(inp.value.trim())) cell.link = inp.value.trim();
        }, true);
      } else {
        renderGoogleSheetCanvas(wb, sh);
      }
    };
    inp.addEventListener('blur', function () { finish(true); });
    inp.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); finish(true); selStart = { r: r + 1, c: c }; selEnd = { r: r + 1, c: c }; renderGoogleSheetCanvas(wb, sh); }
      if (ev.key === 'Tab') { ev.preventDefault(); finish(true); selStart = { r: r, c: c + 1 }; selEnd = { r: r, c: c + 1 }; renderGoogleSheetCanvas(wb, sh); }
      if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
    });
  }

  function bindGridInteractions(wrap, wb, sh, mat) {
    wrap.querySelectorAll('.gs-cell').forEach(function (td) {
      td.addEventListener('mousedown', function (ev) {
        var r = parseInt(td.getAttribute('data-r'), 10);
        var c = parseInt(td.getAttribute('data-c'), 10);
        if (ev.shiftKey) {
          selEnd = { r: r, c: c };
        } else {
          selStart = { r: r, c: c };
          selEnd = { r: r, c: c };
          isDraggingRange = true;
        }
        updateSelectionClasses(wrap);
        updateFormulaBar(wb, sh, mat);
      });
      td.addEventListener('mouseenter', function () {
        if (!isDraggingRange) return;
        selEnd = { r: parseInt(td.getAttribute('data-r'), 10), c: parseInt(td.getAttribute('data-c'), 10) };
        updateSelectionClasses(wrap);
        updateFormulaBar(wb, sh, mat);
      });
      td.addEventListener('dblclick', function () {
        var r = parseInt(td.getAttribute('data-r'), 10);
        var c = parseInt(td.getAttribute('data-c'), 10);
        startInlineCellEdit(td, wb, sh, mat, r, c);
      });
      td.addEventListener('contextmenu', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var r = parseInt(td.getAttribute('data-r'), 10);
        var c = parseInt(td.getAttribute('data-c'), 10);
        var rMin = Math.min(selStart.r, selEnd.r), rMax = Math.max(selStart.r, selEnd.r);
        var cMin = Math.min(selStart.c, selEnd.c), cMax = Math.max(selStart.c, selEnd.c);
        if (r < rMin || r > rMax || c < cMin || c > cMax) {
          selStart = { r: r, c: c }; selEnd = { r: r, c: c };
          updateSelectionClasses(wrap);
          updateFormulaBar(wb, sh, mat);
        }
        if (window.VERDE_GS_FEATURES && typeof window.VERDE_GS_FEATURES.openCellContextMenu === 'function') {
          window.VERDE_GS_FEATURES.openCellContextMenu(ev.clientX, ev.clientY);
        }
      });
    });

    // Left-click (or Shift+Click / right-click) Row Header -> Select Row(s) & Open Add/Move/Delete Menu
    wrap.querySelectorAll('[data-row-hdr]').forEach(function (th) {
      var openRowMenu = function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var r = parseInt(th.getAttribute('data-row-hdr'), 10);
        if (multiRowSelectMode) {
          if (selectedRowIndices.has(r)) selectedRowIndices.delete(r);
          else selectedRowIndices.add(r);
          syncBulkRowBar();
          renderGoogleSheetCanvas(wb, sh);
          return;
        }
        var maxC = Math.max(0, ((mat.rows && mat.rows[0]) ? mat.rows[0].length : 1) - 1);
        if (ev.shiftKey) {
          selStart = { r: selStart.r, c: 0 };
          selEnd = { r: r, c: maxC };
        } else {
          selStart = { r: r, c: 0 };
          selEnd = { r: r, c: maxC };
        }
        updateSelectionClasses(wrap);
        updateFormulaBar(wb, sh, mat);
        if (window.VERDE_GS_FEATURES && typeof window.VERDE_GS_FEATURES.openRowActionMenu === 'function') {
          window.VERDE_GS_FEATURES.openRowActionMenu(r, th);
        }
      };
      th.addEventListener('click', openRowMenu);
      th.addEventListener('contextmenu', openRowMenu);
    });

    // Left-click Column Header -> Select Column & Open Add/Move/Sort/Delete Menu
    wrap.querySelectorAll('[data-col-hdr]').forEach(function (th) {
      th.addEventListener('click', function (ev) {
        if (ev.target && (ev.target.closest('.gs-col-resizer') || ev.target.closest('.gs-col-filter-btn'))) return;
        ev.preventDefault();
        ev.stopPropagation();
        var c = parseInt(th.getAttribute('data-col-hdr'), 10);
        var maxR = Math.max(0, (mat.rows ? mat.rows.length : 1) - 1);
        selStart = { r: 0, c: c };
        selEnd = { r: maxR, c: c };
        updateSelectionClasses(wrap);
        updateFormulaBar(wb, sh, mat);
        if (window.VERDE_GS_FEATURES && typeof window.VERDE_GS_FEATURES.openColActionMenu === 'function') {
          window.VERDE_GS_FEATURES.openColActionMenu(c, th);
        }
      });
    });

    // Interactive Checkboxes inside cells
    wrap.querySelectorAll('.gs-cell-checkbox').forEach(function (chk) {
      chk.addEventListener('mousedown', function (ev) { ev.stopPropagation(); });
      chk.addEventListener('change', function () {
        var r = parseInt(chk.getAttribute('data-chk-r'), 10);
        var c = parseInt(chk.getAttribute('data-chk-c'), 10);
        writeCellChange(wb, sh, mat, r, c, function (cell) { cell.v = chk.checked ? 'TRUE' : 'FALSE'; }, true);
      });
    });

    // Interactive Dropdowns inside cells
    wrap.querySelectorAll('.gs-cell-dd').forEach(function (sel) {
      sel.addEventListener('mousedown', function (ev) { ev.stopPropagation(); });
      sel.addEventListener('change', function () {
        var r = parseInt(sel.getAttribute('data-dd-r'), 10);
        var c = parseInt(sel.getAttribute('data-dd-c'), 10);
        writeCellChange(wb, sh, mat, r, c, function (cell) { cell.v = sel.value; }, true);
      });
    });

    // Column filter button
    wrap.querySelectorAll('[data-filter-col]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var fc = parseInt(btn.getAttribute('data-filter-col'), 10);
        if (!sh.colFilters) sh.colFilters = {};
        var cur = sh.colFilters[fc] || '';
        var next = prompt('Filter column ' + colLetter(fc) + ' contains (leave blank to clear):', cur);
        if (next === null) return;
        if (!next.trim()) delete sh.colFilters[fc];
        else sh.colFilters[fc] = next.trim();
        renderGoogleSheetCanvas(wb, sh);
      });
    });

    // Column Resize Dragging & Double-Click Auto-Fit
    wrap.querySelectorAll('[data-resize-col]').forEach(function (handle) {
      handle.addEventListener('mousedown', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var col = parseInt(handle.getAttribute('data-resize-col'), 10);
        var startX = ev.clientX;
        var tableEl = wrap.querySelector('.gs-sheet-table');
        var cols = wrap.querySelectorAll('col');
        var targetCol = cols[col + 1];
        var hdrEl = handle.parentElement;
        var startW = targetCol ? (parseInt(targetCol.style.width, 10) || (hdrEl ? hdrEl.offsetWidth : 132)) : 132;
        var startTableW = tableEl ? (parseInt(tableEl.style.width, 10) || tableEl.offsetWidth) : 0;
        handle.classList.add('resizing');
        document.body.style.cursor = 'col-resize';

        var onMove = function (mv) {
          var nextW = Math.max(44, startW + (mv.clientX - startX));
          if (targetCol) {
            targetCol.style.width = nextW + 'px';
            targetCol.style.minWidth = nextW + 'px';
            targetCol.style.maxWidth = nextW + 'px';
          }
          if (hdrEl) hdrEl.style.width = nextW + 'px';
          if (tableEl && startTableW) {
            tableEl.style.width = Math.max(400, startTableW + (nextW - startW)) + 'px';
          }
          if (!sh.colWidths) sh.colWidths = {};
          sh.colWidths[col] = nextW;
        };
        var onUp = function () {
          handle.classList.remove('resizing');
          document.body.style.cursor = '';
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
          saveWorkbook(wb, true);
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });

      handle.addEventListener('dblclick', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var col = parseInt(handle.getAttribute('data-resize-col'), 10);
        var maxLen = 4;
        (mat.rows || []).forEach(function (rw) {
          var txt = String(normalizeCell((rw || [])[col]).v || '');
          if (txt.length > maxLen) maxLen = txt.length;
        });
        var fitW = Math.min(480, Math.max(72, Math.round(maxLen * 7.8 + 26)));
        if (!sh.colWidths) sh.colWidths = {};
        sh.colWidths[col] = fitW;
        saveWorkbook(wb);
      });
    });
  }

  function updateSelectionClasses(wrap) {
    var r1 = Math.min(selStart.r, selEnd.r), r2 = Math.max(selStart.r, selEnd.r);
    var c1 = Math.min(selStart.c, selEnd.c), c2 = Math.max(selStart.c, selEnd.c);
    var single = (r1 === r2 && c1 === c2);
    wrap.querySelectorAll('.gs-cell').forEach(function (td) {
      var r = parseInt(td.getAttribute('data-r'), 10);
      var c = parseInt(td.getAttribute('data-c'), 10);
      td.classList.toggle('active-cell', r === selStart.r && c === selStart.c);
      td.classList.toggle('in-range', !single && r >= r1 && r <= r2 && c >= c1 && c <= c2);
    });
  }

  /* ── Box Layout View (Secondary Toggle for Credentials & Sectioned Sheets) ── */
  function renderBoxLayout(wrap, wb, sh) {
    var q = ((document.getElementById('gs-find-in-sheet') || {}).value || '').trim().toLowerCase();
    if (wb.sheetMode === 'credentials') {
      var boxes = (sh.boxes || []).filter(function (b) {
        if (!q) return true;
        if (String(b.title || '').toLowerCase().indexOf(q) !== -1) return true;
        return (b.sections || []).some(function (s) {
          return (s.items || []).some(function (it) { return [it.accountId, it.note].join(' ').toLowerCase().indexOf(q) !== -1; });
        });
      });
      wrap.innerHTML = '<div class="gs-box-view-pad"><div class="datas-boxes-grid">' + boxes.map(function (box) {
        var hdrBg = box.color || '#2F5597';
        var hdrFg = isContrastLight(hdrBg) ? '#111827' : '#FFFFFF';
        var secHtml = (box.sections || []).map(function (sec) {
          var sbg = sec.color || '#BDD7EE';
          var sfg = isContrastLight(sbg) ? '#0F172A' : '#FFFFFF';
          var itemsHtml = (sec.items || []).length === 0
            ? '<tr><td colspan="3" style="color:var(--text-3); font-size:12px;">Empty — click + Login</td></tr>'
            : (sec.items || []).map(function (it) {
                var k = box.id + '_' + sec.id + '_' + it.id;
                var rev = !!revealedPwdIds[k];
                return '<tr>' +
                  '<td><div class="datas-cred-cell-wrap"><strong>' + esc(it.accountId) + '</strong>' +
                    (it.accountId ? '<button type="button" class="datas-mini-act" data-copy="' + esc(it.accountId) + '">Copy</button>' : '') + '</div></td>' +
                  '<td><div class="datas-cred-cell-wrap"><span class="datas-pwd-mask">' + esc(it.password ? (rev ? it.password : '••••••••') : '—') + '</span>' +
                    (it.password ? '<div style="display:flex; gap:4px;"><button type="button" class="datas-mini-act" data-rev="' + esc(k) + '">' + (rev ? 'Hide' : 'Show') + '</button><button type="button" class="datas-mini-act" data-copy="' + esc(it.password) + '">Copy</button></div>' : '') + '</div></td>' +
                  '<td style="text-align:right; white-space:nowrap;"><button type="button" class="datas-mini-act" data-edit-cred="' + esc(box.id + '|' + sec.id + '|' + it.id) + '">Edit</button> <button type="button" class="datas-mini-act" style="color:var(--danger);" data-del-cred="' + esc(box.id + '|' + sec.id + '|' + it.id) + '">&times;</button></td>' +
                '</tr>';
              }).join('');
          return '<div class="datas-platform-head" style="background:' + esc(sbg) + '; color:' + sfg + ';"><span>' + esc(sec.name) + '</span><button type="button" class="datas-mini-act" data-add-cred="' + esc(box.id + '|' + sec.id) + '">+ Login</button></div>' +
            '<table class="datas-cred-table"><thead><tr><th>ID</th><th>Password</th><th style="text-align:right;">Actions</th></tr></thead><tbody>' + itemsHtml + '</tbody></table>';
        }).join('');
        return '<div class="datas-cred-box" id="' + esc(box.id) + '"><div class="datas-box-banner" style="background:' + esc(hdrBg) + '; color:' + hdrFg + ';"><span>' + esc(box.title) + '</span><div><button type="button" class="datas-icon-btn" data-add-plat="' + esc(box.id) + '">+ Platform</button> <button type="button" class="datas-icon-btn" data-del-box="' + esc(box.id) + '">&times;</button></div></div>' + secHtml + '</div>';
      }).join('') + '</div></div>';

      wrap.querySelectorAll('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { navigator.clipboard && navigator.clipboard.writeText(b.getAttribute('data-copy')); toast('Copied.'); }); });
      wrap.querySelectorAll('[data-rev]').forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-rev'); revealedPwdIds[k] = !revealedPwdIds[k]; renderBoxLayout(wrap, wb, sh); }); });
      wrap.querySelectorAll('[data-add-cred]').forEach(function (b) { b.addEventListener('click', function () { var p = b.getAttribute('data-add-cred').split('|'); openAddCredEntryModal(wb, sh, p[0], p[1]); }); });
      wrap.querySelectorAll('[data-edit-cred]').forEach(function (b) { b.addEventListener('click', function () { var p = b.getAttribute('data-edit-cred').split('|'); openAddCredEntryModal(wb, sh, p[0], p[1], p[2]); }); });
      wrap.querySelectorAll('[data-del-cred]').forEach(function (b) { b.addEventListener('click', function () {
        var p = b.getAttribute('data-del-cred').split('|');
        var bx = (sh.boxes || []).find(function (x) { return x.id === p[0]; });
        var sc = bx && (bx.sections || []).find(function (x) { return x.id === p[1]; });
        if (sc) { sc.items = (sc.items || []).filter(function (i) { return i.id !== p[2]; }); delete sh.gridRows; delete sh.merges; saveWorkbook(wb); }
      }); });
      wrap.querySelectorAll('[data-add-plat]').forEach(function (b) { b.addEventListener('click', function () { openAddPlatformModal(wb, sh, b.getAttribute('data-add-plat')); }); });
      wrap.querySelectorAll('[data-del-box]').forEach(function (b) { b.addEventListener('click', function () {
        sh.boxes = (sh.boxes || []).filter(function (x) { return x.id !== b.getAttribute('data-del-box'); }); delete sh.gridRows; delete sh.merges; saveWorkbook(wb);
      }); });
      return;
    }

    // Sectioned Box View
    var sections = sh.sections || [];
    wrap.innerHTML = '<div class="gs-box-view-pad"><div class="datas-sections-stack">' + sections.map(function (sec) {
      var bg = sec.color || '#0D4DA1';
      var fg = isContrastLight(bg) ? '#111827' : '#FFFFFF';
      var tablesHtml = (sec.tables || []).map(function (tbl) {
        return '<div class="datas-subtable-wrap">' +
          '<div class="datas-subtable-head"><span class="datas-subtable-title">' + esc(tbl.title) + '</span><button type="button" class="datas-mini-act" data-add-sr="' + esc(sec.id + '|' + tbl.id) + '">+ Add Row</button></div>' +
          '<div style="overflow-x:auto;"><table class="datas-clean-tbl"><thead><tr>' + (tbl.headers || []).map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
            ((tbl.rows || []).length === 0 ? '<tr><td colspan="' + (tbl.headers || []).length + '" style="text-align:center; color:var(--text-3);">No rows</td></tr>' :
              (tbl.rows || []).map(function (r) { return '<tr>' + (tbl.headers || []).map(function (_, i) { return '<td>' + esc(normalizeCell(r[i]).v) + '</td>'; }).join('') + '</tr>'; }).join('')) +
          '</tbody></table></div></div>';
      }).join('');
      return '<div class="datas-section-box"><div class="datas-box-banner" style="background:' + esc(bg) + '; color:' + fg + ';"><span>' + esc(sec.title) + '</span></div>' + tablesHtml + '</div>';
    }).join('') + '</div></div>';
    wrap.querySelectorAll('[data-add-sr]').forEach(function (b) { b.addEventListener('click', function () { var p = b.getAttribute('data-add-sr').split('|'); openAddSectionRowModal(wb, sh, p[0], p[1]); }); });
  }

  function renderBottomTabs(wb) {
    var listEl = document.getElementById('gs-tabs-list');
    if (!listEl || !wb) return;
    listEl.innerHTML = (wb.sheets || []).map(function (sh, idx) {
      return '<button type="button" class="gs-sheet-tab' + (idx === activeSheetIdx ? ' active' : '') + '" data-tab-idx="' + idx + '">' + esc(sh.name || ('Sheet' + (idx + 1))) + '</button>';
    }).join('');
    listEl.querySelectorAll('.gs-sheet-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeSheetIdx = parseInt(btn.getAttribute('data-tab-idx'), 10);
        selStart = { r: 0, c: 0 }; selEnd = { r: 0, c: 0 };
        renderCurrentView();
      });
      btn.addEventListener('dblclick', function () {
        var idx = parseInt(btn.getAttribute('data-tab-idx'), 10);
        var sh = wb.sheets[idx];
        var next = prompt('Rename sheet tab:', sh.name || 'Sheet1');
        if (next && next.trim()) { sh.name = next.trim(); saveWorkbook(wb); }
      });
    });
  }

  function renderCurrentView() {
    var homeEl = document.getElementById('datas-home-view');
    var edEl = document.getElementById('datas-editor-view');
    var wb = getActiveWorkbook();

    if (!wb) {
      if (homeEl) homeEl.style.display = 'grid';
      if (edEl) edEl.style.display = 'none';
      renderGreeting();
      renderFileTable();
      return;
    }

    if (homeEl) homeEl.style.display = 'none';
    if (edEl) edEl.style.display = 'flex';
    var sh = getActiveSheet(wb);
    renderEditorHeader(wb);
    renderGoogleSheetCanvas(wb, sh);
    renderBottomTabs(wb);
  }

  /* ── Guided Creation & Box Modals ── */
  function openNewWorkbookModal(presetMode) {
    var modeDef = presetMode || 'grid';
    var isDefaultTpl = modeDef === 'default_template';
    var catDef = modeDef === 'credentials' ? 'Credentials' : (modeDef === 'sectioned' ? 'Sales' : ((modeDef === 'leads' || isDefaultTpl) ? 'Leads' : 'Custom'));
    var realMode = (modeDef === 'leads' || isDefaultTpl) ? 'grid' : modeDef;
    var defaultCols = isDefaultTpl
      ? "Business Name, Email, Phone Number, Owner's Number, Category, Location, Website Opportunity, Status, Done by"
      : (modeDef === 'leads'
        ? 'Name / Company, Email, Phone, Category, Location, Status, Notes'
        : 'Title, Owner / Client, Details, Status, Date');

    var body = '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
      '<div style="grid-column:1/-1;"><label class="modal-lbl">File / Sheet Name *</label><input id="nw-title" class="modal-table-input" style="padding:8px 12px;" placeholder="e.g. Client Credentials 2027, UAE Leads..." /></div>' +
      '<div><label class="modal-lbl">Department</label><select id="nw-dept" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(DEPTS, 'Sales & CRM') + '</select></div>' +
      '<div><label class="modal-lbl">Category</label><select id="nw-cat" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(CATS, catDef) + '</select></div>' +
      '<div style="grid-column:1/-1;"><label class="modal-lbl">Sheet Type</label><select id="nw-mode" class="modal-table-input" style="padding:8px 12px;">' +
        '<option value="grid"' + (realMode === 'grid' ? ' selected' : '') + '>Google Sheets Grid (Rows &amp; Columns)</option>' +
        '<option value="credentials"' + (realMode === 'credentials' ? ' selected' : '') + '>Credentials Vault (Client Boxes + Masked Passwords)</option>' +
        '<option value="sectioned"' + (realMode === 'sectioned' ? ' selected' : '') + '>Categorized Boxes (Targets + Audience Tables)</option>' +
      '</select></div>' +
      '<div style="grid-column:1/-1;"><label class="modal-lbl">Columns (comma-separated, for Grid)</label><input id="nw-cols" class="modal-table-input" style="padding:8px 12px;" value="' + esc(defaultCols) + '" /></div>' +
      '<div style="grid-column:1/-1; display:flex; align-items:center; gap:8px;">' +
        '<input type="checkbox" id="nw-sensitive"' + (realMode === 'credentials' ? ' checked' : '') + ' /><label for="nw-sensitive" style="font-size:13px; font-weight:600;">Restrict to Admin / Co-Founders</label>' +
      '</div></div>';

    window.VerdeModal.confirm({
      title: isDefaultTpl ? 'Create Sheet from Default Template' : 'Create New Sheet',
      body: body,
      confirmText: 'Create & Open',
      onConfirm: function () {
        var title = document.getElementById('nw-title').value.trim();
        if (!title) { toast('File name is required.', 'error'); return false; }
        var m = document.getElementById('nw-mode').value;
        var dept = document.getElementById('nw-dept').value;
        var cat = document.getElementById('nw-cat').value;
        var isSens = !!document.getElementById('nw-sensitive').checked || m === 'credentials';
        var headers = document.getElementById('nw-cols').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        if (headers.length === 0) headers = ['Column 1', 'Column 2', 'Column 3'];

        var sh = { id: genId('SH'), name: isDefaultTpl ? 'No Website Leads' : 'Sheet1' };
        if (m === 'credentials') sh.boxes = [];
        else if (m === 'sectioned') sh.sections = [];
        else { sh.headers = headers; sh.rows = []; }

        var sheetsList = [sh];
        if (isDefaultTpl && m === 'grid') {
          sheetsList.push({ id: genId('SH'), name: 'Notes', headers: ['Note', 'Details', 'Date'], rows: [] });
        }

        var u = getUser();
        var wb = {
          id: genId('WB'),
          title: title,
          department: dept,
          category: cat,
          folderPath: 'Verde Labs » ' + dept + ' » ' + cat,
          sheetMode: m,
          isSensitive: isSens,
          pinHash: '',
          allowedRoles: isSens ? ['SuperAdmin', 'Admin', 'CEO', 'Co-Founder', 'Managing Director'] : ['*'],
          sheets: sheetsList,
          createdBy: u.name || 'User',
          createdAt: new Date().toISOString()
        };
        saveWorkbook(wb, true);
        openWorkbook(wb.id, 0);
        toast('Opened "' + wb.title + '"!');
      }
    });
  }

  function openAddCredBoxModal(wb, sh) {
    var body = '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
      '<div style="grid-column:1/-1;"><label class="modal-lbl">Client / Brand Box Name *</label><input id="cb-title" class="modal-table-input" style="padding:8px 12px;" placeholder="e.g. ACME CORP" /></div>' +
      '<div><label class="modal-lbl">Header Color</label><select id="cb-color" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(COLOR_PRESETS, '#2F5597', true) + '</select></div>' +
      '<div><label class="modal-lbl">Font Family</label><select id="cb-font" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(FONTS, 'Inter, sans-serif', true) + '</select></div>' +
      '<div style="grid-column:1/-1;"><label class="modal-lbl">Platforms (comma-separated)</label><input id="cb-plats" class="modal-table-input" style="padding:8px 12px;" value="GMAIL, DOMAIN, INSTAGRAM" /></div>' +
      '</div>';

    window.VerdeModal.confirm({
      title: 'Add Client Box',
      body: body,
      confirmText: 'Add Box',
      onConfirm: function () {
        var t = document.getElementById('cb-title').value.trim();
        if (!t) { toast('Name required.', 'error'); return false; }
        var plats = document.getElementById('cb-plats').value.split(',').map(function (s) { return s.trim().toUpperCase(); }).filter(Boolean);
        if (!Array.isArray(sh.boxes)) sh.boxes = [];
        sh.boxes.push({
          id: genId('BOX'), title: t, color: document.getElementById('cb-color').value,
          fontFamily: document.getElementById('cb-font').value, fontSize: '14px',
          sections: plats.map(function (p) { return { id: genId('SEC'), name: p, color: '#BDD7EE', items: [] }; })
        });
        delete sh.gridRows;
        delete sh.merges;
        saveWorkbook(wb);
      }
    });
  }

  function openAddPlatformModal(wb, sh, presetBoxId) {
    var boxes = sh.boxes || [];
    if (boxes.length === 0) { openAddCredBoxModal(wb, sh); return; }
    var boxOpts = boxes.map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === presetBoxId ? ' selected' : '') + '>' + esc(b.title) + '</option>'; }).join('');
    var body = '<div style="display:grid; gap:12px;">' +
      '<div><label class="modal-lbl">Client Box</label><select id="pl-box" class="modal-table-input" style="padding:8px 12px;">' + boxOpts + '</select></div>' +
      '<div><label class="modal-lbl">Platform Title *</label><input id="pl-name" class="modal-table-input" style="padding:8px 12px;" placeholder="e.g. HOSTING, GITHUB, FACEBOOK" /></div>' +
      '<div><label class="modal-lbl">Banner Color</label><select id="pl-color" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(COLOR_PRESETS, '#BDD7EE', true) + '</select></div></div>';

    window.VerdeModal.confirm({
      title: 'Add Platform Section',
      body: body,
      confirmText: 'Add Platform',
      onConfirm: function () {
        var box = boxes.find(function (b) { return b.id === document.getElementById('pl-box').value; });
        var name = document.getElementById('pl-name').value.trim().toUpperCase();
        if (!box || !name) { toast('Platform name required.', 'error'); return false; }
        box.sections.push({ id: genId('SEC'), name: name, color: document.getElementById('pl-color').value, items: [] });
        delete sh.gridRows;
        delete sh.merges;
        saveWorkbook(wb);
      }
    });
  }

  function openAddCredEntryModal(wb, sh, presetBoxId, presetSecId, editItemId) {
    var boxes = sh.boxes || [];
    if (boxes.length === 0) { openAddCredBoxModal(wb, sh); return; }
    var flatSecs = [];
    boxes.forEach(function (b) { (b.sections || []).forEach(function (s) { flatSecs.push({ val: b.id + '|' + s.id, label: b.title + ' > ' + s.name }); }); });
    if (flatSecs.length === 0) { openAddPlatformModal(wb, sh, boxes[0].id); return; }

    var targetBox = boxes.find(function (b) { return b.id === presetBoxId; }) || boxes[0];
    var targetSec = (targetBox.sections || []).find(function (s) { return s.id === presetSecId; }) || (targetBox.sections || [])[0];
    var editItem = (editItemId && targetSec) ? (targetSec.items || []).find(function (x) { return x.id === editItemId; }) : null;
    var curVal = (targetBox && targetSec) ? (targetBox.id + '|' + targetSec.id) : flatSecs[0].val;

    var body = '<div style="display:grid; gap:12px;">' +
      '<div><label class="modal-lbl">Box &gt; Platform</label><select id="ce-loc" class="modal-table-input" style="padding:8px 12px;"' + (editItem ? ' disabled' : '') + '>' +
        flatSecs.map(function (o) { return '<option value="' + esc(o.val) + '"' + (o.val === curVal ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('') +
      '</select></div>' +
      '<div><label class="modal-lbl">Account ID / Email / Domain *</label><input id="ce-id" class="modal-table-input" style="padding:8px 12px;" value="' + esc(editItem ? editItem.accountId : '') + '" /></div>' +
      '<div><label class="modal-lbl">Password</label><input id="ce-pwd" class="modal-table-input" style="padding:8px 12px;" value="' + esc(editItem ? editItem.password : '') + '" /></div>' +
      '<div><label class="modal-lbl">URL / Note</label><input id="ce-url" class="modal-table-input" style="padding:8px 12px;" value="' + esc(editItem ? (editItem.url || editItem.note || '') : '') + '" /></div>' +
      '</div>';

    window.VerdeModal.confirm({
      title: editItem ? 'Edit Credential' : 'Add Credential Login',
      body: body,
      confirmText: editItem ? 'Save' : 'Add Login',
      onConfirm: function () {
        var accId = document.getElementById('ce-id').value.trim();
        var pwd = document.getElementById('ce-pwd').value.trim();
        var url = document.getElementById('ce-url').value.trim();
        if (!accId && !pwd) { toast('ID or password required.', 'error'); return false; }
        if (editItem) {
          editItem.accountId = accId; editItem.password = pwd; editItem.url = url;
        } else {
          var p = document.getElementById('ce-loc').value.split('|');
          var b = boxes.find(function (x) { return x.id === p[0]; });
          var s = b && (b.sections || []).find(function (x) { return x.id === p[1]; });
          if (s) s.items.push({ id: genId('CR'), accountId: accId, password: pwd, url: url, note: '' });
        }
        delete sh.gridRows;
        delete sh.merges;
        saveWorkbook(wb);
      }
    });
  }

  function openAddSectionBoxModal(wb, sh) {
    var body = '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
      '<div style="grid-column:1/-1;"><label class="modal-lbl">Category / Headline Title *</label><input id="sb-title" class="modal-table-input" style="padding:8px 12px;" placeholder="e.g. Marble, Resorts, Clinics..." /></div>' +
      '<div><label class="modal-lbl">Header Color</label><select id="sb-color" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(COLOR_PRESETS, '#0D4DA1', true) + '</select></div>' +
      '<div><label class="modal-lbl">Font</label><select id="sb-font" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(FONTS, 'Inter, sans-serif', true) + '</select></div>' +
      '</div>';
    window.VerdeModal.confirm({
      title: 'Add Category Box',
      body: body,
      confirmText: 'Add Category',
      onConfirm: function () {
        var title = document.getElementById('sb-title').value.trim();
        if (!title) { toast('Title required.', 'error'); return false; }
        if (!Array.isArray(sh.sections)) sh.sections = [];
        sh.sections.push({
          id: genId('SEC'), title: title, color: document.getElementById('sb-color').value,
          fontFamily: document.getElementById('sb-font').value, fontSize: '14px',
          tables: [
            { id: genId('TBL'), title: 'Reference / Competitors', headers: ['SI.NO', 'NAME', 'PLACE'], rows: [] },
            { id: genId('TBL'), title: 'Target Audience', headers: ['SI NO', 'NAME', 'PHONE', 'LOCATION', 'WEAKNESS', 'OPPORTUNITY', 'WIN / LOSS'], rows: [] }
          ]
        });
        delete sh.gridRows;
        delete sh.merges;
        saveWorkbook(wb);
      }
    });
  }

  function openAddSectionRowModal(wb, sh, presetSecId, presetTblId) {
    var sections = sh.sections || [];
    if (sections.length === 0) { openAddSectionBoxModal(wb, sh); return; }
    var flat = [];
    sections.forEach(function (sec) { (sec.tables || []).forEach(function (tbl) { flat.push({ val: sec.id + '|' + tbl.id, label: sec.title + ' > ' + tbl.title, tbl: tbl }); }); });
    var cur = (presetSecId && presetTblId) ? (presetSecId + '|' + presetTblId) : flat[0].val;
    var activeOpt = flat.find(function (f) { return f.val === cur; }) || flat[0];

    window.VerdeModal.confirm({
      title: 'Add Row Data',
      body: '<div style="display:grid; gap:12px;">' +
        '<div><label class="modal-lbl">Category &gt; Table</label><select id="sr-pick" class="modal-table-input" style="padding:8px 12px;">' +
          flat.map(function (f) { return '<option value="' + esc(f.val) + '"' + (f.val === activeOpt.val ? ' selected' : '') + '>' + esc(f.label) + '</option>'; }).join('') +
        '</select></div><div id="sr-fields"></div></div>',
      confirmText: 'Add Row',
      onConfirm: function () {
        var ch = flat.find(function (f) { return f.val === document.getElementById('sr-pick').value; });
        if (!ch) return;
        var row = [];
        document.querySelectorAll('#sr-fields [data-ci]').forEach(function (el) { row.push(el.value.trim()); });
        ch.tbl.rows.push(row);
        delete sh.gridRows;
        delete sh.merges;
        saveWorkbook(wb);
      }
    });
    function draw(tbl) {
      var wrap = document.getElementById('sr-fields');
      if (wrap) wrap.innerHTML = (tbl.headers || []).map(function (h, i) {
        return '<div style="margin-bottom:8px;"><label class="modal-lbl">' + esc(h) + '</label><input data-ci="' + i + '" class="modal-table-input" style="padding:7px 10px;" /></div>';
      }).join('');
    }
    setTimeout(function () {
      draw(activeOpt.tbl);
      var pk = document.getElementById('sr-pick');
      if (pk) pk.addEventListener('change', function () { var ch = flat.find(function (f) { return f.val === pk.value; }); if (ch) draw(ch.tbl); });
    }, 30);
  }

  function openAddGridBoxHeaderModal(wb, sh) {
    var body = '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
      '<div style="grid-column:1/-1;"><label class="modal-lbl">Box Headline Title *</label><input id="gb-title" class="modal-table-input" style="padding:8px 12px;" placeholder="e.g. Q4 CLIENT CREDENTIALS / DUBAI BATCH 2" /></div>' +
      '<div><label class="modal-lbl">Fill Color</label><select id="gb-color" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(COLOR_PRESETS, '#1F3864', true) + '</select></div>' +
      '<div><label class="modal-lbl">Font</label><select id="gb-font" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(FONTS, 'Inter, sans-serif', true) + '</select></div>' +
      '<div><label class="modal-lbl">Merge Columns Count</label><input id="gb-cols" type="number" min="1" max="20" class="modal-table-input" style="padding:8px 12px;" value="6" /></div>' +
      '</div>';

    window.VerdeModal.confirm({
      title: 'Insert Merged Box Header',
      body: body,
      confirmText: 'Insert Box',
      onConfirm: function () {
        var title = document.getElementById('gb-title').value.trim();
        if (!title) { toast('Title required.', 'error'); return false; }
        var bg = document.getElementById('gb-color').value;
        var fg = isContrastLight(bg) ? '#111827' : '#FFFFFF';
        var ff = document.getElementById('gb-font').value;
        var spanCols = Math.max(1, parseInt(document.getElementById('gb-cols').value, 10) || 6);

        var mat = buildSheetMatrix(wb, sh);
        pushUndoState(wb);
        var target = ensureGridMaterialized(wb, sh, mat);
        var rIdx = selStart.r;
        var dataIdx = wb.sheetMode === 'grid' ? Math.max(0, rIdx - target.colOffset) : rIdx;
        var newRow = [];
        for (var i = 0; i < spanCols; i++) {
          newRow.push({ v: i === 0 ? title : '', bg: bg, color: fg, bold: true, align: 'center', fontFamily: ff, fontSize: '14px', border: 'box' });
        }
        target.rows.splice(dataIdx, 0, newRow);
        var actualRow = wb.sheetMode === 'grid' ? (dataIdx + target.colOffset) : dataIdx;
        target.merges.push({ r1: actualRow, c1: 0, r2: actualRow, c2: spanCols - 1 });
        saveWorkbook(wb);
      }
    });
  }

  function openAddGridRowModal(wb, sh) {
    var headers = sh.headers || ['Col 1', 'Col 2', 'Col 3'];
    var body = '<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">' +
      headers.map(function (h, i) {
        return '<div><label class="modal-lbl">' + esc(h) + '</label><input data-gr-col="' + i + '" class="modal-table-input" style="padding:7px 10px;" /></div>';
      }).join('') + '</div>';
    window.VerdeModal.confirm({
      title: 'Add Data Row',
      body: body,
      confirmText: 'Add Row',
      onConfirm: function () {
        var row = [];
        var firstDup = null;
        var firstDupVal = '';
        document.querySelectorAll('[data-gr-col]').forEach(function (inp, idx) {
          var v = inp.value.trim();
          var cellObj = /^https?:\/\/\S+$/i.test(v) ? { v: v, link: v } : { v: v };
          var dup = findCrossSheetDuplicate(v, wb, sh, (sh.rows ? sh.rows.length : 0) + 1, idx);
          if (dup) {
            cellObj.dupWarn = 'Already exists in "' + dup.wbTitle + '" (' + dup.sheetName + ', Row ' + dup.rowNum + ' — ' + dup.byUser + ')';
            if (!firstDup) { firstDup = dup; firstDupVal = v; }
          }
          row.push(cellObj);
        });
        if (!Array.isArray(sh.rows)) sh.rows = [];
        sh.rows.push(row);
        saveWorkbook(wb);
        if (firstDup) warnDuplicateMatch(firstDupVal, firstDup);
      }
    });
  }

  function openPinModal(wb) {
    if (!canAccessWorkbook(wb)) return;
    var hasPin = !!wb.pinHash;
    window.VerdeModal.confirm({
      title: 'Vault PIN Security',
      body: '<div style="display:grid; gap:12px;">' +
        '<div><label class="modal-lbl">PIN (4+ characters)</label><input id="vp-pin1" type="password" class="modal-table-input" style="padding:8px 12px;" /></div>' +
        '<div><label class="modal-lbl">Confirm PIN</label><input id="vp-pin2" type="password" class="modal-table-input" style="padding:8px 12px;" /></div>' +
        (hasPin ? '<div style="display:flex; gap:8px;"><button type="button" id="vp-lock-now" class="btn btn-secondary btn-sm">Lock Now</button><button type="button" id="vp-remove" class="btn btn-ghost btn-sm" style="color:var(--danger); border:1px solid var(--border);">Remove PIN</button></div>' : '') +
        '</div>',
      confirmText: 'Save PIN',
      onConfirm: function () {
        var p1 = document.getElementById('vp-pin1').value;
        var p2 = document.getElementById('vp-pin2').value;
        if (!p1 || p1.length < 4 || p1 !== p2) { toast('PINs must match and be 4+ characters.', 'error'); return false; }
        wb.pinHash = simpleHash(p1);
        try { sessionStorage.setItem('verde_datas_unlock_' + wb.id, wb.pinHash); } catch (e) { }
        saveWorkbook(wb);
        toast('Vault PIN saved!');
      }
    });
    setTimeout(function () {
      var l = document.getElementById('vp-lock-now');
      var r = document.getElementById('vp-remove');
      if (l) l.addEventListener('click', function () {
        try { sessionStorage.removeItem('verde_datas_unlock_' + wb.id); } catch (e) { }
        document.querySelector('.modal-close-btn') && document.querySelector('.modal-close-btn').click();
        renderCurrentView();
      });
      if (r) r.addEventListener('click', function () {
        wb.pinHash = '';
        saveWorkbook(wb);
        document.querySelector('.modal-close-btn') && document.querySelector('.modal-close-btn').click();
        toast('PIN removed.');
      });
    }, 30);
  }

  function deleteWorkbook(wb) {
    if (!wb) return;
    window.VerdeModal.delete('Delete Sheet', 'Permanently delete <strong>' + esc(wb.title) + '</strong>?', function () {
      var delIds = readTombstones();
      if (delIds.indexOf(wb.id) === -1) delIds.push(wb.id);
      try { localStorage.setItem(TOMBSTONE_KEY, JSON.stringify(delIds.slice(-500))); } catch (e) { }
      workbooks = workbooks.filter(function (w) { return w.id !== wb.id; });
      persistWorkbooksLocally(workbooks);
      if (typeof window.verdeDeleteRecord === 'function') window.verdeDeleteRecord('data_workbooks', wb.id, STORAGE_KEY);
      if (activeWbId === wb.id) activeWbId = null;
      renderCurrentView();
      toast('Deleted "' + wb.title + '".');
    });
  }

  /* ── Excel / CSV Import & Export ── */
  function parseCsvText(text) {
    var rows = [], row = [], cur = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQ = false;
        else cur += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(cur); cur = ''; }
        else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
        else if (ch !== '\r') cur += ch;
      }
    }
    if (cur.length || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (v) { return String(v).trim() !== ''; }); });
  }

  function handleImportFile(file) {
    if (!file) return;
    var baseTitle = file.name.replace(/\.(xlsx|xls|csv)$/i, '');
    var isCsv = /\.csv$/i.test(file.name);
    var reader = new FileReader();

    reader.onload = function (ev) {
      var importedSheets = [];
      try {
        if (isCsv || !window.XLSX) {
          if (!isCsv && !window.XLSX) { toast('Excel library still loading — retry in 1 second.', 'error'); return; }
          var parsedRows = parseCsvText(String(ev.target.result || ''));
          var hdrs = parsedRows[0] || ['Col 1'];
          importedSheets.push({
            id: genId('SH'), name: 'Sheet1', headers: hdrs,
            rows: parsedRows.slice(1).map(function (r) { return hdrs.map(function (_, ci) { return { v: r[ci] || '' }; }); })
          });
        } else {
          var wbXls = window.XLSX.read(new Uint8Array(ev.target.result), { type: 'array', cellStyles: true });
          wbXls.SheetNames.forEach(function (sName) {
            var ws = wbXls.Sheets[sName];
            var aoa = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
            while (aoa.length > 0 && aoa[aoa.length - 1].every(function (v) { return String(v).trim() === ''; })) aoa.pop();
            var merges = (ws['!merges'] || []).map(function (m) {
              return { r1: m.s.r, c1: m.s.c, r2: m.e.r, c2: m.e.c };
            });
            var maxCols = aoa.reduce(function (m, r) { return Math.max(m, r.length); }, 1);
            var headers = [];
            for (var c = 0; c < maxCols; c++) headers.push(String((aoa[0] || [])[c] || colLetter(c)));
            var dataRows = aoa.slice(1).map(function (r, ri) {
              var out = [];
              for (var c = 0; c < maxCols; c++) {
                var addr = colLetter(c) + String(ri + 2);
                var xCell = ws[addr];
                var obj = { v: String(r[c] == null ? '' : r[c]) };
                if (obj.v.trim() !== '' && xCell && xCell.l && xCell.l.Target && !/^rewritten:\/\//i.test(xCell.l.Target)) {
                  obj.link = xCell.l.Target;
                }
                if (xCell && xCell.c && xCell.c[0] && xCell.c[0].t) obj.comment = xCell.c[0].t;
                out.push(obj);
              }
              return out;
            });
            importedSheets.push({ id: genId('SH'), name: sName, headers: headers, rows: dataRows, merges: merges });
          });
        }
      } catch (err) {
        toast('Could not read file: ' + err.message, 'error');
        return;
      }

      // Skip any leading completely-empty rows before reading headers
      importedSheets.forEach(function (isSh) {
        if (!isSh.headers || !isSh.rows) return;
        while (isSh.headers.every(function (h) { return String(h || '').trim() === '' || /^Col \d+$/i.test(String(h)) || /^[A-Z]{1,2}$/.test(String(h)); }) && isSh.rows.length > 0) {
          var nextRow = isSh.rows.shift();
          isSh.headers = (nextRow || []).map(function (c, ci) { return String(normalizeCell(c).v || colLetter(ci)); });
        }
      });

      var isStrictNameCol = function (headersArr, colIdx) {
        var hdr = String((headersArr || [])[colIdx] || '').trim();
        if (!hdr || /^Col \d+$/i.test(hdr) || /^[A-Z]{1,2}$/.test(hdr)) return colIdx === 0;
        return /^(name|business name|business|company|company name|client|client name|lead|lead name|store|store name|shop name|firm|title)$/i.test(hdr);
      };

      var IGNORED_DUP_VALS = {
        'not available': 1, 'n/a': 1, 'na': 1, 'none': 1, 'nil': 1, 'null': 1,
        'unknown': 1, 'no email': 1, 'no website': 1, '-': 1, '--': 1
      };

      var existingIdx = (function () {
        var names = {};
        var emails = {};
        var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
        for (var wi = 0; wi < workbooks.length; wi++) {
          var w = workbooks[wi];
          if (!w || w.isDeleted) continue;
          if (w.isSensitive && !isWorkbookUnlocked(w)) continue;
          var wSheets = w.sheets || [];
          for (var si = 0; si < wSheets.length; si++) {
            var sh = wSheets[si];
            var mat = buildSheetMatrix(w, sh);
            var rows = mat.rows || [];
            var hdrs = (rows[0] || []).map(function (c) { return normalizeCell(c).v; });
            for (var r = 1; r < rows.length; r++) {
              var rw = rows[r] || [];
              for (var c = 0; c < rw.length; c++) {
                var val = String(normalizeCell(rw[c]).v || '').trim().toLowerCase().replace(/\s+/g, ' ');
                if (!val || IGNORED_DUP_VALS[val]) continue;
                if (emailRe.test(val)) {
                  if (!emails[val]) emails[val] = { wbTitle: w.title || 'Sheet', sheetName: sh.name || 'Sheet1', rowNum: r + 1 };
                } else if (isStrictNameCol(hdrs, c) && val.length >= 3 && !val.startsWith('=') && !/^\d+([.,]\d+)?$/.test(val) && !DUP_IGNORE_WORDS[val]) {
                  if (!names[val]) names[val] = { wbTitle: w.title || 'Sheet', sheetName: sh.name || 'Sheet1', rowNum: r + 1 };
                }
              }
            }
          }
        }
        return { names: names, emails: emails };
      })();

      function deduplicateImportedSheets(rawSheets, skipCrossSheet, skipIntraFile) {
        var seenNames = {};
        var seenEmails = {};
        var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/i;
        var intraCount = 0;
        var crossCount = 0;
        var keptCount = 0;
        var samples = [];
        var cleanSheets = rawSheets.map(function (isSh) {
          var hdrs = isSh.headers || [];
          var cleanRows = [];
          (isSh.rows || []).forEach(function (rw) {
            var hasContent = (rw || []).some(function (cell) { return String(normalizeCell(cell).v || '').trim() !== ''; });
            if (!hasContent) return;
            var rowName = '';
            var rowEmail = '';
            for (var c = 0; c < (rw || []).length; c++) {
              var rawV = String(normalizeCell(rw[c]).v || '').trim();
              if (!rawV) continue;
              var normV = rawV.toLowerCase().replace(/\s+/g, ' ');
              if (IGNORED_DUP_VALS[normV]) continue;
              if (!rowEmail && emailRe.test(normV)) {
                rowEmail = normV;
              } else if (!rowName && isStrictNameCol(hdrs, c) && normV.length >= 3 && !normV.startsWith('=') && !/^\d+([.,]\d+)?$/.test(normV) && !DUP_IGNORE_WORDS[normV]) {
                rowName = normV;
              }
            }
            var dupReason = null;
            var isCross = false;
            if (skipCrossSheet && rowEmail && existingIdx.emails[rowEmail]) {
              dupReason = existingIdx.emails[rowEmail].wbTitle;
              isCross = true;
            } else if (skipCrossSheet && rowName && existingIdx.names[rowName]) {
              dupReason = existingIdx.names[rowName].wbTitle;
              isCross = true;
            } else if (skipIntraFile && rowEmail && seenEmails[rowEmail]) {
              dupReason = 'duplicate in file';
            } else if (skipIntraFile && rowName && seenNames[rowName]) {
              dupReason = 'duplicate in file';
            }
            if (dupReason) {
              if (isCross) crossCount++;
              else intraCount++;
              if (samples.length < 3) {
                var label = rowName || rowEmail;
                samples.push(label + ' (' + dupReason + ')');
              }
              return;
            }
            if (rowName) seenNames[rowName] = true;
            if (rowEmail) seenEmails[rowEmail] = true;
            var clonedRow = (rw || []).map(function (cell) {
              var copy = Object.assign({}, normalizeCell(cell));
              delete copy.dupWarn;
              return copy;
            });
            cleanRows.push(clonedRow);
            keptCount++;
          });
          return Object.assign({}, isSh, { rows: cleanRows });
        });
        return {
          sheets: cleanSheets,
          removedCount: intraCount + crossCount,
          intraCount: intraCount,
          crossCount: crossCount,
          keptCount: keptCount,
          samples: samples
        };
      }

      var dedupPreview = deduplicateImportedSheets(importedSheets, true, true);
      var existingWorkbooks = workbooks.filter(function (w) {
        return w && !w.isDeleted && (!w.isSensitive || isWorkbookUnlocked(w));
      });
      var existingWbOpts = '<option value="">Create as New Sheet (Default)</option>' +
        existingWorkbooks.map(function (w) {
          return '<option value="' + esc(w.id) + '">Existing: ' + esc(w.title || 'Untitled') + ' (' + (w.sheets ? w.sheets.length : 0) + ' tab' + ((w.sheets && w.sheets.length === 1) ? '' : 's') + ')</option>';
        }).join('');

      var defaultSrcIdx = 0;
      var maxSrcRows = -1;
      importedSheets.forEach(function (s, idx) {
        var len = (s.rows || []).length;
        if (len > maxSrcRows) { maxSrcRows = len; defaultSrcIdx = idx; }
      });
      var srcTabOpts = '<option value="__all__">All tabs (' + importedSheets.length + ')</option>' +
        importedSheets.map(function (s, idx) {
          return '<option value="' + idx + '"' + (idx === defaultSrcIdx ? ' selected' : '') + '>' + esc(s.name) + ' (' + (s.rows ? s.rows.length : 0) + ' rows)</option>';
        }).join('');

      function resolveHeaderGroup(hdr) {
        var h = String(hdr || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
        if (!h) return '';
        if (/^(name|business name|company|company name|client|client name|lead|lead name|store|store name|title)$/.test(h)) return 'name';
        if (/^(email|e mail|email address|mail|contact email|work email)$/.test(h)) return 'email';
        if (/^(owner'?s? number|owner phone|direct phone|owner mobile)$/.test(h)) return 'owner_phone';
        if (/^(phone|phone number|mobile|mobile number|tel|telephone|contact|contact number|whatsapp|whatsapp number)$/.test(h)) return 'phone';
        if (/^(category|niche|industry|business type|sector)$/.test(h)) return 'category';
        if (/^(location|city|address|area|region|state|country|place)$/.test(h)) return 'location';
        if (/^(website|website opportunity|website opport\.{0,3}|url|site|web|domain)$/.test(h)) return 'website';
        if (/^(status|stage|lead status)$/.test(h)) return 'status';
        if (/^(done by|assigned|assigned to|salesperson|owner)$/.test(h)) return 'done_by';
        if (/^(notes|note|remarks|comment|comments|description)$/.test(h)) return 'notes';
        return h;
      }

      function mapImportToTargetHeaders(impHeaders, targetHeaders) {
        var map = {};
        var usedTargets = {};
        (impHeaders || []).forEach(function (ih, iIdx) {
          var normIh = String(ih || '').trim().toLowerCase();
          var tIdx = (targetHeaders || []).findIndex(function (th, idx) {
            return !usedTargets[idx] && String(th || '').trim().toLowerCase() === normIh;
          });
          if (tIdx === -1) {
            var grp = resolveHeaderGroup(ih);
            if (grp) {
              tIdx = (targetHeaders || []).findIndex(function (th, idx) {
                return !usedTargets[idx] && resolveHeaderGroup(th) === grp;
              });
            }
          }
          if (tIdx >= 0) {
            map[iIdx] = tIdx;
            usedTargets[tIdx] = true;
          }
        });
        return map;
      }

      window.VerdeModal.confirm({
        title: 'Import into Datas',
        body: '<div style="display:grid; gap:12px;">' +
          '<div>' +
            '<label class="modal-lbl">Import data from this sheet into (Optional Existing Sheet)</label>' +
            '<select id="imp-target-wb" class="modal-table-input" style="padding:8px 12px;">' + existingWbOpts + '</select>' +
          '</div>' +
          '<div id="imp-new-fields" style="display:grid; gap:12px;">' +
            '<div><label class="modal-lbl">Sheet Name</label><input id="imp-title" class="modal-table-input" style="padding:8px 12px;" value="' + esc(baseTitle) + '" /></div>' +
            '<div><label class="modal-lbl">Department</label><select id="imp-dept" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(DEPTS, 'Sales & CRM') + '</select></div>' +
            '<div><label class="modal-lbl">Category</label><select id="imp-cat" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(CATS, 'Leads') + '</select></div>' +
          '</div>' +
          '<div id="imp-existing-fields" style="display:none; gap:12px;">' +
            (importedSheets.length > 1 ? '<div><label class="modal-lbl">Source Tab from Uploaded File</label><select id="imp-source-tab" class="modal-table-input" style="padding:8px 12px;">' + srcTabOpts + '</select></div>' : '') +
            '<div><label class="modal-lbl">Target Tab in Existing Sheet</label><select id="imp-target-tab" class="modal-table-input" style="padding:8px 12px;"></select></div>' +
            '<div id="imp-col-order-preview" style="font-size:11.5px; color:#1e40af; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:8px 10px;"></div>' +
          '</div>' +
          '<div style="font-size:12px; color:var(--text-3);">Detected <strong>' + importedSheets.length + '</strong> tab(s): ' + importedSheets.map(function (s) { return esc(s.name); }).join(', ') + '</div>' +
          (dedupPreview.removedCount > 0
            ? '<div style="padding:10px 12px; border-radius:8px; background:#fef3c7; border:1px solid #f59e0b; color:#92400e; font-size:12px; display:grid; gap:6px;">' +
                '<div><strong>Duplicate Check:</strong> ' + dedupPreview.removedCount + ' duplicate row(s) found (' + dedupPreview.crossCount + ' in existing sheets, ' + dedupPreview.intraCount + ' inside file — e.g. ' + esc(dedupPreview.samples.join(', ')) + ').</div>' +
                '<label style="display:flex; align-items:center; gap:7px; font-weight:700; cursor:pointer; color:#78350f;">' +
                  '<input type="checkbox" id="imp-remove-dups" checked /> Remove all duplicate values on import (' + dedupPreview.keptCount + ' unique row(s) will be imported)' +
                '</label>' +
              '</div>'
            : '<div style="padding:8px 10px; border-radius:8px; background:#ecfdf5; border:1px solid #10b981; color:#065f46; font-size:12px;"><strong>Clean File:</strong> No duplicate rows detected (' + dedupPreview.keptCount + ' unique row(s)).</div>') +
          '</div>',
        confirmText: 'Import & Open Sheet',
        onConfirm: function () {
          var u = getUser();
          var removeDupsEl = document.getElementById('imp-remove-dups');
          var shouldDedup = removeDupsEl ? removeDupsEl.checked : true;
          var sheetsToImport = shouldDedup ? dedupPreview.sheets : importedSheets;
          var removedTotal = shouldDedup ? dedupPreview.removedCount : 0;
          var targetWbId = document.getElementById('imp-target-wb') ? document.getElementById('imp-target-wb').value : '';

          if (targetWbId) {
            var targetTabVal = document.getElementById('imp-target-tab') ? document.getElementById('imp-target-tab').value : '0';
            var srcTabEl = document.getElementById('imp-source-tab');
            var srcTabVal = srcTabEl ? srcTabEl.value : (sheetsToImport.length > 1 ? String(defaultSrcIdx) : '__all__');
            var selectedImpSheets = (srcTabVal === '__all__')
              ? sheetsToImport
              : [sheetsToImport[parseInt(srcTabVal, 10) || 0]].filter(Boolean);
            var targetWb = workbooks.find(function (w) { return w && w.id === targetWbId; });
            if (!targetWb) { toast('Target sheet not found.', 'error'); return; }
            if (!Array.isArray(targetWb.sheets)) targetWb.sheets = [];

            var appendToTabInOrder = function (targetSh, impSh) {
              var impRows = impSh.rows || [];
              if (!impRows.length) return 0;
              if (targetWb.sheetMode !== 'grid' && Array.isArray(targetSh.gridRows)) {
                var gHdrs = (targetSh.gridRows[0] || []).map(function (c) { return normalizeCell(c).v; });
                var gMap = gHdrs.length ? mapImportToTargetHeaders(impSh.headers || [], gHdrs) : null;
                impRows.forEach(function (rw) {
                  if (!gMap || Object.keys(gMap).length === 0) {
                    targetSh.gridRows.push((rw || []).map(function (c) { return Object.assign({}, normalizeCell(c)); }));
                  } else {
                    var outRow = gHdrs.map(function () { return { v: '' }; });
                    (rw || []).forEach(function (cell, ci) {
                      if (gMap[ci] != null) outRow[gMap[ci]] = Object.assign({}, normalizeCell(cell));
                    });
                    targetSh.gridRows.push(outRow);
                  }
                });
                return impRows.length;
              }
              if (!Array.isArray(targetSh.headers)) targetSh.headers = [];
              if (!Array.isArray(targetSh.rows)) targetSh.rows = [];
              if (targetSh.headers.length === 0) {
                targetSh.headers = (impSh.headers || []).slice();
                impRows.forEach(function (rw) {
                  targetSh.rows.push((rw || []).map(function (c) { return Object.assign({}, normalizeCell(c)); }));
                });
                return impRows.length;
              }
              var colMap = mapImportToTargetHeaders(impSh.headers || [], targetSh.headers);
              var totalCols = targetSh.headers.length;
              impRows.forEach(function (rw) {
                var outRow = [];
                for (var k = 0; k < totalCols; k++) outRow.push({ v: '' });
                (rw || []).forEach(function (cell, ci) {
                  var destIdx = colMap[ci];
                  if (destIdx != null && destIdx >= 0 && destIdx < totalCols) {
                    outRow[destIdx] = Object.assign({}, normalizeCell(cell));
                  }
                });
                targetSh.rows.push(outRow);
              });
              return impRows.length;
            };

            var addedRows = 0;
            var openTabIdx = 0;
            if (targetTabVal === '__new_tab__') {
              selectedImpSheets.forEach(function (impSh) {
                targetWb.sheets.push(Object.assign({}, impSh, { id: genId('SH') }));
                addedRows += (impSh.rows || []).length;
                openTabIdx = targetWb.sheets.length - 1;
              });
            } else {
              var tIdx = parseInt(targetTabVal, 10) || 0;
              if (!targetWb.sheets[tIdx]) {
                targetWb.sheets.push({ id: genId('SH'), name: 'Sheet1', headers: [], rows: [], merges: [] });
                tIdx = targetWb.sheets.length - 1;
              }
              selectedImpSheets.forEach(function (impSh) {
                addedRows += appendToTabInOrder(targetWb.sheets[tIdx], impSh);
              });
              openTabIdx = tIdx;
            }

            targetWb.updatedAt = new Date().toISOString();
            targetWb.updatedBy = u.name || 'User';
            saveWorkbook(targetWb, true);
            openWorkbook(targetWb.id, openTabIdx);
            toast('Added ' + addedRows + ' row(s) to "' + targetWb.title + '"' + (removedTotal > 0 ? ' (' + removedTotal + ' duplicate(s) removed)' : '') + '!');
            return;
          }

          var dept = document.getElementById('imp-dept').value;
          var cat = document.getElementById('imp-cat').value;
          var isSens = cat === 'Credentials';
          var wb = {
            id: genId('WB'),
            title: document.getElementById('imp-title').value.trim() || baseTitle,
            department: dept, category: cat,
            folderPath: 'Verde Labs » ' + dept + ' » ' + cat,
            sheetMode: 'grid',
            isSensitive: isSens,
            pinHash: '',
            allowedRoles: isSens ? ['SuperAdmin', 'Admin', 'CEO', 'Co-Founder'] : ['*'],
            sheets: sheetsToImport,
            createdBy: u.name || 'User',
            createdAt: new Date().toISOString()
          };
          saveWorkbook(wb, true);
          openWorkbook(wb.id, 0);
          toast('Imported "' + wb.title + '"' + (removedTotal > 0 ? ' (' + removedTotal + ' duplicate(s) removed)' : '') + '!');
        }
      });

      setTimeout(function () {
        var newFields = document.getElementById('imp-new-fields');
        var existingFields = document.getElementById('imp-existing-fields');
        var targetWbSel = document.getElementById('imp-target-wb');
        var targetTabSel = document.getElementById('imp-target-tab');
        var srcTabSel = document.getElementById('imp-source-tab');
        var colPreview = document.getElementById('imp-col-order-preview');

        function updateColPreview() {
          if (!colPreview || !targetWbSel || !targetTabSel) return;
          var selWb = existingWorkbooks.find(function (w) { return w.id === targetWbSel.value; });
          if (!selWb) return;
          if (targetTabSel.value === '__new_tab__') {
            colPreview.textContent = 'Will add as a new tab inside "' + (selWb.title || 'Sheet') + '".';
            return;
          }
          var tIdx = parseInt(targetTabSel.value, 10) || 0;
          var tSh = (selWb.sheets || [])[tIdx];
          var tHdrs = (tSh && Array.isArray(tSh.headers) && tSh.headers.length)
            ? tSh.headers
            : (tSh && Array.isArray(tSh.gridRows) && tSh.gridRows[0] ? tSh.gridRows[0].map(function (c) { return normalizeCell(c).v; }) : []);
          if (!tHdrs.length) {
            colPreview.textContent = 'Target tab is empty — will use uploaded column order.';
            return;
          }
          var sIdx = (srcTabSel && srcTabSel.value !== '__all__') ? (parseInt(srcTabSel.value, 10) || 0) : defaultSrcIdx;
          var sSh = importedSheets[sIdx] || importedSheets[0];
          var cMap = mapImportToTargetHeaders((sSh && sSh.headers) || [], tHdrs);
          var matchedNames = Object.keys(cMap).map(function (k) { return tHdrs[cMap[k]]; });
          colPreview.innerHTML = '<strong>Existing sheet order:</strong> ' + esc(tHdrs.join(' → ')) +
            (matchedNames.length ? '<br><span style="color:#065f46;">Matched fields (' + matchedNames.length + '): ' + esc(matchedNames.join(', ')) + '</span>' : '');
        }

        function populateTargetTabs() {
          if (!targetWbSel || !targetTabSel) return;
          var selWb = existingWorkbooks.find(function (w) { return w.id === targetWbSel.value; });
          var opts = '';
          if (selWb && Array.isArray(selWb.sheets)) {
            selWb.sheets.forEach(function (sh, idx) {
              var rc = Array.isArray(sh.rows) ? sh.rows.length : (Array.isArray(sh.gridRows) ? sh.gridRows.length : 0);
              opts += '<option value="' + idx + '">' + esc(sh.name || ('Sheet' + (idx + 1))) + ' (' + rc + ' rows)</option>';
            });
          }
          opts += '<option value="__new_tab__">+ Add as new tab in this sheet</option>';
          targetTabSel.innerHTML = opts;
          updateColPreview();
        }

        function syncDestMode() {
          var isEx = Boolean(targetWbSel && targetWbSel.value);
          if (newFields) newFields.style.display = isEx ? 'none' : 'grid';
          if (existingFields) existingFields.style.display = isEx ? 'grid' : 'none';
          if (isEx) populateTargetTabs();
        }

        if (targetWbSel) targetWbSel.addEventListener('change', syncDestMode);
        if (targetTabSel) targetTabSel.addEventListener('change', updateColPreview);
        if (srcTabSel) srcTabSel.addEventListener('change', updateColPreview);
        syncDestMode();
      }, 0);
    };

    if (isCsv) reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  }

  function runXlsxExport(wb) {
    try {
      var xWb = window.XLSX.utils.book_new();
      var usedNames = {};
      (wb.sheets || []).forEach(function (sh, idx) {
        var mat = buildSheetMatrix(wb, sh);
        var rows = mat.rows || [];
        var aoa = rows.map(function (r) {
          return (r || []).map(function (c) {
            var v = normalizeCell(c).v;
            return (typeof v === 'string' && v.startsWith('=')) ? evaluateFormula(v, rows) : v;
          });
        });
        var ws = window.XLSX.utils.aoa_to_sheet(aoa);
        if (Array.isArray(mat.merges) && mat.merges.length > 0) {
          ws['!merges'] = mat.merges.map(function (m) { return { s: { r: m.r1, c: m.c1 }, e: { r: m.r2, c: m.c2 } }; });
        }
        var rawName = String(sh.name || ('Sheet' + (idx + 1))).replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || ('Sheet' + (idx + 1));
        var safeName = rawName;
        var suffix = 2;
        while (usedNames[safeName.toLowerCase()]) {
          safeName = rawName.slice(0, 27) + ' (' + suffix + ')';
          suffix++;
        }
        usedNames[safeName.toLowerCase()] = true;
        window.XLSX.utils.book_append_sheet(xWb, ws, safeName);
      });
      var fileName = (wb.title || 'verde-sheet').replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '') || 'verde-sheet';
      if (!/\.xlsx$/i.test(fileName)) fileName += '.xlsx';
      var wbOut = window.XLSX.write(xWb, { bookType: 'xlsx', type: 'array' });
      var blob = new Blob([wbOut], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      var url = URL.createObjectURL(blob);
      var dlLink = document.createElement('a');
      dlLink.style.display = 'none';
      dlLink.href = url;
      dlLink.download = fileName;
      dlLink.setAttribute('download', fileName);
      document.body.appendChild(dlLink);
      dlLink.click();
      setTimeout(function () {
        if (dlLink.parentNode) dlLink.parentNode.removeChild(dlLink);
        URL.revokeObjectURL(url);
      }, 5000);
      toast('Exported "' + fileName + '"!');
    } catch (err) {
      console.error('[Datas Export Error]', err);
      toast('Export failed: ' + (err && err.message ? err.message : 'Unknown error'), 'error');
    }
  }

  function exportCsvFallback(wb) {
    try {
      var sh = getActiveSheet(wb);
      if (!sh) return;
      var mat = buildSheetMatrix(wb, sh);
      var rows = mat.rows || [];
      var csv = rows.map(function (r) {
        return (r || []).map(function (c) {
          var v = String(normalizeCell(c).v == null ? '' : normalizeCell(c).v);
          if (v.startsWith('=')) v = String(evaluateFormula(v, rows));
          return '"' + v.replace(/"/g, '""') + '"';
        }).join(',');
      }).join('\r\n');
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = (wb.title || 'verde-sheet').replace(/[^a-z0-9_-]+/gi, '_') + '.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      }, 5000);
      toast('Excel library unavailable — exported active sheet as .csv instead.', 'info');
    } catch (err) {
      toast('Export failed: ' + (err && err.message ? err.message : 'Unknown error'), 'error');
    }
  }

  function exportActiveWorkbook() {
    var wb = getActiveWorkbook();
    if (!wb || !canAccessWorkbook(wb) || !isWorkbookUnlocked(wb)) {
      toast('Unlock sheet before exporting.', 'error');
      return;
    }
    if (window.XLSX && window.XLSX.utils) {
      runXlsxExport(wb);
      return;
    }
    toast('Loading Excel export library...', 'info');
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.onload = function () {
      if (window.XLSX && window.XLSX.utils) runXlsxExport(wb);
      else exportCsvFallback(wb);
    };
    s.onerror = function () { exportCsvFallback(wb); };
    document.head.appendChild(s);
  }

  /* ── Bind All UI Events ── */
  function bindEvents() {
    var gs = document.getElementById('datas-global-search');
    var clr = document.getElementById('datas-search-clear');
    var dd = document.getElementById('datas-search-dropdown');
    if (gs) {
      gs.addEventListener('input', renderGlobalSearchDropdown);
      gs.addEventListener('focus', function () { if (gs.value.trim()) renderGlobalSearchDropdown(); });
    }
    if (clr) clr.addEventListener('click', function () { if (gs) gs.value = ''; renderGlobalSearchDropdown(); });
    document.addEventListener('click', function (e) { if (dd && gs && !dd.contains(e.target) && e.target !== gs) dd.style.display = 'none'; });

    document.querySelectorAll('#datas-home-tabs [data-scope]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        homeScope = btn.getAttribute('data-scope');
        document.querySelectorAll('#datas-home-tabs [data-scope]').forEach(function (b) { b.classList.toggle('active', b === btn); });
        renderFileTable();
      });
    });

    ['datas-filter-dept', 'datas-filter-cat'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', renderFileTable);
    });

    var fileInp = document.getElementById('datas-file-input');
    var triggerImport = function () { fileInp && fileInp.click(); };
    if (fileInp) fileInp.addEventListener('change', function () {
      if (fileInp.files && fileInp.files[0]) handleImportFile(fileInp.files[0]);
      fileInp.value = '';
    });

    document.getElementById('rail-btn-home').addEventListener('click', function () { activeWbId = null; renderCurrentView(); });
    document.getElementById('rail-btn-new').addEventListener('click', function () { openNewWorkbookModal('grid'); });
    document.getElementById('rail-btn-open').addEventListener('click', triggerImport);
    document.getElementById('home-btn-new').addEventListener('click', function () { openNewWorkbookModal('grid'); });
    document.getElementById('home-btn-import').addEventListener('click', triggerImport);

    document.querySelectorAll('#datas-templates-strip [data-tpl]').forEach(function (card) {
      card.addEventListener('click', function () { openNewWorkbookModal(card.getAttribute('data-tpl')); });
    });

    /* Google Sheets Editor Controls */
    document.getElementById('gs-btn-back').addEventListener('click', function () { activeWbId = null; renderCurrentView(); });
    document.getElementById('gs-title-input').addEventListener('change', function (e) {
      var wb = getActiveWorkbook();
      if (wb && e.target.value.trim()) { wb.title = e.target.value.trim(); saveWorkbook(wb); }
    });
    document.getElementById('gs-btn-star').addEventListener('click', function () { toggleStar(getActiveWorkbook()); });
    document.getElementById('gs-view-btn-sheet').addEventListener('click', function () { editorLayout = 'sheet'; renderCurrentView(); });
    document.getElementById('gs-view-btn-box').addEventListener('click', function () { editorLayout = 'box'; renderCurrentView(); });
    document.getElementById('gs-btn-mask').addEventListener('click', function () { maskPasswordsInSheet = !maskPasswordsInSheet; renderCurrentView(); });
    document.getElementById('gs-btn-pin').addEventListener('click', function () { openPinModal(getActiveWorkbook()); });
    document.getElementById('gs-btn-export').addEventListener('click', exportActiveWorkbook);

    document.getElementById('gs-btn-info').addEventListener('click', function () {
      var wb = getActiveWorkbook();
      if (!wb) return;
      window.VerdeModal.confirm({
        title: 'Sheet Department & Category',
        body: '<div style="display:grid; gap:12px;">' +
          '<div><label class="modal-lbl">Department</label><select id="ei-dept" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(DEPTS, wb.department) + '</select></div>' +
          '<div><label class="modal-lbl">Category</label><select id="ei-cat" class="modal-table-input" style="padding:8px 12px;">' + optionsHtml(CATS, wb.category) + '</select></div>' +
          '</div>',
        confirmText: 'Save',
        onConfirm: function () {
          wb.department = document.getElementById('ei-dept').value;
          wb.category = document.getElementById('ei-cat').value;
          wb.folderPath = 'Verde Labs » ' + wb.department + ' » ' + wb.category;
          saveWorkbook(wb);
        }
      });
    });

    /* Guided Action Buttons */
    document.getElementById('gs-act-add-box').addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh) return;
      if (wb.sheetMode === 'credentials') openAddCredBoxModal(wb, sh);
      else if (wb.sheetMode === 'sectioned') openAddSectionBoxModal(wb, sh);
      else openAddGridBoxHeaderModal(wb, sh);
    });
    document.getElementById('gs-act-add-data').addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh) return;
      if (wb.sheetMode === 'credentials') openAddCredEntryModal(wb, sh);
      else if (wb.sheetMode === 'sectioned') openAddSectionRowModal(wb, sh);
      else openAddGridRowModal(wb, sh);
    });
    document.getElementById('gs-act-add-col').addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh) return;
      var name = prompt('New column name:', 'Column');
      if (!name) return;
      if (!Array.isArray(sh.headers)) sh.headers = [];
      sh.headers.push(name.trim());
      saveWorkbook(wb);
    });
    document.getElementById('gs-act-add-row').addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh) return;
      var mat = buildSheetMatrix(wb, sh);
      var target = ensureGridMaterialized(wb, sh, mat);
      target.rows.push([]);
      saveWorkbook(wb);
    });

    function syncBulkRowBar() {
      var bar = document.getElementById('gs-bulk-row-bar');
      var cnt = document.getElementById('gs-bulk-row-count');
      var delBtn = document.getElementById('gs-bulk-del-rows');
      var togBtn = document.getElementById('gs-act-select-rows');
      if (togBtn) togBtn.classList.toggle('active', multiRowSelectMode);
      if (bar) bar.style.display = multiRowSelectMode ? 'flex' : 'none';
      if (cnt) cnt.textContent = selectedRowIndices.size + ' row(s) selected';
      if (delBtn) {
        delBtn.disabled = selectedRowIndices.size === 0;
        delBtn.textContent = selectedRowIndices.size > 0 ? ('Delete Rows (' + selectedRowIndices.size + ')') : 'Delete Rows';
      }
    }
    window.syncBulkRowBar = syncBulkRowBar;

    var btnSelRows = document.getElementById('gs-act-select-rows');
    if (btnSelRows) btnSelRows.addEventListener('click', function () {
      multiRowSelectMode = !multiRowSelectMode;
      if (!multiRowSelectMode) selectedRowIndices.clear();
      syncBulkRowBar();
      var wb = getActiveWorkbook();
      if (wb) renderGoogleSheetCanvas(wb, getActiveSheet(wb));
    });

    var btnBulkDone = document.getElementById('gs-bulk-done');
    if (btnBulkDone) btnBulkDone.addEventListener('click', function () {
      multiRowSelectMode = false;
      selectedRowIndices.clear();
      syncBulkRowBar();
      var wb = getActiveWorkbook();
      if (wb) renderGoogleSheetCanvas(wb, getActiveSheet(wb));
    });

    var btnBulkClear = document.getElementById('gs-bulk-clear-vals');
    if (btnBulkClear) btnBulkClear.addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh || selectedRowIndices.size === 0) return;
      var mat = buildSheetMatrix(wb, sh);
      pushUndoState(wb);
      var target = ensureGridMaterialized(wb, sh, mat);
      var off = (wb.sheetMode === 'grid' && mat.hasHeaderRow) ? 1 : 0;
      selectedRowIndices.forEach(function (r) {
        var idx = wb.sheetMode === 'grid' ? r - off : r;
        if (idx >= 0 && target.rows[idx]) {
          target.rows[idx] = target.rows[idx].map(function () { return { v: '' }; });
        }
      });
      var n = selectedRowIndices.size;
      selectedRowIndices.clear();
      multiRowSelectMode = false;
      syncBulkRowBar();
      saveWorkbook(wb);
      toast('Cleared values in ' + n + ' row(s).');
    });

    var btnBulkDel = document.getElementById('gs-bulk-del-rows');
    if (btnBulkDel) btnBulkDel.addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh || selectedRowIndices.size === 0) return;
      var mat = buildSheetMatrix(wb, sh);
      pushUndoState(wb);
      var target = ensureGridMaterialized(wb, sh, mat);
      var off = (wb.sheetMode === 'grid' && mat.hasHeaderRow) ? 1 : 0;
      var idxs = Array.from(selectedRowIndices).map(function (r) { return wb.sheetMode === 'grid' ? r - off : r; }).filter(function (i) { return i >= 0; }).sort(function (a, b) { return b - a; });
      idxs.forEach(function (i) { if (i < target.rows.length) target.rows.splice(i, 1); });
      selectedRowIndices.clear();
      multiRowSelectMode = false;
      syncBulkRowBar();
      saveWorkbook(wb);
      toast('Deleted ' + idxs.length + ' row(s).');
    });

    /* Formatting Toolbar + Formula Bar */
    document.getElementById('gs-undo-btn').addEventListener('click', performUndo);
    document.getElementById('gs-redo-btn').addEventListener('click', performRedo);
    document.getElementById('gs-font-family').addEventListener('change', function (e) { applyStyleToSelection(function (c) { c.fontFamily = e.target.value; }); });
    document.getElementById('gs-font-size').addEventListener('change', function (e) { applyStyleToSelection(function (c) { c.fontSize = e.target.value; }); });
    document.getElementById('gs-btn-bold').addEventListener('click', function () { applyStyleToSelection(function (c) { c.bold = !c.bold; }); });
    document.getElementById('gs-btn-italic').addEventListener('click', function () { applyStyleToSelection(function (c) { c.italic = !c.italic; }); });
    document.getElementById('gs-btn-underline').addEventListener('click', function () { applyStyleToSelection(function (c) { c.underline = !c.underline; }); });
    document.getElementById('gs-text-color').addEventListener('change', function (e) { applyStyleToSelection(function (c) { c.color = e.target.value; }); });
    document.getElementById('gs-fill-color').addEventListener('change', function (e) {
      applyStyleToSelection(function (c) {
        c.bg = e.target.value;
        if (e.target.value) c.color = isContrastLight(e.target.value) ? '#111827' : '#FFFFFF';
        else delete c.color;
      });
    });
    document.getElementById('gs-border-style').addEventListener('change', function (e) { applyStyleToSelection(function (c) { c.border = e.target.value; }); });
    document.getElementById('gs-align').addEventListener('change', function (e) { applyStyleToSelection(function (c) { c.align = e.target.value; }); });

    document.getElementById('gs-btn-merge').addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh || editorLayout !== 'sheet') return;
      var mat = buildSheetMatrix(wb, sh);
      pushUndoState(wb);
      var target = ensureGridMaterialized(wb, sh, mat);
      var r1 = Math.min(selStart.r, selEnd.r), r2 = Math.max(selStart.r, selEnd.r);
      var c1 = Math.min(selStart.c, selEnd.c), c2 = Math.max(selStart.c, selEnd.c);
      var existingIdx = target.merges.findIndex(function (m) { return m.r1 === r1 && m.c1 === c1 && m.r2 === r2 && m.c2 === c2; });
      if (existingIdx !== -1) target.merges.splice(existingIdx, 1);
      else if (r1 !== r2 || c1 !== c2) target.merges.push({ r1: r1, c1: c1, r2: r2, c2: c2 });
      saveWorkbook(wb);
    });

    document.getElementById('gs-btn-note').addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh) return;
      var mat = buildSheetMatrix(wb, sh);
      var cur = normalizeCell(((mat.rows || [])[selStart.r] || [])[selStart.c]);
      window.VerdeModal.confirm({
        title: 'Cell Link & Note (' + cellRefStr(selStart.r, selStart.c) + ')',
        body: '<div style="display:grid; gap:12px;">' +
          '<div><label class="modal-lbl">Hyperlink URL (optional)</label><input id="cn-link" class="modal-table-input" style="padding:8px 12px;" value="' + esc(cur.link || '') + '" placeholder="https://... or mailto:..." /></div>' +
          '<div><label class="modal-lbl">Cell Note / Comment</label><textarea id="cn-note" class="modal-table-input" style="padding:8px 12px; min-height:70px;">' + esc(cur.comment || '') + '</textarea></div>' +
          '</div>',
        confirmText: 'Save',
        onConfirm: function () {
          writeCellChange(wb, sh, mat, selStart.r, selStart.c, function (cell) {
            cell.link = document.getElementById('cn-link').value.trim();
            cell.comment = document.getElementById('cn-note').value.trim();
          });
        }
      });
    });

    document.getElementById('gs-btn-push-crm').addEventListener('click', function () {
      var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
      if (!wb || !sh) return;
      var mat = buildSheetMatrix(wb, sh);
      var hdrCells = (mat.rows[0] || []).map(function (c) { return normalizeCell(c).v.toLowerCase(); });
      var row = mat.rows[selStart.r] || [];
      if (wb.sheetMode === 'grid' && selStart.r === 0 && mat.hasHeaderRow) {
        toast('Select a data row (row 2+) to push to CRM.', 'info');
        return;
      }
      var byHeader = {};
      hdrCells.forEach(function (h, i) { if (h) byHeader[h] = normalizeCell(row[i]).v; });
      var vals = row.map(function (c) { return normalizeCell(c).v; }).filter(Boolean);
      if (vals.length === 0) { toast('Select a populated row to push to CRM.', 'error'); return; }
      var company = byHeader['client / company'] || byHeader['business name'] || byHeader['name'] || vals[0] || 'Prospect';
      var email = byHeader['email'] || byHeader['public email'] || vals.find(function (v) { return /@/.test(v); }) || '';
      if (email === 'Not Available' || email === 'Not published') email = '';
      var phone = byHeader['phone number'] || byHeader['phone'] || byHeader['number'] || vals.find(function (v) { return /^\+?\d[\d\s-]{6,}$/.test(v); }) || '';
      var loc = byHeader['location'] || byHeader['location (as stated)'] || '';
      var notes = byHeader['notes'] || byHeader['requirement'] || byHeader['opportunity'] || '';
      var leads = [];
      try { leads = JSON.parse(localStorage.getItem('verde_os_crm_leads') || '[]'); } catch (e) { }
      var nl = { id: genId('LD'), name: company, company: company, email: email, phone: phone, location: loc, notes: notes, status: 'New', source: 'Datas: ' + wb.title, createdAt: new Date().toISOString() };
      leads.unshift(nl);
      try { localStorage.setItem('verde_os_crm_leads', JSON.stringify(leads)); } catch (e) { }
      if (typeof window.verdeSupabaseUpsert === 'function') window.verdeSupabaseUpsert('crm_leads', nl).catch(function () { });
      toast('Pushed "' + company + '" to CRM Leads!');
    });

    var fx = document.getElementById('gs-fx-input');
    if (fx) fx.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        var wb = getActiveWorkbook(), sh = getActiveSheet(wb);
        if (!wb || !sh) return;
        writeCellChange(wb, sh, buildSheetMatrix(wb, sh), selStart.r, selStart.c, function (cell) { cell.v = fx.value; });
      }
    });

    var findInp = document.getElementById('gs-find-in-sheet');
    if (findInp) findInp.addEventListener('input', function () {
      var wb = getActiveWorkbook();
      if (wb) renderGoogleSheetCanvas(wb, getActiveSheet(wb));
    });

    document.getElementById('gs-btn-add-tab').addEventListener('click', function () {
      var wb = getActiveWorkbook();
      if (!wb) return;
      var name = prompt('New sheet tab name:', 'Sheet' + ((wb.sheets || []).length + 1));
      if (!name || !name.trim()) return;
      var tab = { id: genId('SH'), name: name.trim() };
      if (wb.sheetMode === 'credentials') tab.boxes = [];
      else if (wb.sheetMode === 'sectioned') tab.sections = [];
      else { tab.headers = ['Column A', 'Column B', 'Column C']; tab.rows = []; }
      wb.sheets.push(tab);
      activeSheetIdx = wb.sheets.length - 1;
      saveWorkbook(wb);
    });

    document.addEventListener('mouseup', function () { isDraggingRange = false; });

    document.addEventListener('keydown', function (ev) {
      var wb = getActiveWorkbook();
      if (!wb || editorLayout !== 'sheet' || !isWorkbookUnlocked(wb)) return;
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); performUndo(); return; }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); performRedo(); return; }

      var sh = getActiveSheet(wb);
      if (sh && sh.protected && (ev.key === 'Delete' || ev.key === 'Backspace' || ev.key === 'Enter' || ev.key === 'F2')) {
        toast('This sheet is protected. Remove protection under Data menu to edit.', 'info');
        return;
      }
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (ev.shiftKey) selEnd.r++;
        else { selStart.r++; selEnd = { r: selStart.r, c: selStart.c }; }
        renderGoogleSheetCanvas(wb, sh);
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (ev.shiftKey) selEnd.r = Math.max(0, selEnd.r - 1);
        else { selStart.r = Math.max(0, selStart.r - 1); selEnd = { r: selStart.r, c: selStart.c }; }
        renderGoogleSheetCanvas(wb, sh);
      } else if (ev.key === 'ArrowRight' || (ev.key === 'Tab' && !ev.shiftKey)) {
        ev.preventDefault();
        if (ev.shiftKey && ev.key === 'ArrowRight') selEnd.c++;
        else { selStart.c++; selEnd = { r: selStart.r, c: selStart.c }; }
        renderGoogleSheetCanvas(wb, sh);
      } else if (ev.key === 'ArrowLeft' || (ev.key === 'Tab' && ev.shiftKey)) {
        ev.preventDefault();
        if (ev.shiftKey && ev.key === 'ArrowLeft') selEnd.c = Math.max(0, selEnd.c - 1);
        else { selStart.c = Math.max(0, selStart.c - 1); selEnd = { r: selStart.r, c: selStart.c }; }
        renderGoogleSheetCanvas(wb, sh);
      } else if (ev.key === 'Enter' || ev.key === 'F2') {
        ev.preventDefault();
        var td = document.querySelector('.gs-cell.active-cell');
        if (td) startInlineCellEdit(td, wb, sh, buildSheetMatrix(wb, sh), selStart.r, selStart.c);
      } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
        ev.preventDefault();
        applyStyleToSelection(function (c) { c.v = ''; });
      } else if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && ev.key.length === 1) {
        var tdDirect = document.querySelector('.gs-cell.active-cell');
        if (tdDirect) {
          ev.preventDefault();
          startInlineCellEdit(tdDirect, wb, sh, buildSheetMatrix(wb, sh), selStart.r, selStart.c, ev.key);
        }
      }
    });

    window.addEventListener('verde:datas-updated', function () { loadWorkbooks(); renderCurrentView(); });
    window.addEventListener('verde:supabase-ready', function () { loadWorkbooks(); renderCurrentView(); });
  }

  function init() {
    window.__VERDE_GS_CTX__ = {
      getActiveWorkbook: getActiveWorkbook,
      getActiveSheet: getActiveSheet,
      buildSheetMatrix: buildSheetMatrix,
      ensureGridMaterialized: ensureGridMaterialized,
      writeCellChange: writeCellChange,
      applyStyleToSelection: applyStyleToSelection,
      saveWorkbook: saveWorkbook,
      pushUndoState: pushUndoState,
      performUndo: performUndo,
      performRedo: performRedo,
      normalizeCell: normalizeCell,
      colLetter: colLetter,
      getUser: getUser,
      toast: toast,
      renderCurrentView: renderCurrentView,
      setActiveSheetIdx: function (i) { activeSheetIdx = i; },
      isEditorGridActive: function () {
        var wb = getActiveWorkbook();
        return !!(wb && editorLayout === 'sheet' && isWorkbookUnlocked(wb));
      },
      getSelection: function () { return { r1: selStart.r, c1: selStart.c, r2: selEnd.r, c2: selEnd.c }; },
      setSelection: function (r, c) { selStart = { r: Math.max(0, r), c: Math.max(0, c) }; selEnd = { r: selStart.r, c: selStart.c }; },
      setSelectionRange: function (r1, c1, r2, c2) {
        selStart = { r: r1, c: c1 }; selEnd = { r: r2, c: c2 };
        var wb = getActiveWorkbook();
        if (wb) renderGoogleSheetCanvas(wb, getActiveSheet(wb));
      }
    };
    loadWorkbooks();
    bindEvents();
    renderCurrentView();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
