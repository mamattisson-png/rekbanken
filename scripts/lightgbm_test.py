#!/usr/bin/env python3
"""
LightGBM-träning med strikt tidsseparation.

Träning: 2024-01-01 till 2025-12-31
Test: BARA 2026 (ingen rad från 2026 i träning eller validering)

Rapporterar:
1. Log-loss för vinnare (modell vs odds)
2. Samma för V-avdelningar
3. Value bets (chans × odds > 1.3, odds ≤ 20)
"""

import json
import pandas as pd
import numpy as np
from pathlib import Path
from datetime import datetime

def ladda():
    df = pd.read_csv('data/trav_starter.csv')
    df['datum'] = pd.to_datetime(df['datum'])
    df = df.sort_values(['datum', 'race_id']).reset_index(drop=True)
    print(f"Laddade {len(df):,} rader, {df['datum'].min().date()} – {df['datum'].max().date()}")
    return df

def berakna_features(df):
    """Beräkna features (samma som traning.py)."""
    print("Beräknar features...")
    from collections import defaultdict
    
    # Kusk/spår-statistik (bara från data före 2026)
    train_mask = df['datum'] < '2026-01-01'
    recent = df[train_mask & (df['datum'] >= '2023-01-01')]
    recent = recent[recent['plats'].notna() & (recent['plats'] < 9)]
    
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
        
        # Form viktad
        platser = [x['plats'] for x in h[-6:] if pd.notna(x.get('plats')) and x['plats'] < 9]
        if platser:
            vikter = [1.0, 0.85, 0.7, 0.55, 0.4, 0.3][:len(platser)]
            form_v = np.average(platser[-len(vikter):], weights=vikter[:len(platser)][::-1][:len(platser)])
        else:
            form_v = np.nan
        
        # Bana × distans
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
        
        # Km mot median beräknas senare per lopp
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
    
    # Km mot median
    def km_sek(t):
        if pd.isna(t): return np.nan
        try:
            p = str(t).replace(',', '.').split('.')
            return float(p[0]) * 60 + float(p[1]) if len(p) >= 2 else np.nan
        except:
            return np.nan
    
    df['km_sek'] = df['km_tid'].apply(km_sek)
    df['km_mot_median'] = df.groupby('race_id')['km_sek'].transform('median') - df['km_sek']
    
    print("Features klara")
    return df

def log_loss(y_true, y_pred, eps=1e-15):
    """Log-loss för binär klassificering."""
    y_pred = np.clip(y_pred, eps, 1 - eps)
    return -np.mean(y_true * np.log(y_pred) + (1 - y_true) * np.log(1 - y_pred))

def odds_baseline(df):
    """Chans från odds, normerad per lopp."""
    df = df.copy()
    df['odds_p'] = 1 / df['odds'].clip(lower=1.01)
    df['odds_p_norm'] = df.groupby('race_id')['odds_p'].transform(lambda x: x / x.sum())
    return df['odds_p_norm'].values

def traning_och_test(df):
    """Träna på 2024-2025, testa på 2026."""
    try:
        import lightgbm as lgb
        from sklearn.metrics import log_loss as sk_log_loss
    except ImportError:
        print("Installera: pip install lightgbm scikit-learn")
        return None
    
    feature_cols = [
        'form_viktad', 'bana_distans_snitt', 'bana_distans_vinst',
        'km_mot_median', 'kusk_bana_vinst', 'spar_bana_vinst',
        'galopp_risk', 'klass_diff', 'dagar_sedan_log', 'form_trend',
        'alder', 'spar', 'distans'
    ]
    
    # Inkludera ALLA som startade (galopp, diskade, oplacerade)
    # Bara filtrera bort de utan odds (strukna)
    df = df[df['odds'].notna() & (df['odds'] > 1)].copy()
    df['vann'] = (df['plats'] == 1).astype(int)  # NaN plats = inte vinnare
    
    # Strikt split
    train = df[(df['datum'] >= '2024-01-01') & (df['datum'] < '2026-01-01')].copy()
    test = df[df['datum'] >= '2026-01-01'].copy()
    
    print(f"\nTräning: {len(train):,} rader ({train['datum'].min().date()} – {train['datum'].max().date()})")
    print(f"Test: {len(test):,} rader ({test['datum'].min().date()} – {test['datum'].max().date()})")
    
    # Fyll NaN med träningsmedian
    for c in feature_cols:
        med = train[c].median()
        train[c] = train[c].fillna(med)
        test[c] = test[c].fillna(med)
    
    X_train, y_train = train[feature_cols], train['vann']
    X_test, y_test = test[feature_cols], test['vann']
    
    # Träna LightGBM
    print("\nTränar LightGBM...")
    model = lgb.LGBMClassifier(
        n_estimators=300,
        max_depth=6,
        learning_rate=0.05,
        scale_pos_weight=(y_train == 0).sum() / max((y_train == 1).sum(), 1),
        verbose=-1
    )
    model.fit(X_train, y_train)
    
    # Prediktioner
    test['modell_p'] = model.predict_proba(X_test)[:, 1]
    test['modell_p_norm'] = test.groupby('race_id')['modell_p'].transform(lambda x: x / x.sum())
    test['odds_p_norm'] = odds_baseline(test)
    
    # 1. Log-loss alla
    ll_modell = log_loss(test['vann'].values, test['modell_p_norm'].values)
    ll_odds = log_loss(test['vann'].values, test['odds_p_norm'].values)
    
    print(f"\n=== 1. Log-loss (alla lopp 2026) ===")
    print(f"Modell: {ll_modell:.4f}")
    print(f"Odds:   {ll_odds:.4f}")
    print(f"Skillnad: {ll_odds - ll_modell:+.4f} (positiv = modell bättre)")
    
    # 2. Log-loss V-avdelningar (om spelform finns)
    if 'spelform' in test.columns and test['spelform'].notna().any():
        v_mask = test['spelform'].str.startswith('V', na=False)
        if v_mask.sum() > 0:
            ll_modell_v = log_loss(test.loc[v_mask, 'vann'].values, test.loc[v_mask, 'modell_p_norm'].values)
            ll_odds_v = log_loss(test.loc[v_mask, 'vann'].values, test.loc[v_mask, 'odds_p_norm'].values)
            print(f"\n=== 2. Log-loss (V-avdelningar 2026) ===")
            print(f"Modell: {ll_modell_v:.4f}")
            print(f"Odds:   {ll_odds_v:.4f}")
            print(f"Antal: {v_mask.sum():,}")
        else:
            print("\n=== 2. Inga V-avdelningar hittade ===")
            ll_modell_v = ll_odds_v = None
    else:
        print("\n=== 2. Ingen spelform-data ===")
        ll_modell_v = ll_odds_v = None
    
    # 3. Value bets
    value = test[(test['modell_p_norm'] * test['odds'] > 1.3) & (test['odds'] <= 20)].copy()
    if len(value) > 0:
        vinst_pct = (value['vann'].sum() / len(value)) * 100
        # Tillbaka per krona: om vi satsar 1 kr på varje, vad får vi tillbaka
        tillbaka = (value['vann'] * value['odds']).sum() / len(value)
        print(f"\n=== 3. Value bets (chans × odds > 1.3, odds ≤ 20) ===")
        print(f"Antal: {len(value):,}")
        print(f"Vinstprocent: {vinst_pct:.1f}%")
        print(f"Tillbaka per krona: {tillbaka:.2f} kr")
    else:
        print("\n=== 3. Inga value bets ===")
        vinst_pct = tillbaka = None
    
    # Spara testdata med prediktioner för verifiering
    test[['datum', 'bana', 'race_id', 'hast_kort', 'odds', 'plats', 'vann', 'modell_p_norm', 'odds_p_norm']].to_csv(
        'data/test_2026_pred.csv', index=False
    )
    print("Sparade prediktioner till data/test_2026_pred.csv")
    
    return {
        'tranad': datetime.now().strftime('%Y-%m-%d'),
        'train_period': '2024-01-01 till 2025-12-31',
        'test_period': '2026',
        'train_rows': len(train),
        'test_rows': len(test),
        'logloss_modell': round(ll_modell, 4),
        'logloss_odds': round(ll_odds, 4),
        'logloss_modell_v': round(ll_modell_v, 4) if ll_modell_v else None,
        'logloss_odds_v': round(ll_odds_v, 4) if ll_odds_v else None,
        'value_antal': len(value) if len(value) > 0 else 0,
        'value_vinst_pct': round(vinst_pct, 1) if vinst_pct else None,
        'value_tillbaka': round(tillbaka, 2) if tillbaka else None
    }

if __name__ == '__main__':
    print("=== LightGBM med strikt tidsseparation ===\n")
    
    df = ladda()
    
    # Ladda spelform om den finns
    spelform_path = Path('data/spelform.json')
    if spelform_path.exists():
        spelform = json.loads(spelform_path.read_text())
        df['spelform'] = df['race_id'].map(spelform)
        print(f"Spelform kopplad till {df['spelform'].notna().sum():,} rader")
    
    df = berakna_features(df)
    resultat = traning_och_test(df)
    
    if resultat:
        Path('data/lightgbm_resultat.json').write_text(json.dumps(resultat, indent=2))
        print(f"\nSparade till data/lightgbm_resultat.json")
        print("\n=== SAMMANFATTNING ===")
        print(json.dumps(resultat, indent=2))
