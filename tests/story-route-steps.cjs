const assert = require('node:assert/strict');

const answers = {
    1: { route: /К экрану/i, choice: /Показать обе строки/i },
    2: { route: /Разобрать кассу/i, choice: /Вписать 800 ₽/i },
    3: { route: /Взять микрофон/i, choice: /Объявить итог −100 ₽/i },
};

async function playChapterRoute(page, chapter, answer = answers[chapter]) {
    const screen = page.locator('#story-route');
    await screen.waitFor();
    assert.ok(await screen.locator('[data-route]').count() >= 2, 'игроку доступны разные пути');
    const before = await page.evaluate(() => ({
        wallet: game.profile.usdt, chapter: game.profile.data.story || 0, reward: game.story.reward.usdt,
    }));
    assert.equal(before.chapter, chapter - 1);
    const path = screen.locator('[data-route]').filter({ hasText: answer.route });
    const route = await path.getAttribute('data-route');
    await path.tap();
    const decision = screen.locator('[data-choice]').filter({ hasText: answer.choice });
    // The next screen can put a new button directly under the previous touch.
    // Leave the game's double-tap guard before intentionally choosing it.
    await page.waitForTimeout(380);
    await decision.tap();
    const next = screen.locator('[data-route-action="continue"]');
    await next.waitFor();
    assert.ok((await screen.locator('#route-text').innerText()).trim());
    assert.equal(await page.evaluate(() => game.profile.usdt), before.wallet, 'один выбор до подтверждения ещё не выдаёт награду');
    await page.waitForTimeout(380);
    await next.tap();
    await screen.waitFor({ state: 'hidden' });
    const after = await page.evaluate(ch => ({
        wallet: game.profile.usdt, chapter: game.profile.data.story,
        route: game.profile.data.storyRoutes?.[ch], paid: game.profile.data.bossPaid?.[ch],
    }), chapter);
    assert.equal(after.chapter, chapter);
    assert.equal(after.route?.route, route);
    assert.ok(after.route.outcome);
    assert.ok(after.paid);
    assert.equal(after.wallet, before.wallet + before.reward);
    return after.route;
}

module.exports = { playChapterRoute };
