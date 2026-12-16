# Zone DNS de plein-carbu.fr (OVHcloud → Noms de domaine → plein-carbu.fr → Zone DNS)

`IPV4_VPS` et `IPV6_VPS` sont des emplacements : les vraies adresses ne sont écrites que dans l'interface OVH et dans `deploiement/.serveur.env` (ignoré par Git).

| Nom | Type | Valeur | TTL | Rôle |
|---|---|---|---|---|
| `@` (plein-carbu.fr) | A | `IPV4_VPS` | 300 → 3600 | Production. Le navigateur qui demande plein-carbu.fr reçoit l'adresse IPv4 du VPS ; Traefik (Coolify) sert l'application prod. |
| `@` | AAAA | `IPV6_VPS` | 300 → 3600 | Même chose pour les clients en IPv6. À créer seulement si le VPS a une IPv6 active. |
| `www` | A / AAAA | `IPV4_VPS` / `IPV6_VPS` | 300 → 3600 | Ceux qui tapent www. Traefik les redirige (301) vers plein-carbu.fr. |
| `staging` | A / AAAA | `IPV4_VPS` / `IPV6_VPS` | 300 → 3600 | Préproduction (branche `test`). Même serveur ; Traefik choisit l'application selon le nom demandé. |
| `admin` | A / AAAA | `IPV4_VPS` / `IPV6_VPS` | 300 → 3600 | Interface d'administration de Coolify, en HTTPS. |
| `@` | CAA | `0 issue "letsencrypt.org"` | 3600 | Seule Let's Encrypt peut émettre un certificat pour ce domaine : un tiers ne peut pas en obtenir un ailleurs. |
| `@` | CAA | `0 iodef "mailto:<adresse de l'équipe>"` | 3600 | Optionnel : où signaler une demande de certificat refusée. |
| `@` | TXT | `v=spf1 -all` | 3600 | Le domaine n'envoie aucun e-mail : tout e-mail « de » plein-carbu.fr est faux (anti-usurpation). |
| `_dmarc` | TXT | `v=DMARC1; p=reject` | 3600 | Demande aux messageries de rejeter ces faux e-mails. |
| `*._domainkey` | TXT | `v=DKIM1; p=` | 3600 | Aucune clé DKIM valide : complète SPF et DMARC. |

À supprimer de la zone créée par défaut par OVH : les A/AAAA pointant vers les serveurs OVH (page « parking »), les MX et le SPF `include:mx.ovh.com` (pas de messagerie dans le MVP). Garder les NS.

Pas de sous-domaine `app` ni `api` : l'API est servie par la même application, sous `/api/v1`.

**TTL** : 300 s (5 min) pendant la mise en place, pour corriger vite une erreur ; 3600 s une fois tout validé.

**DNSSEC** : à activer (Domaine → DNSSEC). Les réponses DNS sont signées : un attaquant ne peut pas faire croire à un résolveur que plein-carbu.fr pointe ailleurs.

## Vérifier la propagation

```bash
for n in plein-carbu.fr www.plein-carbu.fr staging.plein-carbu.fr admin.plein-carbu.fr; do
  for r in 1.1.1.1 8.8.8.8 9.9.9.9; do printf '%-26s %-8s A=%-16s AAAA=%s\n' $n $r "$(dig +short A $n @$r)" "$(dig +short AAAA $n @$r)"; done
done
dig +short CAA plein-carbu.fr @1.1.1.1
dig +short TXT _dmarc.plein-carbu.fr @1.1.1.1
dig +dnssec +short plein-carbu.fr @1.1.1.1 | grep -c RRSIG   # ≥ 1 quand DNSSEC est actif
```

Toutes les lignes doivent donner l'adresse du VPS. Contrôle visuel complémentaire : https://dnschecker.org.
