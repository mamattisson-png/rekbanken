#!/usr/bin/env python3
"""
Simulera system mot historiska omgångar.

Beräknar features korrekt och använder tränad modell.
"""

import json
import pandas as pd
import numpy as np
from pathlib import Path
from collections import defaultdict

BUDGETAR = [100, 200, 500, 1000]
RADPRIS = 0.6

def ladda():
    df = pd.read_csv('data/trav_starter.csv')
    df['datum'] = pd.to_datetime(df['datum'])
    df = df.sort_values(['datum', 'race_id']).reset_index(drop=True)
    print(f"Laddade {len(df):,} rader")
    
    # Ladda spelform om den finns
    spelform_path = Path('data/spelform.json')
    if spelform_path.exists():
        import json
        spelform = json.loads(spelform_path.read_text())
        df['spelform'] = df['race_id'].map(spelform)
        print(f"Kopplade spelform till {df['spelform'].notna().sum():,} rader")
    else:
        df['spelform'] = None
        print("Ingen spelform-data (kör hamta_spelform.py)")
    
    return df

def ladda_modell():
    # Föredra LightGBM om den finns
    for path, namn in [('lib/modell_lightgbm.pkl', 'LightGBM'), ('lib/modell_xgboost.pkl', 'XGBoost')]:
        p = Path(path)
        if p.exists():
            try:
                import joblib
                model = joblib.load(p)
                print(f"Laddade {namn}-modell")
                return model
            except Exception as e:
                print(f"Kunde inte ladda {namn}: {e}")
    print("Ingen modell hittad")
    return None

def berakna_alla_features(df):
    """Beräkna features för alla starter (samma logik som traning.py)."""
    print("Beräknar features...")
    
    # Kusk/spår-statistik
    recent = df[df['datum'] >= df['datum'].max() - pd.DateOffset(years=2)]
    recent = recent[recent['plats'].notna() & (recent['plats'] < 9)]
    
    kusk_stat = recent.groupby(['kusk_id', 'bana']).apply(
        lambda g: (g['plats'] == 1).mean() if len(g) >= 5 else np.nan
    ).to_dict()
    
    spar_stat = recent.groupby(['bana', 'startmetod', 'spar']).apply(
        lambda g: (g['plats'] == 1).mean() if len(g) >= 20 else np.nan
    ).to_dict()
    
    # Historik per häst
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
        
        # Kusk/spår
        kusk_v = kusk_stat.get((row.get('kusk_id'), row['bana']), np.nan)
        spar_v = spar_stat.get((row['bana'], row['startmetod'], row['spar']), np.nan)
        
        # Galopp
        galopp = [x.get('galopp') for x in h[-10:] if x.get('galopp') is not None]
        galopp_risk = np.mean(galopp) if galopp else np.nan
        
        # Klass
        klasser = [x.get('klass_max') for x in h[-10:] if pd.notna(x.get('klass_max'))]
        klass_snitt = np.mean(klasser) if klasser else np.nan
        klass_diff = (row.get('klass_max', 0) - klass_snitt) / 100000 if pd.notna(klass_snitt) and pd.notna(row.get('klass_max')) else np.nan
        
        # Dagar
        dagar_log = np.log1p((row['datum'] - h[-1]['datum']).days) if h else np.nan
        
        # Formtrend
        if len(platser) >= 3:
            recent_p = platser[-3:]
            older_p = platser[-6:-3] if len(platser) >= 6 else platser[:len(platser)//2]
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
        
        # Lägg till i historik
        hist[row['hast_kort']].append({
            'plats': row['plats'],
            'bana': row['bana'],
            'distans': row['distans'],
            'datum': row['datum'],
            'galopp': row.get('galopp'),
            'klass_max': row.get('klass_max')
        })
    
    feat_df = pd.DataFrame(features)
    df = pd.concat([df, feat_df], axis=1)
    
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

def identifiera_spelform(antal_lopp):
    """Gissa spelform baserat på antal lopp."""
    if antal_lopp >= 7:
        return 'V75'
    elif antal_lopp == 6:
        return 'V64'
    elif antal_lopp == 5:
        return 'V5'
    elif antal_lopp == 4:
        return 'V4'
    elif antal_lopp == 2:
        return 'DD'
    else:
        return f'{antal_lopp}-lopp'

def simulera(df, model):
    """Simulera system per spelform."""
    if model is None:
        return []
    
    feature_cols = ['form_viktad', 'bana_distans_snitt', 'bana_distans_vinst',
                    'km_mot_median', 'kusk_bana_vinst', 'spar_bana_vinst',
                    'galopp_risk', 'klass_diff', 'dagar_sedan_log', 'form_trend',
                    'alder', 'spar', 'distans']
    
    resultat = []
    debug_count = 0
    
    for datum, dag in df.groupby('datum'):
        if dag['plats'].isna().all():
            continue
        
        lopp_lista = []
        for race_id, lopp in dag.groupby('race_id'):
            if len(lopp) < 3:
                continue
            
            # Features
            X = lopp[feature_cols].copy()
            for c in feature_cols:
                X[c] = X[c].fillna(X[c].median() if X[c].notna().any() else 0)
            
            try:
                probs = model.predict_proba(X)[:, 1]
                probs = probs / probs.sum()
            except Exception as e:
                if debug_count < 3:
                    print(f"Prediktion fel: {e}")
                    debug_count += 1
                continue
            
            # Bygg hästlista
            hastar = []
            for i, (_, h) in enumerate(lopp.iterrows()):
                odds = h.get('odds', 10)
                if pd.isna(odds) or odds <= 1:
                    odds = 10
                hastar.append({
                    'nr': int(h.get('spar', i+1)) if pd.notna(h.get('spar')) else i+1,
                    'odds': float(odds),
                    'chans': float(probs[i]),
                    'edge': float(probs[i] * odds - 1),
                    'plats': h.get('plats')
                })
            
            # Välj baserat på edge
            med_edge = sorted([h for h in hastar if h['edge'] > 0.05], key=lambda x: -x['edge'])
            
            if med_edge and med_edge[0]['chans'] > 0.15:
                valda = med_edge[:2]  # max 2
            else:
                hastar.sort(key=lambda x: -x['chans'])
                valda = hastar[:2]
            
            lopp_lista.append({'valda': valda, 'vinnare': next((h['nr'] for h in hastar if h['plats'] == 1), None)})
        
        if not lopp_lista:
            continue
        
        # Räkna rätt
        ratt = sum(1 for l in lopp_lista if l['vinnare'] in [h['nr'] for h in l['valda']])
        
        rader = 1
        for l in lopp_lista:
            rader *= len(l['valda'])
        
        # Använd riktig spelform om den finns
        spelform = lopp_lista[0].get('spelform') if lopp_lista else None
        if not spelform:
            spelform = identifiera_spelform(len(lopp_lista))
        resultat.append({
            'datum': datum.strftime('%Y-%m-%d'),
            'spelform': spelform,
            'lopp': len(lopp_lista),
            'ratt': ratt,
            'rader': rader,
            'kostnad': round(min(rader * RADPRIS, budget), 2),
            'vann': ratt == len(lopp_lista)
        })
    
    return resultat

def hamta_utdelning(datum, spelform):
    """Hämta utdelning från ATG för ett datum och spelform."""
    try:
        import requests
        r = requests.get(f'https://www.atg.se/services/racinginfo/v1/api/calendar/day/{datum}', timeout=5)
        if r.status_code != 200:
            return None
        data = r.json()
        for typ, games in data.get('games', {}).items():
            if typ.upper() == spelform:
                for g in games or []:
                    game_id = g.get('id')
                    if game_id:
                        gr = requests.get(f'https://www.atg.se/services/racinginfo/v1/api/games/{game_id}', timeout=5)
                        if gr.status_code == 200:
                            gd = gr.json()
                            payouts = gd.get('pools', {}).get(spelform, {}).get('result', {}).get('payouts', {})
                            if payouts:
                                return {k: v/100 for k, v in payouts.items()}  # öre till kr
        return None
    except:
        return None

def berakna_edge_stats(df, model):
    """Beräkna hur ofta edge-hästar vinner vs favoriter."""
    print("Beräknar edge-statistik...")
    
    feature_cols = ['form_viktad', 'bana_distans_snitt', 'bana_distans_vinst',
                    'km_mot_median', 'kusk_bana_vinst', 'spar_bana_vinst',
                    'galopp_risk', 'klass_diff', 'dagar_sedan_log', 'form_trend',
                    'alder', 'spar', 'distans']
    
    edge_vinster = 0
    edge_totalt = 0
    fav_vinster = 0
    fav_totalt = 0
    
    for race_id, lopp in df.groupby('race_id'):
        if len(lopp) < 3 or lopp['plats'].isna().all():
            continue
        
        X = lopp[feature_cols].copy()
        for c in feature_cols:
            X[c] = X[c].fillna(X[c].median() if X[c].notna().any() else 0)
        
        try:
            probs = model.predict_proba(X)[:, 1]
            probs = probs / probs.sum()
        except:
            continue
        
        for i, (_, h) in enumerate(lopp.iterrows()):
            odds = h.get('odds', 10)
            if pd.isna(odds) or odds <= 1:
                continue
            edge = probs[i] * odds - 1
            vann = h.get('plats') == 1
            
            if edge > 0.1:
                edge_totalt += 1
                if vann:
                    edge_vinster += 1
            if odds < 4:  # favorit
                fav_totalt += 1
                if vann:
                    fav_vinster += 1
    
    return {
        'edge_traff': round(edge_vinster / edge_totalt * 100, 1) if edge_totalt else 0,
        'edge_antal': edge_totalt,
        'favorit_traff': round(fav_vinster / fav_totalt * 100, 1) if fav_totalt else 0,
        'favorit_antal': fav_totalt
    }

def sammanfatta(resultat):
    if not resultat:
        return {'omgangar': 0, 'per_budget': {}, 'per_omgang': []}
    
    # Summera per budget
    per_budget = {b: {'total_kostnad': 0, 'total_ratt': 0, 'total_lopp': 0, 'omgangar': 0} for b in BUDGETAR}
    
    for r in resultat:
        for budget, data in r.get('budget', {}).items():
            budget = int(budget)
            if budget in per_budget:
                per_budget[budget]['total_kostnad'] += data['kostnad']
                per_budget[budget]['total_ratt'] += data['ratt']
                per_budget[budget]['total_lopp'] += r['lopp']
                per_budget[budget]['omgangar'] += 1
    
    # Beräkna snitt
    for b, d in per_budget.items():
        d['snitt_ratt'] = round(d['total_ratt'] / d['omgangar'], 1) if d['omgangar'] else 0
        d['total_kostnad'] = round(d['total_kostnad'], 0)
    
    return {
        'omgangar': len(resultat),
        'per_budget': per_budget,
        'per_omgang': resultat[-100:]  # senaste 100
    }

if __name__ == '__main__':
    print("=== Simulering ===\n")
    
    df = ladda()
    model = ladda_modell()
    
    if model is None:
        print("Avbryter – ingen modell")
        exit(1)
    
    df = berakna_alla_features(df)
    edge_stats = berakna_edge_stats(df, model)
    resultat = simulera(df, model)
    sammanfattning = sammanfatta(resultat)
    sammanfattning['edge'] = edge_stats
    
    print(f"\n=== Edge vs Favorit ===")
    e = sammanfattning.get('edge', {})
    print(f"Edge-hästar: {e.get('edge_traff', 0)}% träff ({e.get('edge_antal', 0)} st)")
    print(f"Favoriter: {e.get('favorit_traff', 0)}% träff ({e.get('favorit_antal', 0)} st)")
    
    print(f"\n=== Resultat ===")
    print(f"Omgångar: {sammanfattning['omgangar']}")
    print(f"\nPer budget:")
    for b, d in sorted(sammanfattning['per_budget'].items()):
        print(f"  {b} kr: snitt {d['snitt_ratt']} rätt, totalt insatst {d['total_kostnad']:.0f} kr")
    
    Path('data').mkdir(exist_ok=True)
    Path('data/simulering.json').write_text(json.dumps(sammanfattning, indent=2))
    print("\nSparade till data/simulering.json")
