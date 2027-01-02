# Förberedelse för omträning av modellen med nya features.
# Detta skript visar strukturen. Själva träningen kräver:
# - Python med xgboost, pandas, scikit-learn
# - Tillgång till historisk data (Supabase eller Neon)
#
# Kör inte detta direkt – det är en mall.

"""
Nya features att inkludera i träningen:

Från hästens egen historik (redan i uppgifter()):
- form_viktad
- bana_distans_snitt
- bana_distans_vinst
- km_mot_median

Från förberäknad statistik (cron-jobb):
- kusk_bana_vinst
- spar_bana_vinst

Befintliga features behålls.

Träningssteg:
1. Hämta starter (t.ex. 2023–2026)
2. För varje start: bygg historik fram till den dagen
3. Beräkna alla features via uppgifter()
4. Träna XGBoost (binary:logistic, scale_pos_weight för obalans)
5. Validera på osedd data (AUC, Brier)
6. Spara vikter till modell.json
7. Applicera Benter-blend vid prediktion (lambda ≈ 0.65)
"""

import json
from pathlib import Path

# Exempel på hur modell.json kan utökas efter träning
EXEMPEL_NYA_FEATURES = [
    "form_viktad",
    "bana_distans_snitt",
    "bana_distans_vinst",
    "km_mot_median",
    "kusk_bana_vinst",
    "spar_bana_vinst"
]

def visa_plan():
    print("=== Omträningsplan ===")
    print(f"Nya features: {len(EXEMPEL_NYA_FEATURES)}")
    for f in EXEMPEL_NYA_FEATURES:
        print(f"  - {f}")
    print()
    print("Nästa steg:")
    print("1. Exportera historisk data från Supabase/Neon")
    print("2. Kör feature-beräkning (uppgifter)")
    print("3. Träna XGBoost")
    print("4. Utvärdera (AUC, Brier)")
    print("5. Uppdatera modell.json")
    print("6. Använd benterBlend() vid prediktion")

if __name__ == "__main__":
    visa_plan()
