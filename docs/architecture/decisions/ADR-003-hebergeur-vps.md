# ADR-003 — Hébergeur et taille du VPS : OVHcloud VPS-2, en France

**Statut :** proposée · **Date :** 15/12/2026

## Contexte

**Besoin en mémoire au pire moment, sur un seul serveur :**

| Élément | Mémoire | Origine |
|---|---|---|
| Tâche Python la plus lourde (prévisions) | ≈ 2,1 Go | **mesuré** le 15/12/2026 sur l'ancien code |
| Application web (Next.js, Mastra, Better Auth) | ≈ 0,3 à 0,5 Go | estimé à partir de l'application Flask mesurée (0,3 Go) |
| PostgreSQL pendant une grosse lecture | ≈ 0,3 à 0,5 Go | estimé |
| Coolify et son proxy | ≈ 0,5 à 1,2 Go | mesures publiées par des tiers (ADR-002) |
| Système | ≈ 0,5 Go | estimé |
| **Total** | **≈ 4 à 5 Go** | |

**Contraintes :**
- les données et les sauvegardes restent **en France** ;
- le budget doit rester modeste pour un pilote ;
- le disque doit tenir la base (1,5 Go, qui grossit chaque jour), les images Docker et quelques jours de fichiers temporaires.

## Options étudiées

Prix relevés en novembre et décembre 2026 dans des comparatifs datés. Les sources divergent : prix à confirmer à la commande.

| Offre | Ressources | Prix HT par mois | Emplacement | Remarques |
|---|---|---|---|---|
| **OVHcloud VPS-2** | 4 vCPU, 8 Go, 75 Go NVMe | **7,21 € à 8,49 €** selon la source et l'engagement | France (Gravelines, Roubaix, Strasbourg) ou Europe, au choix | IPv4 incluse ; trafic illimité ; sauvegarde automatique de l'hébergeur incluse selon un comparatif |
| Scaleway Dedibox VPS-PRO-2-M | 4 vCPU, 8 Go, 125 Go NVMe | 17,49 € | France | IPv4 et stockage non inclus dans ce prix, selon un comparatif |
| Scaleway Instance BASIC2-A4C-8G | 4 vCPU, 8 Go | 37,74 € | Paris | IPv4 et stockage en plus |
| Hetzner | 8 Go | ≈ 8,49 € | Allemagne, Finlande | **Pas de centre de données en France** : écarté |
| Infomaniak | — | prix non trouvé | Suisse | Hors de France : écarté |
| VPS de 4 Go (toutes marques) | 4 Go | moins cher | — | **Écarté** : le pire cas estimé (4 à 5 Go) dépasse 4 Go |

## Décision

**OVHcloud VPS-2 : 4 vCPU, 8 Go de mémoire, 75 Go NVMe, centre de données en France**, avec un engagement de 12 mois si le prix est plus bas.

**Pourquoi :**
- c'est le seul VPS de 8 Go en France au prix d'une offre d'entrée de gamme ;
- 8 Go laissent une marge d'environ 3 Go au-dessus du pire cas estimé ;
- l'hébergeur fournit aussi le nom de domaine (ADR-004) et un stockage objet compatible S3 pour les sauvegardes, ce qui fait un seul fournisseur et une seule facture.

**Stockage des sauvegardes :** stockage objet S3 d'OVHcloud, **dans une autre ville que le serveur** (par exemple serveur à Gravelines, sauvegardes à Strasbourg). Ainsi, un incident sur un centre de données ne touche pas les deux. Le prix est à chiffrer ; le volume est faible (quelques centaines de Mo compressés par jour, gardés 30 jours).

## Conséquences

- **Coût :** environ 7 à 8,50 € HT par mois pour le serveur, auxquels s'ajoute le stockage des sauvegardes.
- **« VPS géré » :** Coolify gère les déploiements, les certificats et les sauvegardes. En revanche, **le système (Debian 13) reste à notre charge** (script `deploiement/serveur/durcir_debian.sh`) :
  - mises à jour de sécurité automatiques (`unattended-upgrades`) ;
  - redémarrage planifié une fois par mois ;
  - SSH par clé uniquement et fail2ban.
- **Pare-feu, trois couches :** pare-feu réseau OVHcloud en amont (IPv4 seulement), UFW sur le serveur, et chaîne `DOCKER-USER` pour les ports publiés par Docker, qui contournent UFW. Seuls 22, 80 et 443 sont ouverts ; `verifier_exposition.sh` le contrôle depuis l'extérieur.
- **À mesurer sur le serveur avant la mise en service :** la mémoire réelle de chaque conteneur. IF le pic total reste sous 4 Go pendant un mois, THEN on garde quand même 8 Go : l'écart de prix avec un 4 Go est de l'ordre de quelques euros, et l'historique grossit.
- **Point unique de panne :** assumé pour le pilote. La reconstruction depuis la sauvegarde doit prendre moins d'une journée, à vérifier lors du test de restauration.

**Sources (consultées le 15/12/2026) :**
- [OVHcloud — VPS en France](https://www.ovhcloud.com/en/vps/vps-france/)
- [comparateurcloud.fr — VPS 8 Go, prix 2026](https://comparateurcloud.fr/vps-8-go-ram/)
- [hebergement-vps.fr — test OVHcloud 2026](https://www.hebergement-vps.fr/test/ovhcloud)
- [quasa.io — OVHcloud ou Scaleway](https://quasa.io/fr/media/ovhcloud-ou-scaleway-le-produit-compare-peut-inverser-l-ecart-de-prix)
- [vpsbenchmarks.com — Infomaniak vs Scaleway](https://www.vpsbenchmarks.com/compare/infomaniak_vs_scaleway)
