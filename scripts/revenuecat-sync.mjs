// Node 22. REVENUECAT_SECRET_V2 dans l'environnement uniquement.
// node scripts/revenuecat-sync.mjs [--apply]  (lecture seule par défaut)
// Apps: lecture. Products, Entitlements, Offerings, Packages: lecture/écriture.
// Ne modifie ni les stores ni les fonctionnalités activées dans l'app.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../app.json', import.meta.url);
const config = JSON.parse(await readFile(file, 'utf8'));
const { ios, android, extra } = config.expo;
const apply = process.argv.includes('--apply');
const secret = process.env.REVENUECAT_SECRET_V2?.trim().replace(/^Bearer /i, '');
const plans = ['annuel', 'mensuel'];
const perles = ['perle_oni', 'perle_oni_bienvenue'];

async function sync() {
  assert(/^sk_[A-Za-z0-9_-]+$/.test(secret ?? ''), 'Clé secrète RevenueCat v2 manquante ou invalide');
  const project = process.env.RC_PROJECT_ID || 'proj20499f06';
  assert(['20499f06', 'proj20499f06'].includes(project), 'Projet inattendu');
  const root = new URL('https://api.revenuecat.com/v2/projects/' + project + '/');
  async function request(path, body) {
    const url = new URL(path, root);
    assert(url.href.startsWith(root.href), 'URL hors projet');
    assert(!body || apply);
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert(res.ok, url.pathname + ' HTTP ' + res.status);
    return res.status === 204 ? null : res.json();
  }
  async function list(path) {
    const result = [];
    const seen = new Set();
    while (path) {
      assert(!seen.has(path), 'Pagination circulaire');
      seen.add(path);
      const page = await request(path);
      result.push(...page.items);
      path = page.next_page;
      if (path?.startsWith('/projects/')) path = '/v2' + path;
    }
    return result;
  }
  async function ensure(path, items, fields, label) {
    const found = items.filter(x => fields.lookup_key ? x.lookup_key === fields.lookup_key :
      x.app_id === fields.app_id && x.store_identifier === fields.store_identifier);
    assert(found.length <= 1, 'Doublon ' + label);
    if (found.length) return found[0];
    console.log(apply ? 'Création' : 'Manquant', label);
    if (!apply) return null;
    const created = await request(path, fields);
    assert(created?.id, 'Création non confirmée ' + label);
    return created;
  }
  const apps = await list('apps');
  const stores = [
    apps.filter(x => x.app_store?.bundle_id === ios.bundleIdentifier),
    apps.filter(x => x.play_store?.package_name === android.package),
  ];
  const keys = [];
  for (const [i, matches] of stores.entries()) {
    assert(matches.length === 1, 'Vérifier application ' + (i ? 'Android' : 'iOS'));
    const app = matches[0];
    const valid = (await list('apps/' + app.id + '/public_api_keys')).filter(k =>
      k.app_id === app.id && k.environment === 'production' &&
      (i ? /^goog_[a-zA-Z0-9]+$/ : /^appl_[a-zA-Z0-9]+$/).test(k.key));
    assert(valid.length === 1, 'Clé publique absente ou ambiguë ' + app.id);
    keys.push(valid[0].key);
  }
  assert(keys[0] === extra.revenuecatIosKey, 'Clé iOS différente, vérifier le projet');
  assert(!extra.revenuecatAndroidKey || keys[1] === extra.revenuecatAndroidKey, 'Clé Android différente');
  const products = await list('products');
  const pairs = [[], []];
  for (const [i, [app]] of stores.entries()) {
    for (const [n, sku] of [...plans.map(p => 'premium_' + p), ...perles].entries()) {
      const type = n < 2 ? 'subscription' : 'consumable';
      const identifier = i && n < 2 ? sku + ':' + plans[n] : sku;
      const item = await ensure('products', products,
        { app_id: app.id, store_identifier: identifier, type }, app.type + ' ' + identifier);
      if (!item) continue;
      const playConsumable = i === 1 && type === 'consumable' &&
        item.type === 'one_time' && item.one_time?.is_consumable === true;
      assert((item.type === type || playConsumable) && item.state === 'active' && item.app_id === app.id &&
        item.store_identifier === identifier, 'Vérifier produit ' + identifier);
      if (n < 2) pairs[n].push(item);
    }
  }
  const fields = lookup_key => ({ lookup_key, display_name: 'Cercle Premium' });
  const right = await ensure('entitlements', await list('entitlements'), fields('premium'), 'premium');
  const offer = await ensure('offerings', await list('offerings'), fields('default'), 'default');
  async function attach(path, expected, isPackage) {
    const read = async () => (await list(path + '/products')).map(x => isPackage ? x.product : x);
    const current = await read();
    assert(!current.some(x => isPackage ? expected.some(p => p.app_id === x.app_id && p.id !== x.id)
      : perles.includes(x.store_identifier)), 'Association incompatible ' + path);
    const missing = expected.filter(p => !current.some(x => x.id === p.id)).map(p => p.id);
    if (!missing.length) return;
    console.log(path, missing.length, 'association(s) à ajouter');
    if (!apply) return;
    await request(path + '/actions/attach_products', isPackage ?
      { products: missing.map(product_id => ({ product_id, eligibility_criteria: 'all' })) } :
      { product_ids: missing });
    const updated = await read();
    assert(expected.every(p => updated.some(x => x.id === p.id)), 'Association non confirmée ' + path);
  }
  if (right) await attach('entitlements/' + right.id, pairs.flat(), false);
  if (offer) {
    const path = 'offerings/' + offer.id + '/packages';
    const packages = await list(path);
    for (const [n, lookup_key] of ['$rc_annual', '$rc_monthly'].entries()) {
      const pkg = await ensure(path, packages,
        { lookup_key, display_name: 'Premium ' + plans[n] }, lookup_key);
      if (pkg) await attach('packages/' + pkg.id, pairs[n], true);
    }
  }
  if (apply && !extra.revenuecatAndroidKey) {
    extra.revenuecatAndroidKey = keys[1];
    await writeFile(file, JSON.stringify(config, null, 2) + '\n');
  }
  console.log(apply ? 'Synchronisation terminée' : 'Lecture seule terminée');
}
await sync().catch(error => { console.error(error.message); process.exitCode = 1; });
