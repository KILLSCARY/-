// Заявка на разбор: заполняется в игре, сервер сам отправляет её в чат менеджеров через специального бота.
// Очки за заявку выдаются после подтверждения записи в очередь или доставки в Telegram.
// env: LEADS_BOT_TOKEN — бот для заявок (если не задан — BOT_TOKEN игры), LEADS_CHAT_ID — чат/группа менеджеров
// (бота туда нужно добавить), LEADS_COOLDOWN_SEC — не чаще одной заявки за столько секунд (по умолчанию 10 мин).
import { score, RATING } from "./rating.mjs";

const esc = (s) => String(s ?? "").replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]);
const clip = (s, n) => String(s ?? "").trim().slice(0, n);
const num = (v, d) => (v != null && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : d);

export function leadText(who, b) {
    const u = who.user || {};
    const name = [u.first_name, u.last_name].filter(Boolean).join(" ") || "Игрок";
    const lines = [
        "<b>🎯 Заявка на разбор — «Покоритель Московской Биржи»</b>",
        `<b>Кто:</b> <a href="tg://user?id=${who.id}">${esc(name)}</a>${u.username ? ` (@${esc(u.username)})` : ""} · id ${who.id}`,
        `<b>Связь:</b> ${esc(clip(b.contact, 80)) || "—"}`,
    ];
    if (b.note) lines.push(`<b>Комментарий:</b> ${esc(clip(b.note, 400))}`);
    const ak = Array.isArray(b.anketa) ? b.anketa.filter(Array.isArray).slice(0, 8) : [];
    if (ak.length) lines.push("<b>Анкета:</b>", ...ak.map(([q, a]) => `• ${esc(clip(q, 80))} — ${esc(clip(a, 80))}`));
    const ph = Array.isArray(b.phrases) ? b.phrases.slice(0, 10).map((x) => clip(x, 40)).filter(Boolean) : [];
    if (ph.length) lines.push(`<b>Кодовые фразы:</b> ${esc(ph.join(", "))}`);
    if (b.code) lines.push(`<b>Код типа:</b> ${esc(clip(b.code, 20))}`);
    if (b.progress) lines.push(`<b>Прогресс:</b> ${esc(clip(b.progress, 120))}`);
    if (b.knowledge) lines.push(`<b>Знания (Тренажёр):</b> ${esc(clip(b.knowledge, 240))}`);
    return lines.join("\n");
}

async function sendTelegramLead(token, chat, text, fetchImpl) {
    const opts = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true }),
    };
    if (typeof AbortSignal?.timeout === "function") opts.signal = AbortSignal.timeout(4500);
    const r = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, opts);
    const j = await r.json().catch(() => ({}));
    return { ok: Boolean(j?.ok), code: Number(j?.error_code || r?.status || 0), retryAfter: Number(j?.parameters?.retry_after || 0) };
}

export async function handleLead(body, who, { store, env = process.env, now = Date.now(), fetchImpl = fetch, fullAnketa = false }) {
    const token = env.LEADS_BOT_TOKEN || env.BOT_TOKEN, chat = env.LEADS_CHAT_ID?.trim();
    // До настройки чата принимаем только полные анкеты в постоянную очередь.
    // drainLeads подставит адрес чата из настроек в момент доставки.
    if (!token || (!chat && (!fullAnketa || store.kind !== "redis" || !store.leadSave))) {
        return { status: 503, json: { error: "leads_off" } };
    }
    if (!clip(body.contact, 80)) return { status: 400, json: { error: "no_contact" } };
    const cd = num(env.LEADS_COOLDOWN_SEC, 600);
    if (!(await store.leadGate(who.id, now, cd))) return { status: 429, json: { error: "too_often" } };

    // Сначала надёжно сохраняем заявку в outbox-очередь Redis — при 429 (>20/мин в группу Telegram) лид НЕ потеряется
    const leadId = `${who.id}:${now}:${Math.random().toString(36).slice(2, 7)}`;
    const text = leadText(who, body);
    const record = JSON.stringify({ id: leadId, tgId: who.id, at: now, chat, text });
    let saved = false;
    if (store.leadSave) {
        try {
            await store.leadSave(leadId, record, fullAnketa ? who.id : null, now);
            saved = true;
        } catch (err) {
            console.error("[leads] leadSave failed:", err?.message || err);
        }
    }

    let sent = { ok: false, code: 0, retryAfter: 0 };
    if (chat) {
        try {
            sent = await sendTelegramLead(token, chat, text, fetchImpl);
        } catch (err) {
            console.error("[leads] sendMessage failed:", err?.message || err);
        }
    }

    if (sent.ok) {
        if (!saved && fullAnketa) await store.taskOnce(who.id, "anketa:accepted", now);
        await store.leadDelivered?.(leadId).catch?.(() => {});
        const fresh = await store.taskOnce(who.id, "razbor", now);
        if (fresh) await score(store, who, RATING.tasks.razbor, "tasks");
        return { status: 200, json: { ok: true, points: fresh ? RATING.tasks.razbor : 0 } };
    }

    // Если заявка сохранена в Redis — не теряем её и не заставляем игрока слать дубликаты: cron доставит с паузой
    if (saved) {
        if (chat) console.error("[leads] Telegram unavailable/429 (code=" + sent.code + "), lead safely queued:", leadId);
        const fresh = await store.taskOnce(who.id, "razbor", now);
        if (fresh) await score(store, who, RATING.tasks.razbor, "tasks");
        return { status: 200, json: { ok: true, queued: true, points: fresh ? RATING.tasks.razbor : 0 } };
    }

    await store.leadGate(who.id, 0, 0, true);
    if (!chat) return { status: 503, json: { error: "queue_unavailable" } };
    return { status: 502, json: { error: "send_failed" } };
}

// Фоновый разбор отложенных заявок (запускает cron): до limit штук за запуск, стоп при 429 без потерь
export async function drainLeads({ store, env = process.env, limit = 15, fetchImpl = fetch }) {
    const token = env.LEADS_BOT_TOKEN || env.BOT_TOKEN, chat = env.LEADS_CHAT_ID?.trim();
    if (!token || !chat || !store?.leadQueuePop) return { drained: 0, skipped: 0, requeued: 0 };
    const batch = await store.leadQueuePop(limit);
    let drained = 0, skipped = 0, requeued = 0;
    for (let i = 0; i < batch.length; i++) {
        const raw = batch[i];
        let item;
        try { item = JSON.parse(raw); } catch { skipped++; continue; }
        if (!item?.id || !item?.text) { skipped++; continue; }
        if (await store.leadIsDelivered?.(item.id)) { skipped++; continue; }
        let res = { ok: false, code: 0 };
        try {
            res = await sendTelegramLead(token, item.chat || chat, item.text, fetchImpl);
        } catch (err) {
            console.error("[leads:drain] send error:", err?.message || err);
        }
        if (res.ok) {
            await store.leadDelivered?.(item.id).catch?.(() => {});
            drained++;
        } else {
            // Возвращаем текущую и все оставшиеся из батча в начало очереди и останавливаемся до следующего тика
            for (let j = batch.length - 1; j >= i; j--) {
                await store.leadQueueRequeue?.(batch[j]);
                requeued++;
            }
            console.error("[leads:drain] stopped on Telegram code=" + res.code + ", requeued=" + requeued);
            break;
        }
    }
    return { drained, skipped, requeued };
}
