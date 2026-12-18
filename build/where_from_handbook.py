#!/usr/bin/env python3
"""Fill an empty 'where' section from the Handbook of Mineralogy occurrence paragraph, translated into Arabic.
The English original is in build/citations.json (sources[].occurrence_text); the page cites the Handbook on the sentence.
Only fills a section that is empty. Idempotent."""
import json
T = {
 'cassiterite': 'يوجد في العروق الحرمائية متوسطة الحرارة إلى عالية الحرارة وفي الجريزن، وفي الجرانيت والبجماتيت الجرانيتي والريوليت، ونادرًا في رواسب التحول التلامسي، وفي رواسب غرينية كبيرة (placers).',
 'calcite': 'معدن رئيسي مكوّن للصخور. يوجد في الحجر الجيري والرخام والطباشير، وهو إسمنت شائع في الصخور الرسوبية الفتاتية، ومعدن مصاحب غير خام (gangue) في العروق الحرمائية. ويوجد في الصخور النارية القلوية إلى المافية، وهو شائع على هيئة رواسب الكهوف (speleothems).',
 'malachite': 'معدن ثانوي شائع يتكوّن في نطاق الأكسدة لرواسب النحاس، وقد يكون محليًّا خامًا للنحاس.',
}
d = json.load(open('app/data.json')); n = 0
for k, v in T.items():
    lg = d['long'].setdefault(k, {})
    if not lg.get('where'): lg['where'] = [v]; n += 1
json.dump(d, open('app/data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('filled', n)
