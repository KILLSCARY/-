import { STATS } from "./rating.mjs";
// Хранилище: Upstash Redis / Vercel KV по REST (env KV_REST_API_URL+KV_REST_API_TOKEN или
// UPSTASH_REDIS_REST_URL+UPSTASH_REDIS_REST_TOKEN); без них — память процесса (только для локальной разработки).
// Ключи: p2p:ev:<tgId> — hash событие → первая метка времени (мс); p2p:claim — hash tgId → место; p2p:taken — счётчик;
// p2p:rw:<tgId> — hash награда (boss:1, sign:1.4…) → «сумма:метка»; HSETNX — второй раз не выдаётся.
const CLAIM_LUA = `local p = redis.call('HGET', KEYS[1], ARGV[1])
if p then return {tonumber(p), 0} end
local n = tonumber(redis.call('GET', KEYS[2]) or '0')
if n >= tonumber(ARGV[2]) then return {0, 0} end
n = redis.call('INCR', KEYS[2])
redis.call('HSET', KEYS[1], ARGV[1], n)
return {n, 1}`;

// Фиксируем право на бонус одновременно с анкетой. При обрыве его найдёт запрос meta.
const SAVE_LEAD_LUA = `redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
redis.call('RPUSH', KEYS[2], ARGV[2])
if KEYS[3] then redis.call('HSETNX', KEYS[3], 'anketa:accepted', ARGV[3]) end
return 1`;

// p2p:cr:<tgId> — hash runId → «старт:сколько:последняя» (TTL), p2p:cards — hash tgId → баланс «Карт»
const CARD_GRANT_LUA = `local v = redis.call('HGET', KEYS[1], ARGV[1])
local bal = tonumber(redis.call('HGET', KEYS[2], ARGV[2]) or '0')
if not v then return {0, bal, 'no_run'} end
if tonumber(redis.call('GET', KEYS[3]) or '0') >= tonumber(ARGV[8]) then return {0, bal, 'day_limit'} end
local s, c, l = string.match(v, '(%d+):(%d+):(%d+)')
s = tonumber(s); c = tonumber(c); l = tonumber(l)
local now = tonumber(ARGV[3])
if now - s > tonumber(ARGV[7]) * 1000 then return {0, bal, 'no_run'} end
if c >= tonumber(ARGV[4]) then return {0, bal, 'run_limit'} end
if now - s < tonumber(ARGV[5]) * 1000 or (l > 0 and now - l < tonumber(ARGV[6]) * 1000) then return {0, bal, 'too_fast'} end
redis.call('HSET', KEYS[1], ARGV[1], s .. ':' .. (c + 1) .. ':' .. now)
bal = redis.call('HINCRBY', KEYS[2], ARGV[2], 1)
redis.call('INCR', KEYS[3]); redis.call('EXPIRE', KEYS[3], 172800)
return {1, bal, tostring(c + 1)}`;
// списать карты и положить перк — одним скриптом (KEYS[2] = p2p:pk:<id>)
const CARD_SPEND_LUA = `local b = tonumber(redis.call('HGET', KEYS[1], ARGV[1]) or '0')
local n = tonumber(ARGV[2])
if ARGV[4] == '1' and tonumber(redis.call('HGET', KEYS[2], ARGV[3]) or '0') > 0 then return {2, b} end
if b < n then return {0, b} end
local nb = redis.call('HINCRBY', KEYS[1], ARGV[1], -n)
if ARGV[3] and ARGV[3] ~= '' then redis.call('HINCRBY', KEYS[2], ARGV[3], 1) end
return {1, nb}`;
// старт забега: взять по одному каждого перка > 0 атомарно
const PERK_TAKE_LUA = `local out = {}
for i, k in ipairs(ARGV) do
  local v = tonumber(redis.call('HGET', KEYS[1], k) or '0')
  if v > 0 then redis.call('HINCRBY', KEYS[1], k, -1); table.insert(out, k) end
end
return out`;

// Карты из кейса: openId — один раз (SADD), не больше cap раз за сутки, +n к балансу — одним скриптом
const CASE_CARD_LUA = `local bal = tonumber(redis.call('HGET', KEYS[3], ARGV[2]) or '0')
if redis.call('SISMEMBER', KEYS[1], ARGV[1]) == 1 then return {0, bal, 'dup'} end
local d = tonumber(redis.call('GET', KEYS[2]) or '0')
if d >= tonumber(ARGV[4]) then return {0, bal, 'day_limit'} end
redis.call('SADD', KEYS[1], ARGV[1])
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[5]) or 604800)
redis.call('INCR', KEYS[2]); redis.call('EXPIRE', KEYS[2], 172800)
return {1, redis.call('HINCRBY', KEYS[3], ARGV[2], tonumber(ARGV[3])), 'ok'}`;

// p2p:meta:<id> — состояние игрока (api/_lib/meta.mjs): записать, только если значение не менялось с момента чтения
const META_CAS_LUA = `local v = redis.call('GET', KEYS[1])
if (v or '') ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1`;

const SHIFT_BUY_LUA = `local balance = tonumber(redis.call('HGET', KEYS[2], ARGV[3]) or '0')
if (redis.call('GET', KEYS[1]) or '') ~= ARGV[1] then return {409, balance} end
if balance < tonumber(ARGV[4]) then return {402, balance} end
balance = redis.call('HINCRBY', KEYS[2], ARGV[3], -tonumber(ARGV[4]))
redis.call('SET', KEYS[1], ARGV[2])
return {200, balance}`;

export function memoryStore() {
    const ev = new Map(), claims = new Map(), rw = new Map(), cr = new Map(), cards = new Map(), seenOpen = new Set(), caseDay = new Map(), pk = new Map();
    let taken = 0;
    const meta = new Map(), due = new Map(), promoIdx = new Map(), race = new Map();
    const lb = new Map(), lbr = new Map(), lbn = new Map(), lbp = new Map(), lbs = new Map(), tk = new Set(), leads = new Map(), refBy = new Map(), refs = new Map();
    const leadAll = new Map(), leadQ = [], leadSent = new Set(), subCache = new Map();
    return {
        kind: "memory",
        async once(key) { if (seenOpen.has(`o:${key}`)) return false; seenOpen.add(`o:${key}`); return true; },
        async promoIndex(code, id) { promoIdx.set(code, String(id)); },
        async promoOwner(code) { return promoIdx.get(code) || null; },
        // гонка недели: неделя → (игрок → NSS)
        async raceAdd(w, id, n, name, photo = "") { const m = race.get(w) || new Map(); race.set(w, m); m.set(String(id), (m.get(String(id)) || 0) + n); lbn.set(id, name); if (photo) lbp.set(id, photo); },
        async raceTop(w, n) { return [...(race.get(w) || [])].sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, nss], i) => ({ id, rank: i + 1, nss, name: lbn.get(id) || "Игрок", photo: lbp.get(id) || "" })); },
        async raceMe(w, id) { const m = race.get(w), nss = m?.get(String(id)); return nss ? { nss, rank: [...m.values()].filter((v) => v > nss).length + 1 } : { nss: 0, rank: 0 }; },
        async raceScores(w, ids) { return ids.map((id) => race.get(w)?.get(String(id)) || 0); },
        async metaGet(id) { return meta.get(String(id)) || null; },
        async metaCas(id, was, next) { if ((meta.get(String(id)) || null) !== was) return false; meta.set(String(id), next); return true; },
        async buyShift(id, was, next, price) {
            const balance = cards.get(id) || 0;
            if ((meta.get(String(id)) || null) !== was) return { status: 409, cards: balance };
            if (balance < price) return { status: 402, cards: balance };
            cards.set(id, balance - price);
            meta.set(String(id), next);
            return { status: 200, cards: balance - price };
        },
        async shiftDue(id, at) { due.set(String(id), at); },
        async shiftDueList(now, n) { return [...due].filter(([, at]) => at <= now).slice(0, n).map(([id]) => id); },
        async shiftDueDel(id) { due.delete(String(id)); },
        // рейтинг (api/_lib/rating.mjs)
        async lbAdd(id, pts, name, stat, n = 1, photo = "") { lb.set(id, (lb.get(id) || 0) + pts); lbn.set(id, name); if (photo) lbp.set(id, photo); else lbp.delete(id); if (stat) lbs.set(`${id}:${stat}`, (lbs.get(`${id}:${stat}`) || 0) + n); },
        async lbName(id, name, photo = "") { if (!lbr.has(id)) return; lbn.set(id, name); if (photo) lbp.set(id, photo); else lbp.delete(id); },
        async lbTop(n) {
            return [...lbr].sort((a, b) => b[1] - a[1]).slice(0, n)
                .map(([id, score], i) => ({ id, rank: i + 1, score, name: lbn.get(id) || "Игрок", photo: lbp.get(id) || "", ...Object.fromEntries(STATS.map((s) => [s, lbs.get(`${id}:${s}`) || 0])) }));
        },
        async lbMe(id) {
            if (!lbr.has(id)) return { rank: 0, score: 0 };
            const score = lbr.get(id), rank = [...lbr.values()].filter((v) => v > score).length + 1;
            return { rank, score, ...Object.fromEntries(STATS.map((s) => [s, lbs.get(`${id}:${s}`) || 0])) };
        },
        // рейтинг забегов (с 29.10): лучший результат игрока — lbr (p2p:lbr); старая сумма очков (lb) таблицу больше не задаёт
        async lbBest(id, pts, name, photo = "") { if (!(lbr.get(id) >= pts)) lbr.set(id, pts); lbn.set(id, name); if (photo) lbp.set(id, photo); else lbp.delete(id); return lbr.get(id); },
        async runStart(id, runId) { return cr.get(id)?.get(runId)?.start || 0; },
        async taskOnce(id, task) { const k = `${id}:${task}`; if (tk.has(k)) return false; tk.add(k); return true; },
        async tasksDone(id) { return [...tk].filter((k) => k.startsWith(`${id}:`) && !k.endsWith(":#backfill")).map((k) => k.slice(String(id).length + 1)); },
        async lbOnce(id) { const k = `${id}:#backfill`; if (tk.has(k)) return false; tk.add(k); return true; },
        // заявка не чаще раза в cd секунд; reset — снять блок (сообщение не дошло)
        async leadGate(id, ts, cd, reset) { if (reset) { leads.delete(id); return true; } const t = leads.get(id); if (t && ts - t < cd * 1000) return false; leads.set(id, ts); return true; },
        // outbox-очередь заявок: сначала надёжно сохраняем, потом доставляем в Telegram
        async leadSave(leadId, recordJson, bonusId) {
            leadAll.set(leadId, recordJson);
            leadQ.push(recordJson);
            if (bonusId) tk.add(`${bonusId}:anketa:accepted`);
        },
        async leadDelivered(leadId) { leadSent.add(leadId); },
        async leadIsDelivered(leadId) { return leadSent.has(leadId); },
        async leadQueuePop(n = 15) { return leadQ.splice(0, n); },
        async leadQueueRequeue(recordJson) { leadQ.unshift(recordJson); },
        async leadQueueLen() { return leadQ.length; },
        async subCacheGet(id, now = Date.now()) { const e = subCache.get(String(id)); if (!e || e.exp <= now) { subCache.delete(String(id)); return null; } return e.v; },
        async subCacheSet(id, v, ttlSec, now = Date.now()) { subCache.set(String(id), { v: Boolean(v), exp: now + ttlSec * 1000 }); },
        async addEvent(id, event, ts) { const m = ev.get(id) || new Map(); if (!m.has(event)) m.set(event, ts); ev.set(id, m); },
        async events(id) { return Object.fromEntries(ev.get(id) || []); },
        async claim(id, total) { // атомарно в пределах процесса (JS однопоточный)
            if (claims.has(id)) return { place: claims.get(id), fresh: false };
            if (taken >= total) return { place: 0, fresh: false };
            claims.set(id, ++taken);
            return { place: taken, fresh: true };
        },
        async place(id) { return claims.get(id) || 0; },
        async taken() { return taken; },
        async grant(id, key, amount, ts) { const m = rw.get(id) || new Map(); rw.set(id, m); if (m.has(key)) return false; m.set(key, `${amount}:${ts}`); return true; },
        // «Карта»: забеги (runId → {start, count, last}) и баланс; JS однопоточный — проверка и запись атомарны
        async cardRunStart(id, runId, ts) { cr.set(id, new Map([[runId, { start: ts, count: 0, last: 0 }]])); }, // один активный забег: новый отменяет прошлые
        async cardGrant(id, runId, ts, cfg) {
            const r = cr.get(id)?.get(runId), bal = cards.get(id) || 0;
            if (!r || ts - r.start > cfg.runTtlSec * 1000) return { ok: false, reason: "no_run", cards: bal };
            const dk = `${id}:g:${new Date(ts).toISOString().slice(0, 10)}`;
            if ((caseDay.get(dk) || 0) >= cfg.daily) return { ok: false, reason: "day_limit", cards: bal };
            if (r.count >= cfg.perRun) return { ok: false, reason: "run_limit", cards: bal };
            if (ts - r.start < cfg.firstSec * 1000 || (r.last && ts - r.last < cfg.gapSec * 1000)) return { ok: false, reason: "too_fast", cards: bal };
            r.count++; r.last = ts; cards.set(id, bal + 1); caseDay.set(dk, (caseDay.get(dk) || 0) + 1);
            return { ok: true, cards: bal + 1, count: r.count };
        },
        async caseCardGrant(id, openId, n, day, cap) {
            const bal = cards.get(id) || 0, k = `${id}:${day}`;
            if (seenOpen.has(`${id}:${openId}`)) return { ok: false, reason: "dup", cards: bal };
            if ((caseDay.get(k) || 0) >= cap) return { ok: false, reason: "day_limit", cards: bal };
            seenOpen.add(`${id}:${openId}`); caseDay.set(k, (caseDay.get(k) || 0) + 1); cards.set(id, bal + n);
            return { ok: true, cards: bal + n };
        },
        async cardBalance(id) { return cards.get(id) || 0; },
        async cardTestOnce(id, n) { if (seenOpen.has(`test2:${id}`)) return false; seenOpen.add(`test2:${id}`); cards.set(id, (cards.get(id) || 0) + n); return true; },
        async cardSpend(id, n, item, once = false) {
            const b = cards.get(id) || 0, items = pk.get(id) || {};
            if (once && items[item] > 0) return { ok: true, owned: true, cards: b };
            if (b < n) return { ok: false, cards: b };
            cards.set(id, b - n);
            if (item) { items[item] = (items[item] || 0) + 1; pk.set(id, items); }
            return { ok: true, cards: b - n };
        },
        async perkTake(id, keys) { const m = pk.get(id) || {}, out = []; for (const k of keys) if (m[k] > 0) { m[k]--; out.push(k); } return out; },
        async perks(id) { return { ...(pk.get(id) || {}) }; },
        async rewards(id) { return Object.fromEntries([...(rw.get(id) || [])].map(([k, v]) => [k, Number(v.split(":")[0])])); },
        // приглашения (verify.mjs): кто кого позвал; "0" — пришёл по ссылке, но не новичок (не засчитан)
        async refOf(id) { return refBy.get(String(id)) || null; },
        async refSkip(id) { if (!refBy.has(String(id))) refBy.set(String(id), "0"); },
        async refAdd(inviter, id) {
            if (refBy.has(String(id))) return false;
            refBy.set(String(id), String(inviter));
            const s = refs.get(String(inviter)) || new Set(); s.add(String(id)); refs.set(String(inviter), s);
            return true;
        },
        async refCount(id) { return refs.get(String(id))?.size || 0; },
        async refList(id) { return [...(refs.get(String(id)) || [])]; },
        async lbRows(ids) { return ids.filter((id) => lbr.has(id)).map((id) => ({ id, score: lbr.get(id), name: lbn.get(id) || "Игрок", photo: lbp.get(id) || "" })); },
    };
}

// prefix — «папка» ключей в базе: в коде ключи пишутся как p2p:…, а в базу уходят как <prefix>:…. Так две игры
// («Покоритель P2P» — p2p, «Покоритель Московской Биржи» — pmb) живут в одной базе Redis и не смешивают рейтинг и призы
export function redisStore(url, token, fetchImpl = fetch, prefix = "p2p") {
    const cmd = async (...args) => {
        // Обычные команды здесь одноключевые. В EVAL ключи идут после скрипта и их количества.
        const lua = args[0] === "EVAL";
        const firstKey = lua ? 3 : 1, count = lua ? Number(args[2]) : 1;
        for (let i = firstKey; i < firstKey + count; i++) args[i] = args[i].replace(/^p2p:/, () => prefix + ":");
        const opts = { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(args) };
        if (typeof AbortSignal?.timeout === "function") opts.signal = AbortSignal.timeout(5000);
        const r = await fetchImpl(url, opts);
        if (r?.ok === false) throw new Error(`redis_http_${r.status}`);
        const j = await r.json();
        if (j.error) throw new Error(j.error);
        return j.result;
    };
    const statsOf = async (ids) => {
        if (!ids.length || !STATS.length) return ids.map(() => ({}));
        const v = (await cmd("HMGET", "p2p:lbs", ...ids.flatMap((id) => STATS.map((s) => `${id}:${s}`)))) || [];
        return ids.map((_, i) => Object.fromEntries(STATS.map((s, j) => [s, Number(v[i * STATS.length + j] || 0)])));
    };
    return {
        kind: "redis",
        async once(key, ttl) { return (await cmd("SET", `p2p:once:${key}`, "1", "NX", "EX", String(ttl))) === "OK"; },
        async promoIndex(code, id) { await cmd("HSET", "p2p:promo", code, String(id)); },
        async promoOwner(code) { return (await cmd("HGET", "p2p:promo", code)) || null; },
        // гонка недели: p2p:race:<неделя> — sorted set tgId → NSS (живёт 60 дней); имена и фото — общие с рейтингом
        async raceAdd(w, id, n, name, photo = "") {
            await cmd("ZINCRBY", `p2p:race:${w}`, String(n), String(id));
            await cmd("EXPIRE", `p2p:race:${w}`, String(60 * 86400));
            await cmd("HSET", "p2p:lbn", String(id), name);
            if (photo) await cmd("HSET", "p2p:lbp", String(id), photo);
        },
        async raceTop(w, n) {
            const a = (await cmd("ZREVRANGE", `p2p:race:${w}`, "0", String(n - 1), "WITHSCORES")) || [];
            const ids = [], vals = [];
            for (let i = 0; i < a.length; i += 2) { ids.push(a[i]); vals.push(Number(a[i + 1])); }
            if (!ids.length) return [];
            const names = (await cmd("HMGET", "p2p:lbn", ...ids)) || [], photos = (await cmd("HMGET", "p2p:lbp", ...ids)) || [];
            return ids.map((id, i) => ({ id, rank: i + 1, nss: vals[i], name: names[i] || "Игрок", photo: photos[i] || "" }));
        },
        async raceMe(w, id) {
            const v = await cmd("ZSCORE", `p2p:race:${w}`, String(id));
            if (v == null) return { nss: 0, rank: 0 };
            return { nss: Number(v), rank: Number(await cmd("ZREVRANK", `p2p:race:${w}`, String(id))) + 1 };
        },
        async raceScores(w, ids) { // одной командой: иначе по запросу в базу на каждую строку таблицы
            if (!ids.length) return [];
            return ((await cmd("ZMSCORE", `p2p:race:${w}`, ...ids)) || []).map((v) => Number(v || 0));
        },
        async metaGet(id) { return (await cmd("GET", `p2p:meta:${id}`)) || null; },
        async metaCas(id, was, next) { return Number(await cmd("EVAL", META_CAS_LUA, "1", `p2p:meta:${id}`, was || "", next)) === 1; },
        async buyShift(id, was, next, price) {
            const [status, cards] = await cmd("EVAL", SHIFT_BUY_LUA, "2", `p2p:meta:${id}`, "p2p:cards", was || "", next, String(id), String(price));
            return { status: Number(status), cards: Number(cards) };
        },
        async shiftDue(id, at) { await cmd("ZADD", "p2p:shiftdue", String(at), String(id)); },
        async shiftDueList(now, n) { return (await cmd("ZRANGEBYSCORE", "p2p:shiftdue", "0", String(now), "LIMIT", "0", String(n))) || []; },
        async shiftDueDel(id) { await cmd("ZREM", "p2p:shiftdue", String(id)); },
        async lbAdd(id, pts, name, stat, n = 1, photo = "") {
            await cmd("ZINCRBY", "p2p:lb", String(pts), String(id));
            await cmd("HSET", "p2p:lbn", String(id), name);
            await (photo ? cmd("HSET", "p2p:lbp", String(id), photo) : cmd("HDEL", "p2p:lbp", String(id)));
            if (stat) await cmd("HINCRBY", "p2p:lbs", `${id}:${stat}`, String(n));
        },
        async lbName(id, name, photo = "") {
            if ((await cmd("ZSCORE", "p2p:lbr", String(id))) == null) return;
            await cmd("HSET", "p2p:lbn", String(id), name);
            await (photo ? cmd("HSET", "p2p:lbp", String(id), photo) : cmd("HDEL", "p2p:lbp", String(id)));
        },
        async lbTop(n) {
            const a = (await cmd("ZREVRANGE", "p2p:lbr", "0", String(n - 1), "WITHSCORES")) || [];
            const ids = [], scores = [];
            for (let i = 0; i < a.length; i += 2) { ids.push(a[i]); scores.push(Number(a[i + 1])); }
            if (!ids.length) return [];
            const names = (await cmd("HMGET", "p2p:lbn", ...ids)) || [], photos = (await cmd("HMGET", "p2p:lbp", ...ids)) || [], st = await statsOf(ids);
            return ids.map((id, i) => ({ id, rank: i + 1, score: scores[i], name: names[i] || "Игрок", photo: photos[i] || "", ...st[i] }));
        },
        async lbMe(id) {
            const s = await cmd("ZSCORE", "p2p:lbr", String(id));
            if (s == null) return { rank: 0, score: 0 };
            const r = await cmd("ZREVRANK", "p2p:lbr", String(id));
            return { rank: Number(r) + 1, score: Number(s), ...(await statsOf([String(id)]))[0] };
        },
        // рейтинг забегов: ZADD GT — сохраняется только лучший результат
        async lbBest(id, pts, name, photo = "") {
            await cmd("ZADD", "p2p:lbr", "GT", String(pts), String(id));
            await cmd("HSET", "p2p:lbn", String(id), name);
            await (photo ? cmd("HSET", "p2p:lbp", String(id), photo) : cmd("HDEL", "p2p:lbp", String(id)));
            return Number(await cmd("ZSCORE", "p2p:lbr", String(id)));
        },
        async runStart(id, runId) { const v = await cmd("HGET", `p2p:cr:${id}`, runId); return v ? Number(String(v).split(":")[0]) : 0; },
        async taskOnce(id, task, ts) { return Number(await cmd("HSETNX", `p2p:tk:${id}`, task, String(ts || Date.now()))) === 1; },
        async tasksDone(id) { return (await cmd("HKEYS", `p2p:tk:${id}`)) || []; },
        async lbOnce(id, ts) { return Number(await cmd("HSETNX", "p2p:lbb", String(id), String(ts || Date.now()))) === 1; },
        async leadGate(id, ts, cd, reset) {
            if (reset) { await cmd("DEL", `p2p:ld:${id}`); return true; }
            return (await cmd("SET", `p2p:ld:${id}`, String(ts), "NX", "EX", String(Math.max(1, cd)))) === "OK";
        },
        // outbox-очередь заявок в Redis: заявка никогда не теряется при 429/сбое Telegram
        async leadSave(leadId, recordJson, bonusId, now) {
            const keys = ["p2p:leads:all", "p2p:leads:q"];
            if (bonusId) keys.push(`p2p:tk:${bonusId}`);
            const result = await cmd("EVAL", SAVE_LEAD_LUA, String(keys.length), ...keys, leadId, recordJson, String(now));
            if (Number(result) !== 1) throw new Error("lead_save_unconfirmed");
        },
        async leadDelivered(leadId) {
            await cmd("SADD", "p2p:leads:sent", String(leadId));
            await cmd("EXPIRE", "p2p:leads:sent", String(30 * 86400));
        },
        async leadIsDelivered(leadId) {
            return Number(await cmd("SISMEMBER", "p2p:leads:sent", String(leadId))) === 1;
        },
        async leadQueuePop(n = 15) {
            const out = [];
            for (let i = 0; i < n; i++) {
                const item = await cmd("LPOP", "p2p:leads:q");
                if (item == null) break;
                out.push(item);
            }
            return out;
        },
        async leadQueueRequeue(recordJson) {
            await cmd("LPUSH", "p2p:leads:q", recordJson);
        },
        async leadQueueLen() {
            return Number((await cmd("LLEN", "p2p:leads:q")) || 0);
        },
        async subCacheGet(id) {
            const v = await cmd("GET", `p2p:sub:${id}`);
            return v === "1" ? true : v === "0" ? false : null;
        },
        async subCacheSet(id, v, ttlSec) {
            await cmd("SET", `p2p:sub:${id}`, v ? "1" : "0", "EX", String(Math.max(5, Math.floor(ttlSec))));
        },
        async addEvent(id, event, ts) { await cmd("HSETNX", `p2p:ev:${id}`, event, String(ts)); },
        async events(id) {
            const a = (await cmd("HGETALL", `p2p:ev:${id}`)) || [];
            const o = {};
            for (let i = 0; i < a.length; i += 2) o[a[i]] = Number(a[i + 1]);
            return o;
        },
        async claim(id, total) {
            const [place, fresh] = await cmd("EVAL", CLAIM_LUA, "2", "p2p:claim", "p2p:taken", id, String(total));
            return { place: Number(place), fresh: Boolean(fresh) };
        },
        async place(id) { return Number((await cmd("HGET", "p2p:claim", id)) || 0); },
        async taken() { return Number((await cmd("GET", "p2p:taken")) || 0); },
        async cardRunStart(id, runId, ts, ttl) { await cmd("DEL", `p2p:cr:${id}`); await cmd("HSET", `p2p:cr:${id}`, runId, `${ts}:0:0`); await cmd("EXPIRE", `p2p:cr:${id}`, String(ttl)); },
        async cardGrant(id, runId, ts, cfg) {
            const [ok, bal, x] = await cmd("EVAL", CARD_GRANT_LUA, "3", `p2p:cr:${id}`, "p2p:cards", `p2p:cdg:${id}:${new Date(ts).toISOString().slice(0, 10)}`, runId, String(id), String(ts), String(cfg.perRun), String(cfg.firstSec), String(cfg.gapSec), String(cfg.runTtlSec), String(cfg.daily));
            return Number(ok) ? { ok: true, cards: Number(bal), count: Number(x) } : { ok: false, reason: x, cards: Number(bal) };
        },
        async caseCardGrant(id, openId, n, day, cap, ttl) {
            const [ok, b, why] = await cmd("EVAL", CASE_CARD_LUA, "3", `p2p:co:${id}`, `p2p:cd:${id}:${day}`, "p2p:cards", openId, String(id), String(n), String(cap), String(ttl));
            return Number(ok) ? { ok: true, cards: Number(b) } : { ok: false, reason: why, cards: Number(b) };
        },
        async cardBalance(id) { return Number((await cmd("HGET", "p2p:cards", String(id))) || 0); },
        // тестовые Карты — один раз на игрока за раунд: p2p:cardtest2 — hash tgId → сколько выдали (второй раунд, 31.10.2026)
        async cardTestOnce(id, n) {
            if (Number(await cmd("HSETNX", "p2p:cardtest2", String(id), String(n))) !== 1) return false;
            await cmd("HINCRBY", "p2p:cards", String(id), String(n));
            return true;
        },
        async cardSpend(id, n, item = "", once = false) {
            const [status, b] = await cmd("EVAL", CARD_SPEND_LUA, "2", "p2p:cards", `p2p:pk:${id}`, String(id), String(n), item, once ? "1" : "0");
            return { ok: Number(status) > 0, owned: Number(status) === 2, cards: Number(b) };
        },
        async perkTake(id, keys) { return (await cmd("EVAL", PERK_TAKE_LUA, "1", `p2p:pk:${id}`, ...keys)) || []; },
        async perks(id) { const a = (await cmd("HGETALL", `p2p:pk:${id}`)) || [], o = {}; for (let i = 0; i < a.length; i += 2) o[a[i]] = Number(a[i + 1]); return o; },
        async grant(id, key, amount, ts) { return Number(await cmd("HSETNX", `p2p:rw:${id}`, key, `${amount}:${ts}`)) === 1; },
        async rewards(id) {
            const a = (await cmd("HGETALL", `p2p:rw:${id}`)) || [];
            const o = {};
            for (let i = 0; i < a.length; i += 2) o[a[i]] = Number(String(a[i + 1]).split(":")[0]);
            return o;
        },
        // приглашения: p2p:ref — hash новичок → кто позвал ("0" — не новичок), p2p:refs:<id> — set приглашённых
        async refOf(id) { return (await cmd("HGET", "p2p:ref", String(id))) || null; },
        async refSkip(id) { await cmd("HSETNX", "p2p:ref", String(id), "0"); },
        async refAdd(inviter, id) {
            if (Number(await cmd("HSETNX", "p2p:ref", String(id), String(inviter))) !== 1) return false;
            await cmd("SADD", `p2p:refs:${inviter}`, String(id));
            return true;
        },
        async refCount(id) { return Number((await cmd("SCARD", `p2p:refs:${id}`)) || 0); },
        async refList(id) { return (await cmd("SMEMBERS", `p2p:refs:${id}`)) || []; },
        async lbRows(ids) {
            if (!ids.length) return [];
            const [scores, names, photos] = await Promise.all([
                cmd("ZMSCORE", "p2p:lbr", ...ids),
                cmd("HMGET", "p2p:lbn", ...ids),
                cmd("HMGET", "p2p:lbp", ...ids),
            ]);
            const out = [];
            for (let i = 0; i < ids.length; i++) {
                if (scores?.[i] == null) continue;
                out.push({ id: ids[i], score: Number(scores[i]), name: names?.[i] || "Игрок", photo: photos?.[i] || "" });
            }
            return out;
        },
    };
}

let cached, cachedKey = "";
export function getStore(env = process.env) {
    const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || "";
    const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || "";
    const prefix = env.STORE_PREFIX || "pmb";
    const key = `${url}|${token}|${prefix}`;
    if (cached && cachedKey === key) return cached;
    if (cached && cachedKey === "__custom__") return cached;
    if (!url || !token) {
        if (env.NODE_ENV === "production" || env.VERCEL || env.CF_PAGES) {
            console.error("[store] CRITICAL: Redis env vars missing in production, falling back to memoryStore!");
        }
        cached = memoryStore();
    } else {
        cached = redisStore(url, token, fetch, prefix);
    }
    cachedKey = key;
    return cached;
}
export function setStore(s) { cached = s; cachedKey = "__custom__"; }
