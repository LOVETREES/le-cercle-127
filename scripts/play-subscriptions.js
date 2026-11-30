// Crée (ou complète) les abonnements Cercle Premium sur Google Play : premium_mensuel (4,99 €/mois) et
// premium_annuel (39,99 €/an, 7 jours d'essai gratuit pour un premier abonnement). Prix convertis par Google
// pour chaque pays à partir du prix en euros. Sans effet sur ce qui existe déjà : relançable sans risque.
// Usage : GSA='<clé JSON>' node scripts/play-subscriptions.js
const crypto = require('crypto');
const PKG = 'com.lecercle127.app';
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PKG}`;
const k = JSON.parse(process.env.GSA || '{}');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

const PLANS = [
  { productId: 'premium_mensuel', basePlanId: 'mensuel', period: 'P1M', units: '4', nanos: 990000000, title: 'Cercle Premium mensuel' },
  { productId: 'premium_annuel', basePlanId: 'annuel', period: 'P1Y', units: '39', nanos: 990000000, title: 'Cercle Premium annuel', trial: { offerId: 'essai-7-jours', duration: 'P1W' } },
];
const LISTING = (title) => [{ languageCode: 'fr-FR', title, benefits: ['Oni lit chacun de tes rêves', 'Sur tous tes appareils'], description: 'Oni lit chacun de tes rêves, sur tous tes appareils.' }];

(async () => {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const jwt = unsigned + '.' + crypto.sign('RSA-SHA256', Buffer.from(unsigned), k.private_key).toString('base64url');
  const t = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + jwt })).json();
  if (!t.access_token) throw new Error('jeton refusé : ' + JSON.stringify(t));
  const H = { Authorization: 'Bearer ' + t.access_token, 'Content-Type': 'application/json' };
  const call = async (method, path, body, what) => {
    const r = await fetch(API + path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
    const x = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, x, fail: () => { throw new Error(what + ' : ' + r.status + ' ' + JSON.stringify(x.error || x)); } };
  };

  for (const p of PLANS) {
    // Prix de chaque pays, convertis par Google à partir du prix en euros.
    const conv = await call('POST', '/pricing:convertRegionPrices', { price: { currencyCode: 'EUR', units: p.units, nanos: p.nanos } }, 'conversion des prix');
    if (!conv.ok) conv.fail();
    const regions = Object.values(conv.x.convertedRegionPrices || {});
    const regionalConfigs = regions.map((r) => ({ regionCode: r.regionCode, newSubscriberAvailability: true, price: r.price }));
    const other = conv.x.convertedOtherRegionsPrice;
    // La version de la liste des pays doit être celle qui a servi à convertir les prix.
    const RV = 'regionsVersion.version=' + encodeURIComponent((conv.x.regionVersion && conv.x.regionVersion.version) || '2022/02');
    console.log(`${p.productId} : ${regions.length} pays`);

    const got = await call('GET', `/subscriptions/${p.productId}`, null, 'lecture');
    if (got.status === 404) {
      const created = await call('POST', `/subscriptions?productId=${p.productId}&${RV}`, {
        packageName: PKG,
        productId: p.productId,
        listings: LISTING(p.title),
        basePlans: [{
          basePlanId: p.basePlanId,
          autoRenewingBasePlanType: { billingPeriodDuration: p.period, gracePeriodDuration: 'P7D', resubscribeState: 'RESUBSCRIBE_STATE_ACTIVE', legacyCompatible: true },
          regionalConfigs,
          otherRegionsConfig: other ? { usdPrice: other.usdPrice, eurPrice: other.eurPrice, newSubscriberAvailability: true } : undefined,
        }],
      }, 'création de ' + p.productId);
      if (!created.ok) created.fail();
      console.log(`${p.productId} : créé`);
    } else if (!got.ok) {
      got.fail();
    } else {
      console.log(`${p.productId} : existe déjà`);
    }

    const act = await call('POST', `/subscriptions/${p.productId}/basePlans/${p.basePlanId}:activate`, { packageName: PKG, productId: p.productId, basePlanId: p.basePlanId }, 'activation du forfait');
    if (!act.ok && !/already|ACTIVE/i.test(JSON.stringify(act.x))) act.fail();
    console.log(`${p.productId} / ${p.basePlanId} : forfait actif`);

    if (!p.trial) continue;
    const offerPath = `/subscriptions/${p.productId}/basePlans/${p.basePlanId}/offers`;
    const og = await call('GET', `${offerPath}/${p.trial.offerId}`, null, 'lecture de l’offre');
    if (og.status === 404) {
      const offer = await call('POST', `${offerPath}?offerId=${p.trial.offerId}&${RV}`, {
        packageName: PKG,
        productId: p.productId,
        basePlanId: p.basePlanId,
        offerId: p.trial.offerId,
        phases: [{
          recurrenceCount: 1,
          duration: p.trial.duration,
          regionalConfigs: regions.map((r) => ({ regionCode: r.regionCode, free: {} })),
          otherRegionsConfig: { free: {} },
        }],
        targeting: { acquisitionRule: { scope: { thisSubscription: {} } } },
        regionalConfigs: regions.map((r) => ({ regionCode: r.regionCode, newSubscriberAvailability: true })),
        otherRegionsConfig: { otherRegionsNewSubscriberAvailability: true },
      }, 'création de l’essai gratuit');
      if (!offer.ok) offer.fail();
      console.log(`${p.productId} : essai gratuit créé`);
    } else if (!og.ok) {
      og.fail();
    }
    const oa = await call('POST', `${offerPath}/${p.trial.offerId}:activate`, { packageName: PKG, productId: p.productId, basePlanId: p.basePlanId, offerId: p.trial.offerId }, 'activation de l’essai');
    if (!oa.ok && !/already|ACTIVE/i.test(JSON.stringify(oa.x))) oa.fail();
    console.log(`${p.productId} : essai gratuit de 7 jours actif`);
  }
  console.log('TERMINÉ : abonnements Cercle Premium prêts sur Google Play.');
})().catch((e) => { console.error('ÉCHEC : ' + e.message); process.exit(1); });
