import re

with open('c:/verde studios/verde labs erp/app/crm/script.js', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Add Edit/Delete buttons to Lead Details Modal
old_header = '''        var html = 
          '<div class="modal-content" style="max-width:650px; max-height:90vh; overflow-y:auto;">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
              '<h3 style="font-size:20px; font-weight:800; color:var(--text-1); margin:0;">Lead: ' + lead.name + '</h3>' +
              '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">o </button>' +
            '</div>' +'''

new_header = '''        var html = 
          '<div class="modal-content" style="max-width:650px; max-height:90vh; overflow-y:auto;">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">' +
              '<h3 style="font-size:20px; font-weight:800; color:var(--text-1); margin:0;">Lead: ' + lead.name + '</h3>' +
              '<div style="display:flex; gap:8px;">' +
                '<button class="btn btn-ghost btn-sm" style="color:var(--primary);" onclick="window.editLead(\\'' + lead.id + '\\')">Edit</button>' +
                '<button class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="window.deleteLead(\\'' + lead.id + '\\')">Delete</button>' +
                '<button class="modal-close-btn btn btn-ghost btn-sm" style="font-size:16px;">o </button>' +
              '</div>' +
            '</div>' +'''

content = content.replace(old_header, new_header)

with open('c:/verde studios/verde labs erp/app/crm/script.js', 'w', encoding='utf-8') as f:
    f.write(content)
print('Replaced header')
