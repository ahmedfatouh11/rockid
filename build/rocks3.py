#!/usr/bin/env python3
"""Six new rock entries, each a short definition sourced to one USGS statement.
The Arabic is the statement translated, nothing added; the English keeps the source's wording.
No occurrence or use section is written here because the source files carry no statement for them."""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
P = ROOT / "app/data.json"

SIR_J = {"label": "USGS، تقرير تحقيقات علمية 2010-5070-J، ص. 16", "url": "https://doi.org/10.3133/sir20105070J"}
SIR_K = {"label": "USGS، تقرير تحقيقات علمية 2010-5070-K، ص. 10", "url": "https://doi.org/10.3133/sir20105070K"}
PP = {"label": "USGS، تقرير مهني 1522 (بنتونيت وتراب فولر)، ص. 6", "url": "https://doi.org/10.3133/pp1522"}
PP17 = {"label": "USGS، تقرير مهني 1522 (بنتونيت وتراب فولر)، ص. 17", "url": "https://doi.org/10.3133/pp1522"}
SIR_159 = {"label": "USGS، تقرير تحقيقات علمية 2012-5159، ص. 7", "url": "https://doi.org/10.3133/sir20125159"}

NEW = [
 dict(id="carbonatite", ar="كربوناتيت", en="Carbonatite", cls="نارية", usgs=SIR_J,
  lead="الكربوناتيت صخر ناري يعرّفه الاتحاد الدولي للعلوم الجيولوجية (IUGS) بأنه صخر يحتوي على أكثر من ٥٠٪ بالحجم من معادن الكربونات الأولية مثل الكالسيت والدولوميت والأنكريت، وعلى أقل من ٢٠٪ من ثاني أكسيد السيليكون.",
  leadEn="Carbonatites are defined by the IUGS system of igneous rock classification as having more than 50 modal percent primary carbonate minerals (such as calcite, dolomite, and ankerite) and less than 20 percent SiO2."),
 dict(id="anorthosite", ar="أنورثوزيت", en="Anorthosite", cls="نارية", usgs=SIR_K,
  lead="الأنورثوزيت كتل نارية تتراوح أحجامها من بلوتونات صغيرة إلى مجمعات متداخلة كبيرة، وتتكون في المعتاد من أكثر من ٩٠٪ من البلاجيوكليز بتركيب محدود نسبيًا، ومعظمها من عمر البروتيروزوي.",
  leadEn="Massif anorthosites are igneous bodies ranging in size from small individual plutons to large (15,000 to 20,000 km2) intrusive complexes, typically composed of more than 90-percent plagioclase of fairly restricted composition, and mainly Proterozoic in age."),
 dict(id="bentonite", ar="بنتونيت", en="Bentonite", cls="رسوبية", usgs=PP,
  lead="البنتونيت أي مادة طبيعية يغلب عليها معادن الطين من مجموعة السمكتيت، وتتحكم هذه المعادن في خواصها.",
  leadEn="The term bentonite is defined as any natural material composed dominantly of the clay minerals of the smectite group and whose properties are controlled by these clay minerals.",
  note="ينشأ البنتونيت في الغالب من تغيّر مواد بركانية زجاجية كالطفّ أو الرماد."),
 dict(id="fullers_earth", ar="تراب فولر", en="Fuller's earth", cls="رسوبية", usgs=PP,
  lead="تراب فولر مادة طبيعية ذات قدرة امتصاص عالية.",
  leadEn="Fuller's earth refers to naturally occurring material that has a high absorptive capacity.",
  nameTag="الاسم من استعماله القديم في ترويب الصوف وتنقيته، أي إزالة الدهون منه."),
 dict(id="diatomite", ar="دياتوميت", en="Diatomite", cls="رسوبية", usgs=PP17,
  lead="الدياتوميت صخر رسوبي سليسي فاتح اللون، لين هش، يتكون من بقايا سيليكا أوبالية لأصداف الدياتومات، وهي كائنات وحيدة الخلية.",
  leadEn="Diatomite or diatomaceous earth is a light-colored soft friable siliceous sedimentary rock consisting of opaline silica remains of diatoms, which are one-celled plants."),
 dict(id="chalk", ar="طباشير", en="Chalk", cls="رسوبية", usgs=SIR_159,
  lead="الطباشير صخر جيري حيوي المنشأ يتكون في الأساس من الكوكوليثات، وهي أجزاء دقيقة من طحالب جيرية.",
  leadEn="The Austin Chalk is classified as a biomicrite, according to Folk (1959), composed primarily of coccoliths (Dawson and others, 1995).",
  note="هذا الوصف من تكوين أوستن في الولايات المتحدة، وهو وصف لتكوين بعينه لا تعريف عام للطباشير، ولا نقدّمه على أنه تعريف عام."),
]

d = json.loads(P.read_text(encoding="utf-8"))
r2 = d["rocks2"]
have = {x["id"] for x in r2}
added = 0
for n in NEW:
    e = dict(id=n["id"], ar=n["ar"], en=n["en"], cls=n["cls"], qid="", wp="", nameTag=n.get("nameTag", ""),
             lead=n["lead"], leadEn=n["leadEn"], note=n.get("note", ""), usgs=n["usgs"])
    if n["id"] in have:
        for i, x in enumerate(r2):
            if x["id"] == n["id"]: r2[i] = e
    else:
        r2.append(e); added += 1
P.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
print("rocks2 now", len(r2), "added", added)
