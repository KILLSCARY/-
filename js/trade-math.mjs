// Расчёты учебных сделок «Тренажёра» (js/minigames.js): лонг и шорт, кредитное плечо, арбитраж двух площадок.
// Всё в учебных рублях. Цены идут по заранее заданным сценариям (LEARN в config.js): исход один для всех
// и бывает убыточным — мини-игры учат, а не обещают доход.

// dir: 1 — лонг (BUY, заработок на росте), −1 — шорт (SELL, заработок на падении); sum — на сколько рублей позиция
export const pnl = (dir, sum, open, price) => Math.round(dir * sum * (price / open - 1));

// Путь цены: точки [доля времени 0…1, изменение цены в долях от старта], между ними — по прямой или плавно (ease:
// разгон и торможение у каждой точки, без изломов на графике). wobble — мелкая «дрожь» графика (доля цены);
// на краях пути её нет, поэтому старт и итог точные.
export function pathAt(points, t, ease = false) {
    const x = Math.min(1, Math.max(0, t));
    for (let i = 1; i < points.length; i++) {
        const [t0, v0] = points[i - 1], [t1, v1] = points[i];
        if (x > t1) continue;
        const k = t1 > t0 ? (x - t0) / (t1 - t0) : 1;
        return v0 + (v1 - v0) * (ease ? (1 - Math.cos(Math.PI * k)) / 2 : k);
    }
    return points[points.length - 1][1];
}
export function priceAt(points, start, t, wobble = 0, ease = false) {
    const noise = wobble ? Math.sin(Math.PI * t) * (Math.sin(t * 37) + 0.5 * Math.sin(t * 91 + 1)) / 1.5 * wobble : 0;
    return Math.round(start * (1 + pathAt(points, t, ease) + noise));
}

// Плечо: свои деньги capital, позиция capital × lev. Потерял call от залога — маржин-колл (брокер требует довнести),
// потерял stop — брокер закрывает позицию сам. Уровни учебные: у каждого брокера свои правила.
export const LEVER_LEVELS = { call: 0.5, stop: 0.8 };
// Момент первого падения до порога на плавном пути pathAt(..., true).
// Вычисляем по сценарию один раз: даже пропущенный кадр не пропустит ликвидацию.
export function leverCrossing(points, drop) {
    const threshold = -drop;
    if (points[0][1] <= threshold) return points[0][0];
    for (let i = 1; i < points.length; i++) {
        const [end, low] = points[i];
        if (low > threshold) continue;
        const [start, high] = points[i - 1];
        const fraction = (threshold - high) / (low - high);
        return start + (end - start) * Math.acos(1 - 2 * fraction) / Math.PI;
    }
    return null;
}
export function leverState(capital, lev, ret, levels = LEVER_LEVELS) {
    const pl = Math.round(capital * lev * ret), loss = -pl / capital;
    return { pl, equity: capital + pl, call: loss >= levels.call, stop: loss >= levels.stop };
}
// Весь путь с плечом: где сработал маржин-колл, где закрыли позицию и чем всё кончилось.
// Закрыли — дальше цена может и вернуться, но позиции уже нет: итог — убыток на момент закрытия.
export function leverRun(capital, lev, points, steps = 200, levels = LEVER_LEVELS) {
    let called = null;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, st = leverState(capital, lev, pathAt(points, t), levels);
        if (st.call && called === null) called = t;
        if (st.stop) return { stoppedAt: t, calledAt: called, pl: -Math.round(capital * levels.stop), equity: Math.round(capital * (1 - levels.stop)) };
    }
    const end = leverState(capital, lev, pathAt(points, 1), levels);
    return { stoppedAt: null, calledAt: called, pl: end.pl, equity: end.equity };
}

// Арбитраж: legs — направление на каждой площадке ({ moex: 1, forex: −1 } — лонг на Мосбирже, шорт на Forex),
// open и close — цены { moex, forex } за единицу, units — сколько единиц в каждой ноге, fee — комиссия за ногу
// (берётся на входе и на выходе: четыре раза за связку). Итог — сумма обеих ног минус комиссии.
export function arbResult(legs, open, close, units = 1, fee = 0) {
    const moex = Math.round(legs.moex * (close.moex - open.moex) * units);
    const forex = Math.round(legs.forex * (close.forex - open.forex) * units);
    const fees = fee * 4;
    return { moex, forex, fees, total: moex + forex - fees };
}
// разница цен между площадками: на ней и зарабатывает арбитраж, когда она сокращается
export const spreadOf = (p) => p.forex - p.moex;

// Расходы связки: gross — заработок на сближении цен, комиссия fee за каждую из 4 сделок (вход и выход на двух
// площадках), своп swap за каждую ночь (минус — списывают). Итог — что остаётся после расходов
export function costsNet(gross, fee, swap, nights) {
    const fees = fee * 4, swaps = swap * nights;
    return { gross, fees, swaps, net: gross - fees + swaps };
}
// Сканер: какая выгодная разница сейчас открыта (номер окна) — windows: [секунда начала, актив], живёт life секунд
export function scanOpen(windows, t, life) {
    const i = windows.findIndex(([at]) => t >= at && t < at + life);
    return i < 0 ? null : { i, asset: windows[i][1] };
}
