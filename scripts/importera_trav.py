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
         "Lycksele", "Hoting", "Karlshamn", "Solänget", "Jarlsberg", "Momarken", "Årjäng", "Orkla", "Forus"]
ALIAS = {"manntorp": "Mantorp", "bergdåker": "Bergsåker", "elitlopp": "Solvalla"}


def norm_race(label):
    label = clean(label)
    m = re.match(r"(?i)^av(?:d|delning)\.?\s*(\d+)$", label)
    if m:
        return "Avd " + m[1]
    label = re.sub(r"\s*-\s*", "-", label)
    return label[:1].upper() + label[1:]

RE_AVD = re.compile(r"^\s*(avdelning\s*\d+|avd\.?\s*\d+|v\d{1,2}\s*-\s*\d+|dd\s*-\s*\d+|gs75\s*-\s*\d+|lopp\s*\d+)\b(.*)$", re.I)
RE_GAME = re.compile(r"\b(V\d{1,2}|GS75|DD)\b", re.I)
SMA = r"(?:of|am|de|la|le|du|di|da|del|the|and|van|von|i|en|my|is|in|on|at|a)"
NAMN = r"[A-ZÅÄÖÉ0-9][\w'’´`.]*(?:\s+(?:" + SMA + r"|[A-ZÅÄÖÉ0-9][\w'’´`.]*)){0,4}"
RE_NR_RAD = re.compile(r"^(\d{1,2})\s*[.)]?\s*(" + NAMN + r")\s*(?:[,:]|\s-|-\s|–)?\s*(.*)$")
RE_STRECK_RAD = re.compile(r"^(" + NAMN + r")\s*(?:-|–)\s*(\S.*)$")
RE_LEAD_NR = re.compile(r"^\s*\d{1,2}\s*[.)]?\s*")
STOP = ("vinnare", "placering", "rank", "men ", "och ", "kan ", "det ", "den ", "jag ", "spets", "skräll", "fjolår", "repris", "rygg", "tips", "spik", "chans", "streck", "system", "obs")
TAG_RULES = [("Barfota", r"barfota"), ("Jänkare", r"jänkare"), ("Galopprisk", r"galopp"),
             ("Snabb ut", r"(?<!halv)\bsnabb (ut|iväg|från start|som)"), ("Satt fast", r"satt fast"),
             ("Skräll", r"skräll"), ("Struken", r"struken")]


def meta_from_title(title, fallback_date=None):
    m = re.search(r"(?<!\d)(\d{2})(\d{2})(\d{2})(?!\d)", title)
    d = None
    if m:
        try:
            d = date(2000 + int(m[1]), int(m[2]), int(m[3])).isoformat()
        except ValueError:
            d = None
    bana = next((b for b in BANOR if re.search(r"(?<![a-zåäö])" + b + r"(?![a-zåäö])", title, re.I)), "")
    if not bana:
        bana = next((v for k, v in ALIAS.items() if k in title.lower()), "")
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

    def plain_line(line):
        nonlocal race
        txt = clean(line).replace("*", "")
        if not txt:
            return
        m = RE_AVD.match(re.sub(r"^[^\wåäöÅÄÖ]+", "", txt))
        if m and len(txt) < 60:
            race = norm_race(m[1])
            return
        if race:
            m = RE_NR_RAD.match(txt) or RE_STRECK_RAD.match(txt)
            if m:
                name = (m.group(2) if m.re is RE_NR_RAD else m.group(1)).rstrip(".")
                rest = (m.group(3) if m.re is RE_NR_RAD else m.group(2)).strip().lstrip("-–,: ")
                if not name.lower().startswith(STOP) and len(name) >= 3 and rest:
                    if rest[:1].islower():
                        rest = name + " " + rest
                    add(name, rest)

    for par in doc.paragraphs:
        if "\n" in par.text:
            for line in par.text.split("\n"):
                plain_line(line)
            continue
        txt = clean(par.text)
        if not txt or set(txt) <= set(".…-_ 0123456789m"):
            continue
        m = RE_AVD.match(re.sub(r"^[^\wåäöÅÄÖ]+", "", txt))
        if m and len(txt) < 60:
            race = norm_race(m[1])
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
        # Rader utan fetstil: "3 Nigel Fortuna, Öppnade bra..." eller "Gunvald - Inte snabb ut."
        if race and not lead_c:
            m = RE_NR_RAD.match(txt) or RE_STRECK_RAD.match(txt)
            if m:
                name = m.group(2) if m.re is RE_NR_RAD else m.group(1)
                rest = m.group(3) if m.re is RE_NR_RAD else m.group(2)
                name = name.rstrip(".")
                if not name.lower().startswith(STOP) and len(name) >= 3 and rest.strip():
                    rest = rest.strip().lstrip("-–,: ")
                    if rest[:1].islower():
                        rest = name + " " + rest
                    add(name, rest)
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
                    # Google Drive kodar å/ä/ö som #U00e5 osv. i zip-filer
                    name = re.sub(r"#U([0-9a-fA-F]{4})", lambda m: chr(int(m[1], 16)), info.filename)
                    yield Path(name).stem.strip(), io.BytesIO(z.read(info)), d
    else:
        for f in sorted(p.rglob("*.docx")):
            if not f.name.startswith("~$"):
                yield f.stem, open(f, "rb"), date.fromtimestamp(f.stat().st_mtime).isoformat()


def sql_str(s):
    return "null" if s in (None, "") else "'" + str(s).replace("'", "''") + "'"


def write_sql(rows, email, prefix="rekar", per_file=1800):
    """Skriver en eller flera SQL-filer (Supabase SQL Editor klarar inte jättestora frågor)."""
    files = []
    for f, start in enumerate(range(0, len(rows), per_file), 1):
        path = f"{prefix}_del{f}.sql"
        files.append(path)
        chunk = rows[start:start + per_file]
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(f"-- Rekar från Trav-mappen, del {f}. Kopplas till {email}.\n")
            fh.write("-- Ångra hela importen: delete from reks where source like 'trav:%';\n\n")
            for i in range(0, len(chunk), 300):
                fh.write("insert into public.reks (user_id, horse, race_date, track, race, rating, tags, comment, source)\n")
                fh.write(f"select (select id from auth.users where email = {sql_str(email)}), x.* from (values\n")
                vals = []
                for r in chunk[i:i + 300]:
                    tags = "array[" + ",".join(sql_str(t) for t in r["tags"].split(";") if t) + "]::text[]"
                    d = f"date {sql_str(r['race_date'])}" if r["race_date"] else "null::date"
                    vals.append(f"  ({sql_str(r['horse'])}, {d}, {sql_str(r['track'])}, {sql_str(r['race'])}, "
                                f"{sql_str(r['rating'])}::text, {tags}, {sql_str(r['comment'])}, {sql_str('trav:' + r['source'])})")
                fh.write(",\n".join(vals))
                fh.write("\n) as x(horse, race_date, track, race, rating, tags, comment, source);\n\n")
            fh.write("select count(*) as inlasta_rekar_hittills from reks where source like 'trav:%';\n")
    return files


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
        files = write_sql(rows, email)
        print(f"{len(files)} SQL-filer skapade för {email}: {', '.join(files)}")


if __name__ == "__main__":
    main()
