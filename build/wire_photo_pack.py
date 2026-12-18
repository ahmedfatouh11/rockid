# Wires a verified photo pack (manifest.json + images/) into the library: replaced and new images, credits from the manifest, photo_licences.json. Usage: python3 build/wire_photo_pack.py /tmp/pack
import json, sys, os
from PIL import Image
pack = sys.argv[1]; man = json.load(open(pack + '/manifest.json')); d = json.load(open('app/data.json'))
lic = json.load(open('photo_licences.json'))
mid = {m['id'] for m in d['minerals']} | {m['id'] for m in d.get('tier2',[])}; rid = {r['id'] for r in d['rocks']} | {r['id'] for r in d.get('rocks2', [])}
done, skipped, changed = [], [], []
for im in man['images']:
    i = im['id']
    if im.get('status') == 'pending_replacement' or not os.path.exists((pack + '/images/' + im['file']) if os.path.exists(pack + '/images/' + im['file']) else (pack + '/' + im['file'])): skipped.append(i + ' (no file)'); continue
    k = 'm' if i in mid else 'r' if i in rid else None
    if not k: skipped.append(i); continue
    cr = [im['author'], im['licence'], im['source_page']]
    (d['credits'] if k == 'm' else d['rcredits'])[i] = cr
    ph = d['photos'] if k == 'm' else d['rphotos']
    rel = 'photos/%s_%s.jpg' % (k, i)
    if im['status'] in ('replaced', 'new') or i not in ph:
        img = Image.open((pack + '/images/' + im['file']) if os.path.exists(pack + '/images/' + im['file']) else (pack + '/' + im['file'])).convert('RGB')
        w, h = img.size; s = 900 / max(w, h)
        big = img.resize((round(w * s), round(h * s)), Image.LANCZOS) if s < 1 else img
        big.save('app/' + rel, 'JPEG', quality=84, optimize=True)
        big.save('enc/%s_%s.jpg' % (k, i), 'JPEG', quality=84, optimize=True)
        # the thumbnail keeps the whole frame; the 46px list square crops it with object-fit
        sq = img.resize((200, max(1, int(round(200.0 * h / w)))), Image.LANCZOS)
        os.makedirs('app/photos/t', exist_ok=True); sq.save('app/photos/t/t_%s_%s.jpg' % (k, i), 'JPEG', quality=80, optimize=True)
        ph[i] = rel; d['thumbs'][i] = 'photos/t/t_%s_%s.jpg' % (k, i); changed.append(i)
    lic[i] = {'kind': k, 'author': im['author'], 'licence': im['licence'], 'source': im['source_page'], 'file': im['commons_title'], 'width': im['width'], 'height': im['height'], 'status': im['status'], 'licence_checked': im.get('licence_checked', ''), 'changes': 'resized to 900px long side' if i in changed else 'unchanged image, credit from the manifest'}
    done.append(i)
json.dump(d, open('app/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(lic, open('photo_licences.json', 'w'), ensure_ascii=False, indent=1)
print('credited', len(done), 'images written', len(changed), 'not in library', skipped)
