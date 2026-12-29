'use strict';

// The Phone is non-modal. Following a link or clicking away dismisses it.
const tabs = phone.querySelectorAll('[data-panel]');
const reaction = document.querySelector('#reaction');
const closePhone = document.querySelector('#close-chat');
const tryOliver = document.querySelector('#try');

function selectPanel(name) {
    for (const item of phone.querySelectorAll('.chat-controls')) item.hidden = name !== 'chat';
    for (const tab of tabs) {
        const selected = tab.dataset.panel === name;
        if (selected) {
            document.querySelector('#phone-title').textContent = name === 'store' ? 'Pet Store' : tab.textContent;
        }
        tab.setAttribute('aria-pressed', String(selected));
        document.getElementById('panel-' + tab.dataset.panel).hidden = !selected;
    }
}
for (const tab of tabs) tab.onclick = () => selectPanel(tab.dataset.panel);

for (const button of phone.querySelectorAll('[data-view]')) {
    button.onclick = () => {
        for (const sibling of button.parentElement.children) {
            sibling.setAttribute('aria-pressed', String(sibling === button));
            document.getElementById(sibling.dataset.view).hidden = sibling !== button;
        }
        button.focus({preventScroll:true});
    };
}
document.querySelector('#play-with').onclick = () => phone.querySelector('[data-view="animations"]').click();
const theme = document.querySelector('#theme');
theme.onclick = () => {
    const day = phone.classList.toggle('day');
    document.querySelector('#theme-name').textContent = day ? 'Day' : 'Night';
    theme.setAttribute('aria-label', day ? 'Switch to night' : 'Switch to day');
};

// Align the right edge to Oliver, keeping the close button within the viewport.
function positionPhone() {
    if (!phone.open) return;
    const rect = pet.getBoundingClientRect();
    const top = innerHeight <= 450 ? 10 : 82;
    phone.style.left = Math.max(10, Math.min(rect.right - phone.offsetWidth,
        document.documentElement.clientWidth - phone.offsetWidth - 14)) + 'px';
    phone.style.top = Math.max(top, Math.min(rect.top - phone.offsetHeight - 4,
        innerHeight - phone.offsetHeight - 14)) + 'px';
}
window.addEventListener('resize', positionPhone);

function openPhone() {
    showPet(true);
    selectPanel(deadline ? 'tools' : 'chat');
    phone.show();
    positionPhone();
    closePhone.focus({preventScroll:true});
    setState('idle');
    reaction.textContent = 'Hi! I’m Oliver.';
}
pet.onclick = openPhone;
tryOliver.onclick = openPhone;
closePhone.onclick = () => phone.close();
phone.addEventListener('close', () => setState('idle'));
document.addEventListener('pointerdown', event => {
    if (phone.open && !phone.contains(event.target) && !pet.contains(event.target)
        && !tryOliver.contains(event.target)) phone.close();
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && phone.open) phone.close();
});
for (const button of phone.querySelectorAll('[data-pet]')) {
    button.onclick = () => {
        setState(button.dataset.pet);
        reaction.textContent = {sleep:'Zzz…', lick:'Purr! Thanks for the pets.', idle:'Hi! I’m Oliver.'}[button.dataset.pet];
    };
}

// A deadline keeps the local timer accurate when the tab is backgrounded.
const start = document.querySelector('#timer-go');
const presets = phone.querySelectorAll('[data-seconds]');
const result = document.querySelector('#timer-result');
let duration = 10000, remaining = duration, deadline = 0, interval, messageTimeout;
function renderTimer() {
    const seconds = Math.ceil(remaining / 1000);
    const digits = n => String(n).padStart(2,'0');
    document.querySelector('#timer-digits').textContent = digits(Math.floor(seconds / 60)) + ':' + digits(seconds % 60);
    document.querySelector('#timer-progress').style.strokeDashoffset = 1 - remaining / duration;
    document.querySelector('#timer-caption').textContent = remaining ? 'Local timer' : 'Time’s up!';
    document.querySelector('#begin-focus').textContent = deadline || (remaining && remaining !== duration)
        ? 'Return to current timer' : 'Start 25 min · Write first draft';
    start.textContent = deadline ? 'Pause' : remaining && remaining < duration ? 'Resume' : 'Start';
    for (const button of presets) button.disabled = Boolean(deadline);
}

function tick() {
    remaining = Math.max(0, deadline - Date.now());
    if (!remaining) {
        clearInterval(interval);
        deadline = 0;
        result.textContent = 'Oliver’s timer • Time’s up!';
        messageTimeout = setTimeout(() => { result.textContent = ''; }, 5000);
    }
    renderTimer();
}
function resetTimer() {
    clearInterval(interval);
    clearTimeout(messageTimeout);
    result.textContent = '';
    deadline = 0;
    remaining = duration;
    renderTimer();
}
start.onclick = () => {
    if (deadline) {
        clearInterval(interval);
        tick();
        deadline = 0;
    } else {
        if (!remaining) resetTimer();
        deadline = Date.now() + remaining;
        interval = setInterval(tick, 200);
    }
    renderTimer();
};
document.querySelector('#timer-cancel').onclick = resetTimer;
for (const button of presets) {
    button.onclick = () => {
        duration = Number(button.dataset.seconds) * 1000;
        for (const preset of presets) preset.setAttribute('aria-pressed', String(preset === button));
        resetTimer();
    };
}
renderTimer();

phone.querySelector('a').onclick = () => phone.close();
document.querySelector('#demo').onclick = () => {
    openPhone();
    selectPanel('tools');
    phone.querySelector('[data-view="timer"]').click();
    if (!deadline && (!remaining || remaining === duration)) presets[0].click();
};
document.querySelector('#begin-focus').onclick = () => {
    phone.querySelector('[data-view="timer"]').click();
    if (deadline || (remaining && remaining !== duration)) return;
    duration = 1500000;
    for (const preset of presets) preset.setAttribute('aria-pressed','false');
    resetTimer();
    start.click();
};

for (const button of document.querySelectorAll('[data-shot]')) {
    button.onclick = () => {
        for (const item of document.querySelectorAll('[data-shot]')) {
            item.setAttribute('aria-pressed', String(item === button));
        }
        const shot = document.querySelector('#shot');
        if (matchMedia('(max-width: 755px)').matches) {
            shot.scrollIntoView({block: 'nearest'});
        }
        shot.src = button.dataset.shot + '.png';
        const screen = button.dataset.shot === 'store' ? 'Pet Store' : button.querySelector('strong').textContent;
        shot.alt = screen + ' in the V2 Phone';
    };
}
