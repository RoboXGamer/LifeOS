import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const dir = 'test-results/product-polish/failures';
mkdirSync(dir, {recursive:true});
const browser = await chromium.launch({channel:'chrome'});
const context = await browser.newContext({viewport:{width:1440,height:900},recordVideo:{dir}});
const page = await context.newPage();
const local = url => ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
await page.route(url => !local(url), route => route.abort());
await page.routeWebSocket(url => !local(url), socket => socket.close());
let failures = 0;
await page.routeWebSocket(url => url.port === '3210', socket => {
  const server = socket.connectToServer();
  socket.onMessage(message => {
    const data = JSON.parse(message);
    if (data.type === 'Mutation' && JSON.stringify(data.args).includes('Fail capture')) {
      failures++;
      setTimeout(() => socket.send(JSON.stringify({type:'MutationResponse', requestId:data.requestId, success:false, result:'Synthetic failure', logLines:[]})), 450);
    } else server.send(message);
  });
  server.onMessage(message => socket.send(message));
});
page.setDefaultTimeout(20000);
try {
  await page.goto('http://localhost:5173/app');
  const input = page.getByLabel('Capture without organizing');
  await input.waitFor();
  for (const title of ['Fail capture one','Fail capture two']) { await input.fill(title); await input.press('Enter'); }
  await input.fill('Current draft');
  await page.locator('.failed-capture').nth(1).waitFor();
  assert.equal(await input.inputValue(), 'Current draft');
  assert.equal(failures, 2);
  assert.equal(await page.locator('.failed-capture').count(), 2);
  await page.reload();
  await page.locator('.failed-capture').nth(1).waitFor();
  assert.equal(await page.locator('.failed-capture').count(), 2);
  await page.screenshot({path:`${dir}/inbox.png`});
  console.log('Two simulated failed captures retained across reload');
} finally { await context.close(); await browser.close(); }
