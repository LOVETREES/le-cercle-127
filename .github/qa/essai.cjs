// Test de rendu sans compte ni appels métier, sur la vraie vue React Native Web.
const { readFileSync, readdirSync } = require('node:fs');
const { build } = require('esbuild');
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');

async function run() {
  const fonts = ['cormorant-garamond', 'manrope'].flatMap(family => {
    const dir = 'node_modules/@expo-google-fonts/' + family;
    return readdirSync(dir, {recursive:true}).filter(p=>p.endsWith('.ttf')).map(p=>{
      const name = p.split('/').pop().split('.')[0];
      if (!/_(500Medium|500Medium_Italic|600SemiBold|400Regular)$/.test(name)) return '';
      return '@font-face{font-family:"'+name+'";src:url(data:font/ttf;base64,'+readFileSync(dir+'/'+p).toString('base64')+')}';
    });
  });
  const result = await build({
    stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
      import {createRoot} from 'react-dom/client';
      import Acces from './src/app/acces';
      import {AccessContext} from './src/lib/use-store-access';
      const value={state:window.state,free:true,price:'34,99 €',run:(action,price)=>{window.action=[action,price]}};
      createRoot(document.querySelector('#root')).render(<AccessContext.Provider value={value}><Acces/></AccessContext.Provider>);
    `},
    write:false, bundle:true, jsx:'automatic', minify:true, define:{'process.env.NODE_ENV':'"production"',__DEV__:'false'},
    alias:{'react-native':'react-native-web'}, loader:{'.webp':'dataurl','.png':'dataurl','.jpg':'dataurl'},
    plugins:[{name:'fixture',setup(b){
      b.onResolve({filter:/expo-router|react-native-safe-area-context|use-store-access/},a=>({path:'fixtures',namespace:'preview'}));
      b.onLoad({filter:/.*/,namespace:'preview'},a=>({resolveDir:process.cwd(),loader:'jsx',contents:`
        import {createContext} from 'react';
        export {View as SafeAreaView} from 'react-native';
        export const AccessContext=createContext(null),router={push:p=>window.route=p};`}));
    }}]
  });
  const browser = await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true});
  let failures = 0;
  try {
    for(const state of ['eligible','expired'])for(const [width,height] of [[390,844],[320,568],[375,667],[430,932]]){
      const page = await browser.newPage({viewport:{width,height},deviceScaleFactor:3,locale:'fr-FR',timezoneId:'Europe/Paris'});
      page.on('pageerror',err=>console.error(err.message.slice(0,200)));
      await page.setContent('<style>body{margin:0}#root{height:100vh;display:flex;flex-direction:column}'+fonts.join('')+'</style><div id="root"></div>');
      await page.evaluate(state=>window.state=state,state);
      await page.addScriptTag({content:result.outputFiles[0].text});
      const start = state==='eligible';
      const cta = page.getByText(start?/Commencer mes 3 jours gratuits/:/Acheter une fois/);
      await page.getByText(start?/Commencer mes 3 jours gratuits/:/Acheter une fois/).waitFor({timeout:5000});
      await page.evaluate(async()=>{await document.fonts.ready; await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})))});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.equal(await page.getByText(/sans abonnement ni prélèvement/).count(),1);
      assert.equal(await page.getByRole('button',{name:start?/Acheter une fois/:/Commencer mes/}).count(),0);
      if(width===390)console.log('RENDER'+state+':'+(await page.screenshot({type:'jpeg',quality:90})).toString('base64'));
      await cta.click({timeout:3000});
      assert.equal(await page.evaluate(()=>window.action[0]),start?'trial':'full');
      await page.getByText('Restaurer mes achats').click({timeout:3000});
      assert.equal(await page.evaluate(()=>window.action[0]),'restore');
      console.log(state,width,'OK');
      await page.close();
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
