-- 003 : tables de l'assistant Mastra (schéma mastra, ADR-011). À lancer en superutilisateur, après 001.
-- Idempotent. Les tables appartiennent à datacarbu_mastra : l'assistant n'écrit que dans son schéma,
-- jamais dans public (les données carburant restent la propriété du chargeur, règle 3 du CLAUDE.md).
--   psql "$URL_ADMIN" -v ON_ERROR_STOP=1 -f etl/migrations/003_assistant_mastra.sql
-- Les tables internes de Mastra (mémoire, instantanés des workflows) sont créées par Mastra lui-même
-- dans ce même schéma, au premier démarrage du service agents.

SET ROLE datacarbu_mastra;

-- Traçabilité : chaque appel d'outil, par n'importe quel agent ou workflow
CREATE TABLE IF NOT EXISTS mastra.journal_outil (
    id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cree_le      timestamptz NOT NULL DEFAULT now(),
    run_id       text,
    agent        text,
    outil        text        NOT NULL,
    entree       jsonb,
    sortie       jsonb,                  -- tronquée à 16 ko
    duree_ms     integer     NOT NULL,
    ok           boolean     NOT NULL,
    erreur       text
);
CREATE INDEX IF NOT EXISTS ix_journal_outil_run ON mastra.journal_outil (run_id);

-- Suivi du coût : une ligne par génération (conversation, workflow ou évaluation)
CREATE TABLE IF NOT EXISTS mastra.journal_generation (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cree_le       timestamptz NOT NULL DEFAULT now(),
    run_id        text,
    agent         text        NOT NULL,
    origine       text        NOT NULL CHECK (origine IN ('discussion', 'workflow', 'evaluation')),
    utilisateur   text,                  -- identifiant interne, jamais un nom ni un e-mail
    etapes        integer,
    tokens_entree integer,
    tokens_sortie integer,
    cout_usd      numeric(10,6),         -- au tarif payant de Groq, même sur l'offre gratuite
    duree_ms      integer,
    statut        text        NOT NULL   -- termine, suspendu, erreur, plafond
);
CREATE INDEX IF NOT EXISTS ix_journal_generation_jour ON mastra.journal_generation (cree_le);

-- Actions proposées par un agent ou un workflow : rien ne s'exécute sans validation humaine
CREATE TABLE IF NOT EXISTS mastra.action_proposee (
    id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cree_le       timestamptz NOT NULL DEFAULT now(),
    type          text        NOT NULL CHECK (type IN ('alerte', 'rapport_hebdomadaire')),
    statut        text        NOT NULL DEFAULT 'en_attente'
                  CHECK (statut IN ('en_attente', 'validee', 'refusee', 'echec')),
    agent         text,                  -- agent ou workflow qui propose
    run_id        text        NOT NULL,
    tool_call_id  text,                  -- appel suspendu (agents) ; null pour un workflow
    resume        text        NOT NULL,  -- phrase affichée sur l'écran de validation
    contenu       jsonb       NOT NULL,
    utilisateur   text,
    decide_le     timestamptz,
    decide_par    text,
    resultat      jsonb
);
CREATE INDEX IF NOT EXISTS ix_action_statut ON mastra.action_proposee (statut, cree_le);

-- Alertes de prix validées (écrites seulement après accord, par l'outil preparer_alerte)
CREATE TABLE IF NOT EXISTS mastra.alerte (
    id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cree_le      timestamptz NOT NULL DEFAULT now(),
    utilisateur  text,
    carburant    text        NOT NULL,
    zone_code    varchar(3),             -- département ou 'FR'
    id_pdv       bigint,                 -- ou une station précise
    seuil        numeric(6,3) NOT NULL CHECK (seuil BETWEEN 0.30 AND 4.00),
    message      text        NOT NULL,
    active       boolean     NOT NULL DEFAULT true
);

-- Rapports hebdomadaires (workflow, envoyés seulement après validation)
CREATE TABLE IF NOT EXISTS mastra.rapport (
    id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cree_le      timestamptz NOT NULL DEFAULT now(),
    semaine      date        NOT NULL,
    indicateurs  jsonb       NOT NULL,
    anomalies    jsonb       NOT NULL,
    commentaire  text        NOT NULL,
    statut       text        NOT NULL DEFAULT 'brouillon' CHECK (statut IN ('brouillon', 'envoye', 'refuse')),
    envoye_le    timestamptz
);

-- Notes d'incident de la surveillance quotidienne de la collecte
CREATE TABLE IF NOT EXISTS mastra.note_incident (
    id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cree_le      timestamptz NOT NULL DEFAULT now(),
    gravite      text        NOT NULL CHECK (gravite IN ('info', 'attention', 'critique')),
    anomalies    jsonb       NOT NULL,
    note         text        NOT NULL
);

RESET ROLE;
