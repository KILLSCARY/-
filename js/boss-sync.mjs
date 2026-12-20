// Сервер отдельно подтверждает время старта, победу и единственную награду каждой главы.
// После потери ответа те же ключи можно отправить снова. Предпросмотры записей не создают.
export function bossEntry(profile, id) {
    const journal = profile.data.bossSync ||= {};
    return journal[id] ||= {};
}

export function restoreBossJournal(profile, stories, routes) {
    const d = profile.data;
    let restored = false;
    for (const story of stories) {
        const id = story.id;
        const ending = d.storyRoutes?.[id];
        if (d.bossSync?.[id] || !ending || d.story < story.chapter || !d.bossPaid?.[id]) continue;
        const branch = routes[id].routes.find(r => r.id === ending.route);
        if (!branch?.choices.some(c => c.id === ending.outcome && c.success)) continue;
        Object.assign(bossEntry(profile, id), { started: true, won: true });
        restored = true;
    }
    // В первой версии эфира уже могли выдать золото, но запрос места отклонялся.
    const first = d.bossSync?.[1], ending = d.storyRoutes?.[1];
    if (d.exam && first?.won && !first.air && ending?.route === 'station' && ending.outcome === 'paired' &&
        !d.bossSync[3]?.won && !d.place && d.placeClaim !== 'soldOut') {
        first.air = true;
        restored = true;
    }
    if (restored) {
        if (d.exam && (first?.air || d.bossSync?.[3]?.won) && !d.place && d.placeClaim !== 'soldOut') d.placeClaim = 'waitingRewards';
        profile.save();
    }
}

export function needsBossSync(data) {
    return Object.entries(data.bossSync || {}).some(([id, step]) =>
        (step.started && !step.runAck) || (step.air && !step.airAck) ||
        (step.won && (!step.bossAck || !step.rewardAck || !data.bossPaid?.[id])));
}

export async function deliverBossRewards(profile, prize, stories, onReward) {
    for (const { id, opponent } of stories) {
        const entry = profile.data.bossSync?.[id];
        if (!entry?.started) continue;
        for (const [needed, ack, event] of [['started', 'runAck', 'run:' + id], ['won', 'bossAck', 'boss:' + opponent]]) {
            if (!entry[needed] || entry[ack]) continue;
            const result = await prize.event(event, true);
            if (profile.data.bossSync?.[id] !== entry) return { status: 200, ok: true }; // перечитать объединённую облачную копию
            if (result?.status !== 200 || result.ok !== true) return result;
            entry[ack] = true;
            profile.save();
        }
        if (!entry.won) continue;
        if (!entry.rewardAck || !profile.data.bossPaid?.[id]) {
            const key = 'boss:' + id;
            const receipt = await prize.reward(key);
            if (profile.data.bossSync?.[id] !== entry) return { status: 200, ok: true };
            if (receipt?.status !== 200) return receipt;
            if (receipt.key !== key || !Number.isSafeInteger(receipt.amount) || receipt.amount <= 0 ||
                typeof receipt.granted !== 'boolean' || receipt.rewards?.[key] !== receipt.amount) {
                return { status: 502, error: 'invalid_receipt' };
            }
            entry.rewardAck = true;
            if (!profile.creditBoss(id, receipt.amount)) profile.save();
            onReward(receipt);
        }
        if (entry.air && !entry.airAck) {
            const result = await prize.event('chapter:air', true);
            if (profile.data.bossSync?.[id] !== entry) return { status: 200, ok: true };
            if (result?.status !== 200 || result.ok !== true) return result;
            entry.airAck = true;
            profile.save();
        }
    }
    return { status: 200, ok: true };
}
