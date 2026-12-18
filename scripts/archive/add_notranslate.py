"""Add notranslate meta tag to all HTML files without corrupting encoding."""
import os
import glob

APP_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app")
META_TAG = '<meta name="google" content="notranslate">'

count = 0
for filepath in glob.glob(os.path.join(APP_DIR, "**", "*.html"), recursive=True):
    # Try UTF-8 first, fall back to UTF-16
    encoding = "utf-8"
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            content = f.read()
    except UnicodeDecodeError:
        encoding = "utf-16"
        with open(filepath, "r", encoding="utf-16") as f:
            content = f.read()

    # Skip if already has the tag
    if META_TAG in content:
        continue

    # Insert right after <head> (or <head ...>)
    import re
    new_content = re.sub(
        r"(<head[^>]*>)",
        r"\1\n  " + META_TAG,
        content,
        count=1
    )

    if new_content != content:
        with open(filepath, "w", encoding=encoding, newline="") as f:
            f.write(new_content)
        count += 1
        print(f"  Updated: {os.path.relpath(filepath, APP_DIR)}")

print(f"\nDone. Updated {count} files.")
