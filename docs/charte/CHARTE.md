# Charte graphique Plein Carbu

Référence unique pour toute interface (site, graphiques, e-mails futurs). Les écarts se discutent en pull request, pas dans le code.

| Élément | Règle | Pourquoi |
|---|---|---|
| Thème | Clair uniquement (`color-scheme: light only`) | Lecture en plein jour, en cabine ou au dépôt |
| Encre | `#141414` pour le texte et les bordures | Contraste maximal sur le papier |
| Papier | `#FAF7F2` pour le fond ; blanc `#FFFFFF` pour les cartes | Fond chaud, moins fatigant que le blanc pur |
| Accent | Orange brûlé `#B8410A`, **seul** accent | Un seul signal visuel : ce qui compte (prix recommandé, élément actif) |
| Texte secondaire | Gris `#5A534B` | Hiérarchie sans couleur supplémentaire |
| Interdits | Rouge et vert ; ombres ; dégradés ; thème sombre | Daltonisme (8 % des hommes) ; style « générique » ; une seule charte à maintenir |
| États (hausse, baisse, stable, rupture) | Toujours un **mot + un pictogramme**, jamais la couleur seule | INV-8 du PRD : lisible sans couleur |
| Police | Fira Sans (400, 500, 700) ; chiffres `tabular-nums` | Lisible en petit ; prix alignés |
| Formes | Coins 4 px ; bordures 2 px | Identité nette, sans effet |
| Cibles tactiles | 48 px minimum ; bouton principal 56 px | Usage au doigt, sur téléphone |
| Prix | `1,968 €` (virgule, 3 décimales) ; date toujours visible | INV-9 : on sait de quand date le prix |
| Graphiques | Une teinte séquentielle orange (clair → foncé = moins cher → plus cher) ; séries : encre et orange ; un seul axe des ordonnées | Cohérence avec l'accent ; pas de double axe trompeur |

Jetons CSS : `web/app/globals.css` (`--encre`, `--papier`, `--accent`, `--gris`, `--trait`, `--fond2`). Ne pas écrire de couleur en dur ailleurs.

Maquettes : `docs/maquettes/` (voir son README pour leur statut).
