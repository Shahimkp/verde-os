/* ==========================================================================
   VERDE OS — GOOGLE SHEETS FULL FEATURE SUITE FOR DATAS MODULE
   Menus: Edit, View, Insert, Format, Data, Tools, Help
   Shortcuts, Charts, Pivot, Validation, Conditional Formatting, Filter/Slicer,
   Smart Chips, Comments/Notes, Paste Special, Find & Replace, ERP Connectors
   ========================================================================== */
(function () {
  'use strict';

  var clipboardCells = null; // { rows: [[cellObj]], mode: 'copy'|'cut', src: {r1,c1,r2,c2} }
  var openMenuName = null;
  var commandRegistry = [];

  /* ── Safe helper accessors into script.js context ── */
  function ctx() { return window.__VERDE_GS_CTX__ || null; }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function toast(msg, type) {
    var c = ctx();
    if (c && c.toast) c.toast(msg, type);
    else if (window.VerdeToast) window.VerdeToast.show(msg, type || 'success');
  }
  function getActive() {
    var c = ctx();
    if (!c) return null;
    var wb = c.getActiveWorkbook();
    if (!wb) return null;
    var sh = c.getActiveSheet(wb);
    if (!sh) return null;
    return { c: c, wb: wb, sh: sh, mat: c.buildSheetMatrix(wb, sh), sel: c.getSelection() };
  }
  function colLetter(idx) {
    var c = ctx();
    return c ? c.colLetter(idx) : String.fromCharCode(65 + (idx % 26));
  }
  function cellRef(r, c) { return colLetter(c) + (r + 1); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function norm(cell) { var c = ctx(); return c ? c.normalizeCell(cell) : { v: String(cell || '') }; }
  function getPrefs(wb) {
    wb.sheetPrefs = wb.sheetPrefs || {
      formulaAuto: true,
      autoLink: true,
      autocomplete: true,
      notifyEdits: true,
      accessibility: false,
      gridlines: true,
      showFormulaBar: true,
      zoom: 100
    };
    return wb.sheetPrefs;
  }

  /* ── Number Formatting Helper ── */
  window.verdeFormatSheetNumber = function (val, numFmt) {
    if (!numFmt || numFmt === 'auto' || numFmt === 'text') return String(val == null ? '' : val);
    var s = String(val == null ? '' : val).trim();
    if (!s || s.startsWith('=')) return s;
    if (numFmt === 'date') {
      var d = new Date(s);
      return isNaN(d.getTime()) ? s : d.toISOString().slice(0, 10);
    }
    if (numFmt === 'time') {
      var d2 = new Date(s);
      return isNaN(d2.getTime()) ? s : d2.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    }
    var n = parseFloat(s.replace(/[,₹$AED\s%]/gi, ''));
    if (isNaN(n)) return s;
    if (numFmt === 'number') return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (numFmt === 'integer') return Math.round(n).toLocaleString('en-IN');
    if (numFmt === 'percent') return (n * (s.indexOf('%') !== -1 ? 1 : 100)).toFixed(2) + '%';
    if (numFmt === 'inr') return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (numFmt === 'usd') return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (numFmt === 'aed') return 'AED ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return s;
  };

  /* ── Safe Arithmetic Expression Evaluator (No eval / Function) ── */
  function safeEvalArithmetic(expr) {
    var tokens = String(expr || '').match(/(\d+(?:\.\d+)?|\.\d+|[()+\-*/^])/g);
    if (!tokens || tokens.length === 0) return NaN;
    var pos = 0;
    function peek() { return tokens[pos]; }
    function next() { return tokens[pos++]; }
    function parseExpr() {
      var v = parseTerm();
      while (peek() === '+' || peek() === '-') {
        var op = next();
        var r = parseTerm();
        v = op === '+' ? v + r : v - r;
      }
      return v;
    }
    function parseTerm() {
      var v = parsePow();
      while (peek() === '*' || peek() === '/') {
        var op = next();
        var r = parsePow();
        v = op === '*' ? v * r : (r === 0 ? NaN : v / r);
      }
      return v;
    }
    function parsePow() {
      var v = parseFactor();
      while (peek() === '^') {
        next();
        v = Math.pow(v, parseFactor());
      }
      return v;
    }
    function parseFactor() {
      var t = peek();
      if (t === '+') { next(); return parseFactor(); }
      if (t === '-') { next(); return -parseFactor(); }
      if (t === '(') {
        next();
        var v = parseExpr();
        if (peek() === ')') next();
        return v;
      }
      next();
      return parseFloat(t);
    }
    var res = parseExpr();
    return pos === tokens.length ? res : NaN;
  }

  /* ── Upgraded Formula Engine ── */
  function splitArgs(argStr) {
    var out = [], cur = '', depth = 0, inQ = false;
    for (var i = 0; i < argStr.length; i++) {
      var ch = argStr[i];
      if (ch === '"' && argStr[i - 1] !== '\\') { inQ = !inQ; cur += ch; }
      else if (!inQ && ch === '(') { depth++; cur += ch; }
      else if (!inQ && ch === ')') { depth--; cur += ch; }
      else if (!inQ && depth === 0 && ch === ',') { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    if (cur.trim() !== '') out.push(cur.trim());
    return out;
  }

  function parseRef(ref) {
    var m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(String(ref || '').trim());
    if (!m) return null;
    var letters = m[1].toUpperCase();
    var c = 0;
    for (var i = 0; i < letters.length; i++) c = c * 26 + (letters.charCodeAt(i) - 64);
    return { r: parseInt(m[2], 10) - 1, c: c - 1 };
  }

  function getCellRaw(rows, r, c) {
    var row = rows[r];
    if (!row || !row[c]) return '';
    return typeof row[c] === 'object' ? String(row[c].v == null ? '' : row[c].v) : String(row[c]);
  }

  function resolveArgValues(arg, rows, wb, depth) {
    arg = String(arg || '').trim();
    if (wb && Array.isArray(wb.namedRanges)) {
      var nr = wb.namedRanges.find(function (n) { return n.name && n.name.toUpperCase() === arg.toUpperCase(); });
      if (nr && nr.range) arg = nr.range;
    }
    var rangeM = /^(\$?[A-Z]+\$?\d+):(\$?[A-Z]+\$?\d+)$/i.exec(arg);
    if (rangeM) {
      var p1 = parseRef(rangeM[1]), p2 = parseRef(rangeM[2]);
      if (!p1 || !p2) return [];
      var vals = [];
      for (var r = Math.min(p1.r, p2.r); r <= Math.max(p1.r, p2.r); r++) {
        for (var c = Math.min(p1.c, p2.c); c <= Math.max(p1.c, p2.c); c++) {
          var raw = getCellRaw(rows, r, c);
          vals.push(raw.startsWith('=') && depth < 6 ? evalFormula(raw, rows, wb, depth + 1) : raw);
        }
      }
      return vals;
    }
    var ref = parseRef(arg);
    if (ref) {
      var raw1 = getCellRaw(rows, ref.r, ref.c);
      return [raw1.startsWith('=') && depth < 6 ? evalFormula(raw1, rows, wb, depth + 1) : raw1];
    }
    if ((arg.startsWith('"') && arg.endsWith('"')) || (arg.startsWith("'") && arg.endsWith("'"))) {
      return [arg.slice(1, -1)];
    }
    if (arg.startsWith('=')) return [evalFormula(arg, rows, wb, depth + 1)];
    if (/^[A-Z_][A-Z0-9_]*\s*\(/i.test(arg)) return [evalFormula('=' + arg, rows, wb, depth + 1)];
    return [arg];
  }

  function toNum(v) {
    var n = parseFloat(String(v == null ? '' : v).replace(/[,₹$AED%\s]/gi, ''));
    return isNaN(n) ? null : n;
  }

  function matchesCriteria(val, crit) {
    var cs = String(crit == null ? '' : crit).trim();
    var opM = /^(>=|<=|<>|!=|>|<|=)(.*)$/.exec(cs);
    if (opM) {
      var op = opM[1], rhs = opM[2].trim();
      var nv = toNum(val), nr = toNum(rhs);
      if (nv !== null && nr !== null) {
        if (op === '>') return nv > nr;
        if (op === '<') return nv < nr;
        if (op === '>=') return nv >= nr;
        if (op === '<=') return nv <= nr;
        if (op === '=') return nv === nr;
        return nv !== nr;
      }
      var sv = String(val || '').toLowerCase(), sr = rhs.toLowerCase();
      if (op === '=') return sv === sr;
      if (op === '<>' || op === '!=') return sv !== sr;
      return false;
    }
    return String(val || '').trim().toLowerCase() === cs.toLowerCase();
  }

  function evalFormula(raw, rows, wb, depth) {
    depth = depth || 0;
    if (depth > 8) return '#REF!';
    var s = String(raw || '').trim();
    if (!s.startsWith('=')) return s;
    var body = s.slice(1).trim();

    // Named function expansion
    if (wb && Array.isArray(wb.namedFunctions)) {
      var callM = /^([A-Z_][A-Z0-9_]*)\((.*)\)$/i.exec(body);
      if (callM) {
        var nf = wb.namedFunctions.find(function (f) { return f.name && f.name.toUpperCase() === callM[1].toUpperCase(); });
        if (nf && nf.formula) {
          var args = splitArgs(callM[2]);
          var expr = nf.formula.replace(/^=/, '');
          (nf.params || []).forEach(function (pm, idx) {
            if (args[idx] !== undefined) expr = expr.replace(new RegExp('\\b' + pm + '\\b', 'gi'), args[idx]);
          });
          return evalFormula('=' + expr, rows, wb, depth + 1);
        }
      }
    }

    var fnM = /^([A-Z_][A-Z0-9_]*)\((.*)\)$/i.exec(body);
    if (fnM) {
      var fn = fnM[1].toUpperCase();
      var argList = splitArgs(fnM[2]);
      if (fn === 'TODAY') return new Date().toISOString().slice(0, 10);
      if (fn === 'NOW') return new Date().toLocaleString('en-IN');

      var flatVals = [];
      if (fn !== 'IF' && fn !== 'COUNTIF' && fn !== 'SUMIF' && fn !== 'ROUND' && fn !== 'LEFT' && fn !== 'RIGHT') {
        argList.forEach(function (a) { flatVals = flatVals.concat(resolveArgValues(a, rows, wb, depth)); });
      }
      var nums = flatVals.map(toNum).filter(function (n) { return n !== null; });

      if (fn === 'SUM') return String(nums.reduce(function (a, b) { return a + b; }, 0));
      if (fn === 'AVERAGE' || fn === 'AVG') return nums.length ? (nums.reduce(function (a, b) { return a + b; }, 0) / nums.length).toFixed(2) : '0';
      if (fn === 'COUNT') return String(nums.length);
      if (fn === 'COUNTA') return String(flatVals.filter(function (v) { return String(v == null ? '' : v).trim() !== ''; }).length);
      if (fn === 'MIN') return nums.length ? String(Math.min.apply(null, nums)) : '0';
      if (fn === 'MAX') return nums.length ? String(Math.max.apply(null, nums)) : '0';
      if (fn === 'MEDIAN') {
        if (!nums.length) return '0';
        var srt = nums.slice().sort(function (a, b) { return a - b; });
        var mid = Math.floor(srt.length / 2);
        return String(srt.length % 2 ? srt[mid] : (srt[mid - 1] + srt[mid]) / 2);
      }
      if (fn === 'COUNTIF' && argList.length >= 2) {
        var rVals = resolveArgValues(argList[0], rows, wb, depth);
        var crit = resolveArgValues(argList[1], rows, wb, depth)[0];
        return String(rVals.filter(function (v) { return matchesCriteria(v, crit); }).length);
      }
      if (fn === 'SUMIF' && argList.length >= 2) {
        var sRange = resolveArgValues(argList[0], rows, wb, depth);
        var sCrit = resolveArgValues(argList[1], rows, wb, depth)[0];
        var sumRange = argList[2] ? resolveArgValues(argList[2], rows, wb, depth) : sRange;
        var sumOut = 0;
        for (var si = 0; si < sRange.length; si++) {
          if (matchesCriteria(sRange[si], sCrit)) {
            var sn = toNum(sumRange[si]);
            if (sn !== null) sumOut += sn;
          }
        }
        return String(sumOut);
      }
      if (fn === 'IF' && argList.length >= 2) {
        var condRaw = argList[0];
        var cM = /^(.*?)(>=|<=|<>|!=|>|<|=)(.*)$/.exec(condRaw);
        var truthy = false;
        if (cM) {
          var lhs = resolveArgValues(cM[1], rows, wb, depth)[0];
          truthy = matchesCriteria(lhs, cM[2] + resolveArgValues(cM[3], rows, wb, depth)[0]);
        } else {
          var cv = resolveArgValues(condRaw, rows, wb, depth)[0];
          truthy = !!cv && cv !== '0' && String(cv).toUpperCase() !== 'FALSE';
        }
        return String(resolveArgValues(truthy ? argList[1] : (argList[2] || ''), rows, wb, depth)[0] || '');
      }
      if (fn === 'CONCAT' || fn === 'CONCATENATE') return flatVals.join('');
      if (fn === 'UPPER') return String(flatVals[0] || '').toUpperCase();
      if (fn === 'LOWER') return String(flatVals[0] || '').toLowerCase();
      if (fn === 'PROPER') return String(flatVals[0] || '').replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
      if (fn === 'TRIM') return String(flatVals[0] || '').trim().replace(/\s+/g, ' ');
      if (fn === 'LEN') return String(String(flatVals[0] || '').length);
      if (fn === 'LEFT') {
        var ls = String(resolveArgValues(argList[0], rows, wb, depth)[0] || '');
        var ln = parseInt(resolveArgValues(argList[1] || '1', rows, wb, depth)[0], 10) || 1;
        return ls.slice(0, ln);
      }
      if (fn === 'RIGHT') {
        var rs = String(resolveArgValues(argList[0], rows, wb, depth)[0] || '');
        var rn = parseInt(resolveArgValues(argList[1] || '1', rows, wb, depth)[0], 10) || 1;
        return rs.slice(-rn);
      }
      if (fn === 'ROUND') {
        var rv = toNum(resolveArgValues(argList[0], rows, wb, depth)[0]);
        var rd = parseInt(resolveArgValues(argList[1] || '0', rows, wb, depth)[0], 10) || 0;
        return rv === null ? '#VALUE!' : rv.toFixed(Math.max(0, rd));
      }
      if (fn === 'ABS') return nums.length ? String(Math.abs(nums[0])) : '#VALUE!';
      if (fn === 'SQRT') return nums.length && nums[0] >= 0 ? String(Math.sqrt(nums[0])) : '#NUM!';
      if (fn === 'POWER' && nums.length >= 2) return String(Math.pow(nums[0], nums[1]));
    }

    // Substitute cell refs and evaluate safe arithmetic
    var exprReplaced = body.replace(/\$?[A-Z]+\$?\d+/gi, function (ref) {
      var p = parseRef(ref);
      if (!p) return ref;
      var rawR = getCellRaw(rows, p.r, p.c);
      var ev = rawR.startsWith('=') ? evalFormula(rawR, rows, wb, depth + 1) : rawR;
      var nv = toNum(ev);
      return nv !== null ? String(nv) : '0';
    });
    if (/^[0-9+\-*/^().\s]+$/.test(exprReplaced)) {
      var aRes = safeEvalArithmetic(exprReplaced);
      if (!isNaN(aRes) && isFinite(aRes)) return Number.isInteger(aRes) ? String(aRes) : aRes.toFixed(2).replace(/\.?0+$/, '');
    }
    return s;
  }
  window.verdeEvalFormula = evalFormula;

  /* ── Conditional Formatting Evaluator ── */
  window.verdeEvalCondFormat = function (cellVal, rules, r, c) {
    if (!Array.isArray(rules) || rules.length === 0) return null;
    for (var i = 0; i < rules.length; i++) {
      var rl = rules[i];
      if (!rl) continue;
      if (rl.range && rl.range.trim()) {
        var rm = /^([A-Z]+\d+):([A-Z]+\d+)$/i.exec(rl.range.trim());
        if (rm) {
          var p1 = parseRef(rm[1]), p2 = parseRef(rm[2]);
          if (p1 && p2) {
            if (r < Math.min(p1.r, p2.r) || r > Math.max(p1.r, p2.r) || c < Math.min(p1.c, p2.c) || c > Math.max(p1.c, p2.c)) continue;
          }
        }
      }
      var s = String(cellVal == null ? '' : cellVal).trim();
      var n = toNum(s), tv = toNum(rl.value);
      var ok = false;
      if (rl.op === 'empty') ok = s === '';
      else if (rl.op === 'not_empty') ok = s !== '';
      else if (rl.op === 'contains') ok = s.toLowerCase().indexOf(String(rl.value || '').toLowerCase()) !== -1;
      else if (rl.op === 'equals') ok = (n !== null && tv !== null) ? n === tv : s.toLowerCase() === String(rl.value || '').toLowerCase();
      else if (rl.op === 'gt') ok = n !== null && tv !== null && n > tv;
      else if (rl.op === 'lt') ok = n !== null && tv !== null && n < tv;
      else if (rl.op === 'gte') ok = n !== null && tv !== null && n >= tv;
      else if (rl.op === 'lte') ok = n !== null && tv !== null && n <= tv;
      if (ok) return { bg: rl.bg || '#fef3c7', color: rl.color || '#92400e', bold: !!rl.bold };
    }
    return null;
  };

  /* ── Shared Helpers for Range Mutation ── */
  function getRangeBounds(sel) {
    return {
      r1: Math.min(sel.r1, sel.r2), r2: Math.max(sel.r1, sel.r2),
      c1: Math.min(sel.c1, sel.c2), c2: Math.max(sel.c1, sel.c2)
    };
  }

  function materialize(a) {
    return a.c.ensureGridMaterialized(a.wb, a.sh, a.mat);
  }

  function ensureSize(target, rIdx, cIdx) {
    while (target.rows.length <= rIdx) target.rows.push([]);
    while (target.rows[rIdx].length <= cIdx) target.rows[rIdx].push({ v: '' });
  }

  function getHeaderRowOffset(a) {
    return (a.wb.sheetMode === 'grid' && a.mat.hasHeaderRow) ? 1 : 0;
  }

  function copyOrCutSelection(isCut) {
    var a = getActive();
    if (!a) return;
    var b = getRangeBounds(a.sel);
    var rows = [];
    for (var r = b.r1; r <= b.r2; r++) {
      var line = [];
      for (var c = b.c1; c <= b.c2; c++) {
        line.push(clone(norm((a.mat.rows[r] || [])[c])));
      }
      rows.push(line);
    }
    clipboardCells = { rows: rows, mode: isCut ? 'cut' : 'copy', src: b };
    var tsv = rows.map(function (ln) { return ln.map(function (cl) { return String(cl.v || '').replace(/[\t\n\r]/g, ' '); }).join('\t'); }).join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(tsv).catch(function () {});
    }
    if (isCut) {
      a.c.applyStyleToSelection(function (cell) { cell.v = ''; });
      toast('Cut ' + (b.r2 - b.r1 + 1) + '×' + (b.c2 - b.c1 + 1) + ' cell(s)');
    } else {
      toast('Copied ' + (b.r2 - b.r1 + 1) + '×' + (b.c2 - b.c1 + 1) + ' cell(s)');
    }
  }

  function pasteSpecial(mode) {
    var a = getActive();
    if (!a) return;
    function applyMatrix(matData) {
      if (!matData || !matData.length) return;
      a.c.pushUndoState(a.wb);
      var target = materialize(a);
      var off = getHeaderRowOffset(a);
      var startR = Math.min(a.sel.r1, a.sel.r2);
      var startC = Math.min(a.sel.c1, a.sel.c2);
      var srcRows = mode === 'transpose'
        ? (matData[0] || []).map(function (_, ci) { return matData.map(function (rw) { return rw[ci] || { v: '' }; }); })
        : matData;
      for (var ri = 0; ri < srcRows.length; ri++) {
        var dstR = startR + ri;
        var idx = a.wb.sheetMode === 'grid' ? dstR - off : dstR;
        if (idx < 0 && a.wb.sheetMode === 'grid' && off === 1) {
          for (var hc = 0; hc < srcRows[ri].length; hc++) {
            while (a.sh.headers.length <= startC + hc) a.sh.headers.push('');
            if (mode !== 'format') a.sh.headers[startC + hc] = String(norm(srcRows[ri][hc]).v || '');
          }
          continue;
        }
        if (idx < 0) continue;
        for (var ci = 0; ci < srcRows[ri].length; ci++) {
          var dstC = startC + ci;
          ensureSize(target, idx, dstC);
          var srcCell = clone(norm(srcRows[ri][ci]));
          var curCell = norm(target.rows[idx][dstC]);
          if (mode === 'values') {
            var ev = String(srcCell.v || '').startsWith('=') ? evalFormula(srcCell.v, a.mat.rows, a.wb) : srcCell.v;
            curCell.v = ev;
            target.rows[idx][dstC] = curCell;
          } else if (mode === 'format') {
            var keepV = curCell.v;
            srcCell.v = keepV;
            target.rows[idx][dstC] = srcCell;
          } else if (mode === 'formula') {
            curCell.v = srcCell.v;
            target.rows[idx][dstC] = curCell;
          } else {
            target.rows[idx][dstC] = srcCell;
          }
        }
      }
      a.c.saveWorkbook(a.wb);
      toast('Pasted (' + (mode || 'all') + ')');
    }
    if (clipboardCells && clipboardCells.rows && clipboardCells.rows.length) {
      applyMatrix(clipboardCells.rows);
      return;
    }
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (txt) {
        if (!txt) return;
        var parsed = txt.replace(/\r/g, '').split('\n').map(function (ln) { return ln.split('\t').map(function (v) { return { v: v }; }); });
        applyMatrix(parsed);
      }).catch(function () { toast('Clipboard empty — copy cells first.', 'info'); });
    }
  }

  /* ── Row / Column Structural Operations ── */
  function insertRows(where) {
    var a = getActive(); if (!a) return;
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var off = getHeaderRowOffset(a);
    var r = Math.min(a.sel.r1, a.sel.r2);
    var idx = Math.max(0, (a.wb.sheetMode === 'grid' ? r - off : r) + (where === 'below' ? 1 : 0));
    var colCount = Math.max((a.mat.rows[0] || []).length, 1);
    var blank = [];
    for (var i = 0; i < colCount; i++) blank.push({ v: '' });
    t.rows.splice(idx, 0, blank);
    a.c.saveWorkbook(a.wb);
    toast('Inserted row ' + where);
  }

  function deleteSelectedRows() {
    var a = getActive(); if (!a) return;
    var b = getRangeBounds(a.sel);
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var off = getHeaderRowOffset(a);
    var startIdx = Math.max(0, a.wb.sheetMode === 'grid' ? b.r1 - off : b.r1);
    var count = Math.max(1, (b.r2 - b.r1 + 1));
    t.rows.splice(startIdx, count);
    a.c.saveWorkbook(a.wb);
    toast('Deleted ' + count + ' row(s)');
  }

  function insertCols(where) {
    var a = getActive(); if (!a) return;
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var c = Math.min(a.sel.c1, a.sel.c2) + (where === 'right' ? 1 : 0);
    if (a.wb.sheetMode === 'grid' && Array.isArray(a.sh.headers)) {
      a.sh.headers.splice(c, 0, 'Column ' + (a.sh.headers.length + 1));
    }
    t.rows.forEach(function (rw) {
      while (rw.length < c) rw.push({ v: '' });
      rw.splice(c, 0, { v: '' });
    });
    a.c.saveWorkbook(a.wb);
    toast('Inserted column ' + where);
  }

  function deleteSelectedCols() {
    var a = getActive(); if (!a) return;
    var b = getRangeBounds(a.sel);
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var count = Math.max(1, b.c2 - b.c1 + 1);
    if (a.wb.sheetMode === 'grid' && Array.isArray(a.sh.headers)) {
      a.sh.headers.splice(b.c1, count);
    }
    t.rows.forEach(function (rw) { if (rw.length > b.c1) rw.splice(b.c1, count); });
    a.c.saveWorkbook(a.wb);
    toast('Deleted ' + count + ' column(s)');
  }

  function shiftCells(dir) {
    var a = getActive(); if (!a) return;
    var b = getRangeBounds(a.sel);
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var off = getHeaderRowOffset(a);
    if (dir === 'right') {
      for (var r = b.r1; r <= b.r2; r++) {
        var idx = a.wb.sheetMode === 'grid' ? r - off : r;
        if (idx < 0) continue;
        ensureSize(t, idx, b.c1);
        for (var k = b.c1; k <= b.c2; k++) t.rows[idx].splice(b.c1, 0, { v: '' });
      }
    } else if (dir === 'left') {
      for (var r2 = b.r1; r2 <= b.r2; r2++) {
        var idx2 = a.wb.sheetMode === 'grid' ? r2 - off : r2;
        if (idx2 < 0 || !t.rows[idx2]) continue;
        t.rows[idx2].splice(b.c1, b.c2 - b.c1 + 1);
      }
    } else if (dir === 'down') {
      for (var c = b.c1; c <= b.c2; c++) {
        var idxS = Math.max(0, a.wb.sheetMode === 'grid' ? b.r1 - off : b.r1);
        for (var ri = t.rows.length - 1; ri >= idxS; ri--) {
          ensureSize(t, ri + 1, c);
          t.rows[ri + 1][c] = clone(norm(t.rows[ri][c]));
        }
        ensureSize(t, idxS, c);
        t.rows[idxS][c] = { v: '' };
      }
    } else if (dir === 'up') {
      for (var c2 = b.c1; c2 <= b.c2; c2++) {
        var idxU = Math.max(0, a.wb.sheetMode === 'grid' ? b.r1 - off : b.r1);
        var span = b.r2 - b.r1 + 1;
        for (var ru = idxU; ru < t.rows.length; ru++) {
          ensureSize(t, ru, c2);
          t.rows[ru][c2] = (t.rows[ru + span] && t.rows[ru + span][c2]) ? clone(norm(t.rows[ru + span][c2])) : { v: '' };
        }
      }
    }
    a.c.saveWorkbook(a.wb);
    toast('Shifted cells ' + dir);
  }

  function moveRowOrCol(dir) {
    var a = getActive(); if (!a) return;
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var off = getHeaderRowOffset(a);
    var r = Math.min(a.sel.r1, a.sel.r2);
    var c = Math.min(a.sel.c1, a.sel.c2);
    if (dir === 'up' || dir === 'down') {
      var idx = a.wb.sheetMode === 'grid' ? r - off : r;
      var target = dir === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || target < 0 || idx >= t.rows.length || target >= t.rows.length) return;
      var tmp = t.rows[idx]; t.rows[idx] = t.rows[target]; t.rows[target] = tmp;
      a.c.setSelection(dir === 'up' ? r - 1 : r + 1, c);
    } else {
      var tc = dir === 'left' ? c - 1 : c + 1;
      if (tc < 0) return;
      if (a.wb.sheetMode === 'grid' && Array.isArray(a.sh.headers)) {
        while (a.sh.headers.length <= Math.max(c, tc)) a.sh.headers.push('');
        var th = a.sh.headers[c]; a.sh.headers[c] = a.sh.headers[tc]; a.sh.headers[tc] = th;
      }
      t.rows.forEach(function (rw) {
        while (rw.length <= Math.max(c, tc)) rw.push({ v: '' });
        var tmpc = rw[c]; rw[c] = rw[tc]; rw[tc] = tmpc;
      });
      a.c.setSelection(r, tc);
    }
    a.c.saveWorkbook(a.wb);
  }

  /* ── Sort Sheet / Range / Randomise ── */
  function sortRows(asc, rangeOnly) {
    var a = getActive(); if (!a) return;
    var b = getRangeBounds(a.sel);
    var col = b.c1;
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var off = getHeaderRowOffset(a);
    var start = rangeOnly ? Math.max(0, a.wb.sheetMode === 'grid' ? b.r1 - off : b.r1) : 0;
    var end = rangeOnly ? Math.min(t.rows.length, (a.wb.sheetMode === 'grid' ? b.r2 - off : b.r2) + 1) : t.rows.length;
    var slice = t.rows.slice(start, end);
    slice.sort(function (ra, rb) {
      var va = norm((ra || [])[col]).v || '';
      var vb = norm((rb || [])[col]).v || '';
      var na = toNum(va), nb = toNum(vb);
      if (na !== null && nb !== null) return asc ? na - nb : nb - na;
      return asc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
    });
    Array.prototype.splice.apply(t.rows, [start, slice.length].concat(slice));
    a.c.saveWorkbook(a.wb);
    toast('Sorted ' + (rangeOnly ? 'range' : 'column ' + colLetter(col)) + (asc ? ' A → Z' : ' Z → A'));
  }

  function randomiseRange() {
    var a = getActive(); if (!a) return;
    var b = getRangeBounds(a.sel);
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var off = getHeaderRowOffset(a);
    var s = Math.max(0, a.wb.sheetMode === 'grid' ? b.r1 - off : b.r1);
    var e = Math.min(t.rows.length - 1, a.wb.sheetMode === 'grid' ? b.r2 - off : b.r2);
    for (var i = e; i > s; i--) {
      var j = s + Math.floor(Math.random() * (i - s + 1));
      var tmp = t.rows[i]; t.rows[i] = t.rows[j]; t.rows[j] = tmp;
    }
    a.c.saveWorkbook(a.wb);
    toast('Randomised rows ' + (s + 1) + '–' + (e + 1));
  }

  /* ── Data Clean-up ── */
  function removeDuplicates() {
    var a = getActive(); if (!a) return;
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var seen = {}, before = t.rows.length;
    t.rows = t.rows.filter(function (rw) {
      var key = (rw || []).map(function (cl) { return String(norm(cl).v || '').trim().toLowerCase(); }).join('\u0001');
      if (key.replace(/\u0001/g, '') === '') return true;
      if (seen[key]) return false;
      seen[key] = true; return true;
    });
    var removed = before - t.rows.length;
    a.c.saveWorkbook(a.wb);
    toast(removed ? ('Removed ' + removed + ' duplicate row(s)!') : 'No duplicate rows found.');
  }

  function trimWhitespaceAll() {
    var a = getActive(); if (!a) return;
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var fixed = 0;
    t.rows.forEach(function (rw) {
      (rw || []).forEach(function (cl, i) {
        var o = norm(cl);
        var nv = String(o.v || '').trim().replace(/\s{2,}/g, ' ');
        if (nv !== o.v) { o.v = nv; rw[i] = o; fixed++; }
      });
    });
    a.c.saveWorkbook(a.wb);
    toast('Trimmed whitespace in ' + fixed + ' cell(s).');
  }

  /* ── Modals (Reusable clean dialog helper) ── */
  function showModal(title, html, confirmText, onConfirm, wide) {
    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: title,
        body: '<div class="gs-modal-body' + (wide ? ' gs-modal-wide' : '') + '">' + html + '</div>',
        confirmText: confirmText || 'Apply',
        onConfirm: onConfirm || function () {}
      });
    }
  }

  /* ── 1. Find and Replace (Ctrl+H) ── */
  function openFindReplaceModal() {
    var a = getActive(); if (!a) return;
    showModal('Find and Replace (Ctrl+H)',
      '<div class="gs-form-grid">' +
        '<label>Find</label><input id="gs-fr-find" class="modal-table-input" placeholder="Search text..." />' +
        '<label>Replace with</label><input id="gs-fr-rep" class="modal-table-input" placeholder="Replacement..." />' +
        '<label></label><div style="display:flex; gap:14px; font-size:12px;">' +
          '<label style="display:flex; align-items:center; gap:5px;"><input type="checkbox" id="gs-fr-case" /> Match case</label>' +
          '<label style="display:flex; align-items:center; gap:5px;"><input type="checkbox" id="gs-fr-entire" /> Entire cell</label>' +
        '</div>' +
      '</div>',
      'Replace All',
      function () {
        var find = document.getElementById('gs-fr-find').value;
        var rep = document.getElementById('gs-fr-rep').value;
        var cs = document.getElementById('gs-fr-case').checked;
        var ent = document.getElementById('gs-fr-entire').checked;
        if (!find) return;
        a.c.pushUndoState(a.wb);
        var t = materialize(a);
        var count = 0;
        var re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), cs ? 'g' : 'gi');
        t.rows.forEach(function (rw) {
          (rw || []).forEach(function (cl, ci) {
            var o = norm(cl);
            var v = String(o.v || '');
            var nv = ent ? ((cs ? v === find : v.toLowerCase() === find.toLowerCase()) ? rep : v) : v.replace(re, rep);
            if (nv !== v) { o.v = nv; rw[ci] = o; count++; }
          });
        });
        a.c.saveWorkbook(a.wb);
        toast('Replaced ' + count + ' occurrence(s).');
      }
    );
    setTimeout(function () { var f = document.getElementById('gs-fr-find'); if (f) f.focus(); }, 60);
  }

  /* ── 2. Insert Link (Ctrl+K) ── */
  function openLinkModal() {
    var a = getActive(); if (!a) return;
    var cur = norm((a.mat.rows[a.sel.r1] || [])[a.sel.c1]);
    showModal('Insert Link (Ctrl+K)',
      '<div class="gs-form-grid">' +
        '<label>Display Text</label><input id="gs-lk-txt" class="modal-table-input" value="' + esc(cur.v || '') + '" />' +
        '<label>URL / Email</label><input id="gs-lk-url" class="modal-table-input" value="' + esc(cur.link || '') + '" placeholder="https://example.com" />' +
      '</div>',
      'Save Link',
      function () {
        var txt = document.getElementById('gs-lk-txt').value;
        var url = document.getElementById('gs-lk-url').value.trim();
        a.c.writeCellChange(a.wb, a.sh, a.mat, a.sel.r1, a.sel.c1, function (cell) {
          cell.v = txt || url;
          cell.link = url;
        });
      }
    );
  }

  /* ── 3. Comment (Ctrl+Alt+M) & Note (Shift+F2) ── */
  function openCommentModal() {
    var a = getActive(); if (!a) return;
    var cur = norm((a.mat.rows[a.sel.r1] || [])[a.sel.c1]);
    var list = Array.isArray(cur.comments) ? cur.comments : [];
    var threadHtml = list.length ? list.map(function (cm) {
      return '<div class="gs-comment-item"><strong>' + esc(cm.author || 'User') + '</strong> <span style="color:#64748b;font-size:11px;">' + esc(cm.date || '') + '</span><div>' + esc(cm.text) + '</div></div>';
    }).join('') : '<div style="color:#64748b;font-size:12px;">No comments yet on ' + cellRef(a.sel.r1, a.sel.c1) + '.</div>';
    showModal('Comments on ' + cellRef(a.sel.r1, a.sel.c1) + ' (Ctrl+Alt+M)',
      '<div style="display:grid; gap:10px;">' + threadHtml +
      '<textarea id="gs-cm-input" class="modal-table-input" style="min-height:68px;padding:8px 10px;" placeholder="Add a comment..."></textarea></div>',
      'Post Comment',
      function () {
        var txt = (document.getElementById('gs-cm-input').value || '').trim();
        if (!txt) return;
        var u = a.c.getUser();
        a.c.writeCellChange(a.wb, a.sh, a.mat, a.sel.r1, a.sel.c1, function (cell) {
          cell.comments = Array.isArray(cell.comments) ? cell.comments : [];
          cell.comments.push({ author: u.name || 'User', date: new Date().toLocaleString('en-IN'), text: txt });
        });
        toast('Comment added.');
      }
    );
  }

  function openNoteModal() {
    var a = getActive(); if (!a) return;
    var cur = norm((a.mat.rows[a.sel.r1] || [])[a.sel.c1]);
    showModal('Cell Note — ' + cellRef(a.sel.r1, a.sel.c1) + ' (Shift+F2)',
      '<textarea id="gs-nt-input" class="modal-table-input" style="width:100%;min-height:90px;padding:8px 10px;" placeholder="Enter a quick note...">' + esc(cur.comment || '') + '</textarea>',
      'Save Note',
      function () {
        var txt = document.getElementById('gs-nt-input').value.trim();
        a.c.writeCellChange(a.wb, a.sh, a.mat, a.sel.r1, a.sel.c1, function (cell) { cell.comment = txt; });
      }
    );
  }

  /* ── 4. Tick Box / Drop-down / Emoji / Smart Chips ── */
  function insertTickBox() {
    var a = getActive(); if (!a) return;
    a.c.applyStyleToSelection(function (cell) {
      cell.type = 'checkbox';
      if (cell.v !== 'TRUE' && cell.v !== 'FALSE') cell.v = 'FALSE';
    });
    toast('Inserted Tick box');
  }

  function openDropdownModal() {
    var a = getActive(); if (!a) return;
    var cur = norm((a.mat.rows[a.sel.r1] || [])[a.sel.c1]);
    var curOpts = Array.isArray(cur.options) ? cur.options.join(', ') : 'New, In Progress, Done, Blocked';
    showModal('Insert Drop-down / Data Validation',
      '<div class="gs-form-grid">' +
        '<label>Options (comma separated)</label><input id="gs-dd-opts" class="modal-table-input" value="' + esc(curOpts) + '" />' +
        '<label>Default Value</label><input id="gs-dd-def" class="modal-table-input" value="' + esc(cur.v || '') + '" placeholder="Optional..." />' +
      '</div>',
      'Apply Drop-down',
      function () {
        var opts = (document.getElementById('gs-dd-opts').value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        var def = document.getElementById('gs-dd-def').value.trim();
        if (!opts.length) return;
        a.c.applyStyleToSelection(function (cell) {
          cell.type = 'dropdown';
          cell.options = opts;
          if (def) cell.v = def;
        });
        toast('Applied drop-down (' + opts.length + ' options)');
      }
    );
  }

  function openEmojiModal() {
    var a = getActive(); if (!a) return;
    var emojis = ['✅','❌','⚠️','🔥','⭐','🚀','💡','📌','📞','📧','💰','📈','📉','🟢','🟡','🔴','🔵','⏳','🎯','🏆','📋','🤝','💼','🎉','👍','👎','🔒','🔓','📅','⏰'];
    showModal('Insert Emoji',
      '<div class="gs-emoji-grid">' + emojis.map(function (em) {
        return '<button type="button" class="gs-emoji-btn" data-em="' + em + '">' + em + '</button>';
      }).join('') + '</div>',
      'Close', function () {}
    );
    setTimeout(function () {
      document.querySelectorAll('.gs-emoji-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var em = btn.getAttribute('data-em');
          a.c.writeCellChange(a.wb, a.sh, a.mat, a.sel.r1, a.sel.c1, function (cell) {
            cell.v = (cell.v ? cell.v + ' ' : '') + em;
          });
          var cb = document.querySelector('.modal-close-btn'); if (cb) cb.click();
        });
      });
    }, 30);
  }

  function openSmartChipModal(kind) {
    var a = getActive(); if (!a) return;
    if (kind === 'clear') {
      a.c.applyStyleToSelection(function (cell) { delete cell.chip; });
      return;
    }
    if (kind === 'date') {
      showModal('Insert Date Chip',
        '<input type="date" id="gs-sc-date" class="modal-table-input" style="padding:8px 12px;" value="' + new Date().toISOString().slice(0, 10) + '" />',
        'Insert Date',
        function () {
          var v = document.getElementById('gs-sc-date').value;
          a.c.applyStyleToSelection(function (cell) { cell.v = v; cell.chip = 'date'; });
        }
      );
      return;
    }
    if (kind === 'people') {
      var emps = [];
      try { emps = JSON.parse(localStorage.getItem('verde_os_team_employees') || '[]'); } catch (e) {}
      var names = emps.map(function (e) { return e && e.name; }).filter(Boolean);
      if (!names.length) names = ['Shahim KP', 'Rahan Kv', 'Midhul Binsal'];
      showModal('Insert People Smart Chip',
        '<select id="gs-sc-person" class="modal-table-input" style="padding:8px 12px;">' + names.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('') + '</select>',
        'Insert Chip',
        function () {
          var v = document.getElementById('gs-sc-person').value;
          a.c.applyStyleToSelection(function (cell) { cell.v = v; cell.chip = 'person'; });
        }
      );
      return;
    }
    if (kind === 'status') {
      showModal('Insert Status Chip',
        '<select id="gs-sc-status" class="modal-table-input" style="padding:8px 12px;"><option>New</option><option>In Progress</option><option>Review</option><option>Completed</option><option>Won</option><option>Lost</option><option>Blocked</option></select>',
        'Insert Chip',
        function () {
          var v = document.getElementById('gs-sc-status').value;
          a.c.applyStyleToSelection(function (cell) { cell.v = v; cell.chip = 'status'; });
        }
      );
    }
  }

  /* ── 5. Chart Builder (SVG Bar / Line / Pie + PNG Export) ── */
  function openChartModal() {
    var a = getActive(); if (!a) return;
    var b = getRangeBounds(a.sel);
    var labels = [], values = [];
    for (var r = b.r1; r <= b.r2; r++) {
      var lbl = norm((a.mat.rows[r] || [])[b.c1]).v || ('Row ' + (r + 1));
      var valRaw = b.c2 > b.c1 ? norm((a.mat.rows[r] || [])[b.c2]).v : norm((a.mat.rows[r] || [])[b.c1]).v;
      var nv = toNum(valRaw);
      if (nv !== null) { labels.push(lbl); values.push(nv); }
    }
    if (!values.length) {
      // Fallback: scan first 15 rows for any label + numeric column
      for (var r2 = 1; r2 < Math.min(a.mat.rows.length, 20); r2++) {
        var rw = a.mat.rows[r2] || [];
        for (var c2 = 0; c2 < rw.length; c2++) {
          var n2 = toNum(norm(rw[c2]).v);
          if (n2 !== null) { labels.push(norm(rw[0]).v || ('R' + (r2 + 1))); values.push(n2); break; }
        }
      }
    }
    if (!values.length) { toast('Select a range with numbers to build a chart.', 'info'); return; }

    var colors = ['#2563eb','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#ec4899','#14b8a6'];
    function renderSvg(type) {
      var W = 520, H = 260, pad = 42, maxV = Math.max.apply(null, values) || 1;
      if (type === 'pie') {
        var sum = values.reduce(function (x, y) { return x + Math.max(0, y); }, 0) || 1;
        var ang = -Math.PI / 2, cx = 140, cy = 130, R = 95;
        var paths = values.map(function (v, i) {
          var slice = (Math.max(0, v) / sum) * Math.PI * 2;
          var x1 = cx + R * Math.cos(ang), y1 = cy + R * Math.sin(ang);
          ang += slice;
          var x2 = cx + R * Math.cos(ang), y2 = cy + R * Math.sin(ang);
          var lg = slice > Math.PI ? 1 : 0;
          return '<path d="M' + cx + ',' + cy + ' L' + x1.toFixed(1) + ',' + y1.toFixed(1) + ' A' + R + ',' + R + ' 0 ' + lg + ',1 ' + x2.toFixed(1) + ',' + y2.toFixed(1) + ' Z" fill="' + colors[i % colors.length] + '" />';
        }).join('');
        var legend = labels.slice(0, 8).map(function (lb, i) {
          return '<g transform="translate(270,' + (34 + i * 24) + ')"><rect width="12" height="12" rx="3" fill="' + colors[i % colors.length] + '"/><text x="18" y="10" font-size="11" fill="#334155">' + esc(lb.slice(0, 22)) + ' (' + values[i] + ')</text></g>';
        }).join('');
        return '<svg id="gs-chart-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:8px;">' + paths + legend + '</svg>';
      }
      var bw = Math.max(12, Math.floor((W - pad * 2) / values.length) - 8);
      if (type === 'line') {
        var pts = values.map(function (v, i) {
          var x = pad + (i + 0.5) * ((W - pad * 2) / values.length);
          var y = H - pad - (v / maxV) * (H - pad * 2);
          return x.toFixed(1) + ',' + y.toFixed(1);
        }).join(' ');
        var dots = values.map(function (v, i) {
          var x = pad + (i + 0.5) * ((W - pad * 2) / values.length);
          var y = H - pad - (v / maxV) * (H - pad * 2);
          return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="#2563eb"/><text x="' + x.toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="9" fill="#475569">' + esc(labels[i].slice(0, 8)) + '</text>';
        }).join('');
        return '<svg id="gs-chart-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:8px;"><line x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '" stroke="#cbd5e1"/><polyline fill="none" stroke="#2563eb" stroke-width="2.5" points="' + pts + '"/>' + dots + '</svg>';
      }
      var bars = values.map(function (v, i) {
        var x = pad + i * ((W - pad * 2) / values.length) + 4;
        var h = Math.max(2, (v / maxV) * (H - pad * 2));
        var y = H - pad - h;
        return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw + '" height="' + h.toFixed(1) + '" rx="4" fill="' + colors[i % colors.length] + '"/><text x="' + (x + bw / 2).toFixed(1) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" font-size="9" fill="#334155">' + v + '</text><text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 14) + '" text-anchor="middle" font-size="9" fill="#475569">' + esc(labels[i].slice(0, 8)) + '</text>';
      }).join('');
      return '<svg id="gs-chart-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:8px;"><line x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '" stroke="#cbd5e1"/>' + bars + '</svg>';
    }

    showModal('Chart Builder',
      '<div style="display:flex;gap:8px;margin-bottom:10px;">' +
        '<select id="gs-ch-type" class="modal-table-input" style="max-width:180px;padding:6px 10px;"><option value="bar">Bar / Column Chart</option><option value="line">Line Chart</option><option value="pie">Pie Chart</option></select>' +
      '</div><div id="gs-ch-stage">' + renderSvg('bar') + '</div>',
      'Download PNG',
      function () {
        var svg = document.getElementById('gs-chart-svg');
        if (!svg) return;
        var xml = new XMLSerializer().serializeToString(svg);
        var img = new Image();
        img.onload = function () {
          var cv = document.createElement('canvas'); cv.width = 1040; cv.height = 520;
          var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
          var link = document.createElement('a'); link.download = 'verde-chart.png'; link.href = cv.toDataURL('image/png'); link.click();
        };
        img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(xml)));
      }, true
    );
    setTimeout(function () {
      var sel = document.getElementById('gs-ch-type');
      if (sel) sel.addEventListener('change', function () {
        var st = document.getElementById('gs-ch-stage');
        if (st) st.innerHTML = renderSvg(sel.value);
      });
    }, 30);
  }

  /* ── 6. Pivot Table Generator ── */
  function openPivotModal() {
    var a = getActive(); if (!a) return;
    var headers = (a.mat.rows[0] || []).map(function (c, i) { return norm(c).v || colLetter(i); });
    var opts = headers.map(function (h, i) { return '<option value="' + i + '">' + esc(h) + '</option>'; }).join('');
    showModal('Create Pivot Table (New Sheet Tab)',
      '<div class="gs-form-grid">' +
        '<label>Group Rows By</label><select id="gs-pv-row" class="modal-table-input">' + opts + '</select>' +
        '<label>Value Column</label><select id="gs-pv-val" class="modal-table-input">' + opts + '</select>' +
        '<label>Summarize By</label><select id="gs-pv-agg" class="modal-table-input"><option value="COUNT">COUNT</option><option value="SUM">SUM</option><option value="AVERAGE">AVERAGE</option></select>' +
      '</div>',
      'Create Pivot Sheet',
      function () {
        var ri = parseInt(document.getElementById('gs-pv-row').value, 10) || 0;
        var vi = parseInt(document.getElementById('gs-pv-val').value, 10) || 0;
        var agg = document.getElementById('gs-pv-agg').value;
        var groups = {};
        for (var r = 1; r < a.mat.rows.length; r++) {
          var rw = a.mat.rows[r] || [];
          var k = norm(rw[ri]).v || '(Blank)';
          if (!groups[k]) groups[k] = { count: 0, sum: 0, numCount: 0 };
          groups[k].count++;
          var nv = toNum(norm(rw[vi]).v);
          if (nv !== null) { groups[k].sum += nv; groups[k].numCount++; }
        }
        var pRows = Object.keys(groups).map(function (k) {
          var g = groups[k];
          var val = agg === 'COUNT' ? g.count : (agg === 'SUM' ? g.sum : (g.numCount ? (g.sum / g.numCount).toFixed(2) : 0));
          return [{ v: k }, { v: String(val) }];
        });
        a.wb.sheets.push({
          id: 'SH-' + Date.now(),
          name: 'Pivot - ' + (headers[ri] || 'Col').slice(0, 12),
          headers: [headers[ri] || 'Category', agg + ' of ' + (headers[vi] || 'Value')],
          rows: pRows
        });
        a.c.saveWorkbook(a.wb);
        toast('Pivot table tab created!');
      }
    );
  }

  /* ── 7. Pre-built Tables & Generate Table ── */
  function insertPrebuiltTable(kind) {
    var a = getActive(); if (!a) return;
    var templates = {
      leads: { name: 'Leads Pipeline', headers: ['Company', 'Contact', 'Email', 'Phone', 'Location', 'Status', 'Value'], rows: [['Example Corp', 'Alex', 'alex@example.com', '+971 50 000 0000', 'Dubai', 'New', '5000']] },
      tasks: { name: 'Project Tasks', headers: ['Task', 'Owner', 'Priority', 'Status', 'Due Date', 'Notes'], rows: [['Kickoff Call', 'Shahim KP', 'High', 'In Progress', new Date().toISOString().slice(0, 10), '']] },
      sales: { name: 'Sales Tracker', headers: ['Month', 'Target', 'Actual', 'Variance', 'Owner'], rows: [['December', '100000', '85000', '=C2-B2', 'Sales Team']] },
      expenses: { name: 'Expense Sheet', headers: ['Date', 'Category', 'Description', 'Vendor', 'Amount', 'Status'], rows: [[new Date().toISOString().slice(0, 10), 'Software', 'Subscription', 'Vendor', '1500', 'Paid']] }
    };
    var tpl = templates[kind] || templates.leads;
    a.c.pushUndoState(a.wb);
    a.wb.sheets.push({
      id: 'SH-' + Date.now(),
      name: tpl.name,
      headers: tpl.headers,
      rows: tpl.rows.map(function (r) { return r.map(function (v) { return { v: v }; }); }),
      alternatingColor: '#eff6ff',
      freezeRows: 1
    });
    a.c.setActiveSheetIdx(a.wb.sheets.length - 1);
    a.c.saveWorkbook(a.wb);
    toast('Inserted pre-built table: ' + tpl.name);
  }

  /* ── 8. Image & Drawing Modals ── */
  function openImageModal() {
    var a = getActive(); if (!a) return;
    showModal('Insert Image in Cell',
      '<div class="gs-form-grid">' +
        '<label>Image URL</label><input id="gs-img-url" class="modal-table-input" placeholder="https://..." />' +
        '<label>Or Upload</label><input type="file" id="gs-img-file" accept="image/*" />' +
      '</div>',
      'Insert Image',
      function () {
        var url = (document.getElementById('gs-img-url').value || '').trim();
        var fileInp = document.getElementById('gs-img-file');
        if (fileInp && fileInp.files && fileInp.files[0]) {
          var rd = new FileReader();
          rd.onload = function (ev) {
            a.c.writeCellChange(a.wb, a.sh, a.mat, a.sel.r1, a.sel.c1, function (cell) { cell.image = ev.target.result; cell.v = '[Image]'; });
          };
          rd.readAsDataURL(fileInp.files[0]);
        } else if (url) {
          a.c.writeCellChange(a.wb, a.sh, a.mat, a.sel.r1, a.sel.c1, function (cell) { cell.image = url; cell.v = '[Image]'; });
        }
      }
    );
  }

  function openDrawingModal() {
    var a = getActive(); if (!a) return;
    showModal('Insert Drawing',
      '<div><div style="display:flex;gap:8px;margin-bottom:8px;align-items:center;"><input type="color" id="gs-dr-col" value="#1e293b" /><input type="range" id="gs-dr-size" min="1" max="12" value="3" /><button type="button" class="btn btn-ghost btn-sm" id="gs-dr-clr">Clear</button></div>' +
      '<canvas id="gs-dr-canvas" width="460" height="220" style="border:1px solid #cbd5e1;border-radius:8px;background:#fff;cursor:crosshair;width:100%;"></canvas></div>',
      'Insert Drawing',
      function () {
        var cv = document.getElementById('gs-dr-canvas');
        if (!cv) return;
        a.c.writeCellChange(a.wb, a.sh, a.mat, a.sel.r1, a.sel.c1, function (cell) {
          cell.image = cv.toDataURL('image/png');
          cell.v = '[Drawing]';
        });
      }, true
    );
    setTimeout(function () {
      var cv = document.getElementById('gs-dr-canvas'); if (!cv) return;
      var cx = cv.getContext('2d'), drawing = false;
      var getPos = function (e) { var rect = cv.getBoundingClientRect(); return { x: (e.clientX - rect.left) * (cv.width / rect.width), y: (e.clientY - rect.top) * (cv.height / rect.height) }; };
      cv.addEventListener('mousedown', function (e) { drawing = true; var p = getPos(e); cx.beginPath(); cx.moveTo(p.x, p.y); cx.strokeStyle = document.getElementById('gs-dr-col').value; cx.lineWidth = parseInt(document.getElementById('gs-dr-size').value, 10) || 3; cx.lineCap = 'round'; });
      cv.addEventListener('mousemove', function (e) { if (!drawing) return; var p = getPos(e); cx.lineTo(p.x, p.y); cx.stroke(); });
      document.addEventListener('mouseup', function () { drawing = false; });
      var clr = document.getElementById('gs-dr-clr'); if (clr) clr.addEventListener('click', function () { cx.clearRect(0, 0, cv.width, cv.height); });
    }, 40);
  }

  /* ── 9. Conditional Formatting / Alternating Colours / Theme ── */
  function openCondFormatModal() {
    var a = getActive(); if (!a) return;
    a.sh.condRules = Array.isArray(a.sh.condRules) ? a.sh.condRules : [];
    var existing = a.sh.condRules.map(function (rl, i) {
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;font-size:12px;">' +
        '<span>' + esc((rl.range || 'All') + ': ' + rl.op + ' ' + (rl.value || '')) + '</span>' +
        '<span style="background:' + esc(rl.bg) + ';color:' + esc(rl.color) + ';padding:2px 8px;border-radius:4px;">Sample</span>' +
        '<button type="button" data-del-cf="' + i + '" style="border:none;background:none;color:#dc2626;cursor:pointer;">&times;</button></div>';
    }).join('');
    showModal('Conditional Formatting',
      '<div style="display:grid;gap:10px;">' + (existing || '<div style="color:#64748b;font-size:12px;">No rules yet.</div>') +
      '<div class="gs-form-grid">' +
        '<label>Range (blank = all)</label><input id="gs-cf-rng" class="modal-table-input" placeholder="e.g. B2:B50" />' +
        '<label>Condition</label><select id="gs-cf-op" class="modal-table-input"><option value="contains">Text contains</option><option value="equals">Is equal to</option><option value="gt">Greater than</option><option value="lt">Less than</option><option value="empty">Is empty</option><option value="not_empty">Is not empty</option></select>' +
        '<label>Value</label><input id="gs-cf-val" class="modal-table-input" placeholder="Value..." />' +
        '<label>Highlight Fill</label><input type="color" id="gs-cf-bg" value="#fef08a" />' +
        '<label>Text Color</label><input type="color" id="gs-cf-fg" value="#854d0e" />' +
      '</div></div>',
      'Add Rule',
      function () {
        a.sh.condRules.push({
          range: document.getElementById('gs-cf-rng').value.trim(),
          op: document.getElementById('gs-cf-op').value,
          value: document.getElementById('gs-cf-val').value,
          bg: document.getElementById('gs-cf-bg').value,
          color: document.getElementById('gs-cf-fg').value
        });
        a.c.saveWorkbook(a.wb);
        toast('Conditional formatting rule added.');
      }
    );
    setTimeout(function () {
      document.querySelectorAll('[data-del-cf]').forEach(function (b) {
        b.addEventListener('click', function () {
          a.sh.condRules.splice(parseInt(b.getAttribute('data-del-cf'), 10), 1);
          a.c.saveWorkbook(a.wb);
          var cb = document.querySelector('.modal-close-btn'); if (cb) cb.click();
        });
      });
    }, 30);
  }

  function openAltColorsModal() {
    var a = getActive(); if (!a) return;
    var palettes = [
      { label: 'None', v: '' },
      { label: 'Google Green', v: '#e6f4ea' },
      { label: 'Ice Blue', v: '#eff6ff' },
      { label: 'Soft Gray', v: '#f8fafc' },
      { label: 'Warm Sand', v: '#fef9e7' },
      { label: 'Soft Rose', v: '#fdf2f8' },
      { label: 'Soft Violet', v: '#f5f3ff' }
    ];
    showModal('Alternating Colours',
      '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">' + palettes.map(function (p) {
        return '<button type="button" class="gs-pal-btn" data-alt="' + p.v + '" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;background:' + (p.v || '#ffffff') + ';cursor:pointer;font-weight:700;">' + p.label + '</button>';
      }).join('') + '</div>',
      'Close', function () {}
    );
    setTimeout(function () {
      document.querySelectorAll('[data-alt]').forEach(function (b) {
        b.addEventListener('click', function () {
          a.sh.alternatingColor = b.getAttribute('data-alt');
          a.c.saveWorkbook(a.wb);
          var cb = document.querySelector('.modal-close-btn'); if (cb) cb.click();
        });
      });
    }, 30);
  }

  function convertToTable() {
    var a = getActive(); if (!a) return;
    var b = getRangeBounds(a.sel);
    a.c.pushUndoState(a.wb);
    var t = materialize(a);
    var off = getHeaderRowOffset(a);
    for (var c = b.c1; c <= b.c2; c++) {
      if (a.wb.sheetMode === 'grid' && b.r1 === 0 && off === 1) continue;
      var hi = a.wb.sheetMode === 'grid' ? b.r1 - off : b.r1;
      if (hi >= 0) {
        ensureSize(t, hi, c);
        var hCell = norm(t.rows[hi][c]);
        hCell.bg = '#1F3864'; hCell.color = '#FFFFFF'; hCell.bold = true; hCell.border = 'all';
        t.rows[hi][c] = hCell;
      }
    }
    for (var r = b.r1 + 1; r <= b.r2; r++) {
      var ri = a.wb.sheetMode === 'grid' ? r - off : r;
      if (ri < 0) continue;
      for (var col = b.c1; col <= b.c2; col++) {
        ensureSize(t, ri, col);
        var cell = norm(t.rows[ri][col]);
        cell.border = 'all';
        if ((r - b.r1) % 2 === 0 && !cell.bg) cell.bg = '#f8fafc';
        t.rows[ri][col] = cell;
      }
    }
    a.sh.filterEnabled = true;
    a.c.saveWorkbook(a.wb);
    toast('Converted selection to styled table!');
  }

  /* ── 10. Analyse Data / Column Stats / Split / Extract / ERP Connectors ── */
  function openStatsModal(singleCol) {
    var a = getActive(); if (!a) return;
    var col = Math.min(a.sel.c1, a.sel.c2);
    var header = norm((a.mat.rows[0] || [])[col]).v || ('Col ' + colLetter(col));
    var vals = [];
    for (var r = 1; r < a.mat.rows.length; r++) vals.push(norm((a.mat.rows[r] || [])[col]).v || '');
    var nonEmpty = vals.filter(Boolean);
    var nums = nonEmpty.map(toNum).filter(function (n) { return n !== null; });
    var freq = {};
    nonEmpty.forEach(function (v) { freq[v] = (freq[v] || 0) + 1; });
    var top = Object.keys(freq).sort(function (x, y) { return freq[y] - freq[x]; }).slice(0, 6);
    var sum = nums.reduce(function (x, y) { return x + y; }, 0);
    showModal(singleCol ? ('Column Stats — ' + header) : 'Analyse Data Summary',
      '<div style="display:grid;gap:8px;font-size:12.5px;">' +
        '<div><strong>Rows:</strong> ' + Math.max(0, a.mat.rows.length - 1) + ' &nbsp;|&nbsp; <strong>Non-empty:</strong> ' + nonEmpty.length + ' &nbsp;|&nbsp; <strong>Empty:</strong> ' + (vals.length - nonEmpty.length) + ' &nbsp;|&nbsp; <strong>Unique:</strong> ' + Object.keys(freq).length + '</div>' +
        (nums.length ? ('<div><strong>Sum:</strong> ' + sum.toFixed(2) + ' &nbsp;|&nbsp; <strong>Avg:</strong> ' + (sum / nums.length).toFixed(2) + ' &nbsp;|&nbsp; <strong>Min:</strong> ' + Math.min.apply(null, nums) + ' &nbsp;|&nbsp; <strong>Max:</strong> ' + Math.max.apply(null, nums) + '</div>') : '') +
        '<div style="font-weight:700;margin-top:6px;">Top Values</div>' +
        top.map(function (k) {
          var pct = Math.round((freq[k] / Math.max(1, nonEmpty.length)) * 100);
          return '<div style="display:flex;align-items:center;gap:8px;"><span style="width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(k) + '</span><div style="flex:1;height:8px;background:#e2e8f0;border-radius:4px;"><div style="width:' + pct + '%;height:100%;background:#2563eb;border-radius:4px;"></div></div><span>' + freq[k] + '</span></div>';
        }).join('') +
      '</div>',
      'Close', function () {}
    );
  }

  function splitTextToColumns() {
    var a = getActive(); if (!a) return;
    showModal('Split Text to Columns',
      '<div class="gs-form-grid"><label>Separator</label><select id="gs-sp-sep" class="modal-table-input"><option value=",">Comma (,)</option><option value=";">Semicolon (;)</option><option value=" ">Space</option><option value="|">Pipe (|)</option><option value="\t">Tab</option></select></div>',
      'Split',
      function () {
        var sep = document.getElementById('gs-sp-sep').value;
        var col = Math.min(a.sel.c1, a.sel.c2);
        a.c.pushUndoState(a.wb);
        var t = materialize(a);
        t.rows.forEach(function (rw) {
          if (!rw || !rw[col]) return;
          var parts = String(norm(rw[col]).v || '').split(sep).map(function (s) { return s.trim(); });
          parts.forEach(function (p, pi) {
            ensureSize(t, t.rows.indexOf(rw), col + pi);
            rw[col + pi] = { v: p };
          });
        });
        a.c.saveWorkbook(a.wb);
        toast('Split column ' + colLetter(col) + ' into separate columns!');
      }
    );
  }

  function openDataExtractionModal() {
    var a = getActive(); if (!a) return;
    showModal('Data Extraction',
      '<div class="gs-form-grid"><label>Extract Type</label><select id="gs-ex-type" class="modal-table-input"><option value="email">Emails</option><option value="url">Website URLs</option><option value="phone">Phone Numbers</option></select></div>',
      'Extract to Next Column',
      function () {
        var tp = document.getElementById('gs-ex-type').value;
        var re = tp === 'email' ? /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/ : (tp === 'url' ? /https?:\/\/\S+|www\.\S+/i : /\+?\d[\d\s\-()]{6,}\d/);
        var col = Math.min(a.sel.c1, a.sel.c2);
        a.c.pushUndoState(a.wb);
        var t = materialize(a);
        var hits = 0;
        t.rows.forEach(function (rw) {
          var v = norm((rw || [])[col]).v || '';
          var m = re.exec(v);
          if (m) {
            while (rw.length <= col + 1) rw.push({ v: '' });
            rw[col + 1] = { v: m[0] };
            hits++;
          }
        });
        a.c.saveWorkbook(a.wb);
        toast('Extracted ' + hits + ' ' + tp + '(s) into column ' + colLetter(col + 1));
      }
    );
  }

  function connectErpModule(mod) {
    var a = getActive(); if (!a) return;
    var keyMap = {
      leads: { key: 'verde_os_crm_leads', name: 'CRM Leads', headers: ['Name', 'Company', 'Email', 'Phone', 'Status', 'Source', 'Value'], map: function (r) { return [r.name, r.company, r.email, r.phone, r.status, r.source, r.value]; } },
      team: { key: 'verde_os_team_employees', name: 'Team Members', headers: ['ID', 'Name', 'Email', 'Role', 'Department', 'Phone', 'Status'], map: function (r) { return [r.id, r.name, r.email, r.role, r.department, r.phone, r.status]; } },
      projects: { key: 'verde_os_projects', name: 'ERP Projects', headers: ['ID', 'Name', 'Client', 'Status', 'Priority', 'Progress', 'Due Date'], map: function (r) { return [r.id, r.name, r.client, r.status, r.priority, r.progress, r.dueDate]; } },
      tasks: { key: 'verde_os_tasks', name: 'ERP Tasks', headers: ['ID', 'Title', 'Assignee', 'Status', 'Priority', 'Due Date'], map: function (r) { return [r.id, r.title, r.assignee, r.status, r.priority, r.dueDate]; } }
    };
    var cfg = keyMap[mod]; if (!cfg) return;
    var raw = [];
    try { raw = JSON.parse((window._verdeMemoryStorage && window._verdeMemoryStorage[cfg.key]) || localStorage.getItem(cfg.key) || '[]'); } catch (e) {}
    raw = (raw || []).filter(function (x) { return x && !x.isDeleted; });
    a.wb.sheets.push({
      id: 'SH-' + Date.now(),
      name: cfg.name,
      headers: cfg.headers,
      rows: raw.map(function (r) { return cfg.map(r).map(function (v) { return { v: String(v == null ? '' : v) }; }); }),
      freezeRows: 1,
      alternatingColor: '#f8fafc'
    });
    a.c.setActiveSheetIdx(a.wb.sheets.length - 1);
    a.c.saveWorkbook(a.wb);
    toast('Synced ' + raw.length + ' ' + cfg.name + ' rows into new tab!');
  }

  /* ── 11. Tools: Auto Form Generator / Named Ranges / Named Functions / Protect ── */
  function openCreateFormModal() {
    var a = getActive(); if (!a) return;
    var headers = (a.mat.rows[0] || []).map(function (c, i) { return norm(c).v || ('Column ' + colLetter(i)); });
    showModal('Quick Data Entry Form',
      '<div class="gs-form-grid">' + headers.map(function (h, i) {
        return '<label>' + esc(h) + '</label><input id="gs-fm-' + i + '" class="modal-table-input" />';
      }).join('') + '</div>',
      'Add Row',
      function () {
        a.c.pushUndoState(a.wb);
        var t = materialize(a);
        t.rows.push(headers.map(function (_, i) { return { v: (document.getElementById('gs-fm-' + i).value || '').trim() }; }));
        a.c.saveWorkbook(a.wb);
        toast('Row added via form!');
      }
    );
  }

  function openNamedRangesModal() {
    var a = getActive(); if (!a) return;
    a.wb.namedRanges = Array.isArray(a.wb.namedRanges) ? a.wb.namedRanges : [];
    var b = getRangeBounds(a.sel);
    var curRef = cellRef(b.r1, b.c1) + (b.r1 === b.r2 && b.c1 === b.c2 ? '' : ':' + cellRef(b.r2, b.c2));
    var listHtml = a.wb.namedRanges.map(function (nr, i) {
      return '<div style="display:flex;justify-content:space-between;font-size:12px;padding:4px 8px;background:#f8fafc;border-radius:5px;"><span><strong>' + esc(nr.name) + '</strong> → ' + esc(nr.range) + '</span><button type="button" data-del-nr="' + i + '" style="border:none;background:none;color:#dc2626;cursor:pointer;">&times;</button></div>';
    }).join('');
    showModal('Named Ranges',
      '<div style="display:grid;gap:8px;">' + (listHtml || '<div style="color:#64748b;font-size:12px;">No named ranges yet.</div>') +
      '<div class="gs-form-grid"><label>Name</label><input id="gs-nr-name" class="modal-table-input" placeholder="e.g. SalesTotal" /><label>Range</label><input id="gs-nr-ref" class="modal-table-input" value="' + curRef + '" /></div></div>',
      'Add Range',
      function () {
        var nm = document.getElementById('gs-nr-name').value.trim().replace(/\s+/g, '_');
        var rf = document.getElementById('gs-nr-ref').value.trim().toUpperCase();
        if (!nm || !rf) return;
        a.wb.namedRanges.push({ name: nm, range: rf });
        a.c.saveWorkbook(a.wb);
        toast('Added named range ' + nm + ' = ' + rf);
      }
    );
    setTimeout(function () {
      document.querySelectorAll('[data-del-nr]').forEach(function (b) {
        b.addEventListener('click', function () {
          a.wb.namedRanges.splice(parseInt(b.getAttribute('data-del-nr'), 10), 1);
          a.c.saveWorkbook(a.wb);
          var cb = document.querySelector('.modal-close-btn'); if (cb) cb.click();
        });
      });
    }, 30);
  }

  function openNamedFunctionsModal() {
    var a = getActive(); if (!a) return;
    a.wb.namedFunctions = Array.isArray(a.wb.namedFunctions) ? a.wb.namedFunctions : [];
    showModal('Named Functions',
      '<div class="gs-form-grid">' +
        '<label>Function Name</label><input id="gs-nf-name" class="modal-table-input" placeholder="e.g. WITHGST" />' +
        '<label>Param(s) comma sep</label><input id="gs-nf-params" class="modal-table-input" placeholder="x" />' +
        '<label>Formula Body</label><input id="gs-nf-body" class="modal-table-input" placeholder="=x*1.18" />' +
      '</div>',
      'Save Function',
      function () {
        var nm = document.getElementById('gs-nf-name').value.trim().toUpperCase();
        var ps = document.getElementById('gs-nf-params').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        var bd = document.getElementById('gs-nf-body').value.trim();
        if (!nm || !bd) return;
        a.wb.namedFunctions.push({ name: nm, params: ps, formula: bd });
        a.c.saveWorkbook(a.wb);
        toast('Saved custom function ' + nm + '()');
      }
    );
  }

  function toggleProtectSheet() {
    var a = getActive(); if (!a) return;
    a.sh.protected = !a.sh.protected;
    a.c.saveWorkbook(a.wb);
    toast(a.sh.protected ? 'Sheet protected (read-only lock enabled)' : 'Sheet protection removed');
  }

  /* ── 12. Help: Keyboard Shortcuts (Ctrl+/), Function List, Search Menus (Alt+/) ── */
  function openShortcutsModal() {
    var shortcuts = [
      ['Ctrl + Z / Ctrl + Y', 'Undo / Redo'],
      ['Ctrl + C / X / V', 'Copy / Cut / Paste'],
      ['Ctrl + Shift + V', 'Paste values only'],
      ['Ctrl + B / I / U', 'Bold / Italic / Underline'],
      ['Alt + Shift + 5', 'Strikethrough'],
      ['Ctrl + \\', 'Clear formatting'],
      ['Ctrl + K', 'Insert / edit Link'],
      ['Ctrl + H', 'Find and Replace'],
      ['Ctrl + F', 'Find in sheet'],
      ['Ctrl + Alt + M', 'Insert Comment'],
      ['Shift + F2', 'Insert / edit Note'],
      ['Shift + F11', 'Add new Sheet tab'],
      ['Ctrl + Alt + T', 'Convert range to styled Table'],
      ['Ctrl + A', 'Select all data'],
      ['Shift + Arrows', 'Extend selection range'],
      ['F2 / Enter / Typing', 'Edit active cell'],
      ['Delete / Backspace', 'Clear selected cells'],
      ['Alt + /', 'Search the menus (Command Palette)'],
      ['Ctrl + /', 'Show keyboard shortcuts']
    ];
    showModal('Keyboard Shortcuts (Ctrl+/)',
      '<div class="gs-sc-list">' + shortcuts.map(function (sc) {
        return '<div class="gs-sc-row"><kbd>' + sc[0] + '</kbd><span>' + sc[1] + '</span></div>';
      }).join('') + '</div>',
      'Close', function () {}, true
    );
  }

  function openFunctionListModal() {
    var fns = [
      ['=SUM(A1:A10)', 'Sum numeric values in a range'],
      ['=AVERAGE(A1:A10)', 'Average numeric values'],
      ['=COUNT(A1:A10)', 'Count numeric cells'],
      ['=COUNTA(A1:A10)', 'Count non-empty cells'],
      ['=COUNTIF(A1:A10, "Done")', 'Count cells matching condition'],
      ['=SUMIF(A1:A10, "Won", B1:B10)', 'Sum matching rows'],
      ['=MIN(A1:A10) / =MAX(A1:A10)', 'Lowest / highest number'],
      ['=MEDIAN(A1:A10)', 'Median value'],
      ['=IF(A1>100, "High", "Low")', 'Conditional logic'],
      ['=CONCAT(A1, " ", B1)', 'Join text strings'],
      ['=UPPER(A1) / =LOWER(A1) / =PROPER(A1)', 'Change text case'],
      ['=TRIM(A1) / =LEN(A1)', 'Clean spaces / text length'],
      ['=LEFT(A1, 4) / =RIGHT(A1, 4)', 'Substring from start / end'],
      ['=ROUND(A1, 2) / =ABS(A1) / =SQRT(A1)', 'Math rounding & roots'],
      ['=TODAY() / =NOW()', 'Current date / date & time'],
      ['=A1+B1*2', 'Direct cell arithmetic']
    ];
    showModal('Function List',
      '<div class="gs-sc-list">' + fns.map(function (f) {
        return '<div class="gs-sc-row" style="cursor:pointer;" data-ins-fn="' + esc(f[0]) + '"><code>' + esc(f[0]) + '</code><span>' + esc(f[1]) + '</span></div>';
      }).join('') + '</div>',
      'Close', function () {}, true
    );
    setTimeout(function () {
      document.querySelectorAll('[data-ins-fn]').forEach(function (el) {
        el.addEventListener('click', function () {
          var fx = document.getElementById('gs-fx-input');
          if (fx) { fx.value = el.getAttribute('data-ins-fn'); fx.focus(); }
          var cb = document.querySelector('.modal-close-btn'); if (cb) cb.click();
        });
      });
    }, 30);
  }

  function openMenuSearchPalette() {
    showModal('Search the Menus (Alt+/)',
      '<input id="gs-cmd-inp" class="modal-table-input" style="width:100%;padding:9px 12px;margin-bottom:8px;" placeholder="Type a command (e.g. chart, sort, freeze, bold, pivot, crm)..." />' +
      '<div id="gs-cmd-results" class="gs-cmd-results"></div>',
      'Close', function () {}
    );
    setTimeout(function () {
      var inp = document.getElementById('gs-cmd-inp');
      var res = document.getElementById('gs-cmd-results');
      function render(q) {
        q = (q || '').toLowerCase();
        var hits = commandRegistry.filter(function (cmd) {
          return !q || cmd.label.toLowerCase().indexOf(q) !== -1 || (cmd.menu || '').toLowerCase().indexOf(q) !== -1;
        }).slice(0, 18);
        res.innerHTML = hits.map(function (cmd, i) {
          return '<button type="button" class="gs-cmd-item" data-cmd-i="' + commandRegistry.indexOf(cmd) + '"><span><strong>' + esc(cmd.label) + '</strong> <small style="color:#64748b;">(' + esc(cmd.menu) + ')</small></span>' + (cmd.shortcut ? '<kbd>' + esc(cmd.shortcut) + '</kbd>' : '') + '</button>';
        }).join('');
        res.querySelectorAll('[data-cmd-i]').forEach(function (b) {
          b.addEventListener('click', function () {
            var idx = parseInt(b.getAttribute('data-cmd-i'), 10);
            var cb = document.querySelector('.modal-close-btn'); if (cb) cb.click();
            if (commandRegistry[idx] && commandRegistry[idx].run) commandRegistry[idx].run();
          });
        });
      }
      if (inp) {
        inp.focus();
        render('');
        inp.addEventListener('input', function () { render(inp.value); });
      }
    }, 30);
  }

  /* ── Full Menu Definitions Matching Google Sheets Screenshots ── */
  function buildMenus() {
    var applyFmt = function (fn) { var a = getActive(); if (a) a.c.applyStyleToSelection(fn); };
    var setPref = function (k, v, msg) {
      var a = getActive(); if (!a) return;
      var p = getPrefs(a.wb);
      p[k] = (v === 'toggle') ? !p[k] : v;
      a.c.saveWorkbook(a.wb);
      if (msg) toast(msg);
    };
    return {
      edit: [
        { label: 'Undo', shortcut: 'Ctrl+Z', run: function () { var c = ctx(); if (c) c.performUndo(); } },
        { label: 'Redo', shortcut: 'Ctrl+Y', run: function () { var c = ctx(); if (c) c.performRedo(); } },
        { sep: true },
        { label: 'Cut', shortcut: 'Ctrl+X', run: function () { copyOrCutSelection(true); } },
        { label: 'Copy', shortcut: 'Ctrl+C', run: function () { copyOrCutSelection(false); } },
        { label: 'Paste', shortcut: 'Ctrl+V', run: function () { pasteSpecial('all'); } },
        { label: 'Paste special', sub: [
          { label: 'Values only', shortcut: 'Ctrl+Shift+V', run: function () { pasteSpecial('values'); } },
          { label: 'Format only', shortcut: 'Ctrl+Alt+V', run: function () { pasteSpecial('format'); } },
          { label: 'Formula only', run: function () { pasteSpecial('formula'); } },
          { label: 'Transposed', run: function () { pasteSpecial('transpose'); } }
        ] },
        { sep: true },
        { label: 'Move', sub: [
          { label: 'Move row up', run: function () { moveRowOrCol('up'); } },
          { label: 'Move row down', run: function () { moveRowOrCol('down'); } },
          { label: 'Move column left', run: function () { moveRowOrCol('left'); } },
          { label: 'Move column right', run: function () { moveRowOrCol('right'); } }
        ] },
        { label: 'Delete', sub: [
          { label: 'Values', shortcut: 'Delete', run: function () { applyFmt(function (cl) { cl.v = ''; }); } },
          { label: 'Selected row(s)', run: deleteSelectedRows },
          { label: 'Selected column(s)', run: deleteSelectedCols },
          { label: 'Cells and shift up', run: function () { shiftCells('up'); } },
          { label: 'Cells and shift left', run: function () { shiftCells('left'); } }
        ] },
        { sep: true },
        { label: 'Find and replace', shortcut: 'Ctrl+H', run: openFindReplaceModal }
      ],
      view: [
        { label: 'Freeze / Unfreeze header row', run: function () { var a = getActive(); if (!a) return; a.sh.freezeRows = a.sh.freezeRows ? 0 : 1; a.c.saveWorkbook(a.wb); toast(a.sh.freezeRows ? 'Row 1 frozen' : 'Unfroze rows'); } },
        { label: 'Show / Hide gridlines', run: function () { setPref('gridlines', 'toggle'); } },
        { label: 'Show / Hide formula bar', run: function () { setPref('showFormulaBar', 'toggle'); } },
        { sep: true },
        { label: 'Zoom 85%', run: function () { setPref('zoom', 85); } },
        { label: 'Zoom 100% (Default)', run: function () { setPref('zoom', 100); } },
        { label: 'Zoom 125%', run: function () { setPref('zoom', 125); } },
        { sep: true },
        { label: 'Full screen', run: function () { if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); else document.exitFullscreen && document.exitFullscreen(); } }
      ],
      insert: [
        { label: 'Cells', sub: [
          { label: 'Insert cells and shift right', run: function () { shiftCells('right'); } },
          { label: 'Insert cells and shift down', run: function () { shiftCells('down'); } }
        ] },
        { label: 'Rows', sub: [
          { label: 'Insert 1 row above', run: function () { insertRows('above'); } },
          { label: 'Insert 1 row below', run: function () { insertRows('below'); } }
        ] },
        { label: 'Columns', sub: [
          { label: 'Insert 1 column left', run: function () { insertCols('left'); } },
          { label: 'Insert 1 column right', run: function () { insertCols('right'); } }
        ] },
        { label: 'Sheet', shortcut: 'Shift+F11', run: function () { var b = document.getElementById('gs-btn-add-tab'); if (b) b.click(); } },
        { sep: true },
        { label: 'Generate a table', run: function () { convertToTable(); } },
        { label: 'Pre-built tables', sub: [
          { label: 'Leads Pipeline', run: function () { insertPrebuiltTable('leads'); } },
          { label: 'Project Tasks', run: function () { insertPrebuiltTable('tasks'); } },
          { label: 'Sales Tracker', run: function () { insertPrebuiltTable('sales'); } },
          { label: 'Expense Sheet', run: function () { insertPrebuiltTable('expenses'); } }
        ] },
        { sep: true },
        { label: 'Chart', run: openChartModal },
        { label: 'Pivot table', run: openPivotModal },
        { label: 'Image', sub: [{ label: 'Insert image in cell', run: openImageModal }] },
        { label: 'Drawing', run: openDrawingModal },
        { sep: true },
        { label: 'Function', sub: [
          { label: 'SUM', run: function () { var fx = document.getElementById('gs-fx-input'); if (fx) { fx.value = '=SUM(A2:A10)'; fx.focus(); } } },
          { label: 'AVERAGE', run: function () { var fx = document.getElementById('gs-fx-input'); if (fx) { fx.value = '=AVERAGE(A2:A10)'; fx.focus(); } } },
          { label: 'COUNT', run: function () { var fx = document.getElementById('gs-fx-input'); if (fx) { fx.value = '=COUNT(A2:A10)'; fx.focus(); } } },
          { label: 'IF', run: function () { var fx = document.getElementById('gs-fx-input'); if (fx) { fx.value = '=IF(A2>0, "Yes", "No")'; fx.focus(); } } },
          { label: 'All functions...', run: openFunctionListModal }
        ] },
        { label: 'Link', shortcut: 'Ctrl+K', run: openLinkModal },
        { sep: true },
        { label: 'Tick box', run: insertTickBox },
        { label: 'Drop-down', run: openDropdownModal },
        { label: 'Emoji', run: openEmojiModal },
        { label: 'Smart chips', sub: [
          { label: 'People (Team Members)', run: function () { openSmartChipModal('people'); } },
          { label: 'Date chip', run: function () { openSmartChipModal('date'); } },
          { label: 'Status chip', run: function () { openSmartChipModal('status'); } },
          { label: 'Clear chip', run: function () { openSmartChipModal('clear'); } }
        ] },
        { sep: true },
        { label: 'Comment', shortcut: 'Ctrl+Alt+M', run: openCommentModal },
        { label: 'Note', shortcut: 'Shift+F2', run: openNoteModal }
      ],
      format: [
        { label: 'Theme (Alternating Colours)', run: openAltColorsModal },
        { label: 'Number', sub: [
          { label: 'Automatic', run: function () { applyFmt(function (c) { c.numFmt = 'auto'; }); } },
          { label: 'Plain text', run: function () { applyFmt(function (c) { c.numFmt = 'text'; }); } },
          { label: 'Number (1,000.12)', run: function () { applyFmt(function (c) { c.numFmt = 'number'; }); } },
          { label: 'Integer (1,000)', run: function () { applyFmt(function (c) { c.numFmt = 'integer'; }); } },
          { label: 'Percent (10.12%)', run: function () { applyFmt(function (c) { c.numFmt = 'percent'; }); } },
          { label: 'Currency ₹ (INR)', run: function () { applyFmt(function (c) { c.numFmt = 'inr'; }); } },
          { label: 'Currency $ (USD)', run: function () { applyFmt(function (c) { c.numFmt = 'usd'; }); } },
          { label: 'Currency AED', run: function () { applyFmt(function (c) { c.numFmt = 'aed'; }); } },
          { label: 'Date (YYYY-MM-DD)', run: function () { applyFmt(function (c) { c.numFmt = 'date'; }); } },
          { label: 'Time', run: function () { applyFmt(function (c) { c.numFmt = 'time'; }); } }
        ] },
        { label: 'Text', sub: [
          { label: 'Bold', shortcut: 'Ctrl+B', run: function () { applyFmt(function (c) { c.bold = !c.bold; }); } },
          { label: 'Italic', shortcut: 'Ctrl+I', run: function () { applyFmt(function (c) { c.italic = !c.italic; }); } },
          { label: 'Underline', shortcut: 'Ctrl+U', run: function () { applyFmt(function (c) { c.underline = !c.underline; }); } },
          { label: 'Strikethrough', shortcut: 'Alt+Shift+5', run: function () { applyFmt(function (c) { c.strike = !c.strike; }); } }
        ] },
        { label: 'Alignment', sub: [
          { label: 'Left', run: function () { applyFmt(function (c) { c.align = 'left'; }); } },
          { label: 'Center', run: function () { applyFmt(function (c) { c.align = 'center'; }); } },
          { label: 'Right', run: function () { applyFmt(function (c) { c.align = 'right'; }); } },
          { label: 'Top', run: function () { applyFmt(function (c) { c.valign = 'top'; }); } },
          { label: 'Middle', run: function () { applyFmt(function (c) { c.valign = 'middle'; }); } },
          { label: 'Bottom', run: function () { applyFmt(function (c) { c.valign = 'bottom'; }); } }
        ] },
        { label: 'Wrapping', sub: [
          { label: 'Overflow', run: function () { applyFmt(function (c) { c.wrap = 'overflow'; }); } },
          { label: 'Wrap', run: function () { applyFmt(function (c) { c.wrap = 'wrap'; }); } },
          { label: 'Clip', run: function () { applyFmt(function (c) { c.wrap = 'clip'; }); } }
        ] },
        { label: 'Rotation', sub: [
          { label: 'None', run: function () { applyFmt(function (c) { c.rotate = 0; }); } },
          { label: 'Tilt up (45°)', run: function () { applyFmt(function (c) { c.rotate = -45; }); } },
          { label: 'Tilt down (45°)', run: function () { applyFmt(function (c) { c.rotate = 45; }); } },
          { label: 'Rotate up (90°)', run: function () { applyFmt(function (c) { c.rotate = -90; }); } },
          { label: 'Rotate down (90°)', run: function () { applyFmt(function (c) { c.rotate = 90; }); } }
        ] },
        { label: 'Font size', sub: ['9px','10px','11px','12px','13px','14px','16px','18px','22px','26px'].map(function (sz) {
          return { label: sz.replace('px', ''), run: function () { applyFmt(function (c) { c.fontSize = sz; }); } };
        }) },
        { label: 'Merge cells', sub: [
          { label: 'Merge / Unmerge', run: function () { var b = document.getElementById('gs-btn-merge'); if (b) b.click(); } }
        ] },
        { sep: true },
        { label: 'Convert to table', shortcut: 'Ctrl+Alt+T', run: convertToTable },
        { label: 'Conditional formatting', run: openCondFormatModal },
        { label: 'Alternating colours', run: openAltColorsModal },
        { sep: true },
        { label: 'Clear formatting', shortcut: 'Ctrl+\\', run: function () { applyFmt(function (c) { var v = c.v; Object.keys(c).forEach(function (k) { if (k !== 'v') delete c[k]; }); c.v = v; }); } }
      ],
      data: [
        { label: 'Analyse data', run: function () { openStatsModal(false); } },
        { label: 'Sort sheet', sub: [
          { label: 'Sort sheet A → Z (by active col)', run: function () { sortRows(true, false); } },
          { label: 'Sort sheet Z → A (by active col)', run: function () { sortRows(false, false); } }
        ] },
        { label: 'Sort range', sub: [
          { label: 'Sort range A → Z', run: function () { sortRows(true, true); } },
          { label: 'Sort range Z → A', run: function () { sortRows(false, true); } }
        ] },
        { sep: true },
        { label: 'Create / Remove filter', run: function () { var a = getActive(); if (!a) return; a.sh.filterEnabled = !a.sh.filterEnabled; a.c.saveWorkbook(a.wb); toast(a.sh.filterEnabled ? 'Column filters enabled' : 'Filters removed'); } },
        { label: 'Add a slicer', run: function () { var a = getActive(); if (!a) return; a.sh.slicerCol = (a.sh.slicerCol === a.sel.c1) ? null : a.sel.c1; a.c.saveWorkbook(a.wb); toast(a.sh.slicerCol !== null ? 'Slicer added for column ' + colLetter(a.sel.c1) : 'Slicer removed'); } },
        { sep: true },
        { label: 'Protect sheets and ranges', run: toggleProtectSheet },
        { label: 'Named ranges', run: openNamedRangesModal },
        { label: 'Named functions', run: openNamedFunctionsModal },
        { label: 'Randomise range', run: randomiseRange },
        { sep: true },
        { label: 'Column stats', run: function () { openStatsModal(true); } },
        { label: 'Data validation (Drop-down)', run: openDropdownModal },
        { label: 'Data clean-up', sub: [
          { label: 'Remove duplicates', run: removeDuplicates },
          { label: 'Trim whitespace', run: trimWhitespaceAll }
        ] },
        { label: 'Split text to columns', run: splitTextToColumns },
        { label: 'Data extraction (Email/URL/Phone)', run: openDataExtractionModal },
        { sep: true },
        { label: 'Data connectors (Verde ERP)', sub: [
          { label: 'Sync CRM Leads → Tab', run: function () { connectErpModule('leads'); } },
          { label: 'Sync Team Members → Tab', run: function () { connectErpModule('team'); } },
          { label: 'Sync Projects → Tab', run: function () { connectErpModule('projects'); } },
          { label: 'Sync Tasks → Tab', run: function () { connectErpModule('tasks'); } }
        ] }
      ],
      tools: [
        { label: 'Create a new form', run: openCreateFormModal },
        { label: 'Spelling check (active col)', run: function () {
          var a = getActive(); if (!a) return;
          var typos = 0;
          a.mat.rows.forEach(function (rw) { var v = norm((rw || [])[a.sel.c1]).v || ''; if (/\b(teh|recieve|seperate|occured|untill|adress|bussiness|compnay)\b/i.test(v)) typos++; });
          toast(typos ? ('Found ' + typos + ' possible typo(s) in column ' + colLetter(a.sel.c1)) : 'No common typos detected!');
        } },
        { label: 'Suggestion controls', sub: [
          { label: 'Toggle auto-link URLs', run: function () { setPref('autoLink', 'toggle', 'Updated auto-link preference'); } },
          { label: 'Toggle formula autocomplete', run: function () { setPref('autocomplete', 'toggle', 'Updated autocomplete preference'); } }
        ] },
        { label: 'Calculation controls', sub: [
          { label: 'Toggle Live Formulas (Auto/Manual)', run: function () { setPref('formulaAuto', 'toggle', 'Updated calculation mode'); } },
          { label: 'Recalculate now', run: function () { var a = getActive(); if (a) a.c.renderCurrentView(); toast('Recalculated all formulas'); } }
        ] },
        { label: 'Notification settings', sub: [
          { label: 'Toggle save notifications', run: function () { setPref('notifyEdits', 'toggle', 'Updated notification preference'); } }
        ] },
        { label: 'Accessibility', run: function () { setPref('accessibility', 'toggle', 'Toggled high-contrast accessibility mode'); } }
      ],
      help: [
        { label: 'Search the menus', shortcut: 'Alt+/', run: openMenuSearchPalette },
        { sep: true },
        { label: 'Sheets Help', run: function () { showModal('Verde Sheets Help', '<div style="font-size:13px;line-height:1.6;">Click any cell to select, drag to select ranges, double-click or press <strong>F2 / Enter</strong> to edit.<br/>Use the top menu bar (<strong>Edit, View, Insert, Format, Data, Tools, Help</strong>) or press <strong>Alt+/</strong> to search any command instantly.<br/>All edits save automatically to <strong>Supabase Cloud</strong>.</div>', 'Got it'); } },
        { label: 'Function list', run: openFunctionListModal },
        { label: 'Keyboard shortcuts', shortcut: 'Ctrl+/', run: openShortcutsModal }
      ]
    };
  }

  /* ── Google Sheets Style SVG Emblems for Every Menu Item ── */
  function svgIco(inner, color) {
    return '<svg class="gs-menu-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="' + (color || 'currentColor') + '" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>';
  }
  function getMenuIcon(label) {
    var l = String(label || '').toLowerCase();
    // Edit
    if (l === 'undo') return svgIco('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a5 5 0 0 1 0 10h-2"/>');
    if (l === 'redo') return svgIco('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a5 5 0 0 0 0 10h2"/>');
    if (l === 'cut') return svgIco('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/>');
    if (l === 'copy') return svgIco('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>');
    if (l.indexOf('paste') === 0) return svgIco('<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>');
    if (l.indexOf('move') === 0) return svgIco('<polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/>');
    if (l.indexOf('delete') === 0 || l.indexOf('selected row') === 0 || l.indexOf('selected col') === 0) return svgIco('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>');
    if (l.indexOf('find and replace') === 0) return svgIco('<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><path d="M8 11h6"/>');
    // View
    if (l.indexOf('freeze') === 0) return svgIco('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><path d="M7 3v6"/><path d="M12 3v6"/><path d="M17 3v6"/>');
    if (l.indexOf('gridline') !== -1) return svgIco('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>');
    if (l.indexOf('formula bar') !== -1) return '<span class="gs-menu-ico gs-menu-txt-ico"><em>fx</em></span>';
    if (l.indexOf('zoom') === 0) return svgIco('<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>');
    if (l.indexOf('full screen') === 0) return svgIco('<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>');
    // Insert
    if (l === 'cells' || l.indexOf('insert cells') === 0) return svgIco('<rect x="4" y="4" width="16" height="16" rx="2"/>');
    if (l === 'rows' || l.indexOf('insert 1 row') === 0) return svgIco('<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9.5" x2="21" y2="9.5"/><line x1="3" y1="14.5" x2="21" y2="14.5"/>');
    if (l === 'columns' || l.indexOf('insert 1 col') === 0) return svgIco('<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/><line x1="15" y1="4" x2="15" y2="20"/>');
    if (l === 'sheet') return svgIco('<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="3" y="4" width="7" height="6" fill="currentColor" stroke="none" opacity="0.25"/><line x1="3" y1="10" x2="21" y2="10"/>');
    if (l.indexOf('generate a table') === 0) return svgIco('<rect x="3" y="5" width="18" height="14" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="10" y1="10" x2="10" y2="19"/><path d="M19 2l.7 1.8L21.5 4.5l-1.8.7L19 7l-.7-1.8-1.8-.7 1.8-.7z"/>');
    if (l.indexOf('pre-built') === 0 || l.indexOf('convert to table') === 0) return svgIco('<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="9" x2="9" y2="20"/><line x1="15" y1="9" x2="15" y2="20"/>');
    if (l === 'chart') return svgIco('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="8" y1="17" x2="8" y2="12"/><line x1="12" y1="17" x2="12" y2="8"/><line x1="16" y1="17" x2="16" y2="10"/>');
    if (l === 'pivot table') return svgIco('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="9" x2="9" y2="21"/><path d="M13 17h4v-4"/><path d="M17 17l-4-4"/>');
    if (l.indexOf('image') !== -1) return svgIco('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>');
    if (l === 'drawing') return svgIco('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2.5"/><rect x="12" y="12" width="5" height="5" rx="1"/>');
    if (l === 'function' || l === 'function list') return '<span class="gs-menu-ico gs-menu-txt-ico">&Sigma;</span>';
    if (l === 'link') return svgIco('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>');
    if (l === 'tick box') return svgIco('<rect x="3" y="3" width="18" height="18" rx="2"/><polyline points="9 12 11 14 15 10"/>');
    if (l.indexOf('drop-down') !== -1 || l.indexOf('data validation') === 0) return svgIco('<rect x="2" y="6" width="20" height="12" rx="6"/><polyline points="9 11 12 14 15 11"/>');
    if (l === 'emoji') return svgIco('<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>');
    if (l.indexOf('smart chips') === 0) return svgIco('<rect x="2" y="7" width="13" height="8" rx="4"/><rect x="9" y="11" width="13" height="8" rx="4"/><circle cx="13" cy="15" r="1"/>');
    if (l === 'comment') return svgIco('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="12" y1="8" x2="12" y2="14"/><line x1="9" y1="11" x2="15" y2="11"/>');
    if (l === 'note') return svgIco('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>');
    // Format
    if (l.indexOf('theme') === 0) return svgIco('<path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10a2 2 0 0 0 2-2v-1a1 1 0 0 1 1-1h2a5 5 0 0 0 5-5c0-5-4.5-10-10-10z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/>');
    if (l === 'number') return '<span class="gs-menu-ico gs-menu-txt-ico" style="font-size:10px;font-weight:800;letter-spacing:-0.5px;">123</span>';
    if (l === 'text' || l === 'bold') return '<span class="gs-menu-ico gs-menu-txt-ico" style="font-weight:900;">B</span>';
    if (l === 'italic') return '<span class="gs-menu-ico gs-menu-txt-ico" style="font-style:italic;font-family:Georgia,serif;">I</span>';
    if (l === 'underline') return '<span class="gs-menu-ico gs-menu-txt-ico" style="text-decoration:underline;">U</span>';
    if (l === 'strikethrough') return '<span class="gs-menu-ico gs-menu-txt-ico" style="text-decoration:line-through;">S</span>';
    if (l === 'alignment' || l === 'left' || l === 'center' || l === 'right') return svgIco('<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="15" y2="12"/><line x1="3" y1="18" x2="18" y2="18"/>');
    if (l === 'wrapping') return svgIco('<line x1="4" y1="5" x2="4" y2="19"/><line x1="20" y1="5" x2="20" y2="19"/><path d="M8 12h8l-3-3"/><path d="M16 12l-3 3"/>');
    if (l === 'rotation') return svgIco('<path d="M4 20L19 5"/><polyline points="14 5 19 5 19 10"/><path d="M4 20h10"/>');
    if (l === 'font size') return '<span class="gs-menu-ico gs-menu-txt-ico" style="font-size:11px;font-weight:800;">TT</span>';
    if (l.indexOf('merge') === 0) return svgIco('<rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="10 12 7 12"/><polyline points="14 12 17 12"/><path d="M9 9l-2 3 2 3"/><path d="M15 9l2 3-2 3"/>');
    if (l === 'conditional formatting') return svgIco('<path d="M18 3H6a2 2 0 0 0-2 2v4h16V5a2 2 0 0 0-2-2z"/><path d="M10 9v10a2 2 0 0 0 4 0V9"/>');
    if (l.indexOf('alternating') === 0) return svgIco('<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>');
    if (l === 'clear formatting') return '<span class="gs-menu-ico gs-menu-txt-ico" style="font-weight:700;text-decoration:line-through;">T</span>';
    // Data
    if (l.indexOf('analyse') === 0) return svgIco('<polyline points="3 17 9 11 13 15 21 7"/><path d="M18 2l.6 1.4L20 4l-1.4.6L18 6l-.6-1.4L16 4l1.4-.6z"/>');
    if (l.indexOf('sort') === 0) return svgIco('<path d="M7 4v16"/><polyline points="3 8 7 4 11 8"/><line x1="15" y1="6" x2="21" y2="6"/><line x1="15" y1="12" x2="19" y2="12"/><line x1="15" y1="18" x2="17" y2="18"/>');
    if (l.indexOf('create / remove filter') === 0 || l.indexOf('filter') !== -1) return svgIco('<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>');
    if (l.indexOf('add a slicer') === 0) return svgIco('<line x1="3" y1="6" x2="21" y2="6"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/>');
    if (l.indexOf('protect') === 0) return svgIco('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>');
    if (l === 'named ranges') return svgIco('<rect x="3" y="5" width="18" height="14" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="9" y1="10" x2="9" y2="19"/>');
    if (l === 'named functions') return '<span class="gs-menu-ico gs-menu-txt-ico">&Sigma;</span>';
    if (l.indexOf('randomise') === 0) return svgIco('<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/>');
    if (l.indexOf('column stats') === 0) return svgIco('<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.4 1 2.3h6c0-.9.3-1.7 1-2.3A7 7 0 0 0 12 2z"/>');
    if (l.indexOf('data clean-up') === 0 || l.indexOf('remove duplicates') === 0 || l.indexOf('trim') === 0) return svgIco('<path d="M15 4l5 5L8 21H3v-5L15 4z"/><path d="M12 7l5 5"/>');
    if (l.indexOf('split text') === 0) return svgIco('<polyline points="16 3 21 3 21 8"/><polyline points="8 3 3 3 3 8"/><line x1="12" y1="12" x2="12" y2="21"/><line x1="12" y1="12" x2="3" y2="3"/><line x1="12" y1="12" x2="21" y2="3"/>');
    if (l.indexOf('data extraction') === 0) return svgIco('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>');
    if (l.indexOf('data connectors') === 0 || l.indexOf('sync ') === 0) return svgIco('<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>');
    // Tools
    if (l.indexOf('create a new form') === 0) return svgIco('<rect x="3" y="4" width="18" height="16" rx="3" fill="#673ab7" stroke="#673ab7"/><line x1="7" y1="9" x2="17" y2="9" stroke="#fff"/><line x1="7" y1="14" x2="17" y2="14" stroke="#fff"/>');
    if (l.indexOf('spelling') === 0) return '<span class="gs-menu-ico gs-menu-txt-ico" style="font-size:11px;font-weight:800;">A&#10003;</span>';
    if (l.indexOf('suggestion') === 0) return svgIco('<path d="M15 4l5 5L8 21H3v-5L15 4z"/>');
    if (l.indexOf('calculation') === 0) return '<span class="gs-menu-ico gs-menu-txt-ico"><em>fx</em></span>';
    if (l.indexOf('notification') === 0) return svgIco('<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>');
    if (l.indexOf('accessibility') === 0) return svgIco('<circle cx="12" cy="5" r="2"/><path d="M5 9h14"/><path d="M12 9v6"/><path d="M9 21l3-6 3 6"/>');
    // Help
    if (l.indexOf('search the menus') === 0) return svgIco('<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>');
    if (l.indexOf('sheets help') === 0) return svgIco('<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>');
    if (l.indexOf('keyboard shortcuts') === 0) return svgIco('<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="6" y1="9" x2="6.01" y2="9"/><line x1="10" y1="9" x2="10.01" y2="9"/><line x1="14" y1="9" x2="14.01" y2="9"/><line x1="18" y1="9" x2="18.01" y2="9"/><line x1="7" y1="14" x2="17" y2="14"/>');
    // Submenu fallbacks
    if (l.indexOf('people') !== -1) return svgIco('<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/>');
    if (l.indexOf('date') !== -1) return svgIco('<rect x="3" y="4" width="18" height="17" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>');
    if (l.indexOf('status') !== -1) return svgIco('<circle cx="12" cy="12" r="8"/><polyline points="9 12 11 14 15 10"/>');
    if (l.indexOf('currency') !== -1) return '<span class="gs-menu-ico gs-menu-txt-ico">&#8377;</span>';
    if (l.indexOf('percent') !== -1) return '<span class="gs-menu-ico gs-menu-txt-ico">%</span>';
    return '<span class="gs-menu-ico gs-menu-dot-ico">&bull;</span>';
  }

  /* ── Render Dropdown Menu DOM ── */
  function renderMenuPopup(menuName, anchorBtn) {
    closeMenus();
    var menus = buildMenus();
    var items = menus[menuName];
    if (!items) return;
    openMenuName = menuName;
    anchorBtn.classList.add('open');

    var popup = document.createElement('div');
    popup.className = 'gs-menu-popup';
    popup.id = 'gs-active-menu-popup';
    items.forEach(function (it) {
      if (it.sep) {
        var sep = document.createElement('div'); sep.className = 'gs-menu-sep'; popup.appendChild(sep); return;
      }
      var row = document.createElement('div');
      row.className = 'gs-menu-item' + (it.sub ? ' has-sub' : '');
      row.innerHTML = '<span class="gs-menu-left">' + getMenuIcon(it.label) + '<span>' + esc(it.label) + '</span></span>' +
        (it.shortcut ? '<kbd>' + esc(it.shortcut) + '</kbd>' : (it.sub ? '<span class="gs-menu-arrow">▸</span>' : ''));
      if (it.sub) {
        var sub = document.createElement('div');
        sub.className = 'gs-submenu';
        it.sub.forEach(function (si) {
          var sr = document.createElement('div');
          sr.className = 'gs-menu-item';
          sr.innerHTML = '<span class="gs-menu-left">' + getMenuIcon(si.label) + '<span>' + esc(si.label) + '</span></span>' + (si.shortcut ? '<kbd>' + esc(si.shortcut) + '</kbd>' : '');
          sr.addEventListener('click', function (ev) { ev.stopPropagation(); closeMenus(); if (si.run) si.run(); });
          sub.appendChild(sr);
        });
        row.appendChild(sub);
      } else {
        row.addEventListener('click', function (ev) { ev.stopPropagation(); closeMenus(); if (it.run) it.run(); });
      }
      popup.appendChild(row);
    });

    document.body.appendChild(popup);
    var rect = anchorBtn.getBoundingClientRect();
    popup.style.top = (rect.bottom + 2) + 'px';
    popup.style.left = Math.min(rect.left, window.innerWidth - 260) + 'px';
  }

  function openRowActionMenu(r, anchorEl) {
    var a = getActive();
    if (!a) return;
    closeMenus();
    var b = getRangeBounds(a.sel);
    var count = b.r2 - b.r1 + 1;
    var rangeLbl = count > 1 ? ('rows ' + (b.r1 + 1) + '–' + (b.r2 + 1) + ' (' + count + ')') : ('row ' + (r + 1));
    var items = [
      { label: 'Insert 1 row above', run: function () { insertRows('above'); } },
      { label: 'Insert 1 row below', run: function () { insertRows('below'); } },
      { sep: true },
      { label: 'Move row up', run: function () { moveRowOrCol('up'); } },
      { label: 'Move row down', run: function () { moveRowOrCol('down'); } },
      { sep: true },
      { label: count > 1 ? ('Clear values (' + rangeLbl + ')') : 'Clear row values', run: function () { a.c.applyStyleToSelection(function (cl) { cl.v = ''; delete cl.dupWarn; }); } },
      { label: 'Delete ' + rangeLbl, danger: true, run: deleteSelectedRows }
    ];
    showContextPopup(items, anchorEl, 'right');
  }

  function openCellContextMenu(clientX, clientY) {
    var a = getActive();
    if (!a) return;
    closeMenus();
    var b = getRangeBounds(a.sel);
    var rowCount = b.r2 - b.r1 + 1;
    var items = [
      { label: 'Cut', run: function () { copyOrCutSelection(true); } },
      { label: 'Copy', run: function () { copyOrCutSelection(false); } },
      { label: 'Paste', run: function () { pasteSpecial('all'); } },
      { sep: true },
      { label: 'Clear selected values', run: function () { a.c.applyStyleToSelection(function (cl) { cl.v = ''; delete cl.dupWarn; }); } },
      { label: rowCount > 1 ? ('Delete ' + rowCount + ' selected rows') : ('Delete row ' + (b.r1 + 1)), danger: true, run: deleteSelectedRows }
    ];
    var fakeAnchor = { getBoundingClientRect: function () { return { top: clientY, bottom: clientY, left: clientX, right: clientX }; } };
    showContextPopup(items, fakeAnchor, 'below');
  }

  function openColActionMenu(c, anchorEl) {
    var a = getActive();
    if (!a) return;
    closeMenus();
    var items = [
      { label: 'Insert 1 column left', run: function () { insertCols('left'); } },
      { label: 'Insert 1 column right', run: function () { insertCols('right'); } },
      { sep: true },
      { label: 'Move column left', run: function () { moveRowOrCol('left'); } },
      { label: 'Move column right', run: function () { moveRowOrCol('right'); } },
      { sep: true },
      { label: 'Sort sheet A → Z', run: function () { sortRows(true, false); } },
      { label: 'Sort sheet Z → A', run: function () { sortRows(false, false); } },
      { sep: true },
      { label: 'Delete column ' + colLetter(c), danger: true, run: deleteSelectedCols }
    ];
    showContextPopup(items, anchorEl, 'below');
  }

  function showContextPopup(items, anchorEl, placement) {
    var popup = document.createElement('div');
    popup.className = 'gs-menu-popup';
    popup.id = 'gs-active-menu-popup';
    items.forEach(function (it) {
      if (it.sep) {
        var sep = document.createElement('div'); sep.className = 'gs-menu-sep'; popup.appendChild(sep); return;
      }
      var row = document.createElement('div');
      row.className = 'gs-menu-item' + (it.danger ? ' gs-menu-danger' : '');
      row.innerHTML = '<span class="gs-menu-left">' + getMenuIcon(it.label.replace(/\s+\d+$/, '').replace(/\s+[A-Z]+$/, '')) + '<span>' + esc(it.label) + '</span></span>';
      row.addEventListener('click', function (ev) { ev.stopPropagation(); closeMenus(); if (it.run) it.run(); });
      popup.appendChild(row);
    });
    document.body.appendChild(popup);
    var rect = anchorEl.getBoundingClientRect();
    var top = placement === 'right' ? Math.min(rect.top, window.innerHeight - popup.offsetHeight - 12) : (rect.bottom + 2);
    var left = placement === 'right' ? (rect.right + 4) : Math.min(rect.left, window.innerWidth - 240);
    popup.style.top = Math.max(8, top) + 'px';
    popup.style.left = Math.max(8, left) + 'px';
  }

  function closeMenus() {
    openMenuName = null;
    var old = document.getElementById('gs-active-menu-popup');
    if (old) old.remove();
    document.querySelectorAll('.gs-menubar-btn.open').forEach(function (b) { b.classList.remove('open'); });
  }

  function indexCommands() {
    commandRegistry = [];
    var menus = buildMenus();
    Object.keys(menus).forEach(function (m) {
      menus[m].forEach(function (it) {
        if (it.sep) return;
        if (it.sub) {
          it.sub.forEach(function (si) {
            commandRegistry.push({ menu: m.toUpperCase() + ' › ' + it.label, label: si.label, shortcut: si.shortcut, run: si.run });
          });
        } else {
          commandRegistry.push({ menu: m.toUpperCase(), label: it.label, shortcut: it.shortcut, run: it.run });
        }
      });
    });
  }

  /* ── Keyboard Shortcuts Handler ── */
  function handleShortcutKey(ev) {
    var a = getActive();
    if (!a || !a.c.isEditorGridActive()) return;
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    var isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    var k = ev.key.toLowerCase();
    var ctrl = ev.ctrlKey || ev.metaKey;

    if (ev.altKey && ev.key === '/') { ev.preventDefault(); openMenuSearchPalette(); return; }
    if (ctrl && ev.key === '/') { ev.preventDefault(); openShortcutsModal(); return; }
    if (ev.shiftKey && ev.key === 'F11') { ev.preventDefault(); var t = document.getElementById('gs-btn-add-tab'); if (t) t.click(); return; }
    if (ev.shiftKey && ev.key === 'F2') { ev.preventDefault(); openNoteModal(); return; }
    if (ctrl && ev.altKey && k === 'm') { ev.preventDefault(); openCommentModal(); return; }
    if (ctrl && ev.altKey && k === 't') { ev.preventDefault(); convertToTable(); return; }
    if (ctrl && k === 'h') { ev.preventDefault(); openFindReplaceModal(); return; }
    if (ctrl && k === 'k') { ev.preventDefault(); openLinkModal(); return; }
    if (ctrl && k === 'f') { ev.preventDefault(); var f = document.getElementById('gs-find-in-sheet'); if (f) { f.focus(); f.select(); } return; }
    if (ev.key === 'Escape') { closeMenus(); return; }

    if (isInput) return;

    if (ctrl && ev.shiftKey && k === 'v') { ev.preventDefault(); pasteSpecial('values'); return; }
    if (ctrl && ev.altKey && k === 'v') { ev.preventDefault(); pasteSpecial('format'); return; }
    if (ctrl && k === 'c') { ev.preventDefault(); copyOrCutSelection(false); return; }
    if (ctrl && k === 'x') { ev.preventDefault(); copyOrCutSelection(true); return; }
    if (ctrl && k === 'v') { ev.preventDefault(); pasteSpecial('all'); return; }
    if (ctrl && k === 'b') { ev.preventDefault(); a.c.applyStyleToSelection(function (c) { c.bold = !c.bold; }); return; }
    if (ctrl && k === 'i') { ev.preventDefault(); a.c.applyStyleToSelection(function (c) { c.italic = !c.italic; }); return; }
    if (ctrl && k === 'u') { ev.preventDefault(); a.c.applyStyleToSelection(function (c) { c.underline = !c.underline; }); return; }
    if (ev.altKey && ev.shiftKey && ev.key === '5') { ev.preventDefault(); a.c.applyStyleToSelection(function (c) { c.strike = !c.strike; }); return; }
    if (ctrl && ev.key === '\\') { ev.preventDefault(); a.c.applyStyleToSelection(function (c) { var v = c.v; Object.keys(c).forEach(function (pk) { if (pk !== 'v') delete c[pk]; }); c.v = v; }); return; }
    if (ctrl && k === 'a') { ev.preventDefault(); a.c.setSelectionRange(0, 0, Math.max(0, a.mat.rows.length - 1), Math.max(0, (a.mat.rows[0] || []).length - 1)); return; }
    if (ctrl && ev.shiftKey && k === 'z') { ev.preventDefault(); a.c.performRedo(); return; }
  }

  function initMenus() {
    indexCommands();
    document.querySelectorAll('.gs-menubar-btn[data-menu]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var mn = btn.getAttribute('data-menu');
        if (openMenuName === mn) closeMenus();
        else renderMenuPopup(mn, btn);
      });
      btn.addEventListener('mouseenter', function () {
        if (openMenuName && openMenuName !== btn.getAttribute('data-menu')) {
          renderMenuPopup(btn.getAttribute('data-menu'), btn);
        }
      });
    });
    document.addEventListener('click', closeMenus);
    document.addEventListener('keydown', handleShortcutKey);
  }

  window.VERDE_GS_FEATURES = {
    openFindReplaceModal: openFindReplaceModal,
    openMenuSearchPalette: openMenuSearchPalette,
    openShortcutsModal: openShortcutsModal,
    openChartModal: openChartModal,
    openPivotModal: openPivotModal,
    openCommentModal: openCommentModal,
    openNoteModal: openNoteModal,
    openLinkModal: openLinkModal,
    openCondFormatModal: openCondFormatModal,
    copyOrCutSelection: copyOrCutSelection,
    pasteSpecial: pasteSpecial,
    openRowActionMenu: openRowActionMenu,
    openColActionMenu: openColActionMenu,
    openCellContextMenu: openCellContextMenu,
    getPrefs: getPrefs
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initMenus);
  else initMenus();
})();
