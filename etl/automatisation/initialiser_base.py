"""Initialisation de la base à chaque déploiement (service « initialisation » de docker-compose.yml).

Rend la base cohérente, qu'elle soit vide ou restaurée depuis un export complet (export.sql importé dans
Coolify par le superutilisateur) : rôles et mots de passe, propriétaires, droits, tables auth et mastra.
Applique, dans l'ordre et à chaque fois (tous idempotents) : 001, 005, 002, 003, 004 de etl/migrations/.

Variables :
  DATABASE_URL_ADMIN     superutilisateur de la base (Coolify → ressource PostgreSQL → « Postgres URL (internal) »)
  DATABASE_URL_LECTURE, DATABASE_URL_CHARGEUR, DATABASE_URL_AUTH, DATABASE_URL_MASTRA
                         adresses des rôles applicatifs : leur mot de passe est posé (ou remis) sur le rôle.
Aucune valeur n'est affichée. Code de sortie 0 : les services applicatifs peuvent démarrer.
"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path
from urllib.parse import unquote, urlsplit

import psycopg
from psycopg import sql

MIGRATIONS = Path(__file__).resolve().parent.parent / "migrations"
ORDRE = ["001_roles_schemas.sql", "005_proprietaires.sql", "002_droits_lecture.sql",
         "003_assistant_mastra.sql", "004_auth.sql"]
ROLES = {"chargeur": "DATABASE_URL_CHARGEUR", "lecture": "DATABASE_URL_LECTURE",
         "auth": "DATABASE_URL_AUTH", "mastra": "DATABASE_URL_MASTRA"}


def lire_url(url: str) -> dict[str, str]:
    """Découpe une adresse postgresql:// en hôte, port, base, utilisateur, mot de passe."""
    u = urlsplit(url)
    if u.scheme not in ("postgres", "postgresql") or not u.hostname:
        raise ValueError("adresse PostgreSQL invalide")
    return {"hote": u.hostname, "port": str(u.port or 5432), "base": unquote(u.path.lstrip("/")),
            "utilisateur": unquote(u.username or ""), "mdp": unquote(u.password or "")}


def mots_de_passe(env: dict[str, str]) -> dict[str, str]:
    """Mot de passe de chaque rôle, tiré de son adresse ; vérifie qu'elles visent la même base que l'admin."""
    admin = lire_url(env["DATABASE_URL_ADMIN"])
    mdp = {}
    for role, var in ROLES.items():
        if not env.get(var):
            raise ValueError(f"{var} manquant")
        u = lire_url(env[var])
        if u["utilisateur"] != f"datacarbu_{role}":
            raise ValueError(f"{var} doit utiliser le rôle datacarbu_{role}")
        if (u["hote"], u["port"], u["base"]) != (admin["hote"], admin["port"], admin["base"]):
            raise ValueError(f"{var} ne vise pas la même base que DATABASE_URL_ADMIN "
                             f"(base « {u['base']} » au lieu de « {admin['base']} »)")
        if len(u["mdp"]) < 16:
            raise ValueError(f"{var} : mot de passe absent ou trop court (16 caractères minimum)")
        mdp[f"mdp_{role}"] = u["mdp"]
    return mdp


def preparer(texte: str, variables: dict[str, str], conn) -> list[tuple[str, bool]]:
    """Traduit un script psql en morceaux exécutables : remplace :'var' par une chaîne SQL échappée et
    découpe aux \\gexec (le résultat du morceau est alors exécuté ligne à ligne, comme psql)."""
    def remplacer(m: re.Match) -> str:
        nom = m.group(1)
        return sql.Literal(variables[nom]).as_string(conn) if nom in variables else m.group(0)
    texte = re.sub(r":'(\w+)'", remplacer, texte)
    morceaux, reste = [], texte
    while (i := reste.find("\\gexec")) >= 0:
        morceaux.append((reste[:i], True))
        reste = reste[i + len("\\gexec"):]
    if reste.strip():
        morceaux.append((reste, False))
    return morceaux


def appliquer(conn, fichier: str, variables: dict[str, str]) -> None:
    texte = (MIGRATIONS / fichier).read_text(encoding="utf-8")
    with conn.cursor() as cur:
        for morceau, gexec in preparer(texte, variables, conn):
            if not re.sub(r"--[^\n]*", "", morceau).strip():
                continue
            cur.execute(morceau.encode())
            if gexec:
                for (commande,) in cur.fetchall():
                    cur.execute(commande.encode())


def main() -> int:
    env = dict(os.environ)
    if not env.get("DATABASE_URL_ADMIN"):
        print("DATABASE_URL_ADMIN manquant", file=sys.stderr)
        return 1
    try:
        variables = mots_de_passe(env)
    except ValueError as e:
        print(f"initialisation impossible : {e}", file=sys.stderr)
        return 1
    with psycopg.connect(env["DATABASE_URL_ADMIN"], connect_timeout=30) as conn:
        for fichier in ORDRE:
            appliquer(conn, fichier, variables)       # une seule transaction : tout ou rien
            print(f"{fichier} : appliqué")
        with conn.cursor() as cur:
            cur.execute("SELECT n.nspname, count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
                        "WHERE c.relkind IN ('r','p') AND n.nspname IN ('public','auth','mastra') "
                        "GROUP BY 1 ORDER BY 1")
            print("tables : " + ", ".join(f"{s} {n}" for s, n in cur.fetchall()))
    print("base prête")
    return 0


if __name__ == "__main__":
    sys.exit(main())
