import re

with open(r'c:\verde studios\verde labs erp\app\auth\index.html', 'r', encoding='utf-8') as f:
    content = f.read()

replacement = '''        window.verdeAuth.signInWithEmailAndPassword(emailInput, pw)
          .then((userCredential) => {
            let storedWorkspaces = [];
            try {
              const w = localStorage.getItem('verde_emp_workspaces');
              if (w) storedWorkspaces = JSON.parse(w);
            } catch(err) {}
            
            // Allow Shahim Admin bypass or match workspace
            const matchedWs = storedWorkspaces.find(w => w.userId === emailInput);
            
            if (emailInput !== 'shahim.admin' && emailInput !== 'shahim.admin@verdelabs.com') {
              if (!matchedWs) {
                btn.classList.remove('loading');
                btn.disabled = false;
                document.getElementById('login-error-text').textContent = 'Workspace not found for this email.';
                document.getElementById('login-error').classList.add('show');
                return;
              }

              if (matchedWs.canLogin !== 'Yes') {
                btn.classList.remove('loading');
                btn.disabled = false;
                document.getElementById('login-error-text').textContent = 'Login is disabled for this workspace.';
                document.getElementById('login-error').classList.add('show');
                return;
              }

              if (matchedWs.status !== 'Active') {
                btn.classList.remove('loading');
                btn.disabled = false;
                document.getElementById('login-error-text').textContent = 'This workspace portal is disabled. Contact your administrator.';
                document.getElementById('login-error').classList.add('show');
                return;
              }
              
              const sessionPayload = {
                id: matchedWs.employeeId,
                name: matchedWs.employeeName,
                initials: (matchedWs.employeeName || 'UN').substring(0, 2).toUpperCase(),
                role: matchedWs.role,
                department: matchedWs.department,
                workspaceId: matchedWs.id,
                workspace: matchedWs.name,
                userId: matchedWs.userId,
                avatarUrl: '',
                loggedIn: true,
                lastActive: new Date().toISOString()
              };
              localStorage.setItem('verde_session', JSON.stringify(sessionPayload));
            } else {
               // Admin bypass
               const sessionPayload = {
                id: 'admin_001',
                name: 'Shahim',
                initials: 'SH',
                role: 'SuperAdmin',
                department: 'Management',
                workspaceId: 'ws_admin',
                workspace: 'VERDE LABS SuperAdmin',
                userId: 'shahim.admin',
                avatarUrl: '',
                loggedIn: true,
                lastActive: new Date().toISOString()
              };
              localStorage.setItem('verde_session', JSON.stringify(sessionPayload));
            }

            btn.classList.remove('loading');
            showLoadingScreen();
          })'''

pattern = r'        window\.verdeAuth\.signInWithEmailAndPassword\(emailInput, pw\)\s*\.then\(\(\) => \{\s*btn\.classList\.remove\(\'loading\'\);\s*showLoadingScreen\(\);\s*\}\)'

content = re.sub(pattern, replacement, content, flags=re.DOTALL)

with open(r'c:\verde studios\verde labs erp\app\auth\index.html', 'w', encoding='utf-8') as f:
    f.write(content)
