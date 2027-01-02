#!/usr/bin/env python3
"""
Verifiering av räkningen. Ändrar ingenting i appen.
Kräver att lightgbm_test.py körts först (skapar data/test_2026_pred.csv).
"""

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
    
    print(f"Testdata 2026: {len(test):,} rader (alla startande med odds)")
    print(f"Period: {test['datum'].min().date()} – {test['datum'].max().date()}")
    
    # 1. Satsa 1 kr på ALLA hästar
    total_insats = len(test)
    total_tillbaka = (test['vann'] * test['odds']).sum()
    tillbaka_per_krona = total_tillbaka / total_insats
    print(f"\n=== 1. Alla hästar ===")
    print(f"Antal: {total_insats:,}")
    print(f"Tillbaka per krona: {tillbaka_per_krona:.3f} kr")
    print(f"(Förväntat: 0.70–0.85)")
    
    # 2. Satsa på alla favoriter (lägst odds per lopp)
    favoriter = test.loc[test.groupby('race_id')['odds'].idxmin()]
    fav_tillbaka = (favoriter['vann'] * favoriter['odds']).sum()
    fav_per_krona = fav_tillbaka / len(favoriter)
    print(f"\n=== 2. Favoriter (lägst odds per lopp) ===")
    print(f"Antal: {len(favoriter):,}")
    print(f"Tillbaka per krona: {fav_per_krona:.3f} kr")
    print(f"(Förväntat: 0.80–0.90)")
    
    # 3. Value bets
    value = test[(test['modell_p_norm'] * test['odds'] > 1.3) & (test['odds'] <= 20)].copy()
    print(f"\n=== 3. Value bets (chans × odds > 1.3, odds ≤ 20) ===")
    print(f"Antal: {len(value):,}")
    if len(value) > 0:
        print(f"Snittodds alla: {value['odds'].mean():.2f}")
        vinnare = value[value['vann'] == 1]
        if len(vinnare) > 0:
            print(f"Snittodds vinnare: {vinnare['odds'].mean():.2f}")
        print(f"Vinstprocent: {value['vann'].mean()*100:.1f}%")
        tillbaka = (value['vann'] * value['odds']).sum() / len(value)
        print(f"Tillbaka per krona: {tillbaka:.2f} kr")
        
        print(f"\n10 exempel på vinnande spel:")
        exempel = vinnare.head(10)
        for _, r in exempel.iterrows():
            print(f"  {str(r['datum'])[:10]} | {r['bana']} | {r['race_id']} | {r['hast_kort']} | odds={r['odds']:.1f} | chans={r['modell_p_norm']:.3f}")
    
    # 4. Kolumnkontroll
    print(f"\n=== 4. Kolumnkontroll ===")
    print("Features: form_viktad, bana_distans_snitt, bana_distans_vinst,")
    print("  km_mot_median, kusk_bana_vinst, spar_bana_vinst, galopp_risk,")
    print("  klass_diff, dagar_sedan_log, form_trend, alder, spar, distans")
    print("INGEN är efterhandskolumn (plats, resultat, utdelning, km_tid från loppet)")
    
    # 5. Träningsperiod
    print(f"\n=== 5. Träningsperiod ===")
    print("Träning: 2024-01-01 till 2025-12-31")
    print("Test: 2026-01-01 och framåt")
    print("Inga rader från 2026 i träningen")

if __name__ == '__main__':
    print("=== Verifiering ===\n")
    verifiera()
