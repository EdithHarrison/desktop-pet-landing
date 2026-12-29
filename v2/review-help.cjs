// Focused V2 support and showcase checks. No external requests.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = 'http://127.0.0.1:8742';
const features = [['Timer','timer'],['Focus','focus'],['Reminders','reminders'],['Adopt a Pet','store']];
const topics = ['macOS','Windows','launch','Reset position','Scale','Animations','Continue as guest',
    'Sign in','Reset password','Log out','Delete account','Timer','Focus','Reminders','Open notices',
    'Restore','Check purchase','Download','Update','Manage subscription','refund','API key','OpenAI',
    'Claude','Grok','microphone','wake word','weather','Volume','Font size','Time format','Timezone',
    'offline','Export settings','Uninstall, keep my data','Uninstall and delete my data','V1'];
(async()=>{
    const browser = await chromium.launch({channel:'chrome'});
    let failures=0;
    try {
        const p=await browser.newPage();
        await p.route('**/*',r=>{
            const url=new URL(r.request().url());
            if(url.pathname==='/review-count') return r.fulfill({json:{count:22000}});
            return url.origin===base ? r.continue() : r.abort();
        });
        for(const width of [320,390,768,1280]){
            await p.setViewportSize({width,height:800});
            for(const route of ['/v2/','/support.html']){
                try {
                    await p.goto(base+route);
                    const main=await p.locator('main').textContent();
                    if(route==='/v2/'){
                        const controls=p.locator('[data-shot]');
                        assert.deepEqual(await controls.locator('strong').allTextContents(),features.map(f=>f[0]));
                        for(const [i,[label,screen]] of features.entries()){
                            await controls.nth(i).click();
                            assert.equal(await p.locator('[data-shot][aria-pressed=true]').count(),1);
                            assert.equal(await controls.nth(i).getAttribute('aria-pressed'),'true');
                            assert.equal(await p.locator('#shot').getAttribute('src'),screen+'.png',label);
                            await p.locator('#shot').evaluate(img=>img.decode());
                            if (width<=390) assert(await p.evaluate(()=>{
                                const rect=document.querySelector('#shot').getBoundingClientRect();
                                return rect.bottom<=document.body.clientHeight+1 && rect.top>=document.querySelector('.bar').offsetHeight;
                            }),'Selected Phone screen is outside the mobile reading area');
                        }
                        await p.click('#demo');
                        assert(await p.isVisible('#timer-go'));
                        await p.keyboard.press('Escape');
                    } else {
                        assert.deepEqual(topics.filter(t=>!main.toLowerCase().includes(t.toLowerCase())),[]);
                        assert.equal(await p.locator('main a[href^="mailto:support@"]').count(),1);
                        assert.equal(await p.locator('main a[href^="https://docs.google.com/forms/"]').count(),1);
                        await p.locator('details').evaluateAll(nodes=>nodes.forEach(n=>n.open=true));
                        assert.doesNotMatch(main,/run anyway|open anyway|disable antivirus/i);
                    }
                    assert.doesNotMatch(main,/to-dos?\b/i);
                    assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
                    console.log('PASS',route,width);
                } catch(e) { if(width===320) console.error(e.message); failures++; }
            }
        }
    } finally { await browser.close(); }
    if(failures) throw Error(failures+' checks failed');
})().catch(e=>{console.error(e.message);process.exitCode=1});
