// Utilise le client App Store Connect d'EAS pour cette app uniquement.
// Aucune clé enregistrée dans le dépôt, aucun export de session.
const {createGraphqlClient}=require('eas-cli/build/commandUtils/context/contextUtils/createGraphqlClient');
const {CredentialsContext}=require('eas-cli/build/credentials/context');
const {getAppStoreAuthAsync}=require('eas-cli/build/metadata/auth');
const exp=require('../app.json').expo;
const profile=require('../eas.json').submit.production.ios;
const projectId=exp.extra.eas.projectId;
const projectDir=process.cwd();
const log=(...a)=>console.log('C127',...a);
let step='initialisation';
async function main(){
  if(exp.ios.bundleIdentifier!=='com.lecercle127.app'||profile.ascAppId!=='6831616780')throw Error('wrong target');
  step='EAS';
  const graphqlClient=createGraphqlClient({accessToken:process.env.EXPO_TOKEN,sessionSecret:null});
  const credentialsCtx=new CredentialsContext({projectInfo:{exp,projectId},projectDir,graphqlClient,nonInteractive:true,freezeCredentials:true});
  const {app}=await getAppStoreAuthAsync({profile:{...profile,bundleIdentifier:exp.ios.bundleIdentifier},exp,projectId,projectDir,graphqlClient,credentialsCtx,nonInteractive:true});
  step='identité';
  if(String(app.id)!==profile.ascAppId||app.attributes.bundleId!==exp.ios.bundleIdentifier)throw Error('wrong app');
  log('App confirmée');
  const api=async(method,url,data,params)=>{
    if(!/^\/v[12]\/[a-zA-Z0-9_/-]+$/.test(url))throw Error('chemin');
    const endpoint=new URL('https://api.appstoreconnect.apple.com'+url);
    if(params)endpoint.search=new URLSearchParams(params).toString();
    const response=await fetch(endpoint,{method,headers:{Authorization:'Bearer '+(await app.context.token.getToken()),'Content-Type':'application/json'},redirect:'error',body:data?JSON.stringify(data):undefined});
    const result=response.status===204?{}:await response.json();
    if(!response.ok)throw Object.assign(Error('ASC'),{status:response.status,errors:result.errors});
    return result;
  };
  const get=(url,params)=>api('GET',url,undefined,params);
  const targets=[
    {productId:'com.lecercle127.app.trial3days',name:'3-day Trial',amount:0,fr:'Essai de 3 jours',description:'72 h offertes, sans abonnement ni débit automatique.'},
    {productId:'com.lecercle127.app.lifetime',name:'Le Cercle 127 — Accès complet',amount:34.99,fr:'Le Cercle 127 – Accès complet',description:'Débloquez le Cercle 127 en un achat, sans abonnement.'}
  ];
  const store='/v1/apps/'+app.id;
  const products=(await get(store+'/inAppPurchasesV2',{limit:100})).data;
  for(const target of targets){
    step='produit '+target.name;
    let item=products.find(p=>p.attributes.productId===target.productId);
    if(!item){
      const attributes={name:target.name,productId:target.productId,inAppPurchaseType:'NON_CONSUMABLE'};
      item=(await api('POST','/v2/inAppPurchases',{data:{type:'inAppPurchases',attributes,relationships:{app:{data:{type:'apps',id:app.id}}}}})).data;
    }
    if(item.attributes.productId!==target.productId||item.attributes.inAppPurchaseType!=='NON_CONSUMABLE')throw Error('type');
    log(target.name,item.attributes.state);
    target.id=item.id;
  }
  const versions=(await get(store+'/appStoreVersions',{limit:5})).data;
  const attempt=async(s,fn)=>{step=s;try{await fn();log(s,'OK')}catch(e){if(!e.errors)throw e;process.exitCode=1;for(const x of e.errors.slice(0,2))log(s,x.status,x.source?.pointer,x.detail?.replace(/[A-Za-z0-9._-]{28,}/g,'…').slice(0,175))}};
    let v=versions.find(i=>i.attributes.versionString==='1.0.13'&&i.attributes.platform==='IOS');
  if(!v||v.attributes.releaseType!=='MANUAL'||v.attributes.appStoreState!=='PREPARE_FOR_SUBMISSION')throw Error('version state');
  const vpath='/v1/appStoreVersions/'+v.id;
  log('1.0.13',v.attributes.appStoreState,v.attributes.releaseType);
  const localizations=(await get(vpath+'/appStoreVersionLocalizations')).data;
  const copy={
    'fr-FR':['Sur le nouvel accueil, retrouve les Sept Sœurs, leurs rôles et la Lune du jour. Profite de 3 jours gratuits, puis choisis si tu veux garder l’accès complet en un seul achat. Si tu as déjà acheté l’app, tu conserves ton accès.','L’essai de 72 heures commence à ta confirmation dans l’App Store. Ensuite, un achat unique est nécessaire pour continuer à utiliser les outils du Cercle. Aucun abonnement ni prélèvement automatique. Le prix est indiqué avant le début de l’essai.'],
    'en-US':['Meet the Seven Sisters and see today’s Moon on the new home screen. Try the app free for 3 days, then decide whether to unlock it with a one-time purchase. Previous buyers keep full access.','The 72-hour trial starts when you confirm in the App Store. After that, a one-time purchase is required to continue using the tools. No subscription or automatic charge. The price is shown before the trial starts.','3-day Trial','72 hours free. No subscription or automatic charge.','Le Cercle 127 – Full access','Unlock full access with a one-time purchase.'],
    'es-ES':['Descubre las Siete Hermanas y la Luna de hoy en la nueva pantalla de inicio. Prueba la app gratis durante 3 días y decide si quieres continuar con una compra única. Si ya la compraste, mantienes el acceso.','La prueba de 72 horas empieza cuando confirmas en el App Store. Después, se requiere una compra única para seguir usando las herramientas. Sin suscripción ni cobros automáticos. Verás el precio antes de empezar.','Prueba de 3 días','72 h gratis, sin suscripción ni cobros automáticos.','Le Cercle 127 – Acceso total','Acceso completo con una sola compra.'],
    'de-DE':['Entdecke die Sieben Schwestern und den heutigen Mond auf der neuen Startseite. Teste die App 3 Tage kostenlos. Danach entscheidest du, ob du den Vollzugang einmalig kaufen möchtest. Frühere Käufer behalten ihren Zugang.','Der Testzeitraum von 72 Stunden beginnt mit deiner Bestätigung im App Store. Danach benötigst du für die weitere Nutzung einen einmaligen Kauf. Kein Abo und keine automatische Abbuchung. Der Preis wird vor dem Test angezeigt.','3 Tage testen','72 Stunden kostenlos. Kein Abo, keine Abbuchung.','Le Cercle 127 – Vollzugang','Vollzugang mit einem einmaligen Kauf.'],
    'it':['Scopri le Sette Sorelle e la Luna di oggi nella nuova schermata iniziale. Prova l’app gratis per 3 giorni e decidi se proseguire con un acquisto unico. Chi ha già acquistato l’app mantiene l’accesso.','La prova di 72 ore inizia alla conferma sull’App Store. In seguito serve un acquisto unico per continuare a usare gli strumenti. Nessun abbonamento o addebito automatico. Il prezzo viene mostrato prima della prova.','Prova di 3 giorni','72 h gratis, senza abbonamento né addebiti automatici.','Le Cercle 127 – Accesso totale','Accesso completo con un unico acquisto.']
  };
  for(const l of localizations){
    const {locale,description,whatsNew}=l.attributes;
    if(!copy[locale]||whatsNew)continue;
    const [notes,desc]=copy[locale];
    await attempt('Fiche '+locale,async()=>api('PATCH','/v1/appStoreVersionLocalizations/'+l.id,{data:{type:l.type,id:l.id,attributes:{whatsNew:notes,description:description+'\n\n'+desc}}}));
  }
  for(const t of targets){
    const path='/v2/inAppPurchases/'+t.id;
    const langs=(await get(path+'/inAppPurchaseLocalizations')).data.map(i=>i.attributes.locale);
    for(const [locale,values] of Object.entries(copy)){
      if(langs.includes(locale)||values.length<6)continue;
      const [name,description]=values.slice(t.amount?4:2);
      await attempt('Produit '+t.amount+' '+locale,async()=>api('POST','/v1/inAppPurchaseLocalizations',{data:{type:'inAppPurchaseLocalizations',attributes:{locale,name,description},relationships:{inAppPurchaseV2:{data:{type:'inAppPurchases',id:t.id}}}}}));
    }
    const note=t.amount?'One-time unlock. Offered on the access screen after the 72-hour trial ends. No subscription or automatic payment. Restore purchases is on the same screen. Customers who bought the paid app retain access.':'On first launch, tap the free trial button, then confirm the zero-price transaction in the App Store. Full access for 72 hours from the original transaction, followed by an optional, separate one-time purchase. No automatic charge.';
    await attempt('Instructions '+t.amount,async()=>api('PATCH',path,{data:{type:'inAppPurchases',id:t.id,attributes:{reviewNote:note}}}));
    await attempt('Versions achat '+t.amount,async()=>{const vs=(await get(path+'/versions')).data;log(t.name,vs.map(i=>[i.type,i.attributes.state]));});
  }
  await attempt('Fiche de vérification',async()=>{const d=(await get(vpath+'/appStoreReviewDetail')).data;log('Contact présent',!!d.attributes.contactEmail,'authentification',d.attributes.demoAccountRequired,'instructions existantes',d.attributes.notes?.length)});
}
main().catch(e=>{
  const code=e.response?.status??e.status??e.statusCode??e.code;
  log("Arrêt",step,typeof code==='number'?code:'', e.name?.match(/^\w{1,40}$/)?.[0]||'Erreur');
  const errors=e.response?.data?.errors??e.errors??[];
  if(Array.isArray(errors))for(const error of errors)log('Apple',error.status,error.code,error.source?.pointer,error.title?.slice(0,100),error.detail?.replace(/[A-Za-z0-9._-]{28,}/g,'…').slice(0,230));
  if(e instanceof TypeError)log(String(e.message).split(' is not a function')[0].replace(/[^a-zA-Z. ]/g,'').slice(0,65));
  process.exitCode=1;
});
