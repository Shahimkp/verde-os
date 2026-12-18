import re

with open('c:/verde studios/verde labs erp/app/assets/js/components.js', 'r', encoding='utf-8') as f:
    content = f.read()

old_sync = '''          var nameEl = document.getElementById('global-sidebar-name');
          if (nameEl && settings.coName) {
            nameEl.textContent = settings.coName.toUpperCase();
          }
        }
      } catch (e) {
      }
    },'''

new_sync = '''          var nameEl = document.getElementById('global-sidebar-name');
          if (nameEl && settings.coName) {
            nameEl.textContent = settings.coName.toUpperCase();
          }
          
          if (settings.appColor) {
            document.documentElement.style.setProperty('--primary', settings.appColor);
          }
          if (!settings.appAnims) {
            document.documentElement.style.setProperty('--transition-speed', '0s');
          } else {
            document.documentElement.style.removeProperty('--transition-speed');
          }
        }
      } catch (e) {
      }
    },'''

content = content.replace(old_sync, new_sync)

with open('c:/verde studios/verde labs erp/app/assets/js/components.js', 'w', encoding='utf-8') as f:
    f.write(content)

print('Updated components.js')
