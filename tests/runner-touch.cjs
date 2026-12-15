async function swipe(session, dx, dy) {
    const x = 180, y = 460;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx, y: y + dy }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

function readRoad() {
    const game = window.game;
    const lanes = game.world.lanes;
    const clearance = lanes.map(x => {
        let nearest = 100;
        for (const object of game.world.obstacles) {
            const d = object.userData;
            if (!object.visible || d.type === 'decor' || d.type === 'answer' || Math.abs(object.position.x - x) > 0.8) continue;
            if (object.position.z > d.halfZ + 0.5) continue;
            nearest = Math.min(nearest, -object.position.z - d.halfZ);
        }
        return nearest;
    });
    const q = document.getElementById('wall-q');
    return {
        state: game.state, meters: Math.floor(game.distance), lane: game.lane, clearance,
        questionId: game.wqShown?.story?.id,
        question: !q.hidden && document.querySelector('#wq-ans button:enabled') ? q.innerText : '',
        charges: game.charges(), wins: game.fight?.wins, phase: game.fight?.phase,
        round: game.fight?.round, superReady: document.getElementById('fb-super').classList.contains('full'),
        warning: !document.getElementById('f-warn').hidden,
        tapForWind: !document.getElementById('wind-hint').hidden,
    };
}

async function avoidObstacle(session, r, lastSwipe) {
    if (r.clearance[r.lane] < 15 && Date.now() - lastSwipe > 200) {
        const adjacent = [r.lane - 1, r.lane + 1].filter(i => i >= 0 && i <= 2);
        adjacent.sort((a, b) => r.clearance[b] - r.clearance[a]);
        if (r.clearance[adjacent[0]] > r.clearance[r.lane] + 2) {
            await swipe(session, 65 * Math.sign(adjacent[0] - r.lane), 0);
            lastSwipe = Date.now();
        } else if (r.clearance[r.lane] < 8) {
            await swipe(session, 0, -70);
            lastSwipe = Date.now();
        }
    }
    return lastSwipe;
}

module.exports = { readRoad, avoidObstacle };
