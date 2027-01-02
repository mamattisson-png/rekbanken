#!/usr/bin/env python3
"""
Hämta spelform från ATG för alla datum i datan.

Skapar data/spelform.json med mapping: race_id -> spelform
"""

import json
import pandas as pd
import requests
from pathlib import Path
from time import sleep

BASE = 'https://www.atg.se/services/racinginfo/v1/api'

def hamta_spel_for_datum(datum):
    """Hämta alla spel för ett datum."""
    try:
        r = requests.get(f'{BASE}/calendar/day/{datum}', timeout=10)
        if r.status_code != 200:
            return []
        data = r.json()
        spel = []
        for typ, games in data.get('games', {}).items():
            for g in games or []:
                spel.append({
                    'id': g.get('id'),
                    'typ': typ.upper(),
                    'races': g.get('races', [])
                })
        return spel
    except Exception as e:
        print(f"  Fel för {datum}: {e}")
        return []

def bygg_mapping():
    """Bygg mapping från race_id till spelform."""
    df = pd.read_csv('data/trav_starter.csv')
    datum_lista = df['datum'].unique()
    print(f"Hämtar spelform för {len(datum_lista)} datum...")
    
    mapping = {}
    for i, datum in enumerate(datum_lista):
        if i % 50 == 0:
            print(f"  {i} / {len(datum_lista)}")
        
        spel = hamta_spel_for_datum(datum)
        for s in spel:
            # Koppla race_id till spelform
            for race in s.get('races', []):
                race_id = race if isinstance(race, str) else race.get('id')
                if race_id:
                    mapping[race_id] = s['typ']
        
        sleep(0.1)  # Rate limiting
    
    print(f"Hittade {len(mapping)} race_id med spelform")
    return mapping

if __name__ == '__main__':
    mapping = bygg_mapping()
    Path('data/spelform.json').write_text(json.dumps(mapping, indent=2))
    print("Sparade till data/spelform.json")
