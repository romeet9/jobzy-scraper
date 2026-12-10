# Adds ?v=<hash> to asset links in index.html so browsers load fresh copies after a change.
# Run after editing anything in assets/:  python3 stamp-assets.py
import hashlib, re
s = open('index.html').read()
for f in ['assets/carbon.css', 'assets/carbon.js', 'assets/places.js', 'assets/applications.js']:
    v = hashlib.md5(open(f, 'rb').read()).hexdigest()[:8]
    s = re.sub(re.escape(f) + r'(\?v=[0-9a-f]+)?"', f'{f}?v={v}"', s)
open('index.html', 'w').write(s)
