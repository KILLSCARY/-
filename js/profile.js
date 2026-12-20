// Профиль игрока: кошелёк (USDT; старые TRX пересчитаны ×300 при загрузке), всё заработанное (по нему идут главы), купленные герои,
// добавки на следующий забег, прокачка. Хранится через tg.js.

import { CLIENT_TYPES, CHAPTERS, HERO_UNLOCKS, SETS, BOOSTS, BOOST_LIMIT, UPGRADES, GRANTS, GORILLA_BONUS, BETA_ALL_HEROES, LEARN } from "./config.js";
// TRX, выданные бесплатно прежними начислениями (строки из GRANTS уже убраны): при пересчёте TRX → USDT не считаем
const GIFT_TRX = { "test-2026-10-28": 10000 };
import { tg } from "./tg.js";

const EMPTY = () => ({
    usdt: 0, trx: 0, earned: 0, cards: 0, cardPerks: {}, // cards — «Карты» (js/cards.js); cardPerks — купленное за Карты на следующий забег
    heroes: [],                                   // выкупленные (бесплатные в список не пишутся)
    next: Object.fromEntries(BOOSTS.map((b) => [b.id, 0])), // добавки, купленные на следующие забеги
    up: Object.fromEntries(Object.keys(UPGRADES).map((k) => [k, 1])), // уровни прокачки
    chests: 0,                                    // сундуки за боссов (бесплатное открытие кейса)
    story: 0,                                     // сколько сюжетов пройдено (бой 1 на 1)
    beaten: null,                                 // сколько боссов глав побеждено (null — старый профиль, см. load)
    sets: [],                                     // открытые наборы (действуют SET_RUNS забегов, выдаются один раз)
    daily: { day: 0, last: "" },                  // ежедневный вход: день серии, дата последней награды
    guideVersion: 0,                             // просмотрен или пропущен комикс Гориллы
    trial: null,                                  // герой на пробу: { id, until }
});

// В прежней версии было шесть глав; сюжетные победы уже хранились отдельно от их числа.
function migrateStory(d) {
    if (d.storyVersion === 2) return;
    const oldPhrases = ["ПЕРВЫЙ ШАГ", "ИНВЕСТИЦИЯ", "Я СМОГУ", "СЕЙЧАС", "СИСТЕМА", "ВОРОНКА ПРОЙДЕНА"];
    const count = Math.max(0, Math.min(6, Number(d.beaten) || 0));
    d.legacyPhrases = [...new Set([...(d.legacyPhrases || []), ...oldPhrases.slice(0, count)])];
    const won = Math.min(3, Math.max(0, Number(d.story) || 0, d.mizBeaten ? 1 : 0, d.exam ? 3 : 0));
    d.story = won;
    d.beaten = won;
    d.storyVersion = 2;
}

export class Profile {
    constructor() {
        this.data = EMPTY();
        this.load(tg.localProfile());
        // Пока облачная копия не прочитана, сохраняем только в телефон. Облако свежее того, с чем мы стартовали, —
        // берём его, но то, что игрок успел заработать и купить за это время, переносим поверх.
        this.synced = false;
        this.cloudBase = JSON.parse(JSON.stringify(this.data)); // старые WebView iOS без structuredClone
        this.retryCloud();
    }

    retryCloud() {
        if (this.synced || this.readingCloud) return this.ready;
        this.readingCloud = true;
        this.ready = tg.cloudProfile().then((cloud) => {
            // Ошибка/таймаут Telegram: оставляем локальную игру и повторяем синк с backoff (5с → 15с → 45с)
            if (cloud === undefined) {
                const attempt = this.cloudRetries || 0;
                if (attempt < 3) {
                    this.cloudRetries = attempt + 1;
                    clearTimeout(this.cloudRetryT);
                    this.cloudRetryT = setTimeout(() => this.retryCloud(), [5000, 15000, 45000][attempt]);
                }
                return;
            }
            clearTimeout(this.cloudRetryT);
            const start = this.cloudBase;
            this.synced = true;
            if ((cloud?.t || 0) > (start.t || 0)) {
                const mine = this.data;
                this.load(cloud);
                if (mine.t !== start.t) {
                    this.carry(start, mine);
                    this.save();
                } else if (this.mergeBossProgress(mine)) this.save();
                else tg.saveProfile(this.data, { cloud: false });
            } else if (this.mergeBossProgress(cloud) || this.data.t !== cloud?.t) this.save();
            // разовые начисления — только после облака: отметка о выданном могла прийти оттуда (другой телефон)
            this.granted = this.applyGrants();
            this.cloudBase = null;
        }).finally(() => { this.readingCloud = false; });
        return this.ready;
    }

    // разовые начисления из GRANTS, которых этот аккаунт ещё не получал; возвращает выданные. Валюта одна — USDT
    // (trx и gems у старых начислений — только для истории, см. load)
    applyGrants() {
        const got = (this.data.grants ||= []);
        const fresh = GRANTS.filter((g) => !got.includes(g.id));
        for (const g of fresh) {
            this.data.usdt += g.usdt || 0;
            got.push(g.id);
        }
        if (fresh.length) this.save();
        return fresh;
    }

    load(saved) { // пересчёт TRX → USDT разовый: после него trx = 0 и уходит в облако
        if (saved) this.data = { ...EMPTY(), ...saved, next: { ...EMPTY().next, ...saved.next }, up: { ...EMPTY().up, ...saved.up } };
        // TRX больше нет — остаток в USDT по ×300. Подарочные TRX тестового начисления (GIFT_TRX) не считаем:
        // иначе 10 000 тестовых TRX превратились бы ещё в 3 000 000 USDT
        if (this.data.trx > 0) {
            const gifted = (this.data.grants || []).reduce((s, id) => s + (GIFT_TRX[id] || 0), 0);
            this.data.usdt += Math.max(0, this.data.trx - gifted) * 300;
            this.data.trx = 0;
        }
        migrateStory(this.data);
    }

    // У победы несколько необратимых шагов. Снимок с более новым временем может ещё
    // не содержать серверного ответа, который успел получить другой телефон.
    mergeBossProgress(other) {
        if (!other) return false;
        const d = this.data;
        let changed = false;
        for (const chapter of [1, 2, 3]) {
            const source = other.bossSync?.[chapter];
            if (!source) continue;
            const local = ((d.bossSync ||= {})[chapter] ||= {});
            if (source.won && !local.won && other.story >= chapter && d.story < chapter) {
                d.story = chapter;
                d.beaten = Math.max(d.beaten || 0, chapter);
                if (other.mizBeaten) d.mizBeaten = true;
                if (chapter === 3 && other.exam) d.exam = true;
                if (d.storyBoss <= chapter) delete d.storyBoss;
                if (d.storyRouteDraft?.chapter <= chapter) delete d.storyRouteDraft;
                if (other.storyRoutes?.[chapter]) (d.storyRoutes ||= {})[chapter] = { ...other.storyRoutes[chapter] };
            }
            if (source.gold > 0 && !d.bossPaid?.[chapter]) {
                d.usdt += source.gold;
                (d.bossPaid ||= {})[chapter] = 1;
                changed = true;
            }
            if (source.air && other.exam && !d.exam) {
                d.exam = true;
                d.mizBeaten = true;
                d.story = Math.max(1, d.story || 0);
                d.beaten = Math.max(1, d.beaten || 0);
                if (other.storyRoutes?.[1]) (d.storyRoutes ||= {})[1] = { ...other.storyRoutes[1] };
                delete d.storyBoss;
                delete d.storyRouteDraft;
                changed = true;
            }
            for (const field of ["started", "runAck", "won", "bossAck", "rewardAck", "air", "airAck", "gold"]) {
                if (source[field] && !local[field]) {
                    local[field] = source[field];
                    changed = true;
                }
            }
        }
        if (other.place > 0 && !d.place) {
            d.place = other.place;
            d.left = other.left;
            delete d.placeClaim;
            changed = true;
        } else if (!d.place && other.placeClaim && (!d.placeClaim || other.placeClaim === "soldOut") && d.placeClaim !== other.placeClaim) {
            d.placeClaim = other.placeClaim;
            changed = true;
        }
        return changed;
    }

    creditBoss(chapter, amount) {
        const d = this.data;
        if (d.bossPaid?.[chapter]) return false;
        (d.bossPaid ||= {})[chapter] = 1;
        ((d.bossSync ||= {})[chapter] ||= {}).gold = amount;
        d.usdt += amount;
        this.save();
        return true;
    }

    // Переносим локальные изменения поверх более свежего облачного профиля.
    // Не теряем сюжет, анкету, ежедневную награду и проверки действий при слиянии.
    carry(was, now) {
        if (now.t === was.t) return;
        migrateStory(now);
        const d = this.data;
        d.beaten = Math.max(d.beaten || 0, now.beaten || 0);
        d.story = Math.max(d.story || 0, now.story || 0);
        d.exam = !!(d.exam || now.exam);
        if (now.mizBeaten) d.mizBeaten = true;
        if (now.storyBoss === d.story + 1) d.storyBoss = now.storyBoss;
        if (d.storyBoss && d.storyBoss <= d.story) delete d.storyBoss;
        if (now.storyRoutes) d.storyRoutes = { ...now.storyRoutes, ...d.storyRoutes };
        const draft = now.storyRouteDraft;
        if (draft && draft.chapter === d.storyBoss && JSON.stringify(draft) !== JSON.stringify(was.storyRouteDraft)) {
            d.storyRouteDraft = { ...draft };
        }
        if (d.storyRouteDraft?.chapter !== d.storyBoss) delete d.storyRouteDraft;
        if (now.afterPending !== was.afterPending) {
            if (now.afterPending) d.afterPending = now.afterPending;
            else if (d.afterPending === was.afterPending) delete d.afterPending;
        }
        d.guideVersion = Math.max(d.guideVersion || 0, now.guideVersion || 0);
        d.sets = [...new Set([...(d.sets || []), ...(now.sets || [])])];
        d.grants = [...new Set([...(d.grants || []), ...(now.grants || [])])];
        d.legacyPhrases = [...new Set([...(d.legacyPhrases || []), ...(now.legacyPhrases || [])])];
        d.storyIntros = { ...(d.storyIntros || {}), ...(now.storyIntros || {}) };
        d.phoneSceneSeen = !!(d.phoneSceneSeen || now.phoneSceneSeen);
        d.introSeen = !!(d.introSeen || now.introSeen);
        d.bestDist = Math.max(d.bestDist || 0, now.bestDist || 0);
        d.chapterScenes = { ...(d.chapterScenes || {}), ...(now.chapterScenes || {}) };
        // Остальные заработки и покупки переносим дельтой. Каждая выплата босса
        // добавляется отдельно по квитанции, иначе она может попасть в дельту дважды.
        let walletDelta = (now.usdt || 0) - (was.usdt || 0);
        for (const [chapter, sync] of Object.entries(now.bossSync || {})) {
            if (sync.gold && !was.bossSync?.[chapter]?.gold) walletDelta -= sync.gold;
        }
        this.mergeBossProgress(now);
        d.usdt = Math.max(0, d.usdt + walletDelta);
        for (const k of ["earned", "chests", "cards", "x2runs"]) {
            d[k] = Math.max(0, (d[k] || 0) + (now[k] || 0) - (was[k] || 0));
        }
        for (const id of Object.keys(d.next)) {
            d.next[id] = Math.max(0, (d.next[id] || 0) + (now.next?.[id] || 0) - (was.next?.[id] || 0));
        }
        for (const id of Object.keys(d.up)) d.up[id] = Math.max(d.up[id] || 1, now.up?.[id] || 1);
        d.heroes = [...new Set([...(d.heroes || []), ...(now.heroes || [])])];
        for (const k of ["tasksDone", "checked", "tried", "quiz", "bossPaid", "badges", "achClaimed"]) {
            if (!now[k]) continue;
            d[k] = { ...(d[k] || {}) };
            for (const [id, value] of Object.entries(now[k] || {})) if (value) d[k][id] = value;
        }
        for (const [key, value] of Object.entries(now.anketa || {})) {
            // Не перезаписываем более свежий ответ из облака значением, которое уже было в локальном снимке.
            if (JSON.stringify(value) !== JSON.stringify(was.anketa?.[key])) (d.anketa ||= {})[key] = value;
        }
        if (now.anketaOpen !== was.anketaOpen) d.anketaOpen = Boolean(now.anketaOpen);
        if (now.quests && JSON.stringify(now.quests) !== JSON.stringify(was.quests)) d.quests = { ...now.quests };
        if (now.word && JSON.stringify(now.word) !== JSON.stringify(was.word)) d.word = { ...now.word };
        if (now.cardPerks && JSON.stringify(now.cardPerks) !== JSON.stringify(was.cardPerks)) d.cardPerks = { ...(d.cardPerks || {}), ...now.cardPerks };
        if (now.tips) d.tips = { ...(d.tips || {}), ...now.tips };
        if (now.tipsOn !== was.tipsOn) d.tipsOn = now.tipsOn;
        d.walls = { ...(d.walls || {}) };
        for (const [type, stats] of Object.entries(now.walls || {})) {
            const before = was.walls?.[type] || { ok: 0, fail: 0 };
            const target = (d.walls[type] ||= { ok: 0, fail: 0 });
            target.ok = Math.max(0, target.ok || 0) + Math.max(0, (stats.ok || 0) - (before.ok || 0));
            target.fail = Math.max(0, target.fail || 0) + Math.max(0, (stats.fail || 0) - (before.fail || 0));
        }
        const nowDay = Date.parse(now.daily?.last || "");
        const cloudDay = Date.parse(d.daily?.last || "");
        if (Number.isFinite(nowDay) && (!Number.isFinite(cloudDay) || nowDay > cloudDay)) {
            d.daily = { ...now.daily };
        } else if (Number.isFinite(nowDay) && nowDay === cloudDay) {
            d.daily = { ...d.daily, day: Math.max(d.daily?.day || 0, now.daily?.day || 0) };
        }
        if (now.trial?.until > (d.trial?.until || 0)) d.trial = { ...now.trial };
        if (now.leadContact && now.leadContact !== was.leadContact) d.leadContact = now.leadContact;
        if (now.learn) {
            const a = (d.learn ||= {}), b = now.learn;
            // На обоих устройствах могли впервые закончить один урок до ответа Telegram.
            for (const step of LEARN.steps) {
                if (a.done?.[step.id] && b.done?.[step.id] && !was.learn?.done?.[step.id]) {
                    d.usdt = Math.max(0, d.usdt - step.reward);
                }
            }
            a.done = { ...(a.done || {}), ...(b.done || {}) };
            a.sent = { ...(a.sent || {}), ...(b.sent || {}) };
            a.mistakes = { ...(a.mistakes || {}) };
            for (const [id, k] of Object.entries(b.mistakes || {})) a.mistakes[id] = Math.max(a.mistakes[id] || 0, k);
            a.time = Math.max(a.time || 0, b.time || 0);
            if (b.opened) a.opened = Math.min(a.opened || b.opened, b.opened);
        }
    }

    save() {
        this.data.t = Math.max(Date.now(), (Number(this.data.t) || 0) + 1);
        tg.saveProfile(this.data, { cloud: this.synced });
    }

    get usdt() { return this.data.usdt; }
    get cards() { return this.data.cards || 0; }
    addCards(n) { this.data.cards = Math.max(0, (this.data.cards || 0) + n); this.save(); }
    setCards(n) { this.data.cards = Math.max(0, n | 0); this.save(); }
    payCards(n) { if (this.cards < n) return false; this.data.cards -= n; this.save(); return true; }

    // открыть набор: кладём его бусты в запас (SET_RUNS забегов) — один раз на профиль
    unlockSet(id) {
        const st = SETS.find((x) => x.id === id);
        if (!st || (this.data.sets ||= []).includes(id)) return false;
        this.data.sets.push(id);
        for (const [b, n] of Object.entries(st.give || {})) this.data.next[b] = (this.data.next[b] || 0) + n;
        if (st.x2runs) this.data.x2runs = (this.data.x2runs || 0) + st.x2runs;
        this.save();
        return true;
    }
    hasSet(id) { return (this.data.sets || []).includes(id); }

    // победа над боссом текущей главы: глава засчитана
    beatBoss() {
        const i = this.chapter().index;
        if (i >= CHAPTERS.length) return null;
        this.data.beaten = i + 1;
        this.data.chests = (this.data.chests || 0) + 1;
        if (CHAPTERS[i].final || this.data.exam) this.unlockSet("gberserk");
        for (const [id, u] of Object.entries(HERO_UNLOCKS)) if (u.act === "boss" && this.data.beaten >= u.chapter && !this.data.heroes.includes(id)) this.data.heroes.push(id);
        this.save();
        return i + 1;
    }
    // босс главы ждёт: цель главы набрана, а босс не побеждён
    bossReady() {
        const ch = this.chapter();
        return !ch.done && this.data.earned >= ch.goal;
    }

    // ежедневный вход: какой сегодня день серии и забрана ли награда
    dailyState() {
        const today = new Date().toDateString();
        const d = this.data.daily || { day: 0, last: "" };
        const yesterday = new Date(Date.now() - 864e5).toDateString();
        const day = d.last === today ? d.day : d.last === yesterday ? d.day % 7 + 1 : 1;
        return { day, claimed: d.last === today };
    }

    claimDaily() {
        const st = this.dailyState();
        if (st.claimed) return null;
        this.data.daily = { day: st.day, last: new Date().toDateString() };
        this.save();
        return st.day;
    }

    // герой на пробу (7-й день входа): считается выкупленным до until
    trialHero() {
        const t = this.data.trial;
        return t && t.until > Date.now() ? t.id : null;
    }

    // доход: в кошелёк и в «заработано за всё время». Глава засчитывается по цели (beatBoss).
    earn(usdt) {
        this.data.usdt += usdt;
        this.data.earned += usdt;
        // боссов глав больше нет: глава засчитывается, как только набрана её цель (финал — победой в сюжете)
        let ch = this.chapter(), done = null;
        // глава с боссом (CHAPTERS[].boss) засчитывается только победой в бою — сумма её не закрывает
        while (!ch.done && !CHAPTERS[ch.index].final && !CHAPTERS[ch.index].boss && this.data.earned >= ch.goal) { done = this.beatBoss(); ch = this.chapter(); }
        this.save();
        return done;
    }

    // стены-возражения: верные и неверные ответы по типам клиентов за всё время
    addWallStats(run) {
        const all = (this.data.walls ||= {});
        for (const [type, s] of Object.entries(run)) {
            const t = (all[type] ||= { ok: 0, fail: 0 });
            t.ok += s.ok;
            t.fail += s.fail;
        }
        if (Object.keys(run).length) this.save();
    }

    // Тема с наибольшей долей ошибок. Статистика прежнего банка остаётся в сохранении.
    weakType() {
        let best = null, worst = 0;
        for (const [type, s] of Object.entries(this.data.walls || {})) {
            if (!Object.hasOwn(CLIENT_TYPES, type) || type === "common" || !s.fail) continue;
            const k = s.fail / (s.ok + s.fail);
            if (k > worst) { worst = k; best = type; }
        }
        return best;
    }

    // кодовые фразы пройденных глав
    phrases() {
        const list = [...new Set([...(this.data.legacyPhrases || []), ...CHAPTERS.slice(0, this.chapter().index).map((c) => c.phrase).filter(Boolean)])];
        // старый экзамен (до боссов глав) сдан — его кодовое слово то же, что у финала
        const exam = CHAPTERS.find((c) => c.final)?.phrase;
        if (this.data.exam && exam && !list.includes(exam)) list.push(exam);
        return list;
    }

    // награда из кейса: в кошелёк, но не в «заработано» — главы двигают только забеги
    gift(usdt = 0) {
        this.data.usdt += usdt;
        this.save();
    }

    // списать цену; false — не хватает
    pay({ usdt = 0 }) {
        if (this.data.usdt < usdt) return false;
        this.data.usdt -= usdt;
        this.save();
        return true;
    }

    // текущая глава: index (0…), прогресс до её цели; после последней — финал
    chapter() {
        const e = this.data.earned;
        const index = Math.min(CHAPTERS.length, this.data.beaten || 0);
        const goal = CHAPTERS[Math.min(index, CHAPTERS.length - 1)].goal;
        return { index, name: CHAPTERS[Math.min(index, CHAPTERS.length - 1)].name, earned: e, goal, done: !!this.data.exam || index >= CHAPTERS.length };
    }

    owns(heroId) {
        if (tg.dev) return true;
        if ((BETA_ALL_HEROES && !HERO_UNLOCKS[heroId]?.exclusive) || this.trialHero() === heroId) return true; // эксклюзивы — только покупкой
        return !(heroId in HERO_UNLOCKS) || this.data.heroes.includes(heroId);
    }

    // открыть героя действием (подписка, приглашение, разбор); за босса — сам в beatBoss
    unlockHero(heroId) {
        const u = HERO_UNLOCKS[heroId];
        if (!u || this.data.heroes.includes(heroId) || u.act === "boss" || u.act === "all") return false;
        this.data.heroes.push(heroId);
        this.save();
        return true;
    }

    // бонусный герой Горилла: что из списка уже сделано (подписку и друга засчитывает сервер — data.checked)
    bonusSteps() {
        const d = this.data, t = d.tasksDone || {}, c = d.checked || {};
        const done = { story: !!d.exam, razbor: !!t.razbor, anketa: !!t.anketa, store: !!c.store, invite: !!c.invite };
        return GORILLA_BONUS.map((x) => ({ ...x, done: done[x.id] }));
    }

    // всё сделано — Горилла в команде. true — только что открыт (показать тост)
    bonusCheck() {
        if (this.data.heroes.includes("gorilla") || !this.bonusSteps().every((x) => x.done)) return false;
        this.data.heroes.push("gorilla");
        this.save();
        return true;
    }

    // забрать добавки на этот забег: по одной каждой купленной
    takeBoosts() {
        const taken = [];
        for (const b of BOOSTS) if (taken.length < BOOST_LIMIT && this.data.next[b.id] > 0) { this.data.next[b.id]--; taken.push(b); }
        if (taken.length) this.save();
        return taken;
    }

    addBoost(id, n = 1) {
        this.data.next[id] = (this.data.next[id] || 0) + n;
        this.save();
    }

    level(id) { return this.data.up[id] || 1; }

    levelUp(id) {
        const u = UPGRADES[id], lvl = this.level(id);
        if (lvl >= u.times.length) return false;
        this.data.up[id] = lvl + 1;
        this.save();
        return true;
    }
}
