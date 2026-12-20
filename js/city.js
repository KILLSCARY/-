// Вкладки NS Store: «Ночная смена» и промокоды. Числа и правила — js/meta-rules.mjs, ответы — js/meta-client.js.
import { META, shiftLevel, shiftPayout } from "./meta-rules.mjs";
import { prize } from "./prize.js";
import { tg } from "./tg.js";
import { NS_STORE_URL } from "./config.js";
import { metaApi } from "./meta-client.js";

const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

// ---- ночная смена ----
export function renderShift(hub, box) {
    const m = hub.meta, lvl = shiftLevel(m.shift.lvl), next = META.shift.levels[(m.shift.lvl || 0) + 1];
    const now = Date.now(), age = now - m.shift.at, early = m.shift.at && age < META.shift.minMs;
    const nikita = hub.game.heroId === "nikita" && (!prize.online || hub.p.data.heroes.includes("nikita"));
    const { fill, usdt, nss, limited } = shiftPayout(m, now, nikita);
    const left = m.shift.at + META.shift.fullMs - now;
    box.innerHTML = "";
    const card = document.createElement("div");
    card.className = "shift-card";
    card.innerHTML = `<img class="shift-art" src="img/night-shift.webp?v=1" alt="">
        <h3>Ночная смена</h3>
        <p>${m.shift.at ? "Никита на смене. Когда заберёшь накопленное, начнётся следующая смена." : `Никита собирает золото и NSS, пока тебя нет. Забрать накопленное можно через ${META.shift.minMs / 60000} минут. Копилка заполнится за ${META.shift.fullMs / 3600000} часов.`}</p>
        ${m.shift.at ? `<div class="shift-row"><span>Копилка</span><span>${fill >= 1 ? "полная" : `${Math.round(fill * 100)}% · полная через ${Math.ceil(left / 3600000)} ч`}</span></div>
        <div class="shift-bar"><i style="width:${fill * 100}%"></i></div>
        <div class="shift-row shift-sum"><b>${num(usdt)} золота</b><b class="nss">${nss} NSS</b></div>
        ${limited ? "<p>Сумму NSS ограничивает остаток дневного лимита.</p>" : ""}` : ""}`;
    const go = document.createElement("button");
    go.className = "btn btn-main";
    go.textContent = !m.shift.at ? "Отправить на смену" : early ? `Забрать через ${Math.ceil((META.shift.minMs - age) / 60000)} мин` : "Забрать";
    go.disabled = !!early;
    go.onclick = async () => {
        go.disabled = true;
        const r = await metaApi.shift(hub.game.heroId);
        if (r.status !== 200) { go.disabled = false; return hub.toast("Не получилось, попробуй ещё раз"); }
        hub.meta = r.meta;
        if (r.usdt) hub.p.gift(r.usdt);
        hub.toast(r.started ? "Никита вышел на смену" : `+${num(r.usdt)} золота · +${r.nss} NSS`);
        hub.game.audio.play(r.started ? "swipe" : "chest");
        hub.render();
    };
    card.append(go);
    box.append(card);

    const up = document.createElement("div");
    up.className = "shift-up";
    if (next?.art) up.classList.add("has-art");
    up.innerHTML = `${next?.art ? `<img src="${next.art}" alt="">` : ""}<div><b>${next ? `Бак «${next.name}» для смены` : "Все баки твои"}</b><span>${next ? `Награда за смену: ×${lvl.mult} → ×${next.mult}.` : `Награда за смену ×${lvl.mult}`}</span></div>`;
    if (next) {
        const b = document.createElement("button");
        b.className = "btn-small btn-gold";
        b.textContent = `Купить бак за ${next.price} слитков`;
        const wallet = document.createElement("span");
        wallet.textContent = `Слитки: ${num(hub.p.cards)} · ${hub.p.cards < next.price ? `не хватает ${num(next.price - hub.p.cards)}` : `останется ${num(hub.p.cards - next.price)}`}`;
        up.querySelector("div").append(wallet);
        b.disabled = !!hub.shiftBuying || hub.p.cards < next.price;
        b.onclick = async () => {
            if (hub.shiftBuying || hub.p.cards < next.price) return;
            hub.shiftBuying = b.disabled = true;
            try {
                const r = await metaApi.shiftUp((m.shift.lvl || 0) + 1);
                if (typeof r?.cards === "number") hub.p.setCards(r.cards);
                if (r?.status !== 200) return hub.toast(r?.error === "not_enough" ? "Не хватает слитков" : "Покупку подтвердить не удалось. Попробуй ещё раз.");
                if (!prize.online && !r.already) hub.p.payCards(next.price);
                hub.meta = r.meta;
                hub.toast(r.already ? "Этот бак уже куплен" : `Куплен бак «${next.name}». Слитки: −${next.price}, остаток ${num(hub.p.cards)}`);
                if (!r.already) hub.game.audio.play("buy");
            } catch {
                hub.toast("Не удалось проверить покупку. Попробуй ещё раз.");
            } finally {
                hub.shiftBuying = false;
                hub.render();
            }
        };
        up.append(b);
    }
    box.append(up);
}

// ---- промокоды: единственное, на что тратятся NSS ----
export function renderPromos(hub, box) {
    const m = hub.meta, last = m.promos.filter((x) => !x.race).pop(), now = Date.now();
    const wait = last ? last.at + META.promoEveryMs - now : 0;
    box.innerHTML = "";
    const intro = document.createElement("div");
    intro.className = "promo-intro";
    intro.innerHTML = `<b class="nss">${m.nss} NSS</b><p>${META.promosOpen ? "Промокод даёт скидку в NS Store и действует 72 часа. Новый можно взять через неделю." : "Обмен NSS на промокоды пока закрыт. Здесь можно посмотреть цены и накопить NSS за забеги, смену и Кейс недели."}</p>`;
    box.append(intro);
    for (const p of META.promos) {
        const row = document.createElement("div");
        row.className = "promo-row";
        row.innerHTML = `<div><b>Скидка ${p.off}% на добавки в магазине НЕ СУЩИЙ STORE</b><i><u style="width:${Math.min(100, m.nss / p.nss * 100)}%"></u></i></div>`;
        const b = document.createElement("button");
        b.className = "btn-small btn-gold";
        b.textContent = `${p.nss} NSS`;
        b.disabled = !META.promosOpen || m.nss < p.nss || wait > 0;
        b.onclick = async () => {
            const r = await metaApi.promo(p.id);
            if (r.status !== 200) return hub.toast(r.error === "wait" ? "Новый код — через неделю после прошлого" : r.error === "not_enough" ? "Не хватает NSS" : "Не получилось, попробуй ещё раз");
            hub.meta = r.meta;
            hub.game.audio.play("record");
            hub.toast(`Твой код: ${r.promo.code}`);
            hub.render();
        };
        row.append(b);
        box.append(row);
    }
    if (!META.promosOpen) {
        box.insertAdjacentHTML("beforeend", `<div class="promo-code"><div><b>NSS-******</b><span>Скоро недельные промокоды</span></div></div>`);
        return;
    }
    if (wait > 0) box.insertAdjacentHTML("beforeend", `<p class="sheet-sub">Следующий код — через ${Math.ceil(wait / 864e5)} дн.</p>`);
    for (const p of [...m.promos].reverse()) {
        const on = p.until > now, c = document.createElement("div");
        c.className = `promo-code${on ? "" : " off"}`;
        const wrap = document.createElement("div");
        const codeEl = document.createElement("b"); codeEl.textContent = String(p.code || "");
        const infoEl = document.createElement("span");
        infoEl.textContent = `${p.race ? `Гонка недели, ${p.place} место · на БАДы · ` : ""}Скидка ${p.off}% · ${on ? `осталось ${Math.ceil((p.until - now) / 3600000)} ч` : "срок вышел"}`;
        wrap.append(codeEl, infoEl);
        c.append(wrap);
        if (on && !p.race) { // код гонки пока скрыт — использовать нечего
            const copy = document.createElement("button");
            copy.className = "btn-small";
            copy.textContent = "Использовать";
            copy.onclick = () => { navigator.clipboard?.writeText(p.code).catch(() => {}); hub.toast("Код скопирован — назови его менеджеру"); tg.open(NS_STORE_URL); };
            c.append(copy);
        }
        box.append(c);
    }
}
