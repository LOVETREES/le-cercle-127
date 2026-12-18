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
  const fs=require('node:fs'),crypto=require('node:crypto');
  for(const t of targets){
    step='Capture '+t.name;
    const fileName=t.amount?'expired.jpg':'eligible.jpg';
    const file=fs.readFileSync(process.env.RUNNER_TEMP+'/'+fileName);
    const checksum=crypto.createHash('md5').update(file).digest('hex');
    const path='/v2/inAppPurchases/'+t.id;
    const type='inAppPurchaseAppStoreReviewScreenshots';
    let shot;
    try{shot=(await get(path+'/appStoreReviewScreenshot')).data}catch(e){if(e.status!==404)throw e}
    if(!shot){
      shot=(await api('POST','/v1/'+type,{data:{type,attributes:{fileName,fileSize:file.length},relationships:{inAppPurchaseV2:{data:{type:'inAppPurchases',id:t.id}}}}})).data;
    }
    const asset='/v1/'+type+'/'+shot.id;
    log(t.name,shot.attributes.assetDeliveryState?.state);
    if(shot.attributes.assetDeliveryState?.state==='AWAITING_UPLOAD'&&shot.attributes.fileSize===file.length&&shot.attributes.fileName===fileName){
      let bytes=0;
      for(const op of shot.attributes.uploadOperations){
        const url=new URL(op.url);
        if(url.protocol!=='https:'||!/(^|\.)(apple\.com|icloud\.com|mzstatic\.com|amazonaws\.com)$/.test(url.hostname)||op.method!=='PUT')throw Error('upload');
        const headers=Object.fromEntries(op.requestHeaders.map(h=>[h.name,h.value]));
        const res=await fetch(url,{method:'PUT',body:file.subarray(op.offset,op.offset+op.length),headers,redirect:'error'});
        if(!res.ok){log('Téléversement refusé',res.status);throw Error('upload')}
        bytes+=op.length;
      }
      if(bytes!==file.length)throw Error('size');
      shot=(await api('PATCH',asset,{data:{type,id:shot.id,attributes:{uploaded:true,sourceFileChecksum:checksum}}})).data;
    }
    for(let i=0;i<8&&['UPLOAD_COMPLETE','PROCESSING','AWAITING_UPLOAD'].includes(shot.attributes.assetDeliveryState?.state);i++){
      await new Promise(resolve=>setTimeout(resolve,2500));
      shot=(await get(asset)).data;
    }
    log(t.name,shot.attributes.assetDeliveryState?.state,(await get(path)).data.attributes.state);
    if(shot.attributes.assetDeliveryState?.state!=='COMPLETE')process.exitCode=1;
  }
}
main().catch(e=>{
  const code=e.response?.status??e.status??e.statusCode??e.code;
  log("Arrêt",step,typeof code==='number'?code:'', e.name?.match(/^\w{1,40}$/)?.[0]||'Erreur');
  const errors=e.response?.data?.errors??e.errors??[];
  if(Array.isArray(errors))for(const error of errors)log('Apple',error.status,error.code,error.source?.pointer,error.title?.slice(0,100),error.detail?.replace(/[A-Za-z0-9._-]{28,}/g,'…').slice(0,230));
  if(e instanceof TypeError)log(String(e.message).split(' is not a function')[0].replace(/[^a-zA-Z. ]/g,'').slice(0,65));
  process.exitCode=1;
});
