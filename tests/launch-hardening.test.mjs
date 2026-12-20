// Регрессионные тесты защит под запуск на 10 000 пользователей в день
import test from "node:test";
import assert from "node:assert/strict";
import { formatRuPhone, isValidRuPhone, formatAnketaPairs } from "../js/anketa.js";
import { awardOnce, awardFriend, emptyMeta } from "../js/meta-rules.mjs";
import { changeMeta } from "../api/_lib/meta.mjs";
import { redisStore, memoryStore, setStore } from "../api/_lib/store.mjs";
import workerEntry from "../worker/index.mjs";

test("анкета: автоформат РФ/КЗ и поддержка международных номеров СНГ/ОАЭ/ЕС без порчи в +7", () => {
    assert.equal(formatRuPhone("9123456789"), "+7 912 345-67-89");
    assert.equal(formatRuPhone("8 (912) 345-67-89"), "+7 912 345-67-89");
    assert.equal(isValidRuPhone("+7 912 345-67-89"), true);
    assert.equal(isValidRuPhone("+7 912 345"), false);

    // Беларусь, Узбекистан, ОАЭ — не переписываются в +7!
    assert.equal(formatRuPhone("+375291234567"), "+375 291 234 56 7");
    assert.equal(isValidRuPhone("+375 291 234 56 7"), true);
    assert.equal(formatRuPhone("+998901234567"), "+998 901 234 56 7");
    assert.equal(isValidRuPhone("+998901234567"), true);
    assert.equal(isValidRuPhone("+971501234567"), true);
    assert.equal(isValidRuPhone("+375291"), false);

    const pairs = formatAnketaPairs({ name: "Иван", phone: "+7 912 345-67-89", capital: "100-300 тысяч рублей", experience: "Новичок, начинаю с нуля" });
    assert.equal(pairs.length, 4);
    assert.deepEqual(pairs[0], ["Имя", "Иван"]);
});

test("awardOnce и awardFriend: при повторе возвращают noop и НЕ делают лишнюю CAS-запись в Redis", async () => {
    const store = memoryStore();
    let casCalls = 0;
    const origCas = store.metaCas.bind(store);
    store.metaCas = (...args) => { casCalls++; return origCas(...args); };

    await changeMeta(store, "77", (s) => awardOnce(s, "story", 2500));
    assert.equal(casCalls, 1);
    const second = await changeMeta(store, "77", (s) => awardOnce(s, "story", 2500));
    assert.equal(second.out.noop, true);
    assert.equal(casCalls, 1, "повторный awardOnce не должен вызывать metaCas");

    const s = emptyMeta();
    assert.equal(awardFriend(s, "f1").noop, undefined);
    assert.equal(awardFriend(s, "f1").noop, true);
});

test("lbRows в redisStore: 25 друзей читаются ровно 3 пакетными командами вместо 75", async () => {
    const cmds = [];
    const fetchImpl = async (_, o) => {
        const body = JSON.parse(o.body);
        cmds.push(body[0]);
        if (body[0] === "ZMSCORE") return { ok: true, json: async () => ({ result: body.slice(2).map((_, i) => String(1000 + i)) }) };
        if (body[0] === "HMGET") return { ok: true, json: async () => ({ result: body.slice(2).map((id) => `User_${id}`) }) };
        return { ok: true, json: async () => ({ result: null }) };
    };
    const store = redisStore("https://redis.test", "tok", fetchImpl, "pmb");
    const ids = Array.from({ length: 25 }, (_, i) => String(1000 + i));
    const rows = await store.lbRows(ids);
    assert.equal(rows.length, 25);
    assert.equal(cmds.length, 3, `ожидалось 3 команды, получено ${cmds.length}: ${cmds.join(",")}`);
    assert.deepEqual(cmds.sort(), ["HMGET", "HMGET", "ZMSCORE"]);
});

test("Worker: отклоняет слишком большое тело POST (413) и не-GET на /api/ava (405)", async () => {
    setStore(memoryStore());
    const env = { ASSETS: { fetch: async () => new Response("ok") } };
    const big = await workerEntry.fetch(new Request("https://x.test/api/prize", {
        method: "POST",
        headers: { "CF-Connecting-IP": "1.2.3.4" },
        body: "x".repeat(20000),
    }), env);
    assert.equal(big.status, 413);
    assert.equal(big.headers.get("X-Content-Type-Options"), "nosniff");

    const badAva = await workerEntry.fetch(new Request("https://x.test/api/ava?u=https://t.me/a.jpg", { method: "POST" }), env);
    assert.equal(badAva.status, 405);
});
