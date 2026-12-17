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
  step='catalogue';
  const products=await get('/v1/apps/'+app.id+'/inAppPurchasesV2',{limit:100});
  log('Catalogue',products.data.map(p=>[p.attributes.productId,p.attributes.state]));
  step='zones';
  const a=await get('/v1/apps/'+app.id+'/appAvailabilityV2',{include:'territoryAvailabilities','limit[territoryAvailabilities]':200});
  log('Zones',a.included?.length,a.included?.filter(i=>i.attributes.available).length,a.data.attributes.availableInNewTerritories);
}
main().catch(e=>{
  const code=e.response?.status??e.status??e.statusCode??e.code;
  log("Arrêt",step,typeof code==='number'?code:'', e.name?.match(/^\w{1,40}$/)?.[0]||'Erreur');
  const errors=e.response?.data?.errors??e.errors??[];
  if(Array.isArray(errors))for(const error of errors)log('Apple',error.status,error.code,error.source?.pointer,error.title?.slice(0,100));
  if(e instanceof TypeError)log(String(e.message).split(' is not a function')[0].replace(/[^a-zA-Z. ]/g,'').slice(0,65));
  process.exitCode=1;
});
