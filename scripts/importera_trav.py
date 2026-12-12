"""
Läser in rekar från Trav-mappen (Google Docs nedladdade som .docx).

    pip install python-docx
    python scripts/importera_trav.py Trav.zip            # eller en uppackad mapp
    python scripts/importera_trav.py Trav.zip --sql din.vän@gmail.com

Skapar rekar.csv (att granska) och, med --sql, rekar.sql att köra i Supabase.

Så tolkas dokumenten:
  - Titeln ger datum (ÅÅMMDD), bana och spelform, t.ex. "V85 Åby 261205".
  - Rader som "Avdelning 3 (Lopp 7 ...)", "V75-2", "V4-1" startar ett nytt lopp.
  - Ett stycke som börjar med fetstil är en häst: "**2 Lucky Silver** har vi i spets..."
    eller startlisteraden "**1.** **Click Bait** - Snabb ut". Resten är kommentaren.
  - Löptext i loppet som nämner en fetstilt häst läggs till den hästens rek.
  - Allt om samma häst i samma lopp blir EN rek.
  - Hästar utan någon kommentar hoppas över.
"""
import csv
import io
import re
import sys
import zipfile
from datetime import date
from pathlib import Path

from docx import Document

BANOR = ["Solvalla", "Åby", "Jägersro", "Bergsåker", "Romme", "Mantorp", "Axevalla", "Halmstad",
         "Kalmar", "Färjestad", "Gävle", "Örebro", "Eskilstuna", "Umåker", "Bollnäs", "Rättvik",
         "Dannero", "Visby", "Östersund", "Boden", "Skellefteå", "Lindesberg", "Hagmyren", "Tingsryd",
         "Åmål", "Arvika", "Vaggeryd", "Bjerke", "Charlottenlund", "Vincennes", "Sundbyholm", "Oviken",
         "Mantorp", "Lycksele", "Hoting", "Karlshamn", "Solänget", "Kalmar", "Jarlsberg", "Momarken"]

RE_AVD = re.compile(r"^\s*(avdelning\s*\d+|avd\.?\s*\d+|v\d{1,2}\s*-\s*\d+|dd\s*-\s*\d+|gs75\s*-\s*\d+|lopp\s*\d+)\b(.*)$", re.I)
RE_GAME = re.compile(r"\b(V\d{1,2}|GS75|DD)\b", re.I)
RE_LEAD_NR = re.compile(r"^\s*\d{1,2}\s*[.)]?\s*")
STOP = ("spets", "skräll", "fjolår", "repris", "rygg", "tips", "spik", "chans", "streck", "system", "obs")
TAG_RULES = [("Barfota", r"barfota"), ("Jänkare", r"jänkare"), ("Galopprisk", r"galopp"),
             ("Snabb ut", r"(?<!halv)\bsnabb (ut|iväg|från start|som)"), ("Satt fast", r"satt fast"),
             ("Skräll", r"skräll"), ("Struken", r"struken")]


def meta_from_title(title, fallback_date=None):
    m = re.search(r"\b(\d{2})(\d{2})(\d{2})\b", title)
    d = None
    if m:
        try:
            d = date(2000 + int(m[1]), int(m[2]), int(m[3])).isoformat()
        except ValueError:
            d = None
    bana = next((b for b in BANOR if re.search(r"\b" + b + r"\b", title, re.I)), "")
    game = RE_GAME.search(title)
    return d or fallback_date, bana, game[1].upper() if game else ""


def clean(s):
    s = s.replace(" ", " ").replace("\\!", "!")
    return re.sub(r"\s+", " ", s).strip()


def clean_horse(name):
    name = clean(name)
    name = RE_LEAD_NR.sub("", name)
    name = re.sub(r"\(struken\)", "", name, flags=re.I)
    return name.strip(" ,.-:*–").strip()


def bold_lead(par):
    """Fetstil i början av stycket och texten efter."""
    lead, rest, in_lead = [], [], True
    for run in par.runs:
        t = run.text
        if in_lead and (run.bold or not t.strip()):
            lead.append(t)
        else:
            in_lead = False
            rest.append(t)
    return "".join(lead), "".join(rest)


def bold_names(par):
    names, cur = [], []
    for run in par.runs:
        if run.bold:
            cur.append(run.text)
        elif cur:
            names.append("".join(cur)); cur = []
    if cur:
        names.append("".join(cur))
    out = []
    for n in names:
        h = clean_horse(n)
        if len(h) >= 3 and not RE_AVD.match(h) and re.search(r"[A-Za-zÅÄÖåäö]", h) and not h.lower().startswith(STOP):
            out.append(h)
    return out


def parse_doc(fileobj, title, fallback_date=None):
    doc = Document(fileobj)
    race_date, track, game = meta_from_title(title, fallback_date)
    race = ""
    reks = {}  # (race, horse_key) -> dict
    order = []

    def add(horse, text):
        horse = clean_horse(horse)
        text = clean(text).lstrip("-–,: ").strip()
        if len(horse) < 2 or not re.search(r"[A-Za-zÅÄÖåäö]", horse):
            return
        key = (race, horse.lower())
        if key not in reks:
            reks[key] = {"horse": horse, "parts": []}
            order.append(key)
        if text and text not in reks[key]["parts"]:
            reks[key]["parts"].append(text)

    for par in doc.paragraphs:
        txt = clean(par.text)
        if not txt or set(txt) <= set(".…-_ 0123456789m"):
            continue
        m = RE_AVD.match(txt)
        if m and len(txt) < 60:
            label = clean(m[1])
            label = re.sub(r"(?i)^avdelning\s*", "Avd ", label)
            race = (label[0].upper() + label[1:]).replace(" - ", "-")
            continue
        lead, rest = bold_lead(par)
        lead_c = clean(lead)
        if lead_c and not RE_AVD.match(lead_c):
            # Startlisterad "**1.** **Namn** - kommentar" eller "**2 Namn,** kommentar"
            if re.fullmatch(r"\d{1,2}\s*[.)]?", lead_c):
                # Numret ensamt i fetstil, namnet i nästa fetstilsblock
                names = bold_names(par)
                if names:
                    after = txt.split(names[0], 1)[-1]
                    add(names[0], after)
                continue
            # Fetstilt ledord som "Spets" eller "Skrällen:" är ingen häst
            if clean_horse(lead_c).lower().startswith(STOP):
                continue
            if len(lead_c.split()) <= 6:
                text = clean(rest).lstrip("-–,: ")
                if text[:1].islower():
                    text = clean_horse(lead_c) + " " + text
                add(lead_c, text)
                continue
        # Löptext: lägg till hos varje fetstilt häst som nämns
        if race:
            for h in bold_names(par):
                add(h, txt)

    out = []
    for key in order:
        r = reks[key]
        if not r["parts"]:
            continue
        comment = " | ".join(r["parts"])
        tags = [t for t, rx in TAG_RULES if re.search(rx, comment, re.I)]
        rating = "Intressant" if "Skräll" in tags else ""
        out.append({"horse": r["horse"], "race_date": race_date or "", "track": track,
                    "race": key[0] if re.match(r"(?i)(v\d|dd|gs75)", key[0]) else " ".join(x for x in [game, key[0]] if x).strip(),
                    "rating": rating, "tags": ";".join(tags), "comment": comment, "source": title})
    return out


def iter_docs(path):
    p = Path(path)
    if p.suffix.lower() == ".zip":
        with zipfile.ZipFile(p) as z:
            for info in z.infolist():
                if info.filename.lower().endswith(".docx") and not Path(info.filename).name.startswith("~$"):
                    d = date(*info.date_time[:3]).isoformat()
                    yield Path(info.filename).stem, io.BytesIO(z.read(info)), d
    else:
        for f in sorted(p.rglob("*.docx")):
            if not f.name.startswith("~$"):
                yield f.stem, open(f, "rb"), date.fromtimestamp(f.stat().st_mtime).isoformat()


def sql_str(s):
    return "null" if s in (None, "") else "'" + str(s).replace("'", "''") + "'"


def write_sql(rows, email, path="rekar.sql"):
    with open(path, "w", encoding="utf-8") as fh:
        fh.write("-- Kör i Supabase SQL Editor. Rekarna kopplas till " + email + "\n")
        fh.write("-- Ta bort en tidigare import: delete from reks where source like 'trav:%';\n\n")
        for i in range(0, len(rows), 300):
            fh.write(f"with u as (select id from auth.users where email = {sql_str(email)})\n")
            fh.write("insert into public.reks (user_id, horse, race_date, track, race, rating, tags, comment, source)\nselect u.id, x.* from u, (values\n")
            vals = []
            for r in rows[i:i + 300]:
                tags = "array[" + ",".join(sql_str(t) for t in r["tags"].split(";") if t) + "]::text[]"
                d = f"date {sql_str(r['race_date'])}" if r["race_date"] else "null::date"
                vals.append(f"  ({sql_str(r['horse'])}, {d}, {sql_str(r['track'])}, {sql_str(r['race'])}, "
                            f"{sql_str(r['rating'])}, {tags}, {sql_str(r['comment'])}, {sql_str('trav:' + r['source'])})")
            fh.write(",\n".join(vals))
            fh.write("\n) as x(horse, race_date, track, race, rating, tags, comment, source);\n\n")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    rows, n = [], 0
    for title, fh, fallback in iter_docs(sys.argv[1]):
        n += 1
        try:
            r = parse_doc(fh, title, fallback)
            print(f"{title}: {len(r)} rekar")
            rows += r
        except Exception as e:
            print(f"{title}: kunde inte läsas ({e})")
    with open("rekar.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=["horse", "race_date", "track", "race", "rating", "tags", "comment", "source"])
        w.writeheader()
        w.writerows(rows)
    print(f"\nKlart: {len(rows)} rekar från {n} dokument -> rekar.csv")
    if "--sql" in sys.argv:
        email = sys.argv[sys.argv.index("--sql") + 1]
        write_sql(rows, email)
        print(f"rekar.sql skapad för {email}")


if __name__ == "__main__":
    main()
