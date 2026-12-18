/* ==========================================================================
   VERDE OS — ROLE HANDLING & PERMISSIONS SYSTEM
   Prepares frontend authorization matrix for Spring Boot Security
   ========================================================================== */

(function () {
  'use strict';

  var rolePermissions = {
    Admin: [
      'workspace.read', 'workspace.write', 'workspace.admin',
      'projects.read', 'projects.write', 'projects.delete',
      'tasks.read', 'tasks.write', 'tasks.delete',
      'crm.read', 'crm.write', 'crm.delete',
      'finance.read', 'finance.write',
      'reports.read', 'reports.create',
      'datas.read', 'datas.write', 'datas.manage',
      'team.manage', 'settings.manage', 'ai.access',
      'admin.read', 'admin.write', 'admin.manage', 'admin.access'
    ],

    Manager: [
      'workspace.read',
      'projects.read', 'projects.write',
      'tasks.read', 'tasks.write',
      'crm.read', 'crm.write',
      'reports.read', 'reports.create',
      'datas.read', 'datas.write',
      'team.read', 'ai.access'
    ],

    Employee: [
      'workspace.read',
      'projects.read',
      'tasks.read', 'tasks.write',
      'crm.read',
      'reports.read',
      'datas.read', 'datas.write',
      'ai.access'
    ],

    Client: [
      'projects.read',
      'tasks.read'
    ]
  };

  // Executive and leadership role mappings
  rolePermissions.SuperAdmin = rolePermissions.Admin;
  rolePermissions.CEO = rolePermissions.Admin;
  rolePermissions['Co-Founder'] = rolePermissions.Admin;
  rolePermissions['Managing Director'] = rolePermissions.Admin;
  rolePermissions.CTO = rolePermissions.Admin;
  rolePermissions.Executive = rolePermissions.Admin;
  rolePermissions.Lead = rolePermissions.Manager;
  rolePermissions.Member = rolePermissions.Employee;

  window.VerdePermissions = {
    getRole: function () {
      if (window.VERDE_SESSION && typeof window.VERDE_SESSION.getUser === 'function') {
        var u = window.VERDE_SESSION.getUser();
        if (u && u.role) return u.role;
      }
      var user = window.VerdeState ? window.VerdeState.get('user') : null;
      return (user && user.role) ? user.role : 'Member';
    },

    hasPermission: function (permission) {
      if (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.can === 'function') {
        if (window.VERDE_PERMISSIONS.can(permission)) return true;
        var actionKey = permission.replace('.', '_');
        if (window.VERDE_PERMISSIONS.can(actionKey)) return true;

        // Semantic mapping for module.write and module.read actions
        if (permission === 'crm.write' && (
          window.VERDE_PERMISSIONS.can('crm_create') ||
          window.VERDE_PERMISSIONS.can('crm_edit') ||
          window.VERDE_PERMISSIONS.can('crm_delete') ||
          window.VERDE_PERMISSIONS.can('crm_write')
        )) return true;

        if (permission === 'crm.read' && (
          window.VERDE_PERMISSIONS.can('crm_view') ||
          window.VERDE_PERMISSIONS.can('crm_read')
        )) return true;

        if (permission === 'finance.write' && (
          window.VERDE_PERMISSIONS.can('finance_create') ||
          window.VERDE_PERMISSIONS.can('finance_edit') ||
          window.VERDE_PERMISSIONS.can('finance_delete') ||
          window.VERDE_PERMISSIONS.can('finance_write')
        )) return true;

        if (permission === 'finance.read' && (
          window.VERDE_PERMISSIONS.can('finance_view') ||
          window.VERDE_PERMISSIONS.can('finance_read')
        )) return true;

        if (permission === 'projects.write' && (
          window.VERDE_PERMISSIONS.can('projects_create') ||
          window.VERDE_PERMISSIONS.can('projects_edit') ||
          window.VERDE_PERMISSIONS.can('projects_write')
        )) return true;

        if (permission === 'projects.delete' && window.VERDE_PERMISSIONS.can('projects_delete')) return true;
        if (permission === 'projects.read' && (window.VERDE_PERMISSIONS.can('projects_view') || window.VERDE_PERMISSIONS.can('projects_read'))) return true;

        if (permission === 'tasks.write' && (
          window.VERDE_PERMISSIONS.can('tasks_create') ||
          window.VERDE_PERMISSIONS.can('tasks_edit') ||
          window.VERDE_PERMISSIONS.can('tasks_write')
        )) return true;

        if (permission === 'tasks.delete' && window.VERDE_PERMISSIONS.can('tasks_delete')) return true;
        if (permission === 'tasks.read' && (window.VERDE_PERMISSIONS.can('tasks_view') || window.VERDE_PERMISSIONS.can('tasks_read'))) return true;

        if (permission === 'team.manage' && (
          window.VERDE_PERMISSIONS.can('team_add') ||
          window.VERDE_PERMISSIONS.can('team_edit') ||
          window.VERDE_PERMISSIONS.can('team_remove') ||
          window.VERDE_PERMISSIONS.can('team_manage')
        )) return true;

        if (permission === 'team.read' && (window.VERDE_PERMISSIONS.can('team_view') || window.VERDE_PERMISSIONS.can('team_read'))) return true;

        if (permission === 'workspace.write' && (
          window.VERDE_PERMISSIONS.can('workspace_create') ||
          window.VERDE_PERMISSIONS.can('workspace_edit') ||
          window.VERDE_PERMISSIONS.can('workspace_perms') ||
          window.VERDE_PERMISSIONS.can('workspace_dept') ||
          window.VERDE_PERMISSIONS.can('workspace_write')
        )) return true;

        if (permission === 'reports.create' && (window.VERDE_PERMISSIONS.can('reports_export') || window.VERDE_PERMISSIONS.can('reports_create'))) return true;
        if (permission === 'reports.read' && (window.VERDE_PERMISSIONS.can('reports_view') || window.VERDE_PERMISSIONS.can('reports_read'))) return true;
        if (permission === 'datas.manage' && window.VERDE_PERMISSIONS.can('datas_manage')) return true;
        if (permission === 'datas.write' && (window.VERDE_PERMISSIONS.can('datas_create') || window.VERDE_PERMISSIONS.can('datas_edit') || window.VERDE_PERMISSIONS.can('datas_write'))) return true;
        if (permission === 'datas.read' && (window.VERDE_PERMISSIONS.can('datas_view') || window.VERDE_PERMISSIONS.can('datas_read'))) return true;
        if (permission === 'settings.manage' && (window.VERDE_PERMISSIONS.can('settings_edit') || window.VERDE_PERMISSIONS.can('settings_manage'))) return true;
      }
      var role = this.getRole();
      var allowed = rolePermissions[role] || [];
      return allowed.indexOf(permission) !== -1;
    },

    canManageTeam: function () {
      if (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.can === 'function') {
        return window.VERDE_PERMISSIONS.can('team_edit') || window.VERDE_PERMISSIONS.can('team.manage');
      }
      return this.hasPermission('team.manage');
    },

    canManageFinance: function () {
      if (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.can === 'function') {
        return window.VERDE_PERMISSIONS.can('finance_create') || window.VERDE_PERMISSIONS.can('finance_edit');
      }
      return this.hasPermission('finance.write');
    },

    canDeleteProject: function () {
      if (window.VERDE_PERMISSIONS && typeof window.VERDE_PERMISSIONS.can === 'function') {
        return window.VERDE_PERMISSIONS.can('projects_delete');
      }
      return this.hasPermission('projects.delete');
    }
  };

})();
