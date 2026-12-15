// From the game root, start its static server and pass GAME_URL, PLAYWRIGHT_MODULE
// and CHROMIUM_PATH as needed. Render portraits directly from the shipping rigs.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs/promises');
const path = require('node:path');

(async () => {
    const browser = await chromium.launch({
        executablePath: process.env.CHROMIUM_PATH,
        args: ['--enable-unsafe-swiftshader'],
    });
    try {
        const page = await browser.newPage({ viewport: { width: 720, height: 477 } });
        const base = process.env.GAME_URL || 'http://127.0.0.1:8099';
        await page.route('**/character-studio', route => route.fulfill({
            contentType: 'text/html', body: '<body style="margin:0"></body>',
        }));
        await page.goto(new URL('/character-studio',base).href);
        await page.evaluate(async () => {
            const T = await import('/js/vendor/three.module.js');
            const { GLTFLoader } = await import('/js/vendor/jsm/GLTFLoader.js');
            const root = new T.Scene();
            const renderer = new T.WebGLRenderer({ antialias:true, alpha:true, preserveDrawingBuffer:true });
            renderer.setPixelRatio(1);
            renderer.setSize(720,477);
            renderer.toneMapping = T.ACESFilmicToneMapping;
            renderer.toneMappingExposure = .98;
            renderer.setClearColor(0,0);
            document.body.append(renderer.domElement);
            const light = (color,power,x,y,z) => {
                const lamp = new T.DirectionalLight(color,power);
                lamp.position.set(x,y,z);
                root.add(lamp);
            };
            root.add(new T.HemisphereLight(0xf2f5ff,0xa18880,1.45));
            light(0xffe2c8,2.15,2,3,4);
            light(0x9ad0f0,.75,-3,1,2);
            light(0xb5faf2,2.2,-2,3,-3);
            const camera = new T.OrthographicCamera(-.54,.54,.358,-.358,.01,20);
            const loader = new GLTFLoader();
            window.renderPortrait = async (name) => {
                const model = await loader.loadAsync('/models/'+name+'.glb');
                const actor = model.scene;
                root.add(actor);
                const mixer = new T.AnimationMixer(actor);
                const clip = T.AnimationClip.findByName(model.animations,'talk');
                mixer.clipAction(clip).play();
                mixer.setTime(name==='guru'?.12:1.22);
                const target = new T.Vector3(0,1.55,0);
                camera.position.set(.56,1.62,2.15);
                camera.lookAt(target);
                renderer.render(root,camera);
                const canvas = document.createElement('canvas');
                canvas.width = 720;
                canvas.height = 477;
                const ctx = canvas.getContext('2d');
                const light = ctx.createRadialGradient(330,180,10,350,230,455);
                light.addColorStop(0, name==='guru'?'#43635e':'#3b5366');
                light.addColorStop(1,'#111d26');
                ctx.fillStyle = light;
                ctx.fillRect(0,0,720,477);
                ctx.drawImage(renderer.domElement,0,0);
                root.remove(actor);
                mixer.stopAllAction();
                return canvas.toDataURL('image/webp',.93).split(',')[1];
            };
        });
        const dir = path.join(__dirname,'../../img/heroes');
        for (const name of ['guru','officer']) {
            const data = await page.evaluate(key => window.renderPortrait(key),name);
            await fs.writeFile(path.join(dir,name+'.webp'),Buffer.from(data,'base64'));
        }
    } finally {
        await browser.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });

