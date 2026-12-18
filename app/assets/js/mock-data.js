/* ==========================================================================
   VERDE OS — CENTRALIZED MOCK DATASET
   Single Source of Truth for VERDE LABS
   ========================================================================== */

(function () {
  'use strict';

  window.VerdeMockData = {
    user: {
      id: 'USR-001',
      name: 'Shahim KP',
      email: 'shahim091@gmail.com',
      role: 'SuperAdmin',
      avatar: 'SK',
      department: 'Executive',
      status: 'Active'
    },

    employees: [
      { id: 'EMP-001', name: 'Shahim KP', role: 'Managing Director', department: 'Executive', initials: 'SK', avatarBg: 'var(--primary)', status: 'Online', workload: '0%', email: 'shahim091@gmail.com' }
    ],

    clients: [],
    partners: [],
    leads: [],
    projects: [],
    tasks: [],
    invoices: [],
    meetings: [],
    reports: [],
    notifications: []
  };

})();
