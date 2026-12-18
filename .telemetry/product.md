# Le Cercle 127 — modèle produit (pour le suivi)

- **Catégorie :** app grand public (B2C) de bien-être onirique : journal de rêves, lectures par Oni (IA), Sept Sœurs (fonctions + conversations IA), Lune, Oracle, Grimoire.
- **Plateformes :** iOS, Android (Expo / React Native, expo-router), PWA sur lecercle127.com/app.
- **Action de valeur principale :** raconter un rêve à Oni (`/reve`), puis recevoir sa lecture.
- **Entités :** utilisateur (anonyme par défaut ; compte WordPress facultatif). Pas d'organisation → aucun groupe.
- **Parcours clé :** accès (iOS : essai 72 h StoreKit 2 puis accès complet 34,99 € en achat unique) → rencontre d'Oni (5 étapes, passable) → accueil → premier rêve → retours quotidiens (rappel du matin).
- **Monétisation :** iOS achat unique non consommable + essai gratuit non consommable ; Android Perle d'Oni (RevenueCat, inactive tant que la clé manque).
- **Données sensibles :** rêves, émotions, sommeil, âge, lecture de la main. Elles ne doivent jamais quitter leurs flux actuels pour l'analytics.
- **Posture confidentialité :** NSPrivacyTracking false, scripts de mesure du site retirés de la WebView.
