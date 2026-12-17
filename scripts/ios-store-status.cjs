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
  step='versions';
  const versions=await app.getAppStoreVersionsAsync({query:{limit:4,filter:{platform:'IOS'}}});
  for(const v of versions){
    const a=v.attributes;
    log("Version",a.versionString,a.appStoreState||a.appVersionState,a.releaseType);
  }
  step='achats';
  const products=await app.getInAppPurchasesAsync({query:{limit:30}});
  log('Achats existants',products.length);
  for(const p of products) log('Produit',p.attributes.productId,p.attributes.inAppPurchaseType,p.attributes.state);
  if(typeof app.getBuildsAsync==='function'){
    step='builds';
    const builds=await app.getBuildsAsync({query:{limit:5}});
    for(const b of builds)log('Build',b.attributes.version,b.attributes.processingState,b.attributes.expired?'expired':'',b.attributes.usesNonExemptEncryption);
  }
}
main().catch(e=>{
  const code=e.response?.status??e.status??e.statusCode??e.code;
  log("Arrêt",step,typeof code==='number'?code:'', e.name?.match(/^\w{1,40}$/)?.[0]||'Erreur');
  if(e instanceof TypeError)log(String(e.message).split(' is not a function')[0].replace(/[^a-zA-Z. ]/g,'').slice(0,65));
  process.exitCode=1;
});
