import re

with open('c:/verde studios/verde labs erp/app/assets/js/navigation.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Replace CSS injection logic
old_css_logic = '''            if (newMain && mainContent) {
              // 1. Identify Module-Specific CSS in fetched document
              const newLinks = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'))
                .filter(link => !link.href.includes('/assets/css/'));
              
              let cssPromises = [];
              
              newLinks.forEach(link => {
                // Only inject if it doesn't already exist
                if (!document.querySelector('link[href="' + link.getAttribute('href') + '"]')) {
                  const p = new Promise(resolve => {
                    const newLink = document.createElement('link');
                    newLink.rel = 'stylesheet';
                    newLink.href = link.getAttribute('href');
                    newLink.className = 'pjax-module-style';
                    newLink.onload = resolve;
                    newLink.onerror = resolve; // proceed even on error
                    document.head.appendChild(newLink);
                  });
                  cssPromises.push(p);
                }
              });'''

new_css_logic = '''            if (newMain && mainContent) {
              const newUrlObj = new URL(url, window.location.href);
              function getAbsPath(attr) {
                if (!attr) return '';
                try { return new URL(attr, newUrlObj.href).pathname; } catch(e) { return attr; }
              }

              // 1. Identify Module-Specific CSS in fetched document
              const newLinks = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'))
                .filter(link => {
                  const href = link.getAttribute('href');
                  return href && !href.includes('/assets/css/');
                });
              
              let cssPromises = [];
              
              newLinks.forEach(link => {
                const absHref = getAbsPath(link.getAttribute('href'));
                
                // Check if it already exists
                let exists = false;
                document.querySelectorAll('link[rel="stylesheet"]').forEach(existingLink => {
                  if (existingLink.href && existingLink.href.includes(absHref)) exists = true;
                });
                
                if (!exists) {
                  const p = new Promise(resolve => {
                    const newLink = document.createElement('link');
                    newLink.rel = 'stylesheet';
                    newLink.href = absHref;
                    newLink.className = 'pjax-module-style';
                    newLink.onload = resolve;
                    newLink.onerror = resolve; // proceed even on error
                    document.head.appendChild(newLink);
                  });
                  cssPromises.push(p);
                }
              });'''

content = content.replace(old_css_logic, new_css_logic)

# Replace CSS cleanup logic
old_cleanup_logic = '''                // 4. Cleanup old CSS (remove styles that are module-specific but not in the new document)
                const currentModuleLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
                  .filter(l => !l.href.includes('/assets/css/'));
                
                const newHrefs = newLinks.map(l => l.getAttribute('href'));
                
                currentModuleLinks.forEach(l => {
                  const hrefAttr = l.getAttribute('href');
                  if (hrefAttr && !newHrefs.includes(hrefAttr)) {
                    l.parentNode.removeChild(l);
                  }
                });'''

new_cleanup_logic = '''                // 4. Cleanup old CSS (remove styles that are module-specific but not in the new document)
                const currentModuleLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
                  .filter(l => l.getAttribute('href') && !l.getAttribute('href').includes('/assets/css/'));
                
                const newAbsHrefs = newLinks.map(l => getAbsPath(l.getAttribute('href')));
                
                currentModuleLinks.forEach(l => {
                  let keep = false;
                  newAbsHrefs.forEach(newAbs => {
                    if (l.href.includes(newAbs)) keep = true;
                  });
                  
                  if (!keep) {
                    l.parentNode.removeChild(l);
                  }
                });'''

content = content.replace(old_cleanup_logic, new_cleanup_logic)

# Replace script execution logic
old_script_logic = '''                // 6. Execute new module scripts
                const scripts = Array.from(doc.querySelectorAll('script'))
                  .filter(s => !s.src || !s.src.includes('/assets/js/'));
                
                scripts.forEach(s => {
                  const newScript = document.createElement('script');
                  newScript.className = 'pjax-module-script';
                  if (s.src) {
                    newScript.src = s.getAttribute('src'); // Use exact relative path
                  } else {
                    newScript.textContent = s.textContent;
                  }
                  document.body.appendChild(newScript);
                });'''

new_script_logic = '''                // 6. Execute new module scripts
                const scripts = Array.from(doc.querySelectorAll('script'))
                  .filter(s => !s.getAttribute('src') || !s.getAttribute('src').includes('/assets/js/'));
                
                scripts.forEach(s => {
                  const newScript = document.createElement('script');
                  newScript.className = 'pjax-module-script';
                  const srcAttr = s.getAttribute('src');
                  if (srcAttr) {
                    newScript.src = getAbsPath(srcAttr); // Resolves relative to new URL
                  } else {
                    newScript.textContent = s.textContent;
                  }
                  document.body.appendChild(newScript);
                });'''

content = content.replace(old_script_logic, new_script_logic)

with open('c:/verde studios/verde labs erp/app/assets/js/navigation.js', 'w', encoding='utf-8') as f:
    f.write(content)
print("Patch applied to navigation.js!")
