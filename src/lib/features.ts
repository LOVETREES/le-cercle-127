// Fonctions prêtes mais pas encore ouvertes dans l'application publiée.
// La lecture détaillée de la main (photo analysée par l'IA) arrive avec la version 1.1,
// après la revue Apple de la 1.0.3 : il faudra alors la déclarer (confidentialité, notes de revue).
export const FEATURES = {
  palmDetailed: false,
  // Réponse d'une Sœur choisie par la Conscience de Framework 127 (IA) : 1.1 également.
  sisters: false,
  // Oracle 127 natif (essai) : bandeau en haut de l'onglet Oracle ; l'Oracle du site reste en place.
  oracleNatif: true,
  // La Perle d'Oni en achat intégré Google Play (Android seulement) : ouverte dès que la clé RevenueCat
  // (extra.revenuecatAndroidKey) est renseignée et le produit créé dans la Play Console.
  perleAndroid: true,
  // La même Perle sur iPhone (achats consommables perle_oni et perle_oni_bienvenue dans App Store Connect),
  // avec la clé RevenueCat iOS (extra.revenuecatIosKey).
  perleIos: false,
  // Cercle Premium par abonnement (premium_mensuel, premium_annuel) : journal libre, Oni (après 3 lectures
  // offertes), Terra et les Sœurs pour les abonnés. Faux : l'accès reste celui de la 1.0.13 (essai + achat unique).
  subscriptions: false,
} as const;
