import re

with open(r'c:\verde studios\verde labs erp\app\workspace\workspace.js', 'r', encoding='utf-8') as f:
    content = f.read()

replacement = '''          if(!dExists) deptSelect.innerHTML += '<option value=\"' + esc(emp.department) + '\">' + esc(emp.department) + '</option>';
          deptSelect.value = emp.department;
          deptSelect.disabled = true;
          
          var btn = document.getElementById('prov-save-btn');
          if(btn) btn.disabled = false;'''

pattern = r'          if\(\!dExists\) deptSelect\.innerHTML \+\= \'<option value=\"\' \+ esc\(emp\.department\) \+ \'\">\' \+ esc\(emp\.department\) \+ \'</option>\';\n          deptSelect\.value = emp\.department;\n          deptSelect\.disabled = true;'

content = re.sub(pattern, replacement, content, flags=re.DOTALL)

with open(r'c:\verde studios\verde labs erp\app\workspace\workspace.js', 'w', encoding='utf-8') as f:
    f.write(content)
