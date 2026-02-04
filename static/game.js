// Three.js 3D Endless Runner Game
let scene, camera, renderer, player, clock;
let obstacles = [], coins = [], particles = [], buildings = [];
let lane = 1, score = 0, coinCount = 0, gameSpeed = 0.3;
let running = true, isPaused = false, isJumping = false, isSliding = false, jumpVelocity = 0;
let slideTimer = 0, laneChangeProgress = 0, targetLane = 1;
const LANES = [-4, 0, 4], GROUND_Y = 0;

// Touch variables
let touchStartX = 0;
let touchStartY = 0;
const SLIDE_DURATION = 60; // frames
const GRAVITY = 0.025;
const JUMP_FORCE = 0.45;

// Initialize
function init() {
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x2d0b42, 20, 100);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 8, 12);
    camera.lookAt(0, 2, -10);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.getElementById('gameContainer').prepend(renderer.domElement);

    clock = new THREE.Clock();

    // Lighting - Vibrant Cyberpunk
    const ambient = new THREE.AmbientLight(0x7000ff, 0.4); // Purple ambient
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xff00cc, 0.8); // Pink sun
    sun.position.set(10, 20, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 100;
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    scene.add(sun);

    // Blue rim light
    const backLight = new THREE.PointLight(0x00d4ff, 0.8, 50);
    backLight.position.set(0, 10, -20);
    scene.add(backLight);

    createSkybox();
    createGround();
    createPlayer();
    createBuildings();

    window.addEventListener('resize', onResize);
    document.addEventListener('keydown', onKeyDown);

    // Touch Events
    document.addEventListener('touchstart', handleTouchStart, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: false });

    animate();
}

function handleTouchStart(e) {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
}

function handleTouchEnd(e) {
    if (!running || isPaused) return;

    const touchEndX = e.changedTouches[0].screenX;
    const touchEndY = e.changedTouches[0].screenY;

    handleSwipe(touchStartX, touchStartY, touchEndX, touchEndY);
}

function handleSwipe(startX, startY, endX, endY) {
    const diffX = endX - startX;
    const diffY = endY - startY;
    const absDiffX = Math.abs(diffX);
    const absDiffY = Math.abs(diffY);

    // Threshold for swipe
    if (Math.max(absDiffX, absDiffY) < 30) return;

    // Horizontal Swipe
    if (absDiffX > absDiffY) {
        if (diffX > 0 && lane < 2) { // Right
            lane++;
            laneChangeProgress = 1.0;
        } else if (diffX < 0 && lane > 0) { // Left
            lane--;
            laneChangeProgress = 1.0;
        }
    }
    // Vertical Swipe
    else {
        if (diffY < 0 && !isJumping && !isSliding) { // Up (Negative Y is up on screen) -> JUMP
            isJumping = true;
            jumpVelocity = JUMP_FORCE;
            spawnParticles(player.position.x, 0.1, player.position.z, 0xffffff, 6);
        } else if (diffY > 0 && !isSliding && !isJumping) { // Down -> SLIDE
            isSliding = true;
            slideTimer = SLIDE_DURATION;
            spawnParticles(player.position.x, 0.2, player.position.z, 0xffd700, 10);
        }
    }
}

function togglePause() {
    if (!running) return;
    isPaused = !isPaused;
    const menu = document.getElementById('pauseMenu');
    if (isPaused) {
        clock.stop();
        menu.style.display = 'block';
    } else {
        clock.start();
        menu.style.display = 'none';
    }
}

// Skybox
function createSkybox() {
    const skyGeo = new THREE.SphereGeometry(200, 32, 32);
    const skyMat = new THREE.ShaderMaterial({
        uniforms: {
            topColor: { value: new THREE.Color(0x000000) }, // Black top
            bottomColor: { value: new THREE.Color(0x2d0b42) } // Deep purple bottom
        },
        vertexShader: `
            varying vec3 vWorldPosition;
            void main() {
                vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPosition.xyz;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform vec3 topColor;
            uniform vec3 bottomColor;
            varying vec3 vWorldPosition;
            void main() {
                float h = normalize(vWorldPosition).y;
                gl_FragColor = vec4(mix(bottomColor, topColor, max(h, 0.0)), 1.0);
            }
        `,
        side: THREE.BackSide
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Stars
    const starsGeo = new THREE.BufferGeometry();
    const starPositions = [];
    for (let i = 0; i < 500; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.5;
        const r = 150;
        starPositions.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
    }
    starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    const starsMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.5 });
    scene.add(new THREE.Points(starsGeo, starsMat));
}

// Ground with neon grid
function createGround() {
    const groundGeo = new THREE.PlaneGeometry(100, 500);
    const groundMat = new THREE.MeshStandardMaterial({
        color: 0x0a0a0a,
        roughness: 0.8,
        metalness: 0.2
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -200;
    ground.receiveShadow = true;
    scene.add(ground);

    // Neon Grid Helper
    const gridHelper = new THREE.GridHelper(100, 50, 0xff00ff, 0x2d0b42);
    gridHelper.position.set(0, 0.01, -100);
    gridHelper.scale.z = 5;
    scene.add(gridHelper);

    // Track lines (Neon)
    for (let i = 0; i < 2; i++) {
        const x = i === 0 ? -2 : 2;
        const lineGeo = new THREE.PlaneGeometry(0.1, 500);
        const lineMat = new THREE.MeshBasicMaterial({ color: 0x00d4ff }); // Cyan lines
        const line = new THREE.Mesh(lineGeo, lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(x, 0.02, -200);
        scene.add(line);
    }

    // Rails
    for (let x of [-6, -5.7, 5.7, 6]) {
        const railGeo = new THREE.BoxGeometry(0.1, 0.15, 500);
        const railMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.8 });
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(x, 0.08, -200);
        scene.add(rail);
    }
}

// Player character - Humanoid Rig
function createPlayer() {
    player = new THREE.Group();
    player.rig = {}; // Store joints here

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcc99, roughness: 0.8 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xe74c3c, roughness: 0.6 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.6 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.9 });
    const glowMat = new THREE.MeshStandardMaterial({
        color: 0x00d4ff, emissive: 0x00d4ff, emissiveIntensity: 0.5
    });

    // --- Torso Group (Pivot at Hips) ---
    const hips = new THREE.Group();
    hips.position.y = 1.0; // Hip height
    player.add(hips);
    player.rig.hips = hips;

    // Torso Mesh
    const torsoGeo = new THREE.BoxGeometry(0.5, 0.7, 0.3);
    const torso = new THREE.Mesh(torsoGeo, shirtMat);
    torso.position.y = 0.35;
    torso.castShadow = true;
    hips.add(torso);
    player.rig.torso = torso;

    // Chest Arc Reactor / Logo
    const logoGeo = new THREE.CircleGeometry(0.1, 16);
    const logo = new THREE.Mesh(logoGeo, glowMat);
    logo.position.set(0, 0.5, 0.16);
    hips.add(logo);

    // --- Head Group (Pivot at Neck) ---
    const neck = new THREE.Group();
    neck.position.y = 0.7; // Top of torso
    hips.add(neck);
    player.rig.neck = neck;

    // Head Mesh
    const headGeo = new THREE.BoxGeometry(0.4, 0.45, 0.45);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 0.225;
    head.castShadow = true;
    neck.add(head);

    // Hair
    const hairGeo = new THREE.BoxGeometry(0.42, 0.15, 0.47);
    const hair = new THREE.Mesh(hairGeo, hairMat);
    hair.position.y = 0.45;
    neck.add(hair);

    // --- Arms ---
    player.rig.armL = createLimbGroup(hips, [-0.35, 0.65, 0], shirtMat, 0.18, 0.4, skinMat);
    player.rig.armR = createLimbGroup(hips, [0.35, 0.65, 0], shirtMat, 0.18, 0.4, skinMat);

    // --- Legs ---
    player.rig.legL = createLimbGroup(hips, [-0.15, 0, 0], pantsMat, 0.2, 0.5, pantsMat);
    player.rig.legR = createLimbGroup(hips, [0.15, 0, 0], pantsMat, 0.2, 0.5, pantsMat);

    player.position.set(LANES[lane], 0, 5);
    scene.add(player);
}

// Helper to create Limb (Upper + Lower)
function createLimbGroup(parent, pos, upperMat, width, length, lowerMat) {
    const group = new THREE.Group();
    group.position.set(...pos);
    parent.add(group);

    // Upper Limb
    const upperGeo = new THREE.BoxGeometry(width, length, width);
    const upper = new THREE.Mesh(upperGeo, upperMat);
    upper.position.y = -length / 2;
    upper.castShadow = true;
    group.add(upper);

    // Elbow/Knee Joint
    const joint = new THREE.Group();
    joint.position.y = -length;
    group.add(joint);

    // Lower Limb
    const lowerGeo = new THREE.BoxGeometry(width - 0.02, length, width - 0.02);
    const lower = new THREE.Mesh(lowerGeo, lowerMat);
    lower.position.y = -length / 2;
    lower.castShadow = true;
    joint.add(lower);

    return { upper: group, lower: joint };
}

// City buildings
// City buildings - Dynamic Array
function createBuildings() {
    // Left and Right side buildings
    for (let side of [-1, 1]) {
        // Create more buildings for better density
        for (let z = 0; z > -300; z -= 15) {
            createBuildingBlock(side, z);
        }
    }
}

const BUILDING_STYLES = ['cyber', 'industrial', 'residential'];

function createBuildingBlock(side, z) {
    const style = BUILDING_STYLES[Math.floor(Math.random() * BUILDING_STYLES.length)];
    const height = 15 + Math.random() * 25;
    const width = 6 + Math.random() * 4;
    const depth = 6 + Math.random() * 4;

    let buildingMat, windowColor;
    let hasBalconies = false;

    // Style Definitions
    if (style === 'cyber') {
        const hue = Math.random() * 0.2 + 0.5; // Blue/Purple
        buildingMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color().setHSL(hue, 0.8, 0.2),
            roughness: 0.2,
            metalness: 0.8,
            emissive: 0x001133,
            emissiveIntensity: 0.2
        });
        windowColor = 0x00ffff;
    } else if (style === 'industrial') {
        buildingMat = new THREE.MeshStandardMaterial({
            color: 0x555555,
            roughness: 0.9,
            metalness: 0.3
        });
        windowColor = 0xffaa00; // Orange/Yellow lights
    } else { // Residential
        buildingMat = new THREE.MeshStandardMaterial({
            color: 0x333333,
            roughness: 0.7
        });
        windowColor = 0xffeebb; // Warm white
        hasBalconies = true;
    }

    const buildingGeo = new THREE.BoxGeometry(width, height, depth);
    const building = new THREE.Mesh(buildingGeo, buildingMat);
    building.position.set(side * (18 + Math.random() * 8), height / 2, z);
    building.castShadow = true;
    building.receiveShadow = true;

    // Add Roof Detail (AC Units / Antennas)
    if (Math.random() > 0.3) {
        const detailGeo = new THREE.BoxGeometry(width * 0.6, 1, depth * 0.6);
        const detailMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
        const roofDetail = new THREE.Mesh(detailGeo, detailMat);
        roofDetail.position.y = height / 2 + 0.5;
        building.add(roofDetail);

        // Antenna
        if (style === 'industrial' || Math.random() > 0.7) {
            const antGeo = new THREE.CylinderGeometry(0.1, 0.1, 5);
            const antenna = new THREE.Mesh(antGeo, detailMat);
            antenna.position.set(0, 3, 0);
            roofDetail.add(antenna);

            // Red blinker
            const lightGeo = new THREE.SphereGeometry(0.2);
            const lightMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
            const light = new THREE.Mesh(lightGeo, lightMat);
            light.position.y = 2.5;
            antenna.add(light);
        }
    }

    scene.add(building);
    buildings.push(building);

    // Windows
    const windowMat = new THREE.MeshBasicMaterial({ color: windowColor });
    const cols = Math.floor(width / 2);
    const rows = Math.floor(height / 3);

    // Create instanced mesh for windows if performance needed, but simple mesh children is easier logic
    // Actually simple approach:

    for (let r = 0; r < rows; r++) {
        // Skip some rows for variety
        if (Math.random() < 0.2) continue;

        for (let c = 0; c < cols; c++) {
            if (Math.random() < 0.1) continue; // Broken/Dark window

            const winW = 1.0;
            const winH = 1.5;

            // Position relative to center
            // Side face (facing track) is X-axis? No.
            // Z axis is depth. X axis is width.
            // The face facing the track is the X-face (since building is at side of track).
            // Side > 0 (Right side) -> Face is -X face? 
            // Building at X=20. Face at X = 20 - width/2.

            const win = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), windowMat);

            const wx = side > 0 ? -width / 2 - 0.05 : width / 2 + 0.05;
            // Spread along Z (depth)
            const wz = -depth / 2 + 1.5 + c * 2;
            if (wz > depth / 2 - 1) continue;

            const wy = -height / 2 + 2 + r * 3;

            win.position.set(wx, wy, wz);
            win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
            building.add(win);

            // Balcony
            if (hasBalconies && Math.random() > 0.5) {
                const balcGeo = new THREE.BoxGeometry(0.5, 0.2, 1.2);
                const balc = new THREE.Mesh(balcGeo, buildingMat);
                balc.position.set(wx + (side > 0 ? -0.3 : 0.3), wy - 0.8, wz);
                building.add(balc);
            }
        }
    }
}

// Obstacle types
function createObstacle(type, laneIndex) {
    let obstacle;
    const x = LANES[laneIndex];

    if (type === 'train') {
        obstacle = new THREE.Group();
        const bodyGeo = new THREE.BoxGeometry(3, 4, 8);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3498db });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 2;
        body.castShadow = true;
        obstacle.add(body);

        // Stripe
        const stripeGeo = new THREE.BoxGeometry(3.02, 0.5, 8.02);
        const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe74c3c });
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.y = 2.5;
        obstacle.add(stripe);

        // Windows
        for (let wz of [-2, 0, 2]) {
            const winGeo = new THREE.BoxGeometry(0.1, 1, 1.5);
            const winMat = new THREE.MeshBasicMaterial({ color: 0xaed6f1 });
            for (let side of [-1, 1]) {
                const win = new THREE.Mesh(winGeo, winMat);
                win.position.set(side * 1.5, 3, wz);
                obstacle.add(win);
            }
        }

        // Light
        const lightGeo = new THREE.CircleGeometry(0.4, 16);
        const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff176 });
        const light = new THREE.Mesh(lightGeo, lightMat);
        light.position.set(0, 1.5, 4.01);
        obstacle.add(light);

        obstacle.obstacleHeight = 4;

    } else if (type === 'barrier') {
        obstacle = new THREE.Group();
        const barGeo = new THREE.BoxGeometry(3.5, 1, 0.3);
        const barMat = new THREE.MeshStandardMaterial({ color: 0xf39c12 });
        const bar = new THREE.Mesh(barGeo, barMat);
        bar.position.y = 1.2;
        bar.castShadow = true;
        obstacle.add(bar);

        // Stripes
        for (let i = 0; i < 4; i++) {
            const stripeGeo = new THREE.BoxGeometry(0.3, 1.02, 0.32);
            const stripeMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50 });
            const stripe = new THREE.Mesh(stripeGeo, stripeMat);
            stripe.position.set(-1.2 + i * 0.8, 1.2, 0);
            obstacle.add(stripe);
        }

        // Posts
        const postGeo = new THREE.CylinderGeometry(0.1, 0.1, 1.5, 8);
        const postMat = new THREE.MeshStandardMaterial({ color: 0x7f8c8d });
        for (let px of [-1.5, 1.5]) {
            const post = new THREE.Mesh(postGeo, postMat);
            post.position.set(px, 0.75, 0);
            post.castShadow = true;
            obstacle.add(post);
        }

        obstacle.obstacleHeight = 1.5;

    } else if (type === 'cone') {
        obstacle = new THREE.Group();
        const coneGeo = new THREE.ConeGeometry(0.4, 1.2, 16);
        const coneMat = new THREE.MeshStandardMaterial({ color: 0xe67e22 });
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.y = 0.6;
        cone.castShadow = true;
        obstacle.add(cone);

        // White stripe
        const stripeGeo = new THREE.TorusGeometry(0.25, 0.06, 8, 16);
        const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const stripe = new THREE.Mesh(stripeGeo, stripeMat);
        stripe.position.y = 0.5;
        stripe.rotation.x = Math.PI / 2;
        obstacle.add(stripe);

        // Base
        const baseGeo = new THREE.BoxGeometry(0.8, 0.1, 0.8);
        const baseMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50 });
        const base = new THREE.Mesh(baseGeo, baseMat);
        base.position.y = 0.05;
        obstacle.add(base);

        obstacle.obstacleHeight = 1.2;

    } else { // bench
        obstacle = new THREE.Group();
        const seatGeo = new THREE.BoxGeometry(2.5, 0.15, 0.8);
        const seatMat = new THREE.MeshStandardMaterial({ color: 0x8b4513 });
        const seat = new THREE.Mesh(seatGeo, seatMat);
        seat.position.y = 0.8;
        seat.castShadow = true;
        obstacle.add(seat);

        const backGeo = new THREE.BoxGeometry(2.3, 0.8, 0.1);
        const back = new THREE.Mesh(backGeo, seatMat);
        back.position.set(0, 1.3, -0.35);
        back.castShadow = true;
        obstacle.add(back);

        const legGeo = new THREE.BoxGeometry(0.15, 0.8, 0.6);
        const legMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
        for (let lx of [-1, 1]) {
            const leg = new THREE.Mesh(legGeo, legMat);
            leg.position.set(lx, 0.4, 0);
            leg.castShadow = true;
            obstacle.add(leg);
        }

        obstacle.obstacleHeight = 1;
    }

    obstacle.position.set(x, 0, -80);
    obstacle.lane = laneIndex;
    obstacle.type = type;
    scene.add(obstacle);
    return obstacle;
}

// Coins
function createCoin(laneIndex) {
    const coin = new THREE.Group();
    const geo = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 32);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.8, roughness: 0.2 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2;
    coin.add(mesh);

    // Dollar sign
    const textGeo = new THREE.RingGeometry(0.2, 0.3, 32);
    const textMat = new THREE.MeshBasicMaterial({ color: 0xdaa520, side: THREE.DoubleSide });
    const text = new THREE.Mesh(textGeo, textMat);
    text.position.z = 0.06;
    coin.add(text);

    coin.position.set(LANES[laneIndex], 1.5, -80);
    coin.lane = laneIndex;
    scene.add(coin);
    return coin;
}

// 3D Particles
function createParticle(x, y, z, color) {
    const geo = new THREE.SphereGeometry(0.1, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color });
    const particle = new THREE.Mesh(geo, mat);
    particle.position.set(x, y, z);
    particle.velocity = new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.2, (Math.random() - 0.5) * 0.3);
    particle.life = 60;
    scene.add(particle);
    return particle;
}

function spawnParticles(x, y, z, color, count) {
    for (let i = 0; i < count; i++) {
        particles.push(createParticle(x, y, z, color));
    }
}

// Collision detection
function checkCollision() {
    const playerPos = player.position;
    const playerHeight = isJumping ? playerPos.y : (isSliding ? 0.5 : 0);

    for (const obs of obstacles) {
        if (obs.lane !== lane) continue;
        const dist = Math.abs(obs.position.z - playerPos.z);

        // Detailed collision box check
        if (dist < 2) {
            // Sliding allows going under barriers (type 'barrier')
            if (obs.type === 'barrier' && isSliding) {
                continue; // Safe under barrier
            }
            // Standard height check
            if (playerHeight < obs.obstacleHeight - 0.5) {
                return obs;
            }
        }
    }
    return null;
}

function checkCoinCollision() {
    const playerPos = player.position;
    for (let i = coins.length - 1; i >= 0; i--) {
        const coin = coins[i];
        if (coin.lane !== lane) continue;
        const dist = Math.abs(coin.position.z - playerPos.z);
        if (dist < 1.5) {
            spawnParticles(coin.position.x, coin.position.y, coin.position.z, 0xffd700, 10);
            scene.remove(coin);
            coins.splice(i, 1);
            coinCount++;
            updateHUD();
        }
    }
}

// Input handling
function onKeyDown(e) {
    if (!running && e.code === 'Space') {
        restartGame();
        return;
    }

    // Pause Toggle
    if (e.code === 'Escape') {
        togglePause();
        return;
    }

    if (!running || isPaused) return;

    // Lane change with smooth animation
    if ((e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') && lane > 0) {
        lane--;
        laneChangeProgress = 1.0;
        spawnParticles(player.position.x, 0.2, player.position.z, 0x00d4ff, 8);
    }
    if ((e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') && lane < 2) {
        lane++;
        laneChangeProgress = 1.0;
        spawnParticles(player.position.x, 0.2, player.position.z, 0x00d4ff, 8);
    }

    // Jump with anticipation (can't jump while sliding)
    if (e.code === 'Space' && !isJumping && !isSliding) {
        isJumping = true;
        jumpVelocity = JUMP_FORCE;
        spawnParticles(player.position.x, 0.1, player.position.z, 0xffffff, 6);
    }

    // Slide (S key or Down arrow) - can't slide while jumping
    if ((e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') && !isSliding && !isJumping) {
        isSliding = true;
        slideTimer = SLIDE_DURATION;
        spawnParticles(player.position.x, 0.2, player.position.z, 0xffd700, 10);
    }
}

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// HUD update
function updateHUD() {
    document.getElementById('score').textContent = 'Score: ' + score;
    document.getElementById('coins').textContent = '💰 ' + coinCount;
    document.getElementById('speed').textContent = '⚡ ' + gameSpeed.toFixed(1) + 'x';
}

// Animation loop
function animate() {
    requestAnimationFrame(animate);

    if (isPaused) return;

    const delta = clock.getDelta();

    if (running) {
        score++;
        if (score % 300 === 0) gameSpeed += 0.05;

        // Player movement & Lane changing (smooth lerp)
        const targetX = LANES[lane];
        player.position.x += (targetX - player.position.x) * 0.15;

        // Tilt body when changing lanes
        const tilt = (player.position.x - targetX) * 0.1;
        player.rotation.z = tilt;

        // Slide logic
        if (isSliding) {
            slideTimer--;
            // Rotate body to horizontal
            player.rig.hips.position.y = 0.5;
            player.rig.hips.rotation.x = -Math.PI / 2;
            player.rig.neck.rotation.x = -Math.PI / 4; // Look up

            // Limbs
            player.rig.armL.upper.rotation.x = 0.5; // Arms back?
            player.rig.armR.upper.rotation.x = 0.5;
            player.rig.legL.upper.rotation.x = 0.2; // Legs straight-ish
            player.rig.legR.upper.rotation.x = 0.2;

            if (slideTimer <= 0) {
                isSliding = false;
                player.rig.hips.rotation.x = 0;
                player.rig.hips.position.y = 1.0;
                player.rig.neck.rotation.x = 0;
            }
        }
        // Jump logic
        else if (isJumping) {
            player.position.y += jumpVelocity;
            jumpVelocity -= GRAVITY;

            // Jump pose
            player.rig.hips.rotation.x = 0.2; // Lean forward

            // Legs tucked
            player.rig.legL.upper.rotation.x = -1.5;
            player.rig.legL.lower.rotation.x = 2.0; // Bent knee
            player.rig.legR.upper.rotation.x = -1.0;
            player.rig.legR.lower.rotation.x = 1.0;

            // Arms Up
            player.rig.armL.upper.rotation.x = -2.5;
            player.rig.armR.upper.rotation.x = -2.5;

            if (player.position.y <= 0) {
                player.position.y = 0;
                isJumping = false;
                spawnParticles(player.position.x, 0.2, player.position.z, 0x888888, 15);

                // Reset Pose
                player.rig.hips.rotation.x = 0;
                player.rig.legL.lower.rotation.x = 0;
                player.rig.legR.lower.rotation.x = 0;
            }
        }
        // Running animation
        else {
            const time = clock.getElapsedTime() * 15 * (1 + gameSpeed);

            player.rotation.x = 0; // Reset overall rotation
            player.rig.hips.rotation.x = 0.1; // Forward lean

            // Arms
            player.rig.armL.upper.rotation.x = Math.sin(time) * 0.8;
            player.rig.armL.lower.rotation.x = -Math.abs(Math.cos(time) * 0.5) - 0.2; // Bend elbow

            player.rig.armR.upper.rotation.x = Math.sin(time + Math.PI) * 0.8;
            player.rig.armR.lower.rotation.x = -Math.abs(Math.cos(time + Math.PI) * 0.5) - 0.2;

            // Legs
            player.rig.legL.upper.rotation.x = Math.sin(time + Math.PI) * 0.8;
            // Knee bends when leg moves back (positive rotation?) or up?
            // Simple run: Leg forward -> knee straight. Leg back -> knee straight? No.
            // When leg coming forward (Hip flexion), knee bent.
            // Let's keep it simple:
            player.rig.legL.lower.rotation.x = Math.max(0, Math.sin(time) * 1.5);

            player.rig.legR.upper.rotation.x = Math.sin(time) * 0.8;
            player.rig.legR.lower.rotation.x = Math.max(0, Math.sin(time + Math.PI) * 1.5);

            // Bobbing
            player.rig.hips.position.y = 1.0 + Math.abs(Math.sin(time * 2)) * 0.1;
        }

        // Spawn obstacles
        if (Math.random() < 0.02) {
            const types = ['train', 'barrier', 'cone', 'bench'];
            obstacles.push(createObstacle(types[Math.floor(Math.random() * types.length)], Math.floor(Math.random() * 3)));
        }

        // Spawn coins
        if (Math.random() < 0.03) {
            const coinLane = Math.floor(Math.random() * 3);
            if (!obstacles.some(o => o.lane === coinLane && o.position.z > -90)) {
                coins.push(createCoin(coinLane));
            }
        }

        // Move obstacles
        for (let i = obstacles.length - 1; i >= 0; i--) {
            obstacles[i].position.z += gameSpeed;
            if (obstacles[i].position.z > 15) {
                scene.remove(obstacles[i]);
                obstacles.splice(i, 1);
            }
        }

        // Move coins
        for (let i = coins.length - 1; i >= 0; i--) {
            coins[i].position.z += gameSpeed;
            coins[i].rotation.y += 0.05;
            if (coins[i].position.z > 15) {
                scene.remove(coins[i]);
                coins.splice(i, 1);
            }
        }

        // Move Buildings (Sync with environment)
        for (const building of buildings) {
            building.position.z += gameSpeed;
            // Recycle buildings
            if (building.position.z > 20) {
                building.position.z = -300;
                // Optional: Reshuffle properties for variety? 
                // For performance, just keeping same mesh is fine.
            }
        }

        // Check collisions
        const collision = checkCollision();
        if (collision) {
            spawnParticles(collision.position.x, 2, collision.position.z, 0xe74c3c, 30);
            endGame();
        }
        checkCoinCollision();
        updateHUD();
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.position.add(p.velocity);
        p.velocity.y -= 0.01;
        p.life--;
        p.scale.multiplyScalar(0.95);
        if (p.life <= 0) {
            scene.remove(p);
            particles.splice(i, 1);
        }
    }

    renderer.render(scene, camera);
}

function endGame() {
    running = false;
    document.getElementById('gameOver').style.display = 'block';
    document.getElementById('finalScore').textContent = 'Score: ' + score + ' | Coins: ' + coinCount;
    document.getElementById('scoreInput').value = score;
    fetch('/score', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'score=' + score });
}

function restartGame() {
    // Clear obstacles and coins
    obstacles.forEach(o => scene.remove(o));
    coins.forEach(c => scene.remove(c));
    particles.forEach(p => scene.remove(p));
    obstacles = [];
    coins = [];
    particles = [];

    lane = 1;
    score = 0;
    coinCount = 0;
    gameSpeed = 0.3;
    running = true;
    isJumping = false;
    player.position.set(LANES[lane], 0, 5);

    document.getElementById('gameOver').style.display = 'none';
    updateHUD();
}

// Initialize with error handling when DOM is ready
function startGame() {
    try {
        if (typeof THREE === 'undefined') {
            throw new Error('Three.js library not loaded. Please check your internet connection.');
        }
        init();
    } catch (error) {
        console.error('Game initialization failed:', error);
        document.body.innerHTML = '<div style="color:white;padding:20px;background:#1a1a2e;height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;"><h1 style="color:#e74c3c;">Game Error</h1><p style="margin-top:20px;">' + error.message + '</p><p style="margin-top:10px;color:#888;">Check browser console for details</p></div>';
    }
}

// Wait for DOM and Three.js to be ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startGame);
} else {
    startGame();
}
