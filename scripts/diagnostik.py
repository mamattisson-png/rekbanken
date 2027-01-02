#!/usr/bin/env python3
"""
Diagnostik av testdatan. Ändrar ingenting.
"""

import pandas as pd
import numpy as np
from pathlib import Path

def diagnostik():
    df = pd.read_csv('data/trav_starter.csv')
    df['datum'] = pd.to_datetime(df['datum'])
    
    # Bara 2026
    test = df[df['datum'] >= '2026-01-01'].copy()
    print(f"=== Testdata 2026 ===")
    print(f"Totalt rader: {len(test):,}")
    print(f"Unika lopp (race_id): {test['race_id'].nunique():,}")
    
    # 1. Startande per lopp
    per_lopp = test.groupby('race_id').size()
    print(f"\n=== 1. Startande per lopp ===")
    print(f"Medel: {per_lopp.mean():.1f}")
    print(f"Median: {per_lopp.median():.0f}")
    print(f"Min: {per_lopp.min()}")
    print(f"Max: {per_lopp.max()}")
    print(f"Lopp med < 8 startande: {(per_lopp < 8).sum():,}")
    print(f"Lopp med < 5 startande: {(per_lopp < 5).sum():,}")
    
    # Kolla ett specifikt lopp
    print(f"\n=== Exempel: 2026-01-02 Eskilstuna ===")
    esk = test[(test['datum'] == '2026-01-02') & (test['bana'].str.contains('Eskil', case=False, na=False))]
    if len(esk) > 0:
        for race_id, grp in esk.groupby('race_id'):
            print(f"  {race_id}: {len(grp)} startande")
            print(f"    Plats-värden: {sorted(grp['plats'].dropna().unique().tolist())}")
    else:
        print("  Ingen data för Eskilstuna 2026-01-02")
        print(f"  Banor den dagen: {test[test['datum'] == '2026-01-02']['bana'].unique()[:5]}")
    
    # 2. Kolla vad som filtreras bort
    print(f"\n=== 2. Filtrering ===")
    print(f"Rader med plats=NaN: {test['plats'].isna().sum():,}")
    print(f"Rader med plats>=9: {(test['plats'] >= 9).sum():,}")
    print(f"Rader med odds=NaN: {test['odds'].isna().sum():,}")
    print(f"Rader med odds<=1: {(test['odds'] <= 1).sum():,}")
    
    # 3. Vinnare per lopp
    print(f"\n=== 3. Vinnare per lopp ===")
    vinnare = test[test['plats'] == 1].groupby('race_id').size()
    print(f"Lopp med 0 vinnare: {(vinnare == 0).sum() if len(vinnare) > 0 else 'N/A'}")
    print(f"Lopp med 1 vinnare: {(vinnare == 1).sum():,}")
    print(f"Lopp med >1 vinnare: {(vinnare > 1).sum():,}")
    print(f"Lopp utan vinnare (plats=1 saknas): {test['race_id'].nunique() - len(vinnare):,}")
    
    # 4. Kolla kolumner
    print(f"\n=== 4. Kolumner i datan ===")
    print(f"Kolumner: {list(test.columns)}")
    
    # 5. Kolla om det finns galopp/diskvalificering-kolumn
    print(f"\n=== 5. Status-kolumner ===")
    for col in ['galopp', 'diskvalificerad', 'struken', 'status', 'resultat']:
        if col in test.columns:
            print(f"  {col}: {test[col].value_counts().head(3).to_dict()}")
        else:
            print(f"  {col}: saknas")

if __name__ == '__main__':
    print("=== Diagnostik ===\n")
    diagnostik()
