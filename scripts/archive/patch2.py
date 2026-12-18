import json

with open('c:/verde studios/verde labs erp/app/crm/script.js', 'r', encoding='utf-8') as f:
    content = f.read()

new_functions = '''
  // --- LEAD OPTIONS ---
  window.editLead = function(leadId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    var lead = currentLeads.find(function(l) { return l.id === leadId; });
    if (!lead) return;

    var overlay = document.querySelector('.modal-overlay.active');
    if (overlay) {
      overlay.classList.remove('active');
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    }
    
    var newOverlay = document.createElement('div');
    newOverlay.className = 'modal-overlay active';

    var formHtml = 
      '<div class="modal-content" style="max-width:600px;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
          '<h3 style="font-size:18px; font-weight:800; color:var(--text-1); margin:0;">Edit Lead</h3>' +
          '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">?</button>' +
        '</div>' +
        '<div style="display:flex; flex-direction:column; gap:16px; margin-bottom:24px;">' +
          '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
            '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Lead Name / Title *</label><input type="text" id="edit-lead-name" class="form-input" value="' + (lead.name || '') + '" /></div>' +
            '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Company *</label><input type="text" id="edit-lead-company" class="form-input" value="' + (lead.company || '') + '" /></div>' +
          '</div>' +
          '<div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:16px;">' +
            '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Contact Person *</label><input type="text" id="edit-lead-contact" class="form-input" value="' + (lead.contactPerson || '') + '" /></div>' +
            '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Email</label><input type="email" id="edit-lead-email" class="form-input" value="' + (lead.email || '') + '" /></div>' +
            '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Phone</label><input type="text" id="edit-lead-phone" class="form-input" value="' + (lead.phone || '') + '" /></div>' +
          '</div>' +
          '<div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">' +
            '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Deal Value (?)</label><input type="number" id="edit-lead-value" class="form-input" value="' + (lead.value || 0) + '" /></div>' +
            '<div><label style="display:block; font-size:12px; font-weight:600; color:var(--text-3); margin-bottom:4px;">Source</label><input type="text" id="edit-lead-source" class="form-input" value="' + (lead.source || '') + '" /></div>' +
          '</div>' +
        '</div>' +
        '<div style="display:flex; justify-content:flex-end; gap:12px;">' +
          '<button class="modal-close-btn btn btn-ghost btn-sm" style="border:1px solid var(--border);">Cancel</button>' +
          '<button id="btn-save-edit-lead" class="btn btn-primary btn-sm">Save Changes</button>' +
        '</div>' +
      '</div>';
    
    newOverlay.innerHTML = formHtml;

    newOverlay.querySelectorAll('.modal-close-btn').forEach(function(btn) {
      btn.addEventListener('click', function() {
        newOverlay.classList.remove('active');
        setTimeout(function() { if (newOverlay.parentNode) newOverlay.parentNode.removeChild(newOverlay); }, 200);
      });
    });

    newOverlay.querySelector('#btn-save-edit-lead').addEventListener('click', function() {
      var n = document.getElementById('edit-lead-name').value.trim();
      var c = document.getElementById('edit-lead-company').value.trim();
      var p = document.getElementById('edit-lead-contact').value.trim();
      if (!n || !c || !p) {
        if (window.VerdeToast) window.VerdeToast.error('Please fill required fields.');
        return;
      }
      
      var data = {
        name: n,
        company: c,
        contactPerson: p,
        email: document.getElementById('edit-lead-email').value.trim(),
        phone: document.getElementById('edit-lead-phone').value.trim(),
        value: parseFloat(document.getElementById('edit-lead-value').value) || 0,
        source: document.getElementById('edit-lead-source').value.trim()
      };
      
      window.VerdeServices.Crm.updateLead(lead.id, data).then(function(res) {
        if (window.VerdeToast) window.VerdeToast.success('Lead updated successfully!');
        newOverlay.classList.remove('active');
        setTimeout(function() { if (newOverlay.parentNode) newOverlay.parentNode.removeChild(newOverlay); }, 200);
        if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
      }).catch(function(err) {
        if (window.VerdeToast) window.VerdeToast.error('Failed to update lead: ' + err.message);
      });
    });

    document.body.appendChild(newOverlay);
  };

  window.deleteLead = function(leadId) {
    if (!checkCrmWritePermission()) {
      if (window.VerdeToast) window.VerdeToast.error('Permission denied.');
      return;
    }
    if (window.VerdeModal && window.VerdeModal.delete) {
      window.VerdeModal.delete(
        'Delete Lead',
        'Are you sure you want to delete this lead? This action is a soft-delete.',
        function() {
          window.VerdeServices.Crm.deleteLead(leadId).then(function() {
            var overlay = document.querySelector('.modal-overlay.active');
            if (overlay) {
              overlay.classList.remove('active');
              setTimeout(function() { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
            }
            if (window.VerdeToast) window.VerdeToast.success('Lead deleted successfully.');
            if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
          });
        }
      );
    } else {
      if (confirm('Are you sure you want to delete this lead?')) {
        window.VerdeServices.Crm.deleteLead(leadId).then(function() {
          var overlay = document.querySelector('.modal-overlay.active');
          if (overlay) {
            overlay.classList.remove('active');
            setTimeout(function() { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 200);
          }
          if (window.VerdeToast) window.VerdeToast.success('Lead deleted successfully.');
          if (window.syncDashboardWithCRM) window.syncDashboardWithCRM();
        });
      }
    }
  };

'''

insertion_point = "  // ==========================================\n  // CLIENT DETAILS & MODALS\n  // =========================================="
content = content.replace(insertion_point, new_functions + insertion_point)

with open('c:/verde studios/verde labs erp/app/crm/script.js', 'w', encoding='utf-8') as f:
    f.write(content)

print("Added functions")
