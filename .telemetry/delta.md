# Delta : état actuel → plan cible (18 décembre 2026)

État actuel : aucun suivi (greenfield). Les 14 événements sont à ajouter. ADD 14 + RENAME 0 + KEEP 0 = 14.

## Ajouter — par priorité
| # | Événement | Catégorie | Pourquoi |
|---|-----------|-----------|----------|
| 1 | `app.opened` | cycle de vie | Seule base possible de la rétention J+1 / J+7 |
| 2 | `onboarding.completed` | cycle de vie | Savoir si la rencontre d'Oni aide ou fait fuir |
| 3 | `dream.recorded` | valeur | Geste d'activation ; `is_first` = moment « aha » |
| 4 | `dream_reading.received` | valeur | Qualité perçue de la lecture, quotas atteints |
| 5 | `paywall.viewed` | facturation | Haut de l'entonnoir d'achat |
| 6 | `trial.started` | facturation | Démarrage de l'essai |
| 7 | `trial.expired` | facturation | Fin d'essai sans achat (et usage pendant l'essai) |
| 8 | `access.purchased` | facturation | Conversion |
| 9 | `reminder.updated` | configuration | Le rappel du matin est le levier de retour n° 1 |
| 10 | `sister.opened` | valeur | Quelles Sœurs retiennent |
| 11 | `sister_message.sent` | valeur | Profondeur des conversations, sans texte |
| 12 | `ritual.completed` | valeur | Usage des fonctions secondaires |
| 13 | `access.restored` | facturation | Problèmes d'achat / changement d'appareil |
| 14 | `account.connected` | configuration | Lien avec le site |

## Supprimer / Renommer / Garder / Modifier
Aucun : rien n'est suivi aujourd'hui.

## Préalables (avant le code)
- Créer un projet PostHog **Cloud EU**, sans autocapture, replay ni GeoIP précis.
- Ajouter l'interrupteur « Statistiques anonymes » dans Paramètres et la mention dans la politique de confidentialité.
- Mettre à jour l'étiquette de confidentialité App Store et la section « Sécurité des données » de Google Play **avant** de soumettre la version qui envoie les événements.
- Ne pas mêler à la 1.0.13 en revue : cible 1.0.14.

## Mise en œuvre (18 décembre 2026, branche claude/accueil-parcours)
Les 14 événements sont branchés : `src/lib/analytics.ts` (envoi HTTPS direct vers l'API /batch/ de PostHog UE, sans SDK, file locale de 100 événements au plus) et `src/lib/analytics-logic.ts` (règles pures, testées).
Ajustements du plan (v1.0.1) : `input_method` retiré (inconnu au moment de l'enregistrement), issues de lecture alignées sur le serveur (`queued`, `already_requested`), `ritual_type` limité aux trois rituels réellement branchés.
Inactif tant que `expo.extra.posthogKey` est absente d'app.json. Sur le web (PWA), la configuration n'est pas embarquée : rien n'est envoyé.
