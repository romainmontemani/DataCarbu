# Statistiques sur les prix des carburants

Source : base DataCarbu (export CSV), relevés du 01/01/2026 au 31/01/2026. **31 670 prix** (une observation par station et par carburant) pour **9 117 stations**. Exclusions : 33 012 lignes de prix sans date (valeurs de remplissage identiques, pas des relevés), 0 prix de stations de type « N » (une seule station). 48 stations avec latitude et longitude inversées ont été corrigées avant le calcul des densités. Seuil de significativité : 5 %.
Script : `etl/statistiques.py` (reproductible, graine aléatoire fixée pour les bootstraps).

## 1. Statistiques descriptives

### Par carburant (€/L)

| Carburant | n | Moyenne | Médiane | Écart-type | IQR (Q1–Q3) | Min–Max | CV | Asymétrie | Kurtosis |
|---|---|---|---|---|---|---|---|---|---|
| Gazole | 9 098 | 1,684 | 1,659 | 0,067 | 1,639–1,719 | 1,500–2,129 | 4,0 % | 1,86 | 5,62 |
| SP95 | 2 938 | 1,742 | 1,729 | 0,059 | 1,699–1,779 | 1,620–2,060 | 3,4 % | 0,91 | 0,85 |
| E85 | 3 633 | 0,765 | 0,749 | 0,071 | 0,728–0,785 | 0,630–1,790 | 9,3 % | 4,31 | 39,98 |
| GPLc | 1 106 | 0,969 | 0,969 | 0,082 | 0,919–0,999 | 0,728–1,643 | 8,4 % | 1,08 | 5,30 |
| E10 | 7 214 | 1,695 | 1,679 | 0,070 | 1,648–1,729 | 1,556–2,161 | 4,1 % | 1,85 | 6,02 |
| SP98 | 7 681 | 1,796 | 1,779 | 0,075 | 1,745–1,838 | 1,645–2,311 | 4,2 % | 1,81 | 6,17 |

Lecture : toutes les distributions sont **asymétriques à droite** (asymétrie > 0) et à **queues épaisses** (kurtosis > 0) : une majorité de stations groupées autour de la médiane et une minorité nettement plus chère. La moyenne est donc tirée vers le haut ; **la médiane et l'IQR décrivent mieux le prix « typique »**. La dispersion relative (CV) est faible pour les carburants routiers (3-4 %) et plus forte pour l'E85 et le GPLc.

![Distribution des prix](fig1_distributions.png)

### Par type d'implantation (€/L)

| Carburant | Implantation | n | Moyenne | Médiane | Écart-type | IQR |
|---|---|---|---|---|---|---|
| Gazole | Route | 8 694 | 1,677 | 1,659 | 0,055 | 1,639–1,704 |
| Gazole | Autoroute | 404 | 1,837 | 1,809 | 0,110 | 1,760–1,904 |
| SP95 | Route | 2 929 | 1,742 | 1,729 | 0,059 | 1,699–1,779 |
| SP95 | Autoroute | 9 | 1,751 | 1,739 | 0,062 | 1,709–1,767 |
| E85 | Route | 3 436 | 0,756 | 0,744 | 0,057 | 0,728–0,779 |
| E85 | Autoroute | 197 | 0,934 | 0,989 | 0,086 | 0,864–0,999 |
| GPLc | Route | 828 | 0,946 | 0,949 | 0,076 | 0,899–0,989 |
| GPLc | Autoroute | 278 | 1,037 | 1,035 | 0,058 | 0,999–1,069 |
| E10 | Route | 6 815 | 1,685 | 1,675 | 0,054 | 1,645–1,719 |
| E10 | Autoroute | 399 | 1,854 | 1,834 | 0,107 | 1,789–1,917 |
| SP98 | Route | 7 286 | 1,787 | 1,774 | 0,060 | 1,743–1,821 |
| SP98 | Autoroute | 395 | 1,965 | 1,949 | 0,116 | 1,894–2,009 |

### Médiane par région (€/L, triée par prix du gazole)

| Région | Gazole | n Gazole | SP95 | E85 | GPLc | E10 | SP98 |
|---|---|---|---|---|---|---|---|
| Bretagne | 1,629 | 527 | 1,689 | 0,729 | 0,931 | 1,629 | 1,729 |
| Pays de la Loire | 1,639 | 519 | 1,699 | 0,729 | 0,919 | 1,635 | 1,736 |
| Hauts-de-France | 1,649 | 760 | 1,699 | 0,729 | 0,951 | 1,648 | 1,749 |
| Normandie | 1,649 | 517 | 1,699 | 0,739 | 0,952 | 1,649 | 1,748 |
| Nouvelle-Aquitaine | 1,649 | 1 061 | 1,709 | 0,729 | 0,976 | 1,649 | 1,749 |
| Centre-Val de Loire | 1,652 | 421 | 1,706 | 0,749 | 0,959 | 1,655 | 1,759 |
| Occitanie | 1,659 | 1 035 | 1,749 | 0,749 | 0,989 | 1,695 | 1,798 |
| Provence-Alpes-Côte d'Azur | 1,661 | 734 | 1,750 | 0,766 | 0,959 | 1,699 | 1,799 |
| Grand Est | 1,669 | 786 | 1,729 | 0,751 | 0,940 | 1,669 | 1,765 |
| Auvergne-Rhône-Alpes | 1,670 | 1 242 | 1,759 | 0,754 | 0,998 | 1,701 | 1,806 |
| Bourgogne-Franche-Comté | 1,679 | 618 | 1,759 | 0,739 | 0,989 | 1,695 | 1,805 |
| Île-de-France | 1,699 | 774 | 1,709 | 0,779 | 0,979 | 1,692 | 1,787 |
| Corse | 1,767 | 104 | 1,829 | — | — | — | — |

« — » : moins de 20 stations, médiane non publiée. Le détail complet (moyenne, écart-type, quartiles) est dans `descriptives_region.csv`.

![Prix du gazole par région](fig3_regions_gazole.png)

## 2. Tests statistiques

### 2.1 L'écart autoroute / route est-il significatif ?

**Choix du test.** On compare deux groupes indépendants (stations d'autoroute / de route). Avant de choisir, on vérifie les conditions du test de Student :

| Carburant | n autoroute | n route | Normalité autoroute (p) | Normalité route (p) | Rapport des écarts-types A/R | Égalité des variances, Levene/Brown-Forsythe (p) |
|---|---|---|---|---|---|---|
| Gazole | 404 | 8694 | < 0,001 | < 0,001 | 2,0 | < 0,001 |
| SP95 | 9 | 2929 | 0,279 | < 0,001 | 1,1 | 0,879 |
| E85 | 197 | 3436 | < 0,001 | < 0,001 | 1,5 | < 0,001 |
| GPLc | 278 | 828 | < 0,001 | < 0,001 | 0,8 | 0,118 |
| E10 | 399 | 6815 | < 0,001 | < 0,001 | 2,0 | < 0,001 |
| SP98 | 395 | 7286 | < 0,001 | < 0,001 | 1,9 | < 0,001 |

- **Normalité rejetée** dans presque tous les groupes (test de D'Agostino-Pearson, ou de Shapiro-Wilk pour les petits effectifs) : les prix sont asymétriques, avec des valeurs extrêmes.
- **Variances inégales** : les prix d'autoroute sont plus dispersés (Levene p < 0,05 pour la plupart des carburants).
- **Effectifs très déséquilibrés** (environ 400 stations d'autoroute contre plusieurs milliers sur route).

→ Le test de Student classique (normalité et variances égales) est exclu. **Test principal : Mann-Whitney U** (non paramétrique, fondé sur les rangs, robuste à l'asymétrie et aux valeurs extrêmes). Il teste si un prix d'autoroute tiré au hasard tend à dépasser un prix de route. L'ampleur de l'écart est donnée par l'**estimateur de Hodges-Lehmann** (décalage médian), un **IC à 95 % bootstrap** de la différence des médianes et la **corrélation rang-bisériale** (taille d'effet, de -1 à 1). En contrôle, on fait un **test t de Welch** (sans hypothèse d'égalité des variances, valable pour les grands effectifs grâce au théorème central limite) sur la différence des moyennes. Les p-valeurs sont **corrigées par Holm** car on fait 6 tests (un par carburant).

**Résultats**

| Carburant | n A / R | Médiane A / R (€) | Écart Hodges-Lehmann (c€) | IC 95 % diff. médianes (c€) | Rang-bisériale | Mann-Whitney p (Holm) | Welch : écart des moyennes (c€) [IC 95 %] |
|---|---|---|---|---|---|---|---|
| Gazole | 404 / 8 694 | 1,809 / 1,659 | +14,8 | [+14,0 ; +18,5] | 0,83 | < 0,001 | +16,0 [+15,0 ; +17,1] |
| SP95 | 9 / 2 929 | 1,739 / 1,729 | +1,0 | [-2,0 ; +8,5] | 0,10 | 0,602 | +0,9 [-3,9 ; +5,7] |
| E85 | 197 / 3 436 | 0,989 / 0,744 | +20,6 | [+22,9 ; +26,0] | 0,90 | < 0,001 | +17,9 [+16,6 ; +19,1] |
| GPLc | 278 / 828 | 1,035 / 0,949 | +9,5 | [+5,0 ; +10,9] | 0,76 | < 0,001 | +9,1 [+8,2 ; +9,9] |
| E10 | 399 / 6 815 | 1,834 / 1,675 | +16,0 | [+15,0 ; +17,5] | 0,87 | < 0,001 | +16,9 [+15,9 ; +18,0] |
| SP98 | 395 / 7 286 | 1,949 / 1,774 | +17,0 | [+16,4 ; +18,9] | 0,86 | < 0,001 | +17,8 [+16,7 ; +19,0] |

*Note :* l'écart de Hodges-Lehmann (médiane des écarts entre toutes les paires de stations) et la différence des médianes ne mesurent pas exactement la même chose ; pour l'E85, dont la distribution sur autoroute est très concentrée vers 0,99 €, les deux diffèrent de quelques centimes.

**Conclusion.** Pour tous les carburants avec un effectif d'autoroute suffisant, l'écart est **significatif** (p ajusté < 0,001) et **important** : sur autoroute, le gazole coûte environ 15 centimes de plus par litre (Hodges-Lehmann). La rang-bisériale proche de 1 signifie que presque toutes les stations d'autoroute sont plus chères que presque toutes les stations de route : les deux distributions se chevauchent à peine. Les deux tests (rangs et moyennes) concordent. **Exception : le SP95**, avec seulement 9 stations d'autoroute, ne montre pas d'écart significatif (p = 0,602, IC qui contient 0). Ce n'est pas une preuve d'absence d'écart : l'échantillon est trop petit pour conclure (puissance insuffisante).

![Autoroute vs route](fig2_autoroute_route.png)

### 2.2 Les prix diffèrent-ils réellement d'une région à l'autre ?

**Choix du test.** On compare k = 13 groupes indépendants. L'ANOVA à un facteur suppose la normalité des résidus et l'égalité des variances, deux conditions violées ici (asymétrie et Levene significatif, voir le tableau). → **Test principal : Kruskal-Wallis** (équivalent non paramétrique de l'ANOVA, sur les rangs), avec comme taille d'effet **ε²** (part de la variabilité des rangs expliquée par la région : 0,01 faible, 0,06 moyen, 0,14 fort). **Contrôle : ANOVA de Welch** (test d'Alexander-Govern, robuste à l'inégalité des variances). Si le test global est significatif, le **test post-hoc de Dunn** (corrigé par Holm sur 78 paires) indique *quelles* régions diffèrent. Régions de moins de 20 stations exclues pour le carburant concerné.

**Facteur confondant :** la part de stations d'autoroute varie selon les régions. Le test est donc refait **sur les seules stations de route** pour vérifier que l'effet régional ne vient pas de là.

**Résultats**

| Carburant | Stations | Régions | n | Levene p | H de Kruskal-Wallis | p | ε² | Welch-ANOVA p | Paires ≠ (Dunn-Holm) | Écart médianes max-min (c€) |
|---|---|---|---|---|---|---|---|---|---|---|
| Gazole | toutes | 13 | 9 098 | < 0,001 | 1 371 | < 0,001 | 0,150 | < 0,001 | 68 / 78 | +13,8 |
| Gazole | route seule | 13 | 8 694 | < 0,001 | 1 463 | < 0,001 | 0,167 | < 0,001 | 67 / 78 | +13,8 |
| SP95 | toutes | 13 | 2 938 | < 0,001 | 1 047 | < 0,001 | 0,354 | < 0,001 | 57 / 78 | +14,0 |
| SP95 | route seule | 13 | 2 929 | < 0,001 | 1 051 | < 0,001 | 0,356 | < 0,001 | 57 / 78 | +14,0 |
| E85 | toutes | 12 | 3 633 | < 0,001 | 239 | < 0,001 | 0,063 | < 0,001 | 34 / 66 | +5,0 |
| E85 | route seule | 12 | 3 436 | < 0,001 | 247 | < 0,001 | 0,069 | < 0,001 | 34 / 66 | +4,7 |
| GPLc | toutes | 12 | 1 100 | 0,674 | 82 | < 0,001 | 0,065 | < 0,001 | 15 / 66 | +7,9 |
| GPLc | route seule | 12 | 822 | 0,137 | 89 | < 0,001 | 0,097 | < 0,001 | 18 / 66 | +8,0 |
| E10 | toutes | 12 | 7 214 | < 0,001 | 1 917 | < 0,001 | 0,265 | < 0,001 | 53 / 66 | +7,2 |
| E10 | route seule | 12 | 6 815 | < 0,001 | 2 113 | < 0,001 | 0,309 | < 0,001 | 53 / 66 | +7,0 |
| SP98 | toutes | 12 | 7 681 | < 0,001 | 2 074 | < 0,001 | 0,269 | < 0,001 | 55 / 66 | +7,7 |
| SP98 | route seule | 12 | 7 286 | < 0,001 | 2 247 | < 0,001 | 0,307 | < 0,001 | 53 / 66 | +7,1 |

**Conclusion.** Pour **tous les carburants**, les prix diffèrent significativement d'une région à l'autre (Kruskal-Wallis p < 0,001, confirmé par l'ANOVA de Welch), et l'effet est **aussi fort sur les seules stations de route** : ce n'est donc pas un artefact lié aux autoroutes. **L'effet n'est pas seulement significatif, il est important** : ε² = 0,17 pour le gazole et de 0,31 à 0,36 pour les essences (au-delà de 0,14, l'effet est fort). Concrètement, les médianes de la région la plus chère et de la moins chère sont séparées de 13,8 c€/L sur le gazole (Corse comprise) et de 7,0 c€/L sur l'E10. La géographie est nette : **l'Ouest (Bretagne, Pays de la Loire, Normandie, Hauts-de-France) est le moins cher ; l'Île-de-France, l'Auvergne-Rhône-Alpes, la Bourgogne-Franche-Comté et la Corse sont les plus chers**. Pour le gazole, 68 paires de régions sur 78 diffèrent significativement après correction (détail : `posthoc_dunn_gazole.csv`).

*Limite :* la région est une entité administrative ; elle résume des différences plus concrètes (coûts logistiques, distance aux raffineries et dépôts, concurrence de la grande distribution, fiscalité spécifique en Corse), que ces tests ne permettent pas de séparer.

## 3. Corrélations : de quoi le prix dépend-il ?

**Méthode.** Les relations sont monotones mais pas linéaires (densité et population très asymétriques, prix à queue épaisse) → **corrélation de Spearman** (sur les rangs, insensible aux valeurs extrêmes et aux transformations monotones), avec un IC à 95 %. Les stations d'autoroute, très chères et isolées, créeraient à elles seules une corrélation trompeuse : **l'analyse porte sur les stations de route**.

- **Densité** = nombre d'autres stations actives dans un rayon de 5 km (calculé à partir des coordonnées).
- **Population** = population de la commune de la station.
- **Services** = nombre de services déclarés par la station.

| Carburant | Variable | n | ρ de Spearman [IC 95 %] | p |
|---|---|---|---|---|
| Gazole | Densité (5 km) | 8 694 | 0,093 [0,072 ; 0,114] | < 0,001 |
| Gazole | Population commune | 8 645 | -0,015 [-0,036 ; 0,006] | 0,165 |
| Gazole | Nb de services | 8 694 | 0,055 [0,034 ; 0,075] | < 0,001 |
| SP95 | Densité (5 km) | 2 929 | -0,056 [-0,092 ; -0,019] | 0,003 |
| SP95 | Population commune | 2 907 | -0,176 [-0,211 ; -0,140] | < 0,001 |
| SP95 | Nb de services | 2 929 | 0,017 [-0,019 ; 0,053] | 0,359 |
| E85 | Densité (5 km) | 3 436 | 0,219 [0,186 ; 0,251] | < 0,001 |
| E85 | Population commune | 3 422 | 0,158 [0,125 ; 0,191] | < 0,001 |
| E85 | Nb de services | 3 436 | 0,023 [-0,010 ; 0,057] | 0,170 |
| GPLc | Densité (5 km) | 828 | -0,118 [-0,185 ; -0,050] | < 0,001 |
| GPLc | Population commune | 826 | -0,141 [-0,207 ; -0,073] | < 0,001 |
| GPLc | Nb de services | 828 | 0,075 [0,007 ; 0,142] | 0,031 |
| E10 | Densité (5 km) | 6 815 | 0,118 [0,094 ; 0,141] | < 0,001 |
| E10 | Population commune | 6 787 | 0,019 [-0,005 ; 0,043] | 0,115 |
| E10 | Nb de services | 6 815 | 0,041 [0,017 ; 0,065] | < 0,001 |
| SP98 | Densité (5 km) | 7 286 | 0,154 [0,131 ; 0,176] | < 0,001 |
| SP98 | Population commune | 7 252 | 0,048 [0,025 ; 0,071] | < 0,001 |
| SP98 | Nb de services | 7 286 | 0,032 [0,010 ; 0,055] | 0,006 |

Repères pour |ρ| : < 0,1 négligeable, 0,1–0,3 faible, 0,3–0,5 modérée, > 0,5 forte.

**Lecture.** Toutes les corrélations sont **négligeables à faibles** (|ρ| ≤ 0,22). Beaucoup sont « significatives » uniquement parce que l'échantillon est grand. Le prix **ne dépend presque pas** de la population de la commune ni du nombre de services. Pour la densité, le sens est même contre-intuitif : pour le gazole, l'E10, le SP98 et l'E85, plus de concurrents va de pair avec un prix **légèrement plus élevé**. C'est le signe d'un **facteur confondant** plutôt que d'un effet de la concurrence : les zones denses sont urbaines (Île-de-France, Sud-Est), où les prix sont plus élevés pour d'autres raisons (foncier, région). Une corrélation brute ne permet donc pas de dire que « la concurrence fait monter les prix ».

La figure ci-dessous le confirme : la médiane du prix est **stable jusqu'à une dizaine de stations voisines** et ne monte qu'au-delà de 20, c'est-à-dire dans le cœur des grandes agglomérations (surtout Paris), où le foncier est cher et les stations de grande distribution absentes.

![Densité et prix du gazole](fig4_densite_gazole.png)

### Services, un par un (gazole, stations de route)

Pour chaque service : Mann-Whitney entre stations qui le proposent et les autres, correction de Holm sur 8 tests.

| Service | n avec / sans | Médiane avec | Médiane sans | Écart H-L (c€) | Rang-bisériale | p (Holm) |
|---|---|---|---|---|---|---|
| Boutique alimentaire | 3 622 / 5 072 | 1,669 | 1,655 | +1,7 | 0,20 | < 0,001 |
| Automate CB 24/24 | 5 027 / 3 667 | 1,659 | 1,659 | -0,5 | -0,06 | < 0,001 |
| Lavage automatique | 3 167 / 5 527 | 1,659 | 1,659 | +0,0 | 0,04 | 0,013 |
| Piste poids lourds | 3 600 / 5 094 | 1,659 | 1,659 | +0,0 | 0,01 | 0,257 |
| Restauration sur place | 883 / 7 811 | 1,647 | 1,659 | -1,5 | -0,24 | < 0,001 |
| Toilettes publiques | 2 121 / 6 573 | 1,669 | 1,659 | +1,0 | 0,12 | < 0,001 |
| DAB (Distributeur automatique de billets) | 3 580 / 5 114 | 1,649 | 1,669 | -2,6 | -0,34 | < 0,001 |
| Bornes électriques | 807 / 7 887 | 1,649 | 1,659 | -1,4 | -0,24 | < 0,001 |

### Régression multiple : effet de chaque facteur à autres facteurs constants

Une corrélation simple mélange les effets : les communes peuplées ont aussi plus de stations, plus de services et une autre géographie. La **régression linéaire multiple** (moindres carrés ordinaires, erreurs standard robustes HC3 car les variances sont inégales) estime l'effet de chaque variable **en neutralisant les autres** : implantation, région (effets fixes), log de la population, log de (1 + densité), nombre de services, automate 24/24. Les coefficients sont en **centimes par litre**.

| Carburant | Variable | Effet (c€/L) | IC 95 % | p |
|---|---|---|---|---|
| Gazole | Autoroute (vs route) | +15,22 | [+14,10 ; +16,34] | < 0,001 |
| Gazole | Population ×10 | -0,37 | [-0,68 ; -0,06] | 0,020 |
| Gazole | Densité (+1 en log) | +0,38 | [+0,18 ; +0,58] | < 0,001 |
| Gazole | +1 service | +0,12 | [+0,09 ; +0,14] | < 0,001 |
| Gazole | Automate 24/24 | -0,74 | [-0,98 ; -0,50] | < 0,001 |
| Gazole | R² ajusté (n) | 0,321 | n = 9 044 |  |
| E10 | Autoroute (vs route) | +16,09 | [+15,01 ; +17,17] | < 0,001 |
| E10 | Population ×10 | -0,12 | [-0,42 ; +0,18] | 0,447 |
| E10 | Densité (+1 en log) | +0,19 | [-0,00 ; +0,38] | 0,056 |
| E10 | +1 service | +0,12 | [+0,09 ; +0,14] | < 0,001 |
| E10 | Automate 24/24 | -0,42 | [-0,68 ; -0,17] | 0,001 |
| E10 | R² ajusté (n) | 0,441 | n = 7 181 |  |
| SP98 | Autoroute (vs route) | +16,85 | [+15,65 ; +18,05] | < 0,001 |
| SP98 | Population ×10 | -0,18 | [-0,52 ; +0,16] | 0,295 |
| SP98 | Densité (+1 en log) | +0,47 | [+0,24 ; +0,69] | < 0,001 |
| SP98 | +1 service | +0,11 | [+0,08 ; +0,14] | < 0,001 |
| SP98 | Automate 24/24 | -0,44 | [-0,71 ; -0,16] | 0,002 |
| SP98 | R² ajusté (n) | 0,413 | n = 7 642 |  |

*Lecture :* « Population ×10 » = effet d'une commune 10 fois plus peuplée ; « Densité (+1 en log) » ≈ effet d'environ 2,7 fois plus de stations voisines.

**Ce que montre la régression.** À autres facteurs constants, **l'autoroute (+15 à +17 c€) et la région** expliquent l'essentiel du prix. Population, densité, services et automate ont des effets **statistiquement détectables mais pratiquement minimes** : moins d'un centime par litre, soit moins que l'écart courant entre deux stations voisines. L'effet négatif de l'automate 24/24 (−0,4 à −0,7 c€) et celui du DAB vont dans le sens de stations de grande distribution moins chères (voir ci-dessous). Le modèle laisse 55 à 70 % de la variabilité inexpliquée (R² ajusté de 0,32 à 0,44) : une grande partie du prix dépend de facteurs absents des données, au premier rang desquels l'enseigne.

### Corrélation n'est pas causalité

- **Facteur confondant majeur absent des données : l'enseigne.** Les stations de grande distribution (hypermarchés) sont structurellement moins chères, installées en périphérie de communes peuplées, souvent avec automate 24/24 et peu de services. Une partie des effets « population », « densité » ou « automate » mesure probablement l'enseigne, pas la variable elle-même. Le flux ne fournit pas l'enseigne ; l'ajouter (par exemple depuis OpenStreetMap) serait le meilleur moyen de lever ce biais.
- **Causalité inverse possible** : une station chère n'attire pas les concurrents de la même façon qu'une station bon marché, donc la densité peut être en partie une conséquence des prix et non leur cause.
- **Indépendance des observations** : des stations voisines ne sont pas indépendantes (concurrence locale, même zone de chalandise). Les p-valeurs sont donc un peu trop optimistes ; les tailles d'effet et les IC restent les indicateurs à lire en priorité.
- **Coupe transversale** : un seul mois (janvier 2026). Pour parler d'effet causal, il faudrait des données dans le temps (par exemple : que devient le prix quand un concurrent ouvre ou ferme à proximité ?), ce que permettra l'historique complet.
