# -*- coding: utf-8 -*-
"""Install verified gallery photos from build/gallery_manifest.json.

Run from the repo root:  python3 build/add_gallery_photos.py
Then regenerate:         python3 build/enc_from_data.py && python3 build/stamp.py

Every manifest entry was verified before listing (2026-12-18): Commons file
page read through the MediaWiki API (licence CC0 / Public domain / CC BY /
CC BY-SA only), description confirms the identification, and the image itself
was visually checked -- thin sections, maps, landscapes, artefacts and
mislabelled inclusions were rejected. Polished / outcrop / comparison shots
carry a bilingual note so they are not presented as plain hand specimens.

Files written per photo (low-end/offline budget: gallery photos are lazy and
never precached wholesale):
  enc/r_<id>_g<N>.jpg            900px long side, JPEG q84 (encyclopedia)
  app/photos/t/t_r_<id>_g<N>.jpg 200px-wide thumbnail
Credits land in app/data.json `rmore` (what the generator renders) and in
photo_licences.json `more` (the licence ledger). Idempotent per entry: an
entry already in rmore is skipped.
"""
import io, json, os, urllib.parse, urllib.request
from PIL import Image

UA = {'User-Agent': 'LithosEncAudit/1.0 (local research; gallery photos)'}


def thumb_url(file_title, width=900):
    params = {'action': 'query', 'format': 'json', 'titles': file_title,
              'prop': 'imageinfo', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': str(width)}
    req = urllib.request.Request('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(params), headers=UA)
    data = json.load(urllib.request.urlopen(req, timeout=60))
    page = next(iter(data['query']['pages'].values()))
    ii = page['imageinfo'][0]
    lic = ii.get('extmetadata', {}).get('LicenseShortName', {}).get('value', '')
    return ii['thumburl'], lic


def main():
    manifest = json.load(open('build/gallery_manifest.json', encoding='utf-8'))
    d = json.load(open('app/data.json', encoding='utf-8'))
    ledger = json.load(open('photo_licences.json', encoding='utf-8'))
    added, total_bytes = [], 0
    for eid, items in manifest.items():
        if eid in d.get('rmore', {}):
            print('skip (already has gallery)', eid)
            continue
        wired = []
        for n, m in enumerate(items, 1):
            url, lic = thumb_url(m['file'])
            assert lic == m['licence'], (eid, m['file'], 'licence changed', lic, m['licence'])
            req = urllib.request.Request(url, headers=UA)
            img = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=60).read())).convert('RGB')
            w, h = img.size
            s = 900 / max(w, h)
            big = img.resize((round(w * s), round(h * s)), Image.LANCZOS) if s < 1 else img
            enc_path = 'enc/r_%s_g%d.jpg' % (eid, n)
            big.save(enc_path, 'JPEG', quality=84, optimize=True)
            os.makedirs('app/photos/t', exist_ok=True)
            thumb = img.resize((200, max(1, round(200 * h / w))), Image.LANCZOS)
            thumb_path = 'app/photos/t/t_r_%s_g%d.jpg' % (eid, n)
            thumb.save(thumb_path, 'JPEG', quality=80, optimize=True)
            total_bytes += os.path.getsize(enc_path) + os.path.getsize(thumb_path)
            entry = {'file': m['file'], 'author': m['author'], 'licence': m['licence'],
                     'source': m['source'], 'width': m['width'], 'height': m['height'],
                     'local': 'photos/r_%s_g%d.jpg' % (eid, n),
                     'thumb': 'photos/t/t_r_%s_g%d.jpg' % (eid, n)}
            if m.get('note'):
                entry['note'] = m['note']; entry['noteEn'] = m['noteEn']
            wired.append(entry)
            added.append('%s_g%d' % (eid, n))
        d.setdefault('rmore', {})[eid] = wired
        if eid in ledger:
            ledger[eid]['more'] = wired
    json.dump(d, open('app/data.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(ledger, open('photo_licences.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('added', len(added), 'photos for', len(manifest), 'entries;', round(total_bytes / 1e6, 2), 'MB written')
    print('gallery totals now: entries', len(d.get('mmore', {})) + len(d.get('rmore', {})),
          'photos', sum(len(v) for v in d.get('mmore', {}).values()) + sum(len(v) for v in d.get('rmore', {}).values()))


if __name__ == '__main__':
    main()
