import os
import glob

files = glob.glob('c:/verde studios/verde labs erp/app/**/index.html', recursive=True)
count = 0
for f in files:
    with open(f, 'r', encoding='utf-8') as file:
        content = file.read()
    if '<script src=\"../assets/js/router.js\"></script>' in content:
        content = content.replace('  <script src=\"../assets/js/router.js\"></script>\n', '')
        content = content.replace('<script src=\"../assets/js/router.js\"></script>\n', '')
        with open(f, 'w', encoding='utf-8') as file:
            file.write(content)
        count += 1
print(f'Removed from {count} files')
