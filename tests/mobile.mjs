import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.goto(process.env.TEST_BASE_URL||'http://localhost:3000');await page.getByText('¡Qué onda, Bailey!').waitFor();
  page.setDefaultTimeout(8000);const nav=name=>page.locator('.mobileNav').getByRole('button',{name,exact:true}).click();
 for(const name of ['Speed Round','What Did They Say?','Speak It','Sentence Builder','Memory Match','Fill in the Blank']){
 await nav('Games');await page.locator('.gamegrid button').filter({hasText:name}).click();await page.getByRole('button',{name:'Start round'}).click();
 if(name==='Memory Match'){await page.getByText('Find the pairs').waitFor();await page.locator('main .grid button').first().click();await page.getByRole('button',{name:'Finish round'}).click()}
 else{if(name==='Speak It'){await page.getByLabel('Your Spanish').fill('¡Atrás!');await page.getByRole('button',{name:'Check answer'}).click()}
 if(name==='Speed Round'||name==='What Did They Say?')await page.locator('main .stack .stack >button').first().click();
 await page.getByRole('button',{name:'Finish session'}).click()}await page.getByText('Session complete').waitFor();
 }
 await nav('Games');await page.locator('.gamegrid button').filter({hasText:'Survive the Shift'}).click();await page.locator('main button.card').first().click();await page.getByRole('button',{name:'Leave shift'}).waitFor();
 await nav('Games');await page.locator('.gamegrid button').filter({hasText:'AI Conversation'}).click();await page.getByRole('heading',{name:'Owner sign-in'}).waitFor();
 await nav('Phrasebook');await page.locator('input').first().fill('Behind you');await page.getByText('¡Atrás!',{exact:true}).first().waitFor();
 await nav('Profile');await page.getByRole('heading',{name:'Your progress'}).waitFor();await nav('Learn');await page.getByRole('button',{name:'Placement',exact:true}).click();
 await nav('Home');await page.getByRole('button',{name:'Start training'}).click();await page.getByRole('button',{name:'Start training'}).click();await page.getByRole('button',{name:'Finish session'}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);console.log('PASS small-screen navigation, six game sessions, restaurant scenario, AI sign-in gate, phrase search, profile, placement, daily training and layout.');
}finally{await browser.close()}
