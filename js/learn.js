// «Тренажёр»: путь из уроков и мини-игр про биржу (LEARN в config.js, игры — js/minigames.js).
// Прогресс — profile.data.learn: done {id: когда пройден}, mistakes {id: сколько ошибок}, time — секунд в тренажёре.
// На сервер уходят события «learn:…» (первое время каждого — аналитика), менеджеру — сводка в заявке (summary).
import { LEARN } from "./config.js";
import { prize } from "./prize.js";
import { deckScreen, drawCartridge, pixelArt } from "./cartridge-art.js";
import { GAMES } from "./minigames.js";
import { openPmbAnketa } from "./anketa.js";
import { tg } from "./tg.js";

const $ = (id) => document.getElementById(id);
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const fmt = (n) => Math.floor(n).toLocaleString("ru-RU").replace(/\s/g, " ");
// имена шагов для текстов: урок «Арбитраж» и игру «Арбитраж» не путаем — у игр «игра «…»»
const NAMES = Object.fromEntries(LEARN.steps.map((s) => [s.id, s.kind === "game" ? s.title.replace(/^Игра/, "игра") : s.title]));

const CHAPTER_STARTS = LEARN.steps.flatMap((s, i) => s.group ? [i] : []);
const cartridgeTitle = step => step.title.replace(/^Игра «(.+)»$/, "$1");

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Отклик остаётся виден после перехода, даже если сама кнопка уже сменилась.
function pressFeedback(e) {
    const button = e.target.closest("button:enabled, summary, .deck-picker");
    if (!button || reducedMotion.matches) return;
    if (e.type === "click" && e.detail !== 0) return;
    if (e.type === "pointerdown" && (!e.isPrimary || e.button !== 0)) return;
    const rect = button.getBoundingClientRect();
    const x = e.type === "pointerdown" ? e.clientX : rect.left + rect.width / 2;
    const y = e.type === "pointerdown" ? e.clientY : rect.top + rect.height / 2;
    const spark = document.createElement("i");
    spark.className = "trainer-press";
    spark.setAttribute("aria-hidden", "true");
    spark.style.left = x + "px";
    spark.style.top = y + "px";
    document.body.append(spark);
    const effect = spark.animate([
        { opacity: 1, transform: "translate(-50%, -50%) scale(.22)" },
        { opacity: .85, offset: .45 },
        { opacity: 0, transform: "translate(-50%, -50%) scale(1.16)" }
    ], { duration: 400, easing: "ease-out" });
    effect.onfinish = effect.oncancel = () => spark.remove();
}

export class Learn {
    constructor(hub) {
        this.hub = hub;
        this.p = hub.p;
        for (const screen of [$("view-learn"), $("learn-play")]) {
            screen.addEventListener("pointerdown", pressFeedback, { passive: true });
            screen.addEventListener("click", pressFeedback, true);
        }
        reducedMotion.addEventListener("change", () => {
            if (!reducedMotion.matches) return;
            this.screenEffect?.cancel();
            this.sweepEffect?.cancel();
            document.querySelectorAll(".trainer-press").forEach(spark => spark.remove());
        });
        const picker = $("learn-picker");
        let group;
        LEARN.steps.forEach((s, i) => {
            if (s.group) {
                group = document.createElement("optgroup");
                group.label = s.group;
                picker.append(group);
            }
            group.append(new Option(cartridgeTitle(s), String(i)));
        });
        picker.onchange = () => this.showCartridge(Number(picker.value), true);
        $("learn-prev").onclick = () => this.showCartridge(this.selected - 1, true);
        $("learn-next").onclick = () => this.showCartridge(this.selected + 1, true);
        $("learn-list").onclick = e => {
            const button = e.target.closest("button[data-index]");
            if (button) this.showCartridge(Number(button.dataset.index), true);
        };
        $("learn-start").onclick = () => {
            const step = LEARN.steps[this.selected];
            if (this.open(this.selected) || this.isDone(step.id)) this.start(step);
            else this.showCartridge(this.nextPlayable(), true);
        };
        $("lp-close").onclick = () => this.leave();
        const anketaBtn = $("learn-anketa");
        if (anketaBtn) anketaBtn.onclick = () => openPmbAnketa(this.hub.game, { extra: "Из тренажёра биржи" });
    }

    get d() { return (this.p.data.learn ||= { done: {}, mistakes: {}, time: 0 }); }
    isDone(id) { return !!this.d.done[id]; }
    count() { return LEARN.steps.filter((s) => this.isDone(s.id)).length; }
    // шаг открыт, когда пройден предыдущий
    open(i) { return i === 0 || this.isDone(LEARN.steps[i - 1].id); }
    nextPlayable() {
        const i = LEARN.steps.findIndex((s, k) => !this.isDone(s.id) && this.open(k));
        return i < 0 ? LEARN.steps.length - 1 : i;
    }
    rank() {
        let r = LEARN.ranks[0];
        for (const k of LEARN.ranks) if (k.after && this.isDone(k.after) && (!k.exam || this.p.data.exam)) r = k;
        return r;
    }

    // плитка в меню: звание и сколько пройдено
    renderTile() {
        const n = this.count(), all = LEARN.steps.length;
        $("tile-learn-sub").innerHTML = n ? `<em>${this.rank().name}</em>${n === all ? "готово ✓" : "продолжить →"}` : "Основы, арбитраж MOEX↔Forex, сканер";
        const ring = $("tile-learn-ring");
        ring.style.setProperty("--p", `${(n / all) * 100}%`);
        ring.classList.toggle("full", n === all);
        $("tile-learn-n").textContent = n;
        ring.querySelector("i").textContent = `из ${all}`;
    }

    // раздел: звание, путь шагов и пометка про учебные цифры
    render() {
        const r = this.rank(), next = LEARN.ranks[LEARN.ranks.indexOf(r) + 1];
        $("learn-rank").textContent = r.name;
        $("learn-count").textContent = `${this.count()} из ${LEARN.steps.length} пройдено`;
        $("learn-next-rank").textContent = !next ? "Высшее звание." : next.exam && this.isDone(next.after)
            ? `Для звания «${next.name}» заверши эфир с Павлом.`
            : `Дальше — «${next.name}»: пройди ${NAMES[next.after].replace(/^игра/, "игру")}.`;
        $("learn-note").textContent = LEARN.note;
        $("learn-meter").max = LEARN.steps.length;
        $("learn-meter").value = this.count();
        if (this.selected == null) this.selected = this.nextPlayable();
        this.showCartridge(this.selected);
        const anketaBtn = $("learn-anketa");
        if (anketaBtn) {
            anketaBtn.hidden = false;
            anketaBtn.textContent = this.hub.meta?.leadPaid
                ? "Открыть анкету курса"
                : "Хочу на обучение к Паше и Спиди · +2 500 NSS";
        }
        if (!this.d.opened) { this.d.opened = Date.now(); this.p.save(); this.event("open"); }
    }

    showCartridge(index, animate = false) {
        const steps = LEARN.steps, s = steps[index];
        if (!s) return;
        const direction = index >= this.selected ? 1 : -1;
        this.selected = index;
        if (animate) $("learn-receipt").hidden = true;
        const chapter = CHAPTER_STARTS.filter(start => start <= index).length - 1;
        const first = CHAPTER_STARTS[chapter], end = CHAPTER_STARTS[chapter + 1] ?? steps.length;
        const done = this.isDone(s.id), available = done || this.open(index), game = s.kind === "game";
        $("learn-kind").textContent = game ? "Практика · мини-игра" : "Урок · пример и вопрос";
        $("learn-number").textContent = `${String(index + 1).padStart(2, "0")} / ${steps.length}`;
        $("learn-title").textContent = cartridgeTitle(s);
        $("learn-desc").textContent = s.sub;
        $("learn-status").textContent = done ? "Пройдено ✓" : !available ? "Закрыто" : index === 0 ? "Начни здесь" : "Твой следующий шаг";
        $("learn-reward").textContent = done ? "Награда получена" : `+${fmt(s.reward)} золота`;
        const start = $("learn-start");
        start.classList.toggle("is-return", !available);
        start.textContent = !available ? "К моему шагу" : done ? "Повторить" : game ? "Начать игру" : "Начать урок";
        const tip = $("learn-tip");
        tip.hidden = available && (done || index !== 0);
        tip.textContent = available ? "Прочитай пример и выбери ответ. Ошибёшься — попробуй ещё раз." : `Сначала пройди «${cartridgeTitle(steps[index - 1])}».`;
        $("learn-prev").disabled = index === 0;
        $("learn-next").disabled = index === steps.length - 1;
        $("learn-picker").value = String(index);
        $("learn-group").textContent = steps[first].group;
        const list = $("learn-list");
        if (list.dataset.group !== String(first)) {
            list.dataset.group = first;
            list.innerHTML = steps.slice(first, end).map((step, offset) =>
                `<button type="button" data-index="${first + offset}"><i>${String(first + offset + 1).padStart(2, "0")}</i><b>${cartridgeTitle(step)}</b><small></small></button>`).join("");
        }
        for (const b of list.children) {
            const i = Number(b.dataset.index);
            b.setAttribute("aria-pressed", String(i === index));
            b.dataset.locked = String(!this.open(i) && !this.isDone(steps[i].id));
            b.setAttribute("aria-label", cartridgeTitle(steps[i]) + (b.dataset.locked === "true" ? ", закрыто" : ""));
            b.querySelector("small").textContent = this.isDone(steps[i].id) ? "Пройдено ✓" : steps[i].kind === "game" ? "Игра" : "Урок";
        }
        drawCartridge($("learn-art"), s.id, true);
        if (animate) {
            this.fx.sound("swipe");
            this.fx.haptic("light");
            if (!reducedMotion.matches) {
                this.screenEffect?.cancel();
                this.screenEffect = $("learn-display").animate([{ opacity: .55, transform: `translateX(${direction * 16}px)` }, { opacity: 1, transform: "none" }], { duration: 280, easing: "ease-out" });
                this.sweepEffect?.cancel();
                this.sweepEffect = $("learn-sweep").animate([{ transform: "translateX(-120%) skewX(-20deg)" }, { transform: "translateX(460%) skewX(-20deg)" }], 360);
            }
        }
    }

    // урок или мини-игра поверх меню
    start(step) {
        this.game?.stop?.();
        this.selected = LEARN.steps.indexOf(step);
        this.step = step;
        this.exampleIndex = 0;
        this.warned = 0;
        $("learn-play").classList.toggle("reading-lesson", step.kind === "lesson");
        $("learn-play").classList.toggle("playing-lever", step.game === "lever");
        $("learn-play").classList.toggle("playing-arcade", step.kind === "game" && step.game !== "lever");
        $("learn-receipt").hidden = true;
        this.t0 = Date.now();
        $("learn-play").hidden = false;
        $("lp-label").textContent = cartridgeTitle(step);
        $("lp-number").textContent = `${String(this.selected + 1).padStart(2, "0")} / ${LEARN.steps.length}`;
        $("learn-play").querySelector(".lp").scrollTop = 0;
        $("lp-note").textContent = LEARN.note;
        $("lp-note").parentElement.open = false;
        this.event(`start-${step.id}`);
        this.hub.game.audio.play("swipe");
        if (step.kind === "game") {
            $("lp-stage").textContent = "Мини-игра";
            this.game = new GAMES[step.game]($("lp-body"), { cartridge: step, onPage: () => { $("learn-play").querySelector(".lp").scrollTop = 0; }, done: () => this.finish(), mistake: () => this.mistake(), fx: this.fx, fps: () => this.hub.game.activeFrameRate(), low: this.hub.game.quality === "low" });
        } else this.screen(0);
    }

    // экран урока: текст с бытовым примером или вопрос (верный — первый в данных, на экране перемешаны)
    screen(i) {
        const s = this.step.screens[i], last = i === this.step.screens.length - 1, body = $("lp-body");
        const card = document.createElement("div");
        card.className = "lp-card " + (s.q ? "lesson-question" : "lesson-explanation");
        $("lp-stage").textContent = `${s.q ? "Вопрос" : "Пример"} · ${i + 1} из ${this.step.screens.length}`;
        if (!s.q) {
            card.innerHTML = deckScreen(`
                <h2>${s.title}</h2><p class="lesson-intro">${s.text}</p>
                <section class="lesson-machine" aria-labelledby="lesson-prompt">
                    <h3 class="lcd-meta" id="lesson-prompt">${s.prompt}</h3>
                    <div class="lesson-tabs" role="group" aria-label="Сравни варианты">
                        ${s.choices.map((choice, j) => `<button type="button" class="lesson-tab" data-choice="${j}">${choice.label}</button>`).join("")}
                    </div>
                    <div class="lesson-output" aria-live="polite" aria-atomic="true">
                        <div class="lesson-readout">${pixelArt}<div><span data-name></span><b></b></div></div>
                        <p></p>
                    </div>
                </section>`) + `
                <div class="deck-controls lesson-controls">
                    <button type="button" class="deck-start lesson-next">${last ? "Завершить" : "К вопросу"}</button>
                </div>`;
            const output = card.querySelector(".lesson-output");
            const choices = card.querySelectorAll("[data-choice]");
            const select = index => {
                this.exampleIndex = index;
                const example = s.choices[index];
                for (const [j, button] of choices.entries()) button.setAttribute("aria-pressed", String(j === index));
                output.querySelector("[data-name]").textContent = example.label;
                output.querySelector("b").textContent = example.value;
                output.querySelector("p").textContent = example.detail;
                drawCartridge(output.querySelector("canvas"), example.art, true);
            };
            select(this.exampleIndex);
            for (const [j, button] of choices.entries()) button.onclick = () => {
                if (this.exampleIndex === j) return;
                select(j);
                this.fx.sound("swipe");
                this.fx.haptic("light");
                if (!reducedMotion.matches) output.animate([{ transform: "translateY(3px)", opacity: .82 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "ease-out" });
            };
            card.querySelector(".lesson-next").onclick = () => { this.fx.sound("swipe"); this.fx.haptic("light"); if (last) this.finish(); else this.screen(i + 1); };
        } else {
            card.innerHTML = deckScreen(`
                <div class="lcd-meta">Ситуация</div><div class="lesson-case"><p>${s.situation}</p>${pixelArt}</div>
                <h2>${s.q}</h2>`) + `
                <p class="lesson-instruction">Выбери один ответ</p>
                <div class="lp-answers">${shuffle(s.a).map((answer, j) => `<button type="button" class="lesson-answer" data-ok="${answer === s.a[0]}"><i aria-hidden="true">${"АБВ"[j]}</i><span>${answer}</span></button>`).join("")}</div>
                <div class="lp-fb" role="status" hidden></div>
                <div class="deck-controls lesson-return"><button type="button" class="lesson-back">◀ К примеру</button></div>`;
            drawCartridge(card.querySelector("canvas"), s.art || this.step.id, true);
            card.querySelector(".lesson-back").onclick = () => this.screen(i - 1);
            for (const b of card.querySelectorAll("[data-ok]")) b.onclick = () => {
                const ok = b.dataset.ok === "true", fb = card.querySelector(".lp-fb");
                b.classList.add(ok ? "ok" : "bad");
                b.querySelector("i").textContent = ok ? "✓" : "×";
                this.fx.sound(ok ? "coin" : "hit"); this.fx.haptic(ok ? "success" : "error");
                if (!ok) this.mistake();
                fb.hidden = false;
                fb.dataset.result = ok ? "ok" : "retry";
                let action = "Выбрать снова";
                if (ok && !last) action = "Дальше";
                if (ok && last) action = this.isDone(this.step.id) ? "К темам" : `Забрать ${fmt(this.step.reward)} золота`;
                fb.innerHTML = `<b>${ok ? "Верно!" : "Попробуй ещё раз"}</b><p>${ok ? s.ok : s.err}</p><button class="deck-start">${action}</button>`;
                fb.querySelector("button").onclick = () => {
                    if (ok) { if (last) this.finish(); else this.screen(i + 1); }
                    else {
                        fb.hidden = true;
                        for (const answer of card.querySelectorAll("[data-ok]")) answer.disabled = answer === b || answer.classList.contains("bad");
                        card.querySelector("[data-ok]:enabled").focus();
                    }
                };
                for (const x of card.querySelectorAll("[data-ok]")) x.disabled = true;
                fb.querySelector("button").focus({ preventScroll: true });
                fb.scrollIntoView({ block: "nearest" });
            };
        }
        body.replaceChildren(card);
        body.scrollTop = 0;
        body.closest(".lp").scrollTop = 0;
        const title = card.querySelector("h2");
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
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
        if (first) this.selected = null;
        this.close(true);
        if (first && this.hub.current === "learn") {
            const receipt = $("learn-receipt");
            receipt.textContent = `✓ Пройдено: ${cartridgeTitle(s)} · +${fmt(s.reward)} золота`;
            receipt.hidden = false;
        }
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
        if (this.hub.current === "learn") {
            this.render();
            $("learn-start").focus({ preventScroll: true });
        }
    }

    // «Урок за минуту» на экране после забега: следующий непройденный урок — компактная строка с наградой и кнопкой;
    // всё пройдено — повторение: вопрос из случайного урока прямо на карточке
    overCard(el) {
        if (!el) return;
        const i = LEARN.steps.findIndex((s, k) => !this.isDone(s.id) && this.open(k));
        const s = LEARN.steps[i];
        if (s) {
            const first = s.screens?.[0];
            const sub = first ? first.title : s.sub;
            const cta = s.kind === "game" ? "Сыграть" : "Пройти";
            el.classList.remove("ol-quiz");
            el.innerHTML = `<div class="ol-top">
                    <span class="ol-kicker">Урок за минуту</span>
                    <span class="ol-reward"><svg class="ico-usdt" aria-hidden="true"><use href="#ico-usdt"/></svg>+${fmt(s.reward)}</span>
                </div>
                <div class="ol-main">
                    <div class="ol-copy"><b>${s.title}</b><p>${sub}</p></div>
                    <button class="ol-go" type="button"><span>${cta}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></button>
                </div>`;
            const openLesson = async () => {
                await this.hub.game.toMenu();
                this.hub.tab("learn");
                this.start(s);
            };
            el.querySelector(".ol-go").onclick = (e) => { e.stopPropagation(); openLesson(); };
            el.onclick = openLesson;
        } else {
            const pool = LEARN.steps.filter((x) => x.kind === "lesson"), l = pool[Math.floor(Math.random() * pool.length)], q = l.screens.find((x) => x.q);
            el.classList.add("ol-quiz");
            el.onclick = null;
            el.innerHTML = `<div class="ol-top"><span class="ol-kicker">Повторим за минуту · ${l.title}</span></div>
                <p class="ol-sit">${q.situation}</p>
                <b class="ol-q">${q.q}</b>
                <div class="ol-a">${shuffle(q.a).map((a) => `<button class="ol-opt" type="button" data-ok="${a === q.a[0]}">${a}</button>`).join("")}</div>
                <p class="ol-fb" hidden></p>`;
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
