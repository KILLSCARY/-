// Постоянные ачивки 3D-раннера (чистый геймплей отдельно от вводного комикса).

export const ACHIEVEMENTS = [
    {
        id: "comic",
        title: "Знакомство с Пашей",
        desc: "Пройди вводный комикс ПМБ",
        goal: 1,
        usdt: 300,
        progress: (d) => (d.introSeen || d.exam ? 1 : 0),
    },
    {
        id: "dist500",
        title: "Первый разгон",
        desc: "Пробеги 500 м за один забег",
        goal: 500,
        usdt: 500,
        progress: (d) => Math.floor(d.bestDist || 0),
    },
    {
        id: "earned1500",
        title: "Золотой запас",
        desc: "Заработай 1 500 золота в забегах",
        goal: 1500,
        usdt: 800,
        progress: (d) => Math.floor(d.earned || 0),
    },
    {
        id: "learn5",
        title: "Практик биржи",
        desc: "Пройди 5 шагов в Тренажёре",
        goal: 5,
        usdt: 1000,
        progress: (d) => Object.keys(d.learn?.done || {}).length,
    },
    {
        id: "dist1500",
        title: "Хозяин улицы",
        desc: "Пробеги 1 500 м за один забег",
        goal: 1500,
        usdt: 1200,
        progress: (d) => Math.floor(d.bestDist || 0),
    },
    {
        id: "collector",
        title: "Команда и кейсы",
        desc: "Открой 3 кейса или 2-го героя",
        goal: 3,
        usdt: 1500,
        progress: (d) => Math.max(Math.floor(d.chests || 0), (d.heroes?.length || 1) >= 2 ? 3 : 0),
    },
];

export function achList(data) {
    const claimed = data?.achClaimed || {};
    return ACHIEVEMENTS.map((a) => {
        const raw = Math.max(0, Number(a.progress(data || {})) || 0);
        const got = Math.min(a.goal, raw);
        return {
            ...a,
            got,
            done: raw >= a.goal,
            claimed: !!claimed[a.id],
        };
    });
}

export function achReady(data) {
    return achList(data).filter((a) => a.done && !a.claimed).length;
}

export function achClaim(data, id) {
    const item = achList(data).find((a) => a.id === id);
    if (!item || !item.done || item.claimed) return 0;
    (data.achClaimed ||= {})[id] = true;
    return item.usdt;
}
