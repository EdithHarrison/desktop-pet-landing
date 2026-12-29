// Run with Playwright and Chrome while review.py is serving the draft.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const root = 'http://127.0.0.1:8742/v2/';
const data = require('./catalog.json');
const errors = [];
let passed = 0;
async function check(name, fn) {
    await fn();
    console.log('PASS',name);
    passed++;
}
(async () => {
    const browser = await chromium.launch({channel:'chrome'});
    try {
        const p = await browser.newPage({hasTouch:true});
        p.setDefaultTimeout(3000);
        p.on('pageerror',e=>errors.push(e.message));
        await p.route('**/*',route=>{
            const url = route.request().url();
            if (url.startsWith('http://127.0.0.1:8742/')) return route.continue();
            errors.push(url);
            return route.abort();
        });
        const click = selector=>p.locator(selector).click();
        const text = selector=>p.locator(selector).textContent();
        await p.goto(root);
        await check('read-only live count',async()=>{
            const response=await p.request.get(root+'../review-count');
            assert(response.ok());
            const {count}=await response.json();
            assert(Number.isSafeInteger(count) && count>0);
            await p.waitForFunction(expected=>document.querySelector('#download-count').textContent===expected,count.toLocaleString('en-US'));
        });
        for (const [width,height] of [[320,568],[390,844],[740,360],[768,1024],[1024,600],[1280,800],[1440,900]]) {
            await check(width+'x'+height,async()=>{
                await p.setViewportSize({width,height});
                assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
                const floor=await p.locator('#oliver').boundingBox();
                assert.equal(floor.y+floor.height,height);
                assert.equal(floor.height,width<=755 ? 64 : width<=900 || height<=650 ? 70 : 92);
                if (width<=900) await click('.nav-toggle');
                await click('#links a[href="#pricing"]');
                assert(await p.evaluate(()=>document.querySelector('#pricing').getBoundingClientRect().top>=65 && document.querySelector('#pricing').getBoundingClientRect().top<100));
                await p.locator('#oliver').tap();
                for(const tab of ['chat','tools','pets','store','settings']){
                    await click('[data-panel='+tab+']');
                    assert(await p.evaluate(()=>{
                        const dialog = document.querySelector('dialog');
                        const panel = dialog.querySelector('.panel:not([hidden])');
                        const bounds = dialog.getBoundingClientRect();
                        return bounds.bottom<=innerHeight && bounds.right<=innerWidth &&
                            dialog.scrollWidth<=dialog.clientWidth && panel.scrollWidth<=panel.clientWidth &&
                            panel.getBoundingClientRect().bottom<=document.querySelector('#menu').getBoundingClientRect().top;
                    }),tab);
                }
                await p.keyboard.press('Escape');
            });
        }
        await check('floor, pause, hide and reduced motion',async()=>{
            await p.emulateMedia({reducedMotion:'reduce'});
            await click('#visibility');
            assert(!await p.isVisible('#oliver'));
            await click('#visibility');
            const pos = ()=>p.locator('#oliver').boundingBox();
            const before = await pos();
            await p.waitForTimeout(300);
            assert.deepEqual(await pos(),before);
            await p.emulateMedia({reducedMotion:'no-preference'});
            await p.waitForTimeout(150); await p.evaluate(()=>{ targetX=12; setState('walk'); });
            await p.waitForTimeout(400);
            assert((await pos()).x<before.x);
            assert.equal((await pos()).y,before.y);
            await click('#oliver');
            await click('[data-panel=settings]');
            await click('#still');
            await click('#close-chat');
            assert(await p.isChecked('#still'));
        });
        await check('keyboard, timer, cancel, focus, animations',async()=>{
            await p.focus('#try');
            await p.keyboard.press('Enter');
            await click('[data-panel=tools]');
            await click('#timer-go');
            await p.waitForTimeout(1200);
            await click('#timer-go');
            assert.equal(await text('#timer-go'),'Resume');
            await click('#timer-cancel');
            assert.equal(await text('#timer-digits'),'00:10');
            await click('[data-view=focus]');
            await click('#begin-focus');
            assert.equal(await text('#timer-digits'),'25:00');
            await click('#timer-cancel');
            await click('[data-panel=pets]');
            await click('#play-with');
            await click('[data-pet=sleep]');
            assert.equal(await text('#reaction'),'Zzz…');
            await click('#close-chat');
        });
        await check('Day welcome, sample replies, local timer and pet details',async()=>{
            await p.setViewportSize({width:320,height:568});
            await p.reload();
            assert.equal(await p.locator('.screen').getAttribute('src'),'chat.png');
            for (const name of ['timer','focus','reminders','store']) {
                await click('[data-shot='+name+']');
                await p.locator('#shot').evaluate(image=>image.decode());
                assert.equal(await p.locator('#shot').getAttribute('src'),name+'.png');
            }
            await click('#try');
            assert.equal(await text('#theme-name'),'Day');
            assert(await p.isDisabled('.composer input'));
            await click('#prompts button:nth-child(2)');
            assert.match(await text('#sample-chat .reply'),/Tools/);
            await click('#back-prompts');
            await click('[data-panel=tools]');
            await click('[data-step="60"]');
            assert.equal(await text('#timer-digits'),'01:10');
            await click('[data-seconds="10"]');
            await click('[data-panel=settings]');
            await click('#theme');
            assert.equal(await text('#theme-name'),'Night');
            await click('[data-panel=pets]');
            await click('#explore');
            for (const product of data.products) {
                const card = p.locator('#stock article').filter({hasText:product.name});
                assert.equal(await card.locator('img').getAttribute('src'),new URL(product.thumbnail_url).pathname);
                await card.locator('button').click();
                await card.locator('.studio img').evaluate(image=>image.decode());
                assert.equal(await card.locator('p').textContent(),product.description);
                await card.locator('button').click();
            }
            await click('#close-chat');
            await p.setViewportSize({width:1440,height:900});
            await p.reload();
            assert.equal(await text('#theme-name'),'Day');
        });
        await check('fixture changes, loading, cache, empty and offline',async()=>{
            let mode='changed';
            await p.route('**/catalog.json',async route=>{
                if(mode==='offline') return route.fulfill({status:503});
                await new Promise(r=>setTimeout(r,300));
                return route.fulfill({json:{products:mode==='empty'?[]:[{...data.products[0],name:'Test pup',price_cents:625}]}});
            });
            await p.reload({waitUntil:'domcontentloaded'});
            assert.match(await text('main .catalog-status'),/Loading/);
            await p.waitForSelector('#stock article',{state:'attached'});
            for(const id of ['#buddies','#stock']) assert.match(await text(id),/Test pup\$6.25/);
            mode='offline';
            await p.reload();
            await p.waitForSelector('#stock article',{state:'attached'});
            assert.match(await text('main .catalog-status'),/saved/);
            mode='empty';
            await p.reload();
            await p.waitForFunction(()=>document.querySelector('.catalog-status').textContent.includes('No premium'));
            assert.equal(await p.locator('#stock article').count(),0);
            await p.evaluate(()=>localStorage.clear());
            mode='offline';
            await p.reload();
            await p.waitForFunction(()=>document.querySelector('.catalog-status').textContent.includes('Reload'));
        });
        await check('mocked counter, announcement, cache and installer hit',async()=>{
            // Evaluate a copy in a sandbox with injected fetch and beacon. No external requests.
            const code=fs.readFileSync(__dirname+'/updates.js','utf8').replace("location.origin === 'https://desktoppet.app'","true");
            const result=await p.evaluate(async script=>{
                const hits=[];
                const fake = async url=>({ok:true,json:async()=>url.includes('downloads.json')
                    ? {api:'https://downloads.desktoppet.app',count:20687}
                    : url.endsWith('announcement')?{updatedAt:'2026-12-24',announcements:[{title:'Test news'}]}:{count:23456}});
                const doc=document.cloneNode(true);
                const run = new Function('fetch','navigator','document',script);
                const beacon={sendBeacon:url=>{hits.push(url);return true}};
                localStorage.clear();
                doc.querySelector('#download-count').textContent='';
                run(fake,beacon,doc);
                const count=()=>doc.querySelector('#download-count').textContent;
                const first=count();
                await new Promise(r=>setTimeout(r,30));
                const live=count();
                for(const a of doc.querySelectorAll('#download a')) {
                    a.onclick=e=>e.preventDefault();
                    a.click();
                }
                run(async()=>({ok:false}),beacon,doc);
                return [first,live,count(),hits,doc.querySelector('#announcement-list').textContent];
            },code);
            assert.deepEqual(result,['','23,456','23,456',Array(2).fill('https://downloads.desktoppet.app/hit'),'Test news']);
        });
        await check('missing and invalid count fallback, no local tracking', async()=>{
            await p.route('**/review-count',r=>r.fulfill({json:{count:0}}));
            await p.evaluate(()=>localStorage.clear());
            await p.reload();
            await p.waitForFunction(()=>document.querySelector('#download-count').textContent==='20,687');
            await p.evaluate(()=>{
                localStorage.setItem('desktop-pet-download-count','24111');
                for (const link of document.querySelectorAll('#download a')) {
                    link.onclick=e=>e.preventDefault();
                    link.click();
                }
            });
            await p.reload();
            assert.equal(await text('#download-count'),'24,111');
            await p.unroute('**/review-count');
            await p.unroute('**/catalog.json');
        });
        await check('shared navigation, policy pages, checkout and history',async()=>{
            const urls=['support','downloads','versions','news','privacy-policy','terms-of-service',
                'purchases','subscriptions','credits','license','checkout/cancel','checkout/success'];
            const internal=new Set();
            for(const name of urls){
                const response=await p.goto(root+'../'+name+'.html');
                assert(response.ok(),name);
                assert.equal(await p.locator('.brand img').count(),1);
                if(name.startsWith('checkout')){
                    assert.equal(await p.locator('script').count(),0);
                    assert.match(await text('main'),/Check purchase/);
                    assert.match(await p.locator('meta[http-equiv]').getAttribute('content'),/default-src 'none'/);
                }
                if(name==='versions'){
                    assert.equal(await p.locator('.version-item').count(),7);
                    assert.equal(await p.locator('.download-links a').count(),14);
                }
                if(name==='news') await p.waitForSelector('.announcement-card');
                for(const width of [320,390,768,901,1280]){
                    await p.setViewportSize({width,height:800});
                    assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),name+' '+width);
                }
                for (const link of await p.locator('a').evaluateAll(nodes=>nodes.map(a=>a.href))) {
                    if(link.startsWith(locationBase())) internal.add(link);
                }
            }
            function locationBase(){return new URL(root).origin+'/'}
            for(const url of internal){
                const response=await p.request.get(url);
                assert.equal(response.status(),200,url);
                const hash=new URL(url).hash;
                if(hash) assert((await response.text()).includes('id="'+hash.slice(1)+'"'),url);
            }
            await p.goto(root);
            await click('#links a[href="/support.html"]');
            assert.match(p.url(),/support.html$/);
            await click('.brand');
            await p.waitForSelector('#try');
        });
        assert.deepEqual(errors,[]);
        console.log(passed,'passed, 0 failed, 0 skipped');
    } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1});
