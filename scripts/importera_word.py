"""
Läser alla Word-filer (.docx) i en mapp och gör om dem till rekar.csv.

    pip install python-docx
    python scripts/importera_word.py word/

Öppna sedan rekar.csv i Excel/Numbers och kontrollera raderna innan
du laddar upp dem med scripts/ladda_upp.py.

FÖRSTA VERSIONEN: tolkningen nedan är en gissning om hur filerna ser ut
och justeras när vi har sett riktiga exempel. Den klarar:
  - Datum, bana och lopp i rubriker eller filnamn
    ("2026-11-29 Solvalla V75", "Lopp 4", "V75-3", "Avd 2")
  - Hästrader som "Kvällsbris Ås: kommentar", "Kvällsbris Ås - kommentar"
    eller "3 Kvällsbris Ås – kommentar"
  - Tabeller med en kolumn som heter något med "häst"
Gamla .doc-filer måste först sparas om som .docx i Word.
"""
import csv
import re
import sys
from pathlib import Path

from docx import Document

BANOR = ["Solvalla", "Åby", "Jägersro", "Bergsåker", "Romme", "Mantorp", "Axevalla", "Halmstad",
         "Kalmar", "Färjestad", "Gävle", "Örebro", "Eskilstuna", "Umåker", "Bollnäs", "Rättvik",
         "Dannero", "Visby", "Östersund", "Boden", "Skellefteå", "Lindesberg", "Hagmyren", "Tingsryd",
         "Åmål", "Arvika", "Vaggeryd", "Bjerke", "Charlottenlund", "Vincennes"]
MANADER = {"jan": 1, "feb": 2, "mar": 3, "apr": 4, "maj": 5, "jun": 6, "jul": 7, "aug": 8,
           "sep": 9, "okt": 10, "nov": 11, "dec": 12}
BETYG = {"stark": "Stark", "spik": "Stark", "intressant": "Intressant", "varning": "Varning",
         "neutral": "Neutral", "skräll": "Intressant", "undvik": "Varning"}

RE_ISO = re.compile(r"\b(20\d{2})-(\d{1,2})-(\d{1,2})\b")
RE_SV = re.compile(r"\b(\d{1,2})\s*(jan|feb|mar|apr|maj|jun|jul|aug|sep|okt|nov|dec)[a-zé]*\.?\s*(20\d{2})?\b", re.I)
RE_LOPP = re.compile(r"\b(V(?:64|65|75|86)\s*-?\s*\d+|Lopp\s*\d+|Avd(?:elning)?\.?\s*\d+|DD\s*-?\s*\d+|GS75\s*-?\s*\d+)\b", re.I)
RE_HAST = re.compile(r"^(?:\d{1,2}[\s.:)]+)?([A-ZÅÄÖÉ][\wåäöéü'´`.\- ]{1,40}?)\s*(?::|–|—| - )\s*(.+)$")


def hitta_datum(text, ar_fallback=None):
    m = RE_ISO.search(text)
    if m:
        return f"{int(m[1]):04d}-{int(m[2]):02d}-{int(m[3]):02d}"
    m = RE_SV.search(text)
    if m:
        ar = m[3] or ar_fallback
        if ar:
            return f"{int(ar):04d}-{MANADER[m[2][:3].lower()]:02d}-{int(m[1]):02d}"
    return None


def hitta_bana(text):
    for b in BANOR:
        if re.search(r"\b" + re.escape(b) + r"\b", text, re.I):
            return b
    return None


def hitta_betyg(text):
    low = text.lower()
    for ord_, betyg in BETYG.items():
        if ord_ in low:
            return betyg
    return ""


def las_fil(path):
    doc = Document(path)
    namn = path.stem
    datum = hitta_datum(namn)
    ar = datum[:4] if datum else (re.search(r"20\d{2}", namn) or [None])[0]
    bana = hitta_bana(namn)
    lopp = None
    rader = []

    def ny_rek(hast, kommentar):
        hast = hast.strip(" .-")
        if not hast or len(hast) < 2:
            return
        rader.append({
            "horse": hast, "race_date": datum or "", "track": bana or "", "race": lopp or "",
            "rating": hitta_betyg(kommentar), "tags": "", "comment": kommentar.strip(), "source": path.name,
        })

    for p in doc.paragraphs:
        t = p.text.strip()
        if not t:
            continue
        d, b, l = hitta_datum(t, ar), hitta_bana(t), RE_LOPP.search(t)
        m = RE_HAST.match(t)
        # En kort rad med datum/bana/lopp är en rubrik
        if (d or b or l) and (not m or len(t) < 40):
            datum = d or datum
            bana = b or bana
            lopp = re.sub(r"\s+", " ", l[0]) if l else lopp
            continue
        if m:
            ny_rek(m[1], m[2])
        elif rader and not p.style.name.lower().startswith("heading"):
            # Fortsättning på föregående kommentar
            rader[-1]["comment"] += " " + t

    for tabell in doc.tables:
        rubrik = [c.text.strip().lower() for c in tabell.rows[0].cells]
        hcol = next((i for i, r in enumerate(rubrik) if "häst" in r), None)
        if hcol is None:
            continue
        for rad in tabell.rows[1:]:
            celler = [c.text.strip() for c in rad.cells]
            kommentar = " ".join(c for i, c in enumerate(celler) if i != hcol and c)
            ny_rek(celler[hcol], kommentar)
    return rader


def main():
    mapp = Path(sys.argv[1] if len(sys.argv) > 1 else "word")
    filer = sorted(mapp.rglob("*.docx"))
    if not filer:
        sys.exit(f"Hittade inga .docx-filer i {mapp}")
    alla = []
    for f in filer:
        if f.name.startswith("~$"):
            continue
        try:
            r = las_fil(f)
            print(f"{f.name}: {len(r)} rekar")
            alla += r
        except Exception as e:  # en trasig fil ska inte stoppa resten
            print(f"{f.name}: kunde inte läsas ({e})")
    with open("rekar.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=["horse", "race_date", "track", "race", "rating", "tags", "comment", "source"])
        w.writeheader()
        w.writerows(alla)
    utan_datum = sum(1 for r in alla if not r["race_date"])
    print(f"\nKlart: {len(alla)} rekar från {len(filer)} filer -> rekar.csv")
    if utan_datum:
        print(f"Obs: {utan_datum} rekar saknar datum, kolla dem i filen.")


if __name__ == "__main__":
    main()
