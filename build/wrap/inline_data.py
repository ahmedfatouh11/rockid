import io, re, json
p = 'assets/www/index.html'
s = io.open(p, encoding='utf-8').read()
data = io.open('assets/www/data.json', encoding='utf-8').read()
json.loads(data)
s2 = re.sub(r"fetch\('data\.json[^']*'\)\.then\(function\(r\)\{[^}]*\}\)", "Promise.resolve(window.__DATA__)", s, count=1)
assert s2 != s, 'data fetch not found'
s2 = s2.replace('<script>\n(function(){', '<script>window.__DATA__=' + data + ';</script>\n<script>\n(function(){', 1)
assert 'window.__DATA__=' in s2
io.open(p, 'w', encoding='utf-8').write(s2)
print('inlined data.json')
