import os

filepath = 'c:/verde studios/verde labs erp/app/global/settings.html'

with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

content = content.replace('<link rel="stylesheet" href="./style.css" />', '<link rel="stylesheet" href="./settings-style.css" />')
content = content.replace('  <script src="../assets/js/router.js"></script>\n', '')
content = content.replace('<script src="../assets/js/router.js"></script>\n', '')

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(content)

print('Updated settings.html')
