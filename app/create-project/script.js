/* ==========================================================================
   VERDE OS — 5-STEP CREATE PROJECT WIZARD CONTROLLER
   Restored Onboarding Stepper, Card Selections & REST Launch Integration
   ========================================================================== */

(function () {
  'use strict';

  var steps = [
    { id: 1, name: 'Project Details' },
    { id: 2, name: 'Project Type' },
    { id: 3, name: 'Execution Plan' },
    { id: 4, name: 'Team Assignment' },
    { id: 5, name: 'Managing Lead' },
    { id: 6, name: 'Sales Person' },
    { id: 7, name: 'Review & Launch' }
  ];

  var currentStep = 1;
  var totalSteps = steps.length;

  var selectedType = 'Website Development';
  var selectedOwner = 'Shahim';
  var selectedTeam = [];
  var selectedManagers = [];
  var selectedSalesPerson = null;

  // Render Stepper Header
  function renderStepper() {
    var container = document.getElementById('stepper');
    if (!container) return;
    container.innerHTML = '';

    steps.forEach(function (step, index) {
      var isDone = step.id < currentStep;
      var isActive = step.id === currentStep;
      var cls = 'step-item';
      if (isDone) cls += ' done';
      if (isActive) cls += ' active';

      var numContent = isDone
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>'
        : step.id;

      container.innerHTML +=
        '<div class="' + cls + '" onclick="goToStep(' + step.id + ')">' +
        '<div class="step-num">' + numContent + '</div>' +
        '<span>' + step.name + '</span>' +
        '</div>';

      if (index < totalSteps - 1) {
        container.innerHTML += '<div class="step-div"></div>';
      }
    });

    // Control Buttons
    var btnBack = document.getElementById('btnBack');
    var btnNext = document.getElementById('btnNext');
    var btnLaunch = document.getElementById('btnLaunch');

    if (btnBack) btnBack.style.visibility = currentStep > 1 ? 'visible' : 'hidden';

    if (currentStep === totalSteps) {
      if (btnNext) btnNext.style.display = 'none';
      if (btnLaunch) btnLaunch.style.display = 'inline-flex';
      populateReview();
    } else {
      if (btnNext) btnNext.style.display = 'inline-flex';
      if (btnLaunch) btnLaunch.style.display = 'none';
    }

    // Toggle Active Step Panel
    document.querySelectorAll('.step-content').forEach(function (el) {
      el.classList.remove('active');
    });
    var activePanel = document.getElementById('step-' + currentStep);
    if (activePanel) activePanel.classList.add('active');
  }

  // Validation before proceeding
  function validateStep1() {
    var name = document.getElementById('inpName');
    var client = document.getElementById('inpClientName');
    var clientVal = document.getElementById('clientSelectValue');
    var date = document.getElementById('inpDate');
    var valid = true;

    if (name && !name.value.trim()) {
      name.style.borderColor = 'var(--danger)';
      valid = false;
    } else if (name) {
      name.style.borderColor = 'var(--border)';
    }

    if (client && !client.value) {
      if (document.getElementById('customClientSelect')) {
        document.getElementById('customClientSelect').style.borderColor = 'var(--danger)';
      }
      valid = false;
    } else {
      if (document.getElementById('customClientSelect')) {
        document.getElementById('customClientSelect').style.borderColor = 'var(--border)';
      }
    }

    if (date && !date.value) {
      date.style.borderColor = 'var(--danger)';
      valid = false;
    } else if (date) {
      date.style.borderColor = 'var(--border)';
    }

    if (!valid && window.VerdeToast) {
      window.VerdeToast.error('Please fill in all required fields.');
    }

    return valid;
  }

  window.nextStep = function () {
    if (currentStep === 1 && !validateStep1()) return;
    if (currentStep < totalSteps) {
      currentStep++;
      renderStepper();
    }
  };

  window.prevStep = function () {
    if (currentStep > 1) {
      currentStep--;
      renderStepper();
    }
  };

  window.goToStep = function (stepId) {
    if (stepId < currentStep || (stepId === currentStep + 1 && validateStep1())) {
      currentStep = stepId;
      renderStepper();
    }
  };

  // Step 2 Template Card Selection & Execution Plan
  var EXECUTION_PLANS = {
    'Website Development': [
      { phase: 'Phase 1: Discovery & System Architecture', desc: 'Wireframing, API specs, and database schema alignment', time: 'Week 1 - 2', badge: 'badge-primary' },
      { phase: 'Phase 2: Core Engineering & Frontend Modules', desc: 'Component implementation, integration, and UI polish', time: 'Week 3 - 5', badge: 'badge-primary' },
      { phase: 'Phase 3: QA Testing & Deployment', desc: 'Performance audit, security verification, and release', time: 'Week 6 - 8', badge: 'badge-success' }
    ],
    'ERP Development': [
      { phase: 'Phase 1: Workflow Mapping & Database Schemas', desc: 'Business process documentation and architecture planning', time: 'Week 1 - 4', badge: 'badge-primary' },
      { phase: 'Phase 2: Core Module Development', desc: 'Accounting, inventory, HR, CRM, and workflow engines', time: 'Week 5 - 12', badge: 'badge-primary' },
      { phase: 'Phase 3: Integration, Data Migration & Training', desc: 'Legacy data import, API testing, and employee onboarding', time: 'Week 13 - 16', badge: 'badge-success' }
    ],
    'Brand Development': [
      { phase: 'Phase 1: Discovery & Market Positioning', desc: 'Brand personas, moodboards, and positioning architecture', time: 'Week 1 - 2', badge: 'badge-primary' },
      { phase: 'Phase 2: Visual Identity & Design Tokens', desc: 'Logo identity, typography, color palettes, and iconography', time: 'Week 3 - 4', badge: 'badge-primary' },
      { phase: 'Phase 3: Brand Guidelines & Asset Kits', desc: 'Brand book, corporate stationery, and digital launch kits', time: 'Week 5 - 6', badge: 'badge-success' }
    ],
    'SEO & Marketing': [
      { phase: 'Phase 1: Technical Audit & Keyword Mapping', desc: 'Search console audit, competitor research, and on-page fix', time: 'Week 1 - 2', badge: 'badge-primary' },
      { phase: 'Phase 2: Content Optimization & Backlink Outreach', desc: 'SEO copywriting, authority link building, and meta tuning', time: 'Week 3 - 5', badge: 'badge-primary' },
      { phase: 'Phase 3: Analytics Scaling & Performance Reports', desc: 'Conversion funnel optimization and monthly KPI reporting', time: 'Ongoing', badge: 'badge-success' }
    ],
    'SMM': [
      { phase: 'Phase 1: Channel Audit & Content Strategy', desc: 'Competitor analysis, content pillar matrix, and audience profiling', time: 'Week 1 - 2', badge: 'badge-primary' },
      { phase: 'Phase 2: Creative Production & Asset Creation', desc: 'Reels scripting, graphic design templates, and promotional calendar', time: 'Week 3 - 4', badge: 'badge-primary' },
      { phase: 'Phase 3: Campaign Launch & Community Growth', desc: 'Multi-channel publishing, viral ad boosting, and engagement optimization', time: 'Ongoing', badge: 'badge-success' }
    ],
    'Video Production': [
      { phase: 'Phase 1: Concept, Storyboarding & Scripting', desc: 'Creative treatment, script revisions, and voiceover casting', time: 'Week 1', badge: 'badge-primary' },
      { phase: 'Phase 2: Production & Principal Filming', desc: 'High-res 4K filming, studio lighting, and audio capture', time: 'Week 2 - 3', badge: 'badge-primary' },
      { phase: 'Phase 3: Post-Production & Sound Design', desc: 'Color grading, motion graphics, sound mixing, and final delivery', time: 'Week 4 - 5', badge: 'badge-success' }
    ],
    'AI / ML Solution': [
      { phase: 'Phase 1: Data Pipeline & Model Selection', desc: 'Data cleaning, feature engineering, and foundation LLM benchmarking', time: 'Week 1 - 3', badge: 'badge-primary' },
      { phase: 'Phase 2: Pipeline Development & Fine-Tuning', desc: 'RAG architecture, vector search indexing, and agent orchestration', time: 'Week 4 - 8', badge: 'badge-primary' },
      { phase: 'Phase 3: Deployment, Guardrails & Evaluation', desc: 'Latency optimization, safety guardrail testing, and cloud rollout', time: 'Week 9 - 12', badge: 'badge-success' }
    ]
  };

  function renderExecutionPlan(type) {
    var container = document.getElementById('execution-plan-phases');
    if (!container) return;
    var plan = EXECUTION_PLANS[type] || EXECUTION_PLANS['Website Development'];
    var html = '';
    plan.forEach(function (item) {
      html += '<div style="padding:16px; background:var(--bg); border:1px solid var(--border); border-radius:12px; display:flex; justify-content:space-between; align-items:center;">' +
        '<div>' +
        '<div style="font-weight:700; color:var(--text-1); font-size:14px;">' + item.phase + '</div>' +
        '<div style="font-size:12px; color:var(--text-3); margin-top:2px;">' + item.desc + '</div>' +
        '</div>' +
        '<span class="badge ' + item.badge + '">' + item.time + '</span>' +
        '</div>';
    });
    container.innerHTML = html;
  }

  window.selectTemplate = function (element) {
    document.querySelectorAll('.t-card').forEach(function (el) { el.classList.remove('active'); });
    element.classList.add('active');
    selectedType = element.getAttribute('data-type') || 'Website Development';
    renderExecutionPlan(selectedType);
  };

  // Step 4 Team Member Selection
  window.toggleTeamMember = function (element) {
    element.classList.toggle('active');
    var empId = element.getAttribute('data-member');
    if (element.classList.contains('active')) {
      if (selectedTeam.indexOf(empId) === -1) selectedTeam.push(empId);
    } else {
      var idx = selectedTeam.indexOf(empId);
      if (idx > -1) selectedTeam.splice(idx, 1);
    }
  };

  // Step 5 Managing Responsibility Selection (Optional)
  window.toggleManagerPerson = function (element) {
    var memberId = element.getAttribute('data-member');
    var memberName = element.getAttribute('data-name');

    // If clicking "Unassigned / Team Collective"
    if (!memberId) {
      document.querySelectorAll('.mgr-card').forEach(function (el) { el.classList.remove('active'); });
      element.classList.add('active');
      selectedManagers = [];
      return;
    }

    // Uncheck "Unassigned" card
    var unassignedCard = document.querySelector('.mgr-card[data-member=""]');
    if (unassignedCard) unassignedCard.classList.remove('active');

    // Toggle clicked member card
    element.classList.toggle('active');

    if (element.classList.contains('active')) {
      if (!selectedManagers.some(function (m) { return m.id === memberId; })) {
        selectedManagers.push({ id: memberId, name: memberName });
      }
    } else {
      selectedManagers = selectedManagers.filter(function (m) { return m.id !== memberId; });
    }

    // If no manager is active after toggle, reactivate the Unassigned card
    if (selectedManagers.length === 0 && unassignedCard) {
      unassignedCard.classList.add('active');
    }
  };

  // Step 6 Sales Person Selection (Optional)
  window.selectSalesPerson = function (element) {
    var memberId = element.getAttribute('data-member');
    var memberName = element.getAttribute('data-name');

    if (element.classList.contains('active') && memberId) {
      element.classList.remove('active');
      selectedSalesPerson = null;
      var defaultCard = document.querySelector('.sp-card[data-member=""]');
      if (defaultCard) defaultCard.classList.add('active');
      return;
    }

    document.querySelectorAll('.sp-card').forEach(function (el) { el.classList.remove('active'); });
    element.classList.add('active');
    selectedSalesPerson = memberId ? { id: memberId, name: memberName } : null;
  };

  // Step 7 Review Population
  function populateReview() {
    var elName = document.getElementById('inpName');
    var elClient = document.getElementById('inpClientName');
    var elDate = document.getElementById('inpDate');
    var elBudget = document.getElementById('inpBudget');

    if (document.getElementById('revName')) document.getElementById('revName').textContent = (elName && elName.value) ? elName.value : '--';
    if (document.getElementById('revClient')) {
      var clientVal = (elClient && elClient.value) ? elClient.value : 'None selected';
      if (clientVal === 'Self Project' || currentClientId === 'self-project') {
        document.getElementById('revClient').textContent = 'Self Project (Internal / Verde Labs)';
      } else if (clientVal === 'Demo Projects' || clientVal === 'Demo Project' || currentClientId === 'demo-project') {
        document.getElementById('revClient').textContent = 'Demo Projects (Showcase / Prototype)';
      } else {
        document.getElementById('revClient').textContent = clientVal;
      }
    }
    if (document.getElementById('revService')) document.getElementById('revService').textContent = selectedType || 'Website Development';
    if (document.getElementById('revDate')) document.getElementById('revDate').textContent = (elDate && elDate.value) ? elDate.value : '--';

    if (document.getElementById('revTeam')) {
      var selectedNames = [];
      document.querySelectorAll('.tm-card.active').forEach(function (card) {
        var name = card.getAttribute('data-name');
        if (name) selectedNames.push(name);
      });
      document.getElementById('revTeam').textContent = selectedNames.length ? selectedNames.join(', ') : 'None assigned';
    }

    if (document.getElementById('revManager')) {
      var mgrText = 'Unassigned (Team Collective)';
      if (selectedManagers && selectedManagers.length > 0) {
        mgrText = selectedManagers.map(function (m) { return m.name; }).join(', ');
        var roleVal = document.getElementById('inpManagerRole') ? document.getElementById('inpManagerRole').value.trim() : '';
        if (roleVal) {
          mgrText += ' (' + roleVal + ')';
        }
      }
      document.getElementById('revManager').textContent = mgrText;
    }

    if (document.getElementById('revSalesPerson')) {
      var spName = (selectedSalesPerson && selectedSalesPerson.name) ? selectedSalesPerson.name : 'None (Direct Inbound)';
      var commRate = document.getElementById('inpSalesCommission') ? document.getElementById('inpSalesCommission').value.trim() : '';
      if (commRate && selectedSalesPerson) spName += ' • ' + commRate + '% Commission';
      document.getElementById('revSalesPerson').textContent = spName;
    }

    if (document.getElementById('revBudget')) {
      var b = parseFloat(elBudget ? elBudget.value || 25000 : 25000).toLocaleString('en-IN', { minimumFractionDigits: 2 });
      document.getElementById('revBudget').textContent = '₹' + b;
    }
  }

  // Save Draft
  window.saveDraftWizard = function () {
    var payload = {
      name: document.getElementById('inpName') ? (document.getElementById('inpName').value.trim() || 'Draft Project') : 'Draft Project',
      client: document.getElementById('inpClientName') ? document.getElementById('inpClientName').value : 'Unknown Client',
      category: selectedType,
      dueDate: document.getElementById('inpDate') ? document.getElementById('inpDate').value : '',
      budget: parseFloat(document.getElementById('inpBudget') ? document.getElementById('inpBudget').value : 0),
      team: selectedTeam,
      isDraft: true
    };
    if (document.getElementById('inpDesc') && document.getElementById('inpDesc').value.trim()) {
      payload.notes = document.getElementById('inpDesc').value.trim();
    }
    if (document.getElementById('inpPriority') && document.getElementById('inpPriority').value) {
      payload.priority = document.getElementById('inpPriority').value;
    }
    if (document.getElementById('inpStartDate') && document.getElementById('inpStartDate').value) {
      payload.startDate = document.getElementById('inpStartDate').value;
    }
    if (currentClientId) payload.clientId = currentClientId;

    if (selectedManagers && selectedManagers.length > 0) {
      payload.manager = selectedManagers.map(function (m) { return m.name; }).join(', ');
      payload.managingPerson = selectedManagers[0].name;
      payload.managingPersons = selectedManagers.map(function (m) { return m.name; });
      payload.managerIds = selectedManagers.map(function (m) { return m.id; });
      payload.managerId = selectedManagers[0].id;
      payload.owner = selectedManagers[0].name;
    } else {
      payload.manager = 'Unassigned';
      payload.managingPerson = 'Unassigned';
      payload.managingPersons = [];
      payload.managerIds = [];
    }
    if (document.getElementById('inpManagerRole') && document.getElementById('inpManagerRole').value.trim()) {
      payload.managerRole = document.getElementById('inpManagerRole').value.trim();
    }
    if (document.getElementById('inpManagerScope') && document.getElementById('inpManagerScope').value.trim()) {
      payload.managerScope = document.getElementById('inpManagerScope').value.trim();
    }

    if (selectedSalesPerson) {
      payload.salesPerson = selectedSalesPerson.name;
      payload.salesPersonId = selectedSalesPerson.id;
    }
    if (document.getElementById('inpSalesCommission') && document.getElementById('inpSalesCommission').value) {
      payload.salesCommission = parseFloat(document.getElementById('inpSalesCommission').value);
    }
    if (document.getElementById('inpSalesNotes') && document.getElementById('inpSalesNotes').value.trim()) {
      payload.salesNotes = document.getElementById('inpSalesNotes').value.trim();
    }

    if (window.VerdeServices && window.VerdeServices.Projects) {
      window.VerdeServices.Projects.saveDraft(payload).then(function (res) {
        if (window.VerdeToast) window.VerdeToast.info('Project draft "' + res.name + '" saved to storage.');
        setTimeout(function () {
          window.location.href = '../projects/index.html';
        }, 1000);
      });
    } else {
      if (window.VerdeToast) window.VerdeToast.info('Project draft saved.');
      setTimeout(function () {
        window.location.href = '../projects/index.html';
      }, 1000);
    }
  };

  // Launch Project
  window.launchProject = function () {
    if (window.VERDE_PERMISSIONS && !window.VERDE_PERMISSIONS.can('projects_create')) {
      if (window.VerdeToast) window.VerdeToast.error('Access Denied. You do not have permission to perform this action.');
      return;
    }

    var btn = document.getElementById('btnLaunch');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Launching...';
    }

    var payload = {
      name: document.getElementById('inpName') ? document.getElementById('inpName').value : 'New Project',
      client: document.getElementById('inpClientName') ? document.getElementById('inpClientName').value : 'Unknown Client',
      category: selectedType,
      dueDate: document.getElementById('inpDate') ? document.getElementById('inpDate').value : '2026-08-30',
      budget: parseFloat(document.getElementById('inpBudget') ? document.getElementById('inpBudget').value : 25000),
      team: selectedTeam
    };
    if (document.getElementById('inpDesc') && document.getElementById('inpDesc').value.trim()) {
      payload.notes = document.getElementById('inpDesc').value.trim();
    }
    if (document.getElementById('inpPriority') && document.getElementById('inpPriority').value) {
      payload.priority = document.getElementById('inpPriority').value;
    }
    if (document.getElementById('inpStartDate') && document.getElementById('inpStartDate').value) {
      payload.startDate = document.getElementById('inpStartDate').value;
    }
    if (currentClientId) payload.clientId = currentClientId;

    if (selectedManagers && selectedManagers.length > 0) {
      payload.manager = selectedManagers.map(function (m) { return m.name; }).join(', ');
      payload.managingPerson = selectedManagers[0].name;
      payload.managingPersons = selectedManagers.map(function (m) { return m.name; });
      payload.managerIds = selectedManagers.map(function (m) { return m.id; });
      payload.managerId = selectedManagers[0].id;
      payload.owner = selectedManagers[0].name;
    } else {
      payload.manager = 'Unassigned';
      payload.managingPerson = 'Unassigned';
      payload.managingPersons = [];
      payload.managerIds = [];
    }
    if (document.getElementById('inpManagerRole') && document.getElementById('inpManagerRole').value.trim()) {
      payload.managerRole = document.getElementById('inpManagerRole').value.trim();
    }
    if (document.getElementById('inpManagerScope') && document.getElementById('inpManagerScope').value.trim()) {
      payload.managerScope = document.getElementById('inpManagerScope').value.trim();
    }

    if (selectedSalesPerson) {
      payload.salesPerson = selectedSalesPerson.name;
      payload.salesPersonId = selectedSalesPerson.id;
    }
    if (document.getElementById('inpSalesCommission') && document.getElementById('inpSalesCommission').value) {
      payload.salesCommission = parseFloat(document.getElementById('inpSalesCommission').value);
    }
    if (document.getElementById('inpSalesNotes') && document.getElementById('inpSalesNotes').value.trim()) {
      payload.salesNotes = document.getElementById('inpSalesNotes').value.trim();
    }

    var plan = EXECUTION_PLANS[selectedType] || EXECUTION_PLANS['Website Development'];
    payload.milestones = plan.map(function (item, idx) {
      return {
        id: 'MS-' + Date.now() + '-' + (idx + 1),
        title: item.phase,
        description: item.desc,
        status: 'Pending',
        dueDate: payload.dueDate
      };
    });

    if (window.VerdeServices && window.VerdeServices.Projects) {
      window.VerdeServices.Projects.createProject(payload).then(function (res) {
        if (currentClientId && currentClientId !== 'self-project' && currentClientId !== 'demo-project' && window.VerdeServices.Crm) {
          window.VerdeServices.Crm.getClientById(currentClientId).then(function (clientData) {
            if (clientData) {
              var acts = clientData.activities || [];
              acts.push({ id: 'ACT-' + Date.now(), action: 'Project Created', details: res.name, user: window.VerdeMockData ? window.VerdeMockData.user.name : 'System', date: new Date().toISOString() });
              window.VerdeServices.Crm.updateClient(currentClientId, { activities: acts }).then(function () {
                if (window.VerdeToast) window.VerdeToast.success('Project "' + res.name + '" created successfully!');
                setTimeout(function () { window.location.href = '../projects/index.html'; }, 1200);
              });
            } else {
              if (window.VerdeToast) window.VerdeToast.success('Project "' + res.name + '" created successfully!');
              setTimeout(function () { window.location.href = '../projects/index.html'; }, 1200);
            }
          }).catch(function () {
            if (window.VerdeToast) window.VerdeToast.success('Project "' + res.name + '" created successfully!');
            setTimeout(function () { window.location.href = '../projects/index.html'; }, 1200);
          });
        } else {
          if (window.VerdeToast) window.VerdeToast.success('Project "' + res.name + '" created successfully!');
          setTimeout(function () { window.location.href = '../projects/index.html'; }, 1200);
        }
      }).catch(function (err) {
        console.error("Project launch failed:", err);
        if (window.VerdeToast) window.VerdeToast.error('Failed to create project: ' + (err.message || 'Unknown error'));
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Launch Project';
        }
      });
    } else {
      if (window.VerdeToast) window.VerdeToast.success('Project created successfully!');
      setTimeout(function () {
        window.location.href = '../projects/index.html';
      }, 1200);
    }
  };

  var currentClientId = null;
  var allClients = [];

  // Handle Client Dropdown UI
  function setupClientDropdown() {
    var selectBox = document.getElementById('customClientSelect');
    if (!selectBox) return;

    selectBox.addEventListener('click', function (e) {
      if (e.target.id === 'clientSelectSearch') return;
      var dropdown = selectBox.querySelector('.verde-select-dropdown');
      var isClosed = dropdown.style.display === 'none';
      if (isClosed) {
        dropdown.style.display = 'block';
        document.getElementById('clientSelectSearch').focus();
      } else {
        dropdown.style.display = 'none';
      }
    });

    document.addEventListener('click', function (e) {
      if (!selectBox.contains(e.target)) {
        selectBox.querySelector('.verde-select-dropdown').style.display = 'none';
      }
    });
  }

  window.filterClientSelect = function () {
    var searchInput = document.getElementById('clientSelectSearch');
    if (!searchInput) return;
    var query = searchInput.value.toLowerCase().trim();
    document.querySelectorAll('.client-option-item').forEach(function (el) {
      var text = el.textContent.toLowerCase();
      el.style.display = text.includes(query) ? 'flex' : 'none';
    });
    var crmHeader = document.getElementById('clientSelectCrmHeader');
    if (crmHeader) {
      crmHeader.style.display = query ? 'none' : 'block';
    }
  };

  window.selectClientOption = function (id, name) {
    currentClientId = id;
    document.getElementById('inpClientId').value = id;
    document.getElementById('inpClientName').value = name;

    var valEl = document.getElementById('clientSelectValue');
    if (id === 'self-project') {
      valEl.innerHTML = '<span style="display:inline-flex; align-items:center; gap:6px;">Self Project <span style="font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px; background:var(--primary); color:#fff; text-transform:uppercase;">Internal</span></span>';
    } else if (id === 'demo-project') {
      valEl.innerHTML = '<span style="display:inline-flex; align-items:center; gap:6px;">Demo Projects <span style="font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px; background:#f59e0b; color:#fff; text-transform:uppercase;">Demo</span></span>';
    } else {
      valEl.textContent = name;
    }
    valEl.style.color = 'var(--text-1)';
    valEl.style.fontWeight = '700';

    var dropdown = document.querySelector('#customClientSelect .verde-select-dropdown');
    if (dropdown) dropdown.style.display = 'none';
    var selectBox = document.getElementById('customClientSelect');
    if (selectBox) selectBox.style.borderColor = 'var(--border)'; // Clear error state if any
  };

  function renderClientOptions(prefillCompany) {
    var container = document.getElementById('clientSelectOptions');
    if (!container) return;

    var activeClients = allClients.filter(function (c) { return c.status === 'Active'; });

    var html = '';

    // 1. Self Project (In-House) Option
    html += '<div class="client-option-item" data-client-id="self-project" onclick="selectClientOption(\'self-project\', \'Self Project\')" style="display:flex; align-items:center; gap:12px; padding:10px 12px; cursor:pointer; border-radius:8px; background:rgba(37,99,235,0.06); border:1px dashed var(--primary); margin-bottom:6px; transition:all 0.2s ease;">' +
      '<div class="proj-avatar" style="width:30px; height:30px; font-size:11px; font-weight:800; background:linear-gradient(135deg, var(--primary), #6366f1); color:#fff; display:flex; align-items:center; justify-content:center; border-radius:50%; flex-shrink:0; box-shadow:0 2px 6px rgba(37,99,235,0.25);">' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2L2 7l10 5 10-5-10-5z"></path><path d="M2 17l10 5 10-5"></path><path d="M2 12l10 5 10-5"></path></svg>' +
      '</div>' +
      '<div style="flex:1;">' +
      '<div style="display:flex; align-items:center; gap:6px;">' +
      '<span style="font-size:13px; font-weight:700; color:var(--text-1);">Self Project</span>' +
      '<span style="font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px; background:var(--primary); color:#fff; text-transform:uppercase; letter-spacing:0.5px;">Internal</span>' +
      '</div>' +
      '<div style="font-size:11px; color:var(--text-3);">Verde Labs &bull; Internal Development / In-House</div>' +
      '</div>' +
      '</div>';

    // 2. Demo Projects Option
    html += '<div class="client-option-item" data-client-id="demo-project" onclick="selectClientOption(\'demo-project\', \'Demo Projects\')" style="display:flex; align-items:center; gap:12px; padding:10px 12px; cursor:pointer; border-radius:8px; background:rgba(245,158,11,0.06); border:1px dashed #f59e0b; margin-bottom:6px; transition:all 0.2s ease;">' +
      '<div class="proj-avatar" style="width:30px; height:30px; font-size:11px; font-weight:800; background:linear-gradient(135deg, #f59e0b, #d97706); color:#fff; display:flex; align-items:center; justify-content:center; border-radius:50%; flex-shrink:0; box-shadow:0 2px 6px rgba(245,158,11,0.25);">' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>' +
      '</div>' +
      '<div style="flex:1;">' +
      '<div style="display:flex; align-items:center; gap:6px;">' +
      '<span style="font-size:13px; font-weight:700; color:var(--text-1);">Demo Projects</span>' +
      '<span style="font-size:10px; font-weight:700; padding:1px 6px; border-radius:4px; background:#f59e0b; color:#fff; text-transform:uppercase; letter-spacing:0.5px;">Demo</span>' +
      '</div>' +
      '<div style="font-size:11px; color:var(--text-3);">Verde Labs &bull; Client Showcase / Prototype Demo</div>' +
      '</div>' +
      '</div>';

    // 3. External CRM Clients
    if (activeClients.length > 0) {
      html += '<div id="clientSelectCrmHeader" style="font-size:10px; font-weight:700; color:var(--text-3); text-transform:uppercase; letter-spacing:0.5px; padding:6px 8px 2px 8px; margin-top:2px;">External CRM Clients</div>';
      activeClients.forEach(function (c) {
        var safeComp = (c.company || 'Client').replace(/'/g, "\\'");
        var initials = (c.company || 'CL').substring(0, 2).toUpperCase();
        html += '<div class="client-option-item" data-client-id="' + c.id + '" onclick="selectClientOption(\'' + c.id + '\', \'' + safeComp + '\')" style="display:flex; align-items:center; gap:12px; padding:8px 12px; cursor:pointer; border-radius:6px; transition:background 0.15s ease;">' +
          '<div class="proj-avatar" style="width:28px; height:28px; font-size:11px; background:var(--primary); color:#fff; display:flex; align-items:center; justify-content:center; border-radius:50%; flex-shrink:0;">' + initials + '</div>' +
          '<div style="flex:1;">' +
          '<div style="font-size:13px; font-weight:700; color:var(--text-1);">' + (c.company || 'Unknown') + '</div>' +
          '<div style="font-size:11px; color:var(--text-3);">' + (c.contactPerson || 'Contact') + ' &bull; ' + (c.industry || 'General') + '</div>' +
          '</div>' +
          '</div>';
      });
    } else if (allClients.length > 0) {
      html += '<div style="padding:8px; font-size:12px; color:var(--text-3); text-align:center;">No active CRM clients found.</div>';
    }

    container.innerHTML = html;

    // Add hover styles dynamically
    document.querySelectorAll('.client-option-item').forEach(function (el) {
      var cId = el.getAttribute('data-client-id');
      el.addEventListener('mouseover', function () {
        if (cId === 'self-project') this.style.background = 'rgba(37,99,235,0.12)';
        else if (cId === 'demo-project') this.style.background = 'rgba(245,158,11,0.12)';
        else this.style.background = 'var(--bg-2)';
      });
      el.addEventListener('mouseout', function () {
        if (cId === 'self-project') this.style.background = 'rgba(37,99,235,0.06)';
        else if (cId === 'demo-project') this.style.background = 'rgba(245,158,11,0.06)';
        else this.style.background = 'transparent';
      });
    });

    // Handle Prefill
    if (prefillCompany === 'Self Project' || currentClientId === 'self-project') {
      window.selectClientOption('self-project', 'Self Project');
    } else if (prefillCompany === 'Demo Projects' || prefillCompany === 'Demo Project' || currentClientId === 'demo-project') {
      window.selectClientOption('demo-project', 'Demo Projects');
    } else if (prefillCompany) {
      var matched = activeClients.find(function (c) { return c.company === prefillCompany || c.id === currentClientId; });
      if (matched) {
        window.selectClientOption(matched.id, matched.company);
      }
    }
  }

  function loadTeamMembers() {
    var container = document.getElementById('project-team-members');
    if (!container) return;

    if (window.VerdeServices && window.VerdeServices.Team && typeof window.VerdeServices.Team.getMembers === 'function') {
      window.VerdeServices.Team.getMembers().then(function (members) {
        if (!members || members.length === 0) {
          container.innerHTML = '<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--text-3); font-size: 14px;">No team members available.</div>';
          return;
        }

        var html = '';
        members.forEach(function (m) {
          var isActive = selectedTeam.indexOf(m.id) > -1 ? ' active' : '';
          var role = m.role || m.department || 'Team Member';
          var name = m.name || m.displayName || 'Unknown';
          var initials = m.initials || name.substring(0, 2).toUpperCase();
          var bg = m.avatarBg || 'var(--primary)';
          var workStr = '';
          if (m.workload || m.activeProjects !== undefined) {
            workStr = 'Workload: ' + (m.workload || '0%') + (m.activeProjects !== undefined ? ' (' + m.activeProjects + ' Active Projects)' : '');
          }

          html += '<div class="tm-card' + isActive + '" onclick="toggleTeamMember(this)" data-member="' + m.id + '" data-name="' + name + '">';
          html += '  <div class="tm-av" style="background:' + bg + ';">' + initials + '</div>';
          html += '  <div class="tm-info">';
          html += '    <div class="tm-name">' + name + '</div>';
          html += '    <div class="tm-role">' + role + '</div>';
          if (workStr) {
            html += '    <div class="tm-workload" style="font-size:11px; color:var(--text-3); margin-top:2px;">' + workStr + '</div>';
          }
          html += '  </div>';
          html += '</div>';
        });
        // Populate Step 4: Execution Team
        container.innerHTML = html;

        // Populate Step 5: Managing Responsibility (Optional)
        var mgrContainer = document.getElementById('manager-person-members');
        if (mgrContainer) {
          var mgrHtml = '';

          // None Option (Unassigned / Team Collective)
          var isNoneMgrActive = (!selectedManagers || selectedManagers.length === 0) ? ' active' : '';
          mgrHtml += '<div class="mgr-card' + isNoneMgrActive + '" onclick="toggleManagerPerson(this)" data-member="" data-name="" style="border:1px dashed var(--border);">';
          mgrHtml += '  <div class="tm-av" style="background:var(--surface-2); color:var(--text-3); border:1px dashed var(--border);"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line></svg></div>';
          mgrHtml += '  <div class="tm-info">';
          mgrHtml += '    <div class="tm-name">Unassigned / Team Collective</div>';
          mgrHtml += '    <div class="tm-role">Shared ownership across execution team</div>';
          mgrHtml += '  </div>';
          mgrHtml += '</div>';

          members.forEach(function (m) {
            var isMgrActive = (selectedManagers && selectedManagers.some(function (sel) { return sel.id === m.id; })) ? ' active' : '';
            var role = m.role || m.department || 'Team Member';
            var name = m.name || m.displayName || 'Unknown';
            var initials = m.initials || name.substring(0, 2).toUpperCase();
            var bg = m.avatarBg || 'var(--primary)';

            mgrHtml += '<div class="mgr-card' + isMgrActive + '" onclick="toggleManagerPerson(this)" data-member="' + m.id + '" data-name="' + name + '">';
            mgrHtml += '  <div class="tm-av" style="background:' + bg + ';">' + initials + '</div>';
            mgrHtml += '  <div class="tm-info">';
            mgrHtml += '    <div class="tm-name">' + name + '</div>';
            mgrHtml += '    <div class="tm-role">' + role + '</div>';
            mgrHtml += '  </div>';
            mgrHtml += '</div>';
          });
          mgrContainer.innerHTML = mgrHtml;
        }

        // Populate Step 6: Sales Representative (Optional)
        var spContainer = document.getElementById('sales-person-members');
        if (spContainer) {
          var spHtml = '';

          // None Option (Direct Inbound)
          var isNoneActive = !selectedSalesPerson ? ' active' : '';
          spHtml += '<div class="sp-card' + isNoneActive + '" onclick="selectSalesPerson(this)" data-member="" data-name="" style="border:1px dashed var(--border);">';
          spHtml += '  <div class="tm-av" style="background:var(--surface-2); color:var(--text-3); border:1px dashed var(--border);"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></div>';
          spHtml += '  <div class="tm-info">';
          spHtml += '    <div class="tm-name">Direct Inbound / Self-Sourced</div>';
          spHtml += '    <div class="tm-role">No individual sales attribution</div>';
          spHtml += '  </div>';
          spHtml += '</div>';

          members.forEach(function (m) {
            var isSpActive = (selectedSalesPerson && selectedSalesPerson.id === m.id) ? ' active' : '';
            var role = m.role || m.department || 'Team Member';
            var name = m.name || m.displayName || 'Unknown';
            var initials = m.initials || name.substring(0, 2).toUpperCase();
            var bg = m.avatarBg || 'var(--primary)';

            spHtml += '<div class="sp-card' + isSpActive + '" onclick="selectSalesPerson(this)" data-member="' + m.id + '" data-name="' + name + '">';
            spHtml += '  <div class="tm-av" style="background:' + bg + ';">' + initials + '</div>';
            spHtml += '  <div class="tm-info">';
            spHtml += '    <div class="tm-name">' + name + '</div>';
            spHtml += '    <div class="tm-role">' + role + '</div>';
            spHtml += '  </div>';
            spHtml += '</div>';
          });
          spContainer.innerHTML = spHtml;
        }
      }).catch(function (e) {
        container.innerHTML = '<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--danger); font-size: 14px;">Unable to load team members.</div>';
        var mgrContainer = document.getElementById('manager-person-members');
        if (mgrContainer) mgrContainer.innerHTML = '<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--danger); font-size: 14px;">Unable to load team members.</div>';
        var spContainer = document.getElementById('sales-person-members');
        if (spContainer) spContainer.innerHTML = '<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--danger); font-size: 14px;">Unable to load team members.</div>';
      });
    } else {
      container.innerHTML = '<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--danger); font-size: 14px;">Unable to load team members.</div>';
      var mgrContainer = document.getElementById('manager-person-members');
      if (mgrContainer) mgrContainer.innerHTML = '<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--danger); font-size: 14px;">Unable to load team members.</div>';
      var spContainer = document.getElementById('sales-person-members');
      if (spContainer) spContainer.innerHTML = '<div style="grid-column: 1 / -1; padding: 24px; text-align: center; color: var(--danger); font-size: 14px;">Unable to load team members.</div>';
    }
  }

  // Init
  function initWizard() {
    setupClientDropdown();

    var prefillCompany = null;
    var prefillStr = sessionStorage.getItem('verde_prefill_project');
    if (prefillStr) {
      try {
        var prefill = JSON.parse(prefillStr);
        prefillCompany = prefill.company || prefill.client || null;
        if (prefill.clientId) currentClientId = prefill.clientId;
        sessionStorage.removeItem('verde_prefill_project');
      } catch (e) { }
    }
    // Render initial dropdown immediately (Self Project ready right away)
    renderClientOptions(prefillCompany);

    if (window.VerdeServices && window.VerdeServices.Crm) {
      window.VerdeServices.Crm.getClients().then(function (clients) {
        allClients = clients || [];
        renderClientOptions(prefillCompany);
      });
    }

    renderExecutionPlan(selectedType);
    loadTeamMembers();
    renderStepper();
  }

  function refreshWizardCloudOptions() {
    if (!document.getElementById('stepper')) return;
    if (window.VerdeServices && window.VerdeServices.Crm) {
      window.VerdeServices.Crm.getClients().then(function (clients) {
        allClients = clients || [];
        renderClientOptions(null);
      });
    }
    loadTeamMembers();
  }

  window.addEventListener('verde:supabase-ready', refreshWizardCloudOptions);
  window.addEventListener('verde:employees-updated', function () {
    if (document.getElementById('stepper')) loadTeamMembers();
  });
  window.addEventListener('verde:clients-updated', function () {
    if (document.getElementById('stepper')) refreshWizardCloudOptions();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWizard);
  } else {
    initWizard();
  }

})();