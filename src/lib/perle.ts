// La Perle d'Oni en achat intégré (Google Play et App Store, via RevenueCat).
// Sur iPhone, elle reste masquée tant que FEATURES.perleIos est faux et que la clé iOS manque.
import { Platform } from 'react-native';
import { PRODUCT_CATEGORY, type PurchasesStoreProduct } from 'react-native-purchases';

import { FEATURES } from './features';
import { PERLE_PRODUCTS, type PerleProductId } from './perle-logic';
import { ensureRevenueCat, Purchases, revenuecatKey } from './revenuecat';

/** L'offre peut-elle être montrée sur cet appareil ? */
export function perleAvailable(): boolean {
  if (!revenuecatKey()) return false;
  if (Platform.OS === 'android') return FEATURES.perleAndroid;
  if (Platform.OS === 'ios') return FEATURES.perleIos;
  return false;
}

const ensure = (userId: string) => ensureRevenueCat(userId);

export type PerleOffer = { productId: PerleProductId; price: string; product: PurchasesStoreProduct };

/** Le produit à proposer (bienvenue ou standard) avec son prix affiché par Google, dans la devise de la personne. */
export async function loadPerleOffer(userId: string, productId: PerleProductId): Promise<PerleOffer | null> {
  await ensure(userId);
  const products = await Purchases.getProducts([productId], PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  const product = products.find((p) => p.identifier === productId);
  return product ? { productId, price: product.priceString, product } : null;
}

/** Ouvre la fenêtre de paiement de la boutique. Renvoie la transaction, ou null si la personne annule. */
export async function buyPerle(userId: string, offer: PerleOffer): Promise<{ transactionId: string; productId: PerleProductId } | null> {
  await ensure(userId);
  try {
    const r = await Purchases.purchaseStoreProduct(offer.product);
    return { transactionId: r.transaction.transactionIdentifier, productId: offer.productId };
  } catch (e) {
    if ((e as { userCancelled?: boolean })?.userCancelled) return null;
    throw e;
  }
}

export { PERLE_PRODUCTS };
