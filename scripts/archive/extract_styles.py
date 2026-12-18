import os
import glob
import re

APP_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app")

count = 0
for filepath in glob.glob(os.path.join(APP_DIR, "*", "*.html")):
    # Read the file
    encoding = "utf-8"
    try:
        with open(filepath, "r", encoding="utf-8") as f:
            content = f.read()
    except UnicodeDecodeError:
        encoding = "utf-16"
        with open(filepath, "r", encoding="utf-16") as f:
            content = f.read()
    
    # Check if there is an inline <style> block (excluding dashboard which already uses style.css)
    match = re.search(r"<style>(.*?)</style>", content, re.DOTALL | re.IGNORECASE)
    if not match:
        continue
        
    style_content = match.group(1).strip()
    if not style_content:
        continue
        
    # Write the style content to style.css in the same directory
    dir_path = os.path.dirname(filepath)
    style_path = os.path.join(dir_path, "style.css")
    
    # If style.css already exists, append to it, otherwise create it
    mode = "a" if os.path.exists(style_path) else "w"
    with open(style_path, mode, encoding="utf-8") as f:
        if mode == "a":
            f.write("\n\n")
        f.write(style_content)
        
    # Replace the <style> block in HTML with a <link>
    new_content = content[:match.start()] + '<link rel="stylesheet" href="./style.css" />' + content[match.end():]
    
    with open(filepath, "w", encoding=encoding, newline="") as f:
        f.write(new_content)
        
    count += 1
    print(f"Extracted styles from: {os.path.relpath(filepath, APP_DIR)}")

print(f"\nDone! Extracted styles from {count} files.")
