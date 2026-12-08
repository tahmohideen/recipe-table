#!/usr/bin/env python3
"""Build the Chrome Web Store package from ../extension.

The store version drops the optional Claude API mode (one fewer permission, no API key
handling) and Firefox-only manifest keys. Output: ../store/recipe-table-store.zip
"""
import json, os, shutil, tempfile, zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, '..', 'extension')
OUT = os.path.join(ROOT, '..', 'store', 'recipe-table-store.zip')

with tempfile.TemporaryDirectory() as tmp:
    dst = os.path.join(tmp, 'ext')
    shutil.copytree(SRC, dst)
    for f in ('claude.js', 'options.html', 'options.js', 'README.md'):
        p = os.path.join(dst, f)
        if os.path.exists(p): os.remove(p)

    m = json.load(open(os.path.join(dst, 'manifest.json')))
    m.pop('host_permissions', None); m.pop('options_page', None); m.pop('browser_specific_settings', None)
    m['description'] = 'See any recipe as a clear table: ingredients on the left, each step joining them, flowing right to the finished dish.'
    json.dump(m, open(os.path.join(dst, 'manifest.json'), 'w'), indent=2)

    p = os.path.join(dst, 'popup.html'); s = open(p).read()
    s = s.replace('    <label title="Uses your Anthropic API key (Settings)"><input type="radio" name="mode" value="claude"> Claude API</label>\n', '')
    s = s.replace('    <a href="#" id="opts">Settings</a>\n', '').replace('  <script src="claude.js"></script>\n', '')
    open(p, 'w').write(s)

    p = os.path.join(dst, 'popup.js'); s = open(p).read()
    a = s.index("  if (mode === 'claude') {"); b = s.index("  // Auto: on-device AI if this browser has it.")
    s = s[:a] + s[b:]
    s = s.replace("  $('#opts').addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });\n", '')
    open(p, 'w').write(s)

    for f in os.listdir(dst):
        if f.endswith(('.js', '.html')):
            assert 'anthropic' not in open(os.path.join(dst, f)).read().lower(), f

    if os.path.exists(OUT): os.remove(OUT)
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:   # manifest.json must be at the zip root
        for base, _, files in os.walk(dst):
            for f in files:
                full = os.path.join(base, f)
                z.write(full, os.path.relpath(full, dst))
print('wrote', os.path.relpath(OUT, os.getcwd()), m['version'])
