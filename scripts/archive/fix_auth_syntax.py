with open(r'c:\verde studios\verde labs erp\app\auth\index.html', 'r', encoding='utf-8') as f:
    lines = f.readlines()

out_lines = []
skip = False
for line in lines:
    if "btn.innerHTML = '<span class=\"btn-spinner\" style=\"display:block\"></span>';" in line:
        skip = True
        # also remove the previous line which was btn.disabled = true;
        if len(out_lines) > 0 and 'btn.disabled = true;' in out_lines[-1]:
            out_lines.pop()
        if len(out_lines) > 0 and out_lines[-1].strip() == '':
            out_lines.pop()
        if len(out_lines) > 0 and out_lines[-1].strip() == '':
            out_lines.pop()
        
    if "Forgot Password Handler" in line:
        skip = False
        
    if not skip:
        out_lines.append(line)

with open(r'c:\verde studios\verde labs erp\app\auth\index.html', 'w', encoding='utf-8') as f:
    f.writelines(out_lines)
