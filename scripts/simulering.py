#!/usr/bin/env python3
"""
Simulera system mot historiska omgångar med tränad modell.

Kräver:
- data/trav_starter.csv
- lib/modell_xgboost.pkl (från traning.py)
"""

import json
import pandas as pd
import numpy as np
from pathlib import Path

BUDGET = 100
RADPRIS = 0.6

def ladda():
    df = pd.read_csv('data/trav_starter.csv')
    df['datum'] = pd.to_datetime(df['datum'])
    return df

def ladda_modell():
    path = Path('lib/modell_xgboost.pkl')
    if not path.exists():
        print("Ingen modell hittad")
        return None
    try:
        import joblib
        model = joblib.load(path)
        print(f"Laddade XGBoost-modell")
        return model
    except Exception as e:
        print(f"Kunde inte ladda modell: {e}")
        return None

def berakna_features_for_lopp(lopp_df):
    """Beräkna features för ett lopp (förenklad version)."""
    features = []
    for _, h in lopp_df.iterrows():
        # Använd tillgängliga kolumner
        f = {
            'form_viktad': h.get('form_viktad', 5),
            'bana_distans_snitt': h.get('bana_distans_snitt', 5),
            'bana_distans_vinst': h.get('bana_distans_vinst', 0.1),
            'km_mot_median': h.get('km_mot_median', 0),
            'kusk_bana_vinst': h.get('kusk_bana_vinst', 0.1),
            'spar_bana_vinst': h.get('spar_bana_vinst', 0.1),
            'galopp_risk': h.get('galopp_risk', 0.1),
            'klass_diff': h.get('klass_diff', 0),
            'dagar_sedan_log': h.get('dagar_sedan_log', 2),
            'form_trend': h.get('form_trend', 0),
            'alder': h.get('alder', 5),
            'spar': h.get('spar', 5),
            'distans': h.get('distans', 2140)
        }
        features.append(f)
    return pd.DataFrame(features)

def simulera(df, model):
    """Simulera system per dag."""
    resultat = []
    
    if model is None:
        print("Ingen modell – kan inte simulera")
        return resultat
    
    # Gruppera per datum
    for datum, dag in df.groupby('datum'):
        if dag['plats'].isna().all():
            continue
        
        lopp_lista = []
        for race_id, lopp in dag.groupby('race_id'):
            if len(lopp) < 3:
                continue
            
            # Beräkna features och prediktera
            X = berakna_features_for_lopp(lopp)
            X = X.fillna(X.median())
            
            try:
                probs = model.predict_proba(X)[:, 1]
            except:
                continue
            
            # Normalisera till chanser
            probs = probs / probs.sum()
            
            hastar = []
            for i, (_, h) in enumerate(lopp.iterrows()):
                odds = h.get('odds', 10)
                if pd.isna(odds) or odds <= 1:
                    odds = 10
                chans = probs[i]
                edge = chans * odds - 1
                hastar.append({
                    'nr': h.get('spar', i+1),
                    'namn': h.get('hast_kort', ''),
                    'odds': odds,
                    'chans': chans,
                    'edge': edge,
                    'plats': h.get('plats')
                })
            
            # Välj system baserat på edge
            med_edge = [h for h in hastar if h['edge'] > 0.05]
            med_edge.sort(key=lambda x: -x['edge'])
            
            if med_edge and med_edge[0]['chans'] > 0.20 and med_edge[0]['edge'] > 0.08:
                valda = [med_edge[0]]  # spik
            elif med_edge:
                valda = med_edge[:3]
            else:
                hastar.sort(key=lambda x: -x['chans'])
                valda = hastar[:2]
            
            lopp_lista.append({'valda': valda})
        
        if not lopp_lista:
            continue
        
        # Beräkna rader
        rader = 1
        for l in lopp_lista:
            rader *= len(l['valda'])
        kostnad = min(rader * RADPRIS, BUDGET)
        
        # Räkna vunna lopp
        vunna_lopp = sum(
            1 for l in lopp_lista
            if any(h['plats'] == 1 for h in l['valda'] if pd.notna(h['plats']))
        )
        vann = vunna_lopp == len(lopp_lista)  # alla lopp
        delvis = vunna_lopp > 0
        
        resultat.append({
            'datum': datum.strftime('%Y-%m-%d'),
            'lopp': len(lopp_lista),
            'vunna': vunna_lopp,
            'rader': rader,
            'kostnad': round(kostnad, 2),
            'vann': vann,
            'delvis': delvis
        })
    
    return resultat

def sammanfatta(resultat):
    if not resultat:
        return {'omgangar': 0, 'vinster': 0, 'delvisa': 0, 'traffprocent': 0, 'total_kostnad': 0, 'per_omgang': []}
    total_kostnad = sum(r['kostnad'] for r in resultat)
    vinster = sum(1 for r in resultat if r['vann'])
    delvisa = sum(1 for r in resultat if r.get('delvis'))
    return {
        'omgangar': len(resultat),
        'vinster': vinster,
        'delvisa': delvisa,
        'traffprocent': round(vinster / len(resultat) * 100, 1),
        'delvis_procent': round(delvisa / len(resultat) * 100, 1),
        'total_kostnad': round(total_kostnad, 2),
        'budget': BUDGET,
        'per_omgang': resultat
    }

if __name__ == '__main__':
    print("=== Simulering ===\n")
    
    df = ladda()
    print(f"Laddade {len(df):,} rader")
    
    model = ladda_modell()
    resultat = simulera(df, model)
    sammanfattning = sammanfatta(resultat)
    
    print(f"\nOmgångar: {sammanfattning['omgangar']}")
    print(f"Vinster: {sammanfattning['vinster']}")
    print(f"Träffprocent: {sammanfattning['traffprocent']}%")
    print(f"Total kostnad: {sammanfattning['total_kostnad']} kr")
    
    Path('data').mkdir(exist_ok=True)
    Path('data/simulering.json').write_text(json.dumps(sammanfattning, indent=2))
    print("\nSparade till data/simulering.json")
