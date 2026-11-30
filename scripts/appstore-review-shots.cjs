// Captures d'écran de révision Apple (une par achat intégré), au format iPhone 6,9" (1290 × 2796).
// Reproduit les écrans de l'app (src/app/premium.tsx, src/components/PerleCard.tsx) avec ses couleurs,
// ses polices et ses textes, tels qu'ils s'affichent sur iPhone. Sortie : assets/store/review/*.png
// Usage : node scripts/appstore-review-shots.cjs   (Playwright + Chromium requis)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets/store/review');
const font = (p) => 'data:font/ttf;base64,' + fs.readFileSync(path.join(ROOT, 'node_modules/@expo-google-fonts', p)).toString('base64');
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(ROOT, 'assets/brand/icon.png')).toString('base64');

const C = { night: '#080b17', surface: '#111528', border: 'rgba(216,182,107,0.28)', gold: '#d8b66b', goldSoft: '#e8cf8f', onGold: '#1b1730', text: '#f2ede2', muted: '#a9a4b8', oni: '#d9cdfb', astria: '#f2dea8' };
const tint = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

const CSS = `
@font-face { font-family: Cormorant; src: url(${font('cormorant-garamond/500Medium/CormorantGaramond_500Medium.ttf')}); }
@font-face { font-family: Manrope; font-weight: 400; src: url(${font('manrope/400Regular/Manrope_400Regular.ttf')}); }
@font-face { font-family: Manrope; font-weight: 500; src: url(${font('manrope/500Medium/Manrope_500Medium.ttf')}); }
@font-face { font-family: Manrope; font-weight: 600; src: url(${font('manrope/600SemiBold/Manrope_600SemiBold.ttf')}); }
* { box-sizing: border-box; margin: 0; }
html, body { width: 430px; height: 932px; background: ${C.night}; color: ${C.text}; font-family: Manrope; -webkit-font-smoothing: antialiased; overflow: hidden; }
.status { height: 54px; display: flex; align-items: center; justify-content: space-between; padding: 0 34px; font: 600 16px Manrope; }
.header { height: 60px; padding: 0 16px; display: flex; align-items: center; border-bottom: 1px solid rgba(216,182,107,0.35); }
.header img { width: 36px; height: 36px; border-radius: 18px; border: 1px solid ${C.gold}; }
.brand { font: 500 22px Cormorant; letter-spacing: 1px; margin-left: 12px; }
.menu { margin-left: auto; margin-right: 10px; width: 42px; height: 42px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.18); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
.menu i { width: 18px; height: 2px; border-radius: 1px; background: ${C.text}; }
.content { padding: 16px; display: flex; flex-direction: column; gap: 24px; }
.stack { display: flex; flex-direction: column; }
.card { background: ${C.surface}; border-radius: 16px; border: 1px solid rgba(255,255,255,0.08); padding: 16px; display: flex; flex-direction: column; gap: 16px; }
.kicker { font: 600 11px Manrope; letter-spacing: 2px; color: ${C.astria}; }
.h1 { font: 500 28px/34px Cormorant; }
.body { font: 400 15px/23px Manrope; }
.muted { color: ${C.muted}; }
.benefit { flex-direction: row; align-items: flex-start; gap: 12px; }
.dot { width: 10px; height: 10px; border-radius: 5px; margin-top: 6px; flex: none; }
.bt { font: 500 18px Cormorant; }
.bx { font: 400 13px/19px Manrope; color: ${C.muted}; margin-top: 2px; }
.plan { display: flex; align-items: center; gap: 12px; padding: 16px; border-radius: 16px; border: 1px solid ${C.border}; background: ${C.surface}; }
.plan.on { border-color: ${C.gold}; background: ${tint(C.gold, 0.08)}; }
.radio { width: 22px; height: 22px; border-radius: 11px; border: 2px solid ${C.muted}; display: flex; align-items: center; justify-content: center; flex: none; }
.on .radio { border-color: ${C.gold}; } .on .radio::after { content: ''; width: 10px; height: 10px; border-radius: 5px; background: ${C.gold}; }
.pt { font: 500 22px Cormorant; } .ps { font: 400 13px Manrope; color: ${C.muted}; margin-top: 2px; }
.price { font: 600 15px Manrope; text-align: right; }
.badge { font: 600 11px Manrope; color: ${C.onGold}; background: ${C.goldSoft}; border-radius: 999px; padding: 2px 8px; margin-top: 4px; display: inline-block; }
.gold { min-height: 56px; border-radius: 999px; background: ${C.goldSoft}; display: flex; align-items: center; justify-content: center; padding: 0 24px; box-shadow: 0 4px 18px ${tint(C.gold, 0.35)}; font: 500 21px Cormorant; color: ${C.onGold}; }
.fine { font: 400 11px/16px Manrope; color: ${C.muted}; text-align: center; }
.link { font: 600 13px Manrope; color: ${C.gold}; text-align: center; padding: 8px 0; }
.legal { display: flex; justify-content: center; gap: 8px; font: 400 11px Manrope; color: ${C.muted}; }
.legal span:not(.sep) { text-decoration: underline; }
.eyebrow { font: 500 11px Manrope; letter-spacing: 2.5px; color: ${C.muted}; text-transform: uppercase; }
.ptitle { font: 500 21px/27px Cormorant; }
.welcome { font: 600 13px Manrope; color: ${C.gold}; }
.dream { font: 500 26px/30px Cormorant; }
.quote { font: 400 15px/23px Manrope; color: ${C.muted}; font-style: italic; border-left: 2px solid ${tint(C.oni, 0.5)}; padding-left: 12px; }
`;

const frame = (inner) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<div class="status"><span>9:41</span><span>●●● ▮</span></div>
<div class="header"><img src="${logo}" alt=""><span class="brand">Le Cercle 127</span><div class="menu"><i></i><i></i><i></i></div></div>
<div class="content">${inner}</div></body></html>`;

const premium = (selected) => frame(`
<div class="stack" style="gap:4px;padding-top:8px">
  <div class="kicker">✦ CERCLE PREMIUM</div>
  <div class="h1">Aller plus loin avec les Sœurs</div>
  <div class="body muted">Tout ce qui est gratuit le reste. Le Premium ouvre ce qui demande le plus d’attention aux Sœurs.</div>
</div>
<div class="stack" style="gap:8px">
  <div class="card benefit" style="border-color:${tint(C.oni, 0.35)}"><div class="dot" style="background:${C.oni}"></div><div><div class="bt">Oni lit chacun de tes rêves</div><div class="bx">Une lecture immédiate pour chaque rêve, plus seulement une par jour.</div></div></div>
  <div class="card benefit" style="border-color:${tint(C.astria, 0.35)}"><div class="dot" style="background:${C.astria}"></div><div><div class="bt">Partout avec ton compte</div><div class="bx">Sur tous tes appareils, avec le même compte.</div></div></div>
</div>
<div class="stack" style="gap:8px">
  <div class="plan ${selected === 'annual' ? 'on' : ''}"><div class="radio"></div><div style="flex:1"><div class="pt">Annuel</div><div class="ps">3,33 € par mois, payé une fois par an</div></div><div><div class="price">39,99 €</div><div class="badge">Le plus avantageux</div></div></div>
  <div class="plan ${selected === 'monthly' ? 'on' : ''}"><div class="radio"></div><div style="flex:1"><div class="pt">Mensuel</div><div class="ps">Sans engagement, résiliable à tout moment</div></div><div><div class="price">4,99 €</div></div></div>
  ${selected === 'annual'
    ? `<div class="gold">Essayer 7 jours gratuitement</div><div class="fine">Puis 39,99 € par an. Renouvellement automatique, résiliable à tout moment depuis ton compte.</div>`
    : `<div class="gold">M’abonner</div><div class="fine">4,99 € par mois. Renouvellement automatique, résiliable à tout moment depuis ton compte.</div>`}
  <div class="link">Restaurer mes achats</div>
</div>
<div class="legal"><span>Conditions générales de vente</span><span class="sep">·</span><span>Confidentialité</span></div>`);

const perle = (price, welcome) => frame(`
<div class="stack" style="gap:8px">
  <div class="eyebrow">Ton rêve</div>
  <div class="dream">La maison aux portes bleues</div>
  <div class="quote">« Je marchais dans une maison que je ne connaissais pas. Chaque porte s’ouvrait sur un jardin différent… »</div>
</div>
<div class="card">
  <div class="eyebrow">La Perle d’Oni</div>
  <div class="ptitle">Une lecture approfondie, relue par une personne</div>
  <div class="body muted">Oni explore ton rêve en profondeur (symboles, climat, liens avec ta vie), puis une personne du Cercle relit, ajuste et valide la lecture. Elle arrive ici sous 48 heures.</div>
  ${welcome ? '<div class="welcome">Première Perle : prix de bienvenue</div>' : ''}
  <div class="gold">Recevoir la Perle · ${price}</div>
  <div class="body muted" style="font-size:12px;line-height:18px">Paiement unique, sans abonnement. Ni diagnostic ni prédiction : une lecture symbolique pour nourrir ta réflexion.</div>
</div>`);

const SHOTS = {
  premium_annuel: premium('annual'),
  premium_mensuel: premium('monthly'),
  perle_oni: perle('6,99 €', false),
  perle_oni_bienvenue: perle('3,99 €', true),
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 });
  for (const [name, html] of Object.entries(SHOTS)) {
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    const file = path.join(OUT, name + '.png');
    await page.screenshot({ path: file });
    console.log(path.relative(ROOT, file));
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
