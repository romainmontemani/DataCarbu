"""Initialisation de la base au déploiement : lecture des adresses et traduction des scripts psql.
L'exécution réelle (export complet importé, puis base vide) a été vérifiée sur un PostgreSQL 18 temporaire."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "automatisation"))
from initialiser_base import ORDRE, MIGRATIONS, lire_url, mots_de_passe, preparer  # noqa: E402

P = "postgresql"   # gabarit d'adresse, sans valeur réelle
MDP = "a" * 20


def env(base="datacarbu", **autres):
    e = {"DATABASE_URL_ADMIN": f"{P}://postgres:{MDP}@hote-interne:5432/{base}"}
    for role in ("lecture", "chargeur", "auth", "mastra"):
        e[f"DATABASE_URL_{role.upper()}"] = f"{P}://datacarbu_{role}:{role * 5}{MDP}@hote-interne:5432/{base}"
    return {**e, **autres}


def test_lire_url_decode_le_mot_de_passe():
    u = lire_url(f"{P}://datacarbu_auth:ab%40cd@hote:5433/ma_base")
    assert u == {"hote": "hote", "port": "5433", "base": "ma_base", "utilisateur": "datacarbu_auth", "mdp": "ab@cd"}


def test_mots_de_passe_tires_des_adresses():
    mdp = mots_de_passe(env())
    assert set(mdp) == {"mdp_lecture", "mdp_chargeur", "mdp_auth", "mdp_mastra"}
    assert mdp["mdp_auth"].startswith("auth")


def test_refuse_une_autre_base_que_celle_de_l_admin():
    e = env()
    e["DATABASE_URL_LECTURE"] = e["DATABASE_URL_LECTURE"].rsplit("/", 1)[0] + "/postgres"
    with pytest.raises(ValueError, match="même base"):
        mots_de_passe(e)


def test_refuse_un_role_inattendu():
    e = env()
    e["DATABASE_URL_MASTRA"] = e["DATABASE_URL_ADMIN"]
    with pytest.raises(ValueError, match="datacarbu_mastra"):
        mots_de_passe(e)


def test_refuse_un_mot_de_passe_trop_court():
    e = env()
    e["DATABASE_URL_AUTH"] = f"{P}://datacarbu_auth:court@hote-interne:5432/datacarbu"
    with pytest.raises(ValueError, match="trop court"):
        mots_de_passe(e)


def test_preparer_echappe_les_mots_de_passe_et_decoupe_aux_gexec():
    texte = (MIGRATIONS / "001_roles_schemas.sql").read_text(encoding="utf-8")
    variables = {"mdp_chargeur": "x'; DROP TABLE t; --", "mdp_lecture": "l", "mdp_auth": "a", "mdp_mastra": "m"}
    morceaux = preparer(texte, variables, None)
    assert [g for _, g in morceaux] == [True, True, False]
    assert "'x''; DROP TABLE t; --'" in morceaux[0][0]      # apostrophe doublée : aucune injection
    assert ":'mdp_" not in "".join(m for m, _ in morceaux)


def test_proprietaires_avant_les_tables_mastra_et_auth():
    assert ORDRE.index("005_proprietaires.sql") < ORDRE.index("003_assistant_mastra.sql")
    assert ORDRE[0] == "001_roles_schemas.sql"
    assert all((MIGRATIONS / f).exists() for f in ORDRE)
