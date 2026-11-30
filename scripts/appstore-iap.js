// Crée (ou complète) les achats intégrés de l'app iPhone dans App Store Connect, par l'API :
//  - abonnements Cercle Premium (groupe « Cercle Premium ») : premium_mensuel (4,99 €/mois) et
//    premium_annuel (39,99 €/an, 7 jours d'essai gratuit pour un premier abonnement) ;
//  - Perle d'Oni (consommables) : perle_oni (6,99 €) et perle_oni_bienvenue (3,99 €) ;
//  - supprime le brouillon com.lecercle127.app.lecture_oni s'il n'a jamais été soumis (identifiant inconnu de l'app).
// Mêmes identifiants que sur Google Play. Prix fixés en France, convertis par Apple pour les autres pays.
// Sans effet sur ce qui existe déjà : relançable sans risque.
// Usage : ASC_KEY_ID=… ASC_ISSUER_ID=… ASC_PRIVATE_KEY="$(cat AuthKey_XXXX.p8)" node scripts/appstore-iap.js
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const APP_ID = '6831616780'; // eas.json → submit.production.ios.ascAppId
const API = 'https://api.appstoreconnect.apple.com';
const BASE = 'FRA';
const LOCALE = 'fr-FR';

const GROUP = { referenceName: 'Cercle Premium', name: 'Cercle Premium' };
const SUBS = [
  { productId: 'premium_annuel', name: 'Cercle Premium annuel', period: 'ONE_YEAR', level: 1, price: '39.99', trial: 'ONE_WEEK', title: 'Cercle Premium (1 an)' },
  { productId: 'premium_mensuel', name: 'Cercle Premium mensuel', period: 'ONE_MONTH', level: 2, price: '4.99', title: 'Cercle Premium (1 mois)' },
];
const SUB_DESC = 'Oni lit chacun de tes rêves, sur tous tes appareils.';
const SUB_NOTE = "Abonnement Cercle Premium : débloque les lectures d'Oni pour chaque rêve. Compte de test fourni dans les notes de la version.";

const PERLES = [
  { productId: 'perle_oni', name: "Perle d'Oni", price: '6.99', desc: "Une lecture approfondie d'un rêve par Oni." },
  { productId: 'perle_oni_bienvenue', name: "Perle d'Oni (bienvenue)", price: '3.99', desc: "Ta première Perle d'Oni, à prix de bienvenue." },
];
const PERLE_NOTE = "Perle d'Oni : une lecture approfondie d'un rêve choisi dans le Grimoire. La première Perle d'un compte est au prix de bienvenue.";
const OBSOLETE = ['com.lecercle127.app.lecture_oni'];

const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_PRIVATE_KEY } = process.env;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

function token() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' }) + '.' + b64({ iss: ASC_ISSUER_ID, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' });
  const key = ASC_PRIVATE_KEY.replace(/\\n/g, '\n');
  return unsigned + '.' + crypto.sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

let jwt = null;
let jwtAt = 0;
async function call(method, path, body, what) {
  if (!jwt || Date.now() - jwtAt > 15 * 60 * 1000) { jwt = token(); jwtAt = Date.now(); }
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(path.startsWith('http') ? path : API + path, {
      method,
      headers: { Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429 && attempt < 5) { await new Promise((res) => setTimeout(res, 20000)); continue; }
    const x = r.status === 204 ? {} : await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${what} : ${r.status} ${JSON.stringify(x.errors || x)}`);
    return x;
  }
}
/** Toutes les pages d'une liste (data + included). */
async function all(path, what) {
  const data = [];
  const included = [];
  let next = path;
  while (next) {
    const x = await call('GET', next, null, what);
    data.push(...(x.data || []));
    included.push(...(x.included || []));
    next = x.links && x.links.next;
  }
  return { data, included };
}
const rel = (type, id) => ({ data: { type, id } });
const terrOf = (o) => o.relationships && o.relationships.territory && o.relationships.territory.data && o.relationships.territory.data.id;

/**
 * Capture d'écran de révision (assets/store/review/<productId>.png, faite par scripts/appstore-review-shots.cjs) :
 * réservation, envoi des morceaux aux adresses données par Apple, puis validation avec la somme MD5.
 */
async function ensureReviewShot(kind, productId, id) {
  const cfg = kind === 'sub'
    ? { get: `/v1/subscriptions/${id}/appStoreReviewScreenshot`, type: 'subscriptionAppStoreReviewScreenshots', rel: { subscription: rel('subscriptions', id) } }
    : { get: `/v2/inAppPurchases/${id}/appStoreReviewScreenshot`, type: 'inAppPurchaseAppStoreReviewScreenshots', rel: { inAppPurchaseV2: rel('inAppPurchases', id) } };
  const existing = await call('GET', cfg.get, null, 'capture existante').catch(() => ({}));
  const st = existing.data && existing.data.attributes && existing.data.attributes.assetDeliveryState;
  if (existing.data && (!st || st.state !== 'FAILED')) { console.log(`${productId} : capture de révision déjà en place`); return; }
  if (existing.data) await call('DELETE', `/v1/${cfg.type}/${existing.data.id}`, null, 'suppression de la capture en échec');

  const file = path.join(__dirname, '..', 'assets/store/review', productId + '.png');
  if (!fs.existsSync(file)) { console.log(`${productId} : pas de capture (${path.relative(process.cwd(), file)} absent)`); return; }
  const bytes = fs.readFileSync(file);
  const res = (await call('POST', `/v1/${cfg.type}`, { data: { type: cfg.type, attributes: { fileName: productId + '.png', fileSize: bytes.length }, relationships: cfg.rel } }, 'réservation de la capture')).data;
  for (const op of res.attributes.uploadOperations || []) {
    const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
    const r = await fetch(op.url, { method: op.method, headers, body: bytes.subarray(op.offset, op.offset + op.length) });
    if (!r.ok) throw new Error(`${productId} : envoi de la capture refusé (${r.status})`);
  }
  await call('PATCH', `/v1/${cfg.type}/${res.id}`, { data: { type: cfg.type, id: res.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(bytes).digest('hex') } } }, 'validation de la capture');
  console.log(`${productId} : capture de révision envoyée`);
}

async function territories() {
  const { data } = await all('/v1/territories?limit=200', 'liste des pays');
  return data.map((t) => t.id);
}

/* ---------- Abonnements ---------- */

async function ensureGroup() {
  const { data } = await all(`/v1/apps/${APP_ID}/subscriptionGroups?limit=200`, 'groupes d’abonnements');
  let g = data.find((x) => x.attributes.referenceName === GROUP.referenceName);
  if (!g) {
    g = (await call('POST', '/v1/subscriptionGroups', { data: { type: 'subscriptionGroups', attributes: { referenceName: GROUP.referenceName }, relationships: { app: rel('apps', APP_ID) } } }, 'création du groupe')).data;
    console.log(`groupe « ${GROUP.referenceName} » : créé`);
  } else console.log(`groupe « ${GROUP.referenceName} » : existe déjà`);
  const locs = await all(`/v1/subscriptionGroups/${g.id}/subscriptionGroupLocalizations?limit=200`, 'noms du groupe');
  if (!locs.data.some((l) => l.attributes.locale === LOCALE)) {
    await call('POST', '/v1/subscriptionGroupLocalizations', { data: { type: 'subscriptionGroupLocalizations', attributes: { locale: LOCALE, name: GROUP.name }, relationships: { subscriptionGroup: rel('subscriptionGroups', g.id) } } }, 'nom du groupe');
    console.log('groupe : nom français ajouté');
  }
  return g.id;
}

async function ensureSubscription(groupId, s, allTerritories) {
  const { data } = await all(`/v1/subscriptionGroups/${groupId}/subscriptions?limit=200`, 'abonnements du groupe');
  let sub = data.find((x) => x.attributes.productId === s.productId);
  if (!sub) {
    sub = (await call('POST', '/v1/subscriptions', { data: { type: 'subscriptions', attributes: { name: s.name, productId: s.productId, subscriptionPeriod: s.period, groupLevel: s.level, familySharable: false, reviewNote: SUB_NOTE }, relationships: { group: rel('subscriptionGroups', groupId) } } }, 'création de ' + s.productId)).data;
    console.log(`${s.productId} : créé`);
  } else console.log(`${s.productId} : existe déjà (${sub.attributes.state})`);
  const id = sub.id;

  const locs = await all(`/v1/subscriptions/${id}/subscriptionLocalizations?limit=200`, 'textes de ' + s.productId);
  if (!locs.data.some((l) => l.attributes.locale === LOCALE)) {
    await call('POST', '/v1/subscriptionLocalizations', { data: { type: 'subscriptionLocalizations', attributes: { locale: LOCALE, name: s.title, description: SUB_DESC }, relationships: { subscription: rel('subscriptions', id) } } }, 'texte de ' + s.productId);
    console.log(`${s.productId} : texte français ajouté`);
  }

  // Disponible dans tous les pays (et les nouveaux).
  try {
    await call('GET', `/v1/subscriptions/${id}/subscriptionAvailability`, null, 'disponibilité');
  } catch {
    await call('POST', '/v1/subscriptionAvailabilities', { data: { type: 'subscriptionAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { subscription: rel('subscriptions', id), availableTerritories: { data: allTerritories.map((t) => ({ type: 'territories', id: t })) } } } }, 'disponibilité de ' + s.productId);
    console.log(`${s.productId} : disponible dans ${allTerritories.length} pays`);
  }

  // Prix : palier français, puis paliers équivalents calculés par Apple pour chaque pays.
  const pp = await all(`/v1/subscriptions/${id}/pricePoints?filter[territory]=${BASE}&limit=200`, 'paliers de prix');
  const base = pp.data.find((p) => p.attributes.customerPrice === s.price);
  if (!base) throw new Error(`${s.productId} : aucun palier à ${s.price} € en France`);
  const eq = await all(`/v1/subscriptionPricePoints/${base.id}/equalizations?include=territory&limit=200`, 'prix équivalents');
  const points = [base, ...eq.data];
  const priced = new Set((await all(`/v1/subscriptions/${id}/prices?include=territory&limit=200`, 'prix existants')).data.map(terrOf));
  let added = 0;
  for (const p of points) {
    const t = terrOf(p) || BASE;
    if (priced.has(t)) continue;
    await call('POST', '/v1/subscriptionPrices', { data: { type: 'subscriptionPrices', attributes: { preserveCurrentPrice: false }, relationships: { subscription: rel('subscriptions', id), subscriptionPricePoint: rel('subscriptionPricePoints', p.id), territory: rel('territories', t) } } }, `prix ${s.productId} (${t})`);
    added++;
  }
  console.log(`${s.productId} : prix ${s.price} € — ${added} pays ajoutés, ${priced.size} déjà en place`);

  if (s.trial) {
    const offers = await all(`/v1/subscriptions/${id}/introductoryOffers?include=territory&limit=200`, 'offres de lancement');
    const done = new Set(offers.data.map(terrOf));
    let n = 0;
    for (const t of allTerritories) {
      if (done.has(t)) continue;
      await call('POST', '/v1/subscriptionIntroductoryOffers', { data: { type: 'subscriptionIntroductoryOffers', attributes: { duration: s.trial, offerMode: 'FREE_TRIAL', numberOfPeriods: 1 }, relationships: { subscription: rel('subscriptions', id), territory: rel('territories', t) } } }, `essai gratuit ${s.productId} (${t})`);
      n++;
    }
    console.log(`${s.productId} : essai gratuit de 7 jours — ${n} pays ajoutés, ${done.size} déjà en place`);
  }
  await ensureReviewShot('sub', s.productId, id);
}

/* ---------- Perle d'Oni (consommables) ---------- */

async function iaps() {
  return (await all(`/v1/apps/${APP_ID}/inAppPurchasesV2?limit=200`, 'achats intégrés')).data;
}

async function removeObsolete() {
  for (const x of await iaps()) {
    if (!OBSOLETE.includes(x.attributes.productId)) continue;
    const st = x.attributes.state;
    if (st === 'MISSING_METADATA' || st === 'READY_TO_SUBMIT' || st === 'DEVELOPER_ACTION_NEEDED') {
      await call('DELETE', `/v2/inAppPurchases/${x.id}`, null, 'suppression de ' + x.attributes.productId);
      console.log(`${x.attributes.productId} : brouillon supprimé (jamais soumis)`);
    } else console.log(`${x.attributes.productId} : laissé tel quel (état ${st})`);
  }
}

async function ensurePerle(p, allTerritories) {
  let x = (await iaps()).find((i) => i.attributes.productId === p.productId);
  if (!x) {
    x = (await call('POST', '/v2/inAppPurchases', { data: { type: 'inAppPurchases', attributes: { name: p.name, productId: p.productId, inAppPurchaseType: 'CONSUMABLE', familySharable: false, reviewNote: PERLE_NOTE }, relationships: { app: rel('apps', APP_ID) } } }, 'création de ' + p.productId)).data;
    console.log(`${p.productId} : créé`);
  } else console.log(`${p.productId} : existe déjà (${x.attributes.state})`);
  const id = x.id;

  const locs = await all(`/v2/inAppPurchases/${id}/inAppPurchaseLocalizations?limit=200`, 'textes de ' + p.productId);
  if (!locs.data.some((l) => l.attributes.locale === LOCALE)) {
    await call('POST', '/v1/inAppPurchaseLocalizations', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale: LOCALE, name: p.name, description: p.desc }, relationships: { inAppPurchaseV2: rel('inAppPurchases', id) } } }, 'texte de ' + p.productId);
    console.log(`${p.productId} : texte français ajouté`);
  }

  try {
    await call('GET', `/v2/inAppPurchases/${id}/inAppPurchaseAvailability`, null, 'disponibilité');
  } catch {
    await call('POST', '/v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { inAppPurchase: rel('inAppPurchases', id), availableTerritories: { data: allTerritories.map((t) => ({ type: 'territories', id: t })) } } } }, 'disponibilité de ' + p.productId);
    console.log(`${p.productId} : disponible dans ${allTerritories.length} pays`);
  }

  let hasPrice = false;
  try {
    const sched = await call('GET', `/v1/inAppPurchasePriceSchedules/${id}/manualPrices?limit=1`, null, 'prix');
    hasPrice = (sched.data || []).length > 0;
  } catch { /* pas encore de grille de prix */ }
  if (!hasPrice) {
    const pp = await all(`/v2/inAppPurchases/${id}/pricePoints?filter[territory]=${BASE}&limit=200`, 'paliers de prix');
    const point = pp.data.find((q) => q.attributes.customerPrice === p.price);
    if (!point) throw new Error(`${p.productId} : aucun palier à ${p.price} € en France`);
    await call('POST', '/v1/inAppPurchasePriceSchedules', {
      data: { type: 'inAppPurchasePriceSchedules', relationships: { inAppPurchase: rel('inAppPurchases', id), baseTerritory: rel('territories', BASE), manualPrices: { data: [{ type: 'inAppPurchasePrices', id: '${prix}' }] } } },
      included: [{ type: 'inAppPurchasePrices', id: '${prix}', attributes: { startDate: null }, relationships: { inAppPurchasePricePoint: rel('inAppPurchasePricePoints', point.id) } }],
    }, 'prix de ' + p.productId);
    console.log(`${p.productId} : prix ${p.price} € (converti par Apple pour les autres pays)`);
  } else console.log(`${p.productId} : prix déjà en place`);
  await ensureReviewShot('iap', p.productId, id);
}

(async () => {
  if (!ASC_KEY_ID || !ASC_ISSUER_ID || !ASC_PRIVATE_KEY) throw new Error('ASC_KEY_ID, ASC_ISSUER_ID et ASC_PRIVATE_KEY sont requis.');
  const allTerritories = await territories();
  console.log(`${allTerritories.length} pays App Store`);

  const groupId = await ensureGroup();
  for (const s of SUBS) await ensureSubscription(groupId, s, allTerritories);

  await removeObsolete();
  for (const p of PERLES) await ensurePerle(p, allTerritories);

  console.log('TERMINÉ : achats intégrés complets (textes, prix, pays, captures de révision).');
})().catch((e) => { console.error('ÉCHEC : ' + e.message); process.exit(1); });
