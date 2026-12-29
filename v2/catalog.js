// Local snapshot of GET /v1/catalog. Both views use the same validated rows.
const source = 'catalog.json';
const cacheKey = 'desktop-pet-v2:' + source;
function products(payload) {
    const rows = payload.products;
    if (!Array.isArray(rows) || rows.length > 500) throw Error('Invalid catalog');
    const ids = new Set(['oliver']);
    return rows.map(({id,name,description,price_cents,currency,thumbnail_url}) => {
        const url = new URL(thumbnail_url);
        if (!/^[a-z0-9_-]+$/.test(id) || ids.has(id) ||
            typeof name !== 'string' || !name.trim() ||
            typeof description !== 'string' || !description.trim() ||
            currency !== 'USD' || !Number.isSafeInteger(price_cents) || price_cents < 0 ||
            url.origin !== 'http://127.0.0.1:8742' ||
            !url.pathname.startsWith('/thumbnails/' + id + '/') ||
            !/^\/thumbnails\/[a-z0-9_-]+\/[a-f0-9]{64}\.png$/.test(url.pathname)) {
            throw Error('Invalid public product');
        }
        ids.add(id);
        return {id,name,description,price_cents,currency,thumbnail_url};
    });
}
function renderProducts(rows, message) {
    for (const status of document.querySelectorAll('.catalog-status')) status.textContent = message;
    for (const product of rows) {
        for (const compact of [false,true]) {
            const item = document.createElement('article');
            if (compact) item.className = 'phone-card pet-card';
            const image = new Image();
            image.src = new URL(product.thumbnail_url).pathname;
            image.alt = product.name;
            const frame = document.createElement('div');
            frame.className = compact ? 'pet-photo' : 'photo';
            frame.append(image);
            const copy = document.createElement('div');
            const title = document.createElement('h3');
            title.textContent = product.name;
            const price = document.createElement('strong');
            price.textContent = '$' + (product.price_cents / 100).toFixed(2) + (compact ? '' : ' one-time');
            const description = document.createElement('p');
            description.textContent = product.description;
            copy.append(title,price,description);
            if (compact) {
                const summary = product.description.split(/(?<=\.) /, 1)[0];
                description.textContent = summary;
                const view = document.createElement('button');
                view.className = 'primary';
                view.textContent = 'View pet';
                view.setAttribute('aria-label', 'View ' + product.name);
                view.setAttribute('aria-expanded', 'false');
                view.onclick = () => {
                    const open = item.classList.toggle('expanded');
                    view.setAttribute('aria-expanded', String(open));
                    view.textContent = open ? 'Back to list' : 'View pet';
                    view.setAttribute('aria-label', open ? 'Back to list' : 'View ' + product.name);
                    description.textContent = open ? product.description : summary;
                    frame.classList.toggle('studio', open);
                    item.scrollIntoView({block:'nearest'});
                };
                copy.append(view);
            }
            item.append(frame,copy);
            document.querySelector(compact ? '#stock' : '#buddies').append(item);
        }
    }
}
async function loadCatalog() {
    let rows, notice = '';
    try {
        const response = await fetch(source,{cache:'no-store',signal:AbortSignal.timeout(6000)});
        if (!response.ok) throw Error('Unavailable');
        rows = products(await response.json());
        try { localStorage.setItem(cacheKey,JSON.stringify({products:rows})); } catch {}
    } catch {
        try {
            rows = products(JSON.parse(localStorage.getItem(cacheKey)));
            notice = 'Showing saved pets. Prices may have changed.';
        } catch {
            return renderProducts([], 'Couldn’t load premium pets. Reload to try again.');
        }
    }
    renderProducts(rows, notice || (rows.length ? '' : 'No premium pets available right now.'));
}
loadCatalog();
