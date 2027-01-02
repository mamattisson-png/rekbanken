#!/usr/bin/env python3
"""
Omträning av Rekbanken-modellen med nya features.

Kräver:
- pandas, numpy, xgboost, scikit-learn
- Exporterad data från Supabase (trav_starter) som CSV eller direkt anslutning

Användning:
  1. Exportera data: SELECT * FROM trav_starter WHERE datum >= '2023-01-01' 
  2. Spara som data/trav_starter.csv
  3. python scripts/traning.py

Output: uppdaterad lib/modell.json med nya vikter
"""

import json
import pandas as pd
import numpy as np
from pathlib import Path
from datetime import datetime

# Nya features som ska inkluderas
NYA_FEATURES = [
    'form_viktad',
    'bana_distans_snitt', 
    'bana_distans_vinst',
    'km_mot_median',
    'kusk_bana_vinst',
    'spar_bana_vinst'
]

def ladda_data(path='data/trav_starter.csv'):
    """Ladda historisk data."""
    df = pd.read_csv(path)
    df['datum'] = pd.to_datetime(df['datum'])
    return df.sort_values(['datum', 'race_id'])

def berakna_features(df):
    """
    Beräkna features för varje start.
    Detta är en förenklad version – i produktion används uppgifter() från modell.js.
    """
    # Gruppera per häst för historik
    df = df.sort_values(['hast_kort', 'datum'])
    
    # Form viktad (senaste 6, viktade)
    def form_viktad(g):
        vikter = np.array([1.0, 0.85, 0.7, 0.55, 0.4, 0.3])
        platser = g['plats'].shift(1).values  # exkludera aktuell
        result = []
        for i in range(len(g)):
            hist = platser[max(0, i-6):i]
            hist = hist[~np.isnan(hist)]
            hist = hist[hist < 9]
            if len(hist) == 0:
                result.append(np.nan)
            else:
                v = vikter[:len(hist)]
                result.append(np.average(hist[-len(v):], weights=v[:len(hist)][::-1][:len(hist)]))
        return result
    
    df['form_viktad'] = df.groupby('hast_kort', group_keys=False).apply(
        lambda g: pd.Series(form_viktad(g), index=g.index)
    )
    
    # Fler features kan läggas till här...
    # bana_distans_snitt, kusk_bana_vinst etc. kräver mer logik
    
    return df

def traning(df):
    """Träna XGBoost och returnera vikter."""
    try:
        import xgboost as xgb
        from sklearn.model_selection import train_test_split
        from sklearn.metrics import roc_auc_score, brier_score_loss
    except ImportError:
        print("Installera: pip install xgboost scikit-learn")
        return None
    
    # Features att använda (befintliga + nya)
    feature_cols = [
        'log_odds_andel', 'streck', 'snitt_plac5', 'km_bast5_rel',
        'barfota_idag', 'alder', 'form_viktad'
        # Lägg till fler när de är beräknade
    ]
    
    # Filtrera till kolumner som finns
    feature_cols = [c for c in feature_cols if c in df.columns]
    
    df = df.dropna(subset=feature_cols + ['plats'])
    df['vann'] = (df['plats'] == 1).astype(int)
    
    X = df[feature_cols]
    y = df['vann']
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    model = xgb.XGBClassifier(
        n_estimators=200,
        max_depth=5,
        learning_rate=0.1,
        scale_pos_weight=(y == 0).sum() / (y == 1).sum(),
        use_label_encoder=False,
        eval_metric='logloss'
    )
    model.fit(X_train, y_train)
    
    # Utvärdera
    y_pred = model.predict_proba(X_test)[:, 1]
    auc = roc_auc_score(y_test, y_pred)
    brier = brier_score_loss(y_test, y_pred)
    
    print(f"AUC: {auc:.3f}")
    print(f"Brier: {brier:.4f}")
    
    # Extrahera vikter (förenklat – XGBoost har inte linjära vikter)
    # I praktiken sparas hela modellen, men här visar vi feature importance
    importance = dict(zip(feature_cols, model.feature_importances_))
    
    return {
        'tranad': datetime.now().strftime('%Y-%m-%d'),
        'auc': round(auc, 3),
        'brier': round(brier, 4),
        'features': importance,
        'modell': 'xgboost'
    }

def spara(resultat, path='lib/modell_ny.json'):
    """Spara resultat."""
    Path(path).write_text(json.dumps(resultat, indent=2))
    print(f"Sparade till {path}")

if __name__ == '__main__':
    print("=== Rekbanken omträning ===")
    print()
    print("Detta skript kräver exporterad data.")
    print("Steg:")
    print("1. Exportera från Supabase: SELECT * FROM trav_starter WHERE datum >= '2023-01-01'")
    print("2. Spara som data/trav_starter.csv")
    print("3. Kör: python scripts/traning.py")
    print()
    
    data_path = Path('data/trav_starter.csv')
    if data_path.exists():
        df = ladda_data(data_path)
        print(f"Laddade {len(df)} rader")
        df = berakna_features(df)
        resultat = traning(df)
        if resultat:
            spara(resultat)
    else:
        print(f"Ingen data hittad på {data_path}")
        print("Exportera data från Supabase först.")
