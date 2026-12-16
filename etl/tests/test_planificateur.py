"""Horaires du planificateur de production (même calendrier que launchd en local)."""
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "automatisation"))
from planificateur import taches_dues  # noqa: E402

LUNDI_8H = datetime(2027, 1, 4, 8, 0)      # 04/01/2027 est un lundi


def test_premier_demarrage_rattrape_tout():
    assert taches_dues(LUNDI_8H, {}) == ["quotidienne", "hebdomadaire", "temps_reel"]


def test_temps_reel_toutes_les_10_minutes():
    tout = {"quotidienne": LUNDI_8H, "hebdomadaire": LUNDI_8H}
    assert taches_dues(datetime(2027, 1, 4, 8, 9), {**tout, "temps_reel": LUNDI_8H}) == []
    assert taches_dues(datetime(2027, 1, 4, 8, 10), {**tout, "temps_reel": LUNDI_8H}) == ["temps_reel"]


def test_quotidienne_pas_avant_7h_et_une_fois_par_jour():
    hier = datetime(2027, 1, 5, 7, 0)
    deja = {"hebdomadaire": LUNDI_8H, "temps_reel": datetime(2027, 1, 6, 6, 55)}
    assert "quotidienne" not in taches_dues(datetime(2027, 1, 6, 6, 59), {**deja, "quotidienne": hier})
    assert "quotidienne" in taches_dues(datetime(2027, 1, 6, 7, 0), {**deja, "quotidienne": hier})
    assert "quotidienne" not in taches_dues(datetime(2027, 1, 6, 9, 0),
                                            {**deja, "quotidienne": datetime(2027, 1, 6, 7, 0)})


def test_hebdomadaire_le_lundi_a_8h_une_fois_par_semaine():
    semaine_derniere = {"hebdomadaire": datetime(2026, 12, 28, 8, 0)}
    assert "hebdomadaire" not in taches_dues(datetime(2027, 1, 4, 7, 59), semaine_derniere)
    assert "hebdomadaire" in taches_dues(LUNDI_8H, semaine_derniere)
    assert "hebdomadaire" not in taches_dues(datetime(2027, 1, 7, 12, 0), {"hebdomadaire": LUNDI_8H})
    # conteneur arrêté le lundi : rattrapé le mardi
    assert "hebdomadaire" in taches_dues(datetime(2027, 1, 5, 10, 0), semaine_derniere)
