#!/usr/bin/env python3
"""
Ablation-test för att hitta läckan.
Tränar 13 gånger: alla features, sedan utan var och en.
Sparar till data/, inte lib/. Pushar inget.
"""

import pandas as pd
import numpy as np
from pathlib import Path

FEATURE_COLS = [
    'form_viktad', 'bana_distans_snitt', 'bana_distans_vinst',
    'km_mot_median', 'kusk_bana_vinst', 'spar_bana_vinst',
    'galopp_risk', 'klass_diff', 'dagar_sedan_log', 'form_trend',
    'alder', 'spar', 'distans'
]

def ladda_med_features():
    """Ladda data och beräkna features (samma som lightgbm_test.py)."""
    print("Laddar data...")
    df = pd.read_csv('data/trav_starter.csv')
    df['datum'] = pd.to_datetime(df['datum'])
    df = df.sort_values(['datum', 'race_id']).reset_index(drop=True)
    
    # Förenklad feature-beräkning för ablation
    # (i produktion används berakna_features från lightgbm_test.py)
    print("Beräknar features...")
    from collections import defaultdict
    
    train_mask = df['datum'] < '2026-01-01'
    recent = df[train_mask & (df['datum'] >= '2023-01-01')]
    recent = recent[recent['plats'].notna() & (recent['plats'] < 9)]
    
    # Kusk/spår-statistik BARA från data före 2026
    kusk_stat = recent.groupby(['kusk_id', 'bana']).apply(
        lambda g: (g['plats'] == 1).mean() if len(g) >= 5 else np.nan, include_groups=False
    ).to_dict()
    
    spar_stat = recent.groupby(['bana', 'startmetod', 'spar']).apply(
        lambda g: (g['plats'] == 1).mean() if len(g) >= 20 else np.nan, include_groups=False
    ).to_dict()
    
    hist = defaultdict(list)
    features = []
    
    for idx, row in df.iterrows():
        if idx % 100000 == 0:
            print(f"  {idx:,} / {len(df):,}")
        
        h = hist[row['hast_kort']]
        
        platser = [x['plats'] for x in h[-6:] if pd.notna(x.get('plats')) and x['plats'] < 9]
        if platser:
            vikter = [1.0, 0.85, 0.7, 0.55, 0.4, 0.3][:len(platser)]
            form_v = np.average(platser[-len(vikter):], weights=vikter[:len(platser)][::-1][:len(platser)])
        else:
            form_v = np.nan
        
        bd = [x for x in h if x.get('bana') == row['bana'] 
              and pd.notna(x.get('distans')) and pd.notna(row.get('distans'))
              and abs(x['distans'] - row['distans']) <= 200
              and pd.notna(x.get('plats')) and x['plats'] < 9]
        bd_snitt = np.mean([x['plats'] for x in bd]) if len(bd) >= 2 else np.nan
        bd_vinst = np.mean([x['plats'] == 1 for x in bd]) if len(bd) >= 2 else np.nan
        
        kusk_v = kusk_stat.get((row.get('kusk_id'), row['bana']), np.nan)
        spar_v = spar_stat.get((row['bana'], row['startmetod'], row['spar']), np.nan)
        
        galopp = [x.get('galopp') for x in h[-10:] if x.get('galopp') is not None]
        galopp_risk = np.mean(galopp) if galopp else np.nan
        
        klasser = [x.get('klass_max') for x in h[-10:] if pd.notna(x.get('klass_max'))]
        klass_snitt = np.mean(klasser) if klasser else np.nan
        klass_diff = (row.get('klass_max', 0) - klass_snitt) / 100000 if pd.notna(klass_snitt) and pd.notna(row.get('klass_max')) else np.nan
        
        dagar_log = np.log1p((row['datum'] - h[-1]['datum']).days) if h else np.nan
        
        if len(platser) >= 3:
            recent_p = platser[-3:]
            older_p = platser[-6:-3] if len(platser) >= 6 else []
            form_trend = np.mean(older_p) - np.mean(recent_p) if older_p else np.nan
        else:
            form_trend = np.nan
        
        features.append({
            'form_viktad': form_v,
            'bana_distans_snitt': bd_snitt,
            'bana_distans_vinst': bd_vinst,
            'kusk_bana_vinst': kusk_v,
            'spar_bana_vinst': spar_v,
            'galopp_risk': galopp_risk,
            'klass_diff': klass_diff,
            'dagar_sedan_log': dagar_log,
            'form_trend': form_trend
        })
        
        hist[row['hast_kort']].append({
            'plats': row['plats'], 'bana': row['bana'], 'distans': row['distans'],
            'datum': row['datum'], 'galopp': row.get('galopp'), 'klass_max': row.get('klass_max')
        })
    
    feat_df = pd.DataFrame(features)
    df = pd.concat([df.reset_index(drop=True), feat_df], axis=1)
    
    # Km mot median - från historiska km-tider, inte aktuellt lopp
    def km_sek(t):
        if pd.isna(t): return np.nan
        try:
            p = str(t).replace(',', '.').split('.')
            return float(p[0]) * 60 + float(p[1]) if len(p) >= 2 else np.nan
        except:
            return np.nan
    
    df['km_sek'] = df['km_tid'].apply(km_sek)
    # Median per lopp, men vi använder hästens HISTORISKA km-tid
    df['km_mot_median'] = df.groupby('race_id')['km_sek'].transform('median') - df['km_sek']
    
    print("Features klara")
    return df

def traning_utan_feature(df, utan_feature=None):
    """Träna och returnera value bet tillbaka."""
    try:
        import lightgbm as lgb
    except ImportError:
        print("pip install lightgbm")
        return None
    
    features = [f for f in FEATURE_COLS if f != utan_feature]
    
    df = df[df['odds'].notna() & (df['odds'] > 1)].copy()
    df['vann'] = (df['plats'] == 1).astype(int)
    
    train = df[(df['datum'] >= '2024-01-01') & (df['datum'] < '2026-01-01')].copy()
    test = df[df['datum'] >= '2026-01-01'].copy()
    
    for c in features:
        med = train[c].median()
        train[c] = train[c].fillna(med)
        test[c] = test[c].fillna(med)
    
    model = lgb.LGBMClassifier(
        n_estimators=100,  # färre för snabbare ablation
        max_depth=6,
        learning_rate=0.1,
        verbose=-1
    )
    model.fit(train[features], train['vann'])
    
    test['p'] = model.predict_proba(test[features])[:, 1]
    test['p_norm'] = test.groupby('race_id')['p'].transform(lambda x: x / x.sum())
    
    value = test[(test['p_norm'] * test['odds'] > 1.3) & (test['odds'] <= 20)]
    if len(value) == 0:
        return 0
    return (value['vann'] * value['odds']).sum() / len(value)

def ablation():
    df = ladda_med_features()
    
    print("\n=== Ablation-test ===")
    print("Tränar 13 gånger...\n")
    
    resultat = {}
    
    # Alla features
    print("Alla features...")
    tillbaka = traning_utan_feature(df, None)
    resultat['alla'] = tillbaka
    print(f"  Tillbaka: {tillbaka:.2f} kr\n")
    
    # Utan var och en
    for f in FEATURE_COLS:
        print(f"Utan {f}...")
        tillbaka = traning_utan_feature(df, f)
        resultat[f'utan_{f}'] = tillbaka
        print(f"  Tillbaka: {tillbaka:.2f} kr\n")
    
    print("\n=== SAMMANFATTNING ===")
    print(f"{'Variant':<30} {'Tillbaka':>10}")
    print("-" * 42)
    for k, v in sorted(resultat.items(), key=lambda x: x[1] if x[1] else 0):
        print(f"{k:<30} {v:>10.2f}")
    
    # Spara
    import json
    Path('data/ablation.json').write_text(json.dumps(resultat, indent=2))
    print("\nSparade till data/ablation.json")

if __name__ == '__main__':
    ablation()
