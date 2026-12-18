# -*- coding: utf-8 -*-
"""Expand 14 high-value short (rocks2) entries with made/hand/tell sections.

Run from the repo root:  python3 build/expand_short_entries.py
Then regenerate:         python3 build/enc_from_data.py && python3 build/stamp.py

Source discipline: every paragraph below is a paraphrase of the entry's
already-cited encyclopedic source (Wikipedia article, read 2026-12-18 via the
MediaWiki extracts API) -- the same source style the other common-rock entries
already use, labelled as an encyclopedic source in `refs`. No fact is added
that the cited article does not state. Arabic goes in data.json `secs`,
English in build/en_text.json, same sections both languages (parity is locked
by test/data.test.js). Idempotent: existing sections are not overwritten.
"""
import json

# id -> (wikipedia title, {section: ([arabic...], [english...])})
EXPANSION = {
 'obsidian': ('Obsidian', {
  'made': (['السبج زجاج بركاني طبيعي: تبرد لابة فلسية غنية بالسيليكا بسرعة، ولزوجتها العالية تعيق تكوّن بلورات، فيتجمّد الصخر زجاجًا بلا بلورات تقريبًا.'],
           ['Obsidian is a natural volcanic glass: silica-rich felsic lava cools rapidly, and its high viscosity inhibits crystal formation, so the rock freezes as glass with almost no crystals.']),
  'hand': (['صلب وهش وغير متبلور، وينكسر بحواف حادة جدًا. لونه غالبًا أسود لامع كالزجاج.'],
           ['Hard, brittle and amorphous, it fractures with very sharp edges. It is usually black and glassy.']),
  'tell': (['لا بلورات فيه ولا فقاعات كثيرة: هذا يفرّقه عن البازلت والرايولايت المتبلورين، وعن البيوميس والسكوريا المليئين بالفقاعات.'],
           ['It has no crystals and few vesicles: that separates it from crystalline basalt and rhyolite, and from vesicle-filled pumice and scoria.'])}),
 'pumice': ('Pumice', {
  'made': (['يتكوّن البيوميس حين تُقذف صخور شديدة الحرارة والضغط من بركان بسرعة، فيبرد الصخر ويتحرر ضغطه في آن واحد وتتجمّد فقاعات الغاز داخل زجاج بركاني.'],
           ['Pumice forms when super-heated, highly pressurised rock is rapidly ejected from a volcano; simultaneous rapid cooling and depressurisation freeze gas bubbles in volcanic glass.']),
  'hand': (['زجاج بركاني شديد التفقّع وخشن الملمس، لونه فاتح عادة، وقد يحتوي بلورات أو لا يحتوي.'],
           ['Extremely vesicular, rough-textured volcanic glass, typically light-coloured, which may or may not contain crystals.']),
  'tell': (['السكوريا فقاعية أيضًا لكن فقاعاتها أكبر وجدرانها أسمك ولونها داكن وكثافتها أعلى؛ البيوميس أفتح وأخف.'],
           ['Scoria is also vesicular, but its vesicles are larger, their walls thicker, and it is dark-coloured and denser; pumice is lighter in colour and weight.'])}),
 'scoria': ('Scoria', {
  'made': (['السكوريا صخر بركاني فتاتي شديد التفقّع، يتكوّن من كتل منصهرة تُقذف من البركان وتبرد في الهواء فتصبح حبيبات منفصلة.'],
           ['Scoria is a highly vesicular pyroclastic volcanic rock, formed by molten blobs ejected from a volcano and cooled in the air into discrete clasts.']),
  'hand': (['لونها داكن عادة: بني أو أسود أو أحمر مائل للبنفسجي، وتركيبها بازلتي أو أنديسيتي، وفيها فقاعات غاز بيضاوية كبيرة.'],
           ['Typically dark in colour (brown, black or purplish-red), basaltic or andesitic in composition, with macroscopic ellipsoidal gas vesicles.']),
  'tell': (['أغمق وأثقل من البيوميس: معظم السكوريا وزنها النوعي 1 على الأقل فتغوص في الماء أو تبقى مكانها، بينما البيوميس أفتح وأخف.'],
           ['Darker and denser than pumice: most scoriae have specific gravities of at least 1 and sink or stay in place in water, while pumice is lighter.'])}),
 'tuff': ('Tuff', {
  'made': (['التوف صخر من رماد بركاني قُذف من فوهة أثناء ثوران، ثم ترسّب وتحجّر. الصخر الذي يزيد رماده على 75% يُسمى توفًا.'],
           ['Tuff is rock made of volcanic ash ejected from a vent during an eruption, then deposited and lithified. Rock with more than 75% ash is tuff.']),
  'hand': (['رغم اسمه فهو صخر لين نسبيًا، ولذلك استُعمل في البناء منذ القدم.'],
           ['Despite the name it is a relatively soft rock, so it has been used for construction since ancient times.']),
  'tell': (['حبيباته رماد دقيق لا حصى مستدير ولا شظايا زاوية كبيرة؛ إن كثرت القنابل والكتل البركانية سُمّي بريشيا توفية.'],
           ['Its grains are fine ash, not rounded gravel or large angular fragments; with abundant volcanic bombs and blocks it is called tuff breccia.'])}),
 'flint': ('Flint', {
  'made': (['الصوّان شكل رسوبي خفي التبلور من معدن الكوارتز (SiO2)، وهو صنف التشيرت الذي يوجد في الطباشير أو الحجر الجيري المارلي، غالبًا في صورة عقيدات وكتل.'],
           ['Flint is a sedimentary cryptocrystalline form of quartz (SiO2), the variety of chert that occurs in chalk or marly limestone, chiefly as nodules and masses.']),
  'hand': (['داخل العقيدة رمادي داكن أو أسود أو أخضر أو أبيض أو بني، بمظهر زجاجي أو شمعي، وعلى سطحها طبقة رقيقة مؤكسدة بيضاء خشنة عادة.'],
           ['Inside the nodule it is dark grey or black, green, white or brown, with a glassy or waxy appearance; the outside usually carries a thin white, rough oxidised layer.']),
  'tell': (['عقيدات داخل الطباشير أو الحجر الجيري، تنكسر بحواف حادة؛ هذا يفرّقه عن الكوارتز البلوري وعن الحجر الجيري المحيط به الألين.'],
           ['Nodules inside chalk or limestone that break with sharp edges; that separates it from crystalline quartz and from the softer limestone around it.'])}),
 'chalk': ('Chalk', {
  'made': (['الطباشير صخر كربوناتي رسوبي لين أبيض مسامي، وهو شكل من الحجر الجيري مكوّن من الكالسيت، تكوّن أصلًا تحت البحر من تراكم بقايا كائنات دقيقة، معظمها عوالق مجهرية، وتحجّرها.'],
           ['Chalk is a soft, white, porous sedimentary carbonate rock, a form of limestone composed of calcite, originally formed under the sea by accumulation and lithification of mostly microscopic plankton remains.']),
  'hand': (['أبيض ولين ومسامي، يترك أثرًا أبيض على اليد، ويكوّن منحدرات شديدة حيث يلتقي بالبحر.'],
           ['White, soft and porous; it marks the hand white and forms steep cliffs where it meets the sea.']),
  'tell': (['ألين وأبيض من معظم الحجر الجيري، وفيه قد توجد عقيدات صوّان داكنة تتباين معه بوضوح.'],
           ['Softer and whiter than most limestone, and it may carry dark flint nodules that contrast sharply with it.'])}),
 'kimberlite': ('Kimberlite', {
  'made': (['الكمبرليت صخر ناري نادر، صنف من البيريدوتيت، تكوّن عميقًا في وشاح الأرض على أعماق بين 150 و450 كيلومترًا، ويصعد في أنابيب عمودية وقواطع.'],
           ['Kimberlite is a rare igneous variant of peridotite, formed deep in the the mantle at depths between 150 and 450 kilometres, rising in vertical pipes and dykes.']),
  'hand': (['هو الصخر المضيف الرئيسي للألماس، وأنابيبه أهم مصدر للألماس المستخرج اليوم.'],
           ['It is the main host rock for diamonds, and its pipes are the most important source of mined diamonds today.']),
  'tell': (['لا يُعرَف من عيّنة يدوية وحدها بيقين؛ موضعه في أنبوب بركاني ووجود الألماس فيه هما العلامة، والتأكيد مخبري.'],
           ['A hand specimen alone does not prove it; its setting in a volcanic pipe and any diamonds it carries are the markers, and confirmation is a laboratory matter.'])}),
 'migmatite': ('Migmatite', {
  'made': (['المجماتيت صخر تكوّن بتحول عالي الدرجة وانصهار جزئي، فاختلط فيه مادة متحولة بمادة نارية جديدة التكوّن، وهو مرحلة انتقالية بين الصخور المتحولة والنارية.'],
           ['Migmatite forms under high-grade metamorphism by partial melting, mixing metamorphic material with newly formed igneous material; it is a transitional stage between metamorphic and igneous rocks.']),
  'hand': (['يظهر فيه عادة شرائط وطيّات مميزة: أجزاء فاتحة انصهرت وتبلورت من جديد، وأجزاء داكنة من الصخر الأصلي.'],
           ['It commonly shows distinctive banding and folded structures: light parts that melted and recrystallised, and darker remnants of the original rock.']),
  'tell': (['شرائطه كالنايس لكنها ملتوية ومطوية بفعل حركة المنصهر؛ النايس العادي لم ينصهر جزئيًا.'],
           ['Its banding resembles gneiss but is contorted and folded by melt movement; ordinary gneiss did not partially melt.'])}),
 'eclogite': ('Eclogite', {
  'made': (['الإكلوجيت صخر متحول فيه غارنت (ألماندين-بيروب) داخل مصفوفة من بيروكسين غني بالصوديوم (أومفاسيت)، ويتكوّن في ضغوط عالية جدًا.'],
           ['Eclogite is a metamorphic rock with garnet (almandine-pyrope) in a matrix of sodium-rich pyroxene (omphacite), formed at very high pressure.']),
  'hand': (['العلامة حبيبات غارنت حمراء في أرضية خضراء من الأومفاسيت، وهو صخر ثقيل متماسك.'],
           ['The marker is red garnet grains in a green omphacite groundmass; it is a dense, tough rock.']),
  'tell': (['اجتماع الغارنت الأحمر والأومفاسيت الأخضر يفرّقه عن الأمفيبوليت والشيست؛ التأكيد الدقيق بفحص المعادن مجهريًا.'],
           ['Red garnet together with green omphacite separates it from amphibolite and schist; exact confirmation is microscopic mineral examination.'])}),
 'anthracite': ('Anthracite', {
  'made': (['الأنثراسيت فحم صلب متماسك، وهو أكثر أنواع الفحم تحولًا وإن بقي تحوله منخفض الدرجة، وأعلى رتب الفحم.'],
           ['Anthracite is a hard, compact coal, the most metamorphosed type of coal though still low-grade metamorphism, and the highest-ranking coal.']),
  'hand': (['لمعانه تحت معدني، وفيه أعلى محتوى كربون وأقل شوائب وأعلى كثافة طاقة بين أنواع الفحم.'],
           ['It has a submetallic lustre, the highest carbon content, the fewest impurities and the highest energy density of all coals.']),
  'tell': (['أصلب وألمع من الفحم الحجري العادي والليغنيت، ولا يلطّخ اليد مثلهما تقريبًا.'],
           ['Harder and shinier than ordinary bituminous coal and lignite, and it barely marks the hand by comparison.'])}),
 'bauxite': ('Bauxite', {
  'made': (['البوكسيت صخر رسوبي غني بالألومنيوم، يتكوّن أساسًا من معادن الألومنيوم: الجبسيت والبوهميت والدياسبور، مختلطة بأكاسيد حديد وكاولينيت.'],
           ['Bauxite is an aluminium-rich sedimentary rock consisting mostly of the aluminium minerals gibbsite, boehmite and diaspore, mixed with iron oxides and kaolinite.']),
  'hand': (['باهت اللمعان، لونه بني محمر أو أبيض أو أسمر، وكثافته نحو 2.7 غرام لكل سنتيمتر مكعب.'],
           ['Dull in lustre, reddish-brown, white or tan, with a density of about 2.7 grams per cubic centimetre.']),
  'tell': (['هو المصدر الرئيسي في العالم للألومنيوم والغاليوم؛ لونه الترابي وحبيباته المستديرة أحيانًا يفرّقانه عن الطين العادي، والتأكيد بالتحليل الكيميائي.'],
           ['It is the main source of aluminium and gallium; its earthy colour and sometimes rounded grains separate it from ordinary clay, and confirmation is chemical analysis.'])}),
 'travertine': ('Travertine', {
  'made': (['الترافرتين شكل من الحجر الجيري للمياه العذبة يترسّب حول الينابيع المعدنية، خاصة الحارة، بترسيب سريع لكربونات الكالسيوم عند فوهة الينبوع أو في كهف جيري.'],
           ['Travertine is a freshwater limestone deposited around mineral springs, especially hot springs, by rapid precipitation of calcium carbonate at a spring mouth or in a limestone cave.']),
  'hand': (['مظهره ليفي أو متحد المركز غالبًا، وألوانه الأبيض والأسمر والكريمي والصدئي.'],
           ['It often has a fibrous or concentric appearance, in white, tan, cream-coloured and rusty varieties.']),
  'tell': (['رواسب مشابهة ألين وشديدة المسامية من مياه عادية الحرارة تُسمى توفا؛ الترافرتين أكثف وأصلب منها.'],
           ['Similar but softer, extremely porous deposits from ambient-temperature water are called tufa; travertine is denser and harder.'])}),
 'breccia': ('Breccia', {
  'made': (['البريشيا صخر فتاتي من شظايا خشنة زاوية تربطها مصفوفة أو مادة لاحمة أنعم حبيبات، ولها أصول متعددة: رسوبية وصدعية ونارية واصطدامية وحرارية مائية.'],
           ['Breccia is a clastic rock of angular coarse fragments bound by a finer-grained matrix and/or cement, with sedimentary, fault, igneous, impact and hydrothermal origins.']),
  'hand': (['شظايا حادة الزوايا واضحة الحدود داخل مادة أنعم، بأحجام متفاوتة.'],
           ['Sharp-angled fragments with clear boundaries set in finer material, in varied sizes.']),
  'tell': (['زوايا الشظايا هي الفارق عن الكونجلوميرات الذي حصاه مستدير؛ إن استدارت الحواف فليست بريشيا رسوبية.'],
           ['Fragment angularity is the difference from conglomerate, whose clasts are rounded; rounded edges mean it is not sedimentary breccia.'])}),
 'tillite': ('Till', {
  'made': (['التيلليت تِل جليدي تحجّر: رسوبيات غير مصنّفة نتجت عن تعرية الجليد المتحرك وحمله للمواد، ثم ترسّبت على مسافة في اتجاه حركة الجليد.'],
           ['Tillite is lithified glacial till: unsorted sediment derived from erosion and entrainment by moving glacier ice, deposited some distance down-ice.']),
  'hand': (['خليط غير مصنّف من الطين والرمل والجلاميد في كتلة واحدة، بلا تطبّق ولا فرز بالحجم.'],
           ['An unsorted mixture of clay, sand and boulders in one mass, with no bedding and no size sorting.']),
  'tell': (['غياب الفرز هو الدليل الحقلي على الأصل الجليدي؛ الكونجلوميرات النهري حصاه مستدير ومفرز نسبيًا.'],
           ['The absence of sorting is the field evidence of glacial origin; river conglomerate has rounded, comparatively sorted clasts.'])}),
}


def main():
    d = json.load(open('app/data.json', encoding='utf-8'))
    en = json.load(open('build/en_text.json', encoding='utf-8'))
    r2 = {r['id']: r for r in d['rocks2']}
    done = []
    for eid, (title, secs) in EXPANSION.items():
        r = r2[eid]
        refs = r.setdefault('refs', {})
        refs.setdefault('w1', ['Wikipedia, %s، مصدر موسوعي' % title,
                               'https://en.wikipedia.org/wiki/' + title])
        r.setdefault('secs', {})
        r.setdefault('psrc', {})
        en.setdefault(eid, {})
        for sec, (ar, en_tx) in secs.items():
            if not r['secs'].get(sec):
                r['secs'][sec] = ar
                r['psrc'][sec] = [['w1']] * len(ar)
            if not en[eid].get(sec):
                en[eid][sec] = en_tx
        done.append(eid)
    json.dump(d, open('app/data.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(en, open('build/en_text.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('expanded', len(done), done)


if __name__ == '__main__':
    main()
