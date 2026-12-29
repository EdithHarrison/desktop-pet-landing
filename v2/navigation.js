'use strict';
const nav = document.querySelector('#links');
const hamburger = document.querySelector('.nav-toggle');

document.querySelector('#current-year').textContent = new Date().getFullYear();

function menu(open) {
    nav.classList.toggle('active', open);
    hamburger.setAttribute('aria-expanded', String(open));
}
hamburger.onclick = () => menu(!nav.classList.contains('active'));
document.addEventListener('click', event => {
    if (!hamburger.contains(event.target)) menu(false);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('active')) {
        menu(false);
        hamburger.focus();
    }
});

