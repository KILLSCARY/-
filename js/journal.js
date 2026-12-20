import { CALC_TIERS, openBookingSheet, openDetailsSheet } from "./pmb-offer.js";

const COVER = `<main id="journal-page" aria-label="Чей миллион? Интерактивный комикс">
<div class="art"><img id="journal-scene" alt="Наташа протягивает Спиди телефон с графиком золота" src="img/comic/fs_1_natasha.jpg">
<svg class="ink-light" viewBox="0 0 720 1280" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <g class="locator" transform="translate(405 616)">
        <circle r="74"/><path d="M-91 0h32m118 0h32M0-91v32M0 59v32"/>
        <path class="sweep" d="M0 0V-72A72 72 0 0 1 57 -44Z"/>
    </g>
    <g class="storm">
        <path class="lightning" pathLength="1" d="M91 46l9 54 57 43-14 3 35 46-5-21 32 68M623 24l-23 74-39 24-19 60 11-2-42 60"/>
        <path class="shield-rim" pathLength="1" d="M71 413C121 127 576 111 647 375"/>
        <path class="impact" d="M205 199l4 34 31-8-27 17 13 27-21-19-20 23 10-29-24-11 28 1Z"/>
    </g>
</svg></div>
<div class="dots"></div><div id="journal-art-note" role="status" hidden></div>
<header><button id="journal-prev" aria-label="Назад" hidden><svg viewBox="0 0 30 24"><path d="M25 12H4M14 2 4 12l10 10"/></svg></button>
<div class="issue"><span id="journal-pg">01</span><span class="slash">/</span>12</div>
<div class="steps" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
<button id="journal-skip">К чеку <svg viewBox="0 0 22 20"><path d="m3 4 6 6-6 6m8-12 6 6-6 6"/></svg></button>
<button type="button" id="journal-book-top" hidden>Бронь</button>
<button type="button" id="journal-menu">В меню</button>
</header>
<h1 class="cover"><span>Лёгкие</span><strong>деньги?</strong></h1>
<div class="stop" aria-hidden="true"><svg viewBox="0 0 185 144"><path stroke="#090d14" stroke-width="5" fill="#ffcc43" d="m41 22 29 18 2-31 22 25 27-26-5 33 46-13-25 30 42 6-39 17 26 23-45-6 12 35-33-23-14 29-8-28-45 18 15-29-43 5 29-21L6 62l39 1-27-33 37 15Z"/></svg><strong>Стоп!</strong></div>
<div class="bottom">
<section class="balloon">
<svg class="bubble" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 355 122" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke="#080f18" stroke-width="3.3" fill="#fff9e9" d="M24 24Q49 20 85 21Q73 8 71 1Q88 14 112 20C191 16 293 18 330 24Q351 27 352 49L350 87Q349 112 321 115C243 121 97 120 31 116Q3 114 3 93L4 53Q4 29 24 24Z"/></svg>
<span class="who" id="journal-who">Наташа</span>
<p id="journal-speech" aria-live="polite">На золоте у меня сегодня <mark>+184 000 ₽!</mark> Спиди, куда дальше пойдёт цена?</p></section>
<section class="market">
<div class="quote">
<div class="symbol"><small>Золото <i></i> 1 г</small><span id="journal-price">8 000 ₽</span></div>
<svg class="chart" viewBox="0 0 170 62" preserveAspectRatio="none" aria-label="График цены за грамм">
<defs><linearGradient id="journal-tint" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#3affcc" stop-opacity=".48"/><stop offset="1" stop-color="#31ffcc" stop-opacity="0"/></linearGradient></defs>
<path d="M0 50 16 38 27 44 43 23 55 27 66 8 74 28 88 23 103 41 117 29 128 30 128 63H0Z" fill="url(#journal-tint)"/>
<path d="M0 50 16 38 27 44 43 23 55 27 66 8 74 28 88 23 103 41 117 29 128 30" stroke="#54f3cf" stroke-width="2.9" fill="none" stroke-linejoin="round"/>
<path d="M128 30 164 30" stroke="#c3fcf4" stroke-width="1.5" stroke-dasharray="3 4" id="journal-dotted"/>
<circle cx="128" cy="30" r="4" fill="#fff"/><path id="journal-delta" d="M128 30 137 41 146 36 165 56" stroke="#ff715f" stroke-width="3.5" fill="none"/>
</svg><b class="mystery">?</b></div>
<div class="actions">
<button class="up" data-bet="up"><svg viewBox="0 0 34 31"><path d="m3 25 10-10 6 6L31 5M19 5h12v12"/></svg>Вверх</button>
<button class="down" data-bet="down"><svg viewBox="0 0 34 31"><path d="m3 6 10 10 6-6 12 16M19 26h12V14"/></svg>Вниз</button>
<button class="next" id="journal-check">Проверить чек <svg viewBox="0 0 30 24"><path d="M4 12h21M16 3l9 9-9 9"/></svg></button>
</div></section>
<section class="slipscene" hidden>
<div class="paper">
<div class="paperhead"><span>Сделки Наташи</span><div class="barcode"></div></div>
<div class="first row"><span>Сделка 1</span><b>+184 000 ₽</b></div>
<div class="secret"><div class="row"><span>Сделка 2</span><b>−211 000 ₽</b></div><div class="row total"><span>Итог дня</span><b>−27 000 ₽</b></div>
<button id="journal-foil" aria-label="Стереть фольгу и увидеть результат"><span><svg viewBox="0 0 32 28"><path d="m3 14 6-6M3 14l6 6M3 14h26m-6-6 6 6-6 6"/></svg>Сотри пальцем</span></button></div><div class="tear" aria-hidden="true"><i></i></div>
</div>
<button id="journal-again" class="again" disabled>Что за листок? <svg viewBox="0 0 30 24"><path d="M4 12h21M16 3l9 9-9 9"/></svg></button>
</section>
</div>
<div id="journal-comicFX" aria-hidden="true"></div>
<div id="journal-episode" class="bottom" hidden>
<section class="balloon" id="journal-talk">
<svg class="bubble" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 355 122" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke="#080f18" stroke-width="3.3" fill="#fff9e9" d="M24 24Q49 20 85 21Q73 8 71 1Q88 14 112 20C191 16 293 18 330 24Q351 27 352 49L350 87Q349 112 321 115C243 121 97 120 31 116Q3 114 3 93L4 53Q4 29 24 24Z"/></svg>
<span class="who" id="journal-speaker"></span><p id="journal-say" role="status" aria-live="polite"></p></section>
<section id="journal-play"></section></div><p id="journal-status" class="journal-status" role="status" hidden></p>
</main>`;

const ART = {
    1: ["img/comic/fs_1_natasha.jpg", "Наташа протягивает Спиди телефон с графиком золота"],
    2: ["img/comic/fs_2_pavel_entry.jpg", "Павел указывает на выпавший чек Наташи"],
    7: ["img/comic/fs_7_night_chaos.jpg", "Никита за компьютером ночью"],
    8: ["img/comic/fs_8_scanner_screen.jpg", "Павел и Спиди проверяют цены на сканере"],
    9: ["img/comic/fs_9_prop_vault.jpg", "Павел открывает сейф. У Спиди в руке небольшой кейс"],
    10: ["img/comic/fs_10_swap_shield.jpg", "Светящийся щит защищает героев от молний"],
    11: ["img/comic/fs_11_natasha_busted.jpg", "Наташа уходит, ветер разносит её бумаги"],
    12: ["img/comic/fs_12_team_launch.jpg", "Спиди на старте набережной Москва-Сити"],
    19: ["img/comic/fs_19_growth_calc.jpg", "Павел и Спиди разбирают траекторию роста капитала над Москва-Сити"],
    20: ["img/comic/fs_20_bonuses_gift.jpg", "Павел передаёт Спиди набор бонусов потока"],
    21: ["img/comic/fs_21_booking_ticket.jpg", "Павел протягивает билет на поток «Покоритель Московской Биржи»"],
    22: ["img/comic/fs_22_guarantee_handshake.jpg", "Павел и Спиди жмут руки над щитом 100% гарантии"],
};

const TRADE_FIRST = [1, 2, 11, 7, 8, 10, 9, 19, 20, 22, 21, 12];
const VAULT_FIRST = [1, 2, 11, 7, 9, 8, 10, 19, 20, 22, 21, 12];
const LAST_INDEX = TRADE_FIRST.length - 1;
const arrow = '<svg aria-hidden="true" viewBox="0 0 30 24"><path d="M4 12h21M16 3l9 9-9 9"/></svg>';
const chevron = '<svg aria-hidden="true" viewBox="0 0 30 24"><path d="M9 3l10 9-10 9"/></svg>';
const zap = '<svg aria-hidden="true" viewBox="0 0 30 34" fill="currentColor"><path d="M20 1 3 19h11l-3 14 16-20H16Z"/></svg>';
const tick = '<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="3" d="m3 12 6 6L21 5"/></svg>';

function button(text) {
    return `<button type="button" class="big primary" id="journal-forward"><span>${text}</span>${arrow}</button>`;
}

function draft(text, editable = false) {
    const action = editable ? ' id="journal-edit" role="button" tabindex="0" aria-label="Исправить сообщение маме"' : '';
    return `<div class="message"><div class="from"><i>М</i><b>Мама</b><em>Черновик</em></div><div class="draft"${action}><span>Мам, <strong>${text}</strong></span></div></div>`;
}

export function showJournal({ onRun, onMenu, onAnketa }) {
    const root = document.createElement('div');
    const listeners = new AbortController();
    const on = (name, handler) => root.addEventListener(name, handler, { signal: listeners.signal });
    root.id = 'journal';
    root.tabIndex = -1;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Чей миллион? Интерактивный комикс');
    root.innerHTML = COVER;
    const previousFocus = document.activeElement;
    document.body.append(root);
    const $ = selector => root.querySelector(selector);
    const get = name => $('#journal-' + name);
    const page = get('page'), play = get('play'), talk = get('talk'), fx = get('comicFX');
    const basePanel = $('.bottom'), episode = get('episode'), foil = get('foil');
    const bubble = $('.bubble path'), first = bubble.getAttribute('d');
    const pavel = first.replace('85 21Q73 8 71 1Q88 14 112 20', '135 21Q154 9 166 1Q162 14 161 20');
    const initialSpeech = get('speech').innerHTML;
    const image = get('scene');
    const steps = [...root.querySelectorAll('.steps i')];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let order = TRADE_FIRST, index = 0, vote = '', revealed = false;
    let quotes = new Set(), paid = false, vaultOpen = false, ending = 'letter', calcTier = '100k';
    const rejected = new Set();
    let found = false, revision = 0, pendingHint, outroTimer, finishOutro;
    let outro = Promise.resolve();
    const barPos = Math.floor(Math.random() * 10);
    let destroyed = false, requestedRun = false, requestedMenu = false, suppressClick = false;
    const prepared = new Set();

    function prepare(id) {
        if (!id || prepared.has(id)) return;
        prepared.add(id);
        const preload = new Image();
        preload.decoding = 'async';
        preload.src = ART[id][0];
    }
    // Один исходящий кадр поверх нового. Кнопки остаются живыми даже при быстрых переходах.
    function turnPage(backwards) {
        $('.page-turn')?.remove();
        if (reduced.matches || !image.complete || !image.naturalWidth) return;
        const old = image.cloneNode();
        old.removeAttribute('id');
        old.className = 'page-turn';
        old.alt = '';
        old.style.objectPosition = getComputedStyle(image).objectPosition;
        old.style.height = getComputedStyle(image).height;
        old.style.setProperty('--dir', backwards ? 1 : -1);
        old.addEventListener('animationend', () => old.remove(), { once: true });
        old.addEventListener('animationcancel', () => old.remove(), { once: true });
        image.after(old);
    }
    function motion(node, frames, duration = 220, delay = 0) {
        if (!node || reduced.matches) return;
        return node.animate(frames, { duration, delay, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' });
    }
    function entrance(node, delay = 0) {
        motion(node, [{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], 235, delay);
    }
    function burst(anchor) {
        if (reduced.matches) return;
        const box = anchor.getBoundingClientRect(), parent = fx.getBoundingClientRect();
        const x = box.left + box.width / 2 - parent.left, y = box.top + box.height / 2 - parent.top;
        for (let i = 0; i < 8; i++) {
            const bit = document.createElement('i');
            bit.className = 'ink-fleck';
            bit.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.round(Math.cos(i * 2.4) * 55)}px;--dy:${Math.round(Math.sin(i * 2.4) * 44 - 14)}px;--spin:${i * 91}deg`;
            fx.append(bit);
            bit.addEventListener('animationend', () => bit.remove(), { once: true });
            bit.addEventListener('animationcancel', () => bit.remove(), { once: true });
        }
    }
    function label(text, cls) { fx.innerHTML = `<div class="word ${cls}">${text}</div>`; }
    function speak(person, text, side = 'left', tone = '') {
        talk.className = `balloon ${side} ${tone}`;
        get('speaker').textContent = person;
        get('say').innerHTML = '<span>' + text + '</span>';
        talk.querySelector('path').setAttribute('d', side === 'middle' ? pavel : first);
    }
    function feedback(text) {
        get('say').innerHTML = '<span>' + text + '</span>';
        motion(talk, [{translate:'0'}, {translate:'-5px'}, {translate:'4px'}, {translate:'0'}]);
    }
    function focusPage() { root.focus({ preventScroll: true }); }

    function draw() {
        const id = order[index], extra = index > 1;
        const [src, alt] = ART[id];
        page.className = extra ? 'extra' : index === 1 ? 'second' : '';
        page.dataset.art = id;
        image.src = src;
        image.alt = alt;
        fx.replaceChildren();
        play.replaceChildren();
        play.className = '';
        fx.hidden = episode.hidden = !extra;
        basePanel.hidden = extra;
        get('prev').hidden = index === 0;
        get('skip').hidden = index !== 0;
        get('book-top').hidden = index === 0;
        get('pg').textContent = String(index + 1).padStart(2, '0');
        steps.forEach((s, i) => s.className = i === index ? 'active' : i < index ? 'finished' : '');
        page.scrollTop = 0;
        if (!extra) {
            $('.market').hidden = index !== 0;
            $('.slipscene').hidden = index !== 1;
            bubble.setAttribute('d', index === 1 ? pavel : first);
            if (index === 0) forecast();
            else receipt();
        } else {
            ({ 11: papers, 7: night, 8: scanner, 10: shield, 9: vault, 19: growthCalc, 20: bonuses, 22: guarantee, 21: booking, 12: lastPage })[id]();
            entrance(talk, 45);
            entrance(play, 100);
        }
        prepare(order[index + 1]);
        if (id === 7) prepare(9);
    }
    // Держим текущую иллюстрацию и реплику вместе до готовности следующей.
    // Поздний ответ после «Назад» или выхода не может вернуть старый кадр.
    function cancelPage() {
        revision++;
        clearTimeout(pendingHint);
        page.removeAttribute('aria-busy');
        get('art-note').hidden = true;
        get('prev').hidden = index === 0;
        get('skip').hidden = index !== 0;
        get('book-top').hidden = index === 0;
    }
    async function go(next) {
        if (next < 0 || next >= order.length || requestedRun || requestedMenu) return;
        cancelDrag();
        cancelPage();
        const ticket = revision;
        const drawing = new Image();
        drawing.src = ART[order[next]][0];
        page.setAttribute('aria-busy', 'true');
        const note = get('art-note');
        pendingHint = setTimeout(() => {
            get('prev').hidden = false;
            get('skip').hidden = true;
            note.textContent = 'Загружаем рисунок…';
            note.hidden = false;
        }, 420);
        try {
            await drawing.decode();
        } catch (error) {
            if (ticket !== revision) return;
            cancelPage();
            console.error('Не удалось открыть рисунок комикса', error);
            note.innerHTML = 'Рисунок не загрузился. <button type="button">Повторить</button>';
            note.querySelector('button').onclick = () => go(next);
            note.hidden = false;
            return;
        }
        if (ticket !== revision) return;
        cancelPage();
        turnPage(next < index);
        index = next;
        draw();
        focusPage();
    }
    function back() {
        if (page.hasAttribute('aria-busy')) {
            cancelPage();
            return;
        }
        if (index === LAST_INDEX && ending !== 'letter') {
            ending = ending === 'road' ? 'fixed' : 'letter';
            lastPage();
            focusPage();
        } else go(index - 1);
    }
    function forecast() {
        page.classList.toggle('voted', !!vote);
        get('price').textContent = vote ? '7 920 ₽' : '8 000 ₽';
        get('who').textContent = vote ? 'Спиди' : 'Наташа';
        const reply = vote === 'up' ? 'Я ставил на рост, а цена упала на <mark>80 ₽.</mark>' : 'Угадал! Цена упала на <mark>80 ₽.</mark>';
        get('speech').innerHTML = '<span>' + (vote ? reply + ' Наташ, покажешь весь чек?' : initialSpeech) + '</span>';
    }
    function receipt() {
        get('who').textContent = 'Павел';
        get('speech').innerHTML = '<span>' + (revealed
            ? 'Вторая сделка съела всю прибыль. За день у Наташи <mark>минус 27 000 ₽.</mark>'
            : 'На фото видна только первая сделка. Сотри полоску и проверь <mark>итог дня.</mark>') + '</span>';
        foil.hidden = revealed;
        foil.style.removeProperty('clip-path');
        get('again').disabled = !revealed;
        page.classList.toggle('open', revealed);
    }
    function papers() {
        label('Фью-у-ух!', 'wind');
        speak('Спиди', found
            ? 'На выписке имя <mark>Никиты.</mark> Спрошу, откуда у него миллион.'
            : 'Из папки Наташи выпала чужая выписка! Лови лист <mark>на миллион.</mark>');
        const slips = [['+184 000', 'Наташа'], ['1 000 000', 'Никита'], ['−211 000', 'Наташа']];
        play.innerHTML = '<div class="flyers' + (found ? ' found' : '') + '">' + slips.map(([n, who], i) =>
            `<button type="button" class="leaf leaf${i}${rejected.has(String(i)) ? ' spent' : ''}" data-check="${i}" ${found || rejected.has(String(i)) ? 'disabled' : ''}><small>${who}</small><b>${n} ₽</b><i></i></button>`
        ).join('') + '</div>' + (found ? button('К Никите') : '');
    }
    function night() {
        label('03:00', 'clock');
        speak('Никита', 'Я дал Наташе выписку. А маме чуть не отправил вот это… <mark>Проверим?</mark>', 'middle', 'red');
        play.innerHTML = draft('я заработал миллион!') + '<div class="twins"><button type="button" class="big sea" id="journal-trade">Итог сделки</button><button type="button" class="big primary" id="journal-vault">Чьи деньги?</button></div>';
    }
    function selectRoute(route) {
        if (order !== route) {
            quotes.clear();
            paid = vaultOpen = false;
            ending = 'letter';
        }
        order = route;
        go(index + 1);
    }
    // В выписке две встречные сделки по одному грамму. Цена закрытия общая.
    function scanner() {
        const legs = [['Мосбиржа', 'Купил', '8 000', 'Продал', 100], ['Forex', 'Продал', '8 320', 'Купил', 220]];
        const offers = legs.map(([venue, side, price, close, gain], i) =>
            `<button type="button" class="offer" aria-pressed="false" data-side="${i}">
                <small>${venue}</small><span>${side} за ${price} ₽</span>
                <span class="settle">${close} за 8 100 ₽</span>
                <b><span class="ask">Открыть</span><span class="gain">+${gain} ₽</span></b>${tick}</button>`
        ).join('');
        play.innerHTML = '<div class="radar"><div class="radarhead"><span><i></i> Учебная сделка</span><small>Золото · 1 г</small></div><div class="offers">' + offers + '</div></div><div class="scan-result"></div>';
        updateScanner();
    }
    function updateScanner() {
        const both = quotes.size === 2;
        for (const card of play.querySelectorAll('.offer')) {
            card.setAttribute('aria-pressed', String(quotes.has(card.dataset.side)));
        }
        if (both) speak('Спиди', 'Цены сравнялись. В сумме <mark>100 + 220 = 320 ₽.</mark> Сколько останется после комиссии?', 'right');
        else if (quotes.has('0')) speak('Павел', 'Купил дешевле, продал дороже. Здесь <mark>+100 ₽.</mark> А на Forex?');
        else if (quotes.has('1')) speak('Павел', 'Сначала продал, потом выкупил дешевле. Здесь <mark>+220 ₽.</mark> А на Мосбирже?');
        else speak('Павел', 'Никита купил грамм золота и одновременно продал грамм на Forex. Открой <mark>оба чека.</mark>');
        $('.scan-result').innerHTML = both ? button('Вычесть расходы') : '<div class="readout">' + (quotes.size ? 'Открой второй чек' : 'Коснись каждого чека') + '</div>';
    }
    function shield() {
        label('Бах!', 'bolt');
        if (paid) {
            speak('Спиди', 'После комиссии сделка принесла <mark>280 ₽.</mark> ' +
                (order === VAULT_FIRST ? 'Сколько это даст за год?' : 'А чей тогда миллион?'), 'right');
        } else {
            speak('Павел', 'За ночь ничего не списали. Смахни <mark>комиссию</mark> и посмотри, сколько осталось.');
        }
        play.innerHTML = `<div class="cost">
            <div><span>${paid ? '320 ₽ − 40 ₽' : 'До расходов'}</span><b>${paid ? '+280 ₽' : '+320 ₽'}</b></div>
            <div><span>Перенос на ночь</span><b>0 ₽</b></div></div>` +
            (paid ? button(order === VAULT_FIRST ? 'Посчитать рост капитала' : 'Заглянуть в сейф') :
                `<button type="button" class="charge" id="journal-fee">${zap}<span>Комиссия</span><b>−40 ₽</b>${arrow}</button>`);
    }
    function vault() {
        if (vaultOpen) speak('Спиди', 'На счёте <mark>100 000 ₽</mark> Никиты и 900 000 ₽ фирмы. ' +
            (order === VAULT_FIRST ? 'А что принесла сделка?' : 'Сколько это даст за год?'), 'right');
        else speak('Павел', 'Миллион был на счёте <mark>до сделки.</mark> Найди слиток Никиты с буквой «Н».');
        const shelf = vaultOpen ? '<span>Никита · 100 000 ₽</span><span>Фирма · 900 000 ₽</span>' : '<span>1 слиток = 100 000 ₽</span><b>× 10</b>';
        const bars = Array.from({ length: 10 }, (_, i) => {
            const letter = i === barPos ? 'Н' : 'Ф';
            return `<button type="button" class="ingot ${vaultOpen ? i === barPos ? 'mine' : 'faded' : ''}" data-i="${i}" aria-label="Слиток ${letter}" ${vaultOpen ? 'disabled' : ''}><i>${letter}</i></button>`;
        }).join('');
        play.innerHTML = `<div class="safe"><div class="vault-head">${shelf}</div><div class="bars">${bars}</div></div>` +
            (vaultOpen ? button(order === VAULT_FIRST ? 'Проверить сделку' : 'Посчитать рост капитала') : '<div class="readout">Н — Никита　·　Ф — фирма</div>');
    }
    function growthCalc() {
        const tier = CALC_TIERS.find(t => t.id === calcTier) || CALC_TIERS[1];
        speak('Павел', 'Сделки идут каждый день без угадайки. Выбери старт и глянь <mark>расчёт +20%/мес.</mark>');
        const chips = CALC_TIERS.map(t =>
            `<button type="button" class="tier" data-tier="${t.id}" aria-pressed="${String(t.id === tier.id)}">${t.label}</button>`
        ).join('');
        play.innerHTML = `<div class="funnel-box calc-box">
            <div class="calc-tiers" role="group" aria-label="Стартовый капитал">${chips}</div>
            <div class="calc-grid">
                <div><span>В месяц</span><b>${tier.month}</b></div>
                <div><span>За 1 год</span><b>${tier.year1}</b></div>
                <div><span>За 2 года</span><b>${tier.year2}</b></div>
            </div>
            <p class="funnel-note">Модель с реинвестом · до расходов и налогов</p>
        </div>` + button('Бонусы потока');
    }
    function bonuses() {
        speak('Павел', 'На поток всего <mark>900 мест.</mark> Чем раньше займёшь очередь — тем жирнее бонусы.');
        play.innerHTML = `<div class="funnel-box bonus-box">
            <div class="bonus-row"><b>1–100 место</b><span>D3, ежовик, анирацетам и любая книга Павла</span></div>
            <div class="bonus-row"><b>101–300 место</b><span>Витамин D3, ежовик и курс в подарок к тарифу</span></div>
        </div>
        <div class="twins">
            <button type="button" class="big ghost" id="journal-details">Подробнее</button>
            <button type="button" class="big primary" id="journal-forward"><span>Гарантия</span>${arrow}</button>
        </div>`;
    }
    function guarantee() {
        speak('Павел', 'Делаешь по инструкции, повторяешь за нами — а плюса нет? <mark>Вернём 100% оплаты.</mark>', 'middle');
        play.innerHTML = `<div class="funnel-box guar-box">
            <div class="guar-item"><b>7 модулей · 3 месяца</b><span>Практика с командой · первые сделки на 7–10 день</span></div>
            <div class="guar-item"><b>Бронь 9 900 ₽</b><span>Идёт в счёт курса · возвратная даже после созвона</span></div>
        </div>` + button('Занять место');
    }
    function booking() {
        speak('Спиди', 'Никакой угадайки — только система, софт и связи НСС. <mark>Забираем место?</mark>', 'right');
        play.innerHTML = `<div class="offer-stack">
            <button type="button" class="big sea" id="journal-book"><span>Внести бронь · 9 900 ₽</span>${arrow}</button>
            <div class="offer-row">
                <button type="button" class="offer-sub" id="journal-details">Подробнее</button>
                <button type="button" class="offer-sub" id="journal-anketa">Анкета · +2 500 NSS</button>
            </div>
            <button type="button" class="offer-next" id="journal-forward"><span>Исправить черновик Никиты и бежать</span>${arrow}</button>
        </div>`;
    }
    function lastPage() {
        cancelDrag();
        page.classList.toggle('at-start', ending === 'road');
        if (ending === 'letter') {
            speak('Спиди', 'Миллион уже лежал на счёте. Смахни <mark>ошибку</mark> в сообщении Никиты.', 'right');
            play.innerHTML = draft('я заработал миллион!', true) + '<div class="readout swipeCue">←　Проведи по сообщению　→</div>';
        } else if (ending === 'fixed') {
            speak('Спиди', 'Успели! А то мама Никиты уже выбирала бы дачу. Теперь <mark>на старт!</mark>', 'right');
            play.innerHTML = draft('сделка принесла 280 ₽!') + button('Как бежать?');
            $('.message').classList.add('corrected');
        } else {
            speak('Павел', 'Первая цель — <mark>500 м.</mark> Спиди бежит сам. Смахни вправо, чтобы сменить полосу.');
            play.innerHTML = '<div class="road" tabindex="0" role="button" aria-label="Смахни вправо, чтобы начать забег"><div class="goRight">' + chevron + chevron + '</div><div id="journal-token"><img draggable="false" alt="Спиди" src="img/heroes/speedy.webp"></div></div><div class="readout roadCue">Смахни вправо и беги　⟶</div>';
        }
    }
    function menu() {
        if (requestedMenu || destroyed) return;
        requestedMenu = true;
        cancelDrag();
        cancelPage();
        onMenu();
    }
    function anketa() {
        if (requestedRun || requestedMenu || destroyed) return;
        requestedMenu = true;
        cancelDrag();
        cancelPage();
        (onAnketa || onMenu)();
    }
    function run() {
        if (requestedRun || requestedMenu || destroyed || ending !== 'road') return;
        requestedRun = true;
        const road = $('.road');
        road.classList.add('won');
        road.setAttribute('aria-disabled', 'true');
        road.tabIndex = -1;
        get('token').style.removeProperty('--steer');
        label('Вперёд!', 'run');
        $('.roadCue').textContent = 'Первая цель — 500 м';
        page.classList.add('launching');
        // Вызываем onRun в самом жесте, чтобы iOS разрешил звук. Движок ждёт только короткий выезд.
        if (!reduced.matches) outro = new Promise(resolve => {
            finishOutro = resolve;
            outroTimer = setTimeout(resolve, 270);
        });
        onRun();
    }
    function takeFee(target) {
        // Слетающая полоска комиссии больше не перехватывает нажатия на «Дальше».
        const strip = target.cloneNode(true);
        strip.removeAttribute('id');
        strip.disabled = true;
        strip.setAttribute('aria-hidden', 'true');
        strip.classList.add('deducted');
        const offset = parseFloat(strip.style.getPropertyValue('--shift')) || 0;
        paid = true;
        shield();
        if (!reduced.matches) {
            play.append(strip);
            const exit = motion(strip, [
                { transform: `translateX(${offset}px) skew(-5deg)`, opacity: 1 },
                { transform: `translateX(${offset < 0 ? -115 : 115}%) rotate(5deg)`, opacity: 0 }
            ], 250);
            exit.onfinish = exit.oncancel = () => strip.remove();
        }
        entrance(get('forward'), 110);
        entrance($('.cost b'));
        get('forward').focus({ preventScroll: true });
    }
    function act(target, keyboard = false) {
        if (!target || destroyed) return;
        if (target === get('menu')) return menu();
        if (target === get('book-top') || target === get('book')) {
            openBookingSheet();
            return;
        }
        if (target === get('details')) {
            openDetailsSheet({ onAnketa: () => anketa() });
            return;
        }
        if (target === get('anketa')) return anketa();
        if (requestedRun || requestedMenu) return;
        if (target === get('prev')) return back();
        if (target === get('skip') || target === get('check')) return go(1);
        if (target === get('again')) return go(2);
        if (target.hasAttribute('data-tier')) {
            calcTier = target.dataset.tier;
            growthCalc();
            for (const b of play.querySelectorAll('.calc-grid b')) entrance(b);
            play.querySelector(`[data-tier="${calcTier}"]`)?.focus({ preventScroll: true });
            return;
        }
        if (target === get('forward')) {
            if (index !== LAST_INDEX) return go(index + 1);
            ending = 'road';
            lastPage();
            entrance($('.road'));
            $('.road').focus({ preventScroll: true });
        } else if (target.hasAttribute('data-bet')) {
            vote = target.dataset.bet;
            forecast();
            entrance(get('speech'));
            entrance(get('price'));
            get('check').focus({ preventScroll: true });
        } else if (target === foil) {
            revealed = true;
            receipt();
            entrance(get('speech'));
            get('again').focus({ preventScroll: true });
        } else if (target.hasAttribute('data-check')) {
            if (target.dataset.check === '1') {
                found = true;
                go(index + 1);
            } else {
                rejected.add(target.dataset.check);
                target.classList.add('spent');
                target.disabled = true;
                feedback(target.dataset.check === '2'
                    ? 'Это <mark>убыток Наташи.</mark> Ищи лист на миллион.'
                    : 'Это <mark>прибыль Наташи</mark> по первой сделке. Где миллион?');
                focusPage();
            }
        } else if (target === get('trade')) selectRoute(TRADE_FIRST);
        else if (target === get('vault')) selectRoute(VAULT_FIRST);
        else if (target.hasAttribute('data-side')) {
            if (quotes.has(target.dataset.side)) return;
            quotes.add(target.dataset.side);
            updateScanner();
            entrance(get('say'));
            motion(target, [{ scale: .96 }, { scale: 1.025 }, { scale: 1 }], 205);
            if (quotes.size === 2) entrance(get('forward'));
            ($('.offer[aria-pressed=false]') || get('forward')).focus({ preventScroll: true });
        } else if (target === get('fee')) {
            takeFee(target);
        } else if (target.hasAttribute('data-i')) {
            if (Number(target.dataset.i) !== barPos) {
                target.classList.add('faded');
                feedback('«Ф» — деньги фирмы. Слиток Никиты отмечен <mark>буквой «Н».</mark>');
                return;
            }
            vaultOpen = true;
            vault();
            burst($('.ingot.mine'));
            entrance(get('forward'));
            get('forward').focus({ preventScroll: true });
        } else if (target === get('edit')) {
            ending = 'fixed';
            lastPage();
            entrance(get('say'));
            entrance(get('forward'), 80);
            get('forward').focus({ preventScroll: true });
        } else if (target.matches('.road') && keyboard) run();
    }
    on('click', event => {
        if (suppressClick && event.detail !== 0) {
            event.preventDefault();
            event.stopPropagation();
            suppressClick = false;
            return;
        }
        act(event.target.closest('button, [role="button"]'), event.detail === 0);
    });

    // A drag can replace the touched element. Its compatibility click must not
    // activate a newly revealed button at the same coordinates.
    let drag = null;
    const dragSelector = '#journal-foil, #journal-edit, #journal-fee, .road';
    on('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        suppressClick = false;
        const onArt = page.classList.contains('at-start') && !event.target.closest('header, .bottom, button, .journal-status');
        const target = onArt ? $('.road') : event.target.closest(dragSelector);
        if (!target || requestedRun || requestedMenu) return;
        drag = { target, id: event.pointerId, x: event.clientX, y: event.clientY, lo: event.clientX, hi: event.clientX, box: target.getBoundingClientRect() };
        target.setPointerCapture(event.pointerId);
    });
    function updateDrag(event) {
        if (!drag.target.isConnected) { cancelDrag(); return false; }
        const { target, box, x, y } = drag;
        const dx = event.clientX - x, dy = event.clientY - y;
        const horizontal = Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(dy);
        if (target === foil) {
            drag.lo = Math.min(drag.lo, event.clientX);
            drag.hi = Math.max(drag.hi, event.clientX);
            const left = Math.max(0, 100 * (drag.lo - box.left - 8) / box.width);
            const right = Math.min(100, 100 * (drag.hi - box.left + 8) / box.width);
            foil.style.clipPath = `polygon(0 0,${left}% 0,${left}% 100%,${right}% 100%,${right}% 0,100% 0,100% 100%,0 100%)`;
            return drag.hi - drag.lo > .38 * box.width;
        }
        if (target.matches('.road')) {
            get('token').style.setProperty('--steer', Math.max(0, Math.min(box.width / 3, dx)) + 'px');
            return horizontal && dx > 0;
        }
        if (target === get('fee')) {
            target.style.setProperty('--shift', Math.max(-86, Math.min(86, dx)) + 'px');
            target.classList.toggle('ready', horizontal);
        } else target.style.setProperty('--rub', Math.min(100, Math.abs(dx) / 30 * 100) + '%');
        return horizontal;
    }
    function cancelDrag(accepted = false) {
        if (!drag) return;
        const { target, id } = drag;
        drag = null;
        if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
        target.style.removeProperty('clip-path');
        if (!accepted) target.style.removeProperty('--shift');
        target.style.removeProperty('--rub');
        target.classList.remove('ready');
        if (!accepted) get('token')?.style.removeProperty('--steer');
    }
    on('pointermove', event => {
        if (drag?.id === event.pointerId) updateDrag(event);
    });
    on('pointerup', event => {
        if (drag?.id !== event.pointerId) return;
        const { target, x, y } = drag;
        const accepted = updateDrag(event);
        const moved = Math.hypot(event.clientX - x, event.clientY - y) >= 12;
        cancelDrag(accepted);
        if (!accepted && !moved) return;
        suppressClick = true;
        event.preventDefault();
        if (accepted) {
            if (target.matches('.road')) run();
            else act(target);
        } else if (target.matches('.road')) $('.roadCue').textContent = 'Проведи слева направо　⟶';
    });
    on('pointercancel', event => { if (drag?.id === event.pointerId) cancelDrag(); });
    on('lostpointercapture', event => {
        if (drag?.id === event.pointerId) cancelDrag();
    });
    on('keydown', event => {
        if (document.getElementById('pmb-offer-modal')) return;
        event.stopPropagation();
        if (event.key === 'Escape' || event.key === 'Backspace') {
            event.preventDefault();
            menu();
        } else if (event.key === 'Tab') {
            const focusable = [...root.querySelectorAll('button:not(:disabled),[tabindex="0"]')].filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
            const last = focusable[focusable.length - 1];
            if (last && (event.shiftKey ? document.activeElement === focusable[0] || document.activeElement === root : document.activeElement === last)) {
                event.preventDefault();
                (event.shiftKey ? last : focusable[0]).focus();
            }
        } else if (!requestedRun && !requestedMenu) {
            if (event.key === 'ArrowLeft' && (index > 0 || page.hasAttribute('aria-busy'))) {
                event.preventDefault();
                back();
            } else if (event.key === 'ArrowRight' && ending === 'road' && index === LAST_INDEX) {
                event.preventDefault();
                run();
            } else if (event.key === 'ArrowRight' && index === 0) {
                event.preventDefault();
                go(1);
            } else if (event.target.matches('[role="button"]') && ['Enter', ' '].includes(event.key)) {
                event.preventDefault();
                act(event.target, true);
            }
        }
    });

    draw();
    focusPage();
    return {
        get outro() { return outro; },
        setStatus(text, retry = false) {
            if (destroyed) return;
            const status = get('status');
            status.textContent = text || '';
            if (retry) {
                const button = document.createElement('button');
                button.type = 'button';
                button.id = 'journal-retry';
                button.className = 'big';
                button.textContent = 'Повторить запуск';
                button.onclick = () => location.reload();
                status.append(button);
            }
            status.hidden = !text;
            page.classList.toggle('waiting', Boolean(text));
            if (text) focusPage();
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            listeners.abort();
            cancelPage();
            clearTimeout(outroTimer);
            finishOutro?.();
            cancelDrag();
            const restore = root.contains(document.activeElement);
            document.getElementById('pmb-offer-modal')?.remove();
            root.remove();
            if (restore && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
        },
    };
}
