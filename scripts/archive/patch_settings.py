import re

with open('c:/verde studios/verde labs erp/app/global/settings.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Make appearance live on input
old_input = '''    inp.addEventListener('input', function () {
      // Live update color label
      if (inp.id === 'gs-app-color') {
        var lbl = document.getElementById('gs-color-label');
        if (lbl) lbl.textContent = inp.value;
      }
      gatherUI();
    });'''

new_input = '''    inp.addEventListener('input', function () {
      // Live update color label
      if (inp.id === 'gs-app-color') {
        var lbl = document.getElementById('gs-color-label');
        if (lbl) lbl.textContent = inp.value;
      }
      gatherUI();
      applyAppearance();
    });'''

content = content.replace(old_input, new_input)

with open('c:/verde studios/verde labs erp/app/global/settings.js', 'w', encoding='utf-8') as f:
    f.write(content)

print('Updated settings.js')
