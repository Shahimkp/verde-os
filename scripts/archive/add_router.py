"""Add router.js script tag to all HTML files (after app.js, before module script.js)."""
import os
import glob
import re

APP_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app")
ROUTER_TAG = '<script src="../assets/js/router.js"></script>'

count = 0
skipped = []

for filepath in glob.glob(os.path.join(APP_DIR, "**", "*.html"), recursive=True):
    # Skip auth page — it doesn't need the router
    if "auth" in filepath.lower():
        skipped.append(os.path.relpath(filepath, APP_DIR))
        continue

    # Read
    encoding = "utf-8"
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            content = f.read()
    except UnicodeDecodeError:
        encoding = "utf-16"
        with open(filepath, "r", encoding="utf-16") as f:
            content = f.read()

    # Skip if already has router
    if "router.js" in content:
        skipped.append(os.path.relpath(filepath, APP_DIR) + " (already has router)")
        continue

    # Skip if no script tags (not a full page)
    if '<script src=' not in content and '<script>' not in content:
        skipped.append(os.path.relpath(filepath, APP_DIR) + " (no scripts)")
        continue

    # Insert router.js right before the module's own script.js (or before </body>)
    # Pattern: find the last shared script (app.js) and insert after it
    if 'src="../assets/js/app.js"' in content:
        content = content.replace(
            '<script src="../assets/js/app.js"></script>',
            '<script src="../assets/js/app.js"></script>\n  ' + ROUTER_TAG
        )
    elif 'src="./assets/js/app.js"' in content:
        content = content.replace(
            '<script src="./assets/js/app.js"></script>',
            '<script src="./assets/js/app.js"></script>\n  ' + ROUTER_TAG.replace('../assets/', './assets/')
        )
    elif '</body>' in content:
        content = content.replace('</body>', '  ' + ROUTER_TAG + '\n</body>')
    else:
        skipped.append(os.path.relpath(filepath, APP_DIR) + " (no insertion point)")
        continue

    # Write back
    with open(filepath, "w", encoding=encoding, newline="") as f:
        f.write(content)

    count += 1
    print(f"  Added router to: {os.path.relpath(filepath, APP_DIR)}")

print(f"\nDone! Added router to {count} files.")
if skipped:
    print(f"Skipped {len(skipped)} files:")
    for s in skipped:
        print(f"  - {s}")
