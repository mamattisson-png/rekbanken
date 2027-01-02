#!/usr/bin/env python3
"""
Omträning av Rekbanken-modellen med alla features.

Features som beräknas:
- form_viktad: viktad snittplacering (senaste väger mer)
- bana_distans_snitt: snittplacering på bana + liknande distans
- bana_distans_vinst: vinst% på bana + liknande distans
- km_mot_median: km-tid jämfört med fältets median
- kusk_bana_vinst: kuskens vinst% på banan (kräver förberäknad data eller beräknas här)
- spar_bana_vinst: spårets vinst% på banan

Användning:
  1. Exportera: SELECT * FROM trav_starter WHERE datum >= '2022-01-01'
  2. Spara som data/trav_starter.csv
  3. python scripts/traning.py
"""

import json
import pandas as pd
import numpy as np
from pathlib import Path
from datetime import datetime
from collections import defaultdict

def ladda_data(path='data/trav_starter.csv'):
    df = pd.read_csv(path)
    df['datum'] = pd.to_datetime(df['datum'])
    df = df.sort_values(['datum', 'race_id', 'hast_kort']).reset_index(drop=True)
    print(f"Laddade {len(df):,} rader, {df['datum'].min().date()} – {df['datum'].max().date()}")
    return df

def berakna_kusk_spar_stat(df, senaste_ar=2):
    """Beräkna kusk×bana och spår×bana×startmetod statistik."""
    grans = df['datum'].max() - pd.DateOffset(years=senaste_ar)
    recent = df[df['datum'] >= grans].copy()
    recent = recent[recent['plats'].notna() & (recent['plats'] < 9)]
    
    # Kusk × bana
    kusk = recent.groupby(['kusk_id', 'bana']).agg(
        vinst_procent=('plats', lambda x: (x == 1).mean()),
        antal=('plats', 'count')
    ).reset_index()
    kusk = kusk[kusk['antal'] >= 5]
    kusk_dict = {(r.kusk_id, r.bana): r.vinst_procent for r in kusk.itertuples()}
    
    # Spår × bana × startmetod
    spar = recent.groupby(['bana', 'startmetod', 'spar']).agg(
        vinst_procent=('plats', lambda x: (x == 1).mean()),
        antal=('plats', 'count')
    ).reset_index()
    spar = spar[spar['antal'] >= 20]
    spar_dict = {(r.bana, r.startmetod, r.spar): r.vinst_procent for r in spar.itertuples()}
    
    print(f"Kusk-stat: {len(kusk_dict):,} kombinationer")
    print(f"Spår-stat: {len(spar_dict):,} kombinationer")
    return kusk_dict, spar_dict

def form_viktad(platser):
    """Viktad snittplacering. Senaste väger mer."""
    vikter = np.array([1.0, 0.85, 0.7, 0.55, 0.4, 0.3])
    platser = [p for p in platser if pd.notna(p) and p < 9]
    if not platser:
        return np.nan
    n = min(len(platser), len(vikter))
    return np.average(platser[-n:], weights=vikter[:n][::-1][:n])

def bana_distans_form(hist, bana, distans, tolerans=200):
    """Snittplacering och vinst% på bana + liknande distans."""
    if pd.isna(bana) or pd.isna(distans):
        return np.nan, np.nan
    relevanta = [h for h in hist if h.get('bana') == bana 
                 and pd.notna(h.get('distans')) 
                 and abs(h['distans'] - distans) <= tolerans
                 and pd.notna(h.get('plats')) and h['plats'] < 9]
    if len(relevanta) < 2:
        return np.nan, np.nan
    snitt = np.mean([h['plats'] for h in relevanta])
    vinst = np.mean([h['plats'] == 1 for h in relevanta])
    return snitt, vinst

def berakna_features(df, kusk_dict, spar_dict):
    """Beräkna alla features för varje start."""
    print("Beräknar features...")
    
    # Bygg historik per häst
    hist_per_hast = defaultdict(list)
    features = []
    
    for idx, row in df.iterrows():
        if idx % 50000 == 0:
            print(f"  {idx:,} / {len(df):,}")
        
        hast = row['hast_kort']
        hist = hist_per_hast[hast]
        
        # Form viktad
        platser = [h['plats'] for h in hist[-6:]]
        fv = form_viktad(platser)
        
        # Bana × distans
        bd_snitt, bd_vinst = bana_distans_form(hist, row['bana'], row['distans'])
        
        # Kusk på banan
        kusk_vinst = kusk_dict.get((row.get('kusk_id'), row['bana']), np.nan)
        
        # Spår på banan
        spar_vinst = spar_dict.get((row['bana'], row['startmetod'], row['spar']), np.nan)
        
        # Galopprisk (senaste 10)
        galopp_hist = [h.get('galopp') for h in hist[-10:] if h.get('galopp') is not None]
        galopp_risk = np.mean(galopp_hist) if galopp_hist else np.nan
        
        # Klassnivå-diff (dagens klass vs snitt)
        klasser = [h.get('klass_max') for h in hist[-10:] if pd.notna(h.get('klass_max'))]
        klass_snitt = np.mean(klasser) if klasser else np.nan
        klass_diff = (row.get('klass_max') - klass_snitt) / 100000 if pd.notna(klass_snitt) and pd.notna(row.get('klass_max')) else np.nan
        
        # Dagar sedan senaste start
        if hist:
            dagar = (row['datum'] - hist[-1]['datum']).days
            dagar_log = np.log1p(dagar)
        else:
            dagar_log = np.nan
        
        # Formtrend (stigande/fallande)
        if len(platser) >= 3:
            recent = [p for p in platser[-3:] if pd.notna(p)]
            older = [p for p in platser[-6:-3] if pd.notna(p)]
            if recent and older:
                form_trend = np.mean(older) - np.mean(recent)  # positiv = förbättring
            else:
                form_trend = np.nan
        else:
            form_trend = np.nan
        
        features.append({
            'form_viktad': fv,
            'bana_distans_snitt': bd_snitt,
            'bana_distans_vinst': bd_vinst,
            'kusk_bana_vinst': kusk_vinst,
            'spar_bana_vinst': spar_vinst,
            'galopp_risk': galopp_risk,
            'klass_diff': klass_diff,
            'dagar_sedan_log': dagar_log,
            'form_trend': form_trend
        })
        
        # Lägg till aktuell start i historik (för nästa)
        hist_per_hast[hast].append({
            'plats': row['plats'],
            'bana': row['bana'],
            'distans': row['distans'],
            'datum': row['datum'],
            'galopp': row.get('galopp'),
            'klass_max': row.get('klass_max')
        })
    
    feat_df = pd.DataFrame(features)
    return pd.concat([df.reset_index(drop=True), feat_df], axis=1)

def berakna_km_mot_median(df):
    """Beräkna km-tid jämfört med fältets median (per lopp)."""
    print("Beräknar km_mot_median...")
    
    def km_sek(t):
        if pd.isna(t):
            return np.nan
        try:
            parts = str(t).replace(',', '.').split('.')
            if len(parts) >= 2:
                return float(parts[0]) * 60 + float(parts[1])
        except:
            pass
        return np.nan
    
    df['km_sek'] = df['km_tid'].apply(km_sek)
    
    # Median per lopp
    median_per_lopp = df.groupby('race_id')['km_sek'].transform('median')
    df['km_mot_median'] = median_per_lopp - df['km_sek']
    
    return df

def traning(df):
    """Träna XGBoost."""
    try:
        import xgboost as xgb
        from sklearn.model_selection import train_test_split
        from sklearn.metrics import roc_auc_score, brier_score_loss
    except ImportError:
        print("Installera: pip install xgboost scikit-learn")
        return None
    
    feature_cols = [
        'form_viktad', 'bana_distans_snitt', 'bana_distans_vinst',
        'km_mot_median', 'kusk_bana_vinst', 'spar_bana_vinst',
        'galopp_risk', 'klass_diff', 'dagar_sedan_log', 'form_trend',
        'alder', 'spar', 'distans'
    ]
    feature_cols = [c for c in feature_cols if c in df.columns]
    
    df = df.dropna(subset=['plats'])
    df['vann'] = (df['plats'] == 1).astype(int)
    
    # Fyll NaN med median
    for c in feature_cols:
        df[c] = df[c].fillna(df[c].median())
    
    X = df[feature_cols]
    y = df['vann']
    
    print(f"Tränar på {len(X):,} starter, {len(feature_cols)} features")
    print(f"Vinst%: {y.mean()*100:.1f}%")
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    model = xgb.XGBClassifier(
        n_estimators=300,
        max_depth=6,
        learning_rate=0.05,
        scale_pos_weight=(y == 0).sum() / max((y == 1).sum(), 1),
        eval_metric='logloss',
        early_stopping_rounds=20
    )
    model.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)
    
    y_pred = model.predict_proba(X_test)[:, 1]
    auc = roc_auc_score(y_test, y_pred)
    brier = brier_score_loss(y_test, y_pred)
    
    print(f"\n=== XGBoost Resultat ===")
    print(f"AUC: {auc:.3f}")
    print(f"Brier: {brier:.4f}")
    
    # Testa LightGBM
    try:
        import lightgbm as lgb
        print("\nTränar LightGBM...")
        lgb_model = lgb.LGBMClassifier(
            n_estimators=300,
            max_depth=6,
            learning_rate=0.05,
            scale_pos_weight=(y == 0).sum() / max((y == 1).sum(), 1),
            verbose=-1
        )
        lgb_model.fit(X_train, y_train, eval_set=[(X_test, y_test)])
        lgb_pred = lgb_model.predict_proba(X_test)[:, 1]
        lgb_auc = roc_auc_score(y_test, lgb_pred)
        lgb_brier = brier_score_loss(y_test, lgb_pred)
        print(f"=== LightGBM Resultat ===")
        print(f"AUC: {lgb_auc:.3f}")
        print(f"Brier: {lgb_brier:.4f}")
        
        if lgb_auc > auc:
            print("LightGBM är bättre – sparar den istället")
            import joblib
            joblib.dump(lgb_model, 'lib/modell_lightgbm.pkl')
    except ImportError:
        print("LightGBM inte installerat (pip install lightgbm)")
    except Exception as e:
        print(f"LightGBM fel: {e}")
    
    importance = sorted(zip(feature_cols, model.feature_importances_), key=lambda x: -x[1])
    print("\nFeature importance:")
    for f, imp in importance:
        print(f"  {f}: {imp:.3f}")
    
    # Spara modellen för simulering
    try:
        import joblib
        joblib.dump(model, 'lib/modell_xgboost.pkl')
        print("Sparade modell till lib/modell_xgboost.pkl")
    except Exception as e:
        print(f"Kunde inte spara modell: {e}")
    
    return {
        'tranad': datetime.now().strftime('%Y-%m-%d'),
        'auc': round(auc, 3),
        'brier': round(brier, 4),
        'starter': len(X),
        'features': {f: round(float(imp), 4) for f, imp in importance},
        'modell': 'xgboost'
    }

def spara(resultat, path='lib/modell_ny.json'):
    Path(path).parent.mkdir(exist_ok=True)
    Path(path).write_text(json.dumps(resultat, indent=2, ensure_ascii=False))
    print(f"\nSparade till {path}")

if __name__ == '__main__':
    print("=== Rekbanken omträning ===\n")
    
    data_path = Path('data/trav_starter.csv')
    if not data_path.exists():
        print(f"Ingen data på {data_path}")
        print("\nExportera från Supabase:")
        print("  SELECT * FROM trav_starter WHERE datum >= '2022-01-01'")
        print("Spara som data/trav_starter.csv")
        exit(1)
    
    df = ladda_data(data_path)
    kusk_dict, spar_dict = berakna_kusk_spar_stat(df)
    df = berakna_features(df, kusk_dict, spar_dict)
    df = berakna_km_mot_median(df)
    
    resultat = traning(df)
    if resultat:
        spara(resultat)
        print("\nKlart!")
