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
  step='Vérifier le build associé';
  const b=(await get(vpath+'/build')).data;
  log('Build',b.attributes.version,b.attributes.processingState);
  if(b.attributes.version!=='67'||b.attributes.processingState!=='VALID'||b.attributes.expired)throw Error('build');
  const items=[['appStoreVersion',v]];
  for(const t of targets){
    step='Vérification '+t.name;
    const path='/v2/inAppPurchases/'+t.id;
    const vs=(await get(path+'/versions')).data;
    log(t.name,vs.map(i=>[i.type,i.attributes.state]));
    if(vs.length!==1||vs[0].type!=='inAppPurchaseVersions'||!['READY_TO_SUBMIT','PREPARE_FOR_SUBMISSION','READY_FOR_REVIEW'].includes(vs[0].attributes.state))throw Error('state');
    const capture=(await get(path+'/appStoreReviewScreenshot')).data;
    const product=(await get(path)).data;
    if(capture?.attributes.assetDeliveryState?.state!=='COMPLETE'||product.attributes.state!=='READY_TO_SUBMIT')throw Error('incomplete');
    items.push(['inAppPurchaseVersion',vs[0]]);
  }
  step='Vérifier les soumissions en cours';
  const current=(await get(store+'/reviewSubmissions',{'filter[platform]':'IOS',limit:50})).data.filter(s=>!['COMPLETE','CANCELED','CANCELLED'].includes(s.attributes.state));
  log('Dossiers iOS',current.map(s=>s.attributes.state));
  if(current.length)throw Error('draft');
  step='Dossier commun';
  const review=(await api('POST','/v1/reviewSubmissions',{data:{type:'reviewSubmissions',attributes:{platform:'IOS'},relationships:{app:{data:{type:'apps',id:app.id}}}}})).data;
  log('Dossier ouvert',review.attributes.state);
  if(review.attributes.state!=='READY_FOR_REVIEW')throw Error('review');
  const ids=[];
  for(const [k,obj] of items){
    step='Associer '+k;
    const item=(await api('POST','/v1/reviewSubmissionItems',{data:{type:'reviewSubmissionItems',relationships:{reviewSubmission:{data:{type:review.type,id:review.id}},[k]:{data:{type:obj.type,id:obj.id}}}}})).data;
    log(k,'ajouté',item.attributes.state);
    ids.push(item.id);
  }
  step='Vérifier le dossier avant transmission';
  const rp='/v1/reviewSubmissions/'+review.id;
  const attached=(await get(rp+'/items')).data;
  log('Éléments',attached.length,attached.map(i=>i.attributes.state));
  if(ids.length!==3||attached.length!==3||!ids.every(id=>attached.some(i=>i.id===id)))throw Error('items');
  if((await get(vpath)).data.attributes.releaseType!=='MANUAL'||(await get(vpath+'/build')).data.id!==b.id)throw Error('release');
  step='Soumettre ensemble avec publication manuelle';
  const submitted=(await api('PATCH',rp,{data:{type:review.type,id:review.id,attributes:{submitted:true}}})).data;
  log('Dossier transmis',submitted.attributes.state);
  log('App', (await get(vpath)).data.attributes.appStoreState);
  for(const t of targets)log(t.name,(await get('/v2/inAppPurchases/'+t.id)).data.attributes.state);
}
main().catch(e=>{
  const code=e.response?.status??e.status??e.statusCode??e.code;
  log("Arrêt",step,typeof code==='number'?code:'', e.name?.match(/^\w{1,40}$/)?.[0]||'Erreur');
  const errors=e.response?.data?.errors??e.errors??[];
  if(Array.isArray(errors))for(const error of errors)log('Apple',error.status,error.code,error.source?.pointer,error.title?.slice(0,100),error.detail?.replace(/[A-Za-z0-9._-]{28,}/g,'…').slice(0,230));
  if(e instanceof TypeError)log(String(e.message).split(' is not a function')[0].replace(/[^a-zA-Z. ]/g,'').slice(0,65));
  process.exitCode=1;
});
