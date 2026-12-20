import { FIGHTERS, STORIES } from "./config.js";
import { STORY_ROUTES } from "./story-routes.mjs";
import { tg } from "./tg.js";

export function showStoryRoute(game, chapterId, onFinish, { preview = false, onExit } = {}) {
    const chapter = STORY_ROUTES[chapterId];
    const screen = document.getElementById("story-route");
    const title = screen.querySelector("#route-title");
    const actions = screen.querySelector("#route-actions");
    const story = screen.querySelector(".route-story");
    const review = screen.querySelector("#route-review");
    const profile = game.profile;
    const saved = preview ? null : profile.data.storyRouteDraft;
    let route = chapterId === 1 ? chapter.routes.find(r => r.id === "station")
        : saved?.chapter === chapterId && chapter.routes.find(r => r.id === saved.route);
    let choice = route && route.choices.find(c => c.id === saved?.choice);
    let step = route?.steps?.includes(saved?.step) ? saved.step : null;
    let frame = null;
    let active = true;
    let airFinished = false;
    let lastTap;

    const portrait = chapter.portrait || FIGHTERS[STORIES.find(s => s.id === chapterId).opponent].portrait;
    screen.querySelector("#route-portrait").src = portrait;
    screen.querySelector("#route-place").textContent = preview ? `Просмотр · ${chapter.location}` : `Глава ${chapterId} · ${chapter.location}`;
    screen.querySelector('[data-route-action="menu"]').textContent = preview && onExit ? "К настройкам" : "В меню";
    const speaker = screen.querySelector("#route-speaker");
    const memory = screen.querySelector("#route-memory");
    memory.textContent = chapter.callbacks?.[profile.data.storyRoutes?.[chapterId - 1]?.route] || "";
    const calculation = !preview && chapterId === 2 && game.cordonReview?.text;
    review.querySelector("p").textContent = calculation || "";
    review.open = false;

    function save() {
        if (preview) return;
        profile.data.storyRouteDraft = { chapter: chapterId, route: route?.id || null, choice: choice?.id || null };
        if (route?.activity && step) profile.data.storyRouteDraft.step = step;
        profile.save();
    }

    const nav = screen.querySelector(".route-nav");
    const returnButton = document.createElement("button");
    returnButton.type = "button";
    returnButton.textContent = "К выбору";
    returnButton.dataset.routeAction = "paths";

    function readSafeArea() {
        const cs = getComputedStyle(document.documentElement);
        const px = (v) => parseFloat(v) || 0;
        const cTop = px(cs.getPropertyValue("--tg-content-safe-area-inset-top"));
        const sTop = px(cs.getPropertyValue("--tg-safe-area-inset-top"));
        const sBot = px(cs.getPropertyValue("--tg-safe-area-inset-bottom"));
        return { top: Math.round(cTop + sTop), bottom: Math.round(sBot) };
    }

    function pushSafeArea() {
        if (!frame?.contentWindow) return;
        const sa = readSafeArea();
        try { frame.contentWindow.postMessage({ type: "safe-area", top: sa.top, bottom: sa.bottom }, location.origin); } catch {}
    }

    function unmountActivity() {
        window.removeEventListener("resize", pushSafeArea);
        frame?.remove();
        frame = null;
        returnButton.remove();
        screen.classList.remove("with-activity", "fullscreen-activity");
        screen.removeAttribute("aria-label");
        screen.setAttribute("aria-labelledby", "route-title");
    }

    function openActivity() {
        const url = new URL("scenes/" + route.activity + "/index.html", document.baseURI);
        url.searchParams.set("play", "1");
        if (preview) url.searchParams.set("preview", "1");
        if (step) url.searchParams.set("step", step);
        const sa = readSafeArea();
        if (sa.top) url.searchParams.set("safeTop", String(sa.top));
        if (sa.bottom) url.searchParams.set("safeBottom", String(sa.bottom));
        frame = document.createElement("iframe");
        frame.id = "chapter-activity";
        frame.title = route.label;
        frame.src = url.href;
        frame.addEventListener("load", pushSafeArea);
        window.addEventListener("resize", pushSafeArea);
        screen.classList.add("with-activity");
        if (route.activity === "station") screen.classList.add("fullscreen-activity");
        screen.removeAttribute("aria-labelledby");
        screen.setAttribute("aria-label", route.label);
        if (route.activity !== "station") nav.insertBefore(returnButton, nav.lastElementChild);
        nav.parentElement.append(frame);
        frame.focus({ preventScroll: true });
    }

    function receive(event) {
        if (!active || !frame || event.origin !== location.origin || event.source !== frame.contentWindow) return;
        const message = event.data;
        if (message?.type === "chapter-exit") return menu();
        if (message?.type === "chapter-step" && route.steps.includes(message.step)) {
            if (airFinished) return;
            if (step !== message.step) {
                step = message.step;
                save();
            }
            // Игрок уже увидел итог. Закрытие эфира и анкета не являются условиями победы.
            if (!preview && route.id === "station" && step === "pair-result") {
                airFinished = true;
                onFinish({ route: route.id, outcome: "paired", inAir: true });
            }
        } else if (message?.type === "chapter-complete") {
            const finish = route.choices.find(c => c.id === message.outcome && c.atStep === step && c.success);
            if (!finish) return;
            close();
            onFinish({ route: route.id, outcome: finish.id, openLead: !!message.openLead, openScanner: !!message.openScanner });
        }
    }

    function button(type, value, label, note, className) {
        const b = document.createElement("button");
        b.type = "button";
        b.dataset[type] = value;
        b.textContent = label;
        if (className) b.className = className;
        if (note) {
            const small = document.createElement("small");
            small.textContent = note;
            b.append(small);
        }
        actions.append(b);
    }

    function render() {
        unmountActivity();
        if (route?.activity) return openActivity();
        speaker.textContent = choice ? "Что получилось" : route ? "Твоё решение" : chapter.speaker;
        title.textContent = route ? route.label : chapter.title;
        screen.querySelector("#route-text").textContent = choice ? choice.outcome : route ? route.scene : chapter.intro;
        memory.hidden = !!route || !memory.textContent;
        review.hidden = !!route || !calculation;
        actions.replaceChildren();
        if (choice) {
            if (choice.success) {
                const finish = preview ? "Закрыть просмотр" : chapterId === 3 ? "Завершить сезон" : "Завершить главу";
                button("routeAction", "continue", finish, "", "route-next");
            } else {
                button("routeAction", "retry", "Попробовать другое решение", "", "route-next");
                button("routeAction", "paths", "Выбрать другой путь", "", "route-back");
            }
        } else if (route) {
            for (const c of route.choices) button("choice", c.id, c.label);
            button("routeAction", "paths", "К выбору пути", "", "route-back");
        } else {
            for (const r of chapter.routes) button("route", r.id, r.label, r.teaser, r.activity ? "route-next" : "");
        }
        screen.scrollTop = 0;
        story.classList.remove("route-enter");
        void story.offsetWidth;
        story.classList.add("route-enter");
        title.focus({ preventScroll: true });
    }

    function close() {
        if (!active) return;
        active = false;
        unmountActivity();
        window.removeEventListener("message", receive);
        screen.removeEventListener("click", click);
        window.removeEventListener("keydown", keydown);
        tg.backButton(false);
        screen.hidden = true;
    }
    function menu() {
        if (!active) return;
        close();
        if (onExit) onExit();
        else game.toMenu();
    }
    function keydown(event) {
        if (event.key === "Escape" || event.key === "Backspace") {
            event.preventDefault();
            menu();
        }
    }
    function click(event) {
        const b = event.target.closest("button");
        if (!active || !b) return;
        // Два тапа в одной точке не должны выбрать ещё и ответ на следующем экране.
        if (event.detail && lastTap && event.timeStamp - lastTap.time < 360 &&
            Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 16) return;
        lastTap = event.detail ? { time: event.timeStamp, x: event.clientX, y: event.clientY } : null;
        const action = b.dataset.routeAction;
        if (action === "menu") return menu();
        if (action === "continue" && choice?.success) {
            close();
            return onFinish({ route: route.id, outcome: choice.id });
        }
        if (b.dataset.route) {
            route = chapter.routes.find(r => r.id === b.dataset.route);
            choice = null;
            step = null;
        } else if (b.dataset.choice) {
            choice = route?.choices.find(c => c.id === b.dataset.choice);
        } else if (action === "paths") {
            route = null;
            choice = null;
            step = null;
        } else if (action === "retry") {
            choice = null;
        } else return;
        save();
        tg.haptic(choice ? (choice.success ? "success" : "light") : "light");
        render();
    }

    game.show("story-route");
    screen.addEventListener("click", click);
    window.addEventListener("message", receive);
    window.addEventListener("keydown", keydown);
    tg.backButton(menu);
    render();
    return close;
}
