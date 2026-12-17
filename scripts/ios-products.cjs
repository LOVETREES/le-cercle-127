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
  const avail=(await get(store+'/appAvailabilityV2')).data;
  const zones=await get('/v2/appAvailabilities/'+avail.id+'/territoryAvailabilities',{limit:200,include:'territory'});
  const areas=zones.data.filter(i=>i.attributes.available).map(i=>i.relationships.territory.data);
  if(!areas.some(a=>a.id==='FRA')||zones.links?.next)throw Error('areas');
  const versions=(await get(store+'/appStoreVersions',{limit:4})).data;
  for(const v of versions) log('Version',v.attributes.versionString,v.attributes.appStoreState,v.attributes.releaseType);
  const attempt=async(s,fn)=>{step=s;try{await fn();log(s,'OK')}catch(e){if(!e.errors)throw e;process.exitCode=1;for(const x of e.errors.slice(0,2))log(s,x.status,x.source?.pointer,x.detail?.replace(/[A-Za-z0-9._-]{28,}/g,'…').slice(0,175))}};
  for(const t of targets){
    const path='/v2/inAppPurchases/'+t.id;
    step='lecture '+t.name;
    const rel={};
    for(const k of ['iapPriceSchedule','inAppPurchaseAvailability','inAppPurchaseLocalizations']){
      try{rel[k]=await get(path+'/'+k)}catch(e){if(e.status!==404||k==='inAppPurchaseLocalizations')throw e;rel[k]={data:null}}
    }
    const product={data:{type:'inAppPurchases',id:t.id}};
    const create=(type,attributes,relationships,included)=>api('POST','/v1/'+type,{data:{type,attributes,relationships},included});
    if(!rel.inAppPurchaseLocalizations.data.length)await attempt('Libellé '+t.amount,async()=>{
      await create('inAppPurchaseLocalizations',{locale:'fr-FR',name:t.fr,description:t.description},{inAppPurchaseV2:product});
    });
    if(!rel.iapPriceSchedule.data)await attempt('Prix '+t.amount,async()=>{
      const point=(await get(path+'/pricePoints',{'filter[territory]':'FRA',limit:8000})).data.find(i=>i.attributes.customerPrice!=null&&Number(i.attributes.customerPrice)===t.amount);
      if(!point)throw Error('price');
      const price={type:'inAppPurchasePrices',id:'${price1}'};
      await create('inAppPurchasePriceSchedules',undefined,{inAppPurchase:product,baseTerritory:{data:{type:'territories',id:'FRA'}},manualPrices:{data:[price]}},[{...price,attributes:{startDate:null,endDate:null},relationships:{inAppPurchasePricePoint:{data:{type:'inAppPurchasePricePoints',id:point.id}},inAppPurchaseV2:product}}]);
    });
    if(!rel.inAppPurchaseAvailability.data)await attempt('Territoires '+t.amount,async()=>{
      await create('inAppPurchaseAvailabilities',{availableInNewTerritories:avail.attributes.availableInNewTerritories},{inAppPurchase:product,availableTerritories:{data:areas}});
    });
    const check=await get(path,{include:'inAppPurchaseLocalizations'});
    log(t.amount,check.data.attributes.state,check.included?.map(i=>i.type).join(','));
  }
  for(const t of targets){
    const path='/v2/inAppPurchases/'+t.id;
    await attempt('Contrôle prix '+t.amount,async()=>{
      const schedule=(await get(path+'/iapPriceSchedule')).data;
      const prices=await get('/v1/inAppPurchasePriceSchedules/'+schedule.id+'/manualPrices',{include:'inAppPurchasePricePoint,territory','filter[territory]':'FRA'});
      const points=prices.included?.filter(i=>i.type==='inAppPurchasePricePoints').map(i=>i.attributes.customerPrice);
      log('Tarif vérifié en France',t.name,points);
      if(!points?.some(v=>Number(v)===t.amount))throw Error('prix');
    });
    await attempt('Contrôle disponibilité '+t.amount,async()=>{
      const av=(await get(path+'/inAppPurchaseAvailability')).data;
      const active=await get('/v1/inAppPurchaseAvailabilities/'+av.id+'/availableTerritories',{limit:200});
      log(t.name,active.data.length,'territoires dont France',active.data.some(i=>i.id==='FRA'));
    });
  }
  step='Version iPhone 1.0.13';
  let v=versions.find(i=>i.attributes.versionString==='1.0.13'&&i.attributes.platform==='IOS');
  if(!v&&versions[0].attributes.versionString==='1.0.12'&&versions[0].attributes.appStoreState==='READY_FOR_SALE'){
    v=(await api('POST','/v1/appStoreVersions',{data:{type:'appStoreVersions',attributes:{versionString:'1.0.13',platform:'IOS',releaseType:'MANUAL'},relationships:{app:{data:{type:'apps',id:app.id}}}}})).data;
  }
  if(!v||v.attributes.releaseType!=='MANUAL'||v.attributes.appStoreState!=='PREPARE_FOR_SUBMISSION')throw Error('version state');
  const vpath='/v1/appStoreVersions/'+v.id;
  log('1.0.13',v.attributes.appStoreState,v.attributes.releaseType);
  const localizations=(await get(vpath+'/appStoreVersionLocalizations')).data;
  for(const l of localizations)log('Langue',l.attributes.locale,'texte',l.attributes.description?.length,'notes',l.attributes.whatsNew?.length,'mention tarif',/prix|€|gratuit|achat|payant|abonnement/i.test(l.attributes.description));
  const reviews=(await get(store+'/reviewSubmissions',{'filter[platform]':'IOS',limit:5})).data;
  log('Soumissions',reviews.map(i=>i.attributes.state).join(','));
}
main().catch(e=>{
  const code=e.response?.status??e.status??e.statusCode??e.code;
  log("Arrêt",step,typeof code==='number'?code:'', e.name?.match(/^\w{1,40}$/)?.[0]||'Erreur');
  const errors=e.response?.data?.errors??e.errors??[];
  if(Array.isArray(errors))for(const error of errors)log('Apple',error.status,error.code,error.source?.pointer,error.title?.slice(0,100),error.detail?.replace(/[A-Za-z0-9._-]{28,}/g,'…').slice(0,230));
  if(e instanceof TypeError)log(String(e.message).split(' is not a function')[0].replace(/[^a-zA-Z. ]/g,'').slice(0,65));
  process.exitCode=1;
});
