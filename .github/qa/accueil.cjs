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
      import Home from './src/app/(tabs)/index';
      import {TabBar} from './src/app/(tabs)/_layout';
      const routes = ['index','oracle','reve','grimoire','symboles'].map(name=>({name,key:name}));
      createRoot(document.querySelector('#root')).render(<><Home/><TabBar state={{routes,index:0}} /></>);
    `},
    write:false, bundle:true, jsx:'automatic', minify:true, define:{'process.env.NODE_ENV':'"production"',__DEV__:'false'},
    alias:{'react-native':'react-native-web'}, loader:{'.webp':'dataurl','.png':'dataurl','.jpg':'dataurl'},
    plugins:[{name:'fixture',setup(b){
      b.onLoad({filter:/tabs\)\/_layout\.tsx$/}, a=>({loader:'tsx',contents:readFileSync(a.path,'utf8').replace('function TabBar(', 'export function TabBar(')}));
      b.onResolve({filter:/^(expo-router|@expo\/vector-icons|react-native-svg|react-native-safe-area-context|\.\.\/\.\.\/(components\/(ui|HomeSisters|RituelDuJour)|lib\/(session|palm|dictation|insights|storage|local-draft|use-local-draft))|\.\/webpage)$/},a=>({path:a.path,namespace:'preview'}));
      b.onLoad({filter:/.*/,namespace:'preview'},a=>({resolveDir:process.cwd(),loader:'jsx',contents:a.path==='react-native-svg'?
        `export default 'svg'; export const Path='path',Circle='circle',Defs='defs',LinearGradient='linearGradient',Rect='rect',Stop='stop',ClipPath='clipPath',Image='image'`:
        `export {View as SafeAreaView} from 'react-native';
         export const useSafeAreaInsets=()=>({bottom:16});
         export const SITE='',Tabs=()=>null,router={push:p=>window.route=p,navigate:p=>window.route=p},useFocusEffect=()=>{},useSession=()=>({dreams:[]}),
         palmOwnerFor=()=>'',draftKey=()=>'',useLocalDraft=()=>({ready:true,text:''}),appendTranscript=()=>'',greetingKey=d=>d.getHours()>=22||d.getHours()<5?'Bonne nuit':d.getHours()<12?'Bonjour':d.getHours()<17?'Bon après-midi':'Bonsoir',addPresence=()=>[],allRecurringMotifs=()=>[],
         KEYS={},local={getJson:async()=>[]},SiteFooter=()=>null,MaterialCommunityIcons=({name})=>name==='chevron-down'?<span style={{color:'#e8cf8f',fontSize:24}}>⌄</span>:null,NaiaCard=()=><div data-testid="emotion-form">Émotion</div>,RituelDuJour=()=>null,Notice=()=>null;`}));
    }}]
  });
  const browser = await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true});
  let failures = 0;
  try {
    for(const [width,height] of [[390,844],[320,568],[360,800],[375,667],[430,932]]){
      const page = await browser.newPage({viewport:{width,height},locale:'fr-FR',timezoneId:'Europe/Paris'});
      page.on('pageerror',err=>console.error(err.message.slice(0,200)));
      await page.setContent('<style>body{margin:0}#root{height:100vh;display:flex;flex-direction:column}'+fonts.join('')+'</style><div id="root"></div>');
      await page.addScriptTag({content:result.outputFiles[0].text});
      await page.getByText('Que reste-t-il de ton rêve ?',{exact:true}).waitFor({timeout:5000});
      await page.evaluate(async()=>{await document.fonts.ready; await Promise.all([...document.images].map(img=>img.decode().catch(()=>{})))});
      if(width===390||width===320||width===430){
        const shot=await page.screenshot({type:'jpeg',quality:90});
        console.log('RENDER'+width+':'+shot.toString('base64'));
      }
      if(width===320){
        await page.getByText('Les Sept Sœurs',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));
        const shot=await page.screenshot({type:'jpeg',quality:90});
        console.log('GRID320:'+shot.toString('base64'));
        await page.getByText('Que reste-t-il de ton rêve ?',{exact:true}).evaluate(el=>el.scrollIntoView({block:'center'}));
      }
      try {
      const stats = await page.evaluate(()=>{
        const el=t=>[...document.querySelectorAll('#root *')].find(x=>x.textContent.replace(/\s+/g,' ').trim()===t);
        const title=el('Que reste-t-il de ton rêve ?');
        const rect=t=>el(t).getBoundingClientRect();
        const tiles=[...document.querySelectorAll('[data-testid^="home-sister-"]')];
        return {tiles:tiles.map(t=>[t.dataset.testid, t.clientWidth, t.clientHeight, t.scrollWidth, t.scrollHeight]),overflow:title.scrollWidth-title.clientWidth,deltaY:rect('Astria').top-rect('Terra').top,
          stars:[...document.querySelectorAll('svg[viewBox="0 0 100 50"]')].map(e=>e.querySelectorAll('path[transform]').length),
          tabs:document.querySelectorAll('[role=tab]').length,fonts:[...document.fonts].filter(f=>f.status==='loaded').length};
      });
      console.log('MESURE',width,JSON.stringify(stats));
      assert.equal(stats.tiles.length,7);
      for(const [id,w,h,sw,sh] of stats.tiles){
        assert.equal(w,sw,id);assert.equal(h,sh,id);assert.ok(Math.abs(w-h)<=1,id+' '+w+'x'+h);
      }
      assert.equal(stats.deltaY,0);assert.equal(stats.overflow,0);assert.deepEqual(stats.stars,[7,7]);assert.equal(stats.tabs,5);assert.ok(stats.fonts>=4);
      for(const [name,target] of [['Ouvrir mon Grimoire','/grimoire'],['Ma carte du Cercle','/quiz-astria/'],['Lire ma main','/lecture-main'],['Raconter mon rêve à Oni','/reve']]){
        await page.getByText(name,{exact:true}).first().click({timeout:2500});
        assert.equal(await page.evaluate(()=>window.route?.params?.path || window.route),target);
      }
      for(const [slug,expected] of Object.entries({oni:'/reve',terra:'/lecture-main',astria:'/quiz-astria/',alka:'/chemin/alka',ignis:'/chemin/ignis',irma:'/oracle',naia:'emotion-form'})){
        await page.getByTestId('home-sister-'+slug).click({timeout:3000});
        if(slug==='naia')await page.getByTestId(expected).waitFor({timeout:2000});
        else assert.equal(await page.evaluate(()=>window.route?.params?.path || (window.route?.params?.s ? window.route.pathname+'/'+window.route.params.s : window.route)),expected);
      }
      } catch(e) {failures++;console.error(e.message.slice(0,200))}
      await page.close();
    }
    assert.equal(failures,0);
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1});
