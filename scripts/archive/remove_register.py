import re

with open(r'c:\verde studios\verde labs erp\app\auth\index.html', 'r', encoding='utf-8') as f:
    content = f.read()

# Remove the Register button
btn_pattern = r'\s*<button type="button" class="btn-auth btn-ghost" id="registerBtn" onclick="handleRegister\(event\)"[^>]*>\s*<span class="btn-label">Create new Admin Account</span>\s*</button>'
content = re.sub(btn_pattern, '', content)

# Remove the handleRegister function
func_pattern = r'    function handleRegister\(e\).*?    \}'
content = re.sub(func_pattern, '', content, flags=re.DOTALL)

with open(r'c:\verde studios\verde labs erp\app\auth\index.html', 'w', encoding='utf-8') as f:
    f.write(content)
