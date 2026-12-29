'use strict';

const pet = document.querySelector('#oliver');
const phone = document.querySelector('#bubble');
const toggle = document.querySelector('#visibility');
const still = document.querySelector('#still');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// Adapted from desktop-pet-chrome/js/pet.js createPet. Only the cat's
// PNG sequences are needed here. Coordinates refer to the visible cat,
// rather than the transparent padding around the 80 by 64 frames.
const frames = {};
for (const [name, count] of Object.entries({idle:8, walk:12, run:8, lick:15, sleep:8})) {
    frames[name] = Array.from({length:count}, (_, i) => {
        const image = new Image();
        image.src = '../assets/cat/' + name + '/' + name + String(i).padStart(3,'0') + '.png';
        return image.src;
    });
}
let x, targetX, size, maxX;
let frame = 0, frameClock = 0, behaviorClock = 0;
let state = 'idle', moving = false, facing = 'left';
const sprite = pet.querySelector('img');
const portrait = document.querySelector('#portrait');

function setState(next) {
    state = next;
    frame = frameClock = behaviorClock = 0;
    moving = next === 'walk' || next === 'run';
    paint();
}

function paint() {
    const src = frames[state][frame % frames[state].length];
    if (sprite.src !== src) sprite.src = src;
    if (phone.open && portrait.src !== src) portrait.src = src;
    sprite.style.transform = facing === 'right' ? 'scaleX(-1)' : '';
    pet.style.transform = 'translateX(' + Math.round(x) + 'px)';
    pet.dataset.state = state;
}

// A reserved floor below the scrollport keeps every control clear.
function layout() {
    size = pet.offsetWidth || 70;
    maxX = Math.max(4, toggle.getBoundingClientRect().left - size - 12);
    x = Math.min(x ?? maxX, maxX);
    targetX = Math.min(targetX ?? x, maxX);
    paint();
}
window.addEventListener('resize', layout);
document.fonts.ready.then(layout);

function pickBehavior() {
    const action = ['walk','run','lick'][Math.floor(Math.random() * 3)];
    if (action === 'lick') return setState(action);
    targetX = x > maxX / 2 ? Math.random() * maxX / 3 : maxX * (2 + Math.random()) / 3;
    facing = targetX >= x ? 'right' : 'left';
    setState(action);
}

function step(dt) {
    frameClock += dt;
    behaviorClock += dt;
    if (frameClock >= (state === 'run' ? 110 : 150)) {
        frameClock = 0;
        frame++;
    }
    if (moving) {
        const speed = state === 'run' ? 0.16 : 0.08;
        const distance = Math.abs(targetX - x);
        if (distance <= Math.max(8, dt * speed)) {
            x = targetX;

            return setState('idle');
        }
        x += (targetX - x) * dt * speed / distance;

    } else if (state === 'lick' && frame >= frames.lick.length) {
        return setState('idle');
    } else if (state === 'idle' && !phone.open && behaviorClock >= 5000) {
        return pickBehavior();
    }
    paint();
}

let previous = 0, animation;
function animate(now) {
    if (!pet.matches(':active, :focus-visible') || phone.open) {
        step(Math.min(60, now - previous));
    }
    previous = now;
    animation = requestAnimationFrame(animate);
}
function updateMotion() {
    cancelAnimationFrame(animation);
    still.disabled = reduced.matches;
    document.querySelector('#motion-note').textContent = reduced.matches ?
        'Reduced motion is on. Oliver will stay still.' : '';
    if (pet.hidden || document.hidden || reduced.matches || still.checked) return;
    previous = performance.now();
    animation = requestAnimationFrame(animate);
}
function showPet(visible) {
    if (!visible) phone.close();
    document.body.classList.toggle('hidden-pet', !visible);
    pet.hidden = !visible;
    toggle.textContent = visible ? 'Hide Oliver' : 'Show Oliver';
    if (visible) layout();
    updateMotion();
}
toggle.onclick = () => showPet(pet.hidden);
still.onchange = () => { setState('idle'); updateMotion(); };
reduced.addEventListener('change', () => { setState('idle'); updateMotion(); });
document.addEventListener('visibilitychange', updateMotion);
layout();
updateMotion();
