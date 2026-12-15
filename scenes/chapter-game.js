// Учебные суммы — для обеих сторон вместе там, где подписано «итог пары».
const GOLD_GRAMS = 4;
const MARGIN_PER_GRAM = 50;
const ACCOUNTS = [
    { id: 'moex', name: 'MOEX · золото', side: 'Покупка', funds: 240 },
    { id: 'forex', name: 'Forex · золото', side: 'Шорт', funds: 160 },
];
const FX = { volume: 10, spot: 100, future: 103, exit: 101, fees: 4 };
const ACTORS = {
    cop: { name: 'Маржин-колл', file: 'cop.webp' },
    gorilla: { name: 'Горилла', file: 'gorilla.jpg' },
    pavel: { name: 'Павел Инаков', file: 'pavel.jpg' },
};

const chapter = document.body.dataset.chapter;
const params = new URLSearchParams(location.search);
const preview = params.get('preview') === '1';
const storyPlay = params.get('play') === '1' && !preview;
const steps = chapter === 'night' ? ['warning', 'trim', 'close'] : ['mask', 'reveal', 'signal', 'loss', 'passed'];
const requested = params.get('step');
let step = steps.includes(requested) ? requested : steps[0];
let finished = false;
let lastTap;
const device = document.getElementById('console');
const rub = value => `${value} ₽`;
const signed = value => value < 0 ? `−${-value} ₽` : value > 0 ? `+${value} ₽` : '0 ₽';
const photo = id => `../../img/heroes/${ACTORS[id].file}`;

function badgeActor(actor, title, words, portraitEffect = '') {
    const previous = portraitEffect === 'unmask'
        ? '<span class="mask-art lifted-mask" aria-hidden="true"></span>' : '';
    const token = portraitEffect === 'offer-mask'
        ? '<span class="mask-art mask-token" aria-label="Маска Гориллы" role="img"></span>' : '';
    return `<header class="character ${portraitEffect}">
        <div class="portrait"><img src="${photo(actor)}" alt="">${previous}${token}</div>
        <div class="speech"><p class="speaker">${ACTORS[actor].name}</p><h1 id="title" tabindex="-1">${title}</h1>
        <p class="quote">${words}</p></div></header>`;
}

function row(label, value, className = '') {
    return `<div class="slip-row ${className}"><dt>${label}</dt><dd>${value}</dd></div>`;
}

function button(action, label, secondary = false) {
    if (action === 'finish' && preview && window.parent !== window) label = 'Закрыть просмотр';
    return `<button type="button" class="${secondary ? 'secondary' : 'primary'}" data-action="${action}">${label}</button>`;
}

function frame(header, content, actions) {
    return `${header}<div class="screen">${content}</div><div class="actions">${actions}</div>`;
}

function line(label, value, tone = '') {
    return `<div class="ledger-line ${tone}"><span>${label}</span><b>${value}</b></div>`;
}

function marginTicket(account, grams) {
    const required = grams * MARGIN_PER_GRAM;
    const previous = GOLD_GRAMS * MARGIN_PER_GRAM;
    const changed = grams !== GOLD_GRAMS;
    return `<section class="ticket" data-venue="${account.id}">
        <p class="venue">${account.name}</p><h2>${account.side}</h2>
        <strong class="big">${changed ? `<small>${GOLD_GRAMS} →</small> ` : ''}${grams} г</strong>
        <div class="units" aria-hidden="true">${Array.from({ length: GOLD_GRAMS }, (_, i) =>
            `<i class="${i < grams ? 'held' : ''}"></i>`).join('')}</div>
        <dl>${row('На счёте', rub(account.funds))}
        ${row('Нужно', changed ? `<small>${previous} →</small> ${rub(required)}` : rub(required))}
        ${row(required > account.funds ? 'Не хватает' : 'Свободно', rub(Math.abs(account.funds - required)), required > account.funds ? 'loss' : 'gain')}</dl>
        </section>`;
}

function night() {
    const warning = step === 'warning';
    const grams = warning ? GOLD_GRAMS : step === 'trim' ? GOLD_GRAMS / 2 : 0;
    const fx = ACCOUNTS.find(a => a.id === 'forex');
    const reserve = fx.funds - grams * MARGIN_PER_GRAM;
    const title = warning ? 'Ночной кордон' : step === 'trim' ? 'Пара уменьшена' : 'Пара закрыта';
    const words = warning
        ? 'Цена выросла. Для шорта на Forex не хватает залога.'
        : grams ? 'Слева и справа осталось по два грамма. Теперь денег под шорт хватает.'
            : 'На обоих билетах ноль граммов. Залог под эти позиции больше не нужен.';
    const tickets = `<div class="tickets">${ACCOUNTS.map(a => marginTicket(a, grams)).join('')}</div>`;
    const previousReserve = fx.funds - GOLD_GRAMS * MARGIN_PER_GRAM;
    const impact = warning ? '' : line('Запас Forex', `${signed(previousReserve)} → ${signed(reserve)}`, 'gain');
    const note = warning
        ? `На каждом счёте требуется ${rub(MARGIN_PER_GRAM)} залога за грамм. В каждой позиции сейчас по ${GOLD_GRAMS} г.`
        : grams ? 'Продано 2 г на MOEX и выкуплено 2 г на Forex. Залог на Forex снизился с 200 до 100 ₽.'
            : 'Проданы все 4 г на MOEX и выкуплены все 4 г на Forex. На этом шаге цена фиксирована, расходы 0 ₽.';
    const actions = warning
        ? button('trim', 'Сократить обе до 2 г') + button('close', 'Закрыть обе полностью', true)
        : button('finish', 'Завершить главу');
    return frame(badgeActor('cop', title, words), tickets + impact + `<p class="hint">${note}</p>`, actions);
}

function currencyTicket(side, closed) {
    const spot = side === 'spot';
    const entry = spot ? FX.spot : FX.future;
    const amount = spot ? FX.exit - entry : entry - FX.exit;
    return `<section class="ticket" data-contract="${side}"><p class="venue">MOEX · ${spot ? 'валюта' : 'фьючерс'}</p>
        <h2>${spot ? 'Купить юани' : 'Шорт на юань'}</h2>
        <strong class="big">${rub(entry)}</strong><p class="unit">за ${FX.volume} юаней</p>
        <dl>${row(closed ? 'Выход' : 'Если выход', rub(FX.exit))}
        ${row(closed ? 'Результат' : 'По плану', signed(amount), 'gain')}</dl></section>`;
}

function signalContent(closed) {
    const gross = (FX.exit - FX.spot) + (FX.future - FX.exit);
    return `<div class="tickets">${currencyTicket('spot', closed)}${currencyTicket('future', closed)}</div>
        <div class="receipt">${line('Обе позиции', signed(gross))}
        ${line('Расходы за весь круг', signed(-FX.fees))}
        ${closed ? line('Итог сделки', signed(gross - FX.fees), 'loss') : ''}</div>
        <p class="hint">${closed ? '1 + 2 − 4 = −1 ₽. Сравни доход пары со всеми расходами и реши ещё раз.'
            : 'Учебный расчёт: если обе цены сойдутся у 101 ₽ за 10 юаней.'}</p>`;
}

function exam(effect) {
    if (step === 'mask') {
        return frame(badgeActor('gorilla', 'У входа в штаб', '«Дальше сам. Я буду рядом. Ближе, чем думаешь».'),
            '<p class="caption">Горилла стоит спиной. Услышав шаги Спиди, он берётся за край маски.</p>',
            button('reveal', 'Подойти к Горилле'));
    }
    if (step === 'reveal') {
        return frame(badgeActor('pavel', 'Павел под маской', '«Всю дорогу подсказывал тебе я. Теперь — без подсказок».', effect),
            '<p class="caption">Голова костюма падает на пол. Павел подвигает Спиди два билета с ценами на юань.</p>',
            button('signal', 'Посмотреть сигнал'));
    }
    if (step === 'passed') {
        return frame(badgeActor('pavel', 'Экзамен сдан', '«Сдал. Теперь подсказывать будешь ты».', 'offer-mask'),
            line('Сигнал пропущен', '0 ₽') + '<p class="caption">Позиции не открыты, расходы 0 ₽. Павел поднимает с пола маску Гориллы и протягивает её Спиди.</p>',
            button('finish', 'Принять маску'));
    }
    const lost = step === 'loss';
    return frame(badgeActor('pavel', lost ? 'Итог двух позиций' : 'Сигнал на юань', lost
        ? '«Цены сошлись точно по плану. Почему у тебя минус?»'
        : '«Откроешь оба билета или пропустишь?»'),
        signalContent(lost), lost ? button('retry', 'Вернуться к сигналу')
            : button('open', 'Открыть пару') + button('skip', 'Пропустить сигнал', true));
}

function send(message) {
    if (window.parent !== window) window.parent.postMessage(message, location.origin);
}

function render(effect = '', focus = true) {
    document.body.dataset.step = step;
    device.innerHTML = chapter === 'night' ? night() : exam(effect);
    if (focus) device.querySelector('h1').focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
    if (storyPlay) send({ type: 'chapter-step', step });
}

function finish() {
    if (finished) return;
    if (window.parent === window) {
        step = steps[0];
        render();
        return;
    }
    finished = true;
    device.querySelector('button').disabled = true;
    if (storyPlay) send({ type: 'chapter-complete', outcome: chapter === 'night' ? step : 'skip' });
    else send({ type: 'chapter-exit' });
}

device.addEventListener('click', event => {
    const target = event.target.closest('button[data-action]');
    if (!target || finished) return;
    if (event.detail && lastTap && event.timeStamp - lastTap.time < 350 &&
        Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 14) return;
    lastTap = event.detail ? { time: event.timeStamp, x: event.clientX, y: event.clientY } : null;
    const action = target.dataset.action;
    if (action === 'finish') return finish();
    const next = { open: 'loss', skip: 'passed', retry: 'signal' }[action] ?? action;
    if (!steps.includes(next)) return;
    step = next;
    render(action === 'reveal' ? 'unmask' : '');
});
window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' && event.key !== 'Backspace') return;
    event.preventDefault();
    send({ type: 'chapter-exit' });
});
render('', false);
