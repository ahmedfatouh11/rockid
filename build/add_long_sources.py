# -*- coding: utf-8 -*-
"""Give every long-form entry a `src` list (the app's source line).

Run from the repo root:  python3 build/add_long_sources.py
Then regenerate:         python3 build/enc_from_data.py && python3 build/stamp.py

22 long entries had paragraph-level `refs` but no `src`, so the app showed no
source line for them (basalt, granite-family neighbours, sandstone, marble...).
For 20 of them `src` is derived from the existing, already-cited `refs`
labels -- no new claim is introduced. Each ref URL was checked 2026-12-18:
Wikipedia articles return 200; the DOIs resolve through doi.org; the USGS
Mineral Commodity Summaries PDFs bot-block scripted fetches (403) but are the
same series already cited elsewhere in the data.

The two entries with no refs at all gain verified sources here:
- granofels: British Geological Survey Rock Classification Scheme, GRNFEL
  (definition: metamorphic, lacks foliation/layering, granoblastic texture;
  BGS Research Report RR/99/02). Supports the `made` paragraph.
- conglomerate: Wikipedia "Conglomerate (geology)" (encyclopedic source, the
  style already used for the other common rocks) + BGS RCS CONG. Also fills
  the missing `where` section (AR here, EN in build/en_text.json) from that
  article: rounded gravels deposited by water or glaciers, cemented over
  time; found in sedimentary sequences of all ages.
Idempotent: entries that already have `src` are left alone.
"""
import json

BGS_GRANOFELS = ['British Geological Survey (BGS)، مخطط تصنيف الصخور: Granofels (GRNFEL)',
                 'https://webapps.bgs.ac.uk/bgsrcs/rcs_details.cfm?code=GRNFEL']
WIKI_CONGLOMERATE = ['Wikipedia, Conglomerate (geology)، مصدر موسوعي',
                     'https://en.wikipedia.org/wiki/Conglomerate_(geology)']
BGS_CONGLOMERATE = ['British Geological Survey (BGS)، مخطط تصنيف الصخور: Conglomerate (CONG)',
                    'https://webapps.bgs.ac.uk/bgsrcs/rcs_details.cfm?code=CONG']
CONGLOMERATE_WHERE_AR = ('يتكوّن الكونجلوميرات حين يتصلّب الحصى المستدير الذي رسّبه الماء أو '
                         'الأنهار الجليدية ويتلاحم بفعل الضغط مع الزمن، ويوجد في تتابعات '
                         'الصخور الرسوبية من كل الأعمار.')
CONGLOMERATE_WHERE_EN = ('Conglomerate forms when rounded gravel deposited by water or glaciers '
                         'is solidified and cemented by pressure over time, and it is found in '
                         'sedimentary rock sequences of all ages.')


def main():
    d = json.load(open('app/data.json', encoding='utf-8'))
    changed = []
    for eid, lg in d['long'].items():
        if eid == 'granofels' and not lg.get('refs'):
            lg['refs'] = {'b1': BGS_GRANOFELS}
            lg['psrc'] = {'made': [['b1']]}
        if eid == 'conglomerate' and not lg.get('refs'):
            lg['refs'] = {'w1': WIKI_CONGLOMERATE, 'b1': BGS_CONGLOMERATE}
            lg['psrc'] = {'made': [['w1', 'b1']], 'hand': [['w1']], 'tell': [['w1']],
                          'where': [['w1']], 'use': [['w1']]}
            if not lg.get('where'):
                lg['where'] = [CONGLOMERATE_WHERE_AR]
        if not lg.get('src'):
            seen, src = set(), []
            for label, *_ in (lg.get('refs') or {}).values():
                if label not in seen:
                    seen.add(label); src.append(label)
            if src:
                lg['src'] = src
                changed.append(eid)
    json.dump(d, open('app/data.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

    en = json.load(open('build/en_text.json', encoding='utf-8'))
    if not en.get('conglomerate', {}).get('where'):
        en['conglomerate']['where'] = [CONGLOMERATE_WHERE_EN]
        json.dump(en, open('build/en_text.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        changed.append('conglomerate:en-where')
    print('src added / filled:', changed)
    print('long entries without src now:', [k for k, v in d['long'].items() if not v.get('src')])


if __name__ == '__main__':
    main()
