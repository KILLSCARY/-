// Этот модуль загружается до Telegram и Three.js. Решение игрока можно принять
// сразу, а применить после подготовки сцены, профиля и выбранного героя.
import { showJournal } from "./journal.js";

export let activeJournal = null;

export function openJournal() {
    if (activeJournal) return activeJournal;
    let view, timer, watchdog, resolveClosed, delayed = false;
    const session = {
        action: null,
        ready: null,
        preparing: false,
        starting: false,
        get outro() { return view.outro; },
        closed: new Promise(resolve => { resolveClosed = resolve; }),
        slow() {
            if (activeJournal !== session) return;
            clearTimeout(timer);
            clearTimeout(watchdog);
            delayed = true;
            if (session.action) view.setStatus("Загрузка продолжается. Можно дождаться её или запустить игру заново.", true);
        },
        destroy() {
            if (activeJournal !== session) return;
            clearTimeout(timer);
            clearTimeout(watchdog);
            view.destroy();
            activeJournal = null;
            resolveClosed();
        },
    };
    const choose = (action) => {
        if (activeJournal !== session || session.starting || session.action === action) return;
        session.action = action;
        if (action === "run") window.game?.audio?.unlock();
        clearTimeout(timer);
        clearTimeout(watchdog);
        if (delayed) session.slow();
        else {
            timer = setTimeout(() => view.setStatus(action === "run" ? "Готовим трассу…" : "Открываем меню…"), 350);
            watchdog = setTimeout(session.slow, 15000);
        }
        session.ready?.();
    };
    view = showJournal({ onRun: () => choose("run"), onMenu: () => choose("menu") });
    activeJournal = session;
    return session;
}
