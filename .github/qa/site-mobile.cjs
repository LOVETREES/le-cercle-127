// Comparaison du bandeau de l’application avec la page publique au format téléphone.
const {chromium} = require('playwright-core');
(async () => {
  const b = await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true});
  try {
    const page = await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'fr-FR'});
    const response = await page.goto('https://lecercle127.com/',{waitUntil:'domcontentloaded',timeout:45000});
    console.log("HTTP",response.status());
    await page.waitForLoadState('load',{timeout:25000}).catch(()=>{});
    const no = page.getByRole('button',{name:'Refuser',exact:true});
    if (await no.isVisible()) {
      await no.click({timeout:3000});
      await no.waitFor({state:'hidden',timeout:3000});
    }
    await page.evaluate(()=>document.fonts.ready);
    const media=await page.evaluate(()=>Array.from(document.querySelectorAll('body *')).flatMap(el=>{
      const r=el.getBoundingClientRect();
      if(r.width<20||r.height<20||r.y>850||r.bottom<0)return [];
      const urls=[el.currentSrc,el.poster,...['','::before','::after'].map(p=>getComputedStyle(el,p||null).backgroundImage)].filter(u=>u&&u.includes('https://'));
      return urls.length ? [[el.className.toString().slice(0,40),Math.round(r.y),Math.round(r.width),Math.round(r.height),urls.map(u=>u.slice(0,200))]]:[];
    }));
    console.log("VISUELS",JSON.stringify(media.slice(0,14)));
    const shot=await page.screenshot({type:'jpeg',quality:92});
    console.log('ACCUEIL390:'+shot.toString('base64'));
  } finally {await b.close()}
})().catch(err=>{console.error(err.message);process.exitCode=1});
