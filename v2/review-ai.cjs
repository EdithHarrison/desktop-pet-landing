// Run with Playwright and Chrome against the local review server only.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:8742';
(async () => {
    const browser = await chromium.launch({channel:'chrome'});
    try {
        const p = await browser.newPage();
        const blocked = [];
        await p.route('**/*', r => {
            const url = new URL(r.request().url());
            if (url.origin === base && r.request().method() === 'GET') return r.continue();
            blocked.push(url.pathname);
            return r.abort();
        });
        for (const route of ['/auth/success','/ai/success','/ai/cancel','/ai/account','/checkout/success.html','/checkout/cancel.html']) {
            const response = await p.goto(base + route);
            assert.equal(response.status(),200);
            assert.equal(p.url(),base + route);
            assert.equal(response.headers()['referrer-policy'],'no-referrer');
            assert.equal(response.headers()['content-security-policy'],
                "default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'");
            assert.equal(await p.locator('script,form,button,input').count(),0);
            assert(await p.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth)));
            const body = await p.locator('main').innerText();
            if (route === '/auth/success') {
                assert.match(body,/check your sign-in status/);
                assert.doesNotMatch(body,/Check purchase|Check subscription|sign-in successful/i);
                assert.equal(await p.locator('.brand img').getAttribute('src'),'/v2/paw-auth0.png');
                assert.equal(await p.locator('img[alt=Oliver]').count(),1);
            } else if (route.startsWith('/ai/')) {
                assert.match(body,/Check subscription/);
                assert.match(body,/AI settings/);
                assert.doesNotMatch(body,/Check purchase/);
            } else assert.match(body,/Check purchase/);
            for (const [width,height] of [[320,568],[390,844],[768,1024],[1280,800]]) {
                await p.setViewportSize({width,height});
                assert(await p.evaluate(()=>{
                    const card = document.querySelector('.announcement-card').getBoundingClientRect();
                    return document.body.scrollWidth <= innerWidth && card.left >= 0 &&
                        card.right <= innerWidth && card.top >= document.querySelector('.bar').getBoundingClientRect().bottom;
                }),route+' '+width);
            }
            console.log('PASS',route);
        }
        const links = new Set();
        const pages = ['v2/', 'support.html','downloads.html','versions.html','news.html',
            'privacy-policy.html','terms-of-service.html','purchases.html','subscriptions.html',
            'license.html','credits.html'];
        for (const path of pages.concat(['auth/success','ai/success','ai/account','ai/cancel',
                'checkout/cancel.html','checkout/success.html'])) {
            const response = await p.request.get(base+'/'+path);
            assert.equal(response.status(),200);
            const html = await response.text();
            assert.doesNotMatch(html,/patreon|ko-fi/i);
            for (const tag of ['nav','footer']) {
                const area = html.split('<'+tag)[1].split('</'+tag+'>')[0];
                assert.match(area,/support[.]html/);
                for (const [,href] of area.matchAll(/href="([^"]+)"/g)) {
                    const url = new URL(href,base+'/'+path);
                    if (url.origin === base) links.add(url.href);
                }
            }
        }
        for (const href of links) {
            const response = await p.request.get(href);
            assert.equal(response.status(),200,href);
            const hash = new URL(href).hash;
            if (hash) assert((await response.text()).includes('id="'+hash.slice(1)+'"'),href);
        }
        await p.setViewportSize({width:320,height:568});
        await p.goto(base+'/auth/success');
        await p.locator('#links a[href="/support.html"]').click();
        await p.locator('.nav-toggle').click();
        assert(await p.locator('#links').isVisible());
        await p.locator('footer a[href="/versions.html"]').click();
        assert.equal(p.url(),base+'/versions.html');
        console.log('PASS shared navigation across 17 pages and mobile links');
        assert.deepEqual(blocked,[]);
    } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
