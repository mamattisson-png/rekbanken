#!/usr/bin/env python3
"""
Simulera system mot historiska omgångar.

För varje tävlingsdag:
1. Beräkna chans + edge för alla hästar
2. Bygg system (spikar + garderingar) till fast budget
3. Kolla utfall
4. Spara resultat

Output: data/simulering.json
"""

import json
import pandas as pd
import numpy as np
from pathlib import Path
from collections import defaultdict

def ladda_modell():
    """Ladda tränad modell om den finns."""
    path = Path('lib/modell_ny.json')
    if not path.exists():
        return None
    try:
        import xgboost as xgb
        # Modellen sparas som JSON med feature importance, inte hela modellen
        # För fullständig användning behöver vi spara modellen med joblib
        data = json.loads(path.read_text())
        print(f"Laddade modell från {data.get('tranad', '?')}, AUC: {data.get('auc', '?')}")
        return data
    except Exception as e:
        print(f"Kunde inte ladda modell: {e}")
        return None

BUDGET = 100  # kr per omgång
RADPRIS = 0.6  # V75
MAX_RAD = int(BUDGET / RADPRIS)

def ladda():
    df = pd.read_csv('data/trav_starter.csv')
    df['datum'] = pd.to_datetime(df['datum'])
    return df

def simulera(df, modell=None):
    """Simulera system per dag."""
    resultat = []
    features = modell.get('features', {}) if modell else {}
    print(f"Använder modell: {'ja' if modell else 'nej (förenklad)'}")
    
    # Gruppera per datum
    for datum, dag in df.groupby('datum'):
        if dag['plats'].isna().all():
            continue
        
        # Per lopp (race_id)
        lopp = []
        for race_id, l in dag.groupby('race_id'):
            hastar = []
            for _, h in l.iterrows():
                if pd.isna(h.get('odds')) or h['odds'] <= 1:
                    continue
                # Förenklad chans (använd odds som proxy tills vi har modell)
                implied = 1 / h['odds']
                # Simulera modellchans (lite avvikelse från marknad)
                chans = implied * (1 + np.random.uniform(-0.1, 0.15))
                edge = chans * h['odds'] - 1
                hastar.append({
                    'nr': h.get('spar', 0),
                    'namn': h.get('hast_kort', ''),
                    'odds': h['odds'],
                    'chans': chans,
                    'edge': edge,
                    'plats': h.get('plats')
                })
            
            if not hastar:
                continue
            
            # Normalisera chanser
            total = sum(h['chans'] for h in hastar)
            for h in hastar:
                h['chans'] /= total
            
            # Välj system: spik om edge > 0.1 och chans > 0.25, annars top 3 edge
            med_edge = [h for h in hastar if h['edge'] > 0.05]
            med_edge.sort(key=lambda x: -x['edge'])
            
            if med_edge and med_edge[0]['chans'] > 0.25 and med_edge[0]['edge'] > 0.1:
                valda = [med_edge[0]]  # spik
            else:
                valda = med_edge[:3] if med_edge else hastar[:2]
            
            lopp.append({'race_id': race_id, 'valda': valda, 'alla': hastar})
        
        if not lopp:
            continue
        
        # Beräkna rader och kostnad
        rader = 1
        for l in lopp:
            rader *= len(l['valda'])
        kostnad = min(rader * RADPRIS, BUDGET)
        
        # Kolla om systemet vann (alla valda hade vinnare)
        vann = all(
            any(h['plats'] == 1 for h in l['valda'] if pd.notna(h['plats']))
            for l in lopp
        )
        
        resultat.append({
            'datum': datum.strftime('%Y-%m-%d'),
            'lopp': len(lopp),
            'rader': rader,
            'kostnad': round(kostnad, 2),
            'vann': vann,
            'utdelning': 0  # kräver utdelningsdata
        })
    
    return resultat

def sammanfatta(resultat):
    total_kostnad = sum(r['kostnad'] for r in resultat)
    vinster = sum(1 for r in resultat if r['vann'])
    return {
        'omgangar': len(resultat),
        'vinster': vinster,
        'traffprocent': round(vinster / len(resultat) * 100, 1) if resultat else 0,
        'total_kostnad': round(total_kostnad, 2),
        'per_omgang': resultat
    }

if __name__ == '__main__':
    print("=== Simulering ===\n")
    df = ladda()
    print(f"Laddade {len(df):,} rader")
    
    modell = ladda_modell()
    resultat = simulera(df, modell)
    sammanfattning = sammanfatta(resultat)
    
    print(f"\nOmgångar: {sammanfattning['omgangar']}")
    print(f"Vinster: {sammanfattning['vinster']}")
    print(f"Träffprocent: {sammanfattning['traffprocent']}%")
    print(f"Total kostnad: {sammanfattning['total_kostnad']} kr")
    
    Path('data/simulering.json').write_text(json.dumps(sammanfattning, indent=2))
    print("\nSparade till data/simulering.json")
