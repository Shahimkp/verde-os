import re

with open(r'c:\verde studios\verde labs erp\app\auth\index.html', 'r', encoding='utf-8') as f:
    content = f.read()

replacement = '''    function handleLogin(e) {
      e.preventDefault();
      const btn = document.getElementById('loginBtn');
      const emailInput = document.getElementById('email').value.trim();
      const pw = document.getElementById('password').value;

      document.getElementById('login-error').classList.remove('show');
      document.getElementById('pw-error').classList.remove('show');
      document.getElementById('password').classList.remove('error');

      if (pw.length < 6) {
        document.getElementById('pw-error').classList.add('show');
        document.getElementById('password').classList.add('error');
        return;
      }

      btn.classList.add('loading');
      btn.disabled = true;

      if (!window.verdeAuth) {
        document.getElementById('login-error-text').textContent = 'Firebase Auth not initialized.';
        document.getElementById('login-error').classList.add('show');
        btn.classList.remove('loading');
        btn.disabled = false;
        return;
      }

      window.verdeAuth.signInWithEmailAndPassword(emailInput, pw)
        .then(() => {
          btn.classList.remove('loading');
          showLoadingScreen();
        })
        .catch((error) => {
          btn.classList.remove('loading');
          btn.disabled = false;
          document.getElementById('login-error-text').textContent = error.message;
          document.getElementById('login-error').classList.add('show');
        });
    }

    function handleRegister(e) {
      e.preventDefault();
      const btn = document.getElementById('registerBtn');
      const emailInput = document.getElementById('email').value.trim();
      const pw = document.getElementById('password').value;

      document.getElementById('login-error').classList.remove('show');
      document.getElementById('pw-error').classList.remove('show');
      document.getElementById('password').classList.remove('error');

      if (pw.length < 6) {
        document.getElementById('pw-error').classList.add('show');
        document.getElementById('password').classList.add('error');
        return;
      }

      btn.disabled = true;
      btn.innerHTML = '<span class="btn-spinner" style="display:block"></span>';

      if (!window.verdeAuth) return;

      window.verdeAuth.createUserWithEmailAndPassword(emailInput, pw)
        .then(() => {
          showLoadingScreen();
        })
        .catch((error) => {
          btn.disabled = false;
          btn.innerHTML = '<span class="btn-label">Create new Admin Account</span>';
          document.getElementById('login-error-text').textContent = error.message;
          document.getElementById('login-error').classList.add('show');
        });
    }'''

# Find everything from 'function handleLogin(e) {' up to the end of the setTimeout block 
# which is '}, 800);\n    }'
pattern = r'    function handleLogin\(e\).*?}, 800\);\n    \}'

new_content = re.sub(pattern, replacement, content, flags=re.DOTALL)

with open(r'c:\verde studios\verde labs erp\app\auth\index.html', 'w', encoding='utf-8') as f:
    f.write(new_content)
