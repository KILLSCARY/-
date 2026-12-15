import { arbResult } from '../../js/trade-math.mjs';

// Два прохода воспроизводят одну запись с секундным шагом, цены за 1 г в рублях.
const tape = [
    { moex: 10000, forex: 10100 }, { moex: 10020, forex: 10090 },
    { moex: 9970, forex: 10060 }, { moex: 9910, forex: 10000 },
    { moex: 9850, forex: 9900 }, { moex: 9800, forex: 9800 },
];
const last = tape.length - 1;
const initial = tape[0];
const format = new Intl.NumberFormat('ru-RU');
const rubles = value => format.format(value) + ' ₽';
const signed = value => (value < 0 ? '−' : value > 0 ? '+' : '') + rubles(Math.abs(value));
const byId = id => document.getElementById(id);
const scene = byId('scene');
const action = byId('action');
const gesture = byId('gesture');
const leftTicket = byId('left-ticket');
const rightTicket = byId('right-ticket');
const canvas = byId('chart');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const params = new URLSearchParams(location.search);
const inGame = params.get('play') === '1' && window.parent !== window;
const preview = inGame && params.get('preview') === '1';
const checkpoints = new Set(['single-result', 'pair-ready', 'pair-result']);
const requestedStep = params.get('step');
const firstStep = inGame && checkpoints.has(requestedStep) ? requestedStep : 'ready';
document.documentElement.toggleAttribute('data-play', inGame);

const screens = {
    ready: {
        quote: 'Купим грамм золота за 10 000 ₽. За сколько продашь через пять секунд?',
        title: 'Покупка золота', note: 'Продашь дороже — заработаешь. Дешевле — потеряешь.',
        action: 'Купить за 10 000 ₽',
    },
    'single-running': {
        quote: 'Грамм твой. Следи за ценой на MOEX.',
        title: 'Открыта покупка', note: 'Твой результат — текущая цена минус 10 000 ₽.',
        action: 'Идут торги…',
    },
    'single-result': {
        quote: 'Попробуем арбитраж из курса «Покоритель Московской Биржи»?',
        title: 'Итог покупки', note: 'Купил за 10 000 ₽, продал за 9 800 ₽.',
        action: 'Отмотать на 5 секунд',
    },
    rewinding: {
        quote: 'Отмотаем. Купим дешевле и сразу продадим дороже.',
        title: 'Перемотка записи', note: 'Те же пять секунд, те же цены.',
        action: 'Перемотка…',
    },
    'pair-ready': {
        quote: 'Одновременно купи 1 г на MOEX и продай 1 г на Forex.',
        title: 'Покупка и шорт', note: 'Шорт — продажа с выкупом позже. Пара в плюсе, если цены сблизятся.',
        action: 'Открыть оба билета', hint: 'Или проведи от билета MOEX к Forex.',
    },
    'pair-running': {
        quote: 'Следи за разницей цен. Чем она меньше, тем больше плюс по паре.',
        title: 'Открыты обе позиции', note: 'В конце продадим купленный грамм и выкупим проданный.',
        action: 'Идут торги…',
    },
    'pair-result': {
        quote: 'В этой записи продали за 10 100 ₽, выкупили за 9 800 ₽. Разница — 300 ₽.',
        title: 'Итог до расходов', note: '',
        action: 'Сыграть ещё раз', hint: 'Разница цен сократилась со 100 ₽ до нуля.',
    },
};

let state = 'ready';
let index = firstStep.endsWith('-result') ? last : 0;
let timer;
let due = 0;
let remaining = 0;
let pointer = null;
let paired = firstStep.startsWith('pair-');
let leaving = false;

function leaveScene(complete) {
    if (leaving) return;
    leaving = true;
    clearTimeout(timer);
    timer = undefined;
    action.disabled = true;
    const message = complete ? { type: 'chapter-complete', outcome: 'paired' } : { type: 'chapter-exit' };
    window.parent.postMessage(message, location.origin);
}

function valueField(id, amount) {
    const el = byId(id);
    el.textContent = amount === null ? '—' : signed(amount);
    el.dataset.sign = amount > 0 ? 'gain' : amount < 0 ? 'loss' : 'flat';
}

function drawChart() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    const x = step => 6 + step / last * (width - 12);
    const y = price => 5 + (10100 - price) / 300 * (height - 10);
    ctx.strokeStyle = '#294044';
    ctx.lineWidth = 1;
    for (let step = 0; step <= last; step++) {
        ctx.beginPath();
        ctx.moveTo(x(step), 0);
        ctx.lineTo(x(step), height);
        ctx.stroke();
    }
    for (const [market, color] of [['forex', '#6be4cf'], ['moex', '#ffcf62']]) {
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i <= index; i++) {
            if (i === 0) ctx.moveTo(x(i), y(tape[i][market]));
            else ctx.lineTo(x(i), y(tape[i][market]));
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x(index), y(tape[index][market]), 3, 0, Math.PI * 2);
        ctx.fill();
    }
}

function renderTick() {
    const prices = tape[index];
    const open = state.endsWith('-running') || state.endsWith('-result');
    const result = arbResult({ moex: 1, forex: paired ? -1 : 0 }, initial, prices);
    byId('clock').textContent = '23:47:0' + index;
    byId('left-price').textContent = rubles(prices.moex);
    byId('right-price').textContent = rubles(prices.forex);
    byId('left-trade').textContent = open ? 'Купил по 10 000 ₽' : 'Покупка';
    byId('right-trade').textContent = paired && open ? 'Продал по 10 100 ₽' :
        state === 'pair-ready' ? 'Продажа (шорт)' : 'Только котировка';
    valueField('left-value', open ? result.moex : null);
    valueField('right-value', open && paired ? result.forex : null);
    valueField('result-value', open ? result.total : null);
    if (state === 'pair-result') {
        byId('result-note').textContent = 'Покупка ' + signed(result.moex) + ' и шорт ' + signed(result.forex) + '.';
    }
    drawChart();
}

function enter(next) {
    clearTimeout(timer);
    timer = undefined;
    pointer = null;
    delete gesture.dataset.dragging;
    state = next;
    scene.dataset.state = next;
    const copy = screens[next];
    const guru = next === 'ready' || next === 'single-running';
    byId('speaker').textContent = guru ? 'Инфоцыганка' : 'Горилла';
    const portrait = byId('portrait');
    const asset = guru ? '../../img/heroes/mizulina.webp' : '../../img/heroes/gorilla.jpg';
    if (portrait.getAttribute('src') !== asset) portrait.setAttribute('src', asset);
    byId('phase').textContent = paired ? '2 / 2 · Арбитраж из курса' : '1 / 2 · Трейдинг на росте';
    byId('quote').textContent = copy.quote;
    byId('result-title').textContent = copy.title;
    byId('result-note').textContent = copy.note;
    byId('hint').textContent = copy.hint || '';
    action.textContent = inGame && next === 'pair-result'
        ? (preview ? 'Закрыть просмотр' : 'Завершить главу')
        : copy.action;
    action.disabled = next.endsWith('-running') || next === 'rewinding';
    renderTick();
    if (inGame && !preview && checkpoints.has(next)) {
        window.parent.postMessage({ type: 'chapter-step', step: next }, location.origin);
    }
}

function schedule(delay) {
    remaining = delay;
    if (document.hidden) return;
    due = performance.now() + delay;
    timer = setTimeout(tick, delay);
}

function tick() {
    timer = undefined;
    if (state === 'rewinding') {
        index--;
        if (index === 0) {
            paired = true;
            enter('pair-ready');
        } else {
            renderTick();
            schedule(95);
        }
        return;
    }
    index++;
    if (index === last) enter(paired ? 'pair-result' : 'single-result');
    else {
        renderTick();
        schedule(1000);
    }
}

function act() {
    if (leaving) return;
    if (state === 'single-result') {
        if (reducedMotion.matches) {
            index = 0;
            paired = true;
            enter('pair-ready');
        } else {
            enter('rewinding');
            schedule(95);
        }
    } else if (state === 'ready' || state === 'pair-ready') {
        enter(paired ? 'pair-running' : 'single-running');
        schedule(1000);
    } else if (state === 'pair-result') {
        if (inGame) {
            leaveScene(!preview);
            return;
        }
        index = 0;
        paired = false;
        enter('ready');
    }
}

action.addEventListener('click', act);
if (inGame) {
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape' && event.key !== 'Backspace') return;
        event.preventDefault();
        leaveScene(false);
    });
}
gesture.addEventListener('pointerdown', event => {
    if (state !== 'pair-ready' || !event.isPrimary || event.button !== 0 || !leftTicket.contains(event.target)) return;
    pointer = event.pointerId;
    gesture.setPointerCapture(pointer);
    gesture.dataset.dragging = '';
});
gesture.addEventListener('pointerup', event => {
    if (pointer !== event.pointerId) return;
    const target = document.elementFromPoint(event.clientX, event.clientY);
    pointer = null;
    delete gesture.dataset.dragging;
    if (rightTicket.contains(target)) act();
});
gesture.addEventListener('lostpointercapture', event => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    delete gesture.dataset.dragging;
});
document.addEventListener('visibilitychange', () => {
    if (leaving) return;
    if (!state.endsWith('-running') && state !== 'rewinding') return;
    if (document.hidden && timer !== undefined) {
        remaining = Math.max(0, due - performance.now());
        clearTimeout(timer);
        timer = undefined;
    } else if (!document.hidden && timer === undefined) {
        schedule(remaining);
    }
});
new ResizeObserver(drawChart).observe(canvas);
enter(firstStep);
