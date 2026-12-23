/* ==========================================================================
   VERDE OS — CRM & SALES WORKSPACE CONTROLLER
   ========================================================================== */

(function () {
  'use strict';

  var currentLeads = [];
  var currentClients = [];
  var currentPartners = [];
  var currentMeetings = [];
  var currentProposals = [];
  var currentProjects = [];
  var currentEmployees = [];

  function parseAmount(val) {
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    if (!val) return 0;
    var clean = String(val).replace(/[^0-9.-]+/g, '');
    var num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  }

  function checkCrmWritePermission(action) {
    action = action || 'crm_create';
    // 1. Primary Check: Modern fine-grained VERDE_PERMISSIONS (set by Workspace permissions)
    if (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.can === 'function') {
      return (
        window.VERDE_PERMISSIONS.can(action) ||
        window.VERDE_PERMISSIONS.can('crm_create') ||
        window.VERDE_PERMISSIONS.can('crm_edit') ||
        window.VERDE_PERMISSIONS.can('crm_write') ||
        window.VERDE_PERMISSIONS.can('workspace_write')
      );
    }
    // 2. Secondary/Fallback Check: Legacy VerdePermissions role-based check
    if (window.VerdePermissions && typeof window.VerdePermissions.hasPermission === 'function') {
      return window.VerdePermissions.hasPermission('crm.write') || window.VerdePermissions.hasPermission('crm_create');
    }
    return true;
  }

  function initCRM() {
    if (!window.VerdeServices || !window.VerdeServices.Crm) return;

    // Custom select interaction handler
    window.selectCustomOption = function (optionEl, labelText) {
      var container = optionEl.closest('.verde-custom-select');
      if (!container) return;

      // Update selected class
      var options = container.querySelectorAll('.verde-select-option');
      options.forEach(function (o) { o.classList.remove('selected'); });
      optionEl.classList.add('selected');

      // Update label
      var labelEl = container.querySelector('.verde-select-value');
      if (labelEl) labelEl.textContent = labelText;

      // Update hidden input and trigger change
      var hiddenInput = container.querySelector('input[type="hidden"]');
      if (hiddenInput) {
        hiddenInput.value = optionEl.getAttribute('data-value');
        hiddenInput.dispatchEvent(new Event('change'));
      }

      // Close dropdown
      container.classList.remove('open');
    };

    // Close custom dropdowns on outside click
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.verde-custom-select')) {
        document.querySelectorAll('.verde-custom-select').forEach(function (el) {
          el.classList.remove('open');
        });
      }
    });

    // Initial fetch
    var promises = [
      window.VerdeServices.Crm.getLeads(),
      window.VerdeServices.Crm.getClients(),
      window.VerdeServices.Crm.getPartners ? window.VerdeServices.Crm.getPartners() : Promise.resolve([]),
      window.VerdeServices.Meetings ? window.VerdeServices.Meetings.getMeetings() : Promise.resolve([]),
      window.VerdeServices.Crm.getProposals ? window.VerdeServices.Crm.getProposals() : Promise.resolve([])
    ];
    if (window.VerdeServices.Projects) promises.push(window.VerdeServices.Projects.getProjects());
    else promises.push(Promise.resolve([]));
    if (window.VerdeServices.Identity) promises.push(window.VerdeServices.Identity.resolveUsers());
    else promises.push(Promise.resolve([]));

    Promise.all(promises).then(function (results) {
      currentLeads = results[0] || [];
      currentClients = results[1] || [];
      currentPartners = results[2] || [];
      currentMeetings = results[3] || [];
      currentProposals = results[4] || [];
      currentProjects = results[5] || [];
      currentEmployees = results[6] || [];

      renderKPIs();
      renderKanban();
      renderClients(currentProjects);
      renderPartners();
      renderMeetingsTab();
      renderProposalsTab();
      renderActivityFeed();
      setupSearch();

      // Lightweight fresh pull from Supabase on module open (throttled to 10s) so PJAX navigation always reflects DB updates
      var nowSyncMs = Date.now();
      if (window.verdeSupabase && (!window._lastCrmCloudSyncMs || (nowSyncMs - window._lastCrmCloudSyncMs) > 10000)) {
        window._lastCrmCloudSyncMs = nowSyncMs;
        window.verdeSupabase.from('crm_leads').select('*').then(function (res) {
          if (!res || res.error || !Array.isArray(res.data)) return;
          var delIds = [];
          try { delIds = JSON.parse(localStorage.getItem('verde_deleted_ids') || '[]'); } catch (e) { }
          if (!Array.isArray(delIds)) delIds = [];
          var fresh = res.data.filter(function (r) {
            return r && r.id && !r.isDeleted && delIds.indexOf(r.id) === -1 && delIds.indexOf(String(r.id)) === -1;
          });
          if (JSON.stringify(fresh) !== JSON.stringify(currentLeads)) {
            currentLeads = fresh;
            try {
              localStorage.setItem('verde_os_crm_leads', JSON.stringify(fresh));
              if (window._verdeMemoryStorage) window._verdeMemoryStorage['verde_os_crm_leads'] = JSON.stringify(fresh);
            } catch (e) { }
            renderKPIs();
            renderKanban();
            renderActivityFeed();
          }
        }).catch(function () { });
      }
    });
  }

  function setupSearch() {
    var globalSearch = document.getElementById('crm-global-search');
    if (globalSearch) {
      globalSearch.addEventListener('input', function (e) {
        var query = e.target.value.toLowerCase().trim();
        document.querySelectorAll('.crm-kanban-card').forEach(function (card) {
          card.style.display = card.textContent.toLowerCase().includes(query) ? 'block' : 'none';
        });
        document.querySelectorAll('#clients-table-body tr').forEach(function (row) {
          row.style.display = row.textContent.toLowerCase().includes(query) ? 'table-row' : 'none';
        });
        document.querySelectorAll('#partners-table-body tr').forEach(function (row) {
          row.style.display = row.textContent.toLowerCase().includes(query) ? 'table-row' : 'none';
        });
      });
    }

    var clientSearch = document.getElementById('crm-client-search');
    if (clientSearch) {
      clientSearch.addEventListener('input', function (e) {
        var query = e.target.value.toLowerCase().trim();
        document.querySelectorAll('#clients-table-body tr').forEach(function (row) {
          row.style.display = row.textContent.toLowerCase().includes(query) ? 'table-row' : 'none';
        });
      });
    }

    var partnerSearch = document.getElementById('crm-partner-search');
    if (partnerSearch) {
      partnerSearch.addEventListener('input', function (e) {
        var query = e.target.value.toLowerCase().trim();
        document.querySelectorAll('#partners-table-body tr').forEach(function (row) {
          row.style.display = row.textContent.toLowerCase().includes(query) ? 'table-row' : 'none';
        });
      });
    }

    var meetingsSearch = document.getElementById('crm-meetings-search');
    if (meetingsSearch) {
      meetingsSearch.addEventListener('input', function (e) {
        var query = e.target.value.toLowerCase().trim();
        document.querySelectorAll('#crm-all-meetings-body tr').forEach(function (row) {
          row.style.display = row.textContent.toLowerCase().includes(query) ? 'table-row' : 'none';
        });
      });
    }

    var meetingsFilter = document.getElementById('crm-meetings-filter');
    if (meetingsFilter) {
      meetingsFilter.addEventListener('change', function () {
        renderMeetingsTab();
      });
    }

    var proposalsSearch = document.getElementById('crm-proposals-search');
    if (proposalsSearch) {
      proposalsSearch.addEventListener('input', function (e) {
        var query = e.target.value.toLowerCase().trim();
        document.querySelectorAll('#crm-all-proposals-body tr').forEach(function (row) {
          row.style.display = row.textContent.toLowerCase().includes(query) ? 'table-row' : 'none';
        });
      });
    }

    var proposalsFilter = document.getElementById('crm-proposals-filter');
    if (proposalsFilter) {
      proposalsFilter.addEventListener('change', function () {
        renderProposalsTab();
      });
    }

    var clientStatusFilter = document.getElementById('crm-client-status-filter');
    if (clientStatusFilter) {
      clientStatusFilter.addEventListener('change', function () {
        initCRM();
      });
    }

    var partnerStatusFilter = document.getElementById('crm-partner-status-filter');
    if (partnerStatusFilter) {
      partnerStatusFilter.addEventListener('change', function () {
        renderPartners();
      });
    }

    var leadStatusFilter = document.getElementById('crm-lead-status-filter');
    if (leadStatusFilter) {
      leadStatusFilter.addEventListener('change', function () {
        initCRM();
      });
    }
  }

  function renderKPIs() {
    var pipelineStages = ['New Lead', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Completed', 'Lost'];
    var visiblePipelineLeads = currentLeads.filter(function (l) {
      return l && !l.isDeleted && l.lifecycle !== 'Deleted' && l.lifecycle !== 'Archived' && pipelineStages.indexOf(l.status) !== -1;
    });
    var activeLeadStages = ['New Lead', 'Qualified', 'Proposal Sent', 'Negotiation'];
    var totalLeads = visiblePipelineLeads.filter(function (l) {
      return activeLeadStages.indexOf(l.status) !== -1;
    }).length;
    var activeClients = currentClients.filter(function (c) { return !c.isDeleted && (c.status === 'Active' || (!c.status && c.status !== 'Archived' && c.status !== 'Deleted')) && c.status !== 'Deleted' && c.status !== 'Archived'; }).length;
    var dealsInProgress = visiblePipelineLeads.filter(function (l) { return l.status !== 'Won' && l.status !== 'Completed' && l.status !== 'Lost'; }).length;
    var pipelineValue = visiblePipelineLeads.filter(function (l) { return l.status !== 'Lost' && l.status !== 'Completed'; }).reduce(function (sum, l) { return sum + parseAmount(l.value); }, 0);

    // Leads Lost
    var leadsLost = visiblePipelineLeads.filter(function (l) {
      return l.status === 'Lost' || l.lifecycle === 'Lost';
    }).length;

    // Current Income calculation (Active/Won deals only; exclude Inactive/Finished clients and Completed/Lost deals)
    var leadsById = {};
    currentLeads.forEach(function (l) {
      if (l && l.id) leadsById[l.id] = l;
    });

    var wonDealsValue = 0;
    var clientRevenue = 0;
    var countedLeadIds = new Set();

    currentClients.forEach(function (c) {
      if (!c) return;
      var cStatus = (c.status || '').toLowerCase();
      if (c.isDeleted || cStatus === 'deleted' || cStatus === 'archived' || cStatus === 'inactive' || cStatus === 'finished') return;
      var linkedLead = c.leadId ? leadsById[c.leadId] : null;
      if (linkedLead && (linkedLead.isDeleted || linkedLead.status === 'Lost' || linkedLead.status === 'Completed' || linkedLead.lifecycle === 'Lost' || linkedLead.lifecycle === 'Deleted' || linkedLead.lifecycle === 'Archived')) {
        return;
      }
      clientRevenue += parseAmount(c.revenue || 0);
      if (c.leadId) countedLeadIds.add(c.leadId);
    });

    currentLeads.forEach(function (l) {
      if (l.isDeleted || l.lifecycle === 'Deleted' || l.lifecycle === 'Archived') return;
      if (l.status === 'Won') {
        if (!countedLeadIds.has(l.id) && !l.clientId) {
          wonDealsValue += parseAmount(l.value);
        }
      }
    });

    var financeIncome = 0;
    try {
      var rawInv = localStorage.getItem('verde_finance_invoices');
      if (rawInv) {
        JSON.parse(rawInv).forEach(function (inv) {
          if (inv.status === 'Paid' || inv.status === 'Completed') {
            financeIncome += parseAmount(inv.total || inv.amount || 0);
          }
        });
      }
    } catch (e) { }

    try {
      var rawTx = localStorage.getItem('verde_os_finance_transactions');
      if (rawTx) {
        JSON.parse(rawTx).forEach(function (t) {
          if (!t.isDeleted && t.type === 'Income' && (t.status === 'Completed' || t.status === 'Paid')) {
            financeIncome += parseAmount(t.amount || 0);
          }
        });
      }
    } catch (e) { }

    var currentIncome = Math.max(clientRevenue + wonDealsValue, financeIncome);

    function formatCurrency(val) {
      var num = parseAmount(val);
      if (num >= 10000000) {
        var cr = (num / 10000000).toFixed(1).replace(/\.0$/, '');
        return '₹' + cr + 'Cr';
      } else if (num >= 100000) {
        var l = (num / 100000).toFixed(1).replace(/\.0$/, '');
        return '₹' + l + 'L';
      } else if (num >= 1000) {
        var k = (num / 1000).toFixed(num % 1000 === 0 ? 0 : 1).replace(/\.0$/, '');
        return '₹' + k + 'k';
      } else if (num > 0) {
        return '₹' + Math.round(num);
      } else {
        return '₹0';
      }
    }

    var todayStr = new Date().toISOString().split('T')[0];
    var meetingsTodayCount = 0;

    // Count from global meetings
    currentMeetings.forEach(function (m) {
      if (m.date === todayStr && m.status !== 'Cancelled') meetingsTodayCount++;
    });

    // Also count any lead-specific meetings for today that might not be in global
    currentLeads.forEach(function (l) {
      (l.meetings || []).forEach(function (m) {
        if (m.date === todayStr && m.status !== 'Cancelled' && !currentMeetings.some(function (gm) { return gm.id === m.id; })) {
          meetingsTodayCount++;
        }
      });
    });

    // Also count any partner-specific meetings for today
    currentPartners.forEach(function (p) {
      (p.meetings || []).forEach(function (m) {
        if (m.date === todayStr && m.status !== 'Cancelled' && !currentMeetings.some(function (gm) { return gm.id === m.id; })) {
          meetingsTodayCount++;
        }
      });
    });

    // Direct element ID updates
    var elTotalLeads = document.getElementById('crm-kpi-total-leads');
    var elActiveClients = document.getElementById('crm-kpi-active-clients');
    var elDealsProgress = document.getElementById('crm-kpi-deals-progress');
    var elPipelineValue = document.getElementById('crm-kpi-pipeline-value');
    var elCurrentIncome = document.getElementById('crm-kpi-current-income');
    var elLeadsLost = document.getElementById('crm-kpi-leads-lost');
    var elMeetingsToday = document.getElementById('crm-kpi-meetings-today');

    if (elTotalLeads) elTotalLeads.textContent = totalLeads;
    if (elActiveClients) elActiveClients.textContent = activeClients;
    if (elDealsProgress) elDealsProgress.textContent = dealsInProgress;
    if (elPipelineValue) {
      elPipelineValue.textContent = formatCurrency(pipelineValue);
      elPipelineValue.title = '₹' + Math.round(pipelineValue).toLocaleString('en-IN');
    }
    if (elCurrentIncome) {
      elCurrentIncome.textContent = formatCurrency(currentIncome);
      elCurrentIncome.title = '₹' + Math.round(currentIncome).toLocaleString('en-IN');
    }
    if (elLeadsLost) elLeadsLost.textContent = leadsLost;
    if (elMeetingsToday) elMeetingsToday.textContent = meetingsTodayCount;

    // QuerySelector fallback for compatibility
    var kpiCards = document.querySelectorAll('.crm-kpi-value');
    if (kpiCards.length >= 7) {
      kpiCards[0].textContent = totalLeads;
      kpiCards[1].textContent = activeClients;
      kpiCards[2].textContent = dealsInProgress;
      kpiCards[3].textContent = formatCurrency(pipelineValue);
      kpiCards[3].title = '₹' + Math.round(pipelineValue).toLocaleString('en-IN');
      kpiCards[4].textContent = formatCurrency(currentIncome);
      kpiCards[4].title = '₹' + Math.round(currentIncome).toLocaleString('en-IN');
      kpiCards[5].textContent = leadsLost;
      kpiCards[6].textContent = meetingsTodayCount;
    } else if (kpiCards.length >= 5) {
      kpiCards[0].textContent = totalLeads;
      kpiCards[1].textContent = activeClients;
      kpiCards[2].textContent = dealsInProgress;
      kpiCards[3].textContent = formatCurrency(pipelineValue);
      kpiCards[4].textContent = meetingsTodayCount;
    }
  }

  function renderKanban() {
    var stages = ['New Lead', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Completed', 'Archived', 'Lost'];

    var leadStatusFilter = document.getElementById('crm-lead-status-filter');
    var filterValue = leadStatusFilter ? leadStatusFilter.value : 'active';

    stages.forEach(function (stage) {
      var container = document.getElementById('kanban-' + stage);
      var countBadge = document.getElementById('count-' + stage.toLowerCase().replace(/ /g, '-'));
      if (!container) return;

      var leadsInStage = currentLeads.filter(function (l) {
        if (l.lifecycle === 'Deleted') return false;
        var isArchived = l.lifecycle === 'Archived' || l.status === 'Archived';
        if (stage === 'Archived') return isArchived;
        if (filterValue === 'archived') return l.status === stage && isArchived;
        if (filterValue === 'completed') return stage === 'Completed' && l.status === 'Completed' && !isArchived;
        return l.status === stage && !isArchived;
      });
      if (countBadge) countBadge.textContent = leadsInStage.length;

      container.innerHTML = '';

      // Setup drop zone
      container.ondragover = function (e) { e.preventDefault(); container.style.background = 'var(--bg-1)'; };
      container.ondragleave = function (e) { e.preventDefault(); container.style.background = 'transparent'; };
      container.ondrop = function (e) {
        e.preventDefault();
        container.style.background = 'transparent';
        var leadId = e.dataTransfer.getData('text/plain');
        if (leadId) updateLeadStatus(leadId, stage);
      };

      if (leadsInStage.length === 0) {
        if (stage === 'Lost') {
          container.innerHTML = '<div style="text-align:center; padding:32px 0; color:var(--text-3); font-size:12px; font-weight:600;">No deals lost recently</div>';
        } else if (stage === 'Completed') {
          container.innerHTML = '<div style="text-align:center; padding:32px 0; color:var(--text-3); font-size:12px; font-weight:600;">No completed projects yet</div>';
        } else if (stage === 'Archived') {
          container.innerHTML = '<div style="text-align:center; padding:32px 0; color:var(--text-3); font-size:12px; font-weight:600;">No archived deals</div>';
        }
        return;
      }

      leadsInStage.forEach(function (l) {
        var numVal = parseAmount(l.value);
        var valStr = numVal >= 100000 ? ('₹' + (numVal / 100000).toFixed(1) + 'L') : ('₹' + Math.round(numVal).toLocaleString('en-IN'));
        var initials = l.assignedTo ? l.assignedTo.substring(0, 2).toUpperCase() : 'UN';

        var card = document.createElement('div');
        card.className = 'crm-kanban-card';
        card.draggable = true;
        card.ondragstart = function (e) { e.dataTransfer.setData('text/plain', l.id); };
        card.onclick = function (e) {
          var tag = e.target.tagName.toLowerCase();
          if (tag !== 'span' && tag !== 'button') {
            window.showLeadDetails(l.id);
          }
        };

        var valStyle = '';
        if (stage === 'Won') valStyle = 'color:var(--success); background:var(--success-10);';
        else if (stage === 'Completed') valStyle = 'color:#0284c7; background:rgba(2, 132, 199, 0.12);';

        var contactSnippet = (l.contactPerson && l.contactPerson !== l.name) ? ' • ' + l.contactPerson : '';
        var quickActionHtml = '';
        if (stage === 'Won') {
          quickActionHtml =
            '<div style="display:flex; align-items:center; gap:8px;">' +
              (!l.clientId ? '<span style="color:var(--success); cursor:pointer; text-decoration:underline; font-size:11px; font-weight:600;" onclick="event.stopPropagation(); window.convertLead(\'' + l.id + '\')">Convert Client</span>' : '') +
              '<button type="button" style="background:rgba(2,132,199,0.10); color:#0284c7; border:1px solid rgba(2,132,199,0.28); border-radius:6px; padding:3px 8px; font-size:11px; font-weight:700; cursor:pointer;" onclick="event.stopPropagation(); window.markLeadCompleted(\'' + l.id + '\')">✓ Mark Completed</button>' +
            '</div>';
        }

        card.innerHTML =
          '<div class="crm-kcard-header">' +
          '<div>' +
          '<div class="crm-kcard-client">' + (l.name || 'Untitled') + '</div>' +
          '<div class="crm-kcard-company">' + (l.company || 'Unknown') + contactSnippet + '</div>' +
          '</div>' +
          '<div class="crm-kcard-value" style="' + valStyle + '">' + valStr + '</div>' +
          '</div>' +
          '<div class="crm-kcard-meta">' +
          '<div style="display:flex; align-items:center; gap:6px;">' +
          '<div class="crm-avatar">' + initials + '</div> ' + (l.assignedTo || 'Unassigned') +
          '</div>' +
          quickActionHtml +
          '</div>';

        container.appendChild(card);
      });
    });
  }

  function syncLinkedClientForStage(lead, newStatus) {
    if (!lead || !lead.clientId || !window.VerdeServices || !window.VerdeServices.Crm || !window.VerdeServices.Crm.updateClient) {
      return Promise.resolve();
    }
    if (newStatus === 'Completed') {
      var hasOtherActiveWon = currentLeads.some(function (other) {
        return other && other.id !== lead.id && other.clientId === lead.clientId && !other.isDeleted && other.status === 'Won';
      });
      if (!hasOtherActiveWon) {
        return window.VerdeServices.Crm.updateClient(lead.clientId, { status: 'Finished' });
      }
    } else if (newStatus === 'Won' && lead.status === 'Completed') {
      return window.VerdeServices.Crm.updateClient(lead.clientId, { status: 'Active' });
    }
    return Promise.resolve();
  }

  function updateLeadStatus(leadId, newStatus) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied: You do not have permission to update leads.');
      return;
    }
    var lead = currentLeads.find(function (l) { return l.id === leadId; });
    if (!lead || lead.status === newStatus) return;

    var prevStatus = lead.status;
    var payload = { status: newStatus };
    if (newStatus === 'Completed') payload.completedAt = new Date().toISOString();
    if (newStatus === 'Archived') {
      payload.lifecycle = 'Archived';
    } else if (lead.lifecycle === 'Archived') {
      payload.lifecycle = 'Active';
    }

    window.VerdeServices.Crm.updateLead(leadId, payload).then(function (updated) {
      if (window.VerdeToast) window.VerdeToast.success('Lead moved to ' + newStatus);
      return syncLinkedClientForStage(Object.assign({}, lead, { status: prevStatus }), newStatus).then(function () {
        if (newStatus === 'Won' && updated && !updated.clientId) {
          if (window.VerdeModal) window.VerdeModal.confirm({
            title: 'Lead Won!',
            message: 'Would you like to convert ' + updated.name + ' into a Client?',
            confirmText: 'Convert',
            onConfirm: function () { window.convertLead(leadId); }
          });
        }
        initCRM();
        if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
      });
    });
  }

  window.markLeadCompleted = function (leadId) {
    updateLeadStatus(leadId, 'Completed');
  };

  window.convertLead = function (leadId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied: You do not have permission to convert leads.');
      return;
    }
    window.VerdeServices.Crm.convertLead(leadId).then(function (res) {
      initCRM();
      if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
    });
  };

  function getClientStatusBadge(status) {
    var s = status || 'Active';
    var norm = s.toLowerCase();
    if (norm === 'active') {
      return '<span class="badge" style="background:rgba(34,197,94,0.15); color:#16a34a; font-weight:700; border:1px solid rgba(34,197,94,0.3); padding:3px 10px; border-radius:12px; font-size:12px;">Active</span>';
    } else if (norm === 'inactive') {
      return '<span class="badge" style="background:rgba(234,179,8,0.15); color:#ca8a04; font-weight:700; border:1px solid rgba(234,179,8,0.3); padding:3px 10px; border-radius:12px; font-size:12px;">Inactive</span>';
    } else if (norm === 'finished') {
      return '<span class="badge" style="background:rgba(59,130,246,0.15); color:#2563eb; font-weight:700; border:1px solid rgba(59,130,246,0.3); padding:3px 10px; border-radius:12px; font-size:12px;">Finished</span>';
    } else if (norm === 'archived') {
      return '<span class="badge" style="background:rgba(148,163,184,0.2); color:#64748b; font-weight:700; border:1px solid rgba(148,163,184,0.3); padding:3px 10px; border-radius:12px; font-size:12px;">Archived</span>';
    }
    return '<span class="badge badge-neutral">' + s + '</span>';
  }

  function renderClients(allProjects) {
    var tbody = document.getElementById('clients-table-body');
    if (!tbody) return;

    allProjects = allProjects || [];
    tbody.innerHTML = '';

    var statusFilter = document.getElementById('crm-client-status-filter');
    var filterValue = (statusFilter ? statusFilter.value : 'active').toLowerCase();

    var filteredClients = currentClients.filter(function (c) {
      if (c.status === 'Deleted') return false;
      var cStatus = (c.status || 'Active').toLowerCase();

      if (filterValue === 'all') return true;
      if (filterValue === 'active') return cStatus === 'active';
      if (filterValue === 'inactive') return cStatus === 'inactive';
      if (filterValue === 'finished') return cStatus === 'finished';
      if (filterValue === 'archived') return cStatus === 'archived';

      return true;
    });

    if (filteredClients.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--text-3);">No clients found for this view.</td></tr>';
      return;
    }

    filteredClients.forEach(function (c) {
      var lastActivityDate = 'No activity';
      if (c.activities && c.activities.length > 0) {
        var sorted = c.activities.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
        lastActivityDate = new Date(sorted[0].date).toLocaleDateString();
      }

      var cProjects = allProjects.filter(function (p) { return p.clientId === c.id || p.client === c.company || p.client === c.contactPerson; });
      var activeProjectsCount = cProjects.filter(function (p) { return p.status !== 'Completed' && p.status !== 'Archived'; }).length;
      var projText = activeProjectsCount > 0 ? activeProjectsCount + ' Active' : '0 Active';

      var actionButtons = '';
      if (c.status === 'Archived') {
        actionButtons = '<button class="btn btn-sm btn-ghost" onclick="window.restoreClient(\'' + c.id + '\')" style="color:var(--success);">Restore</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.deleteClient(\'' + c.id + '\')" style="color:var(--danger);">Delete</button>';
      } else {
        actionButtons = '<button class="btn btn-sm btn-ghost" onclick="window.showClientDetails(\'' + c.id + '\')">View</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.editClient(\'' + c.id + '\')" style="color:var(--primary);">Edit</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.archiveClient(\'' + c.id + '\')" style="color:var(--warning);">Archive</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.deleteClient(\'' + c.id + '\')" style="color:var(--danger);">Delete</button>';
      }

      var html = '<tr style="border-bottom:1px solid var(--border-subtle);">' +
        '<td><div style="font-weight:700; color:var(--text-1);">' + (c.contactPerson || 'Unknown') + '</div><div class="td-sub">' + (c.email || 'No email') + '<br/>' + (c.phone || '') + '</div></td>' +
        '<td><div style="font-weight:600; color:var(--text-2);">' + (c.company || 'Unknown') + '</div><div class="td-sub">' + (c.industry || 'No industry') + '</div></td>' +
        '<td><div style="font-weight:600; color:var(--text-2);">₹' + parseAmount(c.revenue || 0).toLocaleString('en-IN') + '</div><div class="td-sub">' + projText + ' Projects</div></td>' +
        '<td>' + getClientStatusBadge(c.status) + '</td>' +
        '<td><div style="font-size:13px; color:var(--text-2);">' + lastActivityDate + '</div></td>' +
        '<td><div style="font-size:13px; color:var(--text-2);">' + (window.VERDE_SESSION ? window.VERDE_SESSION.getUser().name : 'Unassigned') + '</div></td>' +
        '<td style="text-align:right;">' +
        '<div style="display:flex; gap:8px; justify-content:flex-end;">' + actionButtons + '</div>' +
        '</td>' +
        '</tr>';
      tbody.innerHTML += html;
    });
  }

  function renderPartners() {
    var tbody = document.getElementById('partners-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    var statusFilter = document.getElementById('crm-partner-status-filter');
    var filterValue = statusFilter ? statusFilter.value : 'active';

    var filteredPartners = currentPartners.filter(function (p) {
      if (p.status === 'Deleted') return false;
      if (filterValue === 'archived') return p.status === 'Archived';
      return p.status !== 'Archived';
    });

    if (filteredPartners.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--text-3);">No partners found for this view.</td></tr>';
      return;
    }

    filteredPartners.forEach(function (p) {
      var lastActivityDate = 'No activity';
      if (p.activities && p.activities.length > 0) {
        var sorted = p.activities.slice().sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
        lastActivityDate = new Date(sorted[0].date).toLocaleDateString();
      }

      var mtgCount = (p.meetings && p.meetings.length) || 0;
      var externalMtgs = currentMeetings.filter(function (m) {
        return m.partnerId === p.id || (m.targetType === 'partner' && m.client === (p.company || p.contactPerson));
      });
      var totalMeetings = Math.max(mtgCount, externalMtgs.length);
      var meetingBadgeText = totalMeetings > 0 ? totalMeetings + ' Scheduled' : '0 Scheduled';

      var badgeClass = p.status === 'Archived' ? 'badge-neutral' : 'badge-success';

      var actionButtons = '';
      if (p.status === 'Archived') {
        actionButtons = '<button class="btn btn-sm btn-ghost" onclick="window.restorePartner(\'' + p.id + '\')" style="color:var(--success);">Restore</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.deletePartner(\'' + p.id + '\')" style="color:var(--danger);">Delete</button>';
      } else {
        actionButtons = '<button class="btn btn-sm btn-ghost" onclick="window.showPartnerDetails(\'' + p.id + '\')">View</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.showScheduleMeetingModal(null, null, \'' + p.id + '\')" style="color:var(--primary); font-weight:600;">+ Meeting</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.editPartner(\'' + p.id + '\')" style="color:var(--primary);">Edit</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.archivePartner(\'' + p.id + '\')" style="color:var(--warning);">Archive</button>' +
          '<button class="btn btn-sm btn-ghost" onclick="window.deletePartner(\'' + p.id + '\')" style="color:var(--danger);">Delete</button>';
      }

      var html = '<tr style="border-bottom:1px solid var(--border-subtle);">' +
        '<td><div style="font-weight:700; color:var(--text-1);">' + (p.contactPerson || 'Unknown') + '</div><div class="td-sub">' + (p.email || 'No email') + '<br/>' + (p.phone || '') + '</div></td>' +
        '<td><div style="font-weight:600; color:var(--text-2);">' + (p.company || 'Unknown') + '</div><div class="td-sub">' + (p.type || 'Strategic Partner') + '</div></td>' +
        '<td><div style="display:flex; align-items:center; gap:8px;"><span class="badge badge-neutral" style="font-size:11px;">' + meetingBadgeText + '</span> <button class="btn btn-sm btn-ghost" style="font-size:11px; color:var(--primary); padding:2px 6px;" onclick="window.showScheduleMeetingModal(null, null, \'' + p.id + '\')">+ Schedule</button></div></td>' +
        '<td><span class="badge ' + badgeClass + '">' + (p.status || 'Active') + '</span></td>' +
        '<td><div style="font-size:13px; color:var(--text-2);">' + lastActivityDate + '</div></td>' +
        '<td style="text-align:right;">' +
        '<div style="display:flex; gap:6px; justify-content:flex-end;">' + actionButtons + '</div>' +
        '</td>' +
        '</tr>';
      tbody.innerHTML += html;
    });
  }

  function renderMeetingsTab() {
    // 1. Overview table on Leads tab
    var todayTbody = document.getElementById('crm-today-meetings-body');
    var allTbody = document.getElementById('crm-all-meetings-body');

    var todayStr = new Date().toISOString().split('T')[0];

    // Aggregate all meetings
    var combinedMeetings = [];
    currentMeetings.forEach(function (m) {
      if (!m.isDeleted) combinedMeetings.push(m);
    });

    currentLeads.forEach(function (l) {
      (l.meetings || []).forEach(function (m) {
        if (!combinedMeetings.some(function (cm) { return cm.id === m.id; })) {
          combinedMeetings.push({
            id: m.id,
            title: m.notes || m.purpose || ('Sync with ' + (l.company || l.name)),
            purpose: m.notes || m.purpose || 'Lead Consultation',
            client: l.company || l.name,
            date: m.date,
            time: m.time,
            duration: m.duration || '30 min',
            owner: m.owner || l.assignedTo || 'Shahim',
            status: m.status || 'Scheduled',
            leadId: l.id
          });
        }
      });
    });

    currentPartners.forEach(function (p) {
      (p.meetings || []).forEach(function (m) {
        if (!combinedMeetings.some(function (cm) { return cm.id === m.id; })) {
          combinedMeetings.push({
            id: m.id,
            title: m.title || m.notes || m.purpose || ('Sync with ' + (p.company || p.contactPerson)),
            purpose: m.purpose || m.notes || 'Partner Sync',
            client: p.company || p.contactPerson,
            isPartner: true,
            partnerId: p.id,
            date: m.date,
            time: m.time,
            duration: m.duration || '30 min',
            owner: m.owner || 'Shahim',
            status: m.status || 'Scheduled'
          });
        }
      });
    });

    combinedMeetings.forEach(function (m) {
      if (m.partnerId || m.targetType === 'partner' || currentPartners.some(function (p) { return p.id === m.partnerId || (p.company && p.company === m.client); })) {
        m.isPartner = true;
      }
    });

    combinedMeetings.sort(function (a, b) {
      var dateA = new Date((a.date || todayStr) + 'T' + (a.time ? a.time.replace(/ AM| PM/, '') : '00:00'));
      var dateB = new Date((b.date || todayStr) + 'T' + (b.time ? b.time.replace(/ AM| PM/, '') : '00:00'));
      return dateA - dateB;
    });

    if (todayTbody) {
      todayTbody.innerHTML = '';
      var todayMtgs = combinedMeetings.filter(function (m) { return m.date === todayStr; });
      if (todayMtgs.length === 0) {
        todayTbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:16px; color:var(--text-3); font-size:12px;">No meetings scheduled for today.</td></tr>';
      } else {
        todayMtgs.forEach(function (m) {
          var badgeClass = m.status === 'Completed' ? 'badge-success' : (m.status === 'Cancelled' ? 'badge-neutral' : 'badge-warning');
          var partnerTag = m.isPartner ? '<span class="badge" style="background:rgba(99,102,241,0.15); color:var(--primary); font-size:10px; font-weight:700; padding:1px 5px; margin-right:4px;">Partner</span>' : '';
          var html = '<tr>' +
            '<td><div style="font-weight:700; color:var(--text-1);">' + (m.title || m.purpose || 'Meeting') + '</div><div class="td-sub">' + partnerTag + (m.client || 'Internal') + '</div></td>' +
            '<td><div style="font-size:13px; font-weight:600; color:var(--text-1);">' + (m.time || '10:00 AM') + '</div><div class="td-sub">' + (m.duration || '30 min') + '</div></td>' +
            '<td><div style="font-size:13px; color:var(--text-2);">' + (m.owner || 'Shahim') + '</div></td>' +
            '<td style="text-align:right;"><span class="badge ' + badgeClass + '">' + (m.status || 'Scheduled') + '</span></td>' +
            '</tr>';
          todayTbody.innerHTML += html;
        });
      }
    }

    if (allTbody) {
      allTbody.innerHTML = '';
      var filterEl = document.getElementById('crm-meetings-filter');
      var filterVal = filterEl ? filterEl.value : 'all';

      var filtered = combinedMeetings.filter(function (m) {
        if (filterVal === 'today') return m.date === todayStr;
        if (filterVal === 'upcoming') return m.date >= todayStr && m.status !== 'Completed' && m.status !== 'Cancelled';
        if (filterVal === 'completed') return m.status === 'Completed';
        if (filterVal === 'partners') return m.isPartner === true;
        return true;
      });

      if (filtered.length === 0) {
        allTbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--text-3);">No meetings match this filter.</td></tr>';
      } else {
        filtered.forEach(function (m) {
          var badgeClass = m.status === 'Completed' ? 'badge-success' : (m.status === 'Cancelled' ? 'badge-neutral' : 'badge-warning');
          var dateFormatted = m.date ? new Date(m.date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : 'Today';
          var partnerTag = m.isPartner ? '<span class="badge" style="background:rgba(99,102,241,0.15); color:var(--primary); font-size:10px; font-weight:700; padding:1px 5px; margin-right:4px;">Partner</span>' : '';

          var actionBtns = '';
          if (m.status !== 'Completed' && m.status !== 'Cancelled') {
            actionBtns += '<button class="btn btn-ghost btn-sm" style="color:var(--success);" onclick="window.completeMeeting(\'' + m.id + '\')">Complete</button>';
            actionBtns += '<button class="btn btn-ghost btn-sm" style="color:var(--warning);" onclick="window.cancelMeeting(\'' + m.id + '\')">Cancel</button>';
          }
          actionBtns += '<button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="window.deleteMeetingAction(\'' + m.id + '\')">Delete</button>';

          var html = '<tr>' +
            '<td><div style="font-weight:700; color:var(--text-1);">' + (m.title || m.purpose || 'Meeting') + '</div><div class="td-sub">' + (m.notes || 'No agenda specified') + '</div></td>' +
            '<td><div style="font-weight:600; color:var(--text-1);">' + partnerTag + (m.client || 'Internal') + '</div></td>' +
            '<td><div style="font-size:13px; font-weight:600; color:var(--text-1);">' + dateFormatted + '</div><div class="td-sub">' + (m.time || '10:00 AM') + '</div></td>' +
            '<td><div style="font-size:13px; color:var(--text-2);">' + (m.duration || '30 min') + '</div></td>' +
            '<td><div style="font-size:13px; color:var(--text-2);">' + (m.owner || 'Shahim') + '</div></td>' +
            '<td><span class="badge ' + badgeClass + '">' + (m.status || 'Scheduled') + '</span></td>' +
            '<td style="text-align:right;"><div style="display:flex; gap:6px; justify-content:flex-end;">' + actionBtns + '</div></td>' +
            '</tr>';
          allTbody.innerHTML += html;
        });
      }
    }
  }

  window.completeMeeting = function (id) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeServices.Meetings) {
      window.VerdeServices.Meetings.updateMeeting(id, { status: 'Completed' }).then(function () {
        if (window.VerdeToast) window.VerdeToast.success('Meeting marked as Completed');
        initCRM();
        if (window.syncMeetings) window.syncMeetings();
      });
    }
  };

  window.cancelMeeting = function (id) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeServices.Meetings) {
      window.VerdeServices.Meetings.updateMeeting(id, { status: 'Cancelled' }).then(function () {
        if (window.VerdeToast) window.VerdeToast.success('Meeting cancelled');
        initCRM();
        if (window.syncMeetings) window.syncMeetings();
      });
    }
  };

  window.deleteMeetingAction = function (id) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeServices.Meetings) {
      window.VerdeServices.Meetings.deleteMeeting(id).then(function () {
        if (window.VerdeToast) window.VerdeToast.success('Meeting deleted');
        initCRM();
        if (window.syncMeetings) window.syncMeetings();
      });
    }
  };

  function renderProposalsTab() {
    var tbody = document.getElementById('crm-all-proposals-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    var filterEl = document.getElementById('crm-proposals-filter');
    var filterVal = filterEl ? filterEl.value : 'all';

    // Aggregate from proposals storage and lead proposals
    var combinedProposals = [];
    currentProposals.forEach(function (p) {
      if (!p.isDeleted) combinedProposals.push(p);
    });

    currentLeads.forEach(function (l) {
      (l.proposals || []).forEach(function (p) {
        if (!combinedProposals.some(function (cp) { return cp.id === p.id; })) {
          combinedProposals.push({
            id: p.id,
            title: p.title || ('Proposal for ' + (l.company || l.name)),
            client: l.company || l.name,
            value: parseFloat(p.value || 0),
            validUntil: p.validUntil || '',
            assignedTo: l.assignedTo || 'Shahim',
            status: p.status || 'Sent',
            notes: p.notes || '',
            leadId: l.id
          });
        }
      });
    });

    var filtered = combinedProposals.filter(function (p) {
      if (filterVal !== 'all' && p.status !== filterVal) return false;
      return true;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--text-3);">No proposals found.</td></tr>';
      return;
    }

    filtered.forEach(function (p) {
      var badgeClass = p.status === 'Accepted' ? 'badge-success' : (p.status === 'Sent' ? 'badge-warning' : (p.status === 'Under Review' ? 'badge-primary' : 'badge-neutral'));
      var validUntilFormatted = p.validUntil ? new Date(p.validUntil).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '30 Days';

      var actionBtns = '';
      if (p.status !== 'Accepted') {
        actionBtns += '<button class="btn btn-ghost btn-sm" style="color:var(--success);" onclick="window.acceptProposalAction(\'' + p.id + '\')">Accept</button>';
      }
      actionBtns += '<button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="window.deleteProposalAction(\'' + p.id + '\')">Delete</button>';

      var html = '<tr>' +
        '<td><div style="font-weight:700; color:var(--text-1);">' + (p.title || 'Proposal') + '</div><div class="td-sub">' + (p.notes || 'Commercial Proposal') + '</div></td>' +
        '<td><div style="font-weight:600; color:var(--text-1);">' + (p.client || 'Unknown') + '</div></td>' +
        '<td><div style="font-weight:700; color:var(--text-1);">₹' + (parseFloat(p.value || 0)).toLocaleString('en-IN') + '</div></td>' +
        '<td><div style="font-size:13px; color:var(--text-2);">' + validUntilFormatted + '</div></td>' +
        '<td><div style="font-size:13px; color:var(--text-2);">' + (p.assignedTo || 'Shahim') + '</div></td>' +
        '<td><span class="badge ' + badgeClass + '">' + (p.status || 'Sent') + '</span></td>' +
        '<td style="text-align:right;"><div style="display:flex; gap:6px; justify-content:flex-end;">' + actionBtns + '</div></td>' +
        '</tr>';
      tbody.innerHTML += html;
    });
  }

  window.acceptProposalAction = function (id) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeServices.Crm && window.VerdeServices.Crm.updateProposal) {
      window.VerdeServices.Crm.updateProposal(id, { status: 'Accepted' }).then(function () {
        if (window.VerdeToast) window.VerdeToast.success('Proposal marked as Accepted');
        initCRM();
        if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
      });
    }
  };

  window.deleteProposalAction = function (id) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeServices.Crm && window.VerdeServices.Crm.deleteProposal) {
      window.VerdeServices.Crm.deleteProposal(id).then(function () {
        if (window.VerdeToast) window.VerdeToast.success('Proposal deleted');
        initCRM();
      });
    }
  };

  function renderActivityFeed() {
    var feedList = document.getElementById('crm-activity-feed-list');
    var fullFeed = document.getElementById('crm-full-activity-feed');

    var allActivities = [];
    currentLeads.forEach(function (l) {
      (l.activities || []).forEach(function (a) {
        allActivities.push({
          action: a.action || 'Lead Event',
          details: (a.details || '') + ' (' + (l.company || l.name) + ')',
          date: a.date || new Date().toISOString(),
          user: a.user || 'System'
        });
      });
    });
    currentClients.forEach(function (c) {
      (c.activities || []).forEach(function (a) {
        allActivities.push({
          action: a.action || 'Client Event',
          details: (a.details || '') + ' (' + (c.company || c.contactPerson) + ')',
          date: a.date || new Date().toISOString(),
          user: a.user || 'System'
        });
      });
    });

    allActivities.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });

    if (feedList) {
      feedList.innerHTML = '';
      if (allActivities.length === 0) {
        feedList.innerHTML = '<div style="padding:16px; text-align:center; color:var(--text-3); font-size:12px;">No activity logged yet.</div>';
      } else {
        allActivities.slice(0, 8).forEach(function (a) {
          var dateStr = new Date(a.date).toLocaleDateString([], { month: 'short', day: 'numeric' });
          var html = '<div class="crm-activity-item">' +
            '<div class="crm-activity-content">' +
            '<div class="crm-activity-icon" style="color:var(--primary);">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
            '<circle cx="12" cy="12" r="10"></circle>' +
            '</svg>' +
            '</div>' +
            '<div class="crm-activity-text"><strong>' + a.action + '</strong>: ' + a.details + '</div>' +
            '</div>' +
            '<div class="crm-activity-time">' + dateStr + '</div>' +
            '</div>';
          feedList.innerHTML += html;
        });
      }
    }

    if (fullFeed) {
      fullFeed.innerHTML = '';
      if (allActivities.length === 0) {
        fullFeed.innerHTML = '<div style="padding:24px; text-align:center; color:var(--text-3);">No CRM activity records available.</div>';
      } else {
        allActivities.forEach(function (a) {
          var dateStr = new Date(a.date).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
          var html = '<div class="crm-activity-item" style="border-bottom:1px solid var(--border-subtle); padding:12px 0;">' +
            '<div class="crm-activity-content">' +
            '<div class="crm-activity-icon" style="color:var(--primary);">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
            '<circle cx="12" cy="12" r="10"></circle>' +
            '</svg>' +
            '</div>' +
            '<div>' +
            '<div class="crm-activity-text"><strong>' + a.action + '</strong>: ' + a.details + '</div>' +
            '<div style="font-size:11px; color:var(--text-3); margin-top:2px;">Logged by ' + (a.user || 'System') + '</div>' +
            '</div>' +
            '</div>' +
            '<div class="crm-activity-time">' + dateStr + '</div>' +
            '</div>';
          fullFeed.innerHTML += html;
        });
      }
    }
  }

  // ==========================================
  // 1. SCHEDULE MEETING MODAL
  // ==========================================
  window.showScheduleMeetingModal = function (prefillLeadId, prefillClientId, prefillPartnerId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied: You do not have access to schedule meetings.');
      return;
    }

    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';

    var clientOptionsHtml = '<option value="">-- Select Client, Partner or Lead --</option>';

    currentLeads.forEach(function (l) {
      if (l.lifecycle !== 'Deleted') {
        var isSel = (prefillLeadId && prefillLeadId === l.id) ? 'selected' : '';
        clientOptionsHtml += '<option value="lead:' + l.id + '" ' + isSel + '>[Lead] ' + (l.company ? l.company + ' (' + l.name + ')' : l.name) + '</option>';
      }
    });

    currentClients.forEach(function (c) {
      if (c.status !== 'Deleted') {
        var isSel = (prefillClientId && prefillClientId === c.id) ? 'selected' : '';
        clientOptionsHtml += '<option value="client:' + c.id + '" ' + isSel + '>[Client] ' + (c.company ? c.company + ' (' + c.contactPerson + ')' : c.contactPerson) + '</option>';
      }
    });

    currentPartners.forEach(function (p) {
      if (p.status !== 'Deleted') {
        var isSel = (prefillPartnerId && prefillPartnerId === p.id) ? 'selected' : '';
        clientOptionsHtml += '<option value="partner:' + p.id + '" ' + isSel + '>[Partner] ' + (p.company ? p.company + ' (' + p.contactPerson + ')' : p.contactPerson) + '</option>';
      }
    });

    var teamOptionsHtml = '';
    var currentUser = window.VERDE_SESSION ? window.VERDE_SESSION.getUser().name : 'Shahim';
    var teamList = currentEmployees || [];
    teamList.forEach(function (t) {
      var isSel = (t.name === currentUser) ? 'selected' : '';
      teamOptionsHtml += '<option value="' + t.name + '" ' + isSel + '>' + (t.displayName || t.name) + '</option>';
    });

    var todayStr = new Date().toISOString().split('T')[0];

    var formHtml =
      '<div class="modal-content" style="max-width:600px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
      '<h3 style="font-size:18px; font-weight:800; color:var(--text-1); margin:0;">Schedule Meeting</h3>' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
      '</div>' +

      '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">' +

      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Meeting Title / Purpose *</label>' +
      '<input type="text" id="meeting-title" class="form-input" placeholder="e.g. Discovery Call & Scope Review" />' +
      '<div id="err-meeting-title" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Meeting Title is required.</div>' +
      '</div>' +

      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Client, Partner or Lead *</label>' +
      '<select id="meeting-target" class="form-input">' + clientOptionsHtml + '</select>' +
      '<div id="err-meeting-target" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Please select a client, partner, or lead.</div>' +
      '</div>' +

      '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Date *</label>' +
      '<input type="date" id="meeting-date" class="form-input" value="' + todayStr + '" />' +
      '<div id="err-meeting-date" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Date is required.</div>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Time *</label>' +
      '<input type="time" id="meeting-time" class="form-input" value="10:00" />' +
      '<div id="err-meeting-time" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Time is required.</div>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Duration</label>' +
      '<select id="meeting-duration" class="form-input">' +
      '<option value="15 min">15 min</option>' +
      '<option value="30 min" selected>30 min</option>' +
      '<option value="45 min">45 min</option>' +
      '<option value="1 hour">1 hour</option>' +
      '<option value="1.5 hours">1.5 hours</option>' +
      '</select>' +
      '</div>' +
      '</div>' +

      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Host / Owner</label>' +
      '<select id="meeting-owner" class="form-input">' + teamOptionsHtml + '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Status</label>' +
      '<select id="meeting-status" class="form-input">' +
      '<option value="Scheduled" selected>Scheduled</option>' +
      '<option value="Completed">Completed</option>' +
      '<option value="Cancelled">Cancelled</option>' +
      '</select>' +
      '</div>' +
      '</div>' +

      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Agenda & Notes</label>' +
      '<textarea id="meeting-notes" class="form-input" placeholder="Outline key topics to discuss..." style="min-height:80px; resize:vertical;"></textarea>' +
      '</div>' +

      '</div>' +

      '<div style="display:flex; justify-content:flex-end; gap:12px;">' +
      '<button class="modal-cancel-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Cancel</button>' +
      '<button id="btn-save-meeting-action" class="btn btn-sm btn-primary">Schedule Meeting</button>' +
      '</div>' +
      '</div>';

    overlay.innerHTML = formHtml;
    document.body.appendChild(overlay);

    function closeModal() {
      overlay.classList.remove('active');
      setTimeout(function () {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 200);
    }

    overlay.querySelector('.modal-close-btn').addEventListener('click', closeModal);
    overlay.querySelector('.modal-cancel-btn').addEventListener('click', closeModal);

    overlay.querySelector('#btn-save-meeting-action').addEventListener('click', function () {
      var title = document.getElementById('meeting-title').value.trim();
      var targetVal = document.getElementById('meeting-target').value;
      var date = document.getElementById('meeting-date').value;
      var time = document.getElementById('meeting-time').value;
      var duration = document.getElementById('meeting-duration').value;
      var owner = document.getElementById('meeting-owner').value;
      var status = document.getElementById('meeting-status').value;
      var notes = document.getElementById('meeting-notes').value.trim();

      var isValid = true;
      if (!title) { document.getElementById('err-meeting-title').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-meeting-title').style.display = 'none'; }

      if (!targetVal) { document.getElementById('err-meeting-target').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-meeting-target').style.display = 'none'; }

      if (!date) { document.getElementById('err-meeting-date').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-meeting-date').style.display = 'none'; }

      if (!time) { document.getElementById('err-meeting-time').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-meeting-time').style.display = 'none'; }

      if (!isValid) return;

      var targetType = targetVal.split(':')[0];
      var targetId = targetVal.split(':')[1];
      var clientName = 'Internal';
      var leadObj = null;
      var clientObj = null;
      var partnerObj = null;

      if (targetType === 'lead') {
        leadObj = currentLeads.find(function (l) { return l.id === targetId; });
        if (leadObj) clientName = leadObj.company || leadObj.name;
      } else if (targetType === 'client') {
        clientObj = currentClients.find(function (c) { return c.id === targetId; });
        if (clientObj) clientName = clientObj.company || clientObj.contactPerson;
      } else if (targetType === 'partner') {
        partnerObj = currentPartners.find(function (p) { return p.id === targetId; });
        if (partnerObj) clientName = partnerObj.company || partnerObj.contactPerson;
      }

      var meetingData = {
        title: title,
        purpose: title,
        client: clientName,
        date: date,
        time: time,
        duration: duration,
        owner: owner,
        status: status,
        notes: notes,
        targetType: targetType,
        isPartner: targetType === 'partner',
        leadId: targetType === 'lead' ? targetId : null,
        clientId: targetType === 'client' ? targetId : null,
        partnerId: targetType === 'partner' ? targetId : null
      };

      window.VerdeServices.Meetings.createMeeting(meetingData).then(function (newMeeting) {
        // Also associate with lead history
        if (leadObj) {
          var meetings = leadObj.meetings || [];
          meetings.push(newMeeting);
          var activities = leadObj.activities || [];
          activities.unshift({
            id: 'ACT-' + Date.now(),
            action: 'Meeting Scheduled',
            details: title + ' with ' + clientName + ' on ' + date + ' at ' + time,
            user: owner,
            date: new Date().toISOString()
          });
          window.VerdeServices.Crm.updateLead(leadObj.id, { meetings: meetings, activities: activities });
        } else if (clientObj) {
          var cMeetings = clientObj.meetings || [];
          cMeetings.push(newMeeting);
          var cActivities = clientObj.activities || [];
          cActivities.unshift({
            id: 'ACT-' + Date.now(),
            action: 'Meeting Scheduled',
            details: title + ' on ' + date + ' at ' + time,
            user: owner,
            date: new Date().toISOString()
          });
          window.VerdeServices.Crm.updateClient(clientObj.id, { meetings: cMeetings, activities: cActivities });
        } else if (partnerObj) {
          var pMeetings = partnerObj.meetings || [];
          pMeetings.push(newMeeting);
          var pActivities = partnerObj.activities || [];
          pActivities.unshift({
            id: 'ACT-' + Date.now(),
            action: 'Meeting Scheduled',
            details: title + ' with ' + clientName + ' on ' + date + ' at ' + time,
            user: owner,
            date: new Date().toISOString()
          });
          window.VerdeServices.Crm.updatePartner(partnerObj.id, { meetings: pMeetings, activities: pActivities });
        }

        if (window.VerdeToast) window.VerdeToast.success('Meeting scheduled successfully.');
        closeModal();
        initCRM();
        if (window.syncMeetings) window.syncMeetings();
      }).catch(function (err) {
        if (window.VerdeToast) window.VerdeToast.error('Failed to schedule meeting: ' + (err.message || 'Error occurred'));
      });
    });
  };

  // ==========================================
  // 2. CREATE PROPOSAL MODAL
  // ==========================================
  window.showCreateProposalModal = function (prefillLeadId, prefillClientId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied: You do not have access to create proposals.');
      return;
    }

    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';

    var clientOptionsHtml = '<option value="">-- Select Client or Lead --</option>';
    var defaultVal = '';

    currentLeads.forEach(function (l) {
      if (l.lifecycle !== 'Deleted') {
        var isSel = (prefillLeadId && prefillLeadId === l.id) ? 'selected' : '';
        if (isSel) defaultVal = l.value || '';
        clientOptionsHtml += '<option value="lead:' + l.id + '" ' + isSel + ' data-val="' + (l.value || 0) + '">[Lead] ' + (l.company ? l.company + ' (' + l.name + ')' : l.name) + '</option>';
      }
    });

    currentClients.forEach(function (c) {
      if (c.status !== 'Deleted') {
        var isSel = (prefillClientId && prefillClientId === c.id) ? 'selected' : '';
        clientOptionsHtml += '<option value="client:' + c.id + '" ' + isSel + '>[Client] ' + (c.company ? c.company + ' (' + c.contactPerson + ')' : c.contactPerson) + '</option>';
      }
    });

    var teamOptionsHtml = '';
    var currentUser = window.VERDE_SESSION ? window.VERDE_SESSION.getUser().name : 'Shahim';
    var teamList = currentEmployees || [];
    teamList.forEach(function (t) {
      var isSel = (t.name === currentUser) ? 'selected' : '';
      teamOptionsHtml += '<option value="' + t.name + '" ' + isSel + '>' + (t.displayName || t.name) + '</option>';
    });

    var futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 30);
    var validUntilStr = futureDate.toISOString().split('T')[0];

    var formHtml =
      '<div class="modal-content" style="max-width:600px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
      '<h3 style="font-size:18px; font-weight:800; color:var(--text-1); margin:0;">Create Proposal</h3>' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
      '</div>' +

      '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">' +

      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Proposal Title *</label>' +
      '<input type="text" id="prop-title" class="form-input" placeholder="e.g. Enterprise Cloud ERP Implementation" />' +
      '<div id="err-prop-title" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Proposal Title is required.</div>' +
      '</div>' +

      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Client or Lead *</label>' +
      '<select id="prop-target" class="form-input">' + clientOptionsHtml + '</select>' +
      '<div id="err-prop-target" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Please select a client or lead.</div>' +
      '</div>' +

      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Proposal Value (₹) *</label>' +
      '<input type="number" id="prop-val" class="form-input" placeholder="e.g. 1500000" value="' + defaultVal + '" />' +
      '<div id="err-prop-val" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Valid Proposal Value is required.</div>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Valid Until</label>' +
      '<input type="date" id="prop-valid-until" class="form-input" value="' + validUntilStr + '" />' +
      '</div>' +
      '</div>' +

      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Prepared By</label>' +
      '<select id="prop-assigned" class="form-input">' + teamOptionsHtml + '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Status / Stage</label>' +
      '<select id="prop-status" class="form-input">' +
      '<option value="Sent" selected>Sent</option>' +
      '<option value="Draft">Draft</option>' +
      '<option value="Under Review">Under Review</option>' +
      '<option value="Accepted">Accepted</option>' +
      '</select>' +
      '</div>' +
      '</div>' +

      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Scope & Deliverables</label>' +
      '<textarea id="prop-notes" class="form-input" placeholder="Summarize proposal scope and deliverables..." style="min-height:80px; resize:vertical;"></textarea>' +
      '</div>' +

      '</div>' +

      '<div style="display:flex; justify-content:flex-end; gap:12px;">' +
      '<button class="modal-cancel-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Cancel</button>' +
      '<button id="btn-save-proposal-action" class="btn btn-sm btn-primary">Create Proposal</button>' +
      '</div>' +
      '</div>';

    overlay.innerHTML = formHtml;
    document.body.appendChild(overlay);

    function closeModal() {
      overlay.classList.remove('active');
      setTimeout(function () {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 200);
    }

    overlay.querySelector('.modal-close-btn').addEventListener('click', closeModal);
    overlay.querySelector('.modal-cancel-btn').addEventListener('click', closeModal);

    // Auto update value if lead changes
    var targetSelect = overlay.querySelector('#prop-target');
    targetSelect.addEventListener('change', function () {
      var opt = targetSelect.options[targetSelect.selectedIndex];
      var v = opt ? opt.getAttribute('data-val') : '';
      if (v && !document.getElementById('prop-val').value) {
        document.getElementById('prop-val').value = v;
      }
    });

    overlay.querySelector('#btn-save-proposal-action').addEventListener('click', function () {
      var title = document.getElementById('prop-title').value.trim();
      var targetVal = document.getElementById('prop-target').value;
      var val = document.getElementById('prop-val').value;
      var validUntil = document.getElementById('prop-valid-until').value;
      var assignedTo = document.getElementById('prop-assigned').value;
      var status = document.getElementById('prop-status').value;
      var notes = document.getElementById('prop-notes').value.trim();

      var isValid = true;
      if (!title) { document.getElementById('err-prop-title').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-prop-title').style.display = 'none'; }

      if (!targetVal) { document.getElementById('err-prop-target').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-prop-target').style.display = 'none'; }

      if (!val || parseFloat(val) < 0) { document.getElementById('err-prop-val').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-prop-val').style.display = 'none'; }

      if (!isValid) return;

      var targetType = targetVal.split(':')[0];
      var targetId = targetVal.split(':')[1];
      var clientName = 'Unknown';
      var leadObj = null;
      var clientObj = null;

      if (targetType === 'lead') {
        leadObj = currentLeads.find(function (l) { return l.id === targetId; });
        if (leadObj) clientName = leadObj.company || leadObj.name;
      } else if (targetType === 'client') {
        clientObj = currentClients.find(function (c) { return c.id === targetId; });
        if (clientObj) clientName = clientObj.company || clientObj.contactPerson;
      }

      var propData = {
        title: title,
        client: clientName,
        leadId: targetType === 'lead' ? targetId : null,
        clientId: targetType === 'client' ? targetId : null,
        value: parseFloat(val || 0),
        validUntil: validUntil,
        assignedTo: assignedTo,
        status: status,
        notes: notes
      };

      window.VerdeServices.Crm.createProposal(propData).then(function (newProposal) {
        // Also associate with lead history & advance stage if in New Lead or Qualified
        if (leadObj) {
          var proposals = leadObj.proposals || [];
          proposals.push(newProposal);
          var activities = leadObj.activities || [];
          activities.unshift({
            id: 'ACT-' + Date.now(),
            action: 'Proposal Created',
            details: title + ' — ₹' + (parseFloat(val || 0)).toLocaleString('en-IN') + ' (' + status + ')',
            user: assignedTo,
            date: new Date().toISOString()
          });
          var updateData = { proposals: proposals, activities: activities };
          if (leadObj.status === 'New Lead' || leadObj.status === 'Qualified') {
            updateData.status = 'Proposal Sent';
          }
          window.VerdeServices.Crm.updateLead(leadObj.id, updateData);
        } else if (clientObj) {
          var cProposals = clientObj.proposals || [];
          cProposals.push(newProposal);
          var cActivities = clientObj.activities || [];
          cActivities.unshift({
            id: 'ACT-' + Date.now(),
            action: 'Proposal Created',
            details: title + ' — ₹' + (parseFloat(val || 0)).toLocaleString('en-IN'),
            user: assignedTo,
            date: new Date().toISOString()
          });
          window.VerdeServices.Crm.updateClient(clientObj.id, { proposals: cProposals, activities: cActivities });
        }

        if (window.VerdeToast) window.VerdeToast.success('Proposal created successfully.');
        closeModal();
        initCRM();
        if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
      }).catch(function (err) {
        if (window.VerdeToast) window.VerdeToast.error('Failed to create proposal: ' + (err.message || 'Error occurred'));
      });
    });
  };

  // ==========================================
  // CREATE NEW LEAD MODAL
  // ==========================================
  window.showCreateLeadModal = function () {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';

    var teamOptionsHtml = '';
    var teamList = currentEmployees || [];
    teamList.forEach(function (t) {
      teamOptionsHtml += '<option value="' + t.name + '">' + (t.displayName || t.name) + '</option>';
    });

    var formHtml =
      '<div class="modal-content" style="max-width:600px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
      '<h3 style="font-size:18px; font-weight:800; color:var(--text-1); margin:0;">Create New Lead</h3>' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
      '</div>' +

      '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">' +

      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Lead Name / Title *</label>' +
      '<input type="text" id="new-lead-name" class="form-input" placeholder="e.g. Website Revamp" />' +
      '<div id="err-lead-name" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Lead Name is required.</div>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Company *</label>' +
      '<input type="text" id="new-lead-company" class="form-input" placeholder="Company Name" />' +
      '<div id="err-lead-company" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Company Name is required.</div>' +
      '</div>' +
      '</div>' +

      '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Contact Person *</label>' +
      '<input type="text" id="new-lead-contact" class="form-input" placeholder="John Doe" />' +
      '<div id="err-lead-contact" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Contact Person required.</div>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Email</label>' +
      '<input type="email" id="new-lead-email" class="form-input" placeholder="Email Address" />' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Phone</label>' +
      '<input type="text" id="new-lead-phone" class="form-input" placeholder="Phone Number" />' +
      '</div>' +
      '</div>' +

      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Pipeline Stage *</label>' +
      '<select id="new-lead-status" class="form-input">' +
      '<option value="New Lead">New Lead</option>' +
      '<option value="Qualified">Qualified</option>' +
      '<option value="Proposal Sent">Proposal Sent</option>' +
      '<option value="Negotiation">Negotiation</option>' +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Lead Source *</label>' +
      '<select id="new-lead-source" class="form-input">' +
      '<option value="Website">Website</option>' +
      '<option value="Referral">Referral</option>' +
      '<option value="Outbound">Outbound</option>' +
      '<option value="Event">Event</option>' +
      '<option value="Partner">Partner</option>' +
      '</select>' +
      '</div>' +
      '</div>' +

      '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Priority *</label>' +
      '<select id="new-lead-priority" class="form-input">' +
      '<option value="Low">Low</option>' +
      '<option value="Medium" selected>Medium</option>' +
      '<option value="High">High</option>' +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Assigned Salesperson</label>' +
      '<select id="new-lead-assigned" class="form-input">' +
      teamOptionsHtml +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Expected Value (₹)</label>' +
      '<input type="number" id="new-lead-value" class="form-input" placeholder="e.g. 500000" />' +
      '</div>' +
      '</div>' +

      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Notes</label>' +
      '<textarea id="new-lead-notes" class="form-input" placeholder="Any initial notes about this lead..." style="min-height:80px; resize:vertical;"></textarea>' +
      '</div>' +

      '</div>' +
      '<div style="display:flex; justify-content:flex-end; gap:12px;">' +
      '<button class="modal-cancel-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Cancel</button>' +
      '<button class="modal-confirm-btn btn btn-sm btn-primary">Create Lead</button>' +
      '</div>' +
      '</div>';

    overlay.innerHTML = formHtml;
    document.body.appendChild(overlay);

    function closeModal() {
      overlay.classList.remove('active');
      setTimeout(function () {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 200);
    }

    overlay.querySelector('.modal-close-btn').addEventListener('click', closeModal);
    overlay.querySelector('.modal-cancel-btn').addEventListener('click', closeModal);

    overlay.querySelector('.modal-confirm-btn').addEventListener('click', function () {
      var name = document.getElementById('new-lead-name').value.trim();
      var company = document.getElementById('new-lead-company').value.trim();
      var contact = document.getElementById('new-lead-contact').value.trim();
      var email = document.getElementById('new-lead-email').value.trim();
      var phone = document.getElementById('new-lead-phone').value.trim();
      var status = document.getElementById('new-lead-status').value;
      var priority = document.getElementById('new-lead-priority').value;
      var source = document.getElementById('new-lead-source').value;
      var assignedTo = document.getElementById('new-lead-assigned').value;
      var val = document.getElementById('new-lead-value').value;
      var notes = document.getElementById('new-lead-notes').value.trim();

      var isValid = true;
      if (!name) { document.getElementById('err-lead-name').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-lead-name').style.display = 'none'; }

      if (!company) { document.getElementById('err-lead-company').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-lead-company').style.display = 'none'; }

      if (!contact) { document.getElementById('err-lead-contact').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-lead-contact').style.display = 'none'; }

      if (!isValid) return;

      var leadData = {
        name: name,
        company: company,
        contactPerson: contact,
        email: email,
        phone: phone,
        status: status,
        priority: priority,
        source: source,
        assignedTo: assignedTo,
        value: parseFloat(val || 0),
        notes: notes ? [{ id: 'NOTE-' + Date.now(), text: notes, author: 'Shahim', date: new Date().toISOString() }] : []
      };

      window.VerdeServices.Crm.createLead(leadData).then(function () {
        closeModal();
        initCRM();
        if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
      });
    });
  };

  // ==========================================
  // LEAD DETAILS MODAL
  // ==========================================
  window.showLeadDetails = function (leadId) {
    var lead = currentLeads.find(function (l) { return l.id === leadId; });
    if (!lead) return;

    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';

    function renderModal(isEditMode) {
      var contentHtml = '';
      if (!isEditMode) {
        var notesText = '';
        if (typeof lead.notes === 'string') {
          notesText = lead.notes;
        } else if (Array.isArray(lead.notes) && lead.notes.length > 0) {
          notesText = lead.notes.map(function (n) {
            if (typeof n === 'string') return n;
            if (typeof n === 'object' && n) return n.text || '';
            return '';
          }).filter(Boolean).join('\n\n');
        }

        var priorityBadgeClass = 'badge-warning';
        if (lead.priority === 'High') priorityBadgeClass = 'badge-danger';
        else if (lead.priority === 'Low') priorityBadgeClass = 'badge-neutral';

        var contactPersonDisplay = lead.contactPerson ? lead.contactPerson : '<span style="color:var(--text-3); font-style:italic;">Not specified</span>';

        contentHtml =
          '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">' +

          '<!-- Row 1: Lead Name / Title & Company -->' +
          '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Lead Name / Title</div>' +
          '<div style="font-size:15px; font-weight:700; color:var(--text-1);">' + (lead.name || 'Untitled Lead') + '</div>' +
          '</div>' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Company</div>' +
          '<div style="font-size:15px; font-weight:700; color:var(--text-1);">' + (lead.company || 'Not specified') + '</div>' +
          '</div>' +
          '</div>' +

          '<!-- Row 2: Contact Person, Email, Phone -->' +
          '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Contact Person</div>' +
          '<div style="font-size:14px; font-weight:600; color:var(--text-1);">' + contactPersonDisplay + '</div>' +
          '</div>' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Email</div>' +
          '<div style="font-size:14px; color:var(--text-1); word-break:break-all;">' + (lead.email ? ('<a href="mailto:' + lead.email + '" style="color:var(--primary); text-decoration:none; font-weight:600;">' + lead.email + '</a>') : '<span style="color:var(--text-3);">No email</span>') + '</div>' +
          '</div>' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Phone</div>' +
          '<div style="font-size:14px; color:var(--text-1);">' + (lead.phone ? ('<a href="tel:' + lead.phone + '" style="color:var(--text-1); text-decoration:none; font-weight:600;">' + lead.phone + '</a>') : '<span style="color:var(--text-3);">No phone</span>') + '</div>' +
          '</div>' +
          '</div>' +

          '<!-- Row 3: Pipeline Stage & Lead Source -->' +
          '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Pipeline Stage</div>' +
          '<div><span class="badge badge-primary" style="font-size:12px; font-weight:700;">' + (lead.status || 'New Lead') + '</span></div>' +
          '</div>' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Lead Source</div>' +
          '<div style="font-size:14px; font-weight:600; color:var(--text-1);">' + (lead.source || 'Website') + '</div>' +
          '</div>' +
          '</div>' +

          '<!-- Row 4: Priority, Assigned Salesperson, Expected Value (₹) -->' +
          '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Priority</div>' +
          '<div><span class="badge ' + priorityBadgeClass + '" style="font-size:12px; font-weight:700;">' + (lead.priority || 'Medium') + '</span></div>' +
          '</div>' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Assigned Salesperson</div>' +
          '<div style="font-size:14px; font-weight:600; color:var(--text-1);">' + (lead.assignedTo || 'Unassigned') + '</div>' +
          '</div>' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Expected Value (₹)</div>' +
          '<div style="font-size:15px; font-weight:800; color:var(--text-1);">₹' + (parseFloat(lead.value || 0)).toLocaleString('en-IN') + '</div>' +
          '</div>' +
          '</div>' +

          '<!-- Row 5: Notes -->' +
          '<div style="background:var(--bg-2); border:1px solid var(--border); border-radius:8px; padding:12px;">' +
          '<div style="font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; color:var(--text-3); margin-bottom:4px;">Notes</div>' +
          '<div style="font-size:13px; color:var(--text-2); white-space:pre-wrap; line-height:1.5;">' + (notesText ? notesText : '<span style="color:var(--text-3); font-style:italic;">No notes recorded</span>') + '</div>' +
          '</div>' +

          '</div>';
      }

      var proposalsHtml = '<div style="margin-top:24px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
        '<h4 style="font-size:14px; font-weight:800; color:var(--text-1); margin:0;">Proposals</h4>' +
        '<button id="btn-lead-create-prop" class="btn btn-ghost btn-sm" style="color:var(--primary); font-size:12px; font-weight:600;">+ New Proposal</button>' +
        '</div>' +
        '<div style="border:1px solid var(--border); border-radius:8px; padding:8px; background:var(--bg-2);">';
      var proposalsList = lead.proposals || [];
      if (proposalsList.length === 0) proposalsHtml += '<div style="font-size:12px; color:var(--text-3); text-align:center; padding:12px;">No proposals sent</div>';
      else {
        proposalsList.forEach(function (p) {
          proposalsHtml += '<div style="display:flex; justify-content:space-between; padding:8px; border-bottom:1px solid var(--border);">' +
            '<div><div style="font-size:13px; font-weight:700;">' + (p.title || 'Proposal') + ' — ₹' + (parseFloat(p.value || 0)).toLocaleString('en-IN') + '</div>' +
            '<div style="font-size:11px; color:var(--text-3);">' + (p.validUntil ? 'Valid until ' + p.validUntil : 'Standard') + '</div></div>' +
            '<div><span class="badge badge-warning">' + (p.status || 'Sent') + '</span></div>' +
            '</div>';
        });
      }
      proposalsHtml += '</div></div>';

      var meetingsHtml = '<div style="margin-top:24px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
        '<h4 style="font-size:14px; font-weight:800; color:var(--text-1); margin:0;">Meetings</h4>' +
        '<button id="btn-lead-schedule-mtg" class="btn btn-ghost btn-sm" style="color:var(--primary); font-size:12px; font-weight:600;">+ Schedule Meeting</button>' +
        '</div>' +
        '<div style="border:1px solid var(--border); border-radius:8px; padding:8px; background:var(--bg-2);">';
      var meetingsList = lead.meetings || [];
      if (meetingsList.length === 0) meetingsHtml += '<div style="font-size:12px; color:var(--text-3); text-align:center; padding:12px;">No meetings scheduled</div>';
      else {
        meetingsList.forEach(function (m) {
          meetingsHtml += '<div style="display:flex; justify-content:space-between; padding:8px; border-bottom:1px solid var(--border);">' +
            '<div><div style="font-size:13px; font-weight:700;">' + (m.title || m.purpose || 'Meeting') + '</div>' +
            '<div style="font-size:11px; color:var(--text-3);">' + m.date + ' at ' + m.time + ' (' + (m.duration || '30 min') + ')</div></div>' +
            '<div><span class="badge badge-warning">' + (m.status || 'Scheduled') + '</span></div>' +
            '</div>';
        });
      }
      meetingsHtml += '</div></div>';

      var modalHeaderTitle = lead.mailSubject || '';
      if (!modalHeaderTitle) {
        var rawNotesStr = typeof lead.notes === 'string'
          ? lead.notes
          : (Array.isArray(lead.notes) ? lead.notes.map(function (n) { return (n && n.text) || (typeof n === 'string' ? n : ''); }).join('\n') : '');
        var subjMatch = rawNotesStr.match(/Mail Subject:\s*([^\r\n]+)/i);
        if (subjMatch && subjMatch[1]) modalHeaderTitle = subjMatch[1].trim();
      }
      var html =
        '<div class="modal-content" style="max-width:650px; max-height:90vh; overflow-y:auto;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
        '<h3 style="font-size:20px; font-weight:800; color:var(--text-1); margin:0;">Lead: ' + (modalHeaderTitle || lead.name) + '</h3>' +
        '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
        '</div>' +
        contentHtml + proposalsHtml + meetingsHtml +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-top:24px;">' +
        '<div style="display:flex; gap:8px;">' +
        '<button id="btn-lead-edit" class="btn btn-sm btn-ghost" style="color:var(--primary); border:1px solid var(--primary);">Edit</button>' +
        (lead.status === 'Won' ? '<button id="btn-lead-complete" class="btn btn-sm" style="background:#0284c7; color:#fff; border:none;">✓ Mark Completed</button>' : '') +
        '<button id="btn-lead-delete" class="btn btn-sm btn-ghost" style="color:var(--danger); border:1px solid var(--danger);">Delete</button>' +
        '</div>' +
        '<button class="modal-close-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Close</button>' +
        '</div>' +
        '</div>';

      overlay.innerHTML = html;

      overlay.querySelectorAll('.modal-close-btn').forEach(function (btn) {
        btn.addEventListener('click', closeModal);
      });

      var leadSchedBtn = overlay.querySelector('#btn-lead-schedule-mtg');
      if (leadSchedBtn) {
        leadSchedBtn.addEventListener('click', function () {
          closeModal();
          window.showScheduleMeetingModal(lead.id);
        });
      }

      var leadPropBtn = overlay.querySelector('#btn-lead-create-prop');
      if (leadPropBtn) {
        leadPropBtn.addEventListener('click', function () {
          closeModal();
          window.showCreateProposalModal(lead.id);
        });
      }

      var leadEditBtn = overlay.querySelector('#btn-lead-edit');
      if (leadEditBtn) {
        leadEditBtn.addEventListener('click', function () {
          closeModal();
          window.editLead(lead.id);
        });
      }

      var leadCompleteBtn = overlay.querySelector('#btn-lead-complete');
      if (leadCompleteBtn) {
        leadCompleteBtn.addEventListener('click', function () {
          closeModal();
          window.markLeadCompleted(lead.id);
        });
      }

      var leadDeleteBtn = overlay.querySelector('#btn-lead-delete');
      if (leadDeleteBtn) {
        leadDeleteBtn.addEventListener('click', function () {
          closeModal();
          window.deleteLead(lead.id);
        });
      }
    }

    function closeModal() {
      overlay.classList.remove('active');
      setTimeout(function () {
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      }, 200);
    }

    document.body.appendChild(overlay);
    renderModal(false);
  };


  // --- LEAD OPTIONS ---
  window.editLead = function (leadId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    var lead = currentLeads.find(function (l) { return l.id === leadId; });
    if (!lead) return;

    var overlay = document.querySelector('.modal-overlay.active');
    if (overlay) {
      overlay.classList.remove('active');
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }

    var newOverlay = document.createElement('div');
    newOverlay.className = 'modal-overlay active';

    var teamOptionsHtml = '';
    var teamList = currentEmployees || [];
    teamList.forEach(function (t) {
      var isSel = (t.name === lead.assignedTo || (t.displayName && t.displayName === lead.assignedTo)) ? ' selected' : '';
      teamOptionsHtml += '<option value="' + t.name + '"' + isSel + '>' + (t.displayName || t.name) + '</option>';
    });

    var existingNotes = '';
    if (typeof lead.notes === 'string') {
      existingNotes = lead.notes;
    } else if (Array.isArray(lead.notes) && lead.notes.length > 0) {
      existingNotes = lead.notes.map(function (n) {
        if (typeof n === 'string') return n;
        if (typeof n === 'object' && n) return n.text || '';
        return '';
      }).filter(Boolean).join('\n\n');
    }

    var formHtml =
      '<div class="modal-content" style="max-width:620px; max-height:90vh; overflow-y:auto;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
      '<h3 style="font-size:18px; font-weight:800; color:var(--text-1); margin:0;">Edit Lead</h3>' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">' +

      '<!-- Row 1: Lead Name / Title & Company -->' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Lead Name / Title *</label>' +
      '<input type="text" id="edit-lead-name" class="form-input" value="' + (lead.name || '') + '" />' +
      '<div id="err-edit-lead-name" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Lead Name is required.</div>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Company *</label>' +
      '<input type="text" id="edit-lead-company" class="form-input" value="' + (lead.company || '') + '" />' +
      '<div id="err-edit-lead-company" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Company Name is required.</div>' +
      '</div>' +
      '</div>' +

      '<!-- Row 2: Contact Person, Email, Phone -->' +
      '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Contact Person *</label>' +
      '<input type="text" id="edit-lead-contact" class="form-input" value="' + (lead.contactPerson || '') + '" />' +
      '<div id="err-edit-lead-contact" style="color:var(--danger); font-size:11px; margin-top:4px; display:none;">Contact Person required.</div>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Email</label>' +
      '<input type="email" id="edit-lead-email" class="form-input" value="' + (lead.email || '') + '" />' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Phone</label>' +
      '<input type="text" id="edit-lead-phone" class="form-input" value="' + (lead.phone || '') + '" />' +
      '</div>' +
      '</div>' +

      '<!-- Row 3: Pipeline Stage & Lead Source -->' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Pipeline Stage *</label>' +
      '<select id="edit-lead-status" class="form-input">' +
      '<option value="New Lead"' + (lead.status === 'New Lead' ? ' selected' : '') + '>New Lead</option>' +
      '<option value="Qualified"' + (lead.status === 'Qualified' ? ' selected' : '') + '>Qualified</option>' +
      '<option value="Proposal Sent"' + (lead.status === 'Proposal Sent' ? ' selected' : '') + '>Proposal Sent</option>' +
      '<option value="Negotiation"' + (lead.status === 'Negotiation' ? ' selected' : '') + '>Negotiation</option>' +
      '<option value="Won"' + (lead.status === 'Won' ? ' selected' : '') + '>Won</option>' +
      '<option value="Completed"' + (lead.status === 'Completed' ? ' selected' : '') + '>Completed</option>' +
      '<option value="Archived"' + ((lead.status === 'Archived' || lead.lifecycle === 'Archived') ? ' selected' : '') + '>Archived</option>' +
      '<option value="Lost"' + (lead.status === 'Lost' ? ' selected' : '') + '>Lost</option>' +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Lead Source *</label>' +
      '<select id="edit-lead-source" class="form-input">' +
      '<option value="Website"' + (lead.source === 'Website' ? ' selected' : '') + '>Website</option>' +
      '<option value="Referral"' + (lead.source === 'Referral' ? ' selected' : '') + '>Referral</option>' +
      '<option value="Outbound"' + (lead.source === 'Outbound' ? ' selected' : '') + '>Outbound</option>' +
      '<option value="Event"' + (lead.source === 'Event' ? ' selected' : '') + '>Event</option>' +
      '<option value="Partner"' + (lead.source === 'Partner' ? ' selected' : '') + '>Partner</option>' +
      '</select>' +
      '</div>' +
      '</div>' +

      '<!-- Row 4: Priority, Assigned Salesperson, Expected Value (₹) -->' +
      '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Priority *</label>' +
      '<select id="edit-lead-priority" class="form-input">' +
      '<option value="Low"' + (lead.priority === 'Low' ? ' selected' : '') + '>Low</option>' +
      '<option value="Medium"' + (lead.priority === 'Medium' || !lead.priority ? ' selected' : '') + '>Medium</option>' +
      '<option value="High"' + (lead.priority === 'High' ? ' selected' : '') + '>High</option>' +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Assigned Salesperson</label>' +
      '<select id="edit-lead-assigned" class="form-input">' +
      teamOptionsHtml +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Expected Value (₹)</label>' +
      '<input type="number" id="edit-lead-value" class="form-input" value="' + (lead.value || 0) + '" />' +
      '</div>' +
      '</div>' +

      '<!-- Row 5: Notes -->' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Notes</label>' +
      '<textarea id="edit-lead-notes" class="form-input" placeholder="Notes about this lead..." style="min-height:80px; resize:vertical;">' + existingNotes + '</textarea>' +
      '</div>' +

      '</div>' +
      '<div style="display:flex; justify-content:flex-end; gap:12px;">' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Cancel</button>' +
      '<button id="btn-save-edit-lead" class="btn btn-primary btn-sm">Save Changes</button>' +
      '</div>' +
      '</div>';

    newOverlay.innerHTML = formHtml;

    newOverlay.querySelectorAll('.modal-close-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        newOverlay.classList.remove('active');
        setTimeout(function () { if (newOverlay.parentNode) newOverlay.parentNode.removeChild(newOverlay); }, 200);
      });
    });

    newOverlay.querySelector('#btn-save-edit-lead').addEventListener('click', function () {
      var n = document.getElementById('edit-lead-name').value.trim();
      var c = document.getElementById('edit-lead-company').value.trim();
      var p = document.getElementById('edit-lead-contact').value.trim();

      var isValid = true;
      if (!n) { document.getElementById('err-edit-lead-name').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-edit-lead-name').style.display = 'none'; }

      if (!c) { document.getElementById('err-edit-lead-company').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-edit-lead-company').style.display = 'none'; }

      if (!p) { document.getElementById('err-edit-lead-contact').style.display = 'block'; isValid = false; }
      else { document.getElementById('err-edit-lead-contact').style.display = 'none'; }

      if (!isValid) {
        if (window.VerdeToast) window.VerdeToast.error('Please fill required fields.');
        return;
      }

      var newNotesVal = document.getElementById('edit-lead-notes').value.trim();
      var updatedNotes = lead.notes || [];
      if (newNotesVal) {
        updatedNotes = [{ id: 'NOTE-' + Date.now(), text: newNotesVal, author: 'Shahim', date: new Date().toISOString() }];
      } else {
        updatedNotes = [];
      }

      var newStageVal = document.getElementById('edit-lead-status').value;
      var data = {
        name: n,
        company: c,
        contactPerson: p,
        email: document.getElementById('edit-lead-email').value.trim(),
        phone: document.getElementById('edit-lead-phone').value.trim(),
        status: newStageVal,
        source: document.getElementById('edit-lead-source').value,
        priority: document.getElementById('edit-lead-priority').value,
        assignedTo: document.getElementById('edit-lead-assigned').value,
        value: parseFloat(document.getElementById('edit-lead-value').value) || 0,
        notes: updatedNotes
      };
      if (newStageVal === 'Completed' && !lead.completedAt) {
        data.completedAt = new Date().toISOString();
      }
      if (newStageVal === 'Archived') {
        data.lifecycle = 'Archived';
      } else if (lead.lifecycle === 'Archived') {
        data.lifecycle = 'Active';
      }

      window.VerdeServices.Crm.updateLead(lead.id, data).then(function (res) {
        return syncLinkedClientForStage(lead, newStageVal).then(function () {
          if (window.VerdeToast) window.VerdeToast.success('Lead updated successfully!');
          newOverlay.classList.remove('active');
          setTimeout(function () { if (newOverlay.parentNode) newOverlay.parentNode.removeChild(newOverlay); }, 200);
          initCRM();
          if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
        });
      }).catch(function (err) {
        if (window.VerdeToast) window.VerdeToast.error('Failed to update lead: ' + err.message);
      });
    });

    document.body.appendChild(newOverlay);
  };

  window.deleteLead = function (leadId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeModal && window.VerdeModal.delete) {
      window.VerdeModal.delete(
        'Delete Lead',
        'Are you sure you want to delete this lead? This action is a soft-delete.',
        function () {
          window.VerdeServices.Crm.deleteLead(leadId).then(function () {
            var overlay = document.querySelector('.modal-overlay.active');
            if (overlay) {
              overlay.classList.remove('active');
              setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
            }
            if (window.VerdeToast) window.VerdeToast.success('Lead deleted successfully.');
            if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
          });
        }
      );
    } else {
      if (confirm('Are you sure you want to delete this lead?')) {
        window.VerdeServices.Crm.deleteLead(leadId).then(function () {
          var overlay = document.querySelector('.modal-overlay.active');
          if (overlay) {
            overlay.classList.remove('active');
            setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
          }
          if (window.VerdeToast) window.VerdeToast.success('Lead deleted successfully.');
          if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
        });
      }
    }
  };

  // ==========================================
  // CLIENT DETAILS & MODALS
  // ==========================================
  window.showCreateClientModal = function () {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    var formHtml =
      '<div style="display:flex; flex-direction:column; gap:16px;">' +
      '<input type="text" id="new-client-company" class="form-input" placeholder="Company Name *" />' +
      '<input type="text" id="new-client-contact" class="form-input" placeholder="Primary Contact Person *" />' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
      '<input type="email" id="new-client-email" class="form-input" placeholder="Email Address" />' +
      '<input type="text" id="new-client-phone" class="form-input" placeholder="Phone Number" />' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">' +
      '<input type="text" id="new-client-industry" class="form-input" placeholder="Industry (e.g. Technology)" />' +
      '<div>' +
      '<select id="new-client-status" class="form-input" style="height:42px; cursor:pointer;">' +
      '<option value="Active" selected>Active Clients</option>' +
      '<option value="Inactive">Inactive Clients</option>' +
      '<option value="Finished">Finished Clients</option>' +
      '<option value="Archived">Archived Clients</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '</div>';

    if (window.VerdeModal) {
      window.VerdeModal.create('New Client', formHtml, function () {
        var company = document.getElementById('new-client-company').value.trim();
        var contact = document.getElementById('new-client-contact').value.trim();
        var email = document.getElementById('new-client-email').value.trim();
        var phone = document.getElementById('new-client-phone').value.trim();
        var industry = document.getElementById('new-client-industry').value.trim();
        var status = document.getElementById('new-client-status') ? document.getElementById('new-client-status').value : 'Active';
        if (!company || !contact) {
          if (window.VerdeToast) window.VerdeToast.error('Company and Contact Person are required.');
          return;
        }
        window.VerdeServices.Crm.createClient({
          company: company,
          contactPerson: contact,
          email: email,
          phone: phone,
          industry: industry || 'Other',
          status: status || 'Active'
        }).then(function () {
          if (window.VerdeToast) window.VerdeToast.success('Client Created');
          initCRM();
        });
      });
    }
  };

  window.showClientDetails = function (clientId) {
    var client = currentClients.find(function (c) { return c.id === clientId; });
    if (!client) return;

    window.VerdeServices.Projects.getProjects().then(function (allProjects) {
      var clientProjects = allProjects.filter(function (p) {
        return p.clientId === client.id || p.client === client.company || p.client === client.contactPerson;
      });

      var overlay = document.createElement('div');
      overlay.className = 'modal-overlay active';

      var infoHtml =
        '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:24px;">' +
        '<div><div style="font-size:12px; color:var(--text-3); font-weight:600;">Contact Person</div><div style="font-size:14px; color:var(--text-1);">' + client.contactPerson + '</div></div>' +
        '<div><div style="font-size:12px; color:var(--text-3); font-weight:600;">Email</div><div style="font-size:14px; color:var(--text-1);">' + (client.email || 'No email') + '</div></div>' +
        '<div><div style="font-size:12px; color:var(--text-3); font-weight:600;">Phone</div><div style="font-size:14px; color:var(--text-1);">' + (client.phone || 'No phone') + '</div></div>' +
        '<div><div style="font-size:12px; color:var(--text-3); font-weight:600;">Total Revenue</div><div style="font-size:14px; color:var(--text-1); font-weight:700;">₹' + parseAmount(client.revenue || 0).toLocaleString('en-IN') + '</div></div>' +
        '<div><div style="font-size:12px; color:var(--text-3); font-weight:600; margin-bottom:4px;">Status</div><div>' + getClientStatusBadge(client.status) + '</div></div>' +
        '<div><div style="font-size:12px; color:var(--text-3); font-weight:600;">Industry</div><div style="font-size:14px; color:var(--text-1);">' + (client.industry || 'Other') + '</div></div>' +
        '</div>';

      var html =
        '<div class="modal-content" style="max-width:700px; max-height:90vh; overflow-y:auto;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
        '<h3 style="font-size:20px; font-weight:800; color:var(--text-1); margin:0;">Client: ' + client.company + '</h3>' +
        '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
        '</div>' +
        infoHtml +
        '<div style="display:flex; justify-content:flex-end; gap:12px; margin-top:24px;">' +
        '<button id="btn-client-sched" class="btn btn-sm btn-ghost" style="border:1px solid var(--primary); color:var(--primary);">Schedule Meeting</button>' +
        '<button id="btn-client-prop" class="btn btn-sm btn-ghost" style="border:1px solid var(--warning); color:var(--warning);">Create Proposal</button>' +
        '</div>' +
        '</div>';

      overlay.innerHTML = html;

      overlay.querySelector('.modal-close-btn').addEventListener('click', function () {
        overlay.classList.remove('active');
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
      });

      overlay.querySelector('#btn-client-sched').addEventListener('click', function () {
        overlay.classList.remove('active');
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
        window.showScheduleMeetingModal(null, client.id);
      });

      overlay.querySelector('#btn-client-prop').addEventListener('click', function () {
        overlay.classList.remove('active');
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
        window.showCreateProposalModal(null, client.id);
      });

      document.body.appendChild(overlay);
    });
  };

  function setupTabs() {
    var tabs = document.querySelectorAll('.crm-tab');
    var contents = document.querySelectorAll('.crm-tab-content');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) {
          t.classList.remove('active');
          t.style.borderBottomColor = 'transparent';
          t.style.color = 'var(--text-3)';
          t.style.fontWeight = '600';
        });
        tab.classList.add('active');
        tab.style.borderBottomColor = 'var(--primary)';
        tab.style.color = 'var(--text-1)';
        tab.style.fontWeight = '800';

        var targetId = tab.getAttribute('data-target');
        contents.forEach(function (c) {
          if (c.id === targetId) c.style.display = 'block';
          else c.style.display = 'none';
        });

        if (targetId === 'tab-clients') renderClients(currentProjects);
        if (targetId === 'tab-partners') renderPartners();
        if (targetId === 'tab-meetings') renderMeetingsTab();
        if (targetId === 'tab-proposals') renderProposalsTab();
        if (targetId === 'tab-activity') renderActivityFeed();
      });
    });
  }

  window.editClient = function (clientId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    var client = currentClients.find(function (c) { return c.id === clientId; });
    if (!client) return;

    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';

    var clientStatus = client.status || 'Active';

    var formHtml =
      '<div class="modal-content" style="max-width:600px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
      '<h3 style="font-size:18px; font-weight:800; color:var(--text-1); margin:0;">Edit Client</h3>' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Company *</label><input type="text" id="edit-client-company" class="form-input" value="' + (client.company || '') + '" /></div>' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Contact Person *</label><input type="text" id="edit-client-contact" class="form-input" value="' + (client.contactPerson || '') + '" /></div>' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Email</label><input type="email" id="edit-client-email" class="form-input" value="' + (client.email || '') + '" /></div>' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Phone</label><input type="text" id="edit-client-phone" class="form-input" value="' + (client.phone || '') + '" /></div>' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Revenue (₹)</label><input type="number" id="edit-client-revenue" class="form-input" value="' + (client.revenue || 0) + '" /></div>' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Industry</label><input type="text" id="edit-client-industry" class="form-input" value="' + (client.industry || '') + '" /></div>' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Client Status</label>' +
      '<select id="edit-client-status" class="form-input" style="height:42px; cursor:pointer;">' +
      '<option value="Active"' + (clientStatus === 'Active' ? ' selected' : '') + '>Active Clients</option>' +
      '<option value="Inactive"' + (clientStatus === 'Inactive' ? ' selected' : '') + '>Inactive Clients</option>' +
      '<option value="Finished"' + (clientStatus === 'Finished' ? ' selected' : '') + '>Finished Clients</option>' +
      '<option value="Archived"' + (clientStatus === 'Archived' ? ' selected' : '') + '>Archived Clients</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '<div style="display:flex; justify-content:flex-end; gap:12px;">' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Cancel</button>' +
      '<button id="btn-save-client" class="btn btn-primary btn-sm">Save Changes</button>' +
      '</div>' +
      '</div>';

    overlay.innerHTML = formHtml;

    var closeBtns = overlay.querySelectorAll('.modal-close-btn');
    closeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        overlay.classList.remove('active');
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
      });
    });

    overlay.querySelector('#btn-save-client').addEventListener('click', function () {
      var company = document.getElementById('edit-client-company').value.trim();
      var contact = document.getElementById('edit-client-contact').value.trim();
      if (!company || !contact) return;

      var newStatus = document.getElementById('edit-client-status').value || 'Active';
      var activities = client.activities || [];
      var statusNote = newStatus !== client.status ? ' (Status changed to ' + newStatus + ')' : '';
      activities.unshift({ id: 'ACT-' + Date.now(), action: 'Client Updated', details: 'Profile modified' + statusNote, user: window.VERDE_SESSION ? window.VERDE_SESSION.getUser().name : 'System', date: new Date().toISOString() });

      window.VerdeServices.Crm.updateClient(client.id, {
        company: company,
        contactPerson: contact,
        email: document.getElementById('edit-client-email').value,
        phone: document.getElementById('edit-client-phone').value,
        revenue: parseFloat(document.getElementById('edit-client-revenue').value || 0),
        industry: document.getElementById('edit-client-industry').value,
        status: newStatus,
        activities: activities
      }).then(function () {
        if (window.VerdeToast) window.VerdeToast.success('Client Updated');
        overlay.classList.remove('active');
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
        initCRM();
      });
    });

    document.body.appendChild(overlay);
  };

  window.archiveClient = function (clientId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: 'Archive Client',
        body: 'Are you sure you want to archive this client? They will be hidden from active lists.',
        confirmText: 'Archive',
        confirmClass: 'btn-warning',
        onConfirm: function () {
          window.VerdeServices.Crm.updateClient(clientId, { status: 'Archived' }).then(function () {
            if (window.VerdeToast) window.VerdeToast.success('Client Archived');
            initCRM();
          });
        }
      });
    } else {
      if (confirm('Archive this client?')) {
        window.VerdeServices.Crm.updateClient(clientId, { status: 'Archived' }).then(function () {
          if (window.VerdeToast) window.VerdeToast.success('Client Archived');
          initCRM();
        });
      }
    }
  };

  window.deleteClient = function (clientId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeModal && window.VerdeModal.delete) {
      window.VerdeModal.delete(
        'Delete this client?',
        'Are you sure you want to delete this client? This is a soft-delete and can be restored by an admin.',
        function () {
          window.VerdeServices.Crm.updateClient(clientId, { status: 'Deleted' }).then(function () {
            if (window.VerdeToast) window.VerdeToast.success('Client Deleted');
            initCRM();
            if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
          });
        }
      );
    } else {
      if (confirm('Delete this client?')) {
        window.VerdeServices.Crm.updateClient(clientId, { status: 'Deleted' }).then(function () {
          if (window.VerdeToast) window.VerdeToast.success('Client Deleted');
          initCRM();
          if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
        });
      }
    }
  };

  window.restoreClient = function (clientId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    window.VerdeServices.Crm.updateClient(clientId, { status: 'Active' }).then(function () {
      if (window.VerdeToast) window.VerdeToast.success('Client Restored');
      initCRM();
    });
  };

  // ==========================================
  // PARTNER MODALS & ACTIONS
  // ==========================================
  window.showCreatePartnerModal = function () {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied: You do not have access to create partners.');
      return;
    }

    var formHtml =
      '<div style="display:flex; flex-direction:column; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Partner Organization / Company *</label>' +
      '<input type="text" id="new-partner-company" class="form-input" placeholder="e.g. Apex Strategic Media" />' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Primary Contact Person *</label>' +
      '<input type="text" id="new-partner-contact" class="form-input" placeholder="e.g. John Doe" />' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Email Address</label>' +
      '<input type="email" id="new-partner-email" class="form-input" placeholder="contact@partner.com" />' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Phone Number</label>' +
      '<input type="text" id="new-partner-phone" class="form-input" placeholder="+91 98765 43210" />' +
      '</div>' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Partner Type</label>' +
      '<select id="new-partner-type" class="form-input">' +
      '<option value="Strategic Partner" selected>Strategic Partner</option>' +
      '<option value="Technology Partner">Technology Partner</option>' +
      '<option value="Agency / Reseller">Agency / Reseller</option>' +
      '<option value="Referral Partner">Referral Partner</option>' +
      '<option value="Vendor / Supplier">Vendor / Supplier</option>' +
      '</select>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Status</label>' +
      '<select id="new-partner-status" class="form-input">' +
      '<option value="Active" selected>Active</option>' +
      '<option value="In Discussion">In Discussion</option>' +
      '<option value="On Hold">On Hold</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div>' +
      '<label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Partnership Notes & Terms</label>' +
      '<textarea id="new-partner-notes" class="form-input" placeholder="Collaboration terms, commission structure, joint ventures..." style="min-height:70px; resize:vertical;"></textarea>' +
      '</div>' +
      '</div>';

    if (window.VerdeModal && window.VerdeModal.create) {
      window.VerdeModal.create('Add New Partner', formHtml, function () {
        var company = document.getElementById('new-partner-company').value.trim();
        var contact = document.getElementById('new-partner-contact').value.trim();
        var email = document.getElementById('new-partner-email').value.trim();
        var phone = document.getElementById('new-partner-phone').value.trim();
        var type = document.getElementById('new-partner-type').value;
        var status = document.getElementById('new-partner-status').value;
        var notes = document.getElementById('new-partner-notes').value.trim();

        if (!company || !contact) {
          if (window.VerdeToast) window.VerdeToast.error('Partner Company and Contact Person are required.');
          return;
        }

        window.VerdeServices.Crm.createPartner({
          company: company,
          contactPerson: contact,
          email: email,
          phone: phone,
          type: type,
          status: status,
          notes: notes,
          meetings: [],
          activities: [{
            id: 'ACT-' + Date.now(),
            action: 'Partner Created',
            details: 'Added ' + company + ' as ' + type,
            user: window.VERDE_SESSION ? window.VERDE_SESSION.getUser().name : 'System',
            date: new Date().toISOString()
          }]
        }).then(function () {
          if (window.VerdeToast) window.VerdeToast.success('Partner added successfully');
          initCRM();
        });
      });
    }
  };

  window.showPartnerDetails = function (partnerId) {
    var partner = currentPartners.find(function (p) { return p.id === partnerId; });
    if (!partner) return;

    var partnerMeetings = [];
    (partner.meetings || []).forEach(function (m) { partnerMeetings.push(m); });
    currentMeetings.forEach(function (m) {
      if ((m.partnerId === partner.id || (m.targetType === 'partner' && m.client === (partner.company || partner.contactPerson))) && !partnerMeetings.some(function (pm) { return pm.id === m.id; })) {
        partnerMeetings.push(m);
      }
    });

    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';

    var mtgRows = '';
    if (partnerMeetings.length === 0) {
      mtgRows = '<tr><td colspan="4" style="text-align:center; padding:16px; color:var(--text-3); font-size:12px;">No meetings scheduled with this partner yet.</td></tr>';
    } else {
      partnerMeetings.forEach(function (m) {
        var badgeClass = m.status === 'Completed' ? 'badge-success' : (m.status === 'Cancelled' ? 'badge-neutral' : 'badge-warning');
        mtgRows += '<tr>' +
          '<td><div style="font-weight:600; color:var(--text-1);">' + (m.title || m.purpose || 'Meeting') + '</div><div class="td-sub">' + (m.notes || 'No agenda specified') + '</div></td>' +
          '<td><div style="font-size:13px; color:var(--text-1);">' + (m.date || '') + ' ' + (m.time || '') + '</div></td>' +
          '<td><div style="font-size:13px; color:var(--text-2);">' + (m.owner || 'Shahim') + '</div></td>' +
          '<td style="text-align:right;"><span class="badge ' + badgeClass + '">' + (m.status || 'Scheduled') + '</span></td>' +
          '</tr>';
      });
    }

    var html =
      '<div class="modal-content" style="max-width:700px; max-height:90vh; overflow-y:auto;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
      '<div>' +
      '<h3 style="font-size:20px; font-weight:800; color:var(--text-1); margin:0;">Partner: ' + (partner.company || partner.contactPerson) + '</h3>' +
      '<div style="font-size:13px; color:var(--text-3); margin-top:4px;">' + (partner.type || 'Strategic Partner') + ' • <span class="badge badge-success" style="font-size:10px;">' + (partner.status || 'Active') + '</span></div>' +
      '</div>' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
      '</div>' +

      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:20px; background:var(--bg-2); padding:16px; border-radius:8px;">' +
      '<div><div style="font-size:11px; color:var(--text-3); font-weight:600; text-transform:uppercase;">Contact Person</div><div style="font-size:14px; font-weight:700; color:var(--text-1); margin-top:2px;">' + (partner.contactPerson || 'Unknown') + '</div></div>' +
      '<div><div style="font-size:11px; color:var(--text-3); font-weight:600; text-transform:uppercase;">Email</div><div style="font-size:14px; color:var(--text-1); margin-top:2px;">' + (partner.email || 'No email') + '</div></div>' +
      '<div><div style="font-size:11px; color:var(--text-3); font-weight:600; text-transform:uppercase;">Phone</div><div style="font-size:14px; color:var(--text-1); margin-top:2px;">' + (partner.phone || 'No phone') + '</div></div>' +
      '<div><div style="font-size:11px; color:var(--text-3); font-weight:600; text-transform:uppercase;">Partnership Type</div><div style="font-size:14px; color:var(--text-1); margin-top:2px;">' + (partner.type || 'Strategic Partner') + '</div></div>' +
      '</div>' +

      (partner.notes ? '<div style="margin-bottom:20px;"><div style="font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Notes & Terms</div><div style="font-size:13px; color:var(--text-2); background:var(--bg-2); padding:10px 12px; border-radius:6px;">' + partner.notes + '</div></div>' : '') +

      '<div style="margin-top:20px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
      '<h4 style="font-size:14px; font-weight:700; color:var(--text-1); margin:0;">Synced Meetings (' + partnerMeetings.length + ')</h4>' +
      '<button id="btn-partner-sched-inline" class="btn btn-sm btn-ghost" style="color:var(--primary); font-weight:600; padding:4px 8px;">+ Schedule Meeting</button>' +
      '</div>' +
      '<table class="table-enterprise" style="width:100%;">' +
      '<thead>' +
      '<tr>' +
      '<th>Meeting</th>' +
      '<th>Date & Time</th>' +
      '<th>Host</th>' +
      '<th style="text-align:right;">Status</th>' +
      '</tr>' +
      '</thead>' +
      '<tbody>' + mtgRows + '</tbody>' +
      '</table>' +
      '</div>' +

      '<div style="display:flex; justify-content:flex-end; gap:12px; margin-top:24px;">' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Close</button>' +
      '<button id="btn-partner-sched-modal" class="btn btn-sm btn-primary">Schedule Meeting with Partner</button>' +
      '</div>' +
      '</div>';

    overlay.innerHTML = html;

    overlay.querySelectorAll('.modal-close-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        overlay.classList.remove('active');
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
      });
    });

    function openMeeting() {
      overlay.classList.remove('active');
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
      window.showScheduleMeetingModal(null, null, partner.id);
    }

    var btn1 = overlay.querySelector('#btn-partner-sched-inline');
    if (btn1) btn1.addEventListener('click', openMeeting);
    var btn2 = overlay.querySelector('#btn-partner-sched-modal');
    if (btn2) btn2.addEventListener('click', openMeeting);

    document.body.appendChild(overlay);
  };

  window.editPartner = function (partnerId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    var partner = currentPartners.find(function (p) { return p.id === partnerId; });
    if (!partner) return;

    var overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';

    var formHtml =
      '<div class="modal-content" style="max-width:600px;">' +
      '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
      '<h3 style="font-size:18px; font-weight:800; color:var(--text-1); margin:0;">Edit Partner</h3>' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">✕</button>' +
      '</div>' +
      '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Company *</label><input type="text" id="edit-partner-company" class="form-input" value="' + (partner.company || '') + '" /></div>' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Contact Person *</label><input type="text" id="edit-partner-contact" class="form-input" value="' + (partner.contactPerson || '') + '" /></div>' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Email</label><input type="email" id="edit-partner-email" class="form-input" value="' + (partner.email || '') + '" /></div>' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Phone</label><input type="text" id="edit-partner-phone" class="form-input" value="' + (partner.phone || '') + '" /></div>' +
      '</div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Type</label><input type="text" id="edit-partner-type" class="form-input" value="' + (partner.type || 'Strategic Partner') + '" /></div>' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Status</label>' +
      '<select id="edit-partner-status" class="form-input">' +
      '<option value="Active"' + (partner.status === 'Active' ? ' selected' : '') + '>Active</option>' +
      '<option value="In Discussion"' + (partner.status === 'In Discussion' ? ' selected' : '') + '>In Discussion</option>' +
      '<option value="On Hold"' + (partner.status === 'On Hold' ? ' selected' : '') + '>On Hold</option>' +
      '<option value="Archived"' + (partner.status === 'Archived' ? ' selected' : '') + '>Archived</option>' +
      '</select>' +
      '</div>' +
      '</div>' +
      '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Notes</label><textarea id="edit-partner-notes" class="form-input" style="min-height:70px; resize:vertical;">' + (partner.notes || '') + '</textarea></div>' +
      '</div>' +
      '<div style="display:flex; justify-content:flex-end; gap:12px;">' +
      '<button class="modal-close-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Cancel</button>' +
      '<button id="btn-save-partner" class="btn btn-primary btn-sm">Save Changes</button>' +
      '</div>' +
      '</div>';

    overlay.innerHTML = formHtml;

    var closeBtns = overlay.querySelectorAll('.modal-close-btn');
    closeBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        overlay.classList.remove('active');
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
      });
    });

    overlay.querySelector('#btn-save-partner').addEventListener('click', function () {
      var company = document.getElementById('edit-partner-company').value.trim();
      var contact = document.getElementById('edit-partner-contact').value.trim();
      var email = document.getElementById('edit-partner-email').value.trim();
      var phone = document.getElementById('edit-partner-phone').value.trim();
      var type = document.getElementById('edit-partner-type').value.trim();
      var status = document.getElementById('edit-partner-status').value;
      var notes = document.getElementById('edit-partner-notes').value.trim();

      if (!company || !contact) {
        if (window.VerdeToast) window.VerdeToast.error('Company and Contact Person are required.');
        return;
      }

      var activities = partner.activities || [];
      activities.unshift({
        id: 'ACT-' + Date.now(),
        action: 'Partner Updated',
        details: 'Profile modified',
        user: window.VERDE_SESSION ? window.VERDE_SESSION.getUser().name : 'System',
        date: new Date().toISOString()
      });

      window.VerdeServices.Crm.updatePartner(partner.id, {
        company: company,
        contactPerson: contact,
        email: email,
        phone: phone,
        type: type,
        status: status,
        notes: notes,
        activities: activities
      }).then(function () {
        if (window.VerdeToast) window.VerdeToast.success('Partner Updated');
        overlay.classList.remove('active');
        setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
        initCRM();
      });
    });

    document.body.appendChild(overlay);
  };

  window.archivePartner = function (partnerId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeModal && window.VerdeModal.confirm) {
      window.VerdeModal.confirm({
        title: 'Archive Partner',
        body: 'Are you sure you want to archive this partner? They will be hidden from active lists.',
        confirmText: 'Archive',
        confirmClass: 'btn-warning',
        onConfirm: function () {
          window.VerdeServices.Crm.updatePartner(partnerId, { status: 'Archived' }).then(function () {
            if (window.VerdeToast) window.VerdeToast.success('Partner Archived');
            initCRM();
          });
        }
      });
    } else {
      if (confirm('Archive this partner?')) {
        window.VerdeServices.Crm.updatePartner(partnerId, { status: 'Archived' }).then(function () {
          if (window.VerdeToast) window.VerdeToast.success('Partner Archived');
          initCRM();
        });
      }
    }
  };

  window.deletePartner = function (partnerId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeModal && window.VerdeModal.delete) {
      window.VerdeModal.delete(
        'Delete this partner?',
        'Are you sure you want to delete this partner? This is a soft-delete and can be restored by an admin.',
        function () {
          window.VerdeServices.Crm.updatePartner(partnerId, { status: 'Deleted' }).then(function () {
            if (window.VerdeToast) window.VerdeToast.success('Partner Deleted');
            initCRM();
          });
        }
      );
    } else {
      if (confirm('Delete this partner?')) {
        window.VerdeServices.Crm.updatePartner(partnerId, { status: 'Deleted' }).then(function () {
          if (window.VerdeToast) window.VerdeToast.success('Partner Deleted');
          initCRM();
        });
      }
    }
  };

  window.restorePartner = function (partnerId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    window.VerdeServices.Crm.updatePartner(partnerId, { status: 'Active' }).then(function () {
      if (window.VerdeToast) window.VerdeToast.success('Partner Restored');
      initCRM();
    });
  };

  // Cross-module auto re-sync
  window.addEventListener('storage', function (e) {
    if (e.key === 'verde_os_crm_leads' || e.key === 'verde_os_crm_clients' || e.key === 'verde_os_crm_partners' || e.key === 'verde_os_meetings' || e.key === 'verde_os_crm_proposals') {
      initCRM();
    }
  });

  ['verde:partners-updated', 'verde:leads-updated', 'verde:clients-updated', 'verde:proposals-updated', 'verde:meetings-updated', 'verde:employees-updated', 'verde:projects-updated', 'verde:supabase-ready'].forEach(function (ev) {
    window.addEventListener(ev, function () {
      if (document.getElementById('crm-pipeline-board') || document.getElementById('tab-leads')) initCRM();
    });
  });

  window.addEventListener('focus', function () {
    initCRM();
  });

  window.addEventListener('verde:permissions-updated', function () {
    if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
      var u = window.VERDE_SESSION.getUser();
      if (u) {
        window.VERDE_SESSION.loadPermissions(u);
        initCRM();
      }
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      setupTabs();
      initCRM();
    });
  } else {
    setupTabs();
    initCRM();
  }
})();