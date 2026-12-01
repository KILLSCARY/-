// «Тренажёр»: путь из уроков и мини-игр про биржу (LEARN в config.js, игры — js/minigames.js).
// Прогресс — profile.data.learn: done {id: когда пройден}, mistakes {id: сколько ошибок}, time — секунд в тренажёре.
// На сервер уходят события «learn:…» (первое время каждого — аналитика), менеджеру — сводка в заявке (summary).
import { LEARN } from "./config.js";
import { prize } from "./prize.js";
import { GAMES } from "./minigames.js";
import { tg } from "./tg.js";

const $ = (id) => document.getElementById(id);
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const fmt = (n) => Math.floor(n).toLocaleString("ru-RU").replace(/\s/g, " ");
// имена шагов для текстов: урок «Арбитраж» и игру «Арбитраж» не путаем — у игр «игра «…»»
const NAMES = Object.fromEntries(LEARN.steps.map((s) => [s.id, s.kind === "game" ? s.title.replace(/^Игра/, "игра") : s.title]));

export class Learn {
    constructor(hub) {
        this.hub = hub;
        this.p = hub.p;
        $("lp-close").onclick = () => this.leave();
    }

    get d() { return (this.p.data.learn ||= { done: {}, mistakes: {}, time: 0 }); }
    isDone(id) { return !!this.d.done[id]; }
    count() { return LEARN.steps.filter((s) => this.isDone(s.id)).length; }
    // шаг открыт, когда пройден предыдущий
    open(i) { return i === 0 || this.isDone(LEARN.steps[i - 1].id); }
    rank() {
        let r = LEARN.ranks[0];
        for (const k of LEARN.ranks) if (k.after && this.isDone(k.after) && (!k.exam || this.p.data.exam)) r = k;
        return r;
    }

    // плитка в меню: звание и сколько пройдено
    renderTile() {
        const n = this.count(), all = LEARN.steps.length;
        $("tile-learn-sub").innerHTML = n ? `<em>${this.rank().name}</em>${n === all ? "готово ✓" : "продолжить →"}` : "Лонг, шорт, плечо, арбитраж";
        const ring = $("tile-learn-ring");
        ring.style.setProperty("--p", `${(n / all) * 100}%`);
        ring.classList.toggle("full", n === all);
        $("tile-learn-n").textContent = n;
        ring.querySelector("i").textContent = `из ${all}`;
    }

    // раздел: звание, путь шагов и пометка про учебные цифры
    render() {
        const r = this.rank(), next = LEARN.ranks[LEARN.ranks.indexOf(r) + 1];
        const nextText = !next ? "Высшее звание." : next.exam && this.isDone(next.after) ? `Дальше — «${next.name}»: пройди сюжет до финального экзамена в главе 3.` : `Дальше — «${next.name}»: пройди ${NAMES[next.after].replace(/^игра/, "игру")}.`;
        $("learn-rank").innerHTML = `<p class="label">Твоё звание</p><b>${r.name}</b><span>${this.count()} из ${LEARN.steps.length} · ${nextText}</span>`;
        const list = $("learn-list");
        list.replaceChildren(...LEARN.steps.flatMap((s, i) => {
            const done = this.isDone(s.id), open = this.open(i);
            const b = document.createElement("button");
            b.className = `card learn-step${s.kind === "game" ? " is-game" : ""}${done ? " is-done" : ""}${open ? "" : " card-off"}`;
            b.setAttribute("aria-disabled", String(!open));
            const game = s.kind === "game";
            b.innerHTML = `<span class="ls-n">${done ? "✓" : game ? "▶" : i + 1}</span><div class="card-main">${game ? '<span class="ls-tag">Игра</span>' : ""}<h3>${game ? s.title.replace(/^Игра /, "") : s.title}</h3><p>${s.sub}</p></div>`
                + `<span class="ls-r${done ? " got" : ""}">${open || done ? `+${fmt(s.reward)}<svg class="ico-usdt" aria-hidden="true"><use href="#ico-usdt"/></svg>` : "🔒"}</span>`;
            b.onclick = () => (open ? this.start(s) : (this.hub.toast(`Сначала пройди «${LEARN.steps[i - 1].title}»`), this.fx.haptic("warning")));
            if (!s.group) return [b];
            const head = document.createElement("p");
            head.className = "label learn-group";
            head.textContent = s.group;
            return [head, b];
        }));
        $("learn-note").textContent = LEARN.note;
        if (!this.d.opened) { this.d.opened = Date.now(); this.p.save(); this.event("open"); }
    }

    // урок или мини-игра поверх меню
    start(step) {
        this.game?.stop?.();
        this.step = step;
        this.t0 = Date.now();
        $("learn-play").hidden = false;
        $("lp-label").textContent = step.title;
        $("lp-note").textContent = LEARN.note;
        this.event(`start-${step.id}`);
        this.hub.game.audio.play("swipe");
        if (step.kind === "game") {
            $("lp-dots").replaceChildren();
            this.game = new GAMES[step.game]($("lp-body"), { done: () => this.finish(), mistake: () => this.mistake(), fx: this.fx, fps: () => this.hub.game.frameRate?.() || 60, low: this.hub.game.quality === "low" });
        } else this.screen(0);
    }

    // экран урока: текст с бытовым примером или вопрос (верный — первый в данных, на экране перемешаны)
    screen(i) {
        const s = this.step.screens[i], last = i === this.step.screens.length - 1, body = $("lp-body");
        $("lp-dots").innerHTML = this.step.screens.map((_, k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("");
        const card = document.createElement("div");
        card.className = "lp-card";
        if (!s.q) {
            card.innerHTML = `<h2>${s.title}</h2><p>${s.text}</p>${s.ex ? `<div class="lp-ex"><span class="label">Пример из жизни</span>${s.ex}</div>` : ""}<button class="mg-cta">Понятно</button>`;
            card.querySelector("button").onclick = () => { this.fx.sound("swipe"); this.fx.haptic("light"); if (last) this.finish(); else this.screen(i + 1); };
        } else {
            card.innerHTML = `<p class="label">Проверь себя</p><h2>${s.q}</h2><div class="lp-answers">${shuffle(s.a).map((a) => `<button class="mg-btn wide" data-ok="${a === s.a[0]}">${a}</button>`).join("")}</div><div class="lp-fb" hidden></div>`;
            for (const b of card.querySelectorAll("[data-ok]")) b.onclick = () => {
                const ok = b.dataset.ok === "true", fb = card.querySelector(".lp-fb");
                b.classList.add(ok ? "ok" : "bad");
                this.fx.sound(ok ? "coin" : "hit"); this.fx.haptic(ok ? "success" : "error");
                if (!ok) this.mistake();
                fb.hidden = false;
                fb.innerHTML = `<p>${ok ? s.ok : s.err}</p><button class="mg-cta${ok ? "" : " ghost"}">${ok ? (last ? "Завершить" : "Дальше") : "Ещё раз"}</button>`;
                fb.querySelector("button").onclick = () => (ok ? (last ? this.finish() : this.screen(i + 1)) : this.screen(i));
                for (const x of card.querySelectorAll("[data-ok]")) x.disabled = true;
            };
        }
        body.replaceChildren(card);
        body.scrollTop = 0;
    }

    // событие для аналитики: сервер хранит только первое время каждого, поэтому шлём каждое один раз
    event(name) {
        const sent = (this.d.sent ||= {});
        if (sent[name]) return;
        sent[name] = 1;
        this.p.save();
        prize.event(`learn:${name}`);
    }

    // звук и вибрация для уроков и мини-игр
    get fx() { return { sound: (n) => this.hub.game.audio.play(n), haptic: (k) => tg.haptic(k) }; }

    mistake() {
        const m = this.d.mistakes;
        m[this.step.id] = (m[this.step.id] || 0) + 1;
        this.p.save();
        this.event(`miss-${this.step.id}`);
    }

    // шаг пройден: награда — только за первый раз; новое звание — отдельным тостом
    finish() {
        const s = this.step, first = !this.isDone(s.id), before = this.rank();
        this.track();
        this.hub.game.quest?.("learn"); // задание дня «Пройди урок или игру в Тренажёре»
        if (first) {
            this.d.done[s.id] = 1; // не время, а отметка: профиль в облаке Telegram ограничен 4 КБ
            this.p.gift(s.reward);
            this.hub.toast(`«${s.title}» пройдено · +${fmt(s.reward)} золота`);
            this.hub.game.audio.play("chest");
            this.event(s.id);
        }
        this.p.save();
        const after = this.rank();
        if (after !== before) {
            setTimeout(() => this.hub.toast(`Новое звание: ${after.name}`), 1400);
            this.event(`rank-${after.id}`);
        }
        this.close(true);
    }

    // время в тренажёре — для аналитики и сводки менеджеру
    track() {
        if (!this.t0) return;
        this.d.time = (this.d.time || 0) + Math.min(900, Math.round((Date.now() - this.t0) / 1000));
        this.t0 = 0;
    }

    // «назад» посреди мини-игры: первое нажатие предупреждает, второе (в течение 3 с) — выходит
    leave() {
        if (this.step?.kind === "game" && Date.now() - (this.warned || 0) > 3000) {
            this.warned = Date.now();
            this.hub.toast("Нажми «назад» ещё раз, чтобы выйти: попытки игры не сохранятся");
            return;
        }
        this.close();
    }

    close(done) {
        if (!done) { this.track(); this.p.save(); }
        this.game?.stop?.();
        this.game = null;
        $("learn-play").hidden = true;
        $("lp-body").replaceChildren();
        this.hub.render();
        if (this.hub.current === "learn") this.render();
    }

    // «Урок за минуту» на экране после забега: следующий непройденный урок — коротко и кнопка «Пройти»;
    // всё пройдено — повторение: вопрос из случайного урока прямо на карточке
    overCard(el) {
        if (!el) return;
        const i = LEARN.steps.findIndex((s, k) => !this.isDone(s.id) && this.open(k));
        const s = LEARN.steps[i];
        if (s) {
            const first = s.screens?.[0];
            el.innerHTML = `<span class="label">Урок за минуту</span><b>${s.title}</b><p>${first ? first.title : s.sub}</p>`
                + `<button class="btn-small">${s.kind === "game" ? "Сыграть" : "Пройти"} · +${fmt(s.reward)} золота</button>`;
            el.querySelector("button").onclick = async () => {
                await this.hub.game.toMenu();
                this.hub.tab("learn");
                this.start(s);
            };
        } else {
            const pool = LEARN.steps.filter((x) => x.kind === "lesson"), l = pool[Math.floor(Math.random() * pool.length)], q = l.screens.find((x) => x.q);
            el.innerHTML = `<span class="label">Повторим за минуту · ${l.title}</span><b>${q.q}</b><div class="ol-a">${shuffle(q.a).map((a) => `<button class="btn-small" data-ok="${a === q.a[0]}">${a}</button>`).join("")}</div><p class="ol-fb" hidden></p>`;
            for (const b of el.querySelectorAll("[data-ok]")) b.onclick = () => {
                const ok = b.dataset.ok === "true", fb = el.querySelector(".ol-fb");
                this.fx.sound(ok ? "coin" : "hit"); this.fx.haptic(ok ? "success" : "error");
                b.classList.add(ok ? "ok" : "bad");
                for (const x of el.querySelectorAll("[data-ok]")) x.disabled = true;
                fb.hidden = false; fb.textContent = ok ? q.ok : q.err;
            };
        }
        el.hidden = false;
    }

    get playing() { return !$("learn-play").hidden; }

    // строка для заявки менеджеру: что прошёл и где ошибался
    summary() {
        const d = this.d, n = this.count();
        if (!n && !d.opened) return "";
        const miss = Object.entries(d.mistakes || {}).filter(([, k]) => k).map(([id, k]) => `${NAMES[id] || id} ×${k}`);
        return `${this.rank().name}, пройдено ${n} из ${LEARN.steps.length}, в тренажёре ${Math.round((d.time || 0) / 60)} мин${miss.length ? `; ошибки: ${miss.join(", ")}` : ""}`;
    }
}
