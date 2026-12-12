"""
Laddar upp rekar.csv till databasen.

    pip install requests
    SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_KEY=... USER_ID=... python scripts/ladda_upp.py rekar.csv

SUPABASE_SERVICE_KEY: Project Settings -> API -> service_role (dela den aldrig).
USER_ID: Authentication -> Users -> din väns användare -> User UID.
Kolumnen tags får innehålla flera taggar separerade med semikolon.
"""
import csv
import os
import sys

import requests

url = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/reks"
key = os.environ["SUPABASE_SERVICE_KEY"]
user_id = os.environ["USER_ID"]
fil = sys.argv[1] if len(sys.argv) > 1 else "rekar.csv"

with open(fil, encoding="utf-8-sig") as fh:
    rader = []
    for r in csv.DictReader(fh):
        if not r.get("horse", "").strip():
            continue
        rader.append({
            "user_id": user_id,
            "horse": r["horse"].strip(),
            "race_date": r.get("race_date") or None,
            "track": r.get("track") or None,
            "race": r.get("race") or None,
            "rating": r.get("rating") or None,
            "tags": [t.strip() for t in (r.get("tags") or "").split(";") if t.strip()],
            "comment": r.get("comment") or None,
            "result": r.get("result") or None,
            "source": r.get("source") or None,
        })

headers = {"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json", "Prefer": "return=minimal"}
for i in range(0, len(rader), 500):
    res = requests.post(url, json=rader[i:i + 500], headers=headers, timeout=60)
    if res.status_code >= 300:
        sys.exit(f"Fel vid rad {i}: {res.status_code} {res.text}")
    print(f"Uppladdat {min(i + 500, len(rader))}/{len(rader)}")
print("Klart.")
