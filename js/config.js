import { CASE_DROPS } from "./meta-rules.mjs";
// Всё, что настраивается без лезания в код игры: ссылки, баланс, тексты.

export const LINKS = {
    // ссылка на бота / мини-апп (для кнопки «Поделиться»)
    bot: "https://p2p-game.zabivnoy-grisha.workers.dev", // заменить на https://t.me/<бот>/<app>, когда будет мини-приложение
    // куда ведёт кнопка на экране проигрыша: калькулятор «Траектория капитала» (без цифр доходности в самой игре)
    course: "https://nss-casher.com",
    // менеджер отдела продаж: кнопка «Назвать фразу менеджеру» открывает чат с готовым сообщением (кодовые фразы)
    manager: "https://t.me/your_manager",
};

// Баланс. Скорость в метрах (юнитах) в секунду.
export const BALANCE = {
    speedStart: 14,
    speedMax: 30,
    speedRamp: 0.2,         // +м/с за каждую секунду забега (speedMax — на 80-й секунде): старт без отсчёта — сразу бодро
    laneWidth: 1.7,
    jumpPower: 9.2,
    gravity: 30,            // прыжок ~1,4 м и быстрее: препятствия низкие (бак 1,15 м), выше не нужно
    slideTime: 0.65,        // сек, сколько длится подкат
    rowGapStart: 20,        // метров между рядами препятствий в начале
    rowGapMin: 11,          // ...и минимум к концу
    rowTimeMin: 0.42,       // и не чаще раза в столько секунд: в Дубае на скорости 30 ряд шёл каждые 0,23 с — вдвое больше объектов и лаги
    boostTime: 8,           // сек действия бонуса ×2
    stumbleTime: 8,         // как в сабвее: первый удар прощается, но столько секунд ДПС на хвосте — второй удар = поймали
    stumbleSlow: 1.1,       // сек замедления после удара
};

// Почему проиграл — шутки по поводу причины
export const DEATH_TEXT = {
    wind: ["Сдуло Исламом", "Ислам дунул — и всё", "Не удержался на ветру"],
    wall: ["Стена возражений не пустила", "Возражение оказалось крепче", "Два неверных ответа подряд — стоп"],
    hood: ["Споткнулся о ржавый капот", "Капот — 1, Крыс — 0", "Зацепился за тряпки на капоте"],
    cart: ["Врезался в тележку", "Тележка с баулами победила", "Не перепрыгнул тележку"],
    starbox: ["Влетел в ящик со звездой", "Сигналка мигала не зря", "Ящик оказался тяжелее"],
    cop: ["Остановил ДПС: «Откуда золото?»", "Инспектор попросил показать чеки", "Документики! Приехали"],
    caught: ["Споткнулся дважды — Инфоцыган догнал", "Второй удар — и Инфоцыган тут как тут", "Инфоцыган: «Брат, место в чате твоё!» Бежим ещё раз?"],
    block: ["Влетел в бетонный блок", "Бетон не переспоришь", "Блок оказался крепче"],
    roadblock: ["Не перепрыгнул ограждение", "Споткнулся о полосатую балку", "Ограждение — 1, Крыс — 0"],
    atm: ["Врезался в банкомат", "Банкомат зажевал карту", "Снял наличку лбом"],
    dumpster: ["Влетел в мусорный бак", "Бак оказался быстрее", "Мусорка — 1, Крыс — 0"],
    barrier: ["Карту заблокировали по 115-ФЗ", "Банк попросил пояснить происхождение средств", "Блокировка! Надо было пригнуться"],
    car: ["Не успел увернуться от тачки", "Таксист на встречке", "Сбила «девятка»"],
    truck: ["Влетел в фуру", "Фура не уступила", "Не заметил прицеп — а он заметил"],
};

// Фуры — прицеп на всю полосу. У части сзади пандус (rampShare): забегаешь по нему на крышу (roof, м) и бежишь поверху,
// с крыши — прыжок на соседнюю фуру или вниз. Без пандуса фура только объезжается: врезался в торец — забег окончен.
// len — длина кузова, ramp — длина пандуса (м), width — ширина; chance — доля рядов с фурой (от начала забега до
// сложного), twin — вторая фура через полосу, coins — монеты на крыше; locations — где ездят.
// models — своя фура у биома (default — у всех остальных). logo: надпись на модели только на одном борту (+x), поэтому такая
// фура стоит лишь на крайних полосах и бортом с надписью к дороге: на левой — кабиной к герою, на правой — кабиной вдаль
export const TRUCKS = { chance: [0.16, 0.26], rampShare: 0.6, len: 8, ramp: 3, roof: 2.1, width: 1.5, twin: 0.3, coins: 0.8, locations: ["street", "winter", "vietnam"], models: { winter: { url: "models/obj/truck.glb?v=2", logo: true }, default: { url: "models/obj/truck_blue.glb?v=1" } }, yaw: Math.PI / 2, rampUrl: "models/obj/truck_ramp.glb?v=1" };

// Буквы на дороге: за забег одна буква (на метре из at). Слова идут по очереди, потом снова первое; собрал слово — reward USDT сразу в кошелёк
export const LETTERS = { words: ["NSS"], at: [250, 650], reward: 600, height: 0.95, models: { N: "models/obj/letter_n.glb?v=1", S: "models/obj/letter_s.glb?v=1", P: "models/obj/letter_p.glb?v=1", 2: "models/obj/letter_2.glb?v=1" } };

// «Продолжить?» после удара и сцены поимки: столько секунд на апелляцию, потом — итоги забега
export const CONTINUE_TIME = 5;
// старт без отсчёта: столько секунд погоня бежит прямо за спиной и отстаёт
export const INTRO_CHASE = 2.6;

export const TIPS = [
    "Свайп вверх — прыжок через баки",
    "Свайп вниз — подкат под «блокировку»",
    "Тачки только объезжать — свайп влево/вправо",
    "Полосатое ограждение — перепрыгни, бетонный блок и ДПС — объезжай",
    "Капот и тележку можно перепрыгнуть, ящик со звездой — только объехать",
    "Золотая монета «×2» удваивает профит на 8 секунд",
];

// Подсказки на экране загрузки (меняются раз в 3,5 с); <b> — золотым
export const BOOT_TIPS = [
    "Свайп вверх — <b>прыжок</b>, вниз — <b>подкат</b>, в стороны — смена полосы",
    "В рейтинг идёт лучший забег: <b>золото × 10 + метры</b>",
    "Блок прямо перед ударом — <b>парирование</b>, удар не проходит",
    "Тап в голову бьёт сильнее — <b>урон ×1,2</b>",
    "В бета-версии <b>все герои открыты</b> сразу",
    "Золотая монета <b>«×2»</b> удваивает профит на 8 секунд",
    "За золото покупаются <b>герои и бусты</b> в магазине Паши",
];

// Текстуры из папки textures/. Для каждой картинки скрипт tools/maketex.py делает
// карту нормалей (_nor), шероховатости (_rough, для земли) и свечения окон (_glow, для фасадов).
export const TEXTURES = {
    // v7 (tools/pbrgen.py команды): бесшовные PBR — мокрый асфальт, тротуарная плитка, панельный бетон домов, металл
    road: "v7_asphalt_wet",
    sidewalk: "v7_paving_tile",
    wall: "v7_panel_concrete", iron: "v7_metal_scratched",
    // Фасады — снимки домов из Meshy спереди, переведённые в ночь (tools/nightify.py). Картинка — дом целиком:
    // floors — этажей на ней, aspect — ширина/высота, ground — свои подъезды внизу (без нарисованного первого этажа),
    // weight — как часто попадается
    facades: [
        { name: "house1", floors: 7, aspect: 1, weight: 1 },
        { name: "house2", floors: 6, aspect: 1, weight: 1 },
        { name: "house3", floors: 5, aspect: 1.84, ground: true, weight: 2 }, // главный
        { name: "house4", floors: 5, aspect: 1.87, ground: true, weight: 1 },
    ],
};

// Небо и туман вдали (один цвет — дальние дома растворяются в небе), light — сила рассеянного света,
// exposure — общая яркость кадра
// Небо — «сиреневая ночь» (выбрано на макете): градиент от почти чёрного к фиолетовому, звёзды, большая луна с ореолом.
// color — туман у горизонта, hemi — свет неба/земли, moon — цвет «лунного» света, env — полосы для отражений
export const SKY = { color: 0x3e2668, zenith: "#120c30", mid: "#2c1c5c", horizon: "#56347e", light: 1.35, exposure: 1.45, vignette: 0.72, // 29.10: светлее (было 0x2a1848, свет 1.35, экспозиция 1.2, виньетка 0.55)
    hemi: [0xe0b0ff, 0x4a3a90], moon: 0xff9ec8, /* мультяшный неоновый вечер: светлее и сочнее (было 0x8a7ac8, 0x0a0618, 0xb0a0ff) */ stars: 320, /* мелких звёзд больше: небо в 2 раза чётче */ moonDisc: { x: 0.72, y: 0.22, r: 0.09 },
    env: ["#07051a", "#2a1a50", "#6a3aa0", "#120a24", "#030208"] };

// Dubai replaces the old coastal district. Keep VIETNAM and the hero IDs for compatibility.
export const VIETNAM = {
    heroes: ["dima", "tovarus"],
    sky: { zenith: "#536e99", mid: "#d28c87", horizon: "#f4c38a", sun: { x: .43, y: .22, r: .036, color: "#ffe3a2" } },
    skyImage: "textures/vietnam/sky-v1.webp", skyFill: "#f6a86a", // небо-картинка, ниже неё — цвет заката у горизонта
    // дневные облака перекрашиваются в закат прямо в игре: сверху вниз (умножение) и тёплое солнце у горизонта
    dusk: { top: "#4a3f8f", mid: "#c96f8c", low: "#ffb46a", sun: { x: .5, y: .56, r: .5, color: "255,190,110" } },
    fog: 0xdc9a86, near: 65, far: 275, viewFar: 320,
    hemi: [0xffdcc8, 0x6c5c94], light: 1.05, moon: 0xffb27a,
    // постобработка на хорошей графике (Game.applyLook / applyLocationLook): на закате свечение слабое, экспозиция ниже —
    // иначе солнце, небо и стекло сливались в жёлто-белое «мега-свечение»
    post: { bloom: 0.12, exposure: 0.6, grade: 0.35 },
    rowGap: 0.62, // расстояние между рядами преград ×0,62 — преград в полтора раза больше, чем в районе (30.10: «добавь препятствий»)
};

// Активистки на обочине Дубая (js/hecklers.js): кричат лозунги и кидают в Диму и Сашу всё, что под рукой.
// models — свои девушки (Meshy, models/hecklers/girlN.glb), пока не загрузились — прохожая NPCS.girl. clips — общие
// клипы: idle — злой крик на месте («Stand Talking Angry»), throw — «Over Shoulder Throw», из него только начало: release —
// секунда, когда предмет уходит из руки (рука идёт вперёд-вверх), throwEnd — когда вернуться к крику (дальше клип кидает за спину).
// Группа из group[0..1] девушек каждые gap метров (первая — после firstAt); бросок, когда девушка в throwAt по Z;
// предмет летит flight секунд в полосу героя (aimOwn — доля бросков точно в него, остальные — в соседнюю).
// Попадание — только косметическая клякса: без урона, замедления, расхода щита и погони.
// Увернуться — уйти в другую полосу или прыгнуть (выше dodgeY)
export const HECKLERS = {
    models: [1.68, 1.65, 1.66, 1.6, 1.7, 1.66, 1.68, 1.66, 1.64, 1.62].map((height, i) => ({ url: `models/hecklers/girl${i + 1}.glb?v=2`, height })),
    clips: { idle: "shout", throw: "throw", release: 0.85, throwEnd: 1.25 },
    firstAt: 35, gap: [16, 30], group: [3, 5], spawnZ: -78, throwAt: [-30, -20], flight: 0.85, arc: 1.8, aimY: 1.05, // бросок ближе: предмет виден весь полёт, а не влетает издалека за один кадр
    aimOwn: 0.7, dodgeY: 0.9, mark: false, // mark — розовое пятно на дороге, куда прилетит: по просьбе убрано (30.10)
    items: [
        { id: "tomato", w: 5, color: "#d42a1e" },
        { id: "banana", w: 4, color: "#f2d03a" },
        { id: "can", w: 4, color: "#e8e8e8" },
        { id: "slipper", w: 2, color: "#3a7bd5" },
        { id: "coconut", w: 1, color: "#e9e2cf" },
    ],
    shouts: ["Дима Л*Х!", "Женоненавистники!", "Муд*ки!", "Пошли нах*й!", "Товарус — на шоу!", "Разоблачим!", "Позор!",
        "Малахов, забирай их!", "Где ваш замысел?!", "Мы всё видели в тиктоке!", "Саша, стой!", "Дима, признайся!"],
};

// «Довести ночь» — проба (?look=2, startapp=look или «Для теста»): ярче и сочнее, туман дальше, мягче виньетка,
// ореол вокруг героя (glow: цвет, strength — яркость, radius — ширина; js/heroglow.js), сжатие при приземлении,
// вытягивание на взлёте, наклон и доворот при смене полосы. Числа — здесь; по умолчанию выключено
export const LOOK2 = { exposure: 1.42, sat: 1.2, contrast: 1.07, vignette: 0.74, fog: [20, 100], hemi: 1.7, bloom: 0.95,
    glow: { color: 0xc4b6ff, strength: 0.9, radius: 2.2 }, squash: 0.16, stretch: 0.12, lean: 0.38, yaw: 0.28 };

// Графика. "auto" снижает разрешение и качество при устойчивой нехватке FPS.
export const QUALITY = "auto"; // "auto" | "high" | "medium" | "low"

// Уровни графики. auto: телефон — low, компьютер — medium; high выбирается вручную.
// direct — один проход без постобработки; animationHz — частота дальних фоновых анимаций.
// ratio — потолок devicePixelRatio, bloom — во сколько раз уменьшен буфер свечения (0 — без свечения),
// lights — сколько фонарей светят по-настоящему, rain — капель дождя, fps — потолок кадров в игре / в меню,
// lite — облегчённые модели из models/obj/lite (в ~3 раза меньше треугольников, текстуры 512 WebP);
// npc — доля живых NPC со скелетом (девушки, кошки, стайки голубей): на слабом телефоне их меньше, остальные девушки — спрайты.
// aa — сглаживание постобработки: msaa (4 выборки, WebGL2) | fxaa; direct использует сглаживание холста.
// aniso — анизотропная фильтрация текстур моделей (под углом не мылятся).
// hd — HD-текстуры героев (CHARACTERS[…].hd, 2048): "webp" — цвет и нормали; "ktx2" — только цвет, сжатый Basis
// (в памяти видеокарты легче обычной 1024); нет — обычные 1024.
// heat — «тепловой ограничитель» на телефоне: после HEAT_AFTER секунд игры подряд разрешение на ступень ниже (меньше нагрев)
export const HEAT_AFTER = 45;
// «Кино»-обработка кадра (финальный проход, js/game.js OutputShader): тени в холодный сине-бирюзовый, свет в тёплый
// янтарный (shadow/light — множители RGB, grade — сила), зерно плёнки, хроматика к краям объектива, размытие краёв
// на скорости (speedFrom…speedTo м/с → 0…1), menu — мягкое размытие фона в меню (0…1; герой в фокусе).
// Уровень графики: cine 1 — всё, 0.6 — слабее, 0 — выключено
// Свет фонарей без настоящих источников: pool — яркость пятна на асфальте, cone — конуса в дымке, size — ширина пятна (м),
// far — на каком расстоянии (м) гаснут (туман)
export const LAMP_GLOW = { pool: 0.55, cone: 0.09, size: 6, far: 70 };
export const CINE = { shadow: [0.78, 0.96, 1.1], light: [1.2, 1.03, 0.82], grade: 1, contrast: 1.07, sat: 1.06, grain: 0.035, ca: 0.012, speedFrom: 15, speedTo: 30, speed: 1, menu: 1 };
// blob — сила пятна-тени под машинами, баками и урнами (World.groundBlob; 0 — нет): на хорошей графике слабее —
// там есть настоящие тени, на слабой выключено (лишние отрисовки)
export const QUALITY_TIERS = {
    high:   { aa: "msaa", samples: 2, cine: .5, fx: false, blob: 0.3, aniso: 16, hd: "webp", ratio: 1.75, reflections: false, shadows: true, shadowSize: 2048, bloom: 3, bloomStrength: .35, lights: 4, police: true, rain: 700, fps: [120, 40], lite: false, far: 100, runFar: 170, npc: 1, animationHz: 30,
        // Чёткий кадр без зерна/размытия; 2× MSAA вместо полного прохода FXAA.
        // Разрешение не падает по таймеру: адаптация реагирует на устойчивые просадки FPS.
        // 02.11: «лагает везде»: всё в кадре растёт с числом пикселей, и MSAA ×4 съедал четверть видеокарты, свечение в
        // половину экрана — ещё седьмую часть. Теперь MSAA ×2 (края ровные), свечение в трети экрана, плотность до ×1,75
        // вместо ×2 — чётко, а пикселей на четверть меньше. На телефоне мигалки — без настоящего света: это два
        // источника, которые считались в каждом пикселе
        phone: { samples: 2, aniso: 8, bloom: 4, shadowSize: 1024, police: false } },
    medium: { direct: true, animationHz: 30, aa: "fxaa", cine: 0, blob: 0.32, aniso: 4, hd: "ktx2", ratio: 1.15, reflections: false, shadows: false, bloom: 0, lights: 2, police: false, rain: 220, fps: [120, 30], lite: true,  far: 80,  runFar: 130, npc: 0.6, heat: true,
        // телефон по умолчанию (30.10): плотный экран ×2–3 — в 1,15 пикселя картинка была мылом. Пикселей ×1,75 (рисуем без
        // постобработки — это дёшево), герой и ближние NPC — 60 Гц, дальние NPC — 30 Гц. Не тянет — measureFps
        // сам снизит разрешение, потом графику
        // 30.10: ×2,2 на iPhone (экран ×3) — всё ещё мыло. Рисуем в полную плотность экрана (без постобработки это по силам),
        // модели и текстуры — полные, не облегчённые (lite: 512 точек — вблизи на плотном экране размыты)
        // 31.10: чётче дорога и стены вдали (фильтрация ×8). Телефон быстро грелся: плотность ×1,5 вместо ×2, тень героя — пятном,
        // без отражений окружения (самый дорогой расчёт на пиксель у материалов), один источник света.
        // Не тянет — measureFps сам снизит разрешение, затем снимет тень
        // 01.11: «сглаживание» — края лесенкой: плотность ×1,5 (на iPhone сглаживание MSAA почти бесплатно, дорого — пиксели;
        // не тянет — measureFps снизит разрешение сам), дальние прохожие — 20 Гц вместо 12: не дёргаются
        phone: { ratio: 1.35, runFar: 100, animationHz: 30, animationFarHz: 20, animationFar: 55, rain: 90, aniso: 8, lite: true, noEnv: true, lights: 1 } },
    // low: минимум эффектов; активную частоту выбирает настройка кадров, меню ограничено 30 FPS
    low:    { direct: true, animationHz: 20, aa: "fxaa", cine: 0, blob: 0, aniso: 2, ratio: 1.0,  reflections: false, shadows: false, bloom: 0, lights: 1, police: false, rain: 110, fps: [120, 30], lite: true,  far: 62,  runFar: 100, npc: 0.4, heat: true,
        phone: { ratio: 1.3, animationHz: 24, rain: 60, noEnv: true } }, // самый слабый телефон: важнее ровные кадры, чем чёткость
};

// Отделения банков на первых этажах (фото из textures/bank_*). aspect — ширина/высота картинки.
export const BANKS = {
    chance: 0.35,  // доля домов с банком внизу
    height: 3.3,   // высота витрины, м
    list: [
        { name: "bank_alfa1", aspect: 1.37, light: 0xff2030 },
        { name: "bank_alfa2", aspect: 1.53, light: 0xff2030 },
        { name: "bank_alfa3", aspect: 1.5, light: 0xff2030 },
        { name: "bank_alfa4", aspect: 1.68, light: 0xff2030 },
        { name: "bank_sber1", aspect: 1.28, light: 0x20ff50 },
        { name: "bank_sber2", aspect: 1.65, light: 0x20ff50 },
        { name: "bank_sber3", aspect: 1.79, light: 0x20ff50 },
        { name: "bank_sber4", aspect: 1.36, light: 0x20ff50 },
    ],
};

// Банкоматы: препятствие на дороге и декор на тротуарах (фото лицевой стороны из textures/atm*)
export const ATMS = [
    { name: "atm1", aspect: 0.59, light: 0x20ff60 },
    { name: "atm2", aspect: 0.58, light: 0xff2030 },
    { name: "atm3", aspect: 0.56, light: 0x20ff60 },
    { name: "atm4", aspect: 0.51, light: 0xff2030 },
    { name: "atm5", aspect: 0.36, light: 0xff2030 },
];

// 3D-модели из Meshy (models/obj/*.glb, сжаты gltfpack). Для каждого вида — список вариантов.
// size — до какого размера в метрах отмасштабировать по оси axis; rotateY — разворот, чтобы «лицо» смотрело на игрока (+Z).
// Столкновения считаются по габаритам модели (что перепрыгнуть — её верх, длина — по ней же); halfZ/top — переопределить.
// Пока модель грузится, видна процедурная модель или спрайт.
const R = Math.PI / 2;
export const MODELS = {
    car: [
        { url: "models/obj/car_merc.glb?v=1", axis: "z", size: 4.4 },
        { url: "models/obj/car1.glb?v=5", axis: "z", size: 4.4 }, // новая модель 30.10: нос уже к +Z
        { url: "models/obj/car2.glb?v=2", axis: "z", size: 4.4, rotateY: R, noLite: true }], // noLite: упростить без каши на текстуре не вышло (29 тыс.), на лёгкой графике только car1
    police: [ // патрульные машины постов ДПС (инспектор рядом — живой, POLICE_OFFICER)
        { url: "models/obj/patrol1.glb", axis: "z", size: 4.6, rotateY: R },
        { url: "models/obj/patrol2.glb?v=2", axis: "z", size: 4.6, rotateY: R },
        { url: "models/obj/patrol3.glb", axis: "z", size: 4.6, rotateY: R }],
    atm: [
        { url: "models/obj/atm_kiosk.glb", axis: "y", size: 2.4 },
        { url: "models/obj/atm_pair0.glb", axis: "y", size: 2.1 },
        { url: "models/obj/atm_pair1.glb", axis: "y", size: 2.1 }],
    // мусорный бак (Meshy, 30.10) вместо собранного из коробок: размер и высота прыжка — как у прежнего (1,3 × 1 м, крышка 0,75)
    dumpster: [{ url: "models/obj/dumpster.glb?v=1", axis: "x", size: 1.35, top: 0.8, halfZ: 0.55 }],
    cart: [{ url: "models/obj/cart.glb", axis: "y", size: 1.1 }], // выше — не перепрыгнуть (прыжок ~1,6 м, бак — 1,15)
    starbox: [{ url: "models/obj/starbox.glb", axis: "y", size: 1.45 }],
    hood: [{ url: "models/obj/hood.glb", axis: "x", size: 1.6 }],
    block: [
        { url: "models/obj/blockset_a1.glb?v=2", axis: "x", size: 1.4, clean: true },
        { url: "models/obj/blockset_b1.glb?v=2", axis: "x", size: 1.6, clean: true },
        { url: "models/obj/barricade.glb?v=2", axis: "x", size: 1.6, rotateY: R }],
    roadblock: [
        { url: "models/obj/blockset_a0.glb?v=2", axis: "x", size: 1.6, rotateY: R },
        { url: "models/obj/blockset_b0.glb?v=2", axis: "x", size: 1.6, rotateY: R }],
    coin: [{ url: "models/obj/coin_usdt.glb?v=2", axis: "x", size: 0.62 }],
    testo: [{ url: "models/obj/testo.glb", axis: "y", size: 0.8 }],     // баночка тестобустера — полёт
    choline: [{ url: "models/obj/choline.glb", axis: "y", size: 0.8 }], // баночка холина — магнит
    ezhovik: [{ url: "models/obj/ezhovik.glb?v=1", axis: "y", size: 0.85 }], // Ежовик — супербег, только Дубай
    // boost (×2): своей модели нет — золотая монета USDT «×2» строится в World (TRX-монета убрана)
    bin: [{ url: "models/obj/trash1.glb?v=2", axis: "y", size: 0.95 }],
    // неоновая вывеска «ОБМЕН 24/7» над подъездами (модель смотрит в +Z, разворот к дороге — в makeBuilding); glow — самосвечение
    sign: [
        { url: "models/obj/sign_obmen1.glb", axis: "x", size: 2.6, glow: 1.6 },
        { url: "models/obj/sign_obmen2.glb", axis: "x", size: 2.6, glow: 1.6 }],
    can: [{ url: "models/obj/trash0.glb", axis: "x", size: 0.35 }],
    bank: [ // павильоны отделений, size — ширина фасада
        { url: "models/obj/bank_sber.glb", axis: "x", size: 9 },
        { url: "models/obj/bank_alfa.glb", axis: "x", size: 9 }],
};

// Инспектор ДПС (Meshy biped с анимациями): на постах и на полосе кричит или объясняет руками (idle — случайный),
// за героем после первого удара — бежит (run). Пока модель грузится, вместо него спрайт.
export const POLICE_OFFICER = { url: "models/cop_fight.glb?v=76", height: 1.6, idle: ["shout", "talk"], run: "run" }; // ?v — версия, как у героев

// Кто бежит за героем после первого удара (BALANCE.stumbleTime секунд); hud — надпись в забеге.
// Пока модель грузится — инспектор ДПС, а без него спрайт.
// arrest — клип, когда догнала (жест «протокол»), stop/walk — запасные клипы модели
export const CHASER = { url: "models/obj/inspector.glb?v=5", height: 1.72, run: "run", arrest: "cast", hud: "ИНФОЦЫГАН" };
// Свой преследователь у героя (CHARACTERS[…].chaser) вместо Мизулины: за эксклюзивными героями (Дима Мент, Саша Товарус)
// бегает Малахов — и в обычной погоне, и «из принципа» (CHASE_GRUDGE), и в погоне главы 1. Только сам захват перед боем
// главы 1 (ролик) — Мизулина: дальше бой с ней.
// arrest — клип, когда догнал (у Малахова — «Talk Passionately»: горячо говорит, как в студии); caught — текст итога
// Никита Енот: мешок мусора. every — сколько предметов до находки, loot — USDT за неё, rotten — шанс, что вместо находки тухлятина
export const NIKITA_ITEMS = { banana: { url: "models/obj/item_banana.glb?v=2", width: 0.62 }, tomato: { url: "models/obj/item_tomato.glb?v=2", width: 0.46 } };
// кожура: сколько в начале забега, потолок запаса, бросок через плечо и полёт (с); release — доля броска, когда уходит из руки
export const NIKITA_PEEL = { start: 1, max: 3, throwTime: 0.6, release: 0.5, flight: 0.45 };
// Мешок Никиты: сам не открывается. От min предметов можно «Сдать»: чем больше набрал, тем выше награда и шанс, что мешок гнилой.
// can — USDT сразу за банку, tomatoes/tomatoDmg — запас помидоров и прибавка к супер-удару в бою, bin — сколько предметов даёт бак у дороги
export const NIKITA_BAG = { min: 5, max: 30, chance: 0.5, items: ["banana", "tomato", "can"], can: 3, tomatoes: 5, tomatoDmg: 12, bin: 3 };
export const bagLoot = (n) => Math.round(n * 3 + n * n / 10);
export const bagRisk = (n) => Math.min(0.6, 0.05 + Math.max(0, n - NIKITA_BAG.min) * 0.02);
export const CHASERS = {
    malakhov: { url: "models/malakhov.glb?v=1", height: 1.8, run: "run", arrest: "talk", hud: "МАЛАХОВ", name: "Малахов",
        portrait: "img/heroes/malakhov.jpg?v=2", faceY: "36%", // лицо в репликах (рисованный портрет); faceY — где лицо по высоте
        start: "Пусть говорят! А вы куда так бежите?",
        caught: ["Малахов догнал: «Пусть говорят!»", "Второй удар — и ты в студии у Малахова", "Малахов: «Сенсация! Беглец пойман в прямом эфире»"],
        // погоня «из принципа» (после главы 1, CHASE_GRUDGE) — его реплики вместо Мизулины
        grudge: { run: ["Стойте! У нас прямой эфир!", "Пусть говорят — а вы бегите!", "Вся страна смотрит!", "Сенсация! Не уходите на рекламу!"],
            stumble: "Попались! Камера, крупный план!", caught: "Пусть говорят! Двадцать процентов — на гонорар студии.",
            shield: "Опять «без комментариев»?!", dash: "Куда?! Мы ещё не дошли до главного!", gorilla: "Не тормози — Малахову нужен эфир, а не правда." } },
};

// Живые NPC на тротуарах (Meshy, со скелетом). Пока модели нет — девушки спрайтами, кошек и голубей просто нет.
// girl: walkShare — доля гуляющих (остальные танцуют), speed — м/с вдоль тротуара;
// cat: length — длина кошки в метрах; pigeon: стайки у бордюра, взлетают, когда герой подбегает ближе flee метров
export const NPCS = {
    girl: { url: "models/obj/girl_npc.glb", height: 1.7, walk: "walk", idle: "dance", walkShare: 0.4, speed: 1.1 },
    cat: { url: "models/obj/cat.glb", length: 0.55, walk: "walk", count: 3, speed: 0.6 },
    pigeon: { url: "models/obj/pigeon.glb", height: 0.55, flocks: 3, flock: [3, 5], flee: 9 }, // height — с поднятыми крыльями, как в модели
    // Никита Енот: у каждого бака своя сценка. binRim — высота края бака в модели; sitY, insideY, diveY — высота Никиты в сценке
    nikita: { url: "models/obj/nikita.glb?v=7", bin: "models/obj/trash_bin.glb?v=2", binRim: 0.513, panties: "models/obj/panties.glb?v=2", height: 1.78, spots: ["sit", "dig", "inside", "dig"], sitY: 0.67, insideY: 0.1, diveY: -0.75 },
};

// Персонажи (Meshy biped с анимациями): Спиди Гонзалес — мышь, стартовый; Павел Инаков — человек с бородой
// (выкуп), Ислам и Саша Белый — тоже выкуп, Денчик — бесплатно. locked: "текст" — герой виден в меню, но не играбелен.
// ?v=N в url — версия: модели кэшируются на телефоне на неделю, после замены файла номер надо поднять.
// clips — какой клип играть в каждой позе; если позы нет — модель наклоняется (подкат) или играет бег.
// fly — полёт на тестобустере, fall — лицом в асфальт, когда поймал ДПС (нет клипа — играет dead).
// flyClip — кадры клипа полёта (сек): start — присед перед толчком, launch — отрыв от земли, peak — верхняя точка
// (в ней герой летит), touch — касание земли, end — встал из приседа и дальше бежит; ground — сколько секунд
// длится приземление (по умолчанию 0.4); pin — в клипе высота «вшита» в бёдра: в воздухе её гасим, высоту задаёт игра.
// Клипы из Meshy (папка «Персонажи» на Диске): у Спиди и Саши полёт — «Jump with Arms Open» (руки раскинуты в верхней точке).
// hd — HD-текстуры героя для хорошей графики: "models/hd/<id>" → models/hd/<id>_c.webp (цвет) и _n.webp (нормали),
// в той же развёртке, что текстуры внутри модели, 2048 точек. Работают и в бою (hero_<id> берёт hd героя). Нет поля — обычные 1024
// Новые модели команды (30.10, папка «Новые персонажи с новыми анимациями»): в одной .glb и забег, и бой. Имена клипов — общие, собраны
// скриптом из клипов Meshy: бег, прыжок (один отскок), подкат — кувырок, полёт, падение и нокаут — defeat, стойка в меню — greet.
// Чего у героя в файле не было (прыжок, стойка, полёт), перенесено с модели Павла
const HERO_CLIPS = { run: "run", jump: "jump", slide: "slide", dead: "dead", fly: "fly", fall: "fall", idle: "idle", stumble: "stumble", cheer: "cheer", dance: "dance" }; // dance — в меню, перенесён с девушек-прохожих (girl_npc)
const HERO_FLY = { loop: true, speed: 1 }, HERO_TIMES = { dead: 2.2, fall: 1.5 };
export const CHARACTERS = [
    { id: "mouse", name: "Спиди Гонзалес", url: "models/mouse.glb?v=80", hd: "models/hd/mouse_v2", height: 1.75, portrait: "img/heroes/speedy.webp", clips: HERO_CLIPS, flyClip: HERO_FLY, durations: HERO_TIMES },
    { id: "pavel", name: "Павел Инаков", url: "models/pavel.glb?v=83", height: 1.8, portrait: "img/heroes/pavel.jpg", clips: HERO_CLIPS, flyClip: HERO_FLY, durations: HERO_TIMES },
    { id: "islam", name: "Ислам", url: "models/islam.glb?v=80", hd: "models/hd/islam_v2", height: 1.8, portrait: "img/heroes/islam.webp", clips: HERO_CLIPS, flyClip: HERO_FLY, durations: HERO_TIMES },
    { id: "denchik", name: "Денчик", url: "models/denchik.glb?v=80", hd: "models/hd/denchik_v2", height: 1.78, portrait: "img/heroes/denchik.webp", clips: HERO_CLIPS, flyClip: HERO_FLY,
        // бег — хромота из файла команды; durations.run — под шаг на скорости sick.speed, footMax — чтобы не семенил
        durations: { ...HERO_TIMES, run: 2.5 }, footMax: 0.8,
        // больной: весь забег ковыляет с одной скоростью speed (м/с) и без разгона. walls — во сколько раз ближе друг к другу стены и арки
        // (иначе первая — только через минуту, а Мизулина ловит раньше); на catchAt-й секунде его догоняет Мизулина (раз за забег; после апелляции — дальше)
        sick: { speed: 2.5, walls: 0.25, catchAt: 40,
            start: "Денчик хромает — бегать не может, только ковыляет. Инфоцыган уже идёт по следу…",
            catchLine: "Брат, далеко собрался хромая? Купи курс — ногу вылечим.", over: "Инфоцыган: «С такой ногой от меня не уходят»" } },
    { id: "sasha", name: "Саша Белый", url: "models/sasha.glb?v=83", height: 1.82, portrait: "img/heroes/sasha.webp", clips: HERO_CLIPS, flyClip: HERO_FLY, durations: HERO_TIMES },
    // Горилла — бонусный герой (HERO_UNLOCKS: act "all"). В сцене «Маска» (MASK_SCENE) — прежняя models/gorilla.glb: там голова костюма снимается, отдельная сетка
    { id: "gorilla", name: "Горилла", url: "models/gorilla_hero.glb?v=6", hd: "models/hd/gorilla_v2", height: 1.9, portrait: "img/heroes/gorilla.jpg", clips: HERO_CLIPS, flyClip: HERO_FLY, durations: HERO_TIMES },
    // Дима Мент и Саша Товарус — герои по фото. Без сюжета: эксклюзив за 250 Карт (HERO_UNLOCKS).
    // free — только свободный бег: без глав, табличек, боссов и Мизулины (за ними гонится Малахов)
    { id: "dima", name: "Дима Мент", url: "models/dima.glb?v=87", height: 1.82, chaser: "malakhov", free: true, portrait: "img/heroes/dima.jpg?v=2", clips: HERO_CLIPS, flyClip: HERO_FLY, durations: HERO_TIMES },
    // рост 1.7: по плейтесту «длинный через чур» рядом с остальными (было 1.84)
    { id: "tovarus", name: "Саша Товарус", url: "models/tovarus.glb?v=87", height: 1.7, chaser: "malakhov", free: true, portrait: "img/heroes/tovarus.jpg", clips: HERO_CLIPS, flyClip: HERO_FLY, durations: HERO_TIMES },
    { id: "nikita", name: "Никита Енот", url: "models/nikita_hero.glb?v=2", height: 1.72, free: true, portrait: "img/heroes/nikita.webp?v=2", clips: HERO_CLIPS, flyClip: HERO_FLY, durations: HERO_TIMES },
];

// Герои, которых пока нельзя выбрать: в списке «Герои» с портретом и пометкой «Скоро»
export const SOON_HEROES = [
];

// Объекты-спрайты, вырезанные из концептов (textures/sprites/*.webp, tools/cutout.py).
// height — высота в метрах; obstacle — может стоять на полосе; top — высота, которую надо перепрыгнуть.
export const SPRITES = {
    cop: { height: 1.9, obstacle: true, variants: [
        { name: "cop1", aspect: 0.436 }, { name: "cop2", aspect: 0.631 }, { name: "cop3", aspect: 0.539 }] },
    block: { height: 1.15, obstacle: true, variants: [
        { name: "block1", aspect: 1.213 }, { name: "block2", aspect: 1.076 }, { name: "block3", aspect: 1.107 }, { name: "block4", aspect: 1.309 },
        { name: "block5", aspect: 1.082 }] },
    hood: { height: 0.8, obstacle: true, top: 0.72, variants: [{ name: "hood1", aspect: 1.537 }] },
    cart: { height: 1.35, obstacle: true, top: 0.95, variants: [{ name: "cart1", aspect: 0.779 }] },
    // lamp — где на картинке светится фонарь: доли ширины (от центра) и высоты (от низа)
    starbox: { height: 1.45, obstacle: true, variants: [
        { name: "starbox1", aspect: 0.742, lamp: { x: -0.2, y: 0.8, color: 0xff4010 } }] },
    roadblock: { height: 1.05, obstacle: true, top: 0.95, variants: [
        { name: "roadblock1", aspect: 1.279 }, { name: "roadblock2", aspect: 1.465 }] },
    police: { height: 1.95, variants: [{ name: "police1", aspect: 1.701 }, { name: "police2", aspect: 1.65 }] },
    girl: { height: 1.7, variants: [{ name: "girl1", aspect: 0.436 }, { name: "girl2", aspect: 0.639 }] },
    bin: { height: 0.95, variants: [{ name: "bin1", aspect: 0.764 }, { name: "bin2", aspect: 0.789 }] },
    can: { height: 0.3, variants: [{ name: "can1", aspect: 1.26 }, { name: "can2", aspect: 1.25 }] },
};

// Частота препятствий (веса)
export const OBSTACLE_MIX = {
    dumpster: 18, roadblock: 12, barrier: 16, car: 12, atm: 9, block: 11, cop: 9, hood: 9, cart: 8, starbox: 8,
};

// Музыка и звуки — mp3 (трек меню — m4a) в audio/. У меню (и экрана проигрыша) и у забега свои треки, идут по кругу;
// на паузе забег играет тише. Громкость 0…1; у звука может быть несколько вариантов — играет случайный.
// Чего здесь нет (монетка USDT, отсчёт, «погнали»), синтезирует audio.js.
export const SOUNDS = {
    music: {
        menu: ["audio/music_menu_enzro.mp3"], // ENZRO — «Ты не бойся ночи» (по кругу); прежние: music_menu3.m4a («Музыка в меню 3 главная»), music_menu.mp3 — не играют
        run: ["audio/music_chicago.mp3"], // есть ещё audio/music_v2.mp3 — пока не играет
    },
    // своя музыка забега у героя (Диск, папка «Звуки»): «СаняБелый» и «Ислам песня» (23 с, по кругу); у остальных — music.run
    // nikita — «Бомж» (Сектор Газа): файл audio/music_nikita.mp3 кладёт команда (права на трек — у неё); пока файла нет — музыка района
    heroMusic: { mouse: ["audio/music_speedy.aac"], sasha: ["audio/music_sasha.mp3"], islam: ["audio/music_islam.mp3"], nikita: ["audio/music_nikita.mp3"] },
    // громкость своей музыки героя относительно общей: «СаняБелый» сведена на ~3,6 дБ тише «Чикаго» — ×1,8 (+5 дБ)
    heroMusicGain: { sasha: 1.8 },
    // музыка забега по биому (своя музыка героя важнее). Зимний и ночной треки на ~2 дБ тише «Чикаго»
    biomeMusic: { vietnam: ["audio/music_dubai.mp3"], street: ["audio/music_night.mp3"], winter: ["audio/music_winter.mp3"] },
    biomeMusicGain: { street: 1.3, winter: 1.2 },
    musicVolume: { menu: 0.6, run: 0.6, pause: 0.2 }, // меню 0.6: трек ENZRO на ~2,6 дБ тише прежнего (было 0.45)
    ambience: { url: "audio/ambience.mp3", volume: 0.25 }, // фоновый шум улицы во время забега
    sfx: {
        swipe: { urls: ["audio/swipe1.mp3", "audio/swipe2.mp3", "audio/swipe3.mp3"], volume: 0.6 }, // полоса, прыжок, подкат
        hit: { urls: ["audio/crash.mp3", "audio/crash2.mp3"], volume: 0.9 },
        // тяжёлый удар: хук (каждый третий в связке), удар с замахом, супер, ярость, «VS», проигранный раунд. Звука «crash»
        // в списке не было — всё это шло беззвучно. Те же записи, громче и ниже (rate — высота)
        crash: { urls: ["audio/crash.mp3", "audio/crash2.mp3"], volume: 1, rate: 0.8 },
        boost: { urls: ["audio/purchase.mp3"], volume: 0.7 }, // золотая монета ×2 и прочие «бонусы»
        whistle: { urls: ["audio/police_whistle.mp3"], volume: 0.6 }, // пробегаешь мимо ДПС
        busted: { urls: ["audio/police.mp3"], volume: 0.6, max: 3.5 }, // поймал ДПС; файл ~12 с — гасим после сцены задержания
        record: { urls: ["audio/achievement.mp3"], volume: 0.8 }, // новый рекорд, новая глава
        buy: { urls: ["audio/purchase.mp3"], volume: 0.8 }, // покупка в магазине, выкуп героя
        chest: { urls: ["audio/chest.mp3"], volume: 0.8 }, // кейс открылся
    },
};

// ---- Экономика: кошелёк, магазин, кейсы, главы (сценарий — артефакт «Сценарий Покорителя») ----

// Главы сюжета: сколько USDT надо заработать за всё время (траты не мешают)
// Главы по сценарию «Воронка»: за каждую — кодовая фраза, её называют менеджеру. wall — общая стена главы
// (чаще других появляется в забеге, пока идёт эта глава). Финал — экзамен у босса Инакова (следующий этап).
export const CHAPTERS = [
    // boss — у главы свой босс (сюжет из STORIES): такая глава засчитывается победой в бою, остальные — по цели
    { name: "Выход со вклада", goal: 1000, phrase: "ЗОЛОТО", wall: "think", place: "Зимний район · станция «Биржа»", boss: "mizulina" },
    // goal главы 2 — порог главы 3: было 50 000 — при 200–400 USDT за забег это 100+ забегов, первая часть упиралась в стену
    { name: "Ночь на рынке", goal: 10000, phrase: "СИГНАЛ", wall: "later", place: "Ночной город · торговый зал", boss: "cop" },
    { name: "Золото и валюта", goal: 100000, phrase: "КАПИТАЛ", place: "Золото и валюта · экзамен у Инакова", boss: "pavel", final: true },
];
// Глава засчитывается только после победы над её боссом (profile.data.beaten — сколько боссов побеждено).
// Набрал цель главы — в забеге выходит её босс. Не победил — он ждёт в следующем забеге уже с WAIT_AT метров.

// Боссы глав (сценарий v2.3; босс главы 1 — Мизулина). Механика одна: босс бежит впереди спиной вперёд и бросает
// «возражения» по полосам (сначала подсвечивается полоса, потом летит предмет) — увернись; собери need «козырей»
// (золотые монеты на свободной полосе) — босс повержен. Три фазы, с каждой быстрее и больше полос.
// Вариации: wind — порывы ветра (Ислам), double — по две полосы сразу, fake — подсветка обманная (одна из двух
// подсвеченных пустая), exam — финал: между фазами стена-вопрос Инакова (в режиме без вопросов — арка).
// model — glb (null — заглушка: спрайт-плашка с портретом), throw — чем бросает (вид препятствия);
// she — «побеждена» в окне победы.
export const CHAPTER_BOSSES = [
    { id: "inspector", name: "Инфоцыган", model: "models/obj/inspector.glb?v=5", height: 1.72, clip: "run", portrait: null,
        throw: "cop", need: 6, every: [1.6, 1.3, 1.1], speed: 15, vary: [],
        intro: "Брат, куда бежишь? У меня есть связка 4%, все бесплатно клянусь!",
        mid: "Последнее место в чате, только для тебя!",
        win: "Ладно… пойду запишу сторис.",
        lose: "Место в чате за тобой. Жду в следующем забеге." },
    { id: "denchik", name: "Денчик", model: "models/denchik.glb?v=80", height: 1.78, clip: "run", portrait: "img/heroes/denchik.webp",
        throw: "block", need: 8, every: [1.4, 1.15, 0.95], speed: 17, vary: ["double"],
        intro: "Дорого? Давай посчитаем, во сколько тебе обходится стоять на месте.",
        mid: "Цифры не врут. Беги быстрее.",
        win: "Посчитал: стоять дороже, чем бежать. Ты в плюсе.",
        lose: "Баланс не сошёлся. Пересчитаем в следующий раз." },
    { id: "sasha", name: "Саша Белый", model: "models/sasha.glb?v=83", height: 1.82, clip: "run", portrait: "img/heroes/sasha.webp",
        throw: "dumpster", need: 10, every: [1.3, 1.05, 0.85], speed: 19, vary: ["double"],
        intro: "Первый миллион начинается с первого «да». Покажи, что ты его скажешь.",
        mid: "В Тюмени холодно, а мы горячие!",
        win: "Вот это хватка. Миллион сам себя не соберёт — но ты соберёшь.",
        lose: "Рано тебе в промзону. Возвращайся." },
    { id: "islam", name: "Ислам", model: "models/islam.glb?v=80", height: 1.8, clip: "run", portrait: "img/heroes/islam.webp",
        throw: "barrier", need: 12, every: [1.2, 0.95, 0.8], speed: 20, vary: ["double", "wind"],
        intro: "Не сейчас? Ветер ждать не будет.",
        mid: "Крыши — это наш спортзал. Держись!",
        win: "Устоял. Ветер теперь за тобой, не против тебя.",
        lose: "Сдуло. Сейчас — тоже время, приходи ещё." },
    { id: "pavel", name: "Павел Инаков", model: "models/pavel.glb?v=83", height: 1.8, clip: "run", portrait: "img/heroes/pavel.jpg",
        throw: "cop", need: 12, every: [1.1, 0.9, 0.75], speed: 21, vary: ["double", "exam"], final: true,
        intro: "Возражения слышал все. Покажи, что ты их прошёл.",
        rounds: ["Разминка. Ты уже это слышал.", "Теперь честно. Что мешает именно тебе?", "Последний. Ответь, как будто это уже твоя жизнь."],
        win: "Экзамен сдан. Кодовое слово для менеджера: КАПИТАЛ",
        lose: "Почти. Возвращайся, когда будешь готов. Я подожду." },
];
// Бой: calm — сколько метров тишины перед боссом (ряды не спавнятся), WAIT_AT — с какого метра выходит
// отложенный босс, warn — сколько секунд подсвечена полоса до броска, throwZ — откуда летит (м впереди)
export const BOSS_FIGHT = { calm: 120, waitAt: 250, warn: 0.9, throwZ: -46, reward: [150, 400, 800, 1500, 2500, 5000] };

// Режим без вопросов: вместо стен-возражений — арки профита (три арки на полосах, одна золотая ×3 — беги в неё).
export const ARCHES = { firstAt: 160, every: [200, 280], reward: [3, 8, 20] };

// «Ислам дует»: стоит у обочины, порыв ветра сносит героя на полосу в сторону от него. Удержаться — тапать
// (taps раз за gust секунд), увернуться — подкатом или в прыжке. Выкуплен Ислам — не дует: «Своих не сдуваю».
// npc — Ислам у обочины (новая модель в чёрном): idle — спокойная стойка героя (тот же скелет, что у models/islam.glb;
// прежний stand был прыжком и крутился целиком), вдох и порыв руками — windMotion; yaw — доворот, чтобы дул поперёк дороги
export const WIND = { firstAt: 420, every: [420, 620], inhale: 1.6, gust: 2.4, minGust: 0.9, push: 2.4, taps: 4, reward: 3, startZ: -10, curbX: 3.2,
    npc: { url: "models/obj/islam_wind.glb?v=4", height: 1.8, idle: "stand", yaw: -0.9 } };
// inhale — вдох (камера на Исламе, замедление), gust — порыв, push — с какой скоростью сносит (м/с) без тапов;
// не натапал taps за порыв — проигрыш («Сдуло Исламом»). startZ — за сколько метров до Ислама начинается вдох:
// было 15 — за вдох и порыв (~27 м) он уезжал за камеру, и на телефоне «Ислам дует!» шло без Ислама в кадре;
// с 22 м он крупно в кадре весь вдох и порыв (с 34 м был совсем мелким) и за камеру не уезжает: на вдохе герой замедляется

// «Ислам вентилирует»: стоит у обочины с большим напольным вентилятором. В зоне его ветра (zone метров до и после
// вентилятора) бег медленнее (slow) и героя ровно сносит от Ислама со скоростью drift м/с — примерно полоса в секунду;
// препятствия на дороге остаются. Держать полосу — свайпами против ветра (свайп — снова точно на полосе).
// warn — за сколько метров до зоны вентилятор раскручивается и появляется подсказка. Устоял — reward USDT.
// Ислам выкуплен или «Устойчивость» — не сносит. Со стенами-возражениями и «Ислам дует» не совпадает: следующая стена —
// не ближе gap/2 метров за зоной ветра, следующий порыв — не ближе gap метров.
// after — сколько метров ветер ещё дует, когда вентилятор уже позади (дальше 12 м он уезжает за камеру)
// Струя бьёт из вентилятора: сносит только в ней — zone 4 м до вентилятора и after 3 м после (было 18 и 9: сносить
// начинало задолго до вентилятора), зато сильнее — drift 2,6 (было 0,9): за проход примерно полоса. warn 40 — за сколько
// метров до струи вентилятор раскручивается, слабо дует и появляется подсказка
export const VENT = { firstAt: 650, every: [480, 720], zone: 4, after: 3, warn: 40, slow: 0.55, drift: 2.6, reward: 5, gap: 110 };

// Экзамен Инакова — часть финального боя (CHAPTER_BOSSES, final): три стены-вопроса между фазами, в каждой —
// тип клиента, на котором игрок чаще ошибается; нужно pass верных из 3. portrait — плашка, пока нет модели босса
export const BOSS = { pass: 2, portrait: "img/heroes/pavel.jpg" };

// Реплики героев на старте забега (сценарий v2) и Мизулиной, когда выбегает за героем
// ГС-отзывы героев о проекте — только настоящие голосовые самих ребят: file — запись (audio/voice/…, mp3/m4a/ogg),
// text — дословная расшифровка их же слов, hero — id из CHARACTERS. Пустой список — кнопки «Голосовое» в «Героях» нет
export const VOICE_REVIEWS = [
    // { hero: "pavel", file: "audio/voice/pavel.m4a", text: "…" },
    { hero: "nikita", file: "audio/voice/nikita.ogg" }, // голосовое из Telegram (Drive «озвучка игра»); расшифровки пока нет
];

export const HERO_LINES = {
    mouse: ["За Спиди! За Пашу! За НСС!", "За НСС!", "За Спиди! За Пашу! За НСС!", "Ариба! Кто думает, тот догоняет", "Быстрее, чем твоё «потом»"],
    denchik: ["Посчитал: стоять дороже, чем бежать", "+8% к монетам, потому что я всё посчитал"],
    sasha: ["Первый миллион начинается с первого «да»", "В Тюмени холодно, а мы горячие"],
    islam: ["Ветер за мной, не против меня"],
    pavel: ["Возражения слышал все. Покажи, что ты их прошёл"],
};
export const CHASER_LINES = { start: "Брат, куда бежишь? У меня есть связка 4%, все бесплатно клянусь!", reply: "Ариба! Своя голова дороже!" };

// Разовые начисления всем игрокам. Сервера у игры нет (кошелёк — у игрока в облаке Telegram), поэтому так:
// каждый аккаунт получает подарок один раз — при первом входе после обновления; id запоминается в профиле
// и уходит в облако, на втором телефоне не повторится. В кошелёк, но не в «заработано» — главы не перескакивают.
// Новое начисление — новая строка с новым id; убрать строку — новым игрокам больше не дают (выданное остаётся).
// Валюта теперь одна — начисляется только usdt. trx и gems — что выдавалось до одной валюты: подарочные TRX
// при пересчёте остатка TRX в USDT не считаются (Profile.load)
export const GRANTS = [
];

// Ежедневный вход (только USDT, shop_v6): награда за 1…7-й день подряд; 7-й — набор «Королевский Сон»
// Ежедневные задания (js/quests.mjs): count на день из pool, награда USDT каждому, bonus — за все сразу
// always — задание в наборе каждый день (остальные выбираются по дате)
export const DAILY_QUESTS = { count: 3, bonus: 300, pool: [
    { id: "learn", text: "Пройди урок или игру в Тренажёре", goal: 1, usdt: 200, always: true },
    { id: "dist", text: "Пробеги 1 000 м за один забег", goal: 1000, usdt: 150 },
    { id: "runs", text: "Сделай 3 забега", goal: 3, usdt: 100 },
    { id: "usdt", text: "Собери 300 золота в забегах", goal: 300, usdt: 150 },
    { id: "cards", text: "Подбери 2 слитка", goal: 2, usdt: 250 },
    { id: "roof", text: "Забеги на крышу фуры 3 раза", goal: 3, usdt: 200 },
    { id: "jump", text: "Прыгни 40 раз", goal: 40, usdt: 100 },
    { id: "slide", text: "Сделай 20 кувырков", goal: 20, usdt: 100 },
] };

export const DAILY = [
    { usdt: 100 }, { usdt: 200 }, { usdt: 300 }, { usdt: 400 }, { usdt: 600 }, { usdt: 800 }, { set: "son" },
];

// Стены-возражения: вопрос над дорогой и три таблички с ответами на полосах — беги в правильную.
// В банке правильный ответ всегда первый, в игре таблички перемешиваются. Новичков не стыдим и над ними не шутим.
// type — тип клиента: цвет и значок таблички (арты Жупела — потом), по ошибкам менеджер понимает, с кем говорит.
export const CLIENT_TYPES = {
    arch: { name: "Профит", color: "#e9c25a", tag: "$" }, // режим без вопросов
    novice: { name: "Новичок", color: "#c8743a", tag: "01" },
    breakup: { name: "После расставания", color: "#ff9f1c", tag: "02" },
    pro: { name: "Опытный", color: "#e9c25a", tag: "03" },
    aimless: { name: "Без цели", color: "#9aa3ad", tag: "04" },
    partner: { name: "Ищет спутницу", color: "#a3d65c", tag: "05" },
    priority: { name: "Другие приоритеты", color: "#35e39b", tag: "06" },
    common: { name: "Возражение", color: "#e3343a", tag: "НСС" },
    // v2.5: таблички глав — страх босса главы
    fear1: { name: "Соблазн", color: "#ff4a2e", tag: "Гл.1" },
    fear2: { name: "Рынок", color: "#d4c22a", tag: "Гл.2" },
    fear3: { name: "Экзамен Инакова", color: "#e9c25a", tag: "Гл.3" },
    practice: { name: "Практика перед боем", color: "#35e39b", tag: "БОЙ" },
};
// куда бежать за ответом: подпись на кнопке ответа в карточке вопроса и на табличке полосы
export const LANE_LABELS = ["◀ ВЛЕВО", "▲ ПРЯМО", "▶ ВПРАВО"];
export const WALLS = {
    firstAt: 160,     // метров до первой стены
    every: [220, 300], // и дальше между стенами (случайно в пределах)
    reward: 0,        // v2.8: награда за стену убрана
    streak: 5,        // столько правильных подряд — ×2 на streakTime секунд
    streakTime: 12,
    chapterWall: 0.35, // доля стен «главы» (общая стена текущей главы)
};
// Банк вопросов (сценарий v2, 30 штук): правильный ответ всегда первый, в игре таблички перемешиваются
export const QUESTIONS = [
    { type: "novice", q: "У меня не получится", a: ["Начну с первого маленького шага", "Не моё, и всё", "Сначала накачаюсь"] },
    { type: "novice", q: "Я некрасивый или уже не тот возраст", a: ["Важнее то, что я делаю", "Значит, шансов нет", "Подожду, пока само сложится"] },
    { type: "novice", q: "Не знаю, что сказать при знакомстве", a: ["Этому можно научиться", "Лучше промолчу", "Скажу заученную фразу"] },
    { type: "novice", q: "Боюсь отказа", a: ["Отказ — это просто опыт", "Не буду подходить вообще", "Подойду, только если 100% уверен"] },
    { type: "novice", q: "Мне стыдно просить помощи", a: ["Просить помощи — это сила", "Сам как-нибудь", "Посмотрю ролики"] },
    { type: "breakup", q: "Хочу её вернуть", a: ["Сначала разберусь, что пошло не так", "Буду писать ей каждый день", "Забуду и закроюсь"] },
    { type: "breakup", q: "Больше никому не доверяю", a: ["Доверие можно выстроить заново", "Все одинаковые", "Лучше быть одному"] },
    { type: "breakup", q: "Я во всём виноват", a: ["Сделаю выводы и пойду дальше", "Буду винить себя", "Виновата только она"] },
    { type: "breakup", q: "Нет сил ни на что", a: ["Начну с заботы о себе", "Буду лежать, пока не пройдёт", "Заглушу работой"] },
    { type: "breakup", q: "Сразу найду новую, чтобы забыть", a: ["Сначала восстановлюсь", "Клин клином", "Неважно, кто"] },
    { type: "pro", q: "Я и так всё умею", a: ["Можно тратить меньше сил и получать больше", "Мне учиться нечему", "Просто удача"] },
    { type: "pro", q: "Знакомств много, а толку мало", a: ["Пора поменять подход", "Нужно ещё больше знакомств", "Так у всех"] },
    { type: "pro", q: "Отношения быстро заканчиваются", a: ["Научусь их удерживать", "Так и задумано", "Найду следующую"] },
    { type: "pro", q: "Техники перестали работать", a: ["Нужен подход, а не техники", "Найду новые фишки", "Девушки стали другими"] },
    { type: "pro", q: "Мне скучно", a: ["Поставлю новую цель", "Это и есть успех", "Брошу всё"] },
    { type: "aimless", q: "Просто хочу развиваться", a: ["Назову, что конкретно хочу изменить", "Как-нибудь само", "Почитаю ещё"] },
    { type: "aimless", q: "Не знаю, чего хочу", a: ["Разберусь с наставником", "Потом пойму", "Буду как все"] },
    { type: "aimless", q: "Всё и так нормально", a: ["Нормально — не значит хорошо", "Не трогаю, что работает", "Ничего не изменится"] },
    { type: "aimless", q: "Попробую всё понемногу", a: ["Выберу одно направление", "Чем больше, тем лучше", "Потом решу"] },
    { type: "aimless", q: "Цели — это для других", a: ["Маленькая цель тоже цель", "Мне не надо", "Пусть ставят за меня"] },
    { type: "partner", q: "Устал от случайных встреч", a: ["Научусь выбирать свою женщину", "Буду ждать ту самую", "Возьму количеством"] },
    { type: "partner", q: "Хорошие девушки все заняты", a: ["Научусь их встречать", "Значит, не судьба", "Подожду, пока освободятся"] },
    { type: "partner", q: "Хочу семью, но не получается", a: ["Разберу, что мешает", "Само получится", "Женюсь на первой"] },
    { type: "partner", q: "Боюсь ошибиться с выбором", a: ["Пойму, что мне важно", "Буду выбирать вечно", "Доверюсь случаю"] },
    { type: "partner", q: "Мне некогда искать", a: ["Встроюсь в свой ритм", "Как-нибудь найдётся", "Найду после работы, через годик"] },
    { type: "priority", q: "Сейчас важнее деньги", a: ["Уверенность помогает и в делах", "Отношения потом", "Одно другому мешает"] },
    { type: "priority", q: "Нет времени", a: ["Хватит и часа в неделю", "Займусь, когда разгребусь", "Это не важно"] },
    { type: "priority", q: "Сначала спорт, потом всё остальное", a: ["Можно совмещать", "Только по очереди", "Брошу спорт"] },
    { type: "priority", q: "Отношения отвлекают от цели", a: ["Хорошие отношения дают силы", "Они только мешают", "Пусть будут, но без вложений"] },
    { type: "priority", q: "Разберусь, когда стану успешным", a: ["Успех легче, когда рядом поддержка", "Сначала миллион", "Это не про меня"] },
    { type: "common", id: "think", q: "ПОДУМАЮ", a: ["Решу сейчас, чего хочу", "Отложу на потом", "Спрошу у друзей"] },
    { type: "common", id: "price", q: "ДОРОГО", a: ["Это вложение в себя", "Найду бесплатно", "Потом накоплю"] },
    { type: "common", id: "later", q: "НЕ СЕЙЧАС", a: ["Лучшее время — сейчас", "После Нового года", "Когда будет настроение"] },
];

// Выкуп героев (кого нет в списке — доступен сразу; locked в CHARACTERS — не продаётся)
// shop_v6: героев не продаём — открываются действиями. act: subscribe / invite / boss (победа над боссом главы N) /
// razbor (запись на бесплатный разбор) / egg (пасхалка). Кого нет в списке (Спиди) — сразу.
// Подписку и приглашение проверить из игры нельзя — засчитываем по нажатию (до появления бэкенда).
export const HERO_UNLOCKS = {
    denchik: { act: "subscribe", text: "Подпишись на @Nesuschiystore", btn: "Подписаться" },
    islam: { act: "invite", text: "Пригласи друга в игру", btn: "Пригласить друга" },
    sasha: { act: "boss", chapter: 3, text: "Пройди главу 3 «Золото и валюта»", btn: "Пройди главу 3" },
    pavel: { act: "razbor", text: "Запишись на бесплатный разбор", btn: "Записаться на разбор" },
    gorilla: { act: "all", text: "Бонус за всё: пройди все главы и выполни задания", btn: "Бонус за всё" },
    // act "cards" — эксклюзив за Карты (cards; srv — id покупки на сервере, цена там же — api/_lib/cards.mjs CARD_PRICES).
    // exclusive — не открываются бетой (BETA_ALL_HEROES); за ними бегает свой преследователь (CHASERS)
    dima: { act: "cards", cards: 250, srv: "hero_dima", exclusive: true, text: "Эксклюзив · 250 Карт (их дают девушки на обочине)", btn: "Купить" },
    nikita: { act: "cards", cards: 650, srv: "hero_nikita", exclusive: true, text: "Эксклюзив · 650 Карт (их дают девушки на обочине)", btn: "Купить" },
    tovarus: { act: "cards", cards: 250, srv: "hero_tovarus", exclusive: true, text: "Эксклюзив · 250 Карт (их дают девушки на обочине)", btn: "Купить" },
};
// Бета-тест: все герои открыты сразу, без заданий (подписка, друг, глава 3, разбор, бонус Гориллы). Задания и их
// проверка остаются — за них очки рейтинга, и сделанное запоминается. После беты — false: герои снова открываются действиями
export const BETA_ALL_HEROES = true;
// Кнопки «Для теста» в настройках у всех: бой с любым боссом, все герои, пройти сюжет заново. Перед релизом — false
export const BETA_TEST_BUTTONS = true;
// Бонусный герой Горилла открывается сам, когда сделано всё из списка (проверка — Profile.bonusSteps)
export const GORILLA_BONUS = [
    { id: "story", text: "Пройти все главы и экзамен Инакова" },
    { id: "razbor", text: "Записаться на разбор" },
    { id: "anketa", text: "Заполнить анкету Гориллы" },
    { id: "store", text: "Подписаться на NS Store" },
    { id: "invite", text: "Позвать друга в игру" },
];
export const HERO_PRICES = {}; // совместимость: выкупа за USDT больше нет

// Умения героев: lane — быстрее смена полосы, coinBonus — каждая N-я монета даёт +1, slide — подкат дольше.
// На обороте карточки героя: title — прозвище, pros и cons — плюсы и минусы списком
export const HERO_PERKS = {
    mouse: { title: "Быстрые лапы", pros: ["Смена полосы на 15% быстрее", "+4% золота", "Перехват: сменил полосу — монеты рядом подлетают"], cons: ["Лёгкий: погоня после удара дольше"], lane: 1.15, coinBonus: 25 }, // каждая 25-я монета +1 = +4%
    pavel: { title: "Чует спред", pros: ["Смена полосы на 15% быстрее", "+10% золота", "Подкат длиннее", "Сделка: 5 верных табличек подряд — +150 золота"], cons: ["Ошибка обнуляет серию"], lane: 1.15, coinBonus: 10, slide: 1.25 },
    islam: { title: "Вечно задыхается", pros: ["Одна ошибка на стене прощается", "Воздуханство: 8,5 с сдувает всё и всех на пути, раз за забег"], cons: ["Спотыкается на бегу", "Смена полосы на 20% медленнее"], lane: 0.8, wallForgive: 1, winded: 22, windedLines: ["Дыхалка… погодите…", "Зачем я столько дул?", "Ой, нога… Кто тут бордюр поставил?", "Я устал. Можно без погони?"] }, // winded — раз в столько секунд выдыхается и спотыкается
    denchik: { title: "Больной", pros: ["Мозг команды: +10% золота"], cons: ["Только ковыляет — бегать не может", "На середине пути его догоняет Инфоцыган", "Смена полосы на 15% медленнее"], lane: 0.85, coinBonus: 10 },
    sasha: { pros: ["+1 жизнь за забег", "Смена полосы на 15% быстрее", "+20% золота", "Братва: 8,5 с кортеж впереди сносит всё на полосе, раз за забег"], cons: ["Братва стоит 50 золота за забег"], lane: 1.15, extraLife: 1, coinBonus: 5 },
    gorilla: { title: "Бонусный герой", pros: ["+1 жизнь за забег", "+25% золота", "Ярость: 40 монет — 4 с сносит всё на пути"], cons: ["Погоня после удара дольше"], extraLife: 1, coinBonus: 4 },
    dima: { title: "Свой среди постов", pros: ["+15% золота", "Удостоверение: инспектор пропускает и даёт +10 золота"], cons: ["Иногда проверка: притормозит"], coinBonus: 7 },
    tovarus: { title: "Спекулянт", pros: ["+12% золота", "Вложить: через 10 с золото вернётся ×1,5"], cons: ["С шансом 40% — только половина"], coinBonus: 8 },
    nikita: { title: "Король мусорок", pros: ["NSS ×1,5", "Мешок: сдай вовремя — или он сгниёт", "Баки у дороги дают мусор", "Банка — золото, помидор — в бой, банан — кожура"], cons: ["От него пахнет: девушки дают Карты вдвое реже", "Смена полосы на 15% медленнее"], lane: 0.85, trash: true, stink: true },
};

// Приколы героев. btn — своя кнопка в забеге (Game.useQuirk), charges — сколько раз за забег; без btn — работает само.
// chase — во сколько раз дольше погоня после удара (минус лёгких и злых героев)
export const HERO_QUIRKS = {
    mouse: { grab: 0.6, grabEvery: 3, chase: 1.25 }, // перехват: сменил полосу — монеты рядом подлетают grab секунд, не чаще раза в grabEvery с
    pavel: { dealEvery: 5, deal: 150 }, // закрытие сделки: столько верных табличек подряд — бонус USDT
    dima: { badge: 10, check: 0.15 }, // удостоверение: инспектор пропускает и даёт USDT, но с шансом check проверяет — герой притормаживает
    islam: { btn: "Воздуханство", emoji: "🌪️", charges: 1, time: 8.5, reach: 32 }, // time секунд сдувает на reach м вперёд препятствия, людей и погоню, сам неуязвим
    sasha: { btn: "Братва", emoji: "🚘", charges: 1, cost: 50, time: 8.5, cars: ["models/obj/brigade_car.glb?v=1", "models/obj/car_merc.glb?v=1"], carLen: 4.6, carWidth: 1.5, carDelay: [0.15, 0.55], carSpring: 5.5, carYaw: 0.07, carLean: 0.012 }, // time секунд кортеж едет впереди по полосе героя и сносит всё на пути, за cost USDT забега
    gorilla: { btn: "Ярость", emoji: "🦍", coins: 40, time: 4, smash: 5, chase: 1.25 }, // coins монет копят заряд: time секунд сносит всё на пути, smash USDT за препятствие
    tovarus: { btn: "Вложить", emoji: "📈", charges: 3, share: 0.3, max: 100, min: 10, wait: 10, win: 0.6, up: 1.5, down: 0.5 }, // вложил долю USDT забега: через wait с вернётся ×up с шансом win, иначе ×down
};

// Активные умения героев — кнопка в забеге, один раз за забег. kind: turbo — быстрее и неуязвим, magnet — монеты
// тянутся, x2 — двойные USDT, ram — столько стен подряд засчитываются без ответа (charges)
export const HERO_SKILLS = {
    mouse: { name: "Спред 4%", text: "8 с двойное золото", kind: "x2", time: 8 },
    denchik: { name: "Магнит", text: "8 с монеты тянутся к тебе", kind: "magnet", time: 8 },
    islam: { name: "Попутный ветер", text: "5 с ускорение и защита", kind: "turbo", time: 5 },
    sasha: { name: "Таран", text: "3 стены подряд — без ответа", kind: "ram", charges: 3 },
    pavel: { name: "Напор", text: "4 с быстрее и неуязвим", kind: "turbo", time: 4 },
    nikita: { name: "Гонка на баке", text: "8 с неуязвим верхом на баке и куча монет", kind: "dive", time: 8, usdt: 30 },
};

// «НЕ СУЩИЙ STORE» (каталог shop_v4_bady): бусты на один забег — только за монеты (price, игровой кошелёк),
// бусты — за игровые USDT (shop_v6), наборы открываются действиями (SETS ниже).
// Купленные копятся и тратятся на старте забега, не больше BOOST_LIMIT за забег. Цены в рублях не показываем:
// у каждой карточки кнопка «Заказать настоящие» → NS_STORE_URL. Тексты — сценарий v2.2 / shop_cards_texts_v1.
export const NS_STORE_URL = "https://t.me/Nesuschiystore";
export const BOOST_LIMIT = 2;
export const BOOST_TIME = 8.5; // сколько секунд действует любой буст NS Store (Берсерк: столько же полёт и столько же таран после него)
// photos — настоящие продукты NS Store в витрине карточки (img/shop/bady/<файл>.webp, фон вырезан): [файл, подпись]
// art?v=N — версия картинки: img/ кэшируется на телефоне на неделю, после замены файла номер надо поднять
export const BOOSTS = [
    { id: "fokus", name: "Фокус", text: "8,5 с: верный ответ на стене подсвечен, монеты тянутся к тебе", line: "«Голова чистая — ответ очевидный.»", price: 3500, art: "img/shop/boost_fokus.png?v=2",
        photos: [["focus_ezhovik", "Ежовик"], ["focus_alpha_gpc", "ALPHA-GPC"], ["focus_l_teanin", "Л-Теанин"], ["focus_bakopa", "Бакопа"], ["focus_ginkgo", "Гинкго билоба"]] },
    { id: "ryvok", name: "Рывок", text: "8,5 с: +15% скорости и прыжок выше", line: "«Ноги помнят, куда бежать.»", price: 3000, art: "img/shop/boost_ryvok.png?v=2",
        photos: [["ryvok_kreatin", "Креатин"], ["ryvok_sigma_protein", "SIGMA PROTEIN"], ["ryvok_bcaa", "BCAA 2:1:1"], ["ryvok_citrullin", "Цитруллин"]] },
    { id: "ustoychivost", name: "Устойчивость", text: "8,5 с: ветер Ислама не сносит с полосы", line: "Ислам: «Даже я не сдую.»", price: 2500, art: "img/shop/boost_ustoychivost.png?v=2",
        photos: [["ustoychivost_gorilla_flex", "GORILLA FLEX"]] },
    { id: "spokoystvie", name: "Спокойствие", text: "8,5 с: одна ошибка на стене прощается", line: "Инфоцыган: «Сегодня бесплатно, брат.»", price: 4000, art: "img/shop/boost_spokoystvie.png?v=2",
        photos: [["spokoystvie_ashvaganda", "Ашваганда"], ["spokoystvie_magniy_glicinat", "Магний глицинат"], ["spokoystvie_da_hun_pao", "Да Хун Пао"], ["spokoystvie_shu_puer", "Шу пуэр"]] },
    { id: "shchit", name: "Щит", text: "8,5 с: одно столкновение не считается", line: "«Запас прочности никогда не лишний.»", price: 4500, art: "img/shop/boost_shchit.png?v=2",
        photos: [["shit_d3", "Витамин D3"], ["shit_omega3", "Омега-3"], ["shit_cink", "Цинк"], ["shit_d3_k2", "D3 + K2"], ["shit_magniy_taurat", "Магний таурат"]] },
    { id: "berserk", name: "Берсерк", text: "8,5 с летишь на пампе, потом 8,5 с таран: до 3 стен без ответа", line: "«Возражения? Не слышу.»", price: 6000, charges: 3, art: "img/shop/boost_berserk.png?v=2",
        photos: [["berserk_testobooster", "Тестобустер"], ["berserk_maka", "Мака"], ["berserk_tongkat_ali", "Тонгкат Али"]] },
    { id: "magnit", name: "Магнит", text: "8,5 с: монеты и буквы летят к тебе", line: "«Всё нужное — само в руки.»", price: 3000, art: "img/shop/boost_magnit.png?v=2",
        photos: [["magnit_zhenshen", "Женьшень"], ["magnit_nac", "NAC"], ["magnit_q10", "Коэнзим Q10"], ["magnit_chesnok", "Чеснок"]] },
];
// Наборы (shop_v6): не продаются — открываются действием, действуют 3 забега, состав настоящих не показываем.
// unlock: exam — экзамен Инакова; code — кодовое слово от менеджера (codes — какие принимаем, заглушка до
// списка от отдела продаж); daily — 7 дней входа подряд; event — особая фраза или событие (пока закрыто).
export const SET_RUNS = 3;
export const SETS = [
    { id: "gberserk", name: "Гормональный Берсерк", text: "Берсерк + Щит на 3 забега", how: "Награда за экзамен у Инакова", line: "Инаков: «Заслужил. Теперь беги дальше.»", unlock: "exam", give: { berserk: 3, shchit: 3 }, art: "img/shop/set_gormonalnyy_berserk.png" },
    { id: "ebobo", name: "Финансовый Ебобо", text: "×2 монеты и Магнит на 3 забега", how: "Кодовое слово от менеджера", line: "Саша Белый: «Миллион сам себя не соберёт.»", unlock: "code", codes: ["ЕБОБО", "КАПИТАЛ"], give: { magnit: 3 }, x2runs: 3, art: "img/shop/set_finansovyy_ebobo.png" },
    { id: "rama", name: "Рама Два Ван Дамма", text: "Рывок + Устойчивость на 3 забега", how: "Кодовое слово от менеджера", line: "Ислам: «Крыши — это наш спортзал.»", unlock: "code", codes: ["РАМА", "КАПИТАЛ"], give: { ryvok: 3, ustoychivost: 3 }, art: "img/shop/set_rama_dva_van_damma.png" },
    { id: "son", name: "Королевский Сон", text: "Спокойствие на 3 забега", how: "7 дней входа подряд", line: "«Выспался — и Инфоцыган не догонит.»", unlock: "daily", give: { spokoystvie: 3 }, art: "img/shop/set_korolevskiy_son.png" },
    { id: "boroda", name: "Бородатый Ублюдок", text: "Скин «Борода» на 3 забега", how: "Особая фраза или событие — скоро", line: "«Борода не делает мужчиной. Но выглядит мощно.»", unlock: "event", art: "img/shop/set_borodatyy_ublyudok.png" },
];
// Баночки на дороге. Тестобустер — дикий памп: герой взлетает над препятствиями и собирает USDT в воздухе,
// потом приземляется. Холин — ум притягивает умные мысли, а заодно и монеты (магнит).
// chance — шанс баночки в ряду, gap — минимум рядов между баночками
export const POWERUPS = {
    testo: { name: "Тестобустер", text: "дикий памп, летишь!", hud: "ПАМП", time: 5, height: 4.2, color: 0x35e39b },
    choline: { name: "Холин", text: "мысли и золото тянутся к тебе", hud: "ХОЛИН", time: 10, color: 0xf2c46b },
    ezhovik: { name: "Ежовик", text: "супербег, тебя не остановить!", hud: "ЕЖОВИК", time: 3, speed: 1.5, color: 0xffb13b, location: "vietnam" }, // только в Дубае: там бегают Дима и Саша Товарус
};
// «Карта» — редкая вторая валюта (js/cards.js, economy_v7: банковская карта, решение Гриши). Девушка с картой у края
// дороги; perRun — максимум за забег: первая гарантированно после firstAt м, следующая через nextGap м; в погоне и в бою
// не появляется. edge — насколько за крайней полосой стоит (м; бордюр — в 1.35 м за ней, стоит вплотную к нему),
// spawnZ — где появляется, idleSpeed — темп «танца». lines — что говорит девушка, когда герой забрал карту (cards_texts_v1).
// Бросок: когда девушка ближе tossAt м, она кидает карту дугой (tossTime с) на свою крайнюю полосу, на tossAhead м ближе
// к герою; карта висит над асфальтом на высоте roadY и крутится, размер — roadScale. Забирает, кто пробежал по этой полосе.
// banks — чьи карты раздают (по кругу, две подряд не повторяются): название на карте, реплика над девушкой (line),
// «чья» для подсказки (of), цвета карты: фон bg, волна wave, надписи ink, свечение glow. Логотипов нет — только название и цвет
// Сцена «Маска» перед экзаменом Инакова (v6, сценарий Жупелихи docs/scenario/scene_mask_v1.md). Реплики — дословно;
// on: false — бой без сцены. model — Горилла (человек в костюме, mixamorig, клипы idle/turn/grab_head/walk, голова — сетка gorilla_head)
export const MASK_SCENE = { on: true, model: "models/gorilla.glb",
    lines: { gorilla: "Дальше… сам. Я буду рядом. Ближе, чем думаешь.", speedy1: "Ты чего? Мы же почти дошли.", speedy2: "…Паша?!",
        pavel1: "Всю дорогу подсказывал тебе я. Теперь — без подсказок.", speedy3: "Так это ты мне про биржу, про верификацию, про всё?..",
        pavel2: "Я. Потому что меня самого когда-то никто не предупредил.", pavel3: "Я не враг. Я экзамен. Покажи, чему научился.",
        outro: "Сдал. Дальше уже не игра — теперь подсказывать будешь ты." } };
export const CARDS = { perRun: 2, firstAt: 300, nextGap: [500, 800], edge: 1.15, spawnZ: -70, idleSpeed: 0.45, cardSize: 1.5,
    tossAt: -38, tossAhead: 4, tossTime: 0.55, roadY: 0.95, roadScale: 1.6,
    banks: [
        { id: "g100", name: "100 г", line: "Держи слиток!", of: "100 г", bg: ["#f2c94c", "#a8761a"], ink: "#5a3a00", glow: 0xffd24a },
        { id: "g250", name: "250 г", line: "Лови золото!", of: "250 г", bg: ["#f0c44a", "#a06f15"], ink: "#5a3a00", glow: 0xffd24a },
        { id: "g500", name: "500 г", line: "Держи слиток!", of: "500 г", bg: ["#f4cd55", "#ad7b1d"], ink: "#5a3a00", glow: 0xffd24a },
        { id: "g1000", name: "1 кг", line: "Тяжёлый, держи!", of: "1 кг", bg: ["#f6d35e", "#b38220"], ink: "#5a3a00", glow: 0xffd24a },
    ],
    lines: ["Лови!", "Аккуратнее, он тяжёлый!", "Только не теряй!", "Быстрый какой…", "Это тебе на удачу"], missed: "Эх, слиток ушёл",
    first: "Слиток — редкая валюта. Копи на бусты, которых нет за золото" };
// За слитки (economy_v7): на следующий забег, обмена на золото нет
// srv — id покупки на сервере (api/_lib/cards.mjs, CARD_PRICES): цены там должны совпадать с cards здесь
export const CARD_DASH = { meters: 500, speed: 1.8 }; // «Рывок» за слитки: первые 500 м быстрее и без урона
export const CARDS_DURING_STORY_CHASE = true; // девушки со слитком во время сюжетной погони Мизулиной (ждёт решения Гриши)
export const CARD_SHOP = [
    { id: "x2", srv: "x2run", cards: 5, name: "Двойное золото", text: "Весь забег золото считается вдвойне" },
    { id: "late", srv: "mizlate", cards: 8, name: "Фора", text: "Инфоцыган стартует на 10 секунд позже" },
    { id: "magnet", srv: "magnetrun", cards: 12, name: "Магнит на весь забег", text: "Монеты сами летят к тебе весь забег" },
    { id: "dash", srv: "dash", cards: 15, name: "Рывок 500 м", text: "Первые 500 м — быстрее и без урона" },
];
export const POWERUP_SPAWN = { chance: 0.08, gap: 8 };

// Апелляция — продолжить забег после проигрыша, один раз за забег
export const APPEAL_PRICE = 1500;
export const APPEAL_ENABLED = true;

// Прокачка навсегда: сколько секунд действует монета TRX ×2 на уровнях 1…5 и цена следующего уровня
export const UPGRADES = {
    x2: { name: "Золотая монета ×2", text: "Дольше действует ×2 с дороги", times: [8, 10, 12, 15, 18, 21], prices: [2000, 3500, 6000, 10000, 16000] },
};

// Кейсы. Награды (только USDT, TRX убраны — бывшие TRX пересчитаны ×300): usdt [от, до], boosts (сколько случайных добавок), all (по одной каждой), level (уровень прокачки)
// color — цвет свечения кейса; art — картинка кейса (img/cases/*.webp, прозрачный фон; null — нарисованная заглушка);
// video — ролик открытия на чёрном фоне (video/case_*.mp4, накладывается «осветлением»), burst — секунда ролика,
// когда кейс раскрылся и бьёт свет: в этот момент вспышка и лента наград. Иконки наград — CASE_ITEM_ART ниже.
// Что выпадает — в js/meta-rules.mjs: тот же список читает сервер
export const CASES = [
    { id: "weekly", name: "Кейс недели", text: "Золото и NSS. Только 3 раза в неделю", color: "#8d5cf0", art: "img/cases/conqueror.webp", video: "video/case_conqueror.mp4", burst: 4.4, price: 5000, weekly: true, drops: CASE_DROPS.weekly },
    { id: "merchant", name: "Финансовый Ебобо", text: "Золото, добавки, прокачка", color: "#e3343a", art: "img/cases/merchant.webp", video: "video/case_merchant.mp4", burst: 4.4, price: 2500, drops: CASE_DROPS.merchant },
    { id: "conqueror", name: "Покоритель Наташек", text: "Только редкое и лучше", color: "#ff8a1f", art: "img/cases/conqueror.webp", video: "video/case_conqueror.mp4", burst: 4.4, price: 9000, drops: CASE_DROPS.conqueror },
];
// Иконки наград в ленте и в окне приза (img/cases/items/*.webp, прозрачный фон). null — нарисованная заглушка.
// usdt_s — монета (< 1000), usdt_m — стопка (1000–4999), usdt_l — мешок (5000–19 999), usdt_xl — сейф (20 000+). Добавка — картинка самой добавки.
export const CASE_ITEM_ART = { usdt_s: "img/cases/items/usdt_s.webp", usdt_m: "img/cases/items/usdt_m.webp", usdt_l: "img/cases/items/usdt_l.webp", usdt_xl: "img/cases/items/usdt_xl.webp", level: "img/cases/items/level.webp" };
export const USDT_TIERS = { m: 1000, l: 5000, xl: 20000 }; // usdt_xl — сейф (20 000+)
// заголовок окна выигрыша по редкости (captions.md)
export const RARITY_TITLE = { common: "Твоё", rare: "Неплохо!", epic: "Жирно!", legend: "Вот это заход!" };

export const RARITY = {
    common: { name: "Обычное", color: "#9aa3ad" },
    rare: { name: "Редкое", color: "#35e39b" },
    epic: { name: "Эпическое", color: "#ff8a1f" },
    legend: { name: "Легендарное", color: "#e9c25a" },
};

// ---- Сюжеты и бой 1 на 1 (вместо боссов глав) ---------------------------------------------------------
// Сюжет: забег со стенами-возражениями до quota верных ответов (ошибка счёт не сбрасывает), потом «БОСС» и бой.
// Без вопросов — бой после noqDistance метров. Проиграл — сюжет с начала (забег + возражения заново).
// Следующие сюжеты — новые записи: opponent — ключ в FIGHTERS. План боссов: 1 — Мизулина, 2 — Полиция,
// 3 — Павел Инаков (дальше сюжетная линия от него). Пока для теста — один бой Спиди против Павла.
export const STORIES = [
    // v2.6: Мизулина гонится, пока идут 1.1–1.3; перед 1.4 догоняет по сценарию → ролик → бой; после K.O. — табличка 1.4
    // и забег дальше, а Мизулина бегает «из принципа» (CHASE_GRUDGE)
    // chapter — в какой главе (CHAPTERS, с 1) идёт сюжет: три главы, в каждой свой босс; mask — перед боем сцена «Маска» (Горилла снимает голову костюма)
    { id: 1, chapter: 1, name: "Глава 1 · Выход со вклада", title: "Инфоцыган", opponent: "mizulina", type: "fear1", fear: "Соблазн", answerUsdt: 250, reward: { usdt: 3000 },
        chase: true, badge: "Своя голова на плечах",
        questions: [
            // глава 1 — не экзамен по правилам, а соблазны: неверный ответ звучит заманчиво, разбор — с юмором
            { id: "1.1", q: "Гуру обещает +30% в месяц без риска", a: ["Гарантий не бывает, считаю сам", "Отдам ему — он же на Ламбо"],
                ok: "Доход — это сделки и расчёт, а не чужие обещания.",
                err: "«Без риска» говорят те, кто рискует твоими деньгами. Гарантий на рынке не бывает." },
            { id: "1.2", q: "В чате продают «сигналы»: купи и повторяй", a: ["Разберусь сам, сигналы не покупаю", "Куплю — там же скрины профита"],
                ok: "Свою голову сигналом не заменишь.",
                err: "Скрины профита рисуются за минуту. Убытки в чат не постят." },
            { id: "1.3", q: "Советуют вложить все сбережения сразу", a: ["Начну с суммы, которой готов рискнуть", "Всё сразу — быстрее разбогатею"],
                ok: "Сначала разберись, потом увеличивай.",
                err: "Всё сразу — значит, всё и под риском." },
        ],
        after: { id: "1.4", q: "Предлагают взять кредит на торговлю", a: ["В кредит не торгую", "Возьму — отобью за месяц"],
            err: "Кредит в оборот — бег с гирей на шее. Торгуют своими деньгами." },
        catchLine: "Брат, куда собрался? Место в чате последнее!", heroLine: "Я доберусь до станции «Биржа».",
        chaseHint: "Доберись до станции «Биржа». Отвечай на таблички — это твоя броня перед боем.",
        afterKo: "Своя голова. Свои деньги. Свои решения. Беги дальше.",
        afterLead: "Мимо инфоцыгана прошёл. Остался последний соблазн.", // v2.7 §13.1: перед 1.4
        hint: "Я тебя этому учил… в смысле, все так учат.", // v2.7 §13.2: намёк «Горилла = Павел», после 1.1–1.3
        before: { boss: "Брат, у меня всё бесплатно! Почти.", gorilla: "Первая преграда. Следи за замахом и вовремя ставь блок." } },
    { id: 2, chapter: 2, name: "Глава 2 · Ночь на рынке", title: "Маржин-колл", opponent: "cop", type: "fear2", fear: "Рынок", learn: "g-lever", answerUsdt: 500, reward: { usdt: 6000 },
        questions: [
            { id: "2.1", q: "Что такое спред?", a: ["Разница цены покупки и продажи", "Комиссия за вход в чат"],
                err: "Спред — разница между ценой покупки и продажи. Чем он шире, тем дороже сделка." },
            { id: "2.2", q: "Цена пошла против тебя", a: ["Стоп-лосс ставлю заранее", "Жду — само развернётся"],
                err: "Надежда — не стратегия. Где выходить, решают до входа." },
            { id: "2.3", q: "Как оценить результат сделки?", a: ["Учесть комиссии и возможные потери", "Смотреть только на красивую цифру"],
                err: "Учитывай все расходы и риски, а не только красивую цифру." },
            { id: "2.4", q: "Брокер даёт большое плечо", a: ["Считаю риск, а не только плечо", "Беру максимум — больше заработаю"],
                err: "Плечо умножает и прибыль, и убыток. Не рассчитал — придёт Маржин-колл." },
        ],
        hub: "Ночной рынок проверит твои расчёты. Впереди Маржин-колл: пройди «Плечо» в Тренажёре — это броня на бой.",
        hint: "Я на таком уже обжигался… в смысле, мой знакомый. Горилла. Ну, ты понял.", // намёк «Горилла = Павел» растёт от главы к главе
        before: { boss: "Ваша маржа ниже уровня! Довнесите средства!", gorilla: "Он бьёт сериями. Дождись паузы и контратакуй." } },
    { id: 3, chapter: 3, name: "Глава 3 · Золото и валюта", title: "Павел Инаков", opponent: "pavel", learn: "g-arb", type: "fear3", fear: "Последний экзамен", answerUsdt: 1000, reward: { usdt: 12000 }, final: true, mask: true,
        questions: [
            { id: "3.1", q: "Что такое связка MOEX ↔ Forex?", a: ["Сделки на двух площадках, итог — по обеим", "Одна ставка на рост золота"],
                err: "В связке две стороны: MOEX и Forex. Результат считают по обеим вместе." },
            { id: "3.2", q: "MOEX +10 000 ₽, Forex −8 000 ₽. Итог по связке?", a: ["+2 000 ₽", "+10 000 ₽"],
                err: "Считаем обе стороны: 10 000 − 8 000 = 2 000 ₽." },
            { id: "3.3", q: "Разница цен меньше комиссий", a: ["Пропускаю сделку", "Захожу — разница же есть"],
                err: "Если комиссии больше разницы, сделка в минусе ещё до старта." },
            { id: "3.4", q: "Обещают арбитраж совсем без риска", a: ["Риск есть: исполнение, комиссии, курс", "Раз арбитраж — значит без риска"],
                err: "Без риска не бывает. Цена может уйти, пока исполняется вторая сторона.",
                line: ["Павел Инаков", "Вижу, учился. Теперь — экзамен."] }, // v2.8 §14
        ],
        hub: "Первой сотне игроков положено по 10 золота. Беги",
        hint: "Павел тебя не пожалеет. Я его знаю. Лучше, чем хотелось бы.",
        before: { boss: "Возражения слышал все. Теперь покажи, что ты их прошёл.", gorilla: "Это последний бой. Блокируй, парируй и выбирай момент для удара." } },
];
// Экзамен Инакова (глава 3, v2.6 и economy_v7): 9 вопросов, Павел падает после need верных, игрок — после lives ошибок,
// time секунд на ответ. Верный — первый (в бою перемешиваются). num — задача с числом: верно — сразу супер.
// solve — решение, которое показываем после верного; err — разбор ловушки. Боевые ситуации от Жупелихи — потом сюда.
export const EXAM = { need: 7, lives: 3, time: 4, list: [
    { q: "Друг говорит: торговать на бирже — это незаконно. Что ответишь?", a: ["Законно через лицензированного брокера", "Незаконно, всё в серую", "Законно через любого «брокера» из чата"],
        solve: "Через лицензированного брокера — законно.", err: "«Брокер» из чата — бой без перчаток. Только лицензированные брокеры." },
    { q: "Доход с торговли нужно оформлять?", a: ["Да: ИП или самозанятость", "Нет, и так сойдёт", "Оформлю на друга"],
        solve: "Доход оформляют: ИП или самозанятость.", err: "Неоформленный доход — это вопросы от налоговой." },
    { q: "Где оформить самозанятость?", a: ["В «Мой налог» или на Госуслугах", "В чате у гуру", "Нигде, это не нужно"],
        solve: "Онлайн: «Мой налог» или Госуслуги.", err: "Самозанятость оформляют в «Мой налог» или на Госуслугах." },
    { q: "MOEX +10 000 ₽, Forex −8 000 ₽. Итог по связке?", a: ["+2 000 ₽", "+18 000 ₽", "−8 000 ₽"], num: true,
        solve: "10 000 − 8 000 = 2 000 ₽", err: "Считаем обе стороны вместе: плюс десять, минус восемь." },
    { q: "MOEX +6 000 ₽, Forex −7 000 ₽. Итог по связке?", a: ["−1 000 ₽", "+6 000 ₽", "+13 000 ₽"], num: true,
        solve: "6 000 − 7 000 = −1 000 ₽", err: "Связка тоже бывает в минусе: шесть плюс, семь минус." },
    { q: "Разница по связке 3 000 ₽, комиссии 1 000 ₽. Что осталось?", a: ["2 000 ₽", "4 000 ₽", "3 000 ₽"], num: true,
        solve: "3 000 − 1 000 = 2 000 ₽", err: "Комиссии вычитают из разницы, а не прибавляют." },
    { q: "Доход каждый месяц одинаковый?", a: ["Нет, доход неровный", "Да, гарантированно", "Да, если купить сигналы"],
        solve: "Доход неровный: бывают тихие периоды и сильные дни.", err: "Гарантий на рынке не бывает." },
    { q: "Просят перевести деньги мимо брокера, обещают +2%", a: ["Отказываюсь, только через брокера", "Соглашусь, 2% не валяются", "Соглашусь один раз"],
        solve: "Мимо брокера защиты нет.", err: "Два процента сверху — плата за то, чтобы тебя кинули." },
    { q: "Когда начинать?", a: ["С малого и с наставником", "Когда накоплю миллион", "Когда всё изучу сам"],
        solve: "Старт с малого и с наставником.", err: "Пока копишь и изучаешь, другие уже учатся на практике." },
] };
// ---- Тренажёр: уроки и мини-игры про биржу (js/learn.js, js/minigames.js, расчёты — js/trade-math.mjs) ----------
// Путь по шагам: следующий открывается, когда пройден предыдущий. lesson — экраны: текст с бытовым примером (title,
// text, ex — пример в рамке) и вопрос (q, a — верный первый, в игре перемешиваются; ok — после верного, err — разбор).
// game — мини-игра. group — с этого шага в списке начинается новая группа. reward — золото за первое прохождение. Все цифры — учебные: это не обещание дохода и не совет.
// ranks: after — после какого шага звание; master дополнительно требует сданный экзамен Инакова (глава 3).
// armor — сколько зарядов главы даёт пройденная мини-игра её босса (STORIES[].learn): +HP в бою, подсказки на экзамене
export const LEARN = {
    note: "Деньги и прибыль в тренажёре ненастоящие. Учебные цифры и сценарии — не инвестиционная рекомендация и не обещание дохода: на рынке бывают и убытки.",
    armor: 2,
    ranks: [
        { id: "novice", name: "Новичок" },
        { id: "trader", name: "Трейдер", after: "g-longshort" },
        { id: "arb", name: "Арбитражник", after: "g-arb" },
        { id: "master", name: "Покоритель Московской Биржи", after: "g-scanner", exam: true },
    ],
    steps: [
        { id: "asset", group: "Основы: лонг и шорт", kind: "lesson", title: "Актив", sub: "Что вообще покупают и продают", reward: 300, screens: [
            { title: "Актив — то, что можно купить и продать", text: "Золото, доллар, евро, акция компании — всё это активы. У каждого есть цена, и она меняется.",
                ex: "Золотое кольцо — тоже актив: сегодня в ломбарде за него дают одну цену, через месяц — другую." },
            { q: "Что из этого — актив?", a: ["Слиток золота", "Поход в кино", "Обещание гуру"],
                ok: "Слиток можно купить и продать по цене рынка.", err: "Актив — то, что можно купить и продать. Обещание продать нельзя." },
        ] },
        { id: "quote", kind: "lesson", title: "Котировка", sub: "Цена, которая всё время двигается", reward: 300, screens: [
            { title: "Котировка — текущая цена актива", text: "Её видят все участники рынка. Купили больше — цена выше, продали больше — ниже.",
                ex: "Как табло на заправке: утром одна цена бензина, вечером другая, и все водители видят новую." },
            { q: "Котировка золота выросла с 10 000 до 10 200 ₽. Что это значит?", a: ["Золото подорожало на 200 ₽", "Мне заплатят 200 ₽", "Золото подешевело"],
                ok: "Котировка — просто цена. Заработать на ней можно, только если у тебя есть позиция.", err: "Котировка — это цена актива. Выросла — значит, подорожало." },
        ] },
        { id: "long", kind: "lesson", title: "Лонг", sub: "Ставка на рост: растёт — плюс, падает — минус", reward: 300, screens: [
            { title: "Лонг — купить сейчас, чтобы продать дороже", text: "Открыл лонг (кнопка BUY) — ждёшь роста. Цена выросла — прибыль, упала — убыток.",
                ex: "Купил билеты на концерт заранее по 3 000 ₽. Ближе к дате они стоят 4 000 — продал, +1 000. Концерт перенесли и билеты подешевели — минус." },
            { q: "Ты в лонге. Цена упала. Что с позицией?", a: ["Убыток", "Прибыль", "Ничего не изменилось"],
                ok: "Лонг зарабатывает только на росте.", err: "Лонг — ставка на рост. Цена упала — позиция в минусе." },
        ] },
        { id: "short", kind: "lesson", title: "Шорт", sub: "Ставка на падение: падает — плюс, растёт — минус", reward: 300, screens: [
            { title: "Шорт — продать сейчас, выкупить дешевле", text: "Брокер даёт актив взаймы, ты продаёшь его сейчас (кнопка SELL), а потом выкупаешь и возвращаешь. Упала цена — разница твоя.",
                ex: "Занял у соседа дрель, продал за 5 000 ₽, купил такую же за 4 000 и вернул. +1 000. А если дрели подорожали до 6 000 — минус 1 000. Расти цена может сколько угодно, поэтому убыток в шорте ничем не ограничен." },
            { q: "Ты в шорте. Цена выросла. Итог?", a: ["Убыток", "Прибыль", "Ноль"],
                ok: "Шорт зарабатывает на падении и теряет на росте.", err: "Шорт — ставка на падение. Цена выросла — выкупать дороже, это убыток." },
        ] },
        { id: "g-longshort", kind: "game", game: "longshort", title: "Игра «Лонг и шорт»", sub: "100 000 учебных ₽ и три сделки", reward: 1000 },
        { id: "spread", group: "Сделка и плечо", kind: "lesson", title: "Спред", sub: "Разница между покупкой и продажей", reward: 300, screens: [
            { title: "Спред — разница цен покупки и продажи", text: "В один и тот же момент купить актив чуть дороже, чем продать. Эта разница — спред, и её платишь при каждой сделке.",
                ex: "Обменник у метро: купить доллар — 92 ₽, сдать — 90 ₽. Два рубля разницы — спред обменника." },
            { q: "Покупка 10 050 ₽, продажа 10 000 ₽. Какой спред?", a: ["50 ₽", "10 050 ₽", "0 ₽"],
                ok: "Чем уже спред, тем дешевле сделка.", err: "Спред — разница: 10 050 − 10 000 = 50 ₽." },
        ] },
        { id: "book", kind: "lesson", title: "Биржевой стакан", sub: "Очередь заявок на покупку и продажу", reward: 300, screens: [
            { title: "Стакан — кто по какой цене готов купить и продать", text: "Сверху — заявки продавцов, снизу — покупателей. Купить сразу можно по лучшей цене продавца, продать сразу — по лучшей цене покупателя. Между ними — спред.",
                ex: "Как доска объявлений на рынке: «продам картошку по 52 ₽», «куплю по 50 ₽». Сделка случается, когда кто-то соглашается на чужую цену." },
            { q: "В стакане лучшая цена продажи 10 050 ₽, покупки — 10 000 ₽. Хочешь купить сразу. По какой цене?", a: ["10 050 ₽ — по цене продавца", "10 000 ₽", "По любой, какую захочу"],
                ok: "Купить сразу — значит согласиться на цену, за которую уже продают.", err: "Сразу купить можно только по цене продавца: 10 050 ₽. Ниже — ставишь заявку и ждёшь." },
        ] },
        { id: "fees", kind: "lesson", title: "Комиссии", sub: "Плата за каждую сделку", reward: 300, screens: [
            { title: "Комиссия — плата брокеру и бирже за сделку", text: "Её берут и при покупке, и при продаже. Одна — почти незаметна, но при частых сделках они складываются в заметную сумму.",
                ex: "Как перевод с карты на карту с комиссией: раз в месяц — незаметно, двадцать раз в день — уже ощутимо." },
            { q: "Комиссия 30 ₽ за сделку. Ты купил и продал 10 раз. Сколько отдал комиссий?", a: ["600 ₽", "30 ₽", "300 ₽"],
                ok: "Купить и продать — две сделки: 10 × 2 × 30 = 600 ₽.", err: "Каждый раз две сделки — покупка и продажа: 10 × 2 × 30 = 600 ₽." },
        ] },
        { id: "lever", kind: "lesson", title: "Кредитное плечо", sub: "Сделка больше своих денег", reward: 300, screens: [
            { title: "Плечо — брокер добавляет к твоим деньгам свои", text: "Свои 10 000 ₽ и плечо ×5 — сделка на 50 000 ₽. Прибыль растёт в 5 раз. И убыток — тоже в 5 раз.",
                ex: "Как ипотека: своих денег — первый взнос, остальное банк. Цена квартиры упала на 10% — а твой взнос потерял гораздо больше. С большим плечом можно потерять все свои деньги." },
            { q: "Цена изменилась на 2%, плечо ×5. Насколько изменились твои деньги?", a: ["На 10%", "На 2%", "На 5%"],
                ok: "2% × 5 = 10%. В обе стороны.", err: "Плечо умножает изменение: 2% × 5 = 10% — и в плюс, и в минус." },
        ] },
        { id: "margin", kind: "lesson", title: "Маржин-колл", sub: "Когда брокер закрывает сделку сам", reward: 300, screens: [
            { title: "Маржин-колл — залог почти кончился", text: "Твои деньги в сделке с плечом — это залог. Убыток съел половину залога — брокер требует довнести деньги (это маржин-колл). Съел почти весь — брокер закрывает сделку сам (это ликвидация).",
                ex: "Как залог за прокат самоката: поцарапал — часть залога забрали, разбил — забрали весь." },
            { q: "Плечо ×20, цена ушла против тебя на 5%. Что будет?", a: ["Позицию закроют: залог кончился", "Ничего страшного", "Прибыль ×20"],
                ok: "5% × 20 = 100% залога. Брокер закроет раньше.", err: "5% × 20 = 100%: залог кончился, позицию закроют принудительно." },
        ] },
        { id: "g-lever", kind: "game", game: "lever", title: "Игра «Плечо»", sub: "Как плечо меняет прибыль и убыток", reward: 1000 },
        { id: "arb", group: "Арбитраж", kind: "lesson", title: "Арбитраж", sub: "Одно золото — две цены", reward: 300, screens: [
            { title: "Арбитраж — ставка на то, что разница цен сократится", text: "Одно и то же золото на двух площадках стоит по-разному: на Мосбирже и на Forex (валютный рынок вне биржи, через брокера). Где дешевле — покупаешь (лонг), где дороже — продаёшь (шорт). Эта пара сделок называется связкой. Сблизились цены — связка в плюсе, разошлись — в минусе.",
                ex: "Арбуз на рынке у дома — 300 ₽, у метро — 350 ₽. Важно не куда пойдут цены на арбузы, а сойдутся ли они. Разойдутся сильнее — минус." },
            { q: "Золото: Мосбиржа 10 000 ₽, Forex 10 100 ₽. Где лонг?", a: ["На Мосбирже — там дешевле", "На Forex — там дороже", "Везде шорт"],
                ok: "Лонг — где дешевле, шорт — где дороже.", err: "Покупают там, где дешевле: на Мосбирже. На Forex — шорт." },
        ] },
        { id: "hedge", kind: "lesson", title: "Хеджирование", sub: "Страховка позиции обратной сделкой", reward: 300, screens: [
            { title: "Хедж — страховка обратной сделкой", text: "Открываешь вторую сделку в противоположную сторону: убыток одной гасится прибылью другой. В арбитраже две стороны связки и есть хедж — от общего движения рынка ты защищён, остаётся только разница цен.",
                ex: "Как взять в дорогу и зонт, и солнечные очки: какая бы ни была погода, ты готов. Но и несёшь оба." },
            { q: "У тебя лонг на Мосбирже и шорт на Forex. Золото резко упало на обеих площадках. Что со связкой?", a: ["Почти ничего: одна сторона в минусе, другая в плюсе", "Большой убыток", "Большая прибыль"],
                ok: "Общее падение гасится второй стороной — это и есть хедж.", err: "Стороны связки смотрят в разные стороны: падение рынка одна теряет, другая зарабатывает." },
        ] },
        { id: "g-arb", kind: "game", game: "arb", title: "Игра «Арбитраж»", sub: "Мосбиржа ↔ Forex, четыре сценария", reward: 2000 },
        { id: "swap", group: "Арбитраж на практике", kind: "lesson", title: "Своп", sub: "Плата за перенос позиции через ночь", reward: 300, screens: [
            { title: "Своп — плата за перенос позиции через ночь", text: "Держишь позицию на Forex после закрытия дня — брокер начисляет своп. Он бывает отрицательным (списывают) и положительным (доплачивают). Чем дольше держишь, тем больше набегает.",
                ex: "Как аренда самоката по минутам: катаешься долго — платишь много, даже если стоишь на месте." },
            { q: "Своп −20 ₽ за ночь. Ты держал позицию 10 ночей. Сколько ушло на свопы?", a: ["200 ₽", "20 ₽", "Ничего"],
                ok: "10 × 20 = 200 ₽. Долгая позиция — дорогая позиция.", err: "Своп берут за каждую ночь: 10 × 20 = 200 ₽." },
        ] },
        { id: "g-costs", kind: "game", game: "costs", title: "Игра «Свопы и комиссии»", sub: "Как расходы съедают прибыль", reward: 1500 },
        { id: "scanner", kind: "lesson", title: "Сканер", sub: "Программа, которая ищет расхождения цен", reward: 300, screens: [
            { title: "Сканер следит за ценами за тебя", text: "Цен много, и они меняются каждую секунду. Сканер смотрит на все сразу и присылает уведомление, где разница цен больше комиссий. Решение принимаешь ты: сканер находит возможность, но не гарантирует прибыль.",
                ex: "Как приложение, которое само ищет дешёвые билеты и присылает уведомление, — вместо того чтобы обновлять сайты сто раз в день." },
            { q: "Сканер прислал уведомление о расхождении цен. Что дальше?", a: ["Проверю комиссии и риски, потом решу", "Сразу вхожу на все деньги", "Ничего, сканер всё сделает сам"],
                ok: "Сканер экономит время, но решение и риск — твои.", err: "Сканер только находит расхождение. Считать комиссии и решать — тебе." },
        ] },
        { id: "g-scanner", kind: "game", game: "scanner", title: "Игра «Сканер»", sub: "Найди расхождения сам, потом со сканером", reward: 2000 },
    ],
    // «Свопы и комиссии»: связка уже заработала gross на сближении цен; комиссии — 4 сделки (вход и выход на двух площадках),
    // своп — за каждую ночь на Forex. Счёт без отрицательных свопов: свопа нет, но комиссия выше (учебные условия)
    costs: { gross: 600, nights: 30, need: 10,
        accounts: { normal: { name: "Обычный счёт", fee: 30, swap: -20 }, noswap: { name: "Без отрицательных свопов", fee: 45, swap: 0 } },
        final: { q: "Когда выгоднее счёт без отрицательных свопов?", a: ["Когда держишь связку несколько ночей", "Когда закрываешь в тот же день", "Всегда"],
            ok: "Комиссия у него выше, зато свопы не съедают долгую сделку. В этом учебном примере он выгоднее уже после 3 ночей.",
            err: "В тот же день свопов нет вовсе — переплачиваешь только комиссию. Он нужен для долгих сделок." } },
    // «Сканер»: таблица цен на двух площадках, цены меняются каждые tick с. Выгодно, когда разница больше комиссий (fee).
    // windows — когда и где появляется выгодная разница: [секунда, номер актива]; живёт life секунд. Сначала ищешь сам,
    // потом — со сканером (он подсвечивает строку и присылает уведомление)
    scanner: { fee: 40, round: 20, tick: 0.5, life: 2.4,
        assets: [{ name: "Золото", moex: 100000 }, { name: "Серебро", moex: 12000 }, { name: "Евро", moex: 101000 }, { name: "Доллар", moex: 92000 }], // учебные цены за лот
        windows: [[2.5, 1], [6, 3], [9.5, 0], [13, 2], [16.5, 1]] },
    // «Лонг и шорт»: три сделки по 100 000 ₽, путь цены — [доля времени, изменение]; time — секунд на сделку
    longshort: { sum: 100000, start: 10000, time: 9, wobble: 0.003, rounds: [
        { name: "Сделка 1", path: [[0, 0], [0.4, 0.008], [0.7, 0.004], [1, 0.03]], after: "Золото выросло на 3%. Лонг на 100 000 ₽ дал бы +3 000, шорт — −3 000." },
        { name: "Сделка 2", path: [[0, 0], [0.3, 0.006], [0.6, -0.012], [1, -0.025]], after: "Золото упало на 2,5%. Шорт дал бы +2 500, лонг — −2 500." },
        { name: "Сделка 3", path: [[0, 0], [0.25, 0.015], [0.55, -0.01], [0.8, 0.008], [1, 0.002]], after: "Цена металась и почти не сдвинулась. Угадать направление заранее нельзя — поэтому нужен расчёт, а не удача." },
    ] },
    // «Плечо»: свои 10 000 ₽, лонг; цена сначала растёт, потом падает на 6% и почти возвращается
    lever: { capital: 10000, start: 10000, time: 8, levs: [1, 2, 5, 10, 20], need: 3,
        path: [[0, 0], [0.3, 0.02], [0.75, -0.06], [1, -0.01]] },
    // «Арбитраж»: цены за единицу золота, units — единиц в каждой ноге, fee — учебная комиссия за ногу (вход и выход)
    arb: { open: { moex: 10000, forex: 10100 }, units: 10, fee: 10, time: 6,
        scenarios: [
            { name: "Обе цены растут и сходятся", close: { moex: 10300, forex: 10300 } },
            { name: "Обе цены падают и сходятся", close: { moex: 9800, forex: 9800 } },
            { name: "Цены сблизились частично", close: { moex: 10150, forex: 10200 } },
            { name: "Разница выросла", close: { moex: 9950, forex: 10200 } },
        ],
        final: { q: "Что принесло прибыль в первых трёх сценариях?", a: ["Разница цен сократилась", "Золото выросло", "Повезло"],
            ok: "Да: в арбитраже зарабатывают на сокращении разницы, а не на угадывании рынка. Выросла разница — убыток.",
            err: "Во втором сценарии золото упало, а прибыль была. Важно, что разница цен сократилась." } },
};
// Мизулина «из принципа» (после боя главы 1): на 15% быстрее, ловит только при столкновении/заминке,
// поймала — конец забега и −penalty USDT забега; Щит спасает от одной поимки
export const CHASE_GRUDGE = { speed: 1.15, penalty: 0.2,
    lines: { run: ["Скинь пять тыщ на карту — завтра будет пятьдесят!", "Брат, это не развод, это бизнес!", "Последнее место в чате, только для тебя!", "Брат, стой! Скидка сгорает!"],
        stumble: "Попался, брат! Оплата по ссылке!", caught: "Забег окончен. Двадцать процентов — за мой VIP-чат.",
        shield: "Опять твои лазейки, брат!", dash: "Куда?! Я ещё сторис не дописал!", gorilla: "Не тормози — он бежит не за тобой, а за твоими деньгами." } };
// v2.7 §13.2: намёк «Горилла = Павел» в хабе главы 2 (в начале забега)
// что герой говорит у сцены перед боссом, по главам: у каждого свой голос, сюжет один на всех
export const STORY_HERO_LINES = {
    mouse: ["Биржа, говоришь? Я быстрее котировок.", "Маржа? У меня только шляпа.", "Шляпу не снимаю. Даже на экзамене."],
    pavel: ["Эту станцию я знаю. Слишком хорошо.", "Маржин-колл? Я его сам и считал.", "Экзамен самому себе. Нормально."],
    islam: ["Сейчас я дуну, и никакого инфоцыгана нет.", "Командир, давай без ликвидации.", "Экзамены сдаю как бои: до конца."],
    denchik: ["Доковыляю. Мне торопиться некуда.", "Справку от врача вместо маржи примете?", "Дошёл сюда хромая. Теперь не развернусь."],
    sasha: ["Первый миллион начинается с первого шага.", "Считайте. У меня всё сходится.", "В Тюмени и не такое сдавали."],
    gorilla: ["Что-то знакомая станция.", "Костюм есть, маржа в нём.", "Мне кажется, с этим Павлом мы встречались."],
    dima: ["Свои, начальник. Почти.", "Коллеги, расчёт показать?", "Экзамен? Я думал, это я принимаю."],
    nikita: ["С мусорки — и сразу на биржу.", "Маржа? Где-то в баке была.", "Экзамен сдам. Шпаргалка в мусорке."],
    tovarus: ["Товарищ, это биржа или очередь?", "Спокойно. Костюм глаженый, совесть тоже.", "Галстук поправил. Я готов."],
};
export const GORILLA_HINT_CH2 = "Знаешь, кто мне это объяснил? Один экзаменатор. Строгий.";
// Заряды против босса — верные ответы главы (каждый засчитывается один раз): +hp от HP героя за заряд,
// с fullAt зарядов шкала супера на старте заполнена на super
export const CHARGES = { hp: 0.05, fullAt: 3, super: 0 }; // заряд: только +5 HP (макс +20), без супера
// Горилла в хабе: анкета перед первым забегом (уходит менеджеру) и вопрос перед финалом (любой ответ ведёт к финалу)
export const GORILLA = {
    photo: "img/shop/bady/ustoychivost_gorilla_flex.webp",
    anketa: [
        { id: "income", q: "Какой у тебя доход сейчас?", a: ["До 50 000 ₽", "50–100 000 ₽", "100–200 000 ₽", "Больше 200 000 ₽"] },
        { id: "exp", q: "Опыт в трейдинге?", a: ["Нет, с нуля", "Пробовал сам", "Уже торгую"] },
        { id: "capital", q: "Какой капитал готов вложить?", a: ["До 20 000 ₽", "20–100 000 ₽", "100–500 000 ₽", "Больше 500 000 ₽"] },
        { id: "goal", q: "Какая цель?", a: ["Подработка", "Заменить зарплату", "Свободные деньги на путешествия", "Свой бизнес"] },
    ],
    // финальный экран — от лица Павла (v2.6). Приз выдаёт менеджер после созвона, вне игры (economy_v7)
    final: "Ты в первой сотне, место №{place}. Тебе положены 10 золота. Созвонись с менеджером — разберём твой старт. Осталось мест: {left}/100",
    prefinal: { q: "Игра пройдена. Что сделаешь первым делом?", a: ["Посчитаю траекторию капитала", "Разберусь со связкой", "Оформлю самозанятость", "Созвонюсь с менеджером"] },
    top: 100, prize: 10,
};
// Бойцы. model — glb, hp; dmg — урон: jab (левой), cross (правой), hook (третий в связке), heavy (хук с замахом), super.
// foot — на какой высоте стоят кости стоп над асфальтом. Соперник: ai — по раундам [1, 2, 3]: every — пауза между
// атаками (с), block — шанс поставить блок на удар героя, heavy/combo — доли хука с замахом и двоек; telegraph —
// сколько длится замах хука (подсвечен — успей блок или уклон). Пока дерётся только Спиди (mouse).
// Блок, уклон и попадание — клипы из сборки Grok (g_block, g_dodge, g_hit), перенесённые на скелеты наших моделей
// (повороты костей с поправкой на исходную позу); fit — длину задаёт игра: блок держится, отдача — по силе удара
const GUARD_MOVES = {
    block: { clip: "g_block", from: 0.2, to: 1.0, fit: true },
    dodge: { clip: "g_dodge", from: 0.05, to: 1.25, fit: true },
    hit: { clip: "g_hit", from: 0, to: 1.1, fit: true },
    recoil: { clip: "g_hit", from: 0.1, to: 0.8, fit: true },
};
// Приёмы новых моделей: куски клипов, собранных из файлов команды. Супер — серия combo (4 удара подряд, собрана из box_01 и box_03)
// aim — доворот модели к моменту удара: стопа в клипах front_kick летит на ~106° вбок от стойки (бёдра при этом крутятся в другую сторону,
// поэтому целимся по стопе, а не по бёдрам). step — тяжёлый удар с шагом вперёд, а не с отступлением
const KICK_AIM = -1.85;
const MESHY_MOVES = { idle: { clip: "jab", from: 0.02, to: 0.35, period: 2.8, face: 0 },
    jab: { clip: "jab", from: 0.35, to: 1.1, hit: 0.67, speed: 1, face: 0 }, cross: { clip: "cross", from: 0.4, to: 1.1, hit: 0.69, speed: 1, face: 0 },
    hook: { clip: "kick", from: 0.28, to: 1.3, hit: 0.8, speed: 1.1, face: 0, aim: KICK_AIM }, low: { clip: "kick", from: 0.28, to: 1.3, hit: 0.8, speed: 1.1, face: 0, aim: KICK_AIM },
    super: { clip: "combo", from: 0, to: 2.25, hits: [0.27, 0.84, 1.41, 1.98], speed: 1.7, face: 0 }, superFin: { clip: "hkick", from: 0.55, to: 1.75, hit: 1.08, speed: 1.05, face: 0, aim: KICK_AIM }, // супер: быстрая серия и сильный удар ногой
    heavyWind: { clip: "hkick", from: 0.35, to: 0.9, fit: true, hold: true, face: 0, aim: KICK_AIM, step: true }, heavy: { clip: "hkick", from: 0.9, to: 1.7, hit: 1.1, speed: 1, face: 0, aim: KICK_AIM, step: true },
    knee: { clip: "kick", from: 0.4, to: 1.1, hit: 0.8, speed: 1.1, face: 0, aim: KICK_AIM },
    block: { clip: "block", from: 0.1, to: 0.9, fit: true, face: 0 }, dodge: { clip: "dodge", from: 0, to: 1.3, fit: true, face: 0 },
    hit: { clip: "hit_body", from: 0.25, to: 1.3, fit: true, face: 0 }, recoil: { clip: "hit_light", from: 0.1, to: 0.9, fit: true, face: 0 },
    win: { clip: "cheer", from: 0, to: 1.7, loop: true, face: 0 } };
export const FIGHTERS = {
    mouse: { name: "Спиди", short: "Спиди", model: "models/mouse.glb?v=80", hd: "models/hd/mouse_v2", height: 1.62, foot: 0.05, portrait: "img/heroes/speedy.webp", hp: 100, capWhite: 0.72, lunge: 0.3, gap: 1.25,
        // приёмы — куски клипов боя (сек): hit — момент удара; hits — серия; air — в прыжке (ступни к асфальту не прижимаем)
        moves: MESHY_MOVES,
        dmg: { jab: 3, cross: 3, hook: 5, heavy: 12, super: 30, low: 4 } }, // low — удар ногой (тап по ногам соперника)
    pavel: { name: "Павел Инаков", short: "Инаков", model: "models/pavel.glb?v=83", height: 1.86, foot: 0.06, portrait: "img/heroes/pavel.jpg", hp: 85, hpRounds: [85, 100, 100], lunge: 0.3, gap: 1.25,
        moves: MESHY_MOVES,
        dmg: { jab: 5, cross: 5, hook: 6, heavy: 11, super: 26 }, punchTime: 0.48, // бьёт тяжелее и медленнее Спиди (ослаблен по плейтесту)
        ai: { every: [[1.2, 2.0], [1.0, 1.8], [0.85, 1.5]], block: [0.25, 0.32, 0.4], heavy: [0.16, 0.2, 0.24], combo: [0.18, 0.22, 0.27], third: [0.1, 0.16, 0.22] },
        telegraph: [0.6, 0.52, 0.45],
        lines: { intro: "Возражения слышал все. Теперь покажи, что ты их прошёл.", final: "Последний раунд. Ответь, как будто это уже твоя жизнь.",
            heavy: ["Держи защиту!", "Следи за замахом!", "Проверим твою реакцию!", "Не теряй фокус!"],
            roundWon: "Почти. Соберись.", roundLost: "Неплохо… Ещё раунд.", lose: "Почти. Возвращайся, когда будешь готов. Я подожду.",
            round2: "Разминка кончилась. Теперь экзамен по-настоящему.", spam: "Тыкать без плана — это не трейдинг.", rage: "Хватит разминки. Теперь серьёзно.",
            // экзамен (глава 3, v2.6): Павел — голос за Гориллой, не враг, а экзаменатор
            examIntro: ["Всю дорогу подсказывал тебе я. Теперь — без подсказок.", "Я не враг. Я экзамен. Покажи, чему научился."],
            examOk: ["Вот. Это уже не удача."], examTrap: "Так и разводят. Запомни.",
            examKo: null } }, // после K.O. Павел говорит в сцене «Маска» (MASK_SCENE.lines.outro)
    mizulina: { name: "Инфоцыган", short: "Инфоцыган", model: "models/mizulina.glb?v=6", hd: "models/hd/mizulina_v2", height: 1.72, foot: 0.06, portrait: "img/heroes/mizulina.webp?v=2", hp: 75, lunge: 0.3, gap: 1.25, splash: { h: 62, fx: 0.5, fy: 0.2 },
        moves: MESHY_MOVES,
        // ослаблена по плейтесту: меньше HP и урона, атакует и блокирует реже
        dmg: { jab: 3, cross: 3, hook: 5, heavy: 8, super: 24 }, punchTime: 0.5,
        ai: { every: [[1.6, 2.6], [1.4, 2.3], [1.2, 2.0]], block: [0.06, 0.1, 0.14], heavy: [0.12, 0.15, 0.18], combo: [0.1, 0.14, 0.18], third: [0.03, 0.06, 0.1] },
        telegraph: [0.9, 0.8, 0.7],
        lines: { intro: "Брат, куда бежишь? У меня есть связка 4%, все бесплатно клянусь!", final: "Последний раунд. Последнее место в чате!",
            heavy: ["Скидка сгорает!", "Оплата по ссылке!", "Это не развод!", "VIP-чат!"],
            // v2.8 §14.1 (клип блока один): «Не положено!» на входе, пока держит — по кругу hold
            // v2.7 §13.3: реплики под клипы (бой говорит не чаще раза в ~3 с)
            moveLines: { idle: ["Брат, это бизнес.", "Сейчас всё объясню."], punch: ["Скидка сгорает!", "Последнее место!"], hook: ["Скинь пять тыщ на карту — завтра будет пятьдесят!"],
                heavy: ["Брат, это не развод, это бизнес!"], knee: ["С высоты моего Ламбо!"], hit: ["Я это в сторис выложу!", "Отписка!"], win: ["Всё. Ты в моём чате."] },
            blockIn: "Брат, не по лицу!", blockHold: ["Жду оплату…", "Я подожду", "Ссылка в профиле"], blockOut: "Так, продолжим вебинар!",
            roundWon: "Вот и VIP-чат.", roundLost: "Не может быть… Ещё раунд.", lose: "Место в чате за тобой! Приходи с деньгами.",
            intro2: "Последнее место в чате, только для тебя!", spam: "Брат, ты как мой кошелёк — пустой!", rage: "Ну всё, курс за 99 990!", ko: "Ладно… пойду запишу сторис." } },
    // gap 1.35 (02.11): без своего gap стояла на общих 1,0 м — фуражка входила в сомбреро Спиди
    cop: { name: "Маржин-колл", short: "Маржин-колл", model: "models/cop_fight.glb?v=76", height: 1.6, foot: 0.06, portrait: "img/heroes/cop.webp", hp: 90, gap: 1.35, splash: { h: 62, fx: 0.49, fy: 0.2 },
        // клипы — тот же набор Meshy, что у Павла (jab, combo5, kick, hkick, knee, g_block/g_dodge/g_hit…, victory). Было null —
        // с моделью 28.10 клипов не было, позы собирались поворотами костей, и на новой модели (29.10) руки выкручивало
        moves: MESHY_MOVES,
        dmg: { jab: 3, cross: 4, hook: 5, heavy: 9, super: 24 }, punchTime: 0.5, // ослаблен по плейтесту
        ai: { every: [[1.5, 2.5], [1.3, 2.2], [1.1, 1.9]], block: [0.1, 0.14, 0.18], heavy: [0.14, 0.16, 0.2], combo: [0.12, 0.16, 0.2], third: [0.05, 0.09, 0.13] },
        telegraph: [0.85, 0.75, 0.65],
        lines: { intro: "Ваша маржа ниже уровня! Довнесите средства!", final: "Последний раунд. Закрываю позиции.",
            heavy: ["Довнесите!", "Ликвидация!", "Плечо не тянешь!", "Требование!"],
            roundWon: "Вот и ликвидация.", roundLost: "Крепкий… Ещё раунд.", lose: "Позиции закрыты. Приходи с расчётом.", spam: "Хаотичные сделки — прямой путь ко мне!", rage: "Ну всё, закрываю всё!", ko: "Маржа… в норме." } },
};
// Сила героев в бою. Сильнейшие (Спиди, Павел, Саша Белый) — без отличий; dmg — доля урона, hp — здоровье,
// punchTime — длина удара (с, больше — медленнее), dodgeCd — пауза после уклона (с, больше — менее ловкий)
export const HERO_FIGHT = {
    gorilla: { dmg: 0.9, hp: 100, punchTime: 0.38, dodgeCd: 0.4 },
    dima: { dmg: 0.8, hp: 100, punchTime: 0.38, dodgeCd: 0.4 },
    tovarus: { dmg: 0.8, hp: 100, punchTime: 0.38, dodgeCd: 0.4 },
    nikita: { dmg: 0.85, hp: 100, punchTime: 0.38, dodgeCd: 0.4 },
    denchik: { dmg: 0.9, hp: 100, punchTime: 0.46, dodgeCd: 0.6 }, // бьёт как Горилла, но самый медленный
    islam: { dmg: 0.6, hp: 85, punchTime: 0.44, dodgeCd: 0.6 }, // самый слабый: победить босса за него очень тяжело
};
const scaled = (dmg, k) => Object.fromEntries(Object.entries(dmg).map(([kind, n]) => [kind, Math.max(1, Math.round(n * k))]));
// В бой выходит тот герой, за кого бежишь: модель та же, что в забеге, приёмы как у Спиди, сила — HERO_FIGHT
for (const c of CHARACTERS) if (c.id !== "mouse") {
    const p = HERO_FIGHT[c.id];
    FIGHTERS[`hero_${c.id}`] = { ...FIGHTERS.mouse, name: c.name, short: c.name.split(" ")[0],
        model: c.url, height: c.height, portrait: c.portrait, hd: c.hd, capWhite: 0, // capWhite — только шляпа Спиди
        ...(p && { hp: p.hp, dmg: scaled(FIGHTERS.mouse.dmg, p.dmg), punchTime: p.punchTime, dodgeCd: p.dodgeCd }) };
}
// Босс свободных забегов (Павла там нет): Горилла как соперник
FIGHTERS.gorilla = { ...FIGHTERS.hero_gorilla, hp: 95, dmg: { jab: 4, cross: 4, hook: 6, heavy: 11, super: 26 }, punchTime: 0.5, dodgeCd: undefined,
    ai: { every: [[1.4, 2.3], [1.2, 2.0], [1.0, 1.8]], block: [0.12, 0.16, 0.2], heavy: [0.16, 0.18, 0.22], combo: [0.12, 0.16, 0.2], third: [0.06, 0.1, 0.14] },
    telegraph: [0.8, 0.72, 0.62],
    lines: { intro: "На районе проверяю всех. Покажи, чему научился.", final: "Последний раунд. Без поблажек.",
        heavy: ["Лови!", "Следи за замахом!", "Не спи!", "По-горильи!"],
        roundWon: "Слабовато.", roundLost: "Неплохо, малой. Ещё раунд.", lose: "Иди побегай ещё и возвращайся.", spam: "Тыкаешь без плана!", rage: "Ну всё, разозлил." } };
// Свободный забег: раз за забег предложение боя с усиленным случайным боссом (at — на какой секунде забега, с).
// buff: hp и dmg — множители, every и telegraph — паузы между атаками и замах короче. Горилле не выпадает Горилла
export const FREE_BOSS = { at: [40, 70], buff: { hp: 1.2, dmg: 1.15, every: 0.9, telegraph: 0.95 }, pool: ["mizulina", "cop", "gorilla"] };
for (const id of FREE_BOSS.pool) {
    const f = FIGHTERS[id], b = FREE_BOSS.buff;
    FIGHTERS[`free_${id}`] = { ...f, hp: Math.round(f.hp * b.hp), dmg: scaled(f.dmg, b.dmg), telegraph: f.telegraph.map((t) => t * b.telegraph),
        ai: { ...f.ai, every: f.ai.every.map((r) => r.map((t) => t * b.every)) } };
}
FIGHTERS.hero_dima.short = "Дима";
FIGHTERS.hero_nikita.short = "Никита";
FIGHTERS.hero_nikita.tomatoes = true; // супер: летят помидоры
FIGHTERS.hero_tovarus.short = "Товарус"; // «Саша» — уже Саша Белый
export const heroFighter = (id) => (FIGHTERS[`hero_${id}`] ? `hero_${id}` : "mouse");
// Бой: раунды (до winRounds побед из rounds), roundTime — секунд в раунде; gap — расстояние между бойцами (м);
// тайминги действий (с); blockCut — сколько урона гасит блок; супер копится: superPerHit — за попадание,
// superPerHurt — за пропущенный удар, superPerAnswer — за верный ответ в забеге; hpPerAnswer — бонус к HP за ответ.
// Столбы и провода над улицей (как в Subway Surfers). on: false — убрать. step — между парами столбов (STREET_LEN 160
// должна делиться на него), x — столбы у бордюра, height — провода выше полёта с тестобустером (4,2 м) и камеры в нём
// thick — толщина провода (м), color — провода (светлее неба, иначе ночью не видно), pole — бетонные столбы
export const WIRES = { on: true, step: 40, offset: 20, x: 3.45, height: 8.6, sag: 0.55, thick: 0.03, color: 0x1c1826, pole: 0x524c5a };

export const FIGHT = {
    clipX: 3.18, // в бою не рисуется всё левее x = −3,18 (за бордюром со стороны камеры: тротуар, сугробы, ограда)
    rounds: 3, winRounds: 2, roundTime: 60, fov: 58, gap: 1.0, punchTime: 0.34, punchCd: 0.1, buffer: 0.25, blockTime: 0.6, dodgeTime: 0.6, dodgeCd: 0.35,
    stun: { jab: 0.2, cross: 0.24, hook: 0.38, heavy: 0.5, super: 0.65, low: 0.3 }, recoilTime: 0.42, whiffTime: 0.75, counter: 1.5, koHold: 0.85, contact: 0.42, heavyTime: 0.5, superTime: 1.25, blockCut: 0.8, superMax: 100, superPerHit: 4, superPerHurt: 3, superPerAnswer: 10, hpPerAnswer: 3,
    // парирование: блок, поднятый за window с до удара, отражает его; бьющий открыт stun с; между подъёмами блока — rearm с
    parry: { window: 0.3, rearm: 0.6, stun: 0.8, super: 12 },
    blockFrom: { hit: 0.1, recoil: 0.18, punch: 0.3 }, // с какого момента блок прерывает оглушение и отдачу (с), до какой доли свой удар
    // вторая фаза соперника ниже доли at здоровья (раз за раунд): атаки чаще в speed раз, замах короче (×tele), тяжёлых +heavy
    phase2: { at: 0.5, speed: 1.25, tele: 0.85, heavy: 0.06 },
    // урон по зоне тапа (кнопка удара бьёт в корпус)
    zones: { head: 1.2, body: 1 } };
// Крючки анимаций боя: первое найденное в glb имя клипа (без учёта регистра). Положи клип с таким именем в модель —
// бой возьмёт его вместо процедурной анимации. idle — стойка (иначе idle/run модели + руки в защиту).
export const FIGHT_CLIPS = {
    idle: ["idle_fight", "fight_idle", "fighting_idle", "boxing_idle"],
    punch: ["punch", "jab", "cross", "hook"],
    heavy: ["heavy", "punch_heavy", "kick", "uppercut"],
    block: ["block", "guard"],
    dodge: ["dodge", "evade"],
    hit: ["hit", "hit_reaction", "hurt", "damage"],
    super: ["super", "special", "combo"],
    ko: ["ko", "knockout", "dead"],
    win: ["win", "victory", "taunt"],
};

// Карта города (меню → «Карта», js/map.js): районы — пятна местности с рваным краем, внутри дороги, между ними
// трасса. loc — локация забега (Game.location), heroes — у кого открыт (остальным закрыт), soon — строится.
// at — центр района на карте 1000×1000, r — радиусы пятна, theme — цвет и фактура (forest, ice, sand, rust, city, olive,
// harbor, runway), pois — подписи мест внутри района [x, y, «текст»]
export const MAP_DISTRICTS = [
    { id: "winter", name: "Зимняя сказка", loc: "winter", theme: "ice", at: [480, 255], r: [185, 135],
        pois: [[372, 178, "Продукты"], [588, 352, "Пост ДПС"]], // левее: подписи мест крупнее — не наезжает на «Дубайский отдых»
        text: "Снежные дворы, гирлянды на ёлках, банки и брокеры в инее, посты ДПС в проёмах ограды." },
    { id: "dubai", name: "Дубайский отдых", loc: "vietnam", heroes: ["dima", "tovarus"], theme: "sand", at: [800, 330], r: [135, 185],
        pois: [[850, 225, "Марина"], [760, 430, "Башня"]],
        text: "Марина с яхтами, стеклянные башни и закат над заливом. Активистки с помидорами прилагаются." },
    { id: "street", name: "Ночной район", loc: "street", theme: "city", at: [760, 760], r: [175, 160],
        pois: [[690, 680, "Биржа"], [840, 880, "Хрущёвки"]],
        text: "Хрущёвки, мокрый асфальт и неон биржевых вывесок. Тут всё начиналось." },
    { id: "mountains", name: "Горный серпантин", soon: true, theme: "forest", at: [185, 520], r: [150, 210],
        text: "Серпантин над обрывом, туман и камнепады." },
    { id: "industrial", name: "Промзона", soon: true, theme: "rust", at: [470, 545], r: [150, 120],
        text: "Склады, фуры и краны — гонка между контейнерами." },
    { id: "port", name: "Порт", soon: true, theme: "harbor", at: [215, 175], r: [135, 105],
        text: "Причалы, контейнеровозы и ночная разгрузка." },
    { id: "rublevka", name: "Рублёвка", soon: true, theme: "olive", at: [230, 850], r: [150, 105],
        text: "Особняки за заборами, охрана и дорогие машины." },
    { id: "airport", name: "Аэропорт", soon: true, theme: "runway", at: [490, 860], r: [150, 90],
        text: "Взлётная полоса и терминалы — побег от популярности в последний момент." },
];

