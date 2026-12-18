// RevenueCat, partagé entre Cercle Premium et la Perle d'Oni : une seule configuration par lancement.
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';

type Extra = { revenuecatAndroidKey?: string; revenuecatIosKey?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

/** Clé publique de la boutique de cet appareil (jamais une clé secrète). */
export function revenuecatKey(): string | undefined {
  if (Platform.OS === 'ios') return extra.revenuecatIosKey || undefined;
  if (Platform.OS === 'android') return extra.revenuecatAndroidKey || undefined;
  return undefined;
}

let configured = false;
let currentUser: string | null = null;

/**
 * Configure le SDK au besoin, puis relie les achats au compte du Cercle (identifiant WordPress,
 * jamais l'adresse e-mail). Sans compte, RevenueCat garde un identifiant anonyme.
 */
export async function ensureRevenueCat(userId?: string | null): Promise<void> {
  const key = revenuecatKey();
  if (!key) throw new Error('achats-indisponibles');
  const appUserID = userId ? `wp-${userId}` : null;
  if (!configured) {
    Purchases.configure(appUserID ? { apiKey: key, appUserID } : { apiKey: key });
    configured = true;
    currentUser = appUserID;
    return;
  }
  if (appUserID && appUserID !== currentUser) {
    await Purchases.logIn(appUserID);
    currentUser = appUserID;
  } else if (!appUserID && currentUser) {
    await Purchases.logOut().catch(() => undefined);
    currentUser = null;
  }
}

export { Purchases };
