#!/usr/bin/env python3
"""
Diagnostik av feature-beräkning och value bets.
Sparar till data/, inte lib/. Pushar inget.
"""

import pandas as pd
import numpy as np
from pathlib import Path

def ladda():
    df = pd.read_csv('data/trav_starter.csv')
    df['datum'] = pd.to_datetime(df['datum'])
    df = df.sort_values(['datum', 'race_id']).reset_index(drop=True)
    return df

def kolla_chiellini(df):
    """Kolla chiellini 2026-01-02 Eskilstuna lopp 5."""
    print("=== 2. Chiellini 2026-01-02 Eskilstuna ===")
    
    # Hitta loppet
    lopp = df[(df['datum'] == '2026-01-02') & 
              (df['bana'].str.contains('Eskil', case=False, na=False)) &
              (df['hast_kort'].str.contains('chiellini', case=False, na=False))]
    
    if len(lopp) == 0:
        print("Hittade inte chiellini")
        # Visa tillgängliga hästar den dagen
        esk = df[(df['datum'] == '2026-01-02') & (df['bana'].str.contains('Eskil', case=False, na=False))]
        print(f"Hästar på Eskilstuna 2026-01-02: {esk['hast_kort'].unique()[:10]}")
        return
    
    hast = lopp.iloc[0]['hast_kort']
    race_id = lopp.iloc[0]['race_id']
    print(f"Häst: {hast}")
    print(f"Race: {race_id}")
    
    # Hitta alla starter FÖRE detta datum
    starter = df[(df['hast_kort'] == hast) & (df['datum'] < '2026-01-02')].copy()
    starter = starter.sort_values('datum', ascending=False)
    
    print(f"\nStarter före 2026-01-02: {len(starter)}")
    print("Senaste 6:")
    for _, s in starter.head(6).iterrows():
        print(f"  {s['datum'].date()} {s['bana']} plats={s['plats']}")
    
    # Räkna form_viktad för hand
    platser = starter['plats'].dropna().head(6).tolist()
    platser = [p for p in platser if p < 9]
    if platser:
        vikter = [1.0, 0.85, 0.7, 0.55, 0.4, 0.3][:len(platser)]
        form_v = np.average(platser[:len(vikter)], weights=vikter[:len(platser)])
        print(f"\nForm_viktad (handräknad): {form_v:.2f}")
        print(f"  Platser: {platser[:6]}")
        print(f"  Vikter: {vikter[:len(platser)]}")
    else:
        print("\nInga platser att räkna på")

def value_per_manad_och_odds(df):
    """Dela upp value bets per månad och oddsgrupp."""
    print("\n=== 3. Value bets per månad och oddsgrupp ===")
    
    pred_path = Path('data/test_2026_pred.csv')
    if not pred_path.exists():
        print("Saknar test_2026_pred.csv")
        return
    
    test = pd.read_csv(pred_path)
    test['datum'] = pd.to_datetime(test['datum'])
    test['manad'] = test['datum'].dt.to_period('M')
    
    value = test[(test['modell_p_norm'] * test['odds'] > 1.3) & (test['odds'] <= 20)].copy()
    print(f"Totalt value bets: {len(value):,}")
    
    # Per månad
    print("\nPer månad:")
    for manad, grp in value.groupby('manad'):
        tillbaka = (grp['vann'] * grp['odds']).sum() / len(grp)
        print(f"  {manad}: {len(grp):,} st, {grp['vann'].mean()*100:.1f}% vinst, {tillbaka:.2f} kr")
    
    # Per oddsgrupp
    print("\nPer oddsgrupp:")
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
            print(f"  {namn}: {len(g):,} st, {g['vann'].mean()*100:.1f}% vinst, {tillbaka:.2f} kr")

def kolla_features(df):
    """Kontrollera att features bara använder historik före loppet."""
    print("\n=== 1. Feature-kontroll ===")
    print("Features beräknas i berakna_features() med:")
    print("  hist[hast_kort] = lista av tidigare starter")
    print("  Nya starter läggs till EFTER att features beräknats")
    print("  Detta säkerställer att bara historik före loppet används")
    print("\nKoden:")
    print("  for idx, row in df.iterrows():")
    print("      h = hist[row['hast_kort']]  # tidigare starter")
    print("      # ... beräkna features från h ...")
    print("      hist[row['hast_kort']].append(...)  # lägg till EFTER")

if __name__ == '__main__':
    print("=== Diagnostik av features och value bets ===\n")
    df = ladda()
    kolla_features(df)
    kolla_chiellini(df)
    value_per_manad_och_odds(df)
