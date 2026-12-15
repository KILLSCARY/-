// Рисуем обложку один раз при выборе темы. Размер исходной иллюстрации — 144 × 66 пикселей.
const C = {
    grid: "#285055", shadow: "#091c24", dark: "#295055", teal: "#318c86", aqua: "#64d9be",
    light: "#bdffe1", brown: "#734630", ochre: "#ad642e", gold: "#efa345", yellow: "#ffe075",
    cream: "#fff3ba", red: "#f78568",
};

const DIGITS = {
    "0": ["111","101","101","101","111"], "1": ["010","110","010","010","111"],
    "2": ["111","001","111","100","111"], "3": ["111","001","111","001","111"],
    "4": ["101","101","111","001","001"], "5": ["111","100","111","001","111"],
    "6": ["111","100","111","101","111"], "7": ["111","001","010","010","010"],
    "8": ["111","101","111","101","111"], "9": ["111","101","111","001","111"],
    "×": ["000","101","010","101","000"], "−": ["000","000","111","000","000"],
};

export function deckScreen(content) {
    return `<div class="deck-glass"><div class="deck-lcd play-lcd">${content}</div></div>`;
}

export const pixelArt = '<canvas class="cartridge-pixels" width="144" height="66" aria-hidden="true"></canvas>';

export function drawCartridge(canvas, id, grid = false) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (grid) {
        ctx.fillStyle = C.grid;
        for (let x = 3; x < 144; x += 8) for (let y = 5; y < 66; y += 8) ctx.fillRect(x, y, 1, 1);
    }
    function rect(x, y, w, h, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
    }
    function shape(points, color) {
        ctx.beginPath();
        ctx.fillStyle = color;
        for (const [i, [x, y]] of points.entries()) {
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
    }
    function line(x, y, x1, y1, color, size = 1) {
        const n = Math.max(Math.abs(x1 - x), Math.abs(y1 - y), 1);
        for (let i = 0; i <= n; i++)
            rect(Math.round(x + (x1 - x) * i / n), Math.round(y + (y1 - y) * i / n), size, size, color);
    }
    function glint(x, y, color = C.cream) {
        rect(x - 3, y, 7, 1, color); rect(x, y - 3, 1, 7, color);
    }
    function number(text, x, y, scale, color) {
        for (const ch of text) {
            DIGITS[ch].forEach((row, r) => {
                for (let c = 0; c < row.length; c++) if (row[c] === "1") rect(x + c * scale, y + r * scale, scale, scale, color);
            });
            x += scale * 4;
        }
    }
    function coin(x, y) {
        rect(x + 2, y, 10, 11, C.brown); rect(x, y + 2, 14, 7, C.ochre);
        rect(x + 1, y + 2, 10, 6, C.gold); rect(x + 3, y, 6, 10, C.gold);
        rect(x + 3, y + 1, 6, 1, C.cream); rect(x + 1, y + 3, 1, 4, C.yellow);
        rect(x + 5, y + 3, 2, 4, C.ochre);
    }
    function ingot(x, y) {
        shape([[x+6,y],[x+30,y],[x+36,y+5],[x+33,y+15],[x-3,y+15],[x,y+5]], C.brown);
        shape([[x+6,y],[x+29,y],[x+33,y+5],[x+1,y+5]], C.yellow);
        shape([[x+1,y+6],[x+32,y+6],[x+29,y+13],[x-1,y+13]], C.gold);
        rect(x+9,y+1,14,1,C.cream); rect(x+8,y+8,8,1,C.ochre); rect(x+10,y+10,4,1,C.ochre);
    }
    function tag(x, y, value, color) {
        const width = 13 + value.length * 12;
        shape([[x,y+7],[x+7,y],[x+width,y],[x+width,y+22],[x+7,y+22],[x,y+15]], color);
        rect(x+5,y+9,3,3,C.shadow); number(value,x+12,y+4,3,C.shadow);
    }
    function candles(falling) {
        const heights = [39,34,37,24,18,22,11];
        heights.forEach((v, i) => {
            const prior = i ? heights[i-1] : 46;
            const y = falling ? 60-v : v, y0 = falling ? 60-prior : prior;
            const color = y < y0 ? C.aqua : C.gold, x = 23 + i*11, top = Math.min(y,y0);
            rect(x+3,top-3,2,Math.abs(y-y0)+8,color);
            rect(x,top,8,Math.max(2,Math.abs(y-y0)),color);
        });
        line(19,55,103,55,C.grid); line(19,9,19,55,C.grid);
        const a = falling ? 11 : 43, b = falling ? 37 : 17;
        line(105,a,126,b,C.yellow,3);
        rect(117,b,12,3,C.yellow); rect(126,falling ? b-9 : b,3,11,C.yellow);
    }
    function market(x, y, color) {
        shape([[x-4,y+9],[x+17,y-1],[x+38,y+9]],color);
        rect(x-2,y+10,38,3,color);
        for(let col=0;col<3;col++) { rect(x+2+col*12,y+14,6,14,color); rect(x+2+col*12,y+14,2,14,C.light); }
        rect(x-2,y+29,38,3,color); rect(x-4,y+33,42,3,color);
    }
    function receipt(x,y) {
        rect(x+2,y+2,33,38,C.shadow); rect(x,y,33,37,C.light);
        for(let d=0;d<33;d+=6) rect(x+d,y+36,3,4,C.light);
        for(let row=0;row<3;row++) {
            rect(x+4,y+5+6*row,8+row*2,2,C.teal); rect(x+24,y+5+6*row,5,2,C.teal);
        }
        rect(x+4,y+25,25,1,C.teal); rect(x+18,y+29,11,3,C.dark);
    }
    function controller() {
        rect(56,48,32,7,C.shadow); rect(52,49,11,10,C.dark); rect(82,49,11,10,C.dark);
        rect(53,47,39,7,C.aqua); rect(55,46,35,2,C.light);
        rect(58,49,7,2,C.dark); rect(60,47,2,6,C.dark); rect(81,49,3,3,C.ochre); rect(86,48,3,3,C.ochre);
    }
    function radar(target) {
        const x=65, y=31;
        for(const radius of [10,19,27]) {
            for(let i=0;i<192;i++) {
                const angle = Math.PI*2*i/192;
                rect(x+Math.round(radius*Math.cos(angle)),y+Math.round(radius*Math.sin(angle)),1,1,radius===27?C.aqua:C.teal);
            }
        }
        line(x-27,y,x+27,y,C.teal); line(x,y-27,x,y+27,C.teal);
        shape([[x,y],[x+17,y-21],[x+26,y-8]],C.teal); line(x,y,x+17,y-21,C.light);
        for (const [px,py] of [[80,20],[53,42],[84,37]]) rect(px-1,py-1,3,3,C.yellow);
        if (target) { rect(74,14,13,1,C.cream); rect(74,26,13,1,C.cream); rect(74,14,1,13,C.cream); rect(86,14,1,13,C.cream); }
    }

    switch (id) {
        case "asset":
            shape([[9,53],[62,41],[130,50],[86,62]],C.dark);
            ingot(35,35); ingot(73,35); ingot(54,21); glint(41,15); glint(108,25);
            break;
        case "share-parcel":
            rect(20,11,54,41,C.teal); rect(22,13,50,37,C.light);
            rect(26,17,42,29,C.dark); rect(28,19,38,25,C.light);
            rect(32,24,14,2,C.teal); rect(32,29,10,2,C.teal);
            for (let i=0;i<3;i++) rect(47+i*5,34-i*4,3,6+i*4,C.teal);
            shape([[78,28],[99,18],[122,27],[100,38]],C.yellow);
            shape([[78,29],[100,39],[100,59],[78,49]],C.gold);
            shape([[101,39],[122,28],[122,48],[101,59]],C.ochre);
            line(88,23,110,33,C.cream,3); rect(109,34,3,9,C.cream); break;
        case "cinema":
            shape([[15,35],[60,16],[72,41],[27,59]],C.dark);
            shape([[31,27],[61,12],[72,36],[42,51]],C.gold);
            rect(75,17,44,32,C.ochre); rect(78,20,38,26,C.yellow);
            rect(81,23,19,20,C.shadow); rect(84,27,13,12,C.teal);
            for (let y=20;y<46;y+=5) rect(103,y,2,3,C.ochre);
            rect(108,25,4,15,C.ochre); glint(24,16); break;
        case "quote-morning":
            ingot(20,36); line(50,36,73,24,C.cream); tag(67,13,"100",C.aqua); break;
        case "quote":
            ingot(20,36); line(50,36,73,24,C.cream); tag(67,13,"102",C.aqua); glint(117,12);
            break;
        case "long": candles(false); break;
        case "short": candles(true); break;
        case "g-longshort":
            line(22,38,43,18,C.aqua,4); rect(34,17,13,4,C.aqua); rect(43,17,4,13,C.aqua);
            line(92,16,116,38,C.gold,4); rect(106,38,14,4,C.gold); rect(116,28,4,14,C.gold);
            controller(); break;
        case "spread":
            tag(22,10,"99",C.aqua); tag(79,31,"101",C.yellow);
            line(53,46,69,46,C.light); line(65,42,69,46,C.light); line(65,50,69,46,C.light);
            break;
        case "book":
            for(let r=0;r<6;r++){
                const width=[44,32,18,26,37,47][r], x=r<3?70-width:75, y=10+8*r;
                rect(x,y,width,6,r<3?C.gold:C.aqua); rect(x,y,width,1,r<3?C.cream:C.light);
            }
            rect(71,6,1,53,C.grid); break;
        case "fees":
            receipt(35,11); coin(79,31); coin(95,37); number("−",80,16,3,C.gold); break;
        case "lever":
        case "g-lever":
            shape([[61,47],[71,29],[81,47]],C.aqua);
            line(26,44,116,22,C.cream,3); coin(32,30);
            for(let i=0;i<3;i++) coin(95+i*3,13-i*3);
            if(id==="g-lever") { number("×5",25,7,2,C.yellow); controller(); }
            break;
        case "margin-full":
        case "margin":
            rect(26,25,86,24,C.dark); rect(29,28,80,18,C.shadow); rect(32,31,id==="margin-full"?68:16,12,id==="margin-full"?C.aqua:C.red);
            rect(113,31,5,12,C.dark); line(53,23,53,51,C.yellow);
            glint(104,15,id==="margin-full"?C.aqua:C.red); break;
        case "arb":
        case "g-arb":
            market(24,17,C.aqua); market(88,12,C.gold);
            line(60,19,82,19,C.light); line(77,15,82,19,C.light);
            line(64,29,84,29,C.yellow); line(64,29,69,33,C.yellow);
            if(id==="g-arb") controller();
            break;
        case "hedge":
            shape([[48,12],[74,5],[98,12],[96,36],[87,48],[73,57],[58,47],[50,34]],C.aqua);
            shape([[74,10],[93,15],[91,34],[84,43],[74,50]],C.teal);
            rect(58,20,4,16,C.light); line(58,20,66,20,C.light,2); line(78,38,89,25,C.yellow,2);
            break;
        case "swap":
            shape([[32,12],[43,7],[51,7],[45,15],[43,24],[47,32],[54,35],[64,35],[55,43],[43,44],[33,40],[27,31],[27,21]],C.yellow);
            glint(64,12); coin(83,36); line(76,49,105,49,C.aqua); line(100,44,105,49,C.aqua);
            break;
        case "g-costs":
            receipt(30,10); rect(79,9,30,37,C.dark); rect(83,13,22,8,C.aqua);
            for(let row=0;row<3;row++) for(let col=0;col<3;col++) rect(83+col*8,24+row*6,5,4,col===2?C.gold:C.light);
            controller(); break;
        case "scanner": radar(false); break;
        case "g-scanner": radar(true); controller(); break;
        default: ingot(54,27);
    }
}
