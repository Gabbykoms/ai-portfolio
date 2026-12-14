import {test,expect} from '@playwright/test';
// Locally /api/chat is mocked. With URL set, this runs against the deployed site and makes one real, billed question.
const live=Boolean(process.env.URL);
test('page source carries no key and no model name',async({page})=>{
 const response=await page.goto('/');
 const html=await response!.text();
 expect(html).not.toMatch(/sk-or/i);
 expect(html).not.toMatch(/openai\/|gpt-5|minimax|mimo/i);
});
test('a question goes only to our own /api/chat, without credentials, and the answer appears',async({page})=>{
 const outbound:{url:string;auth?:string}[]=[];
 page.on('request',r=>outbound.push({url:r.url(),auth:r.headers()['authorization']}));
 if(!live) await page.route('**/api/chat',route=>route.fulfill({json:{answer:'Gabriel built Tick-to-trade, an individual C++20 project.'}}));
 await page.goto('/');
 await page.getByLabel('Your question').fill('What did Gabriel build in Tick-to-trade?');
 await page.getByRole('button',{name:/Ask Gabriel/}).click();
 await expect(page.locator('.answer')).toHaveText(/\S/,{timeout:40000});
 // The deployment's acceptance assertions.
 expect(outbound.some(r=>new URL(r.url).pathname==='/api/chat')).toBeTruthy();
 expect(outbound.filter(r=>/openrouter\.ai/i.test(r.url))).toEqual([]);
 expect(outbound.filter(r=>r.auth)).toEqual([]);
});
