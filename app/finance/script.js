(function () {
  'use strict';
  /* ==========================================================================
     VERDE OS — FINANCE WORKSPACE CONTROLLER
     Invoice Management + Tab Navigation
     ========================================================================== */

  var GST_RATE = 0.18;
  var STORAGE_KEY = 'verde_finance_invoices';

  /* ── Helpers ── */
  function fmtMoney(n) { return '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fmtDate(d) {
    if (!d) return '—';
    var dt = new Date(d);
    return dt.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: '2-digit' });
  }
  function todayStr() { return new Date().toISOString().split('T')[0]; }
  function genId() { return 'INV-' + Date.now().toString(36).toUpperCase(); }
  function nextInvoiceNumber() {
    var max = 1000;
    financeInvoices.forEach(function (inv) {
      var num = parseInt((inv.invoiceNumber || '').replace('INV-', ''), 10);
      if (!isNaN(num) && num > max) max = num;
    });
    return 'INV-' + (max + 1);
  }

  /* ── State ── */
  var financeInvoices = [];

  function normalizeInvoiceRecord(i) {
    if (!i) return null;
    i.total = Number(i.total) || 0;
    i.subtotal = i.subtotal !== undefined ? (Number(i.subtotal) || 0) : i.total;
    i.discount = i.discount !== undefined ? (Number(i.discount) || 0) : 0;
    i.gst = i.gst !== undefined ? (Number(i.gst) || 0) : 0;
    if (!Array.isArray(i.items)) i.items = [];
    if (i.items.length === 0 && i.total > 0) {
      i.items = [{
        description: i.projectName || ('Invoice ' + (i.invoiceNumber || '')).trim(),
        subdescription: '',
        qty: '1',
        unitPrice: i.subtotal || i.total
      }];
    }
    return i;
  }

  function filterActiveInvoices(list) {
    var deletedIds = [];
    try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
    return (Array.isArray(list) ? list : []).filter(function (i) {
      if (!i) return false;
      var id = i.id || i.invoiceNumber || '';
      if (deletedIds.includes(id) || id === 'INV-1001' || id === 'INV-1002') return false;
      var c = (i.clientName || '').toLowerCase();
      if (c.includes('nexus tech') || c.includes('apex brand')) return false;
      return true;
    }).map(normalizeInvoiceRecord);
  }

  function loadInvoices() {
    try {
      var raw = (window._verdeMemoryStorage && window._verdeMemoryStorage[STORAGE_KEY]) || localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        financeInvoices = filterActiveInvoices(parsed);
        return;
      }
    } catch (e) { /* ignore */ }

    financeInvoices = [];
  }

  function saveInvoices(targetInv) {
    var payload = JSON.stringify(financeInvoices);
    window._verdeMemoryStorage = window._verdeMemoryStorage || {};
    window._verdeMemoryStorage[STORAGE_KEY] = payload;
    window._verdeMemoryStorage['verde_os_finance_transactions'] = payload;
    try {
      localStorage.setItem(STORAGE_KEY, payload);
    } catch (e) {
      console.warn('[VERDE FINANCE] localStorage invoice save fallback:', e);
    }
    var toSync = targetInv || financeInvoices;
    if (typeof window.verdeSupabaseUpsert === 'function' && toSync && (!Array.isArray(toSync) || toSync.length > 0)) {
      window.verdeSupabaseUpsert('finance_invoices', toSync).catch(function (err) {
        console.warn('[VERDE FINANCE] Supabase invoice sync warning:', err);
      });
    }
    if (window.verdeFirestore && !window.verdeFirestoreQuotaExceeded) {
      var list = Array.isArray(toSync) ? toSync : [toSync];
      list.forEach(function (inv) {
        if (inv && inv.id) {
          try {
            window.verdeFirestore.collection('finance_invoices').doc(inv.id).set(inv).catch(function () { });
          } catch (e) { }
        }
      });
    }
  }

  /* ── Dashboard KPI Sync & Monthly Finance Controller ── */
  window._dashboardTxPage = 0;
  var DASHBOARD_PAGE_SIZE = 10;
  window.finCurrentMonth = window.finCurrentMonth || 'ALL'; // 'ALL', 'CURRENT', or 'YYYY-MM'
  window.finCurrentSort = window.finCurrentSort || 'date_desc';
  window.finGlobalSearchQuery = '';

  window.pickerCurrentYear = (function () {
    if (window.finCurrentMonth && window.finCurrentMonth !== 'ALL') {
      var parts = window.finCurrentMonth.split('-');
      if (parts.length >= 1 && parseInt(parts[0], 10)) return parseInt(parts[0], 10);
    }
    return 2026;
  })();

  function getRecordMonthKey(rec) {
    if (!rec) return null;
    // Prefer scheduledMonth — user override for which month this payment counts towards
    if (rec.scheduledMonth && typeof rec.scheduledMonth === 'string' && /^\d{4}-\d{2}$/.test(rec.scheduledMonth)) {
      return rec.scheduledMonth;
    }
    var d = rec.date || rec.paidAt || rec.issueDate || rec.dueDate || rec.createdAt || rec.created_at || '';
    if (typeof d === 'string' && d.length >= 7) {
      var m = d.match(/^(\d{4})-(\d{2})/);
      if (m) return m[1] + '-' + m[2];
    }
    return null;
  }

  function formatMonthKey(key) {
    if (!key || key === 'ALL') return 'All Time';
    var parts = key.split('-');
    if (parts.length === 2) {
      var d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1);
      return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    }
    return key;
  }

  function formatMonthShort(key) {
    if (!key || key === 'ALL') return 'All Time';
    var parts = key.split('-');
    if (parts.length === 2) {
      var d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1);
      return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    }
    return key;
  }

  function getCurrentMonthKey() {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    return y + '-' + m;
  }

  window.toggleFinanceMonthMenu = function () {
    var mMenu = document.getElementById('fin-month-menu');
    if (!mMenu) return;
    var isShown = mMenu.style.display === 'block';
    mMenu.style.display = isShown ? 'none' : 'block';
    var sMenu = document.getElementById('fin-sort-menu');
    if (sMenu) sMenu.style.display = 'none';
    var bPop = document.getElementById('fin-banner-month-popover');
    if (bPop) bPop.style.display = 'none';
  };

  window.toggleFinanceSortMenu = function () {
    var sMenu = document.getElementById('fin-sort-menu');
    if (!sMenu) return;
    var isShown = sMenu.style.display === 'block';
    sMenu.style.display = isShown ? 'none' : 'block';
    var mMenu = document.getElementById('fin-month-menu');
    if (mMenu) mMenu.style.display = 'none';
    var bPop = document.getElementById('fin-banner-month-popover');
    if (bPop) bPop.style.display = 'none';
  };

  /* Banner Choose Month Popover Functions */
  window.toggleBannerMonthPicker = function (e) {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    var popover = document.getElementById('fin-banner-month-popover');
    if (!popover) return;
    var isShown = (popover.style.display === 'block');
    popover.style.display = isShown ? 'none' : 'block';
    if (!isShown) {
      window.renderMonthPickerGrid();
    }
    var mMenu = document.getElementById('fin-month-menu');
    if (mMenu) mMenu.style.display = 'none';
    var sMenu = document.getElementById('fin-sort-menu');
    if (sMenu) sMenu.style.display = 'none';
  };

  window.navPickerYear = function (delta, e) {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    window.pickerCurrentYear = (window.pickerCurrentYear || 2026) + delta;
    window.renderMonthPickerGrid();
  };

  window.renderMonthPickerGrid = function () {
    var yearDisplay = document.getElementById('fin-picker-year-display');
    if (yearDisplay) yearDisplay.textContent = window.pickerCurrentYear;

    var container = document.getElementById('fin-picker-months-container');
    if (!container) return;

    var monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var currentYearStr = String(window.pickerCurrentYear);

    // Identify which months have data
    var monthsWithData = {};
    function checkRec(rec) {
      var k = getRecordMonthKey(rec);
      if (k && k.indexOf(currentYearStr) === 0) {
        monthsWithData[k] = true;
      }
    }
    try {
      var exps = JSON.parse((window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_finance_expenses']) || localStorage.getItem('verde_os_finance_expenses') || '[]');
      if (Array.isArray(exps)) exps.forEach(checkRec);
      var pays = JSON.parse((window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_finance_payments']) || localStorage.getItem('verde_os_finance_payments') || '[]');
      if (Array.isArray(pays)) pays.forEach(checkRec);
      var invs = JSON.parse((window._verdeMemoryStorage && window._verdeMemoryStorage[STORAGE_KEY]) || localStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(invs)) invs.forEach(checkRec);
    } catch (e) { }

    var gridHtml = '';
    for (var m = 1; m <= 12; m++) {
      var mPad = String(m).padStart(2, '0');
      var mKey = currentYearStr + '-' + mPad;
      var isActive = (window.finCurrentMonth === mKey);
      var hasData = !!monthsWithData[mKey];
      var mName = monthNames[m - 1];

      gridHtml += '<button type="button" class="fin-month-grid-btn ' + (isActive ? 'active ' : '') + (hasData ? 'has-data' : '') + '" ' +
        'onclick="window.setFinanceMonth(\'' + mKey + '\'); window.toggleBannerMonthPicker && window.toggleBannerMonthPicker(event);" ' +
        'title="' + mName + ' ' + currentYearStr + (hasData ? ' (Has Transactions)' : '') + '">' +
        mName +
        '</button>';
    }
    container.innerHTML = gridHtml;
  };

  window.setFinanceMonth = function (monthKey) {
    if (monthKey === 'CURRENT') {
      monthKey = getCurrentMonthKey();
    }
    window.finCurrentMonth = monthKey || 'ALL';
    window._dashboardTxPage = 0;

    if (window.finCurrentMonth && window.finCurrentMonth !== 'ALL') {
      var parts = window.finCurrentMonth.split('-');
      if (parts.length >= 1 && parseInt(parts[0], 10)) {
        window.pickerCurrentYear = parseInt(parts[0], 10);
      }
    }

    var mMenu = document.getElementById('fin-month-menu');
    if (mMenu) mMenu.style.display = 'none';
    var bPop = document.getElementById('fin-banner-month-popover');
    if (bPop) bPop.style.display = 'none';

    if (window.VerdeToast) {
      var label = window.finCurrentMonth === 'ALL' ? 'Showing All Time finance' : 'Showing finance for ' + formatMonthKey(window.finCurrentMonth);
      window.VerdeToast.info(label);
    }

    window.refreshDashboardKPIs();

    if (typeof window.renderInvoicesTable === 'function') window.renderInvoicesTable();
    if (typeof window.renderExpensesTable === 'function') window.renderExpensesTable();
    if (typeof window.renderPaymentsTable === 'function') window.renderPaymentsTable();
  };

  window._finSortRecords = function (records, sortMode, getDate, getAmount, getTypeOrder) {
    var mode = sortMode || window.finCurrentSort || 'date_desc';
    var list = Array.isArray(records) ? records.slice() : [];
    list.sort(function (a, b) {
      var dA = String((getDate ? getDate(a) : (a && a.date)) || '');
      var dB = String((getDate ? getDate(b) : (b && b.date)) || '');
      var amtA = Number(getAmount ? getAmount(a) : (a && (a.total !== undefined ? a.total : a.amount))) || 0;
      var amtB = Number(getAmount ? getAmount(b) : (b && (b.total !== undefined ? b.total : b.amount))) || 0;

      if (mode === 'date_desc') return dB.localeCompare(dA);
      if (mode === 'date_asc') return dA.localeCompare(dB);
      if (mode === 'amount_desc') return amtB - amtA;
      if (mode === 'amount_asc') return amtA - amtB;
      if (mode === 'type_inc') {
        var tA = getTypeOrder ? getTypeOrder(a) : (a && a.type === 'Income' ? 0 : 1);
        var tB = getTypeOrder ? getTypeOrder(b) : (b && b.type === 'Income' ? 0 : 1);
        if (tA !== tB) return tA - tB;
        return dB.localeCompare(dA);
      }
      if (mode === 'type_exp') {
        var eA = getTypeOrder ? (1 - getTypeOrder(a)) : (a && a.type === 'Expense' ? 0 : 1);
        var eB = getTypeOrder ? (1 - getTypeOrder(b)) : (b && b.type === 'Expense' ? 0 : 1);
        if (eA !== eB) return eA - eB;
        return dB.localeCompare(dA);
      }
      return 0;
    });
    return list;
  };

  window.setFinanceSort = function (sortKey) {
    window.finCurrentSort = sortKey || 'date_desc';
    window._dashboardTxPage = 0;
    var sMenu = document.getElementById('fin-sort-menu');
    if (sMenu) sMenu.style.display = 'none';

    var sortLabels = {
      'date_desc': 'Sort: Newest',
      'date_asc': 'Sort: Oldest',
      'amount_desc': 'Sort: High Amount',
      'amount_asc': 'Sort: Low Amount',
      'type_inc': 'Sort: Income First',
      'type_exp': 'Sort: Expense First'
    };
    var lbl = document.getElementById('fin-sort-btn-label');
    if (lbl) lbl.textContent = sortLabels[window.finCurrentSort] || 'Sort';

    document.querySelectorAll('#fin-sort-menu [data-sort-val]').forEach(function (el) {
      if (el.getAttribute('data-sort-val') === window.finCurrentSort) el.classList.add('active');
      else el.classList.remove('active');
    });

    if (window.VerdeToast) {
      window.VerdeToast.info('Sorted: ' + (sortLabels[window.finCurrentSort] || window.finCurrentSort));
    }

    window.refreshDashboardKPIs();
    if (typeof window.renderInvoicesTable === 'function') window.renderInvoicesTable();
    if (typeof window.renderExpensesTable === 'function') window.renderExpensesTable();
    if (typeof window.renderPaymentsTable === 'function') window.renderPaymentsTable();
  };

  window.handleFinanceGlobalSearch = function (val) {
    window.finGlobalSearchQuery = (val || '').toLowerCase().trim();
    window._dashboardTxPage = 0;
    window.renderDashboardTransactionsTable();
    if (typeof window.renderInvoicesTable === 'function') window.renderInvoicesTable();
    if (typeof window.renderExpensesTable === 'function') window.renderExpensesTable();
    if (typeof window.renderPaymentsTable === 'function') window.renderPaymentsTable();
  };

  window.navDashboardTransactions = function (delta) {
    window._dashboardTxPage = Math.max(0, (window._dashboardTxPage || 0) + delta);
    window.renderDashboardTransactionsTable && window.renderDashboardTransactionsTable();
  };

  window.renderDashboardTransactionsTable = function (customList) {
    var tb = document.getElementById('dashboard-transactions-body');
    if (!tb) return;

    var list = (customList || window._dashboardTransactions || []).slice();

    // Search filter
    var q = window.finGlobalSearchQuery || '';
    var searchInput = document.getElementById('dashboard-transactions-search');
    if (searchInput && typeof searchInput.value === 'string' && searchInput.value.trim()) {
      q = searchInput.value.trim().toLowerCase();
    }
    if (q) {
      list = list.filter(function (t) {
        return (t.description || '').toLowerCase().indexOf(q) !== -1 ||
          (t.category || '').toLowerCase().indexOf(q) !== -1 ||
          (t.type || '').toLowerCase().indexOf(q) !== -1 ||
          (t.refNumber || '').toLowerCase().indexOf(q) !== -1 ||
          (t.date || '').toLowerCase().indexOf(q) !== -1;
      });
    }

    // Apply sorting
    list = window._finSortRecords(list, window.finCurrentSort,
      function (a) { return a.date || ''; },
      function (a) { return Number(a.amount) || 0; },
      function (a) { return a.type === 'Income' ? 0 : 1; }
    );

    var totalItems = list.length;
    var totalPages = Math.ceil(totalItems / DASHBOARD_PAGE_SIZE) || 1;
    if (window._dashboardTxPage >= totalPages) window._dashboardTxPage = Math.max(0, totalPages - 1);

    var start = window._dashboardTxPage * DASHBOARD_PAGE_SIZE;
    var pageItems = list.slice(start, start + DASHBOARD_PAGE_SIZE);

    var periodLabel = (window.finCurrentMonth && window.finCurrentMonth !== 'ALL') ? ' for ' + formatMonthShort(window.finCurrentMonth) : '';
    var countEl = document.getElementById('dashboard-transactions-count');
    if (countEl) {
      countEl.textContent = totalItems + ' record' + (totalItems === 1 ? '' : 's') + periodLabel;
    }

    if (pageItems.length === 0) {
      var emptyMsg = (window.finCurrentMonth && window.finCurrentMonth !== 'ALL')
        ? 'No transactions recorded for ' + formatMonthKey(window.finCurrentMonth) + '. <button class="btn btn-ghost btn-sm" onclick="window.setFinanceMonth(\'ALL\')" style="margin-left:8px; text-decoration:underline;">View All Time</button>'
        : 'No transactions found matching your criteria.';
      tb.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:36px; color:var(--text-3); font-weight:600;">' + emptyMsg + '</td></tr>';
    } else {
      var html = '';
      pageItems.forEach(function (t) {
        var isIncome = (t.type === 'Income');
        var color = isIncome ? 'var(--success)' : 'var(--danger)';
        var sign = isIncome ? '+ ' : '- ';
        var badgeBg = isIncome ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)';
        var badgeColor = isIncome ? 'var(--success)' : 'var(--danger)';
        var statusColor = (t.status === 'Completed' || t.status === 'Paid') ? 'var(--success)' : 'var(--warning)';

        html += '<tr>' +
          '<td style="white-space:nowrap; font-weight:600; color:var(--text-2); font-size:12px;">' + (t.date || '—') + '</td>' +
          '<td style="font-weight:700; color:var(--text-1);">' + (t.description || 'Transaction') + '</td>' +
          '<td><span style="font-size:11px; padding:2px 8px; border-radius:12px; background:' + badgeBg + '; color:' + badgeColor + '; font-weight:700;">' + (t.type || 'Expense') + '</span></td>' +
          '<td style="color:var(--text-2);">' + (t.category || 'General') + '</td>' +
          '<td style="font-weight:800; font-size:13px; color:' + color + ';">' + sign + '₹' + Number(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</td>' +
          '<td><span style="font-size:11px; font-weight:700; color:' + statusColor + ';">' + (t.status || 'Completed') + '</span></td>' +
          '</tr>';
      });
      tb.innerHTML = html;
    }

    var pageInfo = document.getElementById('dashboard-transactions-page-info');
    if (pageInfo) pageInfo.textContent = 'Page ' + (window._dashboardTxPage + 1) + ' of ' + totalPages;
    var btnPrev = document.getElementById('dashboard-tx-prev-btn');
    if (btnPrev) btnPrev.disabled = (window._dashboardTxPage <= 0);
    var btnNext = document.getElementById('dashboard-tx-next-btn');
    if (btnNext) btnNext.disabled = (window._dashboardTxPage >= totalPages - 1);
  };

  /* ── Main KPI Calculation & Dashboard Synchronization ── */
  window.refreshDashboardKPIs = function () {
    // 1. Gather all data sources
    var invoices = [];
    var expenses = [];
    var payments = [];

    try {
      var rawInvs = (window._verdeMemoryStorage && window._verdeMemoryStorage[STORAGE_KEY]) || localStorage.getItem(STORAGE_KEY);
      if (rawInvs) invoices = JSON.parse(rawInvs);
    } catch (e) { }
    if (!Array.isArray(invoices)) invoices = [];

    try {
      var rawExp = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_finance_expenses']) || localStorage.getItem('verde_os_finance_expenses');
      if (rawExp) expenses = JSON.parse(rawExp);
    } catch (e) { }
    if (!Array.isArray(expenses)) expenses = [];

    try {
      var rawPay = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_os_finance_payments']) || localStorage.getItem('verde_os_finance_payments');
      if (rawPay) payments = JSON.parse(rawPay);
    } catch (e) { }
    if (!Array.isArray(payments) || payments.length === 0) {
      try {
        var rawBkp = (window._verdeMemoryStorage && window._verdeMemoryStorage['verde_finance_payments_backup']) || localStorage.getItem('verde_finance_payments_backup');
        if (rawBkp) payments = JSON.parse(rawBkp);
      } catch (e) { }
    }
    if (!Array.isArray(payments)) payments = [];

    // 2. Discover all active months from transactions
    var activeMonthsMap = {};
    function registerMonthData(rec, type) {
      var mKey = getRecordMonthKey(rec);
      if (!mKey) return;
      if (!activeMonthsMap[mKey]) activeMonthsMap[mKey] = { rev: 0, exp: 0, count: 0 };
      activeMonthsMap[mKey].count++;
      if (type === 'rev') activeMonthsMap[mKey].rev += (Number(rec.amount || rec.total) || 0);
      if (type === 'exp') activeMonthsMap[mKey].exp += (Number(rec.amount || rec.total) || 0);
    }

    invoices.forEach(function (inv) {
      if (inv.status === 'Paid') registerMonthData(inv, 'rev');
    });
    payments.forEach(function (pay) {
      if (pay.status === 'Completed' || pay.status === 'Paid') {
        if (pay.type === 'Income' || pay.type === 'Invoice') registerMonthData(pay, 'rev');
      }
    });
    expenses.forEach(function (exp) {
      if (exp.status !== 'Rejected') registerMonthData(exp, 'exp');
    });

    var sortedMonths = Object.keys(activeMonthsMap).sort(function (a, b) { return b.localeCompare(a); });

    // Populate header month dropdown menu
    var monthMenuListEl = document.getElementById('fin-month-menu-list');
    if (monthMenuListEl) {
      if (sortedMonths.length === 0) {
        monthMenuListEl.innerHTML = '<div style="padding:8px 14px; font-size:12px; color:var(--text-3);">No transactions recorded yet</div>';
      } else {
        var mHtml = '';
        sortedMonths.forEach(function (mKey) {
          var item = activeMonthsMap[mKey];
          var isActive = (window.finCurrentMonth === mKey);
          var revK = (item.rev / 1000).toFixed(1) + 'K';
          var expK = (item.exp / 1000).toFixed(1) + 'K';
          mHtml += '<div class="fin-menu-item ' + (isActive ? 'active' : '') + '" data-month-val="' + mKey + '" onclick="window.setFinanceMonth(\'' + mKey + '\')">' +
            '<span>' + formatMonthKey(mKey) + '</span>' +
            '<span style="font-size:11px; font-weight:700; opacity:0.85;">+' + revK + ' / -' + expK + '</span>' +
            '</div>';
        });
        monthMenuListEl.innerHTML = mHtml;
      }
    }

    // Update active highlight on All Time and This Month items
    var allTimeMenuItem = document.querySelector('#fin-month-menu [data-month-val="ALL"]');
    if (allTimeMenuItem) {
      if (window.finCurrentMonth === 'ALL') allTimeMenuItem.classList.add('active');
      else allTimeMenuItem.classList.remove('active');
    }
    var curMonthMenuItem = document.querySelector('#fin-month-menu [data-month-val="CURRENT"]');
    if (curMonthMenuItem) {
      if (window.finCurrentMonth === getCurrentMonthKey()) curMonthMenuItem.classList.add('active');
      else curMonthMenuItem.classList.remove('active');
    }

    // Update quick pills in dashboard banner — fixed: All Time, Current Month, Previous Month
    var quickPillsEl = document.getElementById('fin-quick-period-pills');
    if (quickPillsEl) {
      var curMKey = getCurrentMonthKey();
      var now2 = new Date();
      var prev2 = new Date(now2.getFullYear(), now2.getMonth() - 1, 1);
      var prevMKey = prev2.getFullYear() + '-' + String(prev2.getMonth() + 1).padStart(2, '0');

      var isAllTime = (window.finCurrentMonth === 'ALL');
      var isCurMonth = (window.finCurrentMonth === curMKey);
      var isPrevMonth = (window.finCurrentMonth === prevMKey);

      var pillsHtml = '';
      pillsHtml += '<button class="fin-period-pill ' + (isAllTime ? 'active' : '') + '" onclick="window.setFinanceMonth(\'ALL\')"      title="View All Time">All Time</button>';
      pillsHtml += '<button class="fin-period-pill ' + (isCurMonth ? 'active' : '') + '" onclick="window.setFinanceMonth(\'' + curMKey + '\')" title="Filter to current month">Current Month</button>';
      pillsHtml += '<button class="fin-period-pill ' + (isPrevMonth ? 'active' : '') + '" onclick="window.setFinanceMonth(\'' + prevMKey + '\')" title="Filter to previous month">Previous Month</button>';
      quickPillsEl.innerHTML = pillsHtml;
    }

    // Update Banner Choose Month Action Button
    var bannerActionBtn = document.getElementById('fin-banner-choose-month-btn');
    var bannerActionLabel = document.getElementById('fin-banner-choose-month-label');
    if (bannerActionLabel) {
      if (window.finCurrentMonth && window.finCurrentMonth !== 'ALL') {
        bannerActionLabel.textContent = 'Month: ' + formatMonthShort(window.finCurrentMonth);
      } else {
        bannerActionLabel.textContent = 'Choose Month';
      }
    }
    if (bannerActionBtn) {
      if (window.finCurrentMonth && window.finCurrentMonth !== 'ALL') {
        bannerActionBtn.classList.add('active');
      } else {
        bannerActionBtn.classList.remove('active');
      }
    }

    // Update header button label & banner active name
    var btnMonthLabel = document.getElementById('fin-month-btn-label');
    if (btnMonthLabel) {
      btnMonthLabel.textContent = window.finCurrentMonth === 'ALL' ? 'Month: All Time' : 'Month: ' + formatMonthShort(window.finCurrentMonth);
    }
    var activePeriodName = document.getElementById('fin-active-period-name');
    if (activePeriodName) {
      activePeriodName.textContent = window.finCurrentMonth === 'ALL' ? 'All Time (Full History)' : formatMonthKey(window.finCurrentMonth);
    }
    var clearPeriodBtn = document.getElementById('fin-clear-period-btn');
    if (clearPeriodBtn) {
      clearPeriodBtn.style.display = (window.finCurrentMonth === 'ALL') ? 'none' : 'inline-flex';
    }

    // 3. Filter data for the active period (or keep all if ALL)
    var isFilteredMonth = (window.finCurrentMonth && window.finCurrentMonth !== 'ALL');
    var targetMonth = window.finCurrentMonth;

    var totalRevenue = 0;
    var pendingInvoices = 0;
    var countedPaidInvoices = new Set();

    invoices.forEach(function (inv) {
      var invM = getRecordMonthKey(inv);
      var matchMonth = (!isFilteredMonth || invM === targetMonth);

      if (inv.status === 'Paid' && matchMonth) {
        totalRevenue += (Number(inv.total) || 0);
        if (inv.invoiceNumber) countedPaidInvoices.add(inv.invoiceNumber);
        if (inv.id) countedPaidInvoices.add(inv.id);
      }
      if (inv.status !== 'Paid' && inv.status !== 'Cancelled' && matchMonth) {
        pendingInvoices++;
      }
    });

    // Include completed Income payments
    payments.forEach(function (pay) {
      var payM = getRecordMonthKey(pay);
      var matchMonth = (!isFilteredMonth || payM === targetMonth);

      if ((pay.status === 'Completed' || pay.status === 'Paid') && matchMonth) {
        if (pay.type === 'Income') {
          totalRevenue += (Number(pay.amount) || 0);
        } else if (pay.type === 'Invoice' && pay.refNumber && !countedPaidInvoices.has(pay.refNumber)) {
          totalRevenue += (Number(pay.amount) || 0);
        }
      }
    });

    var totalExpenses = 0;
    expenses.forEach(function (exp) {
      var expM = getRecordMonthKey(exp);
      var matchMonth = (!isFilteredMonth || expM === targetMonth);

      if (exp.status !== 'Rejected' && matchMonth) {
        totalExpenses += (Number(exp.total || exp.amount) || 0);
      }
    });

    var netProfit = totalRevenue - totalExpenses;

    function fmt(n) { return '\u20b9' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

    // 4. Update Top KPI Cards
    var elRev = document.getElementById('kpi-total-revenue');
    var elExp = document.getElementById('kpi-total-expenses');
    var elNet = document.getElementById('kpi-net-profit');
    var elPend = document.getElementById('kpi-pending-invoices');

    if (elRev) elRev.textContent = fmt(totalRevenue);
    if (elExp) elExp.textContent = fmt(totalExpenses);
    if (elNet) {
      elNet.textContent = (netProfit >= 0 ? '' : '- ') + fmt(Math.abs(netProfit));
      elNet.style.color = netProfit >= 0 ? 'var(--success)' : 'var(--danger)';
    }
    if (elPend) elPend.textContent = pendingInvoices;

    // Update KPI Card Labels
    var periodSuffix = isFilteredMonth ? ' (' + formatMonthShort(targetMonth) + ')' : ' (All Time)';
    var lblRev = document.getElementById('kpi-label-revenue');
    var lblExp = document.getElementById('kpi-label-expenses');
    var lblNet = document.getElementById('kpi-label-net-profit');
    var lblPend = document.getElementById('kpi-label-pending');

    if (lblRev) lblRev.textContent = (isFilteredMonth ? 'Revenue' : 'Total Revenue') + periodSuffix;
    if (lblExp) lblExp.textContent = (isFilteredMonth ? 'Expenses' : 'Total Expenses') + periodSuffix;
    if (lblNet) lblNet.textContent = 'Net Profit' + periodSuffix;
    if (lblPend) lblPend.textContent = 'Pending Invoices' + periodSuffix;

    // 5. Cash Flow Overview Card
    var elCashVal = document.getElementById('dashboard-cashflow-value');
    var elCashLbl = document.getElementById('dashboard-cashflow-label');
    if (elCashVal) {
      if (netProfit > 0) {
        elCashVal.textContent = '+ ' + fmt(netProfit);
        elCashVal.style.color = 'var(--success)';
      } else if (netProfit < 0) {
        elCashVal.textContent = '- ' + fmt(Math.abs(netProfit));
        elCashVal.style.color = 'var(--danger)';
      } else {
        elCashVal.textContent = '\u20b90.00';
        elCashVal.style.color = 'var(--text-2)';
      }
    }
    if (elCashLbl) {
      var periodDesc = isFilteredMonth ? 'for ' + formatMonthKey(targetMonth) : 'All-Time Cumulative';
      if (netProfit > 0) {
        elCashLbl.textContent = 'Positive Net Cash Flow (' + periodDesc + ')';
      } else if (netProfit < 0) {
        elCashLbl.textContent = 'Negative Net Cash Flow (' + periodDesc + ')';
      } else {
        elCashLbl.textContent = 'Neutral Cash Flow (' + periodDesc + ')';
      }
    }

    // 6. Dynamic 6-Month Charts (Clickable to switch months!)
    var months = [];
    var now = new Date();
    for (var i = 5; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      var y = d.getFullYear();
      var m = String(d.getMonth() + 1).padStart(2, '0');
      var key = y + '-' + m;
      var label = d.toLocaleDateString('en-IN', { month: 'short' });
      months.push({ key: key, label: label, revenue: 0, expenses: 0 });
    }

    invoices.forEach(function (inv) {
      if (inv.status === 'Paid') {
        var dStr = inv.issueDate || inv.dueDate || '';
        months.forEach(function (m) {
          if (dStr.indexOf(m.key) === 0) {
            m.revenue += (Number(inv.total) || 0);
          }
        });
      }
    });

    payments.forEach(function (pay) {
      if (pay.status === 'Completed' || pay.status === 'Paid') {
        if (pay.type === 'Income' || (pay.type === 'Invoice' && pay.refNumber && !countedPaidInvoices.has(pay.refNumber))) {
          var dStr = pay.date || '';
          months.forEach(function (m) {
            if (dStr.indexOf(m.key) === 0) {
              m.revenue += (Number(pay.amount) || 0);
            }
          });
        }
      }
    });

    expenses.forEach(function (exp) {
      if (exp.status !== 'Rejected') {
        var dStr = exp.date || '';
        months.forEach(function (m) {
          if (dStr.indexOf(m.key) === 0) {
            m.expenses += (Number(exp.total || exp.amount) || 0);
          }
        });
      }
    });

    var maxRev = Math.max.apply(null, months.map(function (m) { return m.revenue; }).concat([1000]));
    var maxExp = Math.max.apply(null, months.map(function (m) { return m.expenses; }).concat([1000]));

    var chartRevEl = document.getElementById('chart-revenue-bars');
    var chartExpEl = document.getElementById('chart-expenses-bars');

    if (chartRevEl) {
      var revHtml = '';
      months.forEach(function (m) {
        var isColActive = (window.finCurrentMonth === m.key);
        var pct = maxRev > 0 ? Math.round((m.revenue / maxRev) * 100) : 0;
        revHtml += '<div class="fin-chart-col ' + (isColActive ? 'active' : '') + '" style="display:flex; flex-direction:column; align-items:center; gap:6px; flex:1; cursor:pointer;" onclick="window.setFinanceMonth && window.setFinanceMonth(\'' + (isColActive ? 'ALL' : m.key) + '\')" title="' + m.label + ': ' + fmt(m.revenue) + ' (Click to filter)">' +
          '<div style="font-size:11px; font-weight:700; color:' + (isColActive ? 'var(--primary)' : 'var(--text-3)') + ';">' + (m.revenue > 0 ? (m.revenue >= 1000 ? Math.round(m.revenue / 1000) + 'k' : m.revenue) : '0') + '</div>' +
          '<div style="height:120px; width:100%; display:flex; align-items:flex-end; justify-content:center; background:var(--bg-2); border-radius:6px; padding:4px 6px;">' +
          '<div style="width:100%; height:' + Math.max(pct, 4) + '%; background:' + (isColActive ? 'var(--primary)' : 'var(--success)') + '; border-radius:4px; transition:height 0.3s ease;"></div>' +
          '</div>' +
          '<div style="font-size:11px; font-weight:700; color:' + (isColActive ? 'var(--primary)' : 'var(--text-2)') + ';">' + m.label + '</div>' +
          '</div>';
      });
      chartRevEl.innerHTML = revHtml;
    }

    if (chartExpEl) {
      var expHtml = '';
      months.forEach(function (m) {
        var isColActive = (window.finCurrentMonth === m.key);
        var pct = maxExp > 0 ? Math.round((m.expenses / maxExp) * 100) : 0;
        expHtml += '<div class="fin-chart-col ' + (isColActive ? 'active' : '') + '" style="display:flex; flex-direction:column; align-items:center; gap:6px; flex:1; cursor:pointer;" onclick="window.setFinanceMonth && window.setFinanceMonth(\'' + (isColActive ? 'ALL' : m.key) + '\')" title="' + m.label + ': ' + fmt(m.expenses) + ' (Click to filter)">' +
          '<div style="font-size:11px; font-weight:700; color:' + (isColActive ? 'var(--danger)' : 'var(--text-3)') + ';">' + (m.expenses > 0 ? (m.expenses >= 1000 ? Math.round(m.expenses / 1000) + 'k' : m.expenses) : '0') + '</div>' +
          '<div style="height:120px; width:100%; display:flex; align-items:flex-end; justify-content:center; background:var(--bg-2); border-radius:6px; padding:4px 6px;">' +
          '<div style="width:100%; height:' + Math.max(pct, 4) + '%; background:var(--danger); border-radius:4px; transition:height 0.3s ease; opacity:' + (isColActive ? '1' : '0.85') + ';"></div>' +
          '</div>' +
          '<div style="font-size:11px; font-weight:700; color:' + (isColActive ? 'var(--danger)' : 'var(--text-2)') + ';">' + m.label + '</div>' +
          '</div>';
      });
      chartExpEl.innerHTML = expHtml;
    }

    // 7. Month-filtered Recent Transactions collection
    var allTransactions = [];

    // All active Paid invoices
    invoices.forEach(function (inv) {
      if (inv.status === 'Paid') {
        var mKey = getRecordMonthKey(inv);
        if (!isFilteredMonth || mKey === targetMonth) {
          allTransactions.push({
            date: inv.issueDate || inv.dueDate || '',
            description: 'Invoice ' + (inv.invoiceNumber || 'Paid') + (inv.projectName ? ' — ' + inv.projectName : ''),
            category: inv.clientName || 'Client Services',
            type: 'Income',
            amount: Number(inv.total) || 0,
            status: 'Completed'
          });
        }
      }
    });

    // All active Expenses
    expenses.forEach(function (exp) {
      if (exp.status !== 'Rejected') {
        var mKey = getRecordMonthKey(exp);
        if (!isFilteredMonth || mKey === targetMonth) {
          allTransactions.push({
            date: exp.date || '',
            description: (exp.title || 'Expense') + (exp.expenseId ? ' (' + exp.expenseId + ')' : ''),
            category: exp.category || 'Operations',
            type: 'Expense',
            amount: Number(exp.total || exp.amount) || 0,
            status: exp.status === 'Paid' ? 'Completed' : (exp.status || 'Pending')
          });
        }
      }
    });

    // Recorded Payments
    payments.forEach(function (pay) {
      var mKey = getRecordMonthKey(pay);
      if (!isFilteredMonth || mKey === targetMonth) {
        allTransactions.push({
          date: pay.date || pay.paidAt || '',
          description: (pay.type === 'Income' ? 'Direct Income' : (pay.type || 'Payment') + ' Payment') + (pay.refNumber && pay.refNumber !== 'Direct Income' ? ' (' + pay.refNumber + ')' : (pay.paymentId ? ' (' + pay.paymentId + ')' : '')),
          category: pay.clientVendor || pay.category || (pay.type === 'Income' ? 'Client Income' : 'Various'),
          type: pay.type === 'Expense' ? 'Expense' : 'Income',
          amount: Number(pay.amount) || 0,
          status: (pay.status === 'Completed' || pay.status === 'Paid') ? 'Completed' : 'Pending'
        });
      }
    });

    window._dashboardTransactions = allTransactions;
    window.renderDashboardTransactionsTable(allTransactions);
  };

  /* Global Outside Click Handler to Close Menus */
  document.addEventListener('click', function (e) {
    var popover = document.getElementById('fin-banner-month-popover');
    var wrap = document.querySelector('.fin-banner-month-picker-wrap');
    if (popover && wrap && !wrap.contains(e.target)) {
      popover.style.display = 'none';
    }

    var mMenu = document.getElementById('fin-month-menu');
    var monthWrap = document.querySelector('.fin-month-selector-wrap');
    if (mMenu && monthWrap && !monthWrap.contains(e.target)) {
      mMenu.style.display = 'none';
    }

    var sMenu = document.getElementById('fin-sort-menu');
    var sortWrap = document.querySelector('.fin-sort-selector-wrap');
    if (sMenu && sortWrap && !sortWrap.contains(e.target)) {
      sMenu.style.display = 'none';
    }
  });

  /* ── Tab Switching ── */
  window.switchFinanceTab = function (tabId) {
    if (!tabId) tabId = 'dashboard';
    try { sessionStorage.setItem('verde_finance_active_tab', tabId); } catch (e) { }

    document.querySelectorAll('.fin-main-tab').forEach(function (t) { t.classList.remove('active'); });
    document.querySelectorAll('.view-content').forEach(function (v) { v.classList.remove('active'); });

    var viewEl = document.getElementById('view-' + tabId);
    if (viewEl) viewEl.classList.add('active');

    var tabs = document.querySelectorAll('.fin-main-tab');
    tabs.forEach(function (t) {
      if (t.textContent.trim().toLowerCase() === tabId) t.classList.add('active');
    });

    if (tabId === 'dashboard') {
      window.refreshDashboardKPIs();
    }
    if (tabId === 'invoices') {
      renderInvoicesKPI();
      renderInvoicesTable();
    }
  };

  /* ── Status Badge Helper ── */
  function statusBadge(status) {
    var cls = 'badge-neutral';
    if (status === 'Paid') cls = 'badge-success';
    else if (status === 'Sent') cls = 'badge-info';
    else if (status === 'Partially Paid') cls = 'badge-warning';
    else if (status === 'Overdue') cls = 'badge-danger';
    else if (status === 'Cancelled') cls = 'badge-danger';
    else if (status === 'Draft') cls = 'badge-neutral';
    return '<span class="badge ' + cls + '">' + status + '</span>';
  }

  /* ── KPI Rendering ── */
  function renderInvoicesKPI() {
    var outstanding = 0, paid = 0, overdue = 0, draft = 0;
    financeInvoices.forEach(function (inv) {
      var amt = Number(inv.total) || 0;
      if (inv.status === 'Paid') paid += amt;
      else if (inv.status !== 'Cancelled') outstanding += amt;
      if (inv.status === 'Overdue') overdue++;
      if (inv.status === 'Draft') draft++;
    });
    var elOut = document.getElementById('inv-kpi-outstanding');
    var elPaid = document.getElementById('inv-kpi-paid');
    var elOver = document.getElementById('inv-kpi-overdue');
    var elDraft = document.getElementById('inv-kpi-draft');
    if (elOut) elOut.textContent = fmtMoney(outstanding);
    if (elPaid) elPaid.textContent = fmtMoney(paid);
    if (elOver) elOver.textContent = overdue;
    if (elDraft) elDraft.textContent = draft;
  }

  /* ── Table Rendering ── */
  window.renderInvoicesTable = function () {
    var tbody = document.getElementById('invoices-table-body');
    if (!tbody) return;

    var searchEl = document.getElementById('invoice-search-input');
    var query = searchEl ? searchEl.value.toLowerCase().trim() : '';

    var filtered = financeInvoices.filter(function (inv) {
      if (!query) return true;
      return (inv.invoiceNumber || '').toLowerCase().indexOf(query) !== -1 ||
        (inv.clientName || '').toLowerCase().indexOf(query) !== -1 ||
        (inv.projectName || '').toLowerCase().indexOf(query) !== -1 ||
        (inv.status || '').toLowerCase().indexOf(query) !== -1;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:48px 24px; color:var(--text-3); font-weight:600;">No invoices found. Click "+ Create Invoice" to get started.</td></tr>';
      return;
    }

    if (typeof window._finSortRecords === 'function') {
      filtered = window._finSortRecords(filtered, window.finCurrentSort,
        function (inv) { return inv.issueDate || inv.dueDate || ''; },
        function (inv) { return Number(inv.total || inv.amount) || 0; },
        function () { return 0; }
      );
    }

    var html = '';
    filtered.forEach(function (inv) {
      html += '<tr>' +
        '<td style="font-weight:700; white-space:nowrap;">' + inv.invoiceNumber + '</td>' +
        '<td style="font-weight:600;">' + (inv.clientName || '—') + '</td>' +
        '<td style="color:var(--text-2);">' + (inv.projectName || '—') + '</td>' +
        '<td style="white-space:nowrap;">' + fmtDate(inv.issueDate) + '</td>' +
        '<td style="white-space:nowrap;">' + fmtDate(inv.dueDate) + '</td>' +
        '<td style="font-weight:700;">' + fmtMoney(inv.subtotal) + '</td>' +
        '<td>' + fmtMoney(inv.gst) + '</td>' +
        '<td style="font-weight:800;">' + fmtMoney(inv.total) + '</td>' +
        '<td>' + statusBadge(inv.status) + '</td>' +
        '<td style="text-align:right; white-space:nowrap;">' +
        '<button type="button" class="btn btn-ghost btn-sm" style="border:1px solid var(--border);" onclick="window.toggleInvMenu(\'' + escAttr(inv.id) + '\', this, event)">⋯</button>' +
        '</td>' +
        '</tr>';
    });
    tbody.innerHTML = html;
  };

  /* ── Invoice Action Menu Portal ── */
  function findInvoiceById(id) {
    return financeInvoices.find(function (i) {
      return i && (String(i.id) === String(id) || String(i.invoiceNumber) === String(id));
    });
  }

  function closeInvPortal() {
    var portal = document.getElementById('inv-action-portal');
    if (portal) {
      portal.style.display = 'none';
      portal.dataset.activeId = '';
      portal._triggerBtn = null;
    }
  }

  function getInvPortal() {
    var el = document.getElementById('inv-action-portal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'inv-action-portal';
      el.style.cssText = 'position:fixed; z-index:10050; display:none; background:var(--surface); border:1px solid var(--border); border-radius:8px; box-shadow:var(--shadow-md); min-width:170px; padding:4px 0;';
      document.body.appendChild(el);
    }
    if (!window.__invPortalOutsideBound) {
      window.__invPortalOutsideBound = true;
      document.addEventListener('click', function (ev) {
        var portal = document.getElementById('inv-action-portal');
        if (!portal || portal.style.display === 'none') return;
        if (portal.contains(ev.target)) return;
        if (portal._triggerBtn && portal._triggerBtn.contains(ev.target)) return;
        closeInvPortal();
      });
    }
    return el;
  }
  function invMenuItem(label, color, disabled, onclick) {
    var el = document.createElement('div');
    el.style.cssText = 'padding:8px 16px; font-size:13px; font-weight:600; cursor:pointer; color:' + color + ';' + (disabled ? ' opacity:0.4; pointer-events:none;' : '');
    el.textContent = label;
    if (!disabled) {
      el.addEventListener('mouseover', function () { el.style.background = 'var(--bg-2)'; });
      el.addEventListener('mouseout', function () { el.style.background = 'transparent'; });
      el.addEventListener('click', onclick);
    }
    return el;
  }
  function invMenuDivider() {
    var el = document.createElement('div');
    el.style.cssText = 'height:1px; background:var(--border); margin:4px 0;';
    return el;
  }

  window.toggleInvMenu = function (id, btn, ev) {
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    var portal = getInvPortal();

    // Toggle off if same button clicked again
    if (portal.dataset.activeId === String(id) && portal.style.display === 'block') {
      closeInvPortal();
      return;
    }

    var inv = findInvoiceById(id);
    if (!inv) return;

    var canSent = inv.status === 'Draft';
    var canPaid = inv.status !== 'Paid' && inv.status !== 'Cancelled';

    // Build menu
    portal.innerHTML = '';
    portal.appendChild(invMenuItem('View Invoice', 'var(--text-1)', false, function () { closeInvPortal(); window.viewInvoice(inv.id); }));
    portal.appendChild(invMenuItem('Edit Invoice', 'var(--text-1)', false, function () { closeInvPortal(); window.editInvoice(inv.id); }));
    portal.appendChild(invMenuItem('Duplicate', 'var(--text-1)', false, function () { closeInvPortal(); window.duplicateInvoice(inv.id); }));
    portal.appendChild(invMenuDivider());
    portal.appendChild(invMenuItem('Mark as Sent', 'var(--text-1)', !canSent, function () { closeInvPortal(); window.updateInvoiceStatus(inv.id, 'Sent'); }));
    portal.appendChild(invMenuItem('Mark as Paid', 'var(--success)', !canPaid, function () { closeInvPortal(); window.updateInvoiceStatus(inv.id, 'Paid'); }));
    portal.appendChild(invMenuItem('Download PDF', 'var(--primary)', false, function () { closeInvPortal(); window.downloadInvoicePDF(inv.id); }));
    portal.appendChild(invMenuDivider());
    portal.appendChild(invMenuItem('Delete', 'var(--danger)', false, function () { closeInvPortal(); window.deleteInvoice(inv.id); }));

    // Position using fixed coords from button
    var rect = btn.getBoundingClientRect();
    portal.style.display = 'block';
    portal.dataset.activeId = String(inv.id);
    portal._triggerBtn = btn;

    // Flip above if not enough room below
    var portalH = portal.offsetHeight;
    var spaceBelow = window.innerHeight - rect.bottom;
    var top = spaceBelow >= portalH ? rect.bottom + 4 : rect.top - portalH - 4;

    // Align right edge with button, clamp to viewport
    var right = window.innerWidth - rect.right;
    portal.style.top = Math.max(8, top) + 'px';
    portal.style.right = Math.max(8, right) + 'px';
    portal.style.left = 'auto';
  };



  /* ── Build Client & Project Options (Live CRM + Projects) ── */
  function escAttr(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function readStoreArray(key) {
    try {
      var raw = (window._verdeMemoryStorage && window._verdeMemoryStorage[key]) || localStorage.getItem(key);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  window._finHelpers = {
    escAttr: escAttr,
    readStoreArray: readStoreArray
  };

  function getClientOptions(selectedId, selectedName) {
    var crmClients = readStoreArray('verde_os_crm_clients').filter(function (c) {
      return c && !c.isDeleted && c.status !== 'Deleted';
    });
    var crmLeads = readStoreArray('verde_os_crm_leads').filter(function (l) {
      return l && !l.isDeleted && l.status !== 'Deleted' && l.status !== 'Lost';
    });
    if (crmClients.length === 0 && window.VerdeMockData && Array.isArray(window.VerdeMockData.clients)) {
      crmClients = window.VerdeMockData.clients;
    }

    var seenNames = {};
    var html = '<option value="">— Select Client —</option>';
    var matchedSelected = false;

    crmClients.forEach(function (c) {
      var displayName = c.company || c.contactPerson || c.name || c.id;
      var label = c.company && c.contactPerson ? (c.company + ' (' + c.contactPerson + ')') : displayName;
      seenNames[String(displayName).trim().toLowerCase()] = true;
      var isSel = (selectedId && c.id === selectedId) || (!selectedId && selectedName && displayName === selectedName);
      if (isSel) matchedSelected = true;
      html += '<option value="' + escAttr(c.id) + '" data-name="' + escAttr(displayName) + '"' + (isSel ? ' selected' : '') + '>' + escAttr(label) + '</option>';
    });

    crmLeads.forEach(function (l) {
      var displayName = l.company || l.contactPerson || l.name;
      if (!displayName) return;
      var key = String(displayName).trim().toLowerCase();
      if (seenNames[key]) return;
      seenNames[key] = true;
      var label = l.company && (l.contactPerson || l.name) ? (l.company + ' (' + (l.contactPerson || l.name) + ') — Lead') : (displayName + ' — Lead');
      var isSel = (selectedId && l.id === selectedId) || (!selectedId && selectedName && displayName === selectedName);
      if (isSel) matchedSelected = true;
      html += '<option value="' + escAttr(l.id) + '" data-name="' + escAttr(displayName) + '"' + (isSel ? ' selected' : '') + '>' + escAttr(label) + '</option>';
    });

    if (selectedId && !matchedSelected && selectedName) {
      html += '<option value="' + escAttr(selectedId) + '" data-name="' + escAttr(selectedName) + '" selected>' + escAttr(selectedName) + '</option>';
    }
    return html;
  }

  function getProjectOptions(selectedId, selectedName) {
    var projects = readStoreArray('verde_os_projects').filter(function (p) {
      return p && !p.isDeleted && p.status !== 'Deleted';
    });
    if (projects.length === 0 && window.VerdeMockData && Array.isArray(window.VerdeMockData.projects)) {
      projects = window.VerdeMockData.projects;
    }

    var html = '<option value="">— Select Project —</option>';
    var matchedSelected = false;
    projects.forEach(function (p) {
      var pName = p.name || p.title || p.id;
      var clientTag = (p.client && p.client !== 'Self Project' && p.client !== 'Demo Projects') ? (' — ' + p.client) : '';
      var isSel = (selectedId && p.id === selectedId) || (!selectedId && selectedName && pName === selectedName);
      if (isSel) matchedSelected = true;
      html += '<option value="' + escAttr(p.id) + '" data-name="' + escAttr(pName) + '"' + (isSel ? ' selected' : '') + '>' + escAttr(pName + clientTag) + '</option>';
    });

    if (selectedId && !matchedSelected && selectedName) {
      html += '<option value="' + escAttr(selectedId) + '" data-name="' + escAttr(selectedName) + '" selected>' + escAttr(selectedName) + '</option>';
    }
    return html;
  }

  function hydrateInvoiceSelectsFromSupabase(clientId, clientName, projectId, projectName) {
    if (!window.verdeSupabase) return;
    var clientEl = document.getElementById('inv-form-client');
    var projEl = document.getElementById('inv-form-project');
    if (clientEl && readStoreArray('verde_os_crm_clients').length === 0) {
      Promise.all([
        window.verdeSupabase.from('crm_clients').select('*'),
        window.verdeSupabase.from('crm_leads').select('*')
      ]).then(function (results) {
        window._verdeMemoryStorage = window._verdeMemoryStorage || {};
        if (results[0] && Array.isArray(results[0].data)) {
          window._verdeMemoryStorage['verde_os_crm_clients'] = JSON.stringify(results[0].data);
          try { localStorage.setItem('verde_os_crm_clients', JSON.stringify(results[0].data)); } catch (e) { }
        }
        if (results[1] && Array.isArray(results[1].data)) {
          window._verdeMemoryStorage['verde_os_crm_leads'] = JSON.stringify(results[1].data);
          try { localStorage.setItem('verde_os_crm_leads', JSON.stringify(results[1].data)); } catch (e) { }
        }
        var el = document.getElementById('inv-form-client');
        if (el) el.innerHTML = getClientOptions(el.value || clientId, clientName);
      }).catch(function () { });
    }
    if (projEl && readStoreArray('verde_os_projects').length === 0) {
      window.verdeSupabase.from('projects').select('*').then(function (res) {
        if (res && Array.isArray(res.data)) {
          window._verdeMemoryStorage = window._verdeMemoryStorage || {};
          window._verdeMemoryStorage['verde_os_projects'] = JSON.stringify(res.data);
          try { localStorage.setItem('verde_os_projects', JSON.stringify(res.data)); } catch (e) { }
          var el = document.getElementById('inv-form-project');
          if (el) el.innerHTML = getProjectOptions(el.value || projectId, projectName);
        }
      }).catch(function () { });
    }
  }

  /* ── Build Line Items HTML ── */
  function buildItemRowHTML(item, idx) {
    item = item || { description: '', subdescription: '', qty: '1', unitPrice: 0 };
    var qtyVal = item.qty !== undefined && item.qty !== null && item.qty !== '' ? String(item.qty) : '1';
    var qtyNum = parseFloat(qtyVal) || 0;
    var unitPrice = item.unitPrice !== undefined ? item.unitPrice : 0;
    var lineTotal = qtyNum * (parseFloat(unitPrice) || 0);
    return '<tr class="inv-item-row" data-item-idx="' + idx + '" style="border-bottom:1px solid var(--border-subtle, var(--border));">' +
      '<td style="width:54px; vertical-align:top; padding:8px 4px;">' +
      '<div style="display:flex; align-items:center; gap:2px;">' +
      '<span class="inv-item-handle" title="Drag to reorder" style="cursor:grab; color:var(--text-3); padding:4px 2px; font-size:13px; line-height:1; user-select:none;">⋮⋮</span>' +
      '<div style="display:flex; flex-direction:column; gap:2px;">' +
      '<button type="button" class="btn btn-ghost btn-sm inv-move-up" title="Move Up" style="padding:1px 4px; font-size:10px; line-height:1.1; min-height:0; height:16px;" onclick="window.moveInvoiceLineItem(this, -1)">▲</button>' +
      '<button type="button" class="btn btn-ghost btn-sm inv-move-down" title="Move Down" style="padding:1px 4px; font-size:10px; line-height:1.1; min-height:0; height:16px;" onclick="window.moveInvoiceLineItem(this, 1)">▼</button>' +
      '</div>' +
      '</div>' +
      '</td>' +
      '<td style="vertical-align:top; padding:8px 4px; min-width:220px;">' +
      '<input class="modal-table-input inv-item-desc" type="text" value="' + escAttr(item.description || '') + '" placeholder="Description" />' +
      '<input class="modal-table-input inv-item-subdesc" type="text" value="' + escAttr(item.subdescription || '') + '" placeholder="Subdescription (optional)" style="margin-top:5px; font-size:11.5px; color:var(--text-2); padding:5px 8px;" />' +
      '</td>' +
      '<td style="width:74px; vertical-align:top; padding:8px 4px;"><input class="modal-table-input inv-item-qty" type="text" value="' + escAttr(qtyVal) + '" placeholder="1" oninput="window.recalcInvoiceForm()" /></td>' +
      '<td style="width:110px; vertical-align:top; padding:8px 4px;"><input class="modal-table-input inv-item-price" type="number" min="0" step="0.01" value="' + unitPrice + '" oninput="window.recalcInvoiceForm()" /></td>' +
      '<td class="inv-item-total" style="width:110px; vertical-align:top; padding:14px 4px 8px; font-weight:700; text-align:right; white-space:nowrap;">' + fmtMoney(lineTotal) + '</td>' +
      '<td style="width:36px; vertical-align:top; padding:8px 2px; text-align:center;"><button type="button" class="btn btn-ghost btn-sm" title="Remove Item" style="color:var(--danger); padding:6px;" onclick="window.removeInvoiceLineItem(this)">✕</button></td>' +
      '</tr>';
  }

  function updateInvoiceItemMoveButtons() {
    var rows = document.querySelectorAll('#inv-items-body tr');
    rows.forEach(function (row, index) {
      row.setAttribute('data-item-idx', index);
      var upBtn = row.querySelector('.inv-move-up');
      var downBtn = row.querySelector('.inv-move-down');
      if (upBtn) {
        upBtn.disabled = index === 0;
        upBtn.style.opacity = index === 0 ? '0.3' : '1';
      }
      if (downBtn) {
        downBtn.disabled = index === rows.length - 1;
        downBtn.style.opacity = index === rows.length - 1 ? '0.3' : '1';
      }
    });
  }

  window.moveInvoiceLineItem = function (btn, dir) {
    var row = btn && btn.closest('tr');
    var tbody = row && row.parentNode;
    if (!row || !tbody) return;
    if (dir < 0 && row.previousElementSibling) {
      tbody.insertBefore(row, row.previousElementSibling);
    } else if (dir > 0 && row.nextElementSibling) {
      tbody.insertBefore(row.nextElementSibling, row);
    }
    updateInvoiceItemMoveButtons();
    window.recalcInvoiceForm();
  };

  window.removeInvoiceLineItem = function (btn) {
    var row = btn && btn.closest('tr');
    if (row) row.remove();
    updateInvoiceItemMoveButtons();
    window.recalcInvoiceForm();
  };

  function bindInvoiceItemDragDrop() {
    var tbody = document.getElementById('inv-items-body');
    if (!tbody || tbody.dataset.dndBound === '1') return;
    tbody.dataset.dndBound = '1';
    var draggedRow = null;

    tbody.addEventListener('mousedown', function (e) {
      var handle = e.target.closest('.inv-item-handle');
      var row = e.target.closest('tr');
      if (row) row.draggable = !!handle;
    });

    tbody.addEventListener('dragstart', function (e) {
      var row = e.target.closest('tr');
      if (!row || !row.draggable) { e.preventDefault(); return; }
      draggedRow = row;
      row.style.opacity = '0.5';
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', '');
      }
    });

    tbody.addEventListener('dragover', function (e) {
      e.preventDefault();
      var targetRow = e.target.closest('tr');
      if (!draggedRow || !targetRow || targetRow === draggedRow || targetRow.parentNode !== tbody) return;
      var rect = targetRow.getBoundingClientRect();
      var after = (e.clientY - rect.top) > (rect.height / 2);
      tbody.insertBefore(draggedRow, after ? targetRow.nextSibling : targetRow);
    });

    tbody.addEventListener('dragend', function () {
      if (draggedRow) {
        draggedRow.style.opacity = '';
        draggedRow.draggable = false;
        draggedRow = null;
      }
      updateInvoiceItemMoveButtons();
      window.recalcInvoiceForm();
    });
  }

  /* ── Recalculate Totals in Form ── */
  window.recalcInvoiceForm = function () {
    var rows = document.querySelectorAll('#inv-items-body tr');
    var subtotal = 0;
    rows.forEach(function (row) {
      var qtyEl = row.querySelector('.inv-item-qty');
      var priceEl = row.querySelector('.inv-item-price');
      var totalEl = row.querySelector('.inv-item-total');
      var qty = parseFloat(qtyEl ? qtyEl.value : 0) || 0;
      var price = parseFloat(priceEl ? priceEl.value : 0) || 0;
      var lineTotal = qty * price;
      subtotal += lineTotal;
      if (totalEl) totalEl.textContent = fmtMoney(lineTotal);
    });
    var discountEl = document.getElementById('inv-form-discount');
    var rawDiscount = parseFloat(discountEl ? discountEl.value : 0) || 0;
    var discount = Math.max(0, rawDiscount);
    var netAfterDiscount = Math.max(0, subtotal - discount);
    var gstToggle = document.getElementById('inv-form-gst-toggle');
    var applyGst = gstToggle ? gstToggle.checked : true;
    var gst = applyGst ? (netAfterDiscount * GST_RATE) : 0;
    var grand = Math.max(0, netAfterDiscount + gst);
    var elSub = document.getElementById('inv-form-subtotal');
    var elGst = document.getElementById('inv-form-gst');
    var elGrand = document.getElementById('inv-form-grand');
    if (elSub) elSub.textContent = fmtMoney(subtotal);
    if (elGst) elGst.textContent = fmtMoney(gst);
    if (elGrand) elGrand.textContent = fmtMoney(grand);
  };

  /* ── Add Line Item ── */
  window.addInvoiceLineItem = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_create')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var tbody = document.getElementById('inv-items-body');
    if (!tbody) return;
    var idx = tbody.querySelectorAll('tr').length;
    var temp = document.createElement('tbody');
    temp.innerHTML = buildItemRowHTML(null, idx);
    tbody.appendChild(temp.firstChild);
    updateInvoiceItemMoveButtons();
    bindInvoiceItemDragDrop();
  };

  /* ── Build Modal Body for Create/Edit ── */
  function buildInvoiceFormBody(inv) {
    inv = inv || {};
    var items = (inv.items && inv.items.length) ? inv.items : [{ description: '', subdescription: '', qty: '1', unitPrice: 0 }];
    var subtotal = inv.subtotal || 0;
    var discount = Number(inv.discount) || 0;
    var hasGst = inv.gst !== undefined ? (Number(inv.gst) > 0) : false;
    var gst = hasGst ? (inv.gst || 0) : 0;
    var total = inv.total || 0;
    var invNumDefault = inv.invoiceNumber || nextInvoiceNumber();

    var itemsHTML = '';
    items.forEach(function (item, i) { itemsHTML += buildItemRowHTML(item, i); });

    return '<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px 14px; margin-bottom:14px;">' +
      '<div>' +
        '<label style="font-size:11.5px; font-weight:700; color:var(--text-3); display:block; margin-bottom:4px;">Invoice No</label>' +
        '<input id="inv-form-number" type="text" class="modal-table-input" style="padding:7px 10px;" value="' + escAttr(invNumDefault) + '" placeholder="e.g. 1235 or INV-1001" />' +
      '</div>' +
      '<div>' +
        '<label style="font-size:11.5px; font-weight:700; color:var(--text-3); display:block; margin-bottom:4px;">Address / Company</label>' +
        '<input id="inv-form-address" type="text" class="modal-table-input" style="padding:7px 10px;" value="' + escAttr(inv.clientAddress || '') + '" placeholder="e.g. AEROCORE (or uses Project)" />' +
      '</div>' +
      '<div>' +
        '<label style="font-size:11.5px; font-weight:700; color:var(--text-3); display:block; margin-bottom:4px;">Client</label>' +
        '<select id="inv-form-client" class="modal-table-input" style="padding:7px 10px;">' + getClientOptions(inv.clientId, inv.clientName) + '</select>' +
      '</div>' +
      '<div>' +
        '<label style="font-size:11.5px; font-weight:700; color:var(--text-3); display:block; margin-bottom:4px;">Project</label>' +
        '<select id="inv-form-project" class="modal-table-input" style="padding:7px 10px;">' + getProjectOptions(inv.projectId, inv.projectName) + '</select>' +
      '</div>' +
      '<div>' +
        '<label style="font-size:11.5px; font-weight:700; color:var(--text-3); display:block; margin-bottom:4px;">Issue Date</label>' +
        '<input id="inv-form-issue" type="date" class="modal-table-input" style="padding:7px 10px;" value="' + (inv.issueDate || todayStr()) + '" />' +
      '</div>' +
      '<div>' +
        '<label style="font-size:11.5px; font-weight:700; color:var(--text-3); display:block; margin-bottom:4px;">Due Date</label>' +
        '<input id="inv-form-due" type="date" class="modal-table-input" style="padding:7px 10px;" value="' + (inv.dueDate || '') + '" />' +
      '</div>' +
    '</div>' +
    '<div style="margin-bottom:10px;">' +
      '<label style="font-size:11.5px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Invoice Items</label>' +
      '<div style="overflow-x:auto;">' +
      '<table style="width:100%; border-collapse:collapse;">' +
        '<thead><tr style="border-bottom:1px solid var(--border);">' +
          '<th style="text-align:left; padding:6px 4px; font-size:11px; font-weight:700; color:var(--text-3); width:54px;">Order</th>' +
          '<th style="text-align:left; padding:6px 4px; font-size:12px; font-weight:700; color:var(--text-3);">Description &amp; Subdescription</th>' +
          '<th style="text-align:left; padding:6px 4px; font-size:12px; font-weight:700; color:var(--text-3); width:74px;">Qty</th>' +
          '<th style="text-align:left; padding:6px 4px; font-size:12px; font-weight:700; color:var(--text-3); width:110px;">Unit Price</th>' +
          '<th style="text-align:right; padding:6px 4px; font-size:12px; font-weight:700; color:var(--text-3); width:110px;">Total</th>' +
          '<th style="width:36px;"></th>' +
        '</tr></thead>' +
        '<tbody id="inv-items-body">' + itemsHTML + '</tbody>' +
      '</table>' +
      '</div>' +
      '<button type="button" class="btn btn-ghost btn-sm" style="margin-top:8px; border:1px dashed var(--border); width:100%;" onclick="window.addInvoiceLineItem()">+ Add Item</button>' +
    '</div>' +
    '<div style="border-top:1px solid var(--border); padding-top:12px; display:flex; flex-direction:column; gap:7px; align-items:flex-end;">' +
      '<div style="display:flex; justify-content:space-between; width:280px;"><span style="font-size:13px; color:var(--text-3); font-weight:600;">Subtotal:</span><span id="inv-form-subtotal" style="font-size:13px; font-weight:700;">' + fmtMoney(subtotal) + '</span></div>' +
      '<div style="display:flex; justify-content:space-between; width:280px; align-items:center; gap:8px;">' +
      '<label for="inv-form-discount" style="font-size:13px; color:var(--text-3); font-weight:600;">Discount (₹):</label>' +
      '<div style="display:flex; align-items:center; gap:6px;">' +
      '<span style="font-size:12px; font-weight:700; color:var(--danger);">-₹</span>' +
      '<input id="inv-form-discount" type="number" min="0" step="0.01" class="modal-table-input" style="width:110px; text-align:right; padding:4px 8px; font-weight:600;" value="' + (discount > 0 ? discount : '') + '" placeholder="0" oninput="window.recalcInvoiceForm()" />' +
      '</div>' +
      '</div>' +
      '<div style="display:flex; justify-content:space-between; width:280px; align-items:center;">' +
      '<label style="display:inline-flex; align-items:center; gap:6px; font-size:13px; color:var(--text-3); font-weight:600; cursor:pointer; user-select:none;">' +
      '<input type="checkbox" id="inv-form-gst-toggle" style="accent-color:var(--primary); width:14px; height:14px; cursor:pointer;" onchange="window.recalcInvoiceForm()"' + (hasGst ? ' checked' : '') + ' />' +
      '<span>Apply GST (18%):</span>' +
      '</label>' +
      '<span id="inv-form-gst" style="font-size:13px; font-weight:700;">' + fmtMoney(gst) + '</span>' +
      '</div>' +
      '<div style="display:flex; justify-content:space-between; width:280px; border-top:1px solid var(--border); padding-top:8px;"><span style="font-size:14px; font-weight:800; color:var(--text-1);">Grand Total:</span><span id="inv-form-grand" style="font-size:14px; font-weight:800; color:var(--primary);">' + fmtMoney(total) + '</span></div>' +
      '</div>';
  }

  /* ── Gather Form Data ── */
  function gatherFormData() {
    var numEl = document.getElementById('inv-form-number');
    var addrEl = document.getElementById('inv-form-address');
    var clientEl = document.getElementById('inv-form-client');
    var projEl = document.getElementById('inv-form-project');
    var issueEl = document.getElementById('inv-form-issue');
    var dueEl = document.getElementById('inv-form-due');

    var clientOpt = clientEl.options[clientEl.selectedIndex];
    var projOpt = projEl.options[projEl.selectedIndex];

    var items = [];
    var subtotal = 0;
    document.querySelectorAll('#inv-items-body tr').forEach(function (row) {
      var desc = row.querySelector('.inv-item-desc').value.trim();
      var subdescEl = row.querySelector('.inv-item-subdesc');
      var subdesc = subdescEl ? subdescEl.value.trim() : '';
      var qtyStr = row.querySelector('.inv-item-qty').value.trim();
      var qtyNum = parseFloat(qtyStr) || 0;
      var price = parseFloat(row.querySelector('.inv-item-price').value) || 0;
      if (desc && (qtyNum > 0 || qtyStr !== '')) {
        items.push({ description: desc, subdescription: subdesc, qty: qtyStr || 1, unitPrice: price });
        subtotal += qtyNum * price;
      }
    });

    var discountEl = document.getElementById('inv-form-discount');
    var discount = Math.max(0, parseFloat(discountEl ? discountEl.value : 0) || 0);
    var netAfterDiscount = Math.max(0, subtotal - discount);
    var gstToggle = document.getElementById('inv-form-gst-toggle');
    var applyGst = gstToggle ? gstToggle.checked : false;
    var gst = applyGst ? netAfterDiscount * GST_RATE : 0;
    var total = Math.max(0, netAfterDiscount + gst);

    return {
      invoiceNumber: numEl ? numEl.value.trim() : '',
      clientAddress: addrEl ? addrEl.value.trim() : '',
      clientId: clientEl.value,
      clientName: clientEl.value && clientOpt ? (clientOpt.getAttribute('data-name') || clientOpt.textContent) : '',
      projectId: projEl.value,
      projectName: projEl.value && projOpt ? (projOpt.getAttribute('data-name') || projOpt.textContent) : '',
      issueDate: issueEl.value,
      dueDate: dueEl.value,
      items: items,
      subtotal: subtotal,
      discount: discount,
      gst: gst,
      total: total
    };
  }

  function initInvoiceFormInteractions() {
    var tbody = document.getElementById('inv-items-body');
    var modalCard = tbody && tbody.closest('.modal-content');
    if (modalCard) modalCard.style.maxWidth = '760px';
    updateInvoiceItemMoveButtons();
    bindInvoiceItemDragDrop();
    window.recalcInvoiceForm();
  }

  /* ── CREATE INVOICE ── */
  window.openCreateInvoice = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_create')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var body = buildInvoiceFormBody();
    window.VerdeModal.confirm({
      title: 'Create Invoice',
      body: body,
      confirmText: 'Create Invoice',
      confirmClass: 'btn-primary',
      onConfirm: function () {
        var data = gatherFormData();
        if (!data.clientId) {
          var cEl = document.getElementById('inv-form-client');
          if (cEl) cEl.style.borderColor = 'var(--danger)';
          if (window.VerdeToast) window.VerdeToast.error('Please select a client.');
          return false;
        }
        if (data.items.length === 0) {
          var firstDesc = document.querySelector('#inv-items-body .inv-item-desc');
          if (firstDesc) { firstDesc.style.borderColor = 'var(--danger)'; firstDesc.focus(); }
          if (window.VerdeToast) window.VerdeToast.error('Add at least one invoice item with a description.');
          return false;
        }
        var finalIssueDate = data.issueDate || todayStr();
        var finalDueDate = data.dueDate || finalIssueDate;

        var inv = {
          id: genId(),
          invoiceNumber: data.invoiceNumber || nextInvoiceNumber(),
          clientAddress: data.clientAddress,
          clientId: data.clientId,
          clientName: data.clientName,
          projectId: data.projectId,
          projectName: data.projectName,
          issueDate: finalIssueDate,
          dueDate: finalDueDate,
          items: data.items,
          subtotal: Number(data.subtotal) || 0,
          discount: Number(data.discount) || 0,
          gst: Number(data.gst) || 0,
          total: Number(data.total) || 0,
          status: 'Draft'
        };
        financeInvoices.push(inv);
        saveInvoices(inv);
        renderInvoicesKPI();
        renderInvoicesTable();
        window.refreshDashboardKPIs();
        if (window.VerdeToast) window.VerdeToast.success('Invoice ' + inv.invoiceNumber + ' created successfully.');
      }
    });

    // Recalculate and hydrate live options after DOM renders
    setTimeout(function () {
      initInvoiceFormInteractions();
      hydrateInvoiceSelectsFromSupabase();
    }, 50);
  };

  /* ── EDIT INVOICE ── */
  window.editInvoice = function (id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    closeInvPortal();

    var inv = findInvoiceById(id);
    if (!inv) return;

    var body = buildInvoiceFormBody(inv);
    window.VerdeModal.confirm({
      title: 'Edit Invoice — ' + inv.invoiceNumber,
      body: body,
      confirmText: 'Save Changes',
      confirmClass: 'btn-primary',
      onConfirm: function () {
        var data = gatherFormData();
        if (!data.clientId) {
          if (window.VerdeToast) window.VerdeToast.error('Please select a client.');
          return false;
        }
        if (data.items.length === 0) {
          var firstDesc = document.querySelector('#inv-items-body .inv-item-desc');
          if (firstDesc) { firstDesc.style.borderColor = 'var(--danger)'; firstDesc.focus(); }
          if (window.VerdeToast) window.VerdeToast.error('Add at least one invoice item with a description.');
          return false;
        }

        inv.invoiceNumber = data.invoiceNumber || inv.invoiceNumber;
        inv.clientAddress = data.clientAddress;
        inv.clientId = data.clientId;
        inv.clientName = data.clientName;
        inv.projectId = data.projectId;
        inv.projectName = data.projectName;
        inv.issueDate = data.issueDate || inv.issueDate || todayStr();
        inv.dueDate = data.dueDate || inv.issueDate;
        inv.items = data.items;
        inv.subtotal = Number(data.subtotal) || 0;
        inv.discount = Number(data.discount) || 0;
        inv.gst = Number(data.gst) || 0;
        inv.total = Number(data.total) || 0;

        saveInvoices(inv);
        renderInvoicesKPI();
        renderInvoicesTable();
        window.refreshDashboardKPIs();
        if (window.VerdeToast) window.VerdeToast.success('Invoice ' + inv.invoiceNumber + ' updated.');
      }
    });
    setTimeout(function () {
      initInvoiceFormInteractions();
      hydrateInvoiceSelectsFromSupabase(inv.clientId, inv.clientName, inv.projectId, inv.projectName);
    }, 50);
  };

  function fmtTemplateDate(dateStr) {
    if (!dateStr) return '';
    var p = String(dateStr).split('T')[0].split('-');
    if (p.length === 3) return p[2] + '/' + p[1] + '/' + p[0];
    return dateStr;
  }

  function fmtTemplateMoney(n) {
    var num = Number(n) || 0;
    var hasFraction = Math.abs(num - Math.round(num)) > 0.001;
    return '₹' + num.toLocaleString('en-IN', {
      minimumFractionDigits: hasFraction ? 2 : 0,
      maximumFractionDigits: hasFraction ? 2 : 0
    });
  }

  /* ── VIEW INVOICE ── */
  window.viewInvoice = function (id) {
    closeInvPortal();

    var inv = findInvoiceById(id);
    if (!inv) return;

    var items = Array.isArray(inv.items) ? inv.items : [];
    var hasLeadMetrics = false;
    var itemRows = '';
    items.forEach(function (item, idx) {
      var unitP = parseFloat(item.unitPrice) || 0;
      var qtyRaw = item.qty !== undefined && item.qty !== null ? String(item.qty).trim() : '';
      var qtyNum = parseFloat(qtyRaw) || 0;
      var lt = qtyNum * unitP;
      var isInfoRow = unitP === 0;
      var prevWasInfo = idx > 0 && ((parseFloat(items[idx - 1].unitPrice) || 0) === 0);

      if (isInfoRow) hasLeadMetrics = true;

      if (!isInfoRow && prevWasInfo && hasLeadMetrics) {
        itemRows += '<tr><td colspan="3" style="padding:4px 0 8px;"><div style="border-top:1.5px solid #1D2B86;"></div></td></tr>';
      }

      var subHtml = item.subdescription
        ? '<div style="font-size:10.5px; font-weight:500; letter-spacing:0.04em; color:#1E3A5F; margin-top:3px; text-transform:uppercase; white-space:pre-line; line-height:1.45;">' + escAttr(item.subdescription) + '</div>'
        : '';
      var qtyCell = qtyRaw ? escAttr(qtyRaw.toUpperCase()) : '';
      var totalCell = isInfoRow ? '' : fmtTemplateMoney(lt);

      itemRows += '<tr>' +
        '<td style="padding:7px 8px 7px 0; vertical-align:top;">' +
        '<div style="font-size:12px; font-weight:500; letter-spacing:0.06em; color:#1D2B86; text-transform:uppercase; line-height:1.4;">' + escAttr(item.description || '') + '</div>' +
        subHtml +
        '</td>' +
        '<td style="padding:7px 8px; vertical-align:top; text-align:center; font-size:12px; font-weight:500; letter-spacing:0.06em; color:#1D2B86; width:90px;">' + qtyCell + '</td>' +
        '<td style="padding:7px 0 7px 8px; vertical-align:top; text-align:right; font-size:12px; font-weight:500; letter-spacing:0.04em; color:#1D2B86; width:130px; white-space:nowrap;">' + totalCell + '</td>' +
        '</tr>';
    });

    var addressVal = inv.clientAddress || inv.projectName || '—';
    var discountVal = Number(inv.discount) || 0;
    var gstVal = Number(inv.gst) || 0;
    var watermarkSvg =
      '<svg class="verde-inv-watermark" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">' +
      '<path fill="#1D2B86" d="M126 196h78c14 0 22 15 14 27l-38 58c-5 7-1 16 7 16 4 0 8-2 10-5l104-164c11-17 36-17 47 0l44 74c8 14 8 31-1 45L268 416c-12 18-38 18-50 0L106 232c-10-16 1-36 20-36z"/>' +
      '</svg>';

    var body =
      '<div id="invoice-print-area" class="verde-inv-sheet">' +
      watermarkSvg +
      '<div class="verde-inv-content">' +
      '<div style="display:flex; justify-content:space-between; align-items:flex-end;">' +
      '<div>' +
      '<div style="font-size:32px; font-weight:800; letter-spacing:0.02em; color:#1D2B86; line-height:1.05;">INVOICE</div>' +
      '<div style="font-size:11px; font-weight:600; letter-spacing:0.16em; color:#1D2B86; margin-top:4px; text-transform:uppercase;">VERDE LABS , CALICUT</div>' +
      '</div>' +
      '<div style="text-align:right;">' +
      '<div style="font-size:10.5px; font-weight:600; letter-spacing:0.18em; color:#1D2B86; text-transform:uppercase;">DATE</div>' +
      '<div style="font-size:13px; font-weight:700; letter-spacing:0.04em; color:#1D2B86; margin-top:3px;">' + escAttr(fmtTemplateDate(inv.issueDate)) + '</div>' +
      '</div>' +
      '</div>' +
      '<div class="verde-inv-double-rule"></div>' +
      '<div style="display:grid; grid-template-columns:130px 1fr; row-gap:7px; font-size:11.5px; color:#1D2B86; letter-spacing:0.07em; padding:2px 0;">' +
      '<div style="font-weight:700; text-transform:uppercase;">INVOICE NO :</div>' +
      '<div style="text-align:right; font-weight:600; text-transform:uppercase;">' + escAttr(inv.invoiceNumber || '') + '</div>' +
      '<div style="font-weight:700; text-transform:uppercase;">BILLED TO:</div>' +
      '<div style="text-align:right; font-weight:600; text-transform:uppercase;">' + escAttr(inv.clientName || '—') + '</div>' +
      '<div style="font-weight:700; text-transform:uppercase;">ADDRESS:</div>' +
      '<div style="text-align:right; font-weight:600; text-transform:uppercase;">' + escAttr(addressVal) + '</div>' +
      '</div>' +
      '<div class="verde-inv-single-rule"></div>' +
      '<table style="width:100%; border-collapse:collapse; margin-top:4px;">' +
      '<thead>' +
      '<tr>' +
      '<th style="text-align:left; padding:4px 8px 10px 0; font-size:12px; font-weight:800; letter-spacing:0.08em; color:#1D2B86; text-transform:uppercase;">DESCRIPTION</th>' +
      '<th style="text-align:center; padding:4px 8px 10px; font-size:12px; font-weight:800; letter-spacing:0.08em; color:#1D2B86; text-transform:uppercase; width:90px;">QTY</th>' +
      '<th style="text-align:right; padding:4px 0 10px 8px; font-size:12px; font-weight:800; letter-spacing:0.08em; color:#1D2B86; text-transform:uppercase; width:130px;">TOTAL</th>' +
      '</tr>' +
      '<tr><th colspan="3" style="padding:0 0 10px;"><div class="verde-inv-double-rule" style="margin:0;"></div></th></tr>' +
      '</thead>' +
      '<tbody>' + itemRows + '</tbody>' +
      '</table>' +
      '<div class="verde-inv-single-rule" style="margin-bottom:0;"></div>' +
      '<div style="display:flex; justify-content:flex-end;">' +
      '<div style="width:46%; min-width:250px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0 9px; border-bottom:1.5px solid #1D2B86;">' +
      '<span style="font-size:12.5px; font-weight:600; color:#1D2B86;">Balance:</span>' +
      '<span style="font-size:12.5px; font-weight:600; color:#1D2B86;">' + fmtTemplateMoney(inv.subtotal) + '</span>' +
      '</div>' +
      (discountVal > 0
        ? '<div style="display:flex; justify-content:space-between; align-items:center; padding:9px 0; border-bottom:2px solid #1D2B86;">' +
        '<span style="font-size:12.5px; font-weight:600; color:#A52A2A;">Deduction :</span>' +
        '<span style="font-size:12.5px; font-weight:700; color:#A52A2A;">' + fmtTemplateMoney(discountVal) + '</span>' +
        '</div>'
        : '') +
      (gstVal > 0
        ? '<div style="display:flex; justify-content:space-between; align-items:center; padding:9px 0; border-bottom:1.5px solid #1D2B86;">' +
        '<span style="font-size:12.5px; font-weight:600; color:#1D2B86;">GST (18%) :</span>' +
        '<span style="font-size:12.5px; font-weight:600; color:#1D2B86;">' + fmtTemplateMoney(gstVal) + '</span>' +
        '</div>'
        : '') +
      '<div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0 8px;">' +
      '<span style="font-size:13px; font-weight:700; color:#1D2B86;">Total</span>' +
      '<span style="font-size:13px; font-weight:700; color:#1D2B86;">' + fmtTemplateMoney(inv.total) + '</span>' +
      '</div>' +
      '<div class="verde-inv-double-rule" style="margin:0;"></div>' +
      '</div>' +
      '</div>' +
      '<div style="margin-top:42px; display:grid; grid-template-columns:138px 14px 1fr; row-gap:12px; font-size:11.5px; color:#1D2B86; line-height:1.55;">' +
      '<div style="font-weight:700;">Payment Method</div>' +
      '<div style="font-weight:700;">:</div>' +
      '<div style="font-weight:500; letter-spacing:0.03em; text-transform:uppercase;">NAME - MUHAMMAD RAHAN K V<br/>ACCOUNT NUMBER - 11100100378566<br/>IFSC - FDRL0001110</div>' +
      '<div style="font-weight:700;">UPI ID</div>' +
      '<div style="font-weight:700;">:</div>' +
      '<div style="font-weight:500; letter-spacing:0.04em;">9746662973</div>' +
      '</div>' +
      '<div style="margin-top:44px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:10.5px; font-weight:500; letter-spacing:0.1em; color:#1D2B86; text-transform:uppercase;">' +
      '<div>THANK YOU FOR CHOOSING VERDE LABS.</div>' +
      '<div style="display:inline-flex; align-items:center; gap:6px;">' +
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#1D2B86" stroke-width="1.6"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>' +
      '<span>VERDELABS.IN | 8891636339</span>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>';

    window.VerdeModal.confirm({
      title: 'Invoice Preview — ' + (inv.invoiceNumber || ''),
      body: body,
      confirmText: 'Print / PDF',
      confirmClass: 'btn-primary',
      cancelText: 'Close',
      onConfirm: function () {
        window.print();
        return false;
      }
    });

    setTimeout(function () {
      var printEl = document.getElementById('invoice-print-area');
      var modalCard = printEl && printEl.closest('.modal-content');
      if (modalCard) modalCard.style.maxWidth = '800px';
    }, 30);
  };

  /* ── DUPLICATE INVOICE ── */
  window.duplicateInvoice = function (id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_create')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    closeInvPortal();

    var src = findInvoiceById(id);
    if (!src) return;

    var dup = JSON.parse(JSON.stringify(src));
    dup.id = genId();
    dup.invoiceNumber = nextInvoiceNumber();
    dup.status = 'Draft';
    dup.issueDate = todayStr();
    dup.dueDate = '';

    financeInvoices.push(dup);
    saveInvoices();
    renderInvoicesKPI();
    renderInvoicesTable();
    window.VerdeToast.success('Invoice duplicated as ' + dup.invoiceNumber + '.');
  };

  /* ── UPDATE STATUS ── */
  window.updateInvoiceStatus = function (id, status) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    closeInvPortal();

    var inv = findInvoiceById(id);
    if (!inv) return;

    inv.status = status;
    saveInvoices();
    renderInvoicesKPI();
    renderInvoicesTable();
    window.refreshDashboardKPIs();
    window.VerdeToast.success('Invoice ' + inv.invoiceNumber + ' marked as ' + status + '.');
  };

  window._markFinanceInvoicePaid = function (refNumber) {
    if (!refNumber) return;
    var matchedInv = findInvoiceById(refNumber);
    if (matchedInv && matchedInv.status !== 'Paid') {
      matchedInv.status = 'Paid';
      saveInvoices(matchedInv);
      renderInvoicesKPI();
      renderInvoicesTable();
    }
  };

  /* ── DELETE INVOICE ── */
  window.deleteInvoice = function (id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_delete')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    closeInvPortal();

    var inv = findInvoiceById(id);
    if (!inv) return;
    var targetId = inv.id || id;

    window.VerdeModal.delete('Delete Invoice', 'Are you sure you want to permanently delete invoice <strong>' + (inv.invoiceNumber || targetId) + '</strong>? This action cannot be undone.', function () {
      financeInvoices = financeInvoices.filter(function (i) { return i.id !== targetId && i.invoiceNumber !== targetId; });
      saveInvoices();
      if (typeof window.verdeDeleteRecord === 'function') {
        window.verdeDeleteRecord('finance_invoices', targetId, STORAGE_KEY, 'verde_os_finance_transactions');
      } else {
        if (window.verdeFirestore) {
          window.verdeFirestore.collection('finance_invoices').doc(targetId).delete().catch(function (e) { console.warn(e); });
        }
        if (window.verdeSupabase) {
          window.verdeSupabase.from('finance_invoices').delete().eq('id', targetId);
        }
      }
      renderInvoicesKPI();
      renderInvoicesTable();
      window.refreshDashboardKPIs();
      window.VerdeToast.success('Invoice ' + (inv.invoiceNumber || targetId) + ' deleted.');
    });
  };

  /* ── DOWNLOAD PDF (Print) ── */
  window.downloadInvoicePDF = function (id) {
    closeInvPortal();

    // Open the view modal first, then trigger print
    window.viewInvoice(id);
    setTimeout(function () { window.print(); }, 300);
  };

  /* ── REALTIME SYNC LISTENER ── */
  window.addEventListener('verde:invoices-updated', function (ev) {
    if (ev && ev.detail && Array.isArray(ev.detail)) {
      financeInvoices = filterActiveInvoices(ev.detail);
    } else {
      loadInvoices();
    }
    renderInvoicesKPI();
    renderInvoicesTable();
    window.refreshDashboardKPIs();
  });

  /* ── INIT ── */
  loadInvoices();
  renderInvoicesKPI();
  renderInvoicesTable();
  window.refreshDashboardKPIs();

  // Extend tab switcher to handle expenses + payments + reports
  var _origSwitch = window.switchFinanceTab;
  window.switchFinanceTab = function (tabId) {
    _origSwitch(tabId);
    if (tabId === 'dashboard') {
      window.refreshDashboardKPIs();
    }
    if (tabId === 'expenses') {
      window.renderExpensesKPI && window.renderExpensesKPI();
      window.renderExpensesTable && window.renderExpensesTable();
    }
    if (tabId === 'payments') {
      window.loadFinancePayments && window.loadFinancePayments();
      window.renderPaymentsKPI && window.renderPaymentsKPI();
      window.renderPaymentsTable && window.renderPaymentsTable();
    }
    if (tabId === 'reports') {
      window.applyReportFilters && window.applyReportFilters();
    }
  };

  console.log('Finance module initialized.');

})();

/* ==========================================================================
   VERDE OS — PAYMENT MANAGEMENT MODULE
   ========================================================================== */
(function () {
  'use strict';

  var PAY_STORAGE_KEY = 'verde_finance_payments';
  var PAY_BACKUP_KEY = 'verde_finance_payments_backup';

  /* ── Helpers ── */
  function fmtMoney(n) { return '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fmtDate(d) {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: '2-digit' });
  }
  function todayStr() { return new Date().toISOString().split('T')[0]; }
  function genPayId() { return 'PAY-' + Date.now().toString(36).toUpperCase(); }
  function nextPayNumber() {
    var max = 1000;
    financePayments.forEach(function (p) {
      var num = parseInt((p.paymentId || '').replace('PAY-', ''), 10);
      if (!isNaN(num) && num > max) max = num;
    });
    return 'PAY-' + (max + 1);
  }

  /* ── State ── */
  var financePayments = [];

  function loadPayments() {
    var deletedIds = [];
    try { deletedIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
    if (!Array.isArray(deletedIds)) deletedIds = [];

    try {
      var raw = localStorage.getItem(PAY_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          financePayments = parsed.filter(function (p) {
            return p && p.id && deletedIds.indexOf(p.id) === -1 && deletedIds.indexOf(p.paymentId) === -1;
          });
          try { localStorage.setItem(PAY_BACKUP_KEY, JSON.stringify(financePayments)); } catch (e) { }
          return financePayments;
        }
      }
    } catch (e) { /* ignore */ }

    // Fallback: restore from backup store if primary was temporarily cleared or corrupted
    try {
      var backupRaw = localStorage.getItem(PAY_BACKUP_KEY);
      if (backupRaw) {
        var parsedBackup = JSON.parse(backupRaw);
        if (Array.isArray(parsedBackup) && parsedBackup.length > 0) {
          financePayments = parsedBackup.filter(function (p) {
            return p && p.id && deletedIds.indexOf(p.id) === -1 && deletedIds.indexOf(p.paymentId) === -1;
          });
          try { localStorage.setItem(PAY_STORAGE_KEY, JSON.stringify(financePayments)); } catch (e) { }
          return financePayments;
        }
      }
    } catch (e) { /* ignore */ }

    financePayments = [];
    return financePayments;
  }
  window.loadFinancePayments = loadPayments;

  function savePayments() {
    var serialized = JSON.stringify(financePayments);
    try {
      localStorage.setItem(PAY_STORAGE_KEY, serialized);
      localStorage.setItem(PAY_BACKUP_KEY, serialized);
    } catch (e) { }

    // Dispatch cross-tab sync event
    try {
      window.dispatchEvent(new CustomEvent('verde:payments-updated', { detail: financePayments }));
    } catch (e) { }

    // Cloud Database Upsert (Supabase PostgreSQL)
    if (typeof window.verdeSupabaseUpsert === 'function') {
      window.verdeSupabaseUpsert('finance_payments', financePayments).catch(function () { });
    }

    // Cloud Database Upsert (Firebase Firestore Fallback)
    if (window.verdeFirestore) {
      try {
        var batch = window.verdeFirestore.batch();
        financePayments.slice(0, 50).forEach(function (p) {
          if (p && p.id) {
            var ref = window.verdeFirestore.collection('finance_payments').doc(p.id);
            batch.set(ref, p, { merge: true });
          }
        });
        batch.commit().catch(function () { });
      } catch (e) { }
    }
  }

  /* ── Status Badge ── */
  function payStatusBadge(status) {
    var cls = 'badge-neutral';
    if (status === 'Completed') cls = 'badge-success';
    else if (status === 'Pending') cls = 'badge-warning';
    else if (status === 'Failed') cls = 'badge-danger';
    else if (status === 'Refunded') cls = 'badge-info';
    return '<span class="badge ' + cls + '">' + status + '</span>';
  }

  /* ── Type Badge ── */
  function payTypeBadge(type) {
    var cls = type === 'Income' ? 'badge-success' : (type === 'Invoice' ? 'badge-info' : 'badge-neutral');
    return '<span class="badge ' + cls + '">' + type + '</span>';
  }

  /* ── KPI Rendering ── */
  window.renderPaymentsKPI = function () {
    if (!financePayments || financePayments.length === 0) {
      loadPayments();
    }
    var received = 0, made = 0, pending = 0, failed = 0;
    financePayments.forEach(function (p) {
      if (p.status === 'Completed' || p.status === 'Paid') {
        if (p.type === 'Invoice' || p.type === 'Income') received += (p.amount || 0);
        else made += (p.amount || 0);
      }
      if (p.status === 'Pending') pending++;
      if (p.status === 'Failed') failed++;
    });
    var el1 = document.getElementById('pay-kpi-received');
    var el2 = document.getElementById('pay-kpi-made');
    var el3 = document.getElementById('pay-kpi-pending');
    var el4 = document.getElementById('pay-kpi-failed');
    if (el1) el1.textContent = fmtMoney(received);
    if (el2) el2.textContent = fmtMoney(made);
    if (el3) el3.textContent = pending;
    if (el4) el4.textContent = failed;
  };

  /* ── Table Rendering ── */
  window.renderPaymentsTable = function () {
    if (!financePayments || financePayments.length === 0) {
      loadPayments();
    }
    var tbody = document.getElementById('payments-table-body');
    if (!tbody) return;

    var query = ((document.getElementById('pay-search-input') || {}).value || '').toLowerCase().trim();
    var typeFilter = (document.getElementById('pay-filter-type') || {}).value || '';
    var statusFilter = (document.getElementById('pay-filter-status') || {}).value || '';

    var filtered = financePayments.filter(function (p) {
      var mQ = !query ||
        (p.paymentId || '').toLowerCase().indexOf(query) !== -1 ||
        (p.refNumber || '').toLowerCase().indexOf(query) !== -1 ||
        (p.clientVendor || '').toLowerCase().indexOf(query) !== -1 ||
        (p.transactionId || '').toLowerCase().indexOf(query) !== -1;
      var mT = !typeFilter || p.type === typeFilter;
      var mS = !statusFilter || p.status === statusFilter;
      return mQ && mT && mS;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:48px 24px; color:var(--text-3); font-weight:600;">No payments found. Click \"+ Record Payment\" to get started.</td></tr>';
      return;
    }

    if (typeof window._finSortRecords === 'function') {
      filtered = window._finSortRecords(filtered, window.finCurrentSort,
        function (p) { return p.date || p.paidAt || ''; },
        function (p) { return Number(p.amount) || 0; },
        function (p) { return p.type === 'Expense' ? 1 : 0; }
      );
    }

    var html = '';
    filtered.forEach(function (p) {
      html += '<tr>' +
        '<td style="font-weight:700; white-space:nowrap;">' + p.paymentId + '</td>' +
        '<td>' + payTypeBadge(p.type) + '</td>' +
        '<td style="font-weight:600;">' + (p.refNumber || '—') + '</td>' +
        '<td style="color:var(--text-2);">' + (p.clientVendor || '—') + '</td>' +
        '<td style="white-space:nowrap;">' + fmtDate(p.date) + '</td>' +
        '<td>' + (p.method || '—') + '</td>' +
        '<td style="font-weight:800;">' + fmtMoney(p.amount) + '</td>' +
        '<td style="font-size:12px; color:var(--text-3);">' + (p.transactionId || '—') + '</td>' +
        '<td>' + payStatusBadge(p.status) + '</td>' +
        '<td style="text-align:right; white-space:nowrap;">' +
        '<button class="btn btn-ghost btn-sm" style="border:1px solid var(--border);" onclick="window.togglePayMenu(\'' + p.id + '\', this)">⋯</button>' +
        '</td>' +
        '</tr>';
    });
    tbody.innerHTML = html;
  };

  /* ── Payment Action Menu Portal ── */
  function getPayPortal() {
    var el = document.getElementById('pay-action-portal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pay-action-portal';
      el.style.cssText = 'position:fixed; z-index:9999; display:none; background:var(--surface); border:1px solid var(--border); border-radius:8px; box-shadow:var(--shadow-md); min-width:180px; padding:4px 0;';
      document.body.appendChild(el);
    }
    return el;
  }
  function payMenuItem(label, color, disabled, onclick) {
    var el = document.createElement('div');
    el.style.cssText = 'padding:8px 16px; font-size:13px; font-weight:600; cursor:pointer; color:' + color + ';' + (disabled ? ' opacity:0.35; pointer-events:none;' : '');
    el.textContent = label;
    if (!disabled) {
      el.addEventListener('mouseover', function () { el.style.background = 'var(--bg-2)'; });
      el.addEventListener('mouseout', function () { el.style.background = 'transparent'; });
      el.addEventListener('click', onclick);
    }
    return el;
  }
  function payMenuDivider() {
    var el = document.createElement('div');
    el.style.cssText = 'height:1px; background:var(--border); margin:4px 0;';
    return el;
  }

  window.togglePayMenu = function (id, btn) {
    var portal = getPayPortal();

    if (portal.dataset.activeId === id && portal.style.display === 'block') {
      portal.style.display = 'none';
      portal.dataset.activeId = '';
      return;
    }

    var p = financePayments.find(function (x) { return x.id === id; });
    if (!p) return;

    var canComplete = p.status === 'Pending' || p.status === 'Failed';
    var canRefund = p.status === 'Completed';

    portal.innerHTML = '';
    portal.appendChild(payMenuItem('View Payment', 'var(--text-1)', false, function () { portal.style.display = 'none'; window.viewPayment(id); }));
    portal.appendChild(payMenuItem('Edit Payment', 'var(--text-1)', false, function () { portal.style.display = 'none'; window.editPayment(id); }));
    portal.appendChild(payMenuDivider());
    portal.appendChild(payMenuItem('Mark as Completed', 'var(--success)', !canComplete, function () { portal.style.display = 'none'; window.updatePaymentStatus(id, 'Completed'); }));
    portal.appendChild(payMenuItem('Mark as Refunded', 'var(--info)', !canRefund, function () { portal.style.display = 'none'; window.updatePaymentStatus(id, 'Refunded'); }));
    portal.appendChild(payMenuDivider());
    portal.appendChild(payMenuItem('Delete', 'var(--danger)', false, function () { portal.style.display = 'none'; window.deletePayment(id); }));

    // Position
    var rect = btn.getBoundingClientRect();
    portal.style.display = 'block';
    portal.dataset.activeId = id;
    var portalH = portal.offsetHeight;
    var spaceBelow = window.innerHeight - rect.bottom;
    var top = spaceBelow >= portalH ? rect.bottom + 4 : rect.top - portalH - 4;
    var right = window.innerWidth - rect.right;
    portal.style.top = Math.max(8, top) + 'px';
    portal.style.right = Math.max(8, right) + 'px';
    portal.style.left = 'auto';

    setTimeout(function () {
      function handler(ev) {
        if (!portal.contains(ev.target) && ev.target !== btn) {
          portal.style.display = 'none';
          portal.dataset.activeId = '';
          document.removeEventListener('click', handler);
        }
      }
      document.addEventListener('click', handler);
    }, 10);
  };

  /* ── Build Form Body ── */
  function buildPayFormBody(pay) {
    pay = pay || {};
    var methods = ['Cash', 'Bank Transfer', 'UPI', 'Credit Card', 'Debit Card', 'Cheque'];
    var mHTML = methods.map(function (m) {
      return '<option' + (m === pay.method ? ' selected' : '') + '>' + m + '</option>';
    }).join('');

    // Load invoice + expense options from memory/localStorage for linking
    var readArr = (window._finHelpers && window._finHelpers.readStoreArray) || function () { return []; };
    var escAttr = (window._finHelpers && window._finHelpers.escAttr) || function (s) { return String(s || '').replace(/"/g, '&quot;'); };
    var invoices = readArr('verde_finance_invoices');
    var expenses = readArr('verde_finance_expenses');

    // Collect all available client names from CRM clients, active leads, invoices, and mock data
    var rawClients = readArr('verde_os_crm_clients').filter(function (c) {
      return c && !c.isDeleted && c.status !== 'Deleted';
    });
    var rawLeads = readArr('verde_os_crm_leads').filter(function (l) {
      return l && !l.isDeleted && l.status !== 'Deleted' && l.status !== 'Lost';
    });
    if (rawClients.length === 0 && window.VerdeMockData && Array.isArray(window.VerdeMockData.clients)) {
      rawClients = window.VerdeMockData.clients;
    }
    var clientNames = [];
    rawClients.forEach(function (c) {
      if (c && (c.company || c.contactPerson || c.name)) clientNames.push(c.company || c.contactPerson || c.name);
    });
    rawLeads.forEach(function (l) {
      if (l && (l.company || l.contactPerson || l.name)) clientNames.push(l.company || l.contactPerson || l.name);
    });
    invoices.forEach(function (i) {
      if (i && i.clientName) clientNames.push(i.clientName);
    });
    clientNames = Array.from(new Set(clientNames.filter(Boolean)));

    // Collect vendor names from expenses
    var vendorNames = [];
    expenses.forEach(function (e) {
      if (e && e.vendor) vendorNames.push(e.vendor);
    });
    vendorNames = Array.from(new Set(vendorNames.filter(Boolean)));

    var invOpts = invoices.map(function (inv) {
      var sel = pay.type === 'Invoice' && pay.refNumber === inv.invoiceNumber ? ' selected' : '';
      return '<option value="' + escAttr(inv.invoiceNumber) + '" data-party="' + escAttr(inv.clientName || '') + '" data-amount="' + (inv.total || 0) + '"' + sel + '>' + escAttr(inv.invoiceNumber) + ' — ' + escAttr(inv.clientName || '') + '</option>';
    }).join('');

    var expOpts = expenses.map(function (exp) {
      var sel = pay.type === 'Expense' && pay.refNumber === exp.expenseId ? ' selected' : '';
      return '<option value="' + escAttr(exp.expenseId) + '" data-party="' + escAttr(exp.vendor || '') + '" data-amount="' + (exp.total || 0) + '"' + sel + '>' + escAttr(exp.expenseId) + ' — ' + escAttr(exp.title || '') + '</option>';
    }).join('');

    var incomeCategories = [
      'Client Service / Project Fee',
      'Consulting / Retainer',
      'Direct Client Payment',
      'Advance / Milestone Deposit',
      'Product Sale / License',
      'Investment / Grant',
      'Other Income'
    ];
    var incOpts = incomeCategories.map(function (cat) {
      var sel = pay.type === 'Income' && pay.refNumber === cat ? ' selected' : '';
      return '<option value="' + cat + '"' + sel + '>' + cat + '</option>';
    }).join('');

    var currentType = pay.type || 'Income';
    var isIncome = currentType === 'Income';
    var isExpense = currentType === 'Expense';

    var clientsDatalistHTML = clientNames.map(function (cn) {
      return '<option value="' + String(cn).replace(/"/g, '&quot;') + '">';
    }).join('');
    var vendorsDatalistHTML = vendorNames.map(function (vn) {
      return '<option value="' + String(vn).replace(/"/g, '&quot;') + '">';
    }).join('');

    return '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:8px;">' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Payment Type *</label>' +
      '<select id="pay-form-type" class="modal-table-input" style="padding:8px 12px;" onchange="window._payFormTypeChange()">' +
      '<option value="Income"' + (isIncome ? ' selected' : '') + '>Income (Direct / Received)</option>' +
      '<option value="Invoice"' + (pay.type === 'Invoice' ? ' selected' : '') + '>Invoice (Client Invoice)</option>' +
      '<option value="Expense"' + (isExpense ? ' selected' : '') + '>Expense (Vendor / Outgoing)</option>' +
      '</select>' +
      '</div>' +
      '<div id="pay-form-ref-wrap">' +
      '<label id="pay-form-ref-label" style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">' +
      (isIncome ? 'Income Category / Source' : (isExpense ? 'Reference Expense' : 'Reference Invoice')) +
      '</label>' +
      '<select id="pay-form-ref" class="modal-table-input" style="padding:8px 12px;" onchange="window._payFormRefChange()">' +
      (isIncome ? ('<option value="">— Select Category —</option>' + incOpts) :
        isExpense ? ('<option value="">— Select Expense —</option>' + expOpts) :
          ('<option value="">— Select Invoice —</option>' + invOpts)) +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label id="pay-form-party-label" style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">' +
      (isExpense ? 'Vendor / Payee' : 'Client / Payer *') +
      '</label>' +
      '<input id="pay-form-party" list="' + (isExpense ? 'pay-vendors-datalist' : 'pay-clients-datalist') + '" type="text" class="modal-table-input" style="padding:8px 12px; background:var(--surface);" placeholder="' + (isExpense ? 'Select or type vendor name...' : 'Select or type client name...') + '" value="' + (pay.clientVendor || '') + '" />' +
      '<datalist id="pay-clients-datalist">' + clientsDatalistHTML + '</datalist>' +
      '<datalist id="pay-vendors-datalist">' + vendorsDatalistHTML + '</datalist>' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Amount (₹) *</label>' +
      '<input id="pay-form-amount" type="number" min="0" step="0.01" class="modal-table-input" style="padding:8px 12px;" value="' + (pay.amount || '') + '" />' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Payment Method *</label>' +
      '<select id="pay-form-method" class="modal-table-input" style="padding:8px 12px;"><option value="">— Select —</option>' + mHTML + '</select>' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Payment Status *</label>' +
      '<select id="pay-form-status" class="modal-table-input" style="padding:8px 12px;">' +
      '<option value="Completed"' + (pay.status !== 'Pending' ? ' selected' : '') + '>Completed (Received / Settled)</option>' +
      '<option value="Pending"' + (pay.status === 'Pending' ? ' selected' : '') + '>Pending (Uncleared)</option>' +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Payment Date *</label>' +
      '<input id="pay-form-date" type="date" class="modal-table-input" style="padding:8px 12px;" value="' + (pay.date || todayStr()) + '" />' +
      '</div>' +
      '<div style="grid-column:1/-1; background:var(--bg-2); border:1px solid var(--border); border-radius:10px; padding:12px 14px;">' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-1); display:block; margin-bottom:6px;">' +
      '\uD83D\uDCC5 Scheduled Month <span style="font-size:11px; font-weight:600; color:var(--text-3);">(Optional — override which month this counts towards)</span>' +
      '</label>' +
      '<div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">' +
      '<input id="pay-form-scheduled-month" type="month" class="modal-table-input"' +
      ' style="padding:7px 10px; min-width:160px; font-size:13px;"' +
      ' value="' + (pay.scheduledMonth || '') + '"' +
      '/>' +
      '<button type="button" onclick="(function(){ var s=document.getElementById(\'pay-form-scheduled-month\'); var d=document.getElementById(\'pay-form-date\'); if(s&&d&&d.value) s.value=d.value.substring(0,7); })()"' +
      ' style="font-size:11px; font-weight:700; padding:5px 10px; border:1px solid var(--border); border-radius:6px; background:var(--surface); color:var(--text-2); cursor:pointer; height:32px; white-space:nowrap;"' +
      ' title="Set from payment date">' +
      '\u2190 Use Payment Date Month' +
      '</button>' +
      '<button type="button" onclick="(function(){ var s=document.getElementById(\'pay-form-scheduled-month\'); if(s) s.value=\'\'; })()"' +
      ' style="font-size:11px; font-weight:700; padding:5px 10px; border:1px solid var(--border); border-radius:6px; background:var(--surface); color:var(--danger); cursor:pointer; height:32px; white-space:nowrap;">' +
      '\u00D7 Clear' +
      '</button>' +
      '</div>' +
      '<div style="font-size:11px; color:var(--text-3); margin-top:6px;">If set, revenue from this payment counts in the chosen month instead of the payment date month.</div>' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Transaction ID / Cheque #</label>' +
      '<input id="pay-form-txnid" type="text" class="modal-table-input" style="padding:8px 12px;" placeholder="e.g. TXN-12345678 / CHQ-9901" value="' + (pay.transactionId || '') + '" />' +
      '</div>' +
      '<div style="grid-column:1/-1;">' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Notes</label>' +
      '<textarea id="pay-form-notes" class="modal-table-input" style="padding:8px 12px; resize:vertical; min-height:64px;" placeholder="Optional notes...">' + (pay.notes || '') + '</textarea>' +
      '</div>' +
      // Hidden data stores for invoice/expense/income options
      '<input type="hidden" id="pay-inv-opts" value=\'' + invOpts.replace(/'/g, '&#39;') + '\' />' +
      '<input type="hidden" id="pay-exp-opts" value=\'' + expOpts.replace(/'/g, '&#39;') + '\' />' +
      '<input type="hidden" id="pay-inc-opts" value=\'' + incOpts.replace(/'/g, '&#39;') + '\' />' +
      '</div>';
  }

  /* ── Type Change Handler ── */
  window._payFormTypeChange = function () {
    var typeEl = document.getElementById('pay-form-type');
    var refEl = document.getElementById('pay-form-ref');
    var refLbl = document.getElementById('pay-form-ref-label');
    var partyLbl = document.getElementById('pay-form-party-label');
    var partyEl = document.getElementById('pay-form-party');
    var invOpts = document.getElementById('pay-inv-opts');
    var expOpts = document.getElementById('pay-exp-opts');
    var incOpts = document.getElementById('pay-inc-opts');
    if (!typeEl || !refEl) return;
    var t = typeEl.value;

    if (t === 'Income') {
      if (refLbl) refLbl.textContent = 'Income Category / Source';
      if (partyLbl) partyLbl.textContent = 'Client / Payer *';
      refEl.innerHTML = '<option value="">— Select Category —</option>' + (incOpts ? incOpts.value : '');
      if (partyEl) {
        partyEl.removeAttribute('readonly');
        partyEl.setAttribute('list', 'pay-clients-datalist');
        partyEl.placeholder = 'Select or type client / payer name...';
      }
    } else if (t === 'Invoice') {
      if (refLbl) refLbl.textContent = 'Reference Invoice';
      if (partyLbl) partyLbl.textContent = 'Client Name';
      refEl.innerHTML = '<option value="">— Select Invoice —</option>' + (invOpts ? invOpts.value : '');
      if (partyEl) {
        partyEl.removeAttribute('readonly');
        partyEl.setAttribute('list', 'pay-clients-datalist');
        partyEl.placeholder = 'Select or type client name...';
      }
    } else if (t === 'Expense') {
      if (refLbl) refLbl.textContent = 'Reference Expense';
      if (partyLbl) partyLbl.textContent = 'Vendor / Payee';
      refEl.innerHTML = '<option value="">— Select Expense —</option>' + (expOpts ? expOpts.value : '');
      if (partyEl) {
        partyEl.removeAttribute('readonly');
        partyEl.setAttribute('list', 'pay-vendors-datalist');
        partyEl.placeholder = 'Select or type vendor name...';
      }
    } else {
      if (refLbl) refLbl.textContent = 'Reference';
      if (partyLbl) partyLbl.textContent = 'Client / Vendor';
      refEl.innerHTML = '<option value="">— Select Type First —</option>';
    }
  };

  /* ── Ref Change Handler ── */
  window._payFormRefChange = function () {
    var refEl = document.getElementById('pay-form-ref');
    var partyEl = document.getElementById('pay-form-party');
    var amtEl = document.getElementById('pay-form-amount');
    if (!refEl) return;
    var opt = refEl.options[refEl.selectedIndex];
    if (opt) {
      var party = opt.getAttribute('data-party');
      var amt = opt.getAttribute('data-amount');
      if (party && partyEl) partyEl.value = party;
      if (amt && amtEl && (!amtEl.value || parseFloat(amtEl.value) === 0)) {
        amtEl.value = amt;
      }
    }
  };

  /* ── Gather Form Data ── */
  function gatherPayFormData() {
    var typeEl = document.getElementById('pay-form-type');
    var refEl = document.getElementById('pay-form-ref');
    var partyEl = document.getElementById('pay-form-party');
    var amtEl = document.getElementById('pay-form-amount');
    var methodEl = document.getElementById('pay-form-method');
    var statusEl = document.getElementById('pay-form-status');
    var dateEl = document.getElementById('pay-form-date');
    var txnEl = document.getElementById('pay-form-txnid');
    var notesEl = document.getElementById('pay-form-notes');
    var schMonEl = document.getElementById('pay-form-scheduled-month');
    return {
      type: typeEl ? typeEl.value : 'Income',
      refNumber: refEl ? refEl.value : '',
      clientVendor: partyEl ? partyEl.value.trim() : '',
      amount: parseFloat((amtEl || {}).value) || 0,
      method: methodEl ? methodEl.value : '',
      status: statusEl ? statusEl.value : 'Completed',
      date: dateEl ? dateEl.value : '',
      transactionId: txnEl ? txnEl.value.trim() : '',
      notes: notesEl ? notesEl.value.trim() : '',
      scheduledMonth: schMonEl ? (schMonEl.value.trim() || '') : ''
    };
  }

  /* ── RECORD PAYMENT ── */
  window.openRecordPayment = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_create')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var body = buildPayFormBody();
    window.VerdeModal.confirm({
      title: 'Record Payment / Income',
      body: body,
      confirmText: 'Save Record',
      confirmClass: 'btn-primary',
      onConfirm: function () {
        var d = gatherPayFormData();
        if (!d.type) { window.VerdeToast.error('Please select a payment type.'); return false; }
        if (!d.method) { window.VerdeToast.error('Please select a payment method.'); return false; }
        if (!d.date) { window.VerdeToast.error('Please set a payment date.'); return false; }
        if (d.amount <= 0) { window.VerdeToast.error('Amount must be greater than zero.'); return false; }

        var pay = {
          id: genPayId(), paymentId: nextPayNumber(),
          type: d.type,
          refNumber: d.refNumber || (d.type === 'Income' ? 'Direct Income' : '—'),
          clientVendor: d.clientVendor || (d.type === 'Income' ? 'Client Income' : '—'),
          date: d.date, method: d.method, amount: d.amount,
          transactionId: d.transactionId, notes: d.notes,
          status: d.status || 'Completed',
          scheduledMonth: d.scheduledMonth || ''
        };
        financePayments.unshift(pay);
        savePayments();

        // If recording completed payment for an invoice, automatically mark that invoice as Paid
        if (d.type === 'Invoice' && d.refNumber && (pay.status === 'Completed' || pay.status === 'Paid')) {
          if (typeof window._markFinanceInvoicePaid === 'function') {
            window._markFinanceInvoicePaid(d.refNumber);
          }
        }

        window.renderPaymentsKPI();
        window.renderPaymentsTable();
        window.refreshDashboardKPIs && window.refreshDashboardKPIs();
        var label = d.type === 'Income' ? 'Income' : 'Payment';
        window.VerdeToast.success(label + ' ' + pay.paymentId + ' recorded successfully.');
      }
    });
    // Trigger type select to init ref dropdown if pre-filled
    setTimeout(function () { window._payFormTypeChange && window._payFormTypeChange(); }, 50);
  };

  /* ── EDIT PAYMENT ── */
  window.editPayment = function (id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var pay = financePayments.find(function (p) { return p.id === id; });
    if (!pay) return;

    var body = buildPayFormBody(pay);
    window.VerdeModal.confirm({
      title: 'Edit Payment — ' + pay.paymentId,
      body: body,
      confirmText: 'Save Changes',
      confirmClass: 'btn-primary',
      onConfirm: function () {
        var d = gatherPayFormData();
        if (!d.type) { window.VerdeToast.error('Please select a payment type.'); return false; }
        if (!d.method) { window.VerdeToast.error('Please select a payment method.'); return false; }
        if (d.amount <= 0) { window.VerdeToast.error('Amount must be greater than zero.'); return false; }

        pay.type = d.type;
        pay.refNumber = d.refNumber || (d.type === 'Income' ? 'Direct Income' : '—');
        pay.clientVendor = d.clientVendor || (d.type === 'Income' ? 'Client Income' : '—');
        pay.date = d.date; pay.method = d.method; pay.amount = d.amount;
        pay.transactionId = d.transactionId; pay.notes = d.notes;
        pay.status = d.status || pay.status || 'Completed';
        pay.scheduledMonth = d.scheduledMonth || '';

        savePayments();
        if (d.type === 'Invoice' && d.refNumber && (pay.status === 'Completed' || pay.status === 'Paid')) {
          if (typeof window._markFinanceInvoicePaid === 'function') {
            window._markFinanceInvoicePaid(d.refNumber);
          }
        }
        window.renderPaymentsKPI();
        window.renderPaymentsTable();
        window.refreshDashboardKPIs && window.refreshDashboardKPIs();
        window.VerdeToast.success('Payment ' + pay.paymentId + ' updated.');
      }
    });
    setTimeout(function () {
      var typeEl = document.getElementById('pay-form-type');
      if (typeEl) { typeEl.value = pay.type; window._payFormTypeChange(); }
      setTimeout(function () {
        var refEl = document.getElementById('pay-form-ref');
        if (refEl && pay.refNumber) refEl.value = pay.refNumber;
        var partyEl = document.getElementById('pay-form-party');
        if (partyEl && pay.clientVendor) partyEl.value = pay.clientVendor;
      }, 30);
    }, 60);
  };

  /* ── VIEW PAYMENT ── */
  window.viewPayment = function (id) {
    var pay = financePayments.find(function (p) { return p.id === id; });
    if (!pay) return;

    var body =
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Payment ID</div><div style="font-size:14px; font-weight:800;">' + pay.paymentId + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Status</div>' + payStatusBadge(pay.status) + '</div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Type</div>' + payTypeBadge(pay.type) + '</div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Reference</div><div style="font-size:13px; font-weight:700;">' + (pay.refNumber || '—') + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Client / Vendor</div><div style="font-size:13px; font-weight:600;">' + (pay.clientVendor || '—') + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Date</div><div style="font-size:13px; font-weight:600;">' + fmtDate(pay.date) + '</div></div>' +
      (pay.scheduledMonth ? '<div style="grid-column:1/-1; background:rgba(99,102,241,0.08); border:1px solid rgba(99,102,241,0.3); border-radius:8px; padding:10px 14px; margin-top:4px;">' +
        '<div style="font-size:11px; font-weight:700; color:var(--primary); text-transform:uppercase; margin-bottom:3px;">\uD83D\uDCC5 Scheduled Month (Revenue Counted In)</div>' +
        '<div style="font-size:14px; font-weight:800; color:var(--primary);">' + pay.scheduledMonth + '</div>' +
        '</div>' : '') +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Method</div><div style="font-size:13px; font-weight:600;">' + (pay.method || '—') + '</div></div>' +
      '<div style="grid-column:1/-1; border-top:1px solid var(--border); padding-top:16px; margin-top:4px;">' +
      '<div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Amount</div>' +
      '<div style="font-size:22px; font-weight:900; color:var(--primary);">' + fmtMoney(pay.amount) + '</div>' +
      '</div>' +
      '<div style="grid-column:1/-1;"><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Transaction ID</div><div style="font-size:13px; font-weight:600; color:var(--text-2);">' + (pay.transactionId || '—') + '</div></div>' +
      (pay.notes ? '<div style="grid-column:1/-1;"><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Notes</div><div style="font-size:13px; color:var(--text-2);">' + pay.notes + '</div></div>' : '') +
      '</div>';

    window.VerdeModal.confirm({
      title: 'Payment Details',
      body: body,
      confirmText: 'Close',
      confirmClass: 'btn-ghost',
      cancelText: 'Close',
      onConfirm: function () { }
    });
  };

  /* ── UPDATE STATUS ── */
  window.updatePaymentStatus = function (id, newStatus) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var pay = financePayments.find(function (p) { return p.id === id; });
    if (!pay) return;
    pay.status = newStatus;
    savePayments();
    window.renderPaymentsKPI();
    window.renderPaymentsTable();
    window.VerdeToast.success(pay.paymentId + ' marked as ' + newStatus + '.');
  };

  /* ── DELETE PAYMENT ── */
  window.deletePayment = function (id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_delete')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var pay = financePayments.find(function (p) { return p.id === id || p.paymentId === id; });
    if (!pay) return;
    var targetId = pay.id || id;
    window.VerdeModal.delete('Delete Payment', 'Are you sure you want to permanently delete <strong>' + (pay.paymentId || targetId) + '</strong>? This action cannot be undone.', function () {
      financePayments = financePayments.filter(function (p) { return p.id !== targetId && p.paymentId !== targetId; });
      savePayments();
      if (typeof window.verdeDeleteRecord === 'function') {
        window.verdeDeleteRecord('finance_payments', targetId, PAY_STORAGE_KEY);
      } else {
        if (window.verdeFirestore) {
          window.verdeFirestore.collection('finance_payments').doc(targetId).delete().catch(function (e) { console.warn(e); });
        }
        if (window.verdeSupabase) {
          window.verdeSupabase.from('finance_payments').delete().eq('id', targetId);
        }
      }
      window.renderPaymentsKPI();
      window.renderPaymentsTable();
      window.refreshDashboardKPIs && window.refreshDashboardKPIs();
      window.VerdeToast.success('Payment ' + (pay.paymentId || targetId) + ' deleted.');
    });
  };

  /* ── REALTIME SYNC LISTENER ── */
  window.addEventListener('verde:payments-updated', function (ev) {
    if (ev && ev.detail && Array.isArray(ev.detail) && ev.detail.length > 0) {
      financePayments = ev.detail;
      try { localStorage.setItem(PAY_BACKUP_KEY, JSON.stringify(financePayments)); } catch (e) { }
    } else {
      loadPayments();
    }
    window.renderPaymentsKPI && window.renderPaymentsKPI();
    window.renderPaymentsTable && window.renderPaymentsTable();
    window.refreshDashboardKPIs && window.refreshDashboardKPIs();
  });

  /* ── MULTI-TAB STORAGE LISTENER ── */
  window.addEventListener('storage', function (e) {
    if (e.key === PAY_STORAGE_KEY || e.key === PAY_BACKUP_KEY) {
      loadPayments();
      window.renderPaymentsKPI && window.renderPaymentsKPI();
      window.renderPaymentsTable && window.renderPaymentsTable();
      window.refreshDashboardKPIs && window.refreshDashboardKPIs();
    }
  });

  /* ── INIT ── */
  loadPayments();
  window.renderPaymentsKPI && window.renderPaymentsKPI();
  window.renderPaymentsTable && window.renderPaymentsTable();
  console.log('Payment module initialized.');

})();


/* ==========================================================================
   VERDE OS — EXPENSE MANAGEMENT MODULE
   ========================================================================== */
(function () {
  'use strict';

  var EXP_STORAGE_KEY = 'verde_finance_expenses';
  var EXP_GST_RATE = 0.18;

  /* ── Helpers ── */
  function fmtMoney(n) { return '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fmtDate(d) {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: '2-digit' });
  }
  function todayStr() { return new Date().toISOString().split('T')[0]; }
  function genExpId() { return 'EXP-' + Date.now().toString(36).toUpperCase(); }
  function nextExpNumber() {
    var max = 1000;
    financeExpenses.forEach(function (e) {
      var num = parseInt((e.expenseId || '').replace('EXP-', ''), 10);
      if (!isNaN(num) && num > max) max = num;
    });
    return 'EXP-' + (max + 1);
  }
  function currentMonthStr() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  /* ── State ── */
  var financeExpenses = [];

  function loadExpenses() {
    try {
      var raw = localStorage.getItem(EXP_STORAGE_KEY);
      if (raw) { financeExpenses = JSON.parse(raw); return; }
    } catch (e) { /* ignore */ }

    financeExpenses = [];
  }

  function saveExpenses() {
    localStorage.setItem(EXP_STORAGE_KEY, JSON.stringify(financeExpenses));
  }

  /* ── Status Badge ── */
  function expStatusBadge(status) {
    var cls = 'badge-neutral';
    if (status === 'Paid') cls = 'badge-success';
    else if (status === 'Approved') cls = 'badge-info';
    else if (status === 'Pending') cls = 'badge-warning';
    else if (status === 'Rejected') cls = 'badge-danger';
    return '<span class="badge ' + cls + '">' + status + '</span>';
  }

  /* ── KPI Rendering ── */
  window.renderExpensesKPI = function () {
    var total = 0, pending = 0, paid = 0, monthly = 0;
    var monthStr = currentMonthStr();
    financeExpenses.forEach(function (e) {
      var amt = parseFloat(e.total || e.amount || 0) || 0;
      total += amt;
      if (e.status === 'Pending') pending++;
      if (e.status === 'Paid') paid += amt;
      if ((e.date || '').startsWith(monthStr)) monthly += amt;
    });
    var elTotal = document.getElementById('exp-kpi-total');
    var elPend = document.getElementById('exp-kpi-pending');
    var elPaid = document.getElementById('exp-kpi-paid');
    var elMon = document.getElementById('exp-kpi-monthly');
    if (elTotal) elTotal.textContent = fmtMoney(total);
    if (elPend) elPend.textContent = pending;
    if (elPaid) elPaid.textContent = fmtMoney(paid);
    if (elMon) elMon.textContent = fmtMoney(monthly);
  };

  /* ── Table Rendering ── */
  window.renderExpensesTable = function () {
    var tbody = document.getElementById('expenses-table-body');
    if (!tbody) return;

    var query = (document.getElementById('exp-search-input') || {}).value || '';
    query = query.toLowerCase().trim();
    var catFilter = (document.getElementById('exp-filter-category') || {}).value || '';
    var statusFilter = (document.getElementById('exp-filter-status') || {}).value || '';

    var filtered = financeExpenses.filter(function (e) {
      var matchQ = !query ||
        (e.expenseId || '').toLowerCase().indexOf(query) !== -1 ||
        (e.title || '').toLowerCase().indexOf(query) !== -1 ||
        (e.vendor || '').toLowerCase().indexOf(query) !== -1 ||
        (e.category || '').toLowerCase().indexOf(query) !== -1;
      var matchCat = !catFilter || e.category === catFilter;
      var matchStat = !statusFilter || e.status === statusFilter;
      return matchQ && matchCat && matchStat;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:48px 24px; color:var(--text-3); font-weight:600;">No expenses found. Click \"+ Add Expense\" to get started.</td></tr>';
      return;
    }

    if (typeof window._finSortRecords === 'function') {
      filtered = window._finSortRecords(filtered, window.finCurrentSort,
        function (e) { return e.date || ''; },
        function (e) { return Number(e.total || e.amount) || 0; },
        function () { return 1; }
      );
    }

    var html = '';
    filtered.forEach(function (e) {
      html += '<tr>' +
        '<td style="font-weight:700; white-space:nowrap;">' + e.expenseId + '</td>' +
        '<td style="font-weight:600;">' + (e.title || '—') + '</td>' +
        '<td>' + (e.category || '—') + '</td>' +
        '<td style="color:var(--text-2);">' + (e.vendor || '—') + '</td>' +
        '<td style="white-space:nowrap;">' + fmtDate(e.date) + '</td>' +
        '<td>' + (e.paymentMethod || '—') + '</td>' +
        '<td style="font-weight:700;">' + fmtMoney(e.amount) + '</td>' +
        '<td>' + fmtMoney(e.gst) + '</td>' +
        '<td style="font-weight:800;">' + fmtMoney(e.total) + '</td>' +
        '<td>' + (e.receiptAttached ? '<span class="badge badge-success">Yes</span>' : '<span class="badge badge-neutral">No</span>') + '</td>' +
        '<td>' + expStatusBadge(e.status) + '</td>' +
        '<td style="text-align:right; white-space:nowrap;">' +
        '<button class="btn btn-ghost btn-sm" style="border:1px solid var(--border);" onclick="window.toggleExpMenu(\'' + e.id + '\', this)">⋯</button>' +
        '</td>' +
        '</tr>';
    });
    tbody.innerHTML = html;
  };

  /* ── Action Menu Portal (body-level, escapes overflow clipping) ── */
  function getExpPortal() {
    var el = document.getElementById('exp-action-portal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'exp-action-portal';
      el.style.cssText = 'position:fixed; z-index:9999; display:none; background:var(--surface); border:1px solid var(--border); border-radius:8px; box-shadow:var(--shadow-md); min-width:180px; padding:4px 0;';
      document.body.appendChild(el);
    }
    return el;
  }

  function menuItem(label, color, disabled, onclick) {
    var el = document.createElement('div');
    el.style.cssText = 'padding:8px 16px; font-size:13px; font-weight:600; cursor:pointer; color:' + color + ';' + (disabled ? ' opacity:0.35; pointer-events:none;' : '');
    el.textContent = label;
    if (!disabled) {
      el.addEventListener('mouseover', function () { el.style.background = 'var(--bg-2)'; });
      el.addEventListener('mouseout', function () { el.style.background = 'transparent'; });
      el.addEventListener('click', onclick);
    }
    return el;
  }
  function menuDivider() {
    var el = document.createElement('div');
    el.style.cssText = 'height:1px; background:var(--border); margin:4px 0;';
    return el;
  }

  window.toggleExpMenu = function (id, btn) {
    var portal = getExpPortal();

    // Toggle off if same button clicked again
    if (portal.dataset.activeId === id && portal.style.display === 'block') {
      portal.style.display = 'none';
      portal.dataset.activeId = '';
      return;
    }

    var exp = financeExpenses.find(function (e) { return e.id === id; });
    if (!exp) return;

    var canApprove = exp.status === 'Pending';
    var canReject = exp.status === 'Pending';
    var canPay = exp.status === 'Approved';

    // Build menu content
    portal.innerHTML = '';
    portal.appendChild(menuItem('View Expense', 'var(--text-1)', false, function () { portal.style.display = 'none'; window.viewExpense(id); }));
    portal.appendChild(menuItem('Edit Expense', 'var(--text-1)', false, function () { portal.style.display = 'none'; window.editExpense(id); }));
    portal.appendChild(menuItem('Upload Receipt', 'var(--text-1)', false, function () { portal.style.display = 'none'; window.uploadExpenseReceipt(id); }));
    portal.appendChild(menuDivider());
    portal.appendChild(menuItem('Approve', 'var(--success)', !canApprove, function () { portal.style.display = 'none'; window.updateExpenseStatus(id, 'Approved'); }));
    portal.appendChild(menuItem('Reject', 'var(--danger)', !canReject, function () { portal.style.display = 'none'; window.updateExpenseStatus(id, 'Rejected'); }));
    portal.appendChild(menuItem('Mark as Paid', 'var(--primary)', !canPay, function () { portal.style.display = 'none'; window.updateExpenseStatus(id, 'Paid'); }));
    portal.appendChild(menuDivider());
    portal.appendChild(menuItem('Delete', 'var(--danger)', false, function () { portal.style.display = 'none'; window.deleteExpense(id); }));

    // Position using fixed coords from button
    var rect = btn.getBoundingClientRect();
    portal.style.display = 'block';
    portal.dataset.activeId = id;

    // Measure then adjust if it overflows viewport bottom
    var portalH = portal.offsetHeight;
    var spaceBelow = window.innerHeight - rect.bottom;
    var top = spaceBelow >= portalH ? rect.bottom + 4 : rect.top - portalH - 4;

    // Align right edge with button right edge, clamp to viewport left
    var right = window.innerWidth - rect.right;
    portal.style.top = Math.max(8, top) + 'px';
    portal.style.right = Math.max(8, right) + 'px';
    portal.style.left = 'auto';

    // Close on outside click
    setTimeout(function () {
      function handler(ev) {
        if (!portal.contains(ev.target) && ev.target !== btn) {
          portal.style.display = 'none';
          portal.dataset.activeId = '';
          document.removeEventListener('click', handler);
        }
      }
      document.addEventListener('click', handler);
    }, 10);
  };


  /* ── Build Form Body ── */
  function buildExpenseFormBody(exp) {
    exp = exp || {};
    var catOptions = ['Salary', 'Office Rent', 'Utilities', 'Marketing', 'Travel', 'Software', 'Equipment', 'Maintenance', 'Miscellaneous'];
    var catHTML = catOptions.map(function (c) {
      return '<option' + (c === exp.category ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
    var pmOptions = ['Cash', 'Bank Transfer', 'Credit Card', 'Corporate Card', 'UPI', 'Cheque'];
    var pmHTML = pmOptions.map(function (p) {
      return '<option' + (p === exp.paymentMethod ? ' selected' : '') + '>' + p + '</option>';
    }).join('');

    var hasGst = exp.gst !== undefined && exp.gst !== null ? (Number(exp.gst) > 0 || exp.gstApplied === true) : false;
    var gstRate = exp.gstRate || 0.18;

    return '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:16px;">' +
      '<div style="grid-column:1/-1;">' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Expense Title *</label>' +
      '<input id="exp-form-title" type="text" class="modal-table-input" style="padding:8px 12px;" placeholder="e.g. Office Supplies Q3" value="' + (exp.title || '') + '" />' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Category *</label>' +
      '<select id="exp-form-category" class="modal-table-input" style="padding:8px 12px;"><option value="">— Select —</option>' + catHTML + '</select>' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Vendor</label>' +
      '<input id="exp-form-vendor" type="text" class="modal-table-input" style="padding:8px 12px;" placeholder="Vendor name" value="' + (exp.vendor || '') + '" />' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Date *</label>' +
      '<input id="exp-form-date" type="date" class="modal-table-input" style="padding:8px 12px;" value="' + (exp.date || todayStr()) + '" />' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Payment Method</label>' +
      '<select id="exp-form-pm" class="modal-table-input" style="padding:8px 12px;"><option value="">— Select —</option>' + pmHTML + '</select>' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Amount (₹) *</label>' +
      '<input id="exp-form-amount" type="number" min="0" step="0.01" class="modal-table-input" style="padding:8px 12px;" placeholder="0.00" value="' + (exp.amount || '') + '" oninput="window.recalcExpForm()" />' +
      '</div>' +
      '<div>' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); margin:0;">GST (₹)</label>' +
      '<div style="display:inline-flex; align-items:center; gap:8px;">' +
      '<label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:600; cursor:pointer; color:var(--primary); user-select:none;">' +
      '<input type="checkbox" id="exp-form-gst-toggle" style="accent-color:var(--primary); width:14px; height:14px; cursor:pointer;" onchange="window.toggleExpGst(this.checked)"' + (hasGst ? ' checked' : '') + ' />' +
      '<span>Apply GST</span>' +
      '</label>' +
      '<select id="exp-form-gst-rate" onchange="window.recalcExpForm()" style="font-size:11px; font-weight:700; padding:2px 6px; border-radius:6px; border:1px solid var(--border); background:var(--bg-1); color:var(--text-1); cursor:pointer; display:' + (hasGst ? 'inline-block' : 'none') + ';">' +
      '<option value="0.18"' + (gstRate === 0.18 ? ' selected' : '') + '>18%</option>' +
      '<option value="0.12"' + (gstRate === 0.12 ? ' selected' : '') + '>12%</option>' +
      '<option value="0.05"' + (gstRate === 0.05 ? ' selected' : '') + '>5%</option>' +
      '<option value="0.28"' + (gstRate === 0.28 ? ' selected' : '') + '>28%</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<input id="exp-form-gst" type="number" min="0" step="0.01" class="modal-table-input" style="padding:8px 12px; background:' + (hasGst ? 'var(--bg-1)' : 'var(--bg-2)') + ';' + (!hasGst ? ' color:var(--text-3);' : '') + '" placeholder="0.00" value="' + (exp.gst !== undefined ? Number(exp.gst).toFixed(2) : '0.00') + '"' + (!hasGst ? ' readonly' : '') + ' oninput="window.recalcExpManualGst()" />' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Total (₹)</label>' +
      '<input id="exp-form-total" type="text" class="modal-table-input" style="padding:8px 12px; background:var(--bg-2); font-weight:800; color:var(--primary);" readonly value="' + (exp.total ? Number(exp.total).toFixed(2) : '0.00') + '" />' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Receipt Attached</label>' +
      '<select id="exp-form-receipt" class="modal-table-input" style="padding:8px 12px;">' +
      '<option value="false"' + (!exp.receiptAttached ? ' selected' : '') + '>No</option>' +
      '<option value="true"' + (exp.receiptAttached ? ' selected' : '') + '>Yes</option>' +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Receipt File</label>' +
      '<input id="exp-form-receipt-file" type="file" accept=".pdf,.jpg,.jpeg,.png" class="modal-table-input" style="padding:6px 12px;" />' +
      (exp.receiptName ? '<div style="font-size:11px; color:var(--text-3); margin-top:4px;">Current: ' + exp.receiptName + '</div>' : '') +
      '</div>' +
      '<div style="grid-column:1/-1;">' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Notes</label>' +
      '<textarea id="exp-form-notes" class="modal-table-input" style="padding:8px 12px; resize:vertical; min-height:72px;" placeholder="Optional notes...">' + (exp.notes || '') + '</textarea>' +
      '</div>' +
      '</div>';
  }

  /* ── Toggle GST in Expense Form ── */
  window.toggleExpGst = function (checked) {
    var rateEl = document.getElementById('exp-form-gst-rate');
    var gstEl = document.getElementById('exp-form-gst');
    if (rateEl) rateEl.style.display = checked ? 'inline-block' : 'none';
    if (gstEl) {
      gstEl.readOnly = !checked;
      gstEl.style.background = checked ? 'var(--bg-1)' : 'var(--bg-2)';
      gstEl.style.color = checked ? 'var(--text-1)' : 'var(--text-3)';
      if (!checked) {
        gstEl.value = '0.00';
      }
    }
    window.recalcExpForm();
  };

  /* ── Recalculate GST & Total ── */
  window.recalcExpForm = function () {
    var amtEl = document.getElementById('exp-form-amount');
    var gstEl = document.getElementById('exp-form-gst');
    var totEl = document.getElementById('exp-form-total');
    var toggleEl = document.getElementById('exp-form-gst-toggle');
    var rateEl = document.getElementById('exp-form-gst-rate');
    if (!amtEl) return;
    var amt = parseFloat(amtEl.value) || 0;
    var hasGst = toggleEl ? toggleEl.checked : false;
    var rate = rateEl ? (parseFloat(rateEl.value) || 0.18) : 0.18;

    var gst = 0;
    if (hasGst) {
      gst = amt * rate;
      if (gstEl) gstEl.value = gst.toFixed(2);
    } else {
      if (gstEl) gstEl.value = '0.00';
    }
    var total = amt + gst;
    if (totEl) totEl.value = total.toFixed(2);
  };

  /* ── Recalculate Total on Manual GST Input ── */
  window.recalcExpManualGst = function () {
    var amtEl = document.getElementById('exp-form-amount');
    var gstEl = document.getElementById('exp-form-gst');
    var totEl = document.getElementById('exp-form-total');
    if (!amtEl || !totEl) return;
    var amt = parseFloat(amtEl.value) || 0;
    var gst = parseFloat((gstEl || {}).value) || 0;
    var total = amt + gst;
    totEl.value = total.toFixed(2);
  };

  /* ── Gather Form Data ── */
  function gatherExpFormData() {
    var titleEl = document.getElementById('exp-form-title');
    var catEl = document.getElementById('exp-form-category');
    var vendorEl = document.getElementById('exp-form-vendor');
    var dateEl = document.getElementById('exp-form-date');
    var pmEl = document.getElementById('exp-form-pm');
    var amtEl = document.getElementById('exp-form-amount');
    var toggleEl = document.getElementById('exp-form-gst-toggle');
    var rateEl = document.getElementById('exp-form-gst-rate');
    var gstEl = document.getElementById('exp-form-gst');
    var receiptEl = document.getElementById('exp-form-receipt');
    var receiptFileEl = document.getElementById('exp-form-receipt-file');
    var notesEl = document.getElementById('exp-form-notes');

    var amt = parseFloat((amtEl || {}).value) || 0;
    var hasGst = toggleEl ? toggleEl.checked : false;
    var rate = rateEl ? (parseFloat(rateEl.value) || 0.18) : 0.18;
    var gst = hasGst ? (parseFloat((gstEl || {}).value) || 0) : 0;
    var total = amt + gst;
    var receiptAttached = receiptEl && receiptEl.value === 'true';
    var receiptName = '';
    if (receiptFileEl && receiptFileEl.files && receiptFileEl.files[0]) {
      receiptName = receiptFileEl.files[0].name;
      receiptAttached = true;
    }

    return {
      title: titleEl ? titleEl.value.trim() : '',
      category: catEl ? catEl.value : '',
      vendor: vendorEl ? vendorEl.value.trim() : '',
      date: dateEl ? dateEl.value : '',
      paymentMethod: pmEl ? pmEl.value : '',
      amount: amt,
      gst: gst,
      gstRate: hasGst ? rate : 0,
      gstApplied: hasGst,
      total: total,
      receiptAttached: receiptAttached,
      receiptName: receiptName,
      notes: notesEl ? notesEl.value.trim() : ''
    };
  }

  /* ── CREATE EXPENSE ── */
  window.openCreateExpense = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_create')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var body = buildExpenseFormBody();
    window.VerdeModal.confirm({
      title: 'Add Expense',
      body: body,
      confirmText: 'Save Expense',
      confirmClass: 'btn-primary',
      onConfirm: function () {
        var data = gatherExpFormData();
        if (!data.title) { window.VerdeToast.error('Expense title is required.'); return; }
        if (!data.category) { window.VerdeToast.error('Please select a category.'); return; }
        if (!data.date) { window.VerdeToast.error('Please select a date.'); return; }
        if (data.amount <= 0) { window.VerdeToast.error('Amount must be greater than zero.'); return; }

        var exp = {
          id: genExpId(),
          expenseId: nextExpNumber(),
          title: data.title,
          category: data.category,
          vendor: data.vendor,
          date: data.date,
          paymentMethod: data.paymentMethod,
          amount: data.amount,
          gst: data.gst,
          gstRate: data.gstRate,
          gstApplied: data.gstApplied,
          total: data.total,
          receiptAttached: data.receiptAttached,
          receiptName: data.receiptName,
          notes: data.notes,
          status: 'Pending'
        };
        financeExpenses.push(exp);
        saveExpenses();
        window.renderExpensesKPI();
        window.renderExpensesTable();
        window.refreshDashboardKPIs && window.refreshDashboardKPIs();
        window.VerdeToast.success('Expense ' + exp.expenseId + ' created successfully.');
      }
    });
    setTimeout(function () { window.recalcExpForm(); }, 50);
  };

  /* ── EDIT EXPENSE ── */
  window.editExpense = function (id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var menu = document.getElementById('exp-menu-' + id);
    if (menu) menu.style.display = 'none';

    var exp = financeExpenses.find(function (e) { return e.id === id; });
    if (!exp) return;

    var body = buildExpenseFormBody(exp);
    window.VerdeModal.confirm({
      title: 'Edit Expense — ' + exp.expenseId,
      body: body,
      confirmText: 'Save Changes',
      confirmClass: 'btn-primary',
      onConfirm: function () {
        var data = gatherExpFormData();
        if (!data.title) { window.VerdeToast.error('Expense title is required.'); return; }
        if (!data.category) { window.VerdeToast.error('Please select a category.'); return; }
        if (data.amount <= 0) { window.VerdeToast.error('Amount must be greater than zero.'); return; }

        exp.title = data.title;
        exp.category = data.category;
        exp.vendor = data.vendor;
        exp.date = data.date;
        exp.paymentMethod = data.paymentMethod;
        exp.amount = data.amount;
        exp.gst = data.gst;
        exp.gstRate = data.gstRate;
        exp.gstApplied = data.gstApplied;
        exp.total = data.total;
        exp.receiptAttached = data.receiptAttached;
        if (data.receiptName) exp.receiptName = data.receiptName;
        exp.notes = data.notes;

        saveExpenses();
        window.renderExpensesKPI();
        window.renderExpensesTable();
        window.refreshDashboardKPIs && window.refreshDashboardKPIs();
        window.VerdeToast.success('Expense ' + exp.expenseId + ' updated.');
      }
    });
    setTimeout(function () { window.recalcExpForm(); }, 50);
  };

  /* ── VIEW EXPENSE ── */
  window.viewExpense = function (id) {
    var menu = document.getElementById('exp-menu-' + id);
    if (menu) menu.style.display = 'none';

    var exp = financeExpenses.find(function (e) { return e.id === id; });
    if (!exp) return;

    var body =
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Expense ID</div><div style="font-size:14px; font-weight:800;">' + exp.expenseId + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Status</div>' + expStatusBadge(exp.status) + '</div>' +
      '<div style="grid-column:1/-1;"><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Expense Title</div><div style="font-size:15px; font-weight:800; color:var(--text-1);">' + (exp.title || '—') + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Category</div><div style="font-size:13px; font-weight:600;">' + (exp.category || '—') + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Vendor</div><div style="font-size:13px; font-weight:600;">' + (exp.vendor || '—') + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Date</div><div style="font-size:13px; font-weight:600;">' + fmtDate(exp.date) + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Payment Method</div><div style="font-size:13px; font-weight:600;">' + (exp.paymentMethod || '—') + '</div></div>' +
      '<div style="grid-column:1/-1; border-top:1px solid var(--border); padding-top:16px; margin-top:4px; display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px;">' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Amount</div><div style="font-size:14px; font-weight:700;">' + fmtMoney(exp.amount) + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">' + (exp.gst && exp.gst > 0 ? 'GST (' + Math.round((exp.gstRate || 0.18) * 100) + '%)' : 'GST (Optional)') + '</div><div style="font-size:14px; font-weight:700;">' + fmtMoney(exp.gst || 0) + '</div></div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Total</div><div style="font-size:16px; font-weight:900; color:var(--primary);">' + fmtMoney(exp.total) + '</div></div>' +
      '</div>' +
      '<div><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Receipt</div>' +
      (exp.receiptAttached ? '<span class="badge badge-success">Attached' + (exp.receiptName ? ' — ' + exp.receiptName : '') + '</span>' : '<span class="badge badge-neutral">Not Attached</span>') +
      '</div>' +
      (exp.notes ? '<div style="grid-column:1/-1;"><div style="font-size:11px; font-weight:700; color:var(--text-3); text-transform:uppercase; margin-bottom:4px;">Notes</div><div style="font-size:13px; color:var(--text-2);">' + exp.notes + '</div></div>' : '') +
      '</div>';

    window.VerdeModal.confirm({
      title: 'Expense Details',
      body: body,
      confirmText: 'Close',
      confirmClass: 'btn-ghost',
      cancelText: 'Close',
      onConfirm: function () { }
    });
  };

  /* ── UPLOAD RECEIPT ── */
  window.uploadExpenseReceipt = function (id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var menu = document.getElementById('exp-menu-' + id);
    if (menu) menu.style.display = 'none';

    var exp = financeExpenses.find(function (e) { return e.id === id; });
    if (!exp) return;

    var body =
      '<div>' +
      '<p style="font-size:13px; color:var(--text-2); margin-bottom:16px;">Upload a receipt for <strong>' + exp.expenseId + ' — ' + exp.title + '</strong></p>' +
      '<label style="font-size:12px; font-weight:700; color:var(--text-3); display:block; margin-bottom:6px;">Select File (PDF, JPG, PNG)</label>' +
      '<input id="exp-upload-file" type="file" accept=".pdf,.jpg,.jpeg,.png" class="modal-table-input" style="padding:6px 12px;" />' +
      (exp.receiptAttached && exp.receiptName ? '<div style="font-size:11px; color:var(--text-3); margin-top:8px;">Currently: ' + exp.receiptName + '</div>' : '') +
      '</div>';

    window.VerdeModal.confirm({
      title: 'Upload Receipt',
      body: body,
      confirmText: 'Save Receipt',
      confirmClass: 'btn-primary',
      onConfirm: function () {
        var fileEl = document.getElementById('exp-upload-file');
        if (!fileEl || !fileEl.files || !fileEl.files[0]) {
          window.VerdeToast.error('Please select a file to upload.');
          return;
        }
        exp.receiptAttached = true;
        exp.receiptName = fileEl.files[0].name;
        saveExpenses();
        window.renderExpensesTable();
        window.VerdeToast.success('Receipt "' + exp.receiptName + '" attached to ' + exp.expenseId + '.');
      }
    });
  };

  /* ── UPDATE STATUS ── */
  window.updateExpenseStatus = function (id, status) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_edit')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var menu = document.getElementById('exp-menu-' + id);
    if (menu) menu.style.display = 'none';

    var exp = financeExpenses.find(function (e) { return e.id === id; });
    if (!exp) return;

    exp.status = status;
    saveExpenses();
    window.renderExpensesKPI();
    window.renderExpensesTable();
    window.refreshDashboardKPIs && window.refreshDashboardKPIs();
    window.VerdeToast.success(exp.expenseId + ' marked as ' + status + '.');
  };

  /* ── DELETE EXPENSE ── */
  window.deleteExpense = function (id) {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('finance_delete')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var menu = document.getElementById('exp-menu-' + id);
    if (menu) menu.style.display = 'none';

    var exp = financeExpenses.find(function (e) { return e.id === id || e.expenseId === id; });
    if (!exp) return;
    var targetId = exp.id || id;

    window.VerdeModal.delete('Delete Expense', 'Are you sure you want to permanently delete <strong>' + (exp.expenseId || targetId) + ' — ' + (exp.title || 'Expense') + '</strong>? This action cannot be undone.', function () {
      financeExpenses = financeExpenses.filter(function (e) { return e.id !== targetId && e.expenseId !== targetId; });
      saveExpenses();
      if (typeof window.verdeDeleteRecord === 'function') {
        window.verdeDeleteRecord('finance_expenses', targetId, EXP_STORAGE_KEY);
      } else {
        if (window.verdeFirestore) {
          window.verdeFirestore.collection('finance_expenses').doc(targetId).delete().catch(function (e) { console.warn(e); });
        }
        if (window.verdeSupabase) {
          window.verdeSupabase.from('finance_expenses').delete().eq('id', targetId);
        }
      }
      window.renderExpensesKPI();
      window.renderExpensesTable();
      window.refreshDashboardKPIs && window.refreshDashboardKPIs();
      window.VerdeToast.success('Expense ' + (exp.expenseId || targetId) + ' deleted.');
    });
  };

  /* ── REALTIME SYNC LISTENER ── */
  window.addEventListener('verde:expenses-updated', function (ev) {
    if (ev && ev.detail && Array.isArray(ev.detail)) {
      financeExpenses = ev.detail;
    } else {
      loadExpenses();
    }
    window.renderExpensesKPI && window.renderExpensesKPI();
    window.renderExpensesTable && window.renderExpensesTable();
    window.refreshDashboardKPIs && window.refreshDashboardKPIs();
  });

  /* ── INIT ── */
  loadExpenses();
  console.log('Expense module initialized.');

})();

/* ==========================================================================
   VERDE OS — FINANCIAL REPORTS & ANALYTICS MODULE
   ========================================================================== */
(function () {
  'use strict';

  /* ── Helpers ── */
  function fmtMoney(n) { return '\u20b9' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function fmtDate(d) {
    if (!d) return '\u2014';
    return new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: '2-digit' });
  }

  /* ── Read all data from localStorage ── */
  function loadAll() {
    var invoices = [], expenses = [], payments = [];
    try { invoices = JSON.parse(localStorage.getItem('verde_finance_invoices') || '[]'); } catch (e) { }
    try { expenses = JSON.parse(localStorage.getItem('verde_finance_expenses') || '[]'); } catch (e) { }
    try { payments = JSON.parse(localStorage.getItem('verde_finance_payments') || '[]'); } catch (e) { }
    if (!payments || payments.length === 0) {
      try { payments = JSON.parse(localStorage.getItem('verde_finance_payments_backup') || '[]'); } catch (e) { }
    }
    return { invoices: invoices, expenses: expenses, payments: payments };
  }

  /* ── Build unified transaction rows ── */
  function buildRows(data, filters) {
    var rows = [];
    var fromTs = filters.from ? new Date(filters.from).getTime() : null;
    var toTs = filters.to ? new Date(filters.to + 'T23:59:59').getTime() : null;
    function inRange(ds) {
      if (!ds) return true;
      var t = new Date(ds).getTime();
      if (fromTs && t < fromTs) return false;
      if (toTs && t > toTs) return false;
      return true;
    }
    var tf = filters.type || '', isf = filters.invStatus || '', psf = filters.payStatus || '';

    if (!tf || tf === 'Invoice') {
      data.invoices.forEach(function (inv) {
        if (!inRange(inv.issueDate)) return;
        if (isf && inv.status !== isf) return;
        rows.push({ date: inv.issueDate, type: 'Invoice', ref: inv.invoiceNumber, party: inv.clientName || '\u2014', amount: Number(inv.total) || 0, status: inv.status });
      });
    }
    if (!tf || tf === 'Expense') {
      data.expenses.forEach(function (exp) {
        if (!inRange(exp.date)) return;
        rows.push({ date: exp.date, type: 'Expense', ref: exp.expenseId, party: exp.vendor || '\u2014', amount: Number(exp.total != null ? exp.total : exp.amount) || 0, status: exp.status });
      });
    }
    if (!tf || tf === 'Payment') {
      data.payments.forEach(function (pay) {
        if (!inRange(pay.date)) return;
        if (psf && pay.status !== psf) return;
        rows.push({ date: pay.date, type: 'Payment (' + (pay.type || 'Invoice') + ')', ref: pay.paymentId, party: pay.clientVendor || '\u2014', amount: Number(pay.amount) || 0, status: pay.status });
      });
    }
    rows.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    return rows;
  }

  /* ── Badges ── */
  function statusColor(s) {
    var m = { 'Paid': 'var(--success)', 'Completed': 'var(--success)', 'Approved': 'var(--info)', 'Sent': 'var(--info)', 'Refunded': 'var(--info)', 'Pending': 'var(--warning)', 'Failed': 'var(--danger)', 'Rejected': 'var(--danger)', 'Overdue': 'var(--danger)', 'Draft': 'var(--text-3)', 'Partially Paid': 'var(--warning)' };
    return m[s] || 'var(--text-3)';
  }
  function sBadge(s) { var c = statusColor(s); return '<span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:4px;background:color-mix(in srgb,' + c + ' 15%,transparent);color:' + c + ';">' + s + '</span>'; }
  function tBadge(t) { var b = t.replace(/ \(.+\)/, ''); var c = b === 'Invoice' ? 'var(--primary)' : b === 'Expense' ? 'var(--danger)' : 'var(--text-2)'; return '<span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:4px;background:color-mix(in srgb,' + c + ' 15%,transparent);color:' + c + ';">' + t + '</span>'; }

  /* ── Chart registry ── */
  var _charts = {};
  function destroyChart(k) { if (_charts[k]) { _charts[k].destroy(); _charts[k] = null; } }

  /* ── Monthly buckets (last 6 months) ── */
  function last6() {
    var labels = [], keys = [], now = new Date();
    for (var i = 5; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
      labels.push(d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }));
    }
    return { labels: labels, keys: keys };
  }
  function sumByMonth(items, df, af, keys) {
    var s = {}; keys.forEach(function (k) { s[k] = 0; });
    items.forEach(function (it) {
      var k = (it[df] || '').substring(0, 7);
      if (s.hasOwnProperty(k)) {
        var val = Number(it[af] != null ? it[af] : (it.amount != null ? it.amount : 0)) || 0;
        s[k] += val;
      }
    });
    return keys.map(function (k) { return s[k]; });
  }

  /* ── Render all charts ── */
  function renderCharts(data) {
    var Ch = window.Chart; if (!Ch) return;
    var st = getComputedStyle(document.documentElement);
    var tc = (st.getPropertyValue('--text-2') || '').trim() || '#888';
    var gc = (st.getPropertyValue('--border') || '').trim() || '#ddd';
    var scaleOpts = { x: { ticks: { color: tc, font: { size: 11 } }, grid: { color: gc } }, y: { ticks: { color: tc, font: { size: 11 }, callback: function (v) { return '\u20b9' + Number(v).toLocaleString('en-IN'); } }, grid: { color: gc } } };
    var legOpts = { labels: { color: tc, font: { size: 11, weight: '600' } } };
    var b = last6();

    // Bar: Revenue vs Expenses
    destroyChart('re');
    var countedPaidInvoices = new Set();
    var revItems = [];
    data.invoices.forEach(function (i) {
      if (i.status === 'Paid') {
        revItems.push({ date: i.issueDate, total: Number(i.total) || 0 });
        if (i.invoiceNumber) countedPaidInvoices.add(i.invoiceNumber);
        if (i.id) countedPaidInvoices.add(i.id);
      }
    });
    data.payments.forEach(function (p) {
      if (p.status === 'Completed' || p.status === 'Paid') {
        if (p.type === 'Income' || (p.type === 'Invoice' && p.refNumber && !countedPaidInvoices.has(p.refNumber))) {
          revItems.push({ date: p.date, total: Number(p.amount) || 0 });
        }
      }
    });

    var nonRejExp = data.expenses.filter(function (e) { return e.status !== 'Rejected'; }).map(function (e) {
      return { date: e.date, total: Number(e.total != null ? e.total : e.amount) || 0 };
    });

    var rv = sumByMonth(revItems, 'date', 'total', b.keys);
    var ev = sumByMonth(nonRejExp, 'date', 'total', b.keys);
    var c1 = document.getElementById('rpt-chart-rev-exp');
    if (c1) _charts['re'] = new Ch(c1, {
      type: 'bar', data: {
        labels: b.labels, datasets: [
          { label: 'Revenue', data: rv, backgroundColor: 'rgba(34,197,94,0.75)', borderColor: '#22c55e', borderWidth: 1, borderRadius: 4 },
          { label: 'Expenses', data: ev, backgroundColor: 'rgba(239,68,68,0.75)', borderColor: '#ef4444', borderWidth: 1, borderRadius: 4 }
        ]
      }, options: { responsive: true, maintainAspectRatio: true, plugins: { legend: legOpts }, scales: scaleOpts }
    });

    // Line: Monthly Profit
    destroyChart('pr');
    var pv = rv.map(function (r, i) { return r - ev[i]; });
    var c2 = document.getElementById('rpt-chart-profit');
    if (c2) _charts['pr'] = new Ch(c2, {
      type: 'line', data: {
        labels: b.labels, datasets: [{
          label: 'Net Profit', data: pv, borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.15)',
          borderWidth: 2, fill: true, tension: 0.4, pointBackgroundColor: '#6366f1', pointRadius: 4
        }]
      }, options: { responsive: true, maintainAspectRatio: true, plugins: { legend: legOpts }, scales: scaleOpts }
    });

    // Doughnut: Invoice Status
    destroyChart('is');
    var isl = ['Draft', 'Sent', 'Paid', 'Overdue', 'Partially Paid'];
    var isd = isl.map(function (s) { return data.invoices.filter(function (i) { return i.status === s; }).length; });
    var c3 = document.getElementById('rpt-chart-inv-status');
    if (c3) _charts['is'] = new Ch(c3, {
      type: 'doughnut', data: { labels: isl, datasets: [{ data: isd, backgroundColor: ['#94a3b8', '#6366f1', '#22c55e', '#ef4444', '#f59e0b'], borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { position: 'right', labels: { color: tc, font: { size: 11, weight: '600' }, padding: 12 } } } }
    });

    // Doughnut: Payment Status
    destroyChart('ps');
    var psl = ['Pending', 'Completed', 'Failed', 'Refunded'];
    var psd = psl.map(function (s) { return data.payments.filter(function (p) { return p.status === s; }).length; });
    var c4 = document.getElementById('rpt-chart-pay-status');
    if (c4) _charts['ps'] = new Ch(c4, {
      type: 'doughnut', data: { labels: psl, datasets: [{ data: psd, backgroundColor: ['#f59e0b', '#22c55e', '#ef4444', '#6366f1'], borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { position: 'right', labels: { color: tc, font: { size: 11, weight: '600' }, padding: 12 } } } }
    });
  }

  /* ── Render KPIs ── */
  function renderKPIs(data) {
    var rev = 0, exp = 0, cin = 0, cout = 0;
    var countedPaidInvoices = new Set();
    data.invoices.forEach(function (i) {
      if (i.status === 'Paid') {
        rev += (Number(i.total) || 0);
        if (i.invoiceNumber) countedPaidInvoices.add(i.invoiceNumber);
        if (i.id) countedPaidInvoices.add(i.id);
      }
    });
    data.expenses.forEach(function (e) {
      if (e.status !== 'Rejected') {
        exp += (Number(e.total != null ? e.total : e.amount) || 0);
      }
    });
    data.payments.forEach(function (p) {
      var amt = Number(p.amount) || 0;
      if (p.status === 'Completed' || p.status === 'Paid') {
        if (p.type === 'Income') {
          rev += amt;
          cin += amt;
        } else if (p.type === 'Invoice') {
          if (p.refNumber && !countedPaidInvoices.has(p.refNumber)) rev += amt;
          cin += amt;
        } else {
          cout += amt;
        }
      }
    });
    var profit = rev - exp, cash = cin - cout;
    var e1 = document.getElementById('rpt-kpi-revenue');
    var e2 = document.getElementById('rpt-kpi-expenses');
    var e3 = document.getElementById('rpt-kpi-profit');
    var e4 = document.getElementById('rpt-kpi-cash');
    if (e1) e1.textContent = fmtMoney(rev);
    if (e2) e2.textContent = fmtMoney(exp);
    if (e3) {
      e3.textContent = fmtMoney(profit);
      e3.style.color = profit >= 0 ? 'var(--success)' : 'var(--danger)';
    }
    if (e4) e4.textContent = fmtMoney(cash);
  }

  /* ── Render Table ── */
  function renderTable(rows) {
    var tbody = document.getElementById('rpt-table-body');
    var cnt = document.getElementById('rpt-record-count');
    if (cnt) cnt.textContent = rows.length + ' record' + (rows.length !== 1 ? 's' : '');
    if (!tbody) return;
    if (rows.length === 0) { tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:48px 24px;color:var(--text-3);font-weight:600;">No records match the selected filters.</td></tr>'; return; }
    var html = '';
    rows.forEach(function (r) {
      html += '<tr>' +
        '<td style="white-space:nowrap;">' + fmtDate(r.date) + '</td>' +
        '<td>' + tBadge(r.type) + '</td>' +
        '<td style="font-weight:700;">' + r.ref + '</td>' +
        '<td style="color:var(--text-2);">' + r.party + '</td>' +
        '<td style="font-weight:800;">' + fmtMoney(r.amount) + '</td>' +
        '<td>' + sBadge(r.status) + '</td>' +
        '</tr>';
    });
    tbody.innerHTML = html;
  }

  /* ── Read Filters ── */
  function getFilters() {
    return {
      from: (document.getElementById('rpt-from') || {}).value || '', to: (document.getElementById('rpt-to') || {}).value || '',
      invStatus: (document.getElementById('rpt-inv-status') || {}).value || '', payStatus: (document.getElementById('rpt-pay-status') || {}).value || '',
      type: (document.getElementById('rpt-type') || {}).value || ''
    };
  }

  /* ── APPLY FILTERS ── */
  window.applyReportFilters = function () {
    var data = loadAll();
    var rows = buildRows(data, getFilters());
    renderKPIs(data);
    renderTable(rows);
    renderCharts(data);
  };

  /* ── CLEAR FILTERS ── */
  window.clearReportFilters = function () {
    ['rpt-from', 'rpt-to', 'rpt-inv-status', 'rpt-pay-status', 'rpt-type'].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ''; });
    window.applyReportFilters();
  };

  /* ── EXPORT MODAL ── */
  window.openDashboardExportModal = function () {
    var body = '<div style="display:flex; flex-direction:column; gap:16px;">' +
      '<div style="color:var(--text-2); font-size:14px;">Select a format to export your financial report:</div>' +
      '<div style="display:flex; gap:12px; justify-content:center;">' +
      '<button class="btn btn-primary" onclick="window.exportReportPDF(); document.querySelector(\'.modal-close-btn\').click();" style="flex:1;">&#x2193; PDF</button>' +
      '<button class="btn btn-ghost" onclick="window.exportReportExcel(); document.querySelector(\'.modal-close-btn\').click();" style="flex:1; border:1px solid var(--border);">&#x2193; Excel</button>' +
      '<button class="btn btn-ghost" onclick="window.exportReportCSV(); document.querySelector(\'.modal-close-btn\').click();" style="flex:1; border:1px solid var(--border);">&#x2193; CSV</button>' +
      '</div>' +
      '</div>';

    window.VerdeModal.confirm({
      title: 'Export Financial Report',
      body: body,
      confirmText: 'Done',
      cancelText: 'Cancel',
      onConfirm: function () { }
    });
  };

  /* ── EXPORT CSV ── */
  window.exportReportCSV = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('reports_export')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var rows = buildRows(loadAll(), getFilters());
    var lines = ['Date,Type,Reference,Client/Vendor,Amount,Status'];
    rows.forEach(function (r) { lines.push([r.date, '"' + r.type + '"', r.ref, '"' + (r.party || '').replace(/"/g, '""') + '"', r.amount, r.status].join(',')); });
    var blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'verde_report_' + new Date().toISOString().split('T')[0] + '.csv'; a.click(); URL.revokeObjectURL(a.href);
    window.VerdeToast && window.VerdeToast.success('CSV exported successfully.');
  };

  /* ── EXPORT EXCEL (TSV) ── */
  window.exportReportExcel = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('reports_export')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var rows = buildRows(loadAll(), getFilters());
    var lines = ['Date\tType\tReference\tClient/Vendor\tAmount (INR)\tStatus'];
    rows.forEach(function (r) { lines.push([r.date, r.type, r.ref, r.party, r.amount, r.status].join('\t')); });
    var blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'application/vnd.ms-excel;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'verde_report_' + new Date().toISOString().split('T')[0] + '.xls'; a.click(); URL.revokeObjectURL(a.href);
    window.VerdeToast && window.VerdeToast.success('Excel exported successfully.');
  };

  /* ── EXPORT PDF (print popup) ── */
  window.exportReportPDF = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('reports_export')) { if (window.VerdeToast) window.VerdeToast.error('Access Denied'); return; }
    var rows = buildRows(loadAll(), getFilters());
    var trs = rows.map(function (r) {
      return '<tr style="border-bottom:1px solid #eee;"><td style="padding:6px 8px;">' + fmtDate(r.date) + '</td><td style="padding:6px 8px;">' + r.type + '</td><td style="padding:6px 8px;font-weight:700;">' + r.ref + '</td><td style="padding:6px 8px;">' + r.party + '</td><td style="padding:6px 8px;font-weight:800;text-align:right;">' + fmtMoney(r.amount) + '</td><td style="padding:6px 8px;">' + r.status + '</td></tr>';
    }).join('');
    var win = window.open('', '_blank');
    win.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Verde Labs \u2014 Financial Report</title><style>body{font-family:sans-serif;font-size:12px;color:#1e293b;padding:32px;}h1{font-size:20px;margin-bottom:4px;}p{color:#64748b;font-size:12px;margin-bottom:24px;}table{width:100%;border-collapse:collapse;}thead th{background:#f1f5f9;padding:8px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.5px;}tr:nth-child(even){background:#f8fafc;}@media print{button{display:none!important;}}</style></head><body><div style="display:flex;justify-content:space-between;align-items:flex-start;"><div><h1>Verde Labs \u2014 Financial Report</h1><p>Generated: ' + new Date().toLocaleString('en-IN') + '&nbsp;|&nbsp;' + rows.length + ' records</p></div><button onclick="window.print()" style="padding:8px 16px;background:#6366f1;color:#fff;border:none;border-radius:6px;font-size:13px;cursor:pointer;">Print / Save PDF</button></div><table><thead><tr><th>Date</th><th>Type</th><th>Reference</th><th>Client / Vendor</th><th style="text-align:right;">Amount</th><th>Status</th></tr></thead><tbody>' + trs + '</tbody></table></body></html>');
    win.document.close();
  };

  /* ── REALTIME SYNC LISTENER ── */
  window.addEventListener('verde:finance-updated', function () {
    if (typeof window.refreshDashboardKPIs === 'function') {
      window.refreshDashboardKPIs();
    }
    if (typeof window.applyReportFilters === 'function') {
      window.applyReportFilters();
    }
  });

  console.log('Reports module initialized.');

  /* ── AUTO-RESTORE ACTIVE TAB ON REFRESH ── */
  try {
    var params = new URLSearchParams(window.location.search);
    var savedTab = params.get('tab') || (window.location.hash ? window.location.hash.replace('#', '') : null) || sessionStorage.getItem('verde_finance_active_tab');
    if (savedTab && savedTab !== 'dashboard') {
      setTimeout(function () {
        if (typeof window.switchFinanceTab === 'function') {
          window.switchFinanceTab(savedTab);
        }
      }, 40);
    }
  } catch (e) { }

})();