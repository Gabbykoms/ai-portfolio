import {test,expect} from '@playwright/test';
import {writeFileSync} from 'node:fs';
// Live voice turn: nothing is mocked, so it is billed (transcription, answer, speech).
// Runs only with URL=https://deployed-site; OUT=path saves the turn and request list as evidence.
test.skip(!process.env.URL,'Live voice check runs only against a deployed URL.');
test('live voice turn: no Authorization header leaves the browser, provider never called',async({page})=>{
 const requests:{url:string,auth:string|undefined}[]=[];
 page.on('request',r=>requests.push({url:r.url(),auth:r.headers()['authorization']}));
 await page.goto('/');
 expect(await page.content()).not.toContain('sk-or');
 await page.waitForLoadState('networkidle');
 await page.getByLabel('Or choose audio').setInputFiles('voice/clips/clip-docker.wav');
 await page.getByRole('button',{name:'Send recording'}).click();
 const result=page.locator('.voice-result');
 await expect(result.or(page.locator('.voice').getByRole('alert'))).toBeVisible({timeout:120_000});
 await expect(page.locator('.voice').getByRole('alert')).toHaveCount(0);
 const [transcript,answer]=await result.locator('p').evaluateAll(ps=>ps.slice(0,2).map(p=>p.textContent??''));
 await expect(page.locator('audio')).toHaveJSProperty('readyState',4);
 const costs=await result.locator('details p').allTextContents();
 if(process.env.OUT)writeFileSync(process.env.OUT,JSON.stringify({url:process.env.URL,at:new Date().toISOString(),clip:'clip-docker.wav',transcript,answer,costs,requests:requests.map(r=>({url:r.url.slice(0,120),authorization:r.auth??null}))},null,2)+'\n');
 expect(transcript.trim().length).toBeGreaterThan(0);
 expect(answer.trim().length).toBeGreaterThan(20);
 expect(requests.every(r=>r.auth===undefined)).toBeTruthy();               // no Authorization header left the browser
 expect(requests.every(r=>!r.url.includes('openrouter'))).toBeTruthy();    // the browser never called the provider
 expect(requests.some(r=>new URL(r.url).pathname==='/api/voice')).toBeTruthy(); // it called our server
});
