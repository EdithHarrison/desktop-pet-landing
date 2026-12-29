// Adapted from the landing site's counter and announcement feed.
(() => {
    const live = location.origin === 'https://desktoppet.app';
    const form = document.querySelector('.newsletter form');
    if (form && live) document.querySelector('#signup').hidden = true;
    if (form && !live) form.onsubmit = event => {
        event.preventDefault();
        document.querySelector('#signup').textContent = 'Preview only. Your email was not sent.';
    };
    const worker = 'https://downloads.desktoppet.app';
    const downloadCounterApi = live ? worker : '';
    const countElement = document.querySelector('#download-count');
    const cacheKey = 'desktop-pet-download-count';
    const valid = value => Number.isSafeInteger(value) && value > 0;

    function display(value) {
        if (!valid(value)) return;
        countElement.textContent = value.toLocaleString('en-US');
        countElement.parentElement.hidden = false;
    }

    async function refreshCount() {
        let cached;
        try { cached = Number(localStorage.getItem(cacheKey)); } catch {}
        if (!countElement.textContent) display(cached);
        const remote = await readJson(live ? worker : '/review-count');
        if (valid(remote?.count)) {
            display(remote.count);
            try { localStorage.setItem(cacheKey, String(remote.count)); } catch {}
        } else if (!valid(cached)) {
            display((await readJson('/downloads.json'))?.count);
        }
    }

    function safeAnnouncementHref(href) {
        if (typeof href !== 'string') {
            return '';
        }

        const value = href.trim();
        if (value.startsWith('#') && !value.startsWith('#//') && !value.includes('\\')) {
            return value;
        }
        if (/^[a-z0-9][a-z0-9._-]*\.html(?:#[A-Za-z0-9_-]+)?$/i.test(value)) {
            return value;
        }
        if (value.startsWith('mailto:') && !/[\s]/.test(value)) {
            return value;
        }

        try {
            const url = new URL(value);
            if (url.protocol === 'https:') {
                return url.href;
            }
        } catch (error) {
            return '';
        }

        return '';
    }

    function addText(parent, tag, text, className) {
        if (typeof text !== 'string' || !text.trim()) {
            return;
        }
        const element = document.createElement(tag);
        if (className) {
            element.className = className;
        }
        element.textContent = text;
        parent.appendChild(element);
    }

    function renderAnnouncement(announcement) {
        const card = document.createElement('article');
        card.className = 'announcement-card';

        addText(card, 'p', announcement.published, 'announcement-date');
        addText(card, 'h3', announcement.title);

        const blocks = Array.isArray(announcement.blocks) ? announcement.blocks : [];
        blocks.forEach((block) => {
            if (!block || typeof block.type !== 'string') {
                return;
            }

            if (block.type === 'heading') {
                addText(card, 'h4', block.text);
                return;
            }

            if (block.type === 'paragraph') {
                addText(card, 'p', block.text);
                return;
            }

            if (block.type !== 'list' || !Array.isArray(block.items)) {
                return;
            }

            const list = document.createElement('ul');
            list.className = 'announcement-points';
            block.items.forEach((item) => {
                if (!item) {
                    return;
                }
                const point = document.createElement('li');
                addText(point, 'strong', item.title);
                addText(point, 'p', item.text);
                addText(point, 'p', item.note, 'announcement-note');
                if (point.childNodes.length) {
                    list.appendChild(point);
                }
            });
            if (list.childNodes.length) {
                card.appendChild(list);
            }
        });

        const actions = Array.isArray(announcement.actions) ? announcement.actions : [];
        const actionRow = document.createElement('div');
        actionRow.className = 'announcement-actions';
        actions.forEach((action, index) => {
            const href = safeAnnouncementHref(action && action.href);
            const label = action && typeof action.label === 'string' ? action.label.trim() : '';
            if (!href || !label) {
                return;
            }
            const link = document.createElement('a');
            link.className = index === 0 ? 'btn btn-primary' : 'btn btn-secondary';
            link.href = href.startsWith('index.html#') ? '/v2/' + href.slice(10) : href;
            if (href.startsWith('https://')) {
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
            }
            link.textContent = label;
            actionRow.appendChild(link);
        });
        if (actionRow.childNodes.length) {
            card.appendChild(actionRow);
        }

        return card;
    }

    function setAnnouncementStatus(message) {
        const status = document.getElementById('announcement-status');
        if (!status) {
            return;
        }
        status.hidden = !message;
        status.textContent = message || '';
    }

    function feedTime(data) {
        const time = Date.parse(data && data.updatedAt);
        return Number.isFinite(time) ? time : 0;
    }

    function renderFeed(list, data) {
        const announcements = Array.isArray(data && data.announcements) ? data.announcements : [];
        const cards = announcements
            .slice()
            .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))
            .map(renderAnnouncement)
            .filter((card) => card.querySelector('h3, p, h4'));
        if (!cards.length) {
            return false;
        }
        list.replaceChildren(...cards);
        setAnnouncementStatus('');
        return true;
    }

    async function readJson(url) {
        try {
            const response = await fetch(url, {cache:"no-store", signal:AbortSignal.timeout(6500)});
            if (!response.ok) {
                return null;
            }
            return await response.json();
        } catch (error) {
            return null;
        }
    }

    async function loadAnnouncement() {
        const list = document.getElementById('announcement-list');
        if (!list) {
            return;
        }

        let shownTime = feedTime({ updatedAt: list.dataset.updated });
        const alreadyVisible = Boolean(list.querySelector('.announcement-card'));
        if (!alreadyVisible) {
            const local = await readJson('/counter/announcements.json');
            if (local && renderFeed(list, local)) {
                shownTime = feedTime(local);
                if (local.updatedAt) {
                    list.dataset.updated = local.updatedAt;
                }
            }
        }

        const remote = downloadCounterApi
            ? await readJson(`${downloadCounterApi}/announcement`)
            : null;
        if (remote && feedTime(remote) > shownTime && renderFeed(list, remote)) {
            shownTime = feedTime(remote);
            if (remote.updatedAt) {
                list.dataset.updated = remote.updatedAt;
            }
        }

        if (!shownTime && !list.querySelector('.announcement-card')) {
            setAnnouncementStatus('The latest note could not be loaded.');
        }
    }

    function recordDownloadClick() {
        if (!downloadCounterApi) {
            return;
        }
        const url = `${downloadCounterApi}/hit`;
        if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(url)) {
            return;
        }
        fetch(url, { method: 'POST', mode: 'cors', keepalive: true });
    }

    document.querySelectorAll('a[href$=".zip"], a[href$=".dmg"], a[href$=".exe"]').forEach((link) => {
        link.addEventListener('click', recordDownloadClick);
    });

    loadAnnouncement();
    if (countElement) {
        refreshCount();
        setInterval(() => { if (!document.hidden) refreshCount(); }, 300000);
    }
})();
