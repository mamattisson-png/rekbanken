#!/usr/bin/env python3
"""
Fullständig verifiering. Sparar till data/, inte lib/.
"""

import json
import pandas as pd
import numpy as np
from pathlib import Path

def verifiera():
    # Ladda prediktioner
    pred_path = Path('data/test_2026_pred.csv')
    if not pred_path.exists():
        print("Saknar data/test_2026_pred.csv – kör lightgbm_test.py först")
        return
    
    test = pd.read_csv(pred_path)
    test['datum'] = pd.to_datetime(test['datum'])
    
    print(f"=== Testdata 2026 ===")
    print(f"Rader: {len(test):,}")
    print(f"Lopp: {test['race_id'].nunique():,}")
    print(f"Period: {test['datum'].min().date()} – {test['datum'].max().date()}")
    
    # 1. Alla hästar
    total_tillbaka = (test['vann'] * test['odds']).sum()
    tillbaka_alla = total_tillbaka / len(test)
    print(f"\n=== 1. Alla hästar ===")
    print(f"Antal: {len(test):,}")
    print(f"Tillbaka per krona: {tillbaka_alla:.3f} kr")
    print(f"Status: {'OK' if 0.70 <= tillbaka_alla <= 0.85 else 'FEL – ska vara 0.70-0.85'}")
    
    # 2. Favoriter
    favoriter = test.loc[test.groupby('race_id')['odds'].idxmin()]
    fav_tillbaka = (favoriter['vann'] * favoriter['odds']).sum() / len(favoriter)
    print(f"\n=== 2. Favoriter ===")
    print(f"Antal: {len(favoriter):,}")
    print(f"Tillbaka per krona: {fav_tillbaka:.3f} kr")
    print(f"Status: {'OK' if 0.80 <= fav_tillbaka <= 0.95 else 'Kolla'}")
    
    # 3. V-avdelningar
    print(f"\n=== 3. V-avdelningar ===")
    spelform_path = Path('data/spelform.json')
    if spelform_path.exists():
        spelform = json.loads(spelform_path.read_text())
        test['spelform'] = test['race_id'].map(spelform)
        v_typer = ['V85', 'V86', 'V75', 'V64', 'GS75', 'V65', 'V5', 'V4']
        v_mask = test['spelform'].isin(v_typer)
        print(f"V-lopp kopplade: {v_mask.sum():,} hästar")
        if v_mask.sum() > 0:
            v_test = test[v_mask]
            for vt in v_typer:
                n = (v_test['spelform'] == vt).sum()
                if n > 0:
                    print(f"  {vt}: {n:,}")
    else:
        print("Ingen spelform.json – kör hamta_spelform.py")
    
    # 4. Value bets per oddsgrupp (bara om alla hästar är OK)
    if 0.70 <= tillbaka_alla <= 0.85:
        print(f"\n=== 4. Value bets per oddsgrupp ===")
        value = test[(test['modell_p_norm'] * test['odds'] > 1.3) & (test['odds'] <= 20)].copy()
        print(f"Totalt: {len(value):,}")
        
        grupper = [
            ('<3', value['odds'] < 3),
            ('3-6', (value['odds'] >= 3) & (value['odds'] < 6)),
            ('6-10', (value['odds'] >= 6) & (value['odds'] < 10)),
            ('10-20', (value['odds'] >= 10) & (value['odds'] <= 20))
        ]
        
        for namn, mask in grupper:
            g = value[mask]
            if len(g) > 0:
                tillbaka = (g['vann'] * g['odds']).sum() / len(g)
                print(f"  {namn}: {len(g):,} st, {g['vann'].mean()*100:.1f}% vinst, {tillbaka:.2f} kr tillbaka")
    else:
        print(f"\n=== 4. Hoppar över value bets (alla hästar ger fel nivå) ===")
    
    # Spara resultat
    resultat = {
        'rader': len(test),
        'lopp': test['race_id'].nunique(),
        'tillbaka_alla': round(tillbaka_alla, 3),
        'tillbaka_favoriter': round(fav_tillbaka, 3),
        'ok': 0.70 <= tillbaka_alla <= 0.85
    }
    Path('data/verifiering.json').write_text(json.dumps(resultat, indent=2))
    print(f"\nSparade till data/verifiering.json")

if __name__ == '__main__':
    print("=== Fullständig verifiering ===\n")
    verifiera()
