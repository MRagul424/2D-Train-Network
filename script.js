"use strict";

/* =========================================================
   G0084: TRAIN NETWORK — MASTER EDITION
   HTML5 Canvas / Vanilla JavaScript
========================================================= */

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;

const CONFIG = {
    trainLength: 58,
    trainWidth: 22,
    safeGap: 64,
    collisionGap: 24,
    level1Time: 300,
    level2Time: 360,
    level1Target: 3,
    level2Target: 5,
    level1MaxTrains: 2,
    level2MaxTrains: 6,
    level1Spawn: 24,
    level2Spawn: 12,
    geometryInterval: 18,
    maxParticles: 260
};

const SIGNALS = ["GREEN", "YELLOW", "RED"];

const TRAIN_TYPES = [
    { name: "EXPRESS", color: "#e34e55", speed: 105, accent: "#ffc6c9" },
    { name: "PASSENGER", color: "#3e9ce9", speed: 82, accent: "#c9eaff" },
    { name: "CARGO", color: "#e8b344", speed: 66, accent: "#fff0b8" },
    { name: "METRO", color: "#a57ae8", speed: 94, accent: "#e5d5ff" }
];

const LEVELS = {
    1: {
        name: "Beginner Railway Room",
        target: CONFIG.level1Target,
        time: CONFIG.level1Time,
        starts: ["WEST", "LOWER_WEST", "NORTH", "SOUTH"],
        nodes: {
            WEST:       { x: 100, y: 220, name: "WEST STATION", station: true },
            J1:         { x: 600, y: 220, name: "JUNCTION J1", junction: true },
            EAST:       { x: 1100, y: 220, name: "EAST STATION", station: true },
            NORTH:      { x: 600, y: 90, name: "NORTH STATION", station: true },
            LOWER_WEST: { x: 100, y: 450, name: "CARGO DEPOT", station: true },
            J2:         { x: 600, y: 450, name: "JUNCTION J2", junction: true },
            LOWER_EAST: { x: 1100, y: 450, name: "HARBOR STATION", station: true },
            SOUTH:      { x: 600, y: 570, name: "SOUTH STATION", station: true }
        },
        edges: [
            ["WEST", "J1"], ["J1", "EAST"], ["NORTH", "J1"],
            ["LOWER_WEST", "J2"], ["J2", "LOWER_EAST"],
            ["J2", "SOUTH"], ["J1", "J2"]
        ],
        junctions: ["J1", "J2"]
    },

    2: {
        name: "Advanced Railway Room",
        target: CONFIG.level2Target,
        time: CONFIG.level2Time,
        starts: ["WEST", "SOUTH_WEST", "NORTH_WEST", "SOUTH"],
        nodes: {
            WEST:       { x: 70, y: 180, name: "WEST TERMINAL", station: true },
            J1:         { x: 340, y: 180, name: "JUNCTION J1", junction: true },
            EAST:       { x: 1120, y: 180, name: "EAST TERMINAL", station: true },
            NORTH_WEST: { x: 340, y: 65, name: "NORTH WEST", station: true },
            J2:         { x: 700, y: 180, name: "JUNCTION J2", junction: true },
            NORTH_EAST: { x: 700, y: 65, name: "NORTH EAST", station: true },
            SOUTH_WEST: { x: 70, y: 480, name: "SOUTH WEST DEPOT", station: true },
            J3:         { x: 340, y: 480, name: "JUNCTION J3", junction: true },
            J4:         { x: 850, y: 480, name: "JUNCTION J4", junction: true },
            SOUTH_EAST: { x: 1120, y: 480, name: "SOUTH EAST HARBOR", station: true },
            CENTRAL:    { x: 700, y: 330, name: "CENTRAL STATION", station: true },
            SOUTH:      { x: 700, y: 590, name: "SOUTH STATION", station: true }
        },
        edges: [
            ["WEST", "J1"], ["J1", "EAST"], ["NORTH_WEST", "J1"],
            ["J1", "J3"], ["J1", "J2"], ["J2", "EAST"],
            ["NORTH_EAST", "J2"], ["J2", "CENTRAL"],
            ["SOUTH_WEST", "J3"], ["J3", "J4"],
            ["J4", "SOUTH_EAST"], ["J4", "SOUTH"],
            ["CENTRAL", "J4"], ["J3", "SOUTH"]
        ],
        junctions: ["J1", "J2", "J3", "J4"]
    }
};

let game;
let nodes = {};
let edges = [];
let junctions = {};
let trains = [];
let particles = [];
let levelOneUnlocked = false;
let nextTrainId = 1;

let animationId = null;
let loopStarted = false;
let lastFrameTime = 0;
let signalPulse = 0;
let geometryPulse = 0;

let audioContext = null;
let masterGain = null;
let audioMuted = false;
let audioVolume = 0.35;

/* =========================================================
   DOM HELPERS
========================================================= */

function el(id) {
    return document.getElementById(id);
}

function setText(id, value) {
    const element = el(id);
    if (element) element.textContent = value;
}

function formatTime(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(safe / 60);
    const remaining = safe % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function terminal() {
    return game && (game.state === "victory" || game.state === "failure");
}

function currentLevel() {
    return LEVELS[game.level];
}

function totalScore() {
    return game.scores.level1 + game.scores.level2;
}

/* =========================================================
   AUDIO
========================================================= */

function initAudio() {
    if (audioContext) {
        if (audioContext.state === "suspended") audioContext.resume();
        return true;
    }

    const AudioClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioClass) {
        setText("audioStatus", "Audio unavailable in this browser");
        return false;
    }

    audioContext = new AudioClass();
    masterGain = audioContext.createGain();
    masterGain.gain.value = audioMuted ? 0 : audioVolume;
    masterGain.connect(audioContext.destination);

    setText("audioStatus", audioMuted ? "Audio muted" : "Sound effects enabled");
    return true;
}

function tone(freq, duration = 0.12, type = "sine", peak = 0.1, endFreq = null) {
    if (audioMuted || !initAudio()) return;

    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
}

function sound(kind) {
    if (audioMuted) return;

    if (kind === "signal") {
        tone(620, 0.08, "square", 0.055);
        tone(820, 0.10, "sine", 0.05);
    } else if (kind === "delivery") {
        tone(523, 0.14, "sine", 0.1);
        window.setTimeout(() => tone(659, 0.14, "sine", 0.1), 130);
        window.setTimeout(() => tone(784, 0.18, "sine", 0.1), 260);
    } else if (kind === "warning") {
        tone(880, 0.13, "square", 0.07);
    } else if (kind === "collision") {
        tone(180, 0.4, "sawtooth", 0.14, 65);
    } else if (kind === "victory") {
        tone(523, 0.16, "triangle", 0.11);
        window.setTimeout(() => tone(659, 0.16, "triangle", 0.11), 150);
        window.setTimeout(() => tone(784, 0.24, "triangle", 0.12), 300);
    } else if (kind === "failure") {
        tone(330, 0.25, "triangle", 0.11, 180);
        window.setTimeout(() => tone(220, 0.3, "triangle", 0.1, 100), 200);
    }
}

function updateAudioUI() {
    const button = el("muteButton");
    if (!button) return;

    button.textContent = audioMuted ? "Unmute Audio" : "Mute Audio";
    button.classList.toggle("muted", audioMuted);
    button.setAttribute("aria-pressed", String(audioMuted));

    if (masterGain && audioContext) {
        masterGain.gain.setTargetAtTime(
            audioMuted ? 0 : audioVolume,
            audioContext.currentTime,
            0.04
        );
    }

    setText("audioStatus", audioMuted ? "Audio muted" : "Sound effects enabled");
}

/* =========================================================
   NETWORK AND ROUTING
========================================================= */

function createNetwork(level) {
    const config = LEVELS[level];
    nodes = config.nodes;
    edges = config.edges.map(edge => [...edge]);

    junctions = {};

    config.junctions.forEach(id => {
        junctions[id] = {
            id,
            signal: "GREEN",
            route: "HORIZONTAL",
            occupiedBy: null,
            reservedBy: null,
            pendingRed: false
        };
    });

    game.geometryTimer = CONFIG.geometryInterval;
    game.alternateGeometry = false;
    updateGeometry();
}

function updateGeometry() {
    if (game.level !== 2) {
        setText("geometryInfo", "Standard railway layout");
        return;
    }

    // A safe, optional bypass is added/removed for future routes.
    const bypass = ["J2", "SOUTH"];

    edges = edges.filter(edge =>
        !(edge[0] === bypass[0] && edge[1] === bypass[1]) &&
        !(edge[1] === bypass[0] && edge[0] === bypass[1])
    );

    if (game.alternateGeometry) {
        edges.push(bypass);
        setText("geometryInfo", "ALTERNATE TRACK: SOUTH BYPASS ACTIVE");
    } else {
        setText("geometryInfo", "STANDARD TRACK CONFIGURATION");
    }
}

function edgeExists(a, b) {
    return edges.some(edge =>
        (edge[0] === a && edge[1] === b) ||
        (edge[0] === b && edge[1] === a)
    );
}

function neighbors(id) {
    const result = [];

    edges.forEach(([a, b]) => {
        if (a === id) result.push(b);
        if (b === id) result.push(a);
    });

    return result;
}

function findPath(start, destination) {
    if (!nodes[start] || !nodes[destination]) return null;

    const queue = [[start]];
    const visited = new Set([start]);

    while (queue.length) {
        const path = queue.shift();
        const current = path[path.length - 1];

        if (current === destination) return path;

        for (const next of neighbors(current)) {
            if (!visited.has(next)) {
                visited.add(next);
                queue.push([...path, next]);
            }
        }
    }

    return null;
}

function segmentDirection(a, b) {
    const A = nodes[a];
    const B = nodes[b];

    if (Math.abs(A.y - B.y) < 2) return "HORIZONTAL";
    if (Math.abs(A.x - B.x) < 2) return "VERTICAL";
    return "DIAGONAL";
}

function routeAllows(junctionId, fromNode) {
    const junction = junctions[junctionId];
    if (!junction) return true;

    const direction = segmentDirection(fromNode, junctionId);

    return direction === "DIAGONAL" || junction.route === direction;
}

/* =========================================================
   GAME STATE AND LEVEL START
========================================================= */

function newGameState(level) {
    const settings = LEVELS[level];

    return {
        level,
        elapsed: 0,
        countdown: settings.time,
        spawnTimer: 0,
        delivered: 0,
        delayedCount: 0,
        collisions: 0,
        score: 0,
        breakdown: {
            delivery: 0,
            onTime: 0,
            penalty: 0,
            safeBonus: 0
        },
        safeBonusAwarded: false,
        selectedTrainId: null,
        paused: false,
        state: "playing",
        message: "Select a train and assign a destination.",
        geometryTimer: CONFIG.geometryInterval,
        alternateGeometry: false,
        lastWarning: ""
    };
}

function startLevel(level) {
    if (level === 2 && !levelOneUnlocked) return;

    stopLoop();

    game = newGameState(level);
    game.score = game.scores?.[level] || 0;

    createNetwork(level);
    trains = [];
    particles = [];
    nextTrainId = 1;

    const starts = currentLevel().starts;
    const initialCount = level === 1 ? 2 : 4;

    for (let i = 0; i < initialCount; i++) {
        createTrain(starts[i % starts.length], i % TRAIN_TYPES.length);
    }

    document.body.classList.toggle("level-two", level === 2);
    document.body.classList.remove("game-paused");

    el("resultOverlay").classList.add("hidden");
    el("resultOverlay").classList.remove("result-victory", "result-failure");

    setText("levelBadge", `LEVEL ${level}`);
    setText("objectiveTitle", `Level ${level} Objective`);
    setText("objectiveText", `Deliver ${currentLevel().target} trains safely.`);
    setText("routeInstruction", "Select a train and choose its destination.");
    setText("pauseButton", "Ⅱ Pause");

    game.scores = game.scores || { level1: 0, level2: 0 };
    game.scores[`level${level}`] = game.score;

    setText("level1State", level === 1 ? "IN PROGRESS" : "COMPLETED");
    setText("level2State", levelOneUnlocked ? "UNLOCKED" : "LOCKED");

    updateHUD();
    draw();
    startLoop();
}

/* =========================================================
   TRAIN CREATION AND DESTINATION ASSIGNMENT
========================================================= */

function createTrain(start, typeIndex = 0) {
    const type = TRAIN_TYPES[typeIndex % TRAIN_TYPES.length];
    const point = nodes[start];

    const train = {
        id: nextTrainId++,
        type: type.name,
        color: type.color,
        accent: type.accent,
        speed: type.speed,
        x: point.x,
        y: point.y,
        angle: 0,
        start,
        destination: null,
        path: [],
        pathIndex: 0,
        progress: 0,
        moving: false,
        waiting: true,
        delivered: false,
        collision: false,
        delay: 0,
        schedule: 0,
        delayedCounted: false,
        reservedJunction: null,
        smokeTimer: 0
    };

    trains.push(train);
    return train;
}

function activeTrains() {
    return trains.filter(train => !train.delivered && !train.collision);
}

function assignDestination(train, destination) {
    if (!train || !train.waiting || train.moving || train.delivered) {
        game.message = "Choose a train waiting at a station.";
        updateHUD();
        return;
    }

    if (!nodes[destination] || !nodes[destination].station) return;

    if (destination === train.start) {
        game.message = "Choose a different destination station.";
        updateHUD();
        return;
    }

    const path = findPath(train.start, destination);

    if (!path || path.length < 2) {
        game.message = "No route is currently available to that station.";
        updateHUD();
        return;
    }

    train.destination = destination;
    train.path = path;
    train.pathIndex = 0;
    train.progress = 0;
    train.waiting = false;
    train.moving = true;

    const distance = pathDistance(path);
    train.schedule = game.elapsed + distance / train.speed + 12;

    game.message = `Train ${train.id}: ${nodes[train.start].name} → ${nodes[destination].name}`;
    setText("routeInstruction", game.message);

    updateHUD();
    sound("signal");
}

function pathDistance(path) {
    let total = 0;

    for (let i = 0; i < path.length - 1; i++) {
        const a = nodes[path[i]];
        const b = nodes[path[i + 1]];
        total += Math.hypot(b.x - a.x, b.y - a.y);
    }

    return total;
}

/* =========================================================
   SIGNALS AND JUNCTIONS
========================================================= */

function cycleSignal(id) {
    if (game.paused || terminal()) return;

    const junction = junctions[id];
    if (!junction) return;

    const index = SIGNALS.indexOf(junction.signal);
    const next = SIGNALS[(index + 1) % SIGNALS.length];

    if (next === "RED" && junction.occupiedBy !== null) {
        junction.pendingRed = true;
        game.message = `${id}: Red signal will activate after the train clears.`;
    } else {
        junction.signal = next;
        junction.pendingRed = false;
        game.message = `${id} signal changed to ${next}.`;
    }

    sound("signal");

    const button = document.querySelector(`[data-signal="${id}"]`);
    if (button) {
        button.classList.remove("signal-flash");
        void button.offsetWidth;
        button.classList.add("signal-flash");
    }

    updateHUD();
}

function changeRoute(id) {
    if (game.paused || terminal()) return;

    const junction = junctions[id];
    if (!junction) return;

    if (junction.occupiedBy !== null || junction.reservedBy !== null) {
        game.message = `${id} is occupied. Wait for the train to clear it.`;
        updateHUD();
        return;
    }

    junction.route = junction.route === "HORIZONTAL" ? "VERTICAL" : "HORIZONTAL";
    game.message = `${id} route switched to ${junction.route}.`;
    sound("signal");
    updateHUD();
}

function reserveJunction(train, id) {
    const junction = junctions[id];
    if (!junction) return;

    junction.reservedBy = train.id;
    junction.occupiedBy = train.id;
    train.reservedJunction = id;
}

function releaseJunction(train) {
    if (!train.reservedJunction) return;

    const junction = junctions[train.reservedJunction];

    if (junction && junction.occupiedBy === train.id) {
        junction.occupiedBy = null;
        junction.reservedBy = null;

        if (junction.pendingRed) {
            junction.signal = "RED";
            junction.pendingRed = false;
        }
    }

    train.reservedJunction = null;
}

/* =========================================================
   TRAIN MOVEMENT AND SAFETY
========================================================= */

function sameTrackAhead(train, x, y) {
    return trains.some(other => {
        if (other.id === train.id || other.delivered || other.collision || !other.moving) {
            return false;
        }

        const distance = Math.hypot(other.x - x, other.y - y);
        if (distance > CONFIG.safeGap) return false;

        // Conservative spacing check around the proposed position.
        return distance < CONFIG.safeGap;
    });
}

function canEnter(train, fromId, toId) {
    const junction = junctions[toId];
    if (!junction) return true;

    if (junction.signal === "RED") return false;

    if (junction.occupiedBy !== null && junction.occupiedBy !== train.id) {
        return false;
    }

    if (junction.reservedBy !== null && junction.reservedBy !== train.id) {
        return false;
    }

    return routeAllows(toId, fromId);
}

function updateTrain(train, dt) {
    if (!train.moving || train.delivered || train.collision) return;

    if (train.pathIndex >= train.path.length - 1) {
        deliverTrain(train);
        return;
    }

    const fromId = train.path[train.pathIndex];
    const toId = train.path[train.pathIndex + 1];
    const from = nodes[fromId];
    const to = nodes[toId];

    if (!edgeExists(fromId, toId)) {
        train.moving = false;
        game.message = `Train ${train.id} stopped: its track route changed.`;
        return;
    }

    if (junctions[toId] && !canEnter(train, fromId, toId)) {
        return;
    }

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);

    if (distance <= 0) {
        train.pathIndex++;
        return;
    }

    const angle = Math.atan2(dy, dx);
    train.angle = angle;

    let speed = train.speed;

    if (junctions[toId]) {
        const signal = junctions[toId].signal;
        if (signal === "YELLOW") speed *= 0.55;
    }

    const step = speed * dt;
    const nextProgress = Math.min(distance, train.progress + step);
    const ratio = nextProgress / distance;

    const nextX = from.x + dx * ratio;
    const nextY = from.y + dy * ratio;

    // Do not let trains enter another train's safety envelope.
    if (sameTrackAhead(train, nextX, nextY)) {
        return;
    }

    // Reserve the junction as the train approaches it.
    if (junctions[toId] && distance - nextProgress < 30) {
        reserveJunction(train, toId);
    }

    train.progress = nextProgress;
    train.x = nextX;
    train.y = nextY;

    train.smokeTimer += dt;
    if (train.smokeTimer > 0.14) {
        train.smokeTimer = 0;
        addParticle(
            train.x - Math.cos(train.angle) * 25,
            train.y - Math.sin(train.angle) * 25,
            "#d7e4e8",
            "smoke"
        );
    }

    // Release the previous junction after clearing it.
    if (train.reservedJunction) {
        const reservedNode = nodes[train.reservedJunction];
        if (Math.hypot(train.x - reservedNode.x, train.y - reservedNode.y) > 52) {
            releaseJunction(train);
        }
    }

    if (train.progress >= distance) {
        train.x = to.x;
        train.y = to.y;
        train.pathIndex++;
        train.progress = 0;

        if (train.pathIndex >= train.path.length - 1) {
            deliverTrain(train);
        }
    }
}

function checkCollisions() {
    const moving = trains.filter(train => train.moving && !train.delivered && !train.collision);

    for (let i = 0; i < moving.length; i++) {
        for (let j = i + 1; j < moving.length; j++) {
            const a = moving[i];
            const b = moving[j];

            const distance = Math.hypot(a.x - b.x, a.y - b.y);

            if (distance < CONFIG.collisionGap) {
                a.collision = true;
                b.collision = true;
                a.moving = false;
                b.moving = false;

                game.collisions++;
                game.message = `Collision detected between Train ${a.id} and Train ${b.id}.`;
                addBurst((a.x + b.x) / 2, (a.y + b.y) / 2, "#ff4d61", 30);
                sound("collision");
                finishGame("failure", "Collision Detected", game.message);
                return;
            }
        }
    }
}

/* =========================================================
   DELIVERY, SCORE AND DELAYS
========================================================= */

function addPoints(amount, category) {
    const value = Math.trunc(amount);
    game.score = Math.max(0, game.score + value);

    if (value >= 0) {
        game.breakdown[category] += value;
    } else {
        game.breakdown.penalty += Math.abs(value);
    }

    game.scores[`level${game.level}`] = game.score;
}

function deliverTrain(train) {
    if (train.delivered) return;

    train.delivered = true;
    train.moving = false;
    train.waiting = false;
    releaseJunction(train);

    game.delivered++;

    addPoints(100, "delivery");

    const lateBy = Math.max(0, game.elapsed - train.schedule);

    if (lateBy <= 0.5) {
        addPoints(50, "onTime");
    } else {
        const penalty = Math.min(75, Math.floor(lateBy / 5) * 5);
        if (penalty > 0) addPoints(-penalty, "penalty");
    }

    addBurst(train.x, train.y, "#65f0b1", 24);
    addParticle(train.x, train.y, "#65f0b1", "ring");

    game.message = `Train ${train.id} successfully delivered to ${nodes[train.destination].name}.`;
    sound("delivery");

    if (
        game.delivered >= currentLevel().target &&
        game.collisions === 0 &&
        !game.safeBonusAwarded
    ) {
        game.safeBonusAwarded = true;
        addPoints(200, "safeBonus");
    }

    if (game.delivered >= currentLevel().target) {
        finishGame("victory", "Railway Network Secured", "All required train deliveries were completed.");
    }

    updateHUD();
}

function updateDelays() {
    game.delayedCount = 0;

    trains.forEach(train => {
        if (!train.moving || train.delivered) return;

        train.delay = Math.max(0, game.elapsed - train.schedule);

        if (train.delay > 5) {
            game.delayedCount++;

            if (!train.delayedCounted) {
                train.delayedCounted = true;
                game.message = `Warning: Train ${train.id} is delayed.`;
            }
        }
    });
}

/* =========================================================
   SPAWNING
========================================================= */

function spawnSettings() {
    if (game.level === 1) {
        return {
            max: CONFIG.level1MaxTrains,
            interval: CONFIG.level1Spawn
        };
    }

    if (game.elapsed < 90) return { max: 4, interval: 15 };
    if (game.elapsed < 180) return { max: 5, interval: 12 };
    return { max: CONFIG.level2MaxTrains, interval: CONFIG.level2Spawn };
}

function spawnTrain() {
    const settings = spawnSettings();
    if (activeTrains().length >= settings.max) return;

    const candidates = currentLevel().starts.filter(start =>
        !trains.some(train =>
            !train.delivered &&
            Math.hypot(train.x - nodes[start].x, train.y - nodes[start].y) < 55
        )
    );

    if (!candidates.length) return;

    const start = candidates[Math.floor(Math.random() * candidates.length)];
    createTrain(start, (nextTrainId - 1) % TRAIN_TYPES.length);

    game.message = "A new train has entered the network. Assign its destination.";
}

/* =========================================================
   LEVEL 2 GEOMETRY
========================================================= */

function updateGeometry(dt) {
    if (game.level !== 2) return;

    game.geometryTimer -= dt;

    if (game.geometryTimer <= 0) {
        game.geometryTimer = CONFIG.geometryInterval;
        game.alternateGeometry = !game.alternateGeometry;
        updateGeometry();

        game.message = game.alternateGeometry
            ? "Track geometry changed: South bypass is active."
            : "Track geometry returned to standard configuration.";
    }

    setText("geometryTimer", `Track change: ${Math.ceil(game.geometryTimer)}s`);
}

/* =========================================================
   GAME UPDATE AND END STATES
========================================================= */

function update(dt) {
    if (!game || game.paused || terminal()) {
        updateParticles(dt);
        return;
    }

    dt = Math.min(dt, 0.05);

    game.elapsed += dt;
    game.countdown -= dt;
    game.spawnTimer += dt;

    signalPulse += dt * 3;
    geometryPulse += dt;

    trains.forEach(train => updateTrain(train, dt));

    checkCollisions();
    updateDelays();
    updateGeometry(dt);

    const spawn = spawnSettings();

    if (game.spawnTimer >= spawn.interval) {
        game.spawnTimer = 0;
        spawnTrain();
    }

    if (game.level === 2 && game.countdown <= 0) {
        game.countdown = 0;
        finishGame("failure", "Time Expired", "The countdown reached zero before all deliveries were completed.");
    }

    if (game.level === 1 && game.countdown <= 0 && game.delivered < currentLevel().target) {
        game.countdown = 0;
        finishGame("failure", "Time Expired", "The railway delivery target was not completed in time.");
    }

    updateParticles(dt);
    updateHUD();
}

/* =========================================================
   VICTORY AND FAILURE SCREEN
========================================================= */

function performanceRating() {
    const maxScore = currentLevel().target * 150 + 200;
    const percent = maxScore ? game.score / maxScore * 100 : 0;

    if (game.state === "victory" && percent >= 90 && game.collisions === 0) {
        return "EXCELLENT";
    }

    if (percent >= 75) return "GOOD";
    if (percent >= 50) return "AVERAGE";
    return "NEEDS IMPROVEMENT";
}

function finishGame(outcome, title, message) {
    if (terminal()) return;

    game.state = outcome;
    game.message = message;

    trains.forEach(train => {
        train.moving = false;
        releaseJunction(train);
    });

    Object.values(junctions).forEach(junction => {
        junction.occupiedBy = null;
        junction.reservedBy = null;
        junction.pendingRed = false;
    });

    if (outcome === "victory") {
        sound("victory");
        if (game.level === 1) levelOneUnlocked = true;
    } else {
        sound("failure");
    }

    showResult(title, message, outcome);
    updateHUD();
}

function showResult(title, message, outcome) {
    const overlay = el("resultOverlay");
    const card = overlay.querySelector(".result-card");

    overlay.classList.remove("hidden", "result-victory", "result-failure");
    overlay.classList.add(outcome === "victory" ? "result-victory" : "result-failure");

    card.classList.toggle("result-failure-card", outcome === "failure");
    card.classList.toggle("result-victory-card", outcome === "victory");

    setText("resultTitle", title);
    setText("resultMessage", message);
    setText("finalOutcome", outcome.toUpperCase());
    setText("finalRating", performanceRating());

    setText("finalScore", game.score);
    setText("finalTotalScore", totalScore());
    setText("finalDeliveryPoints", game.breakdown.delivery);
    setText("finalOnTimeBonus", game.breakdown.onTime);
    setText("finalDelayPenalty", game.breakdown.penalty);
    setText("finalCollisionBonus", game.breakdown.safeBonus);
    setText("finalDeliveries", game.delivered);
    setText("finalRequired", currentLevel().target);
    setText("finalDelayed", game.delayedCount);
    setText("finalCollisions", game.collisions);
    setText("finalTime", formatTime(game.countdown));
    setText("finalElapsed", formatTime(game.elapsed));
    setText("finalActive", activeTrains().length);

    el("nextLevelButton").classList.toggle(
        "hidden",
        !(outcome === "victory" && game.level === 1)
    );
    el("nextLevelButton").disabled = !(outcome === "victory" && game.level === 1);
}

/* =========================================================
   PARTICLE EFFECTS
========================================================= */

function addParticle(x, y, color, type = "spark") {
    if (particles.length >= CONFIG.maxParticles) return;

    const angle = Math.random() * Math.PI * 2;
    const speed = type === "smoke" ? 12 + Math.random() * 15 : 25 + Math.random() * 90;

    particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: type === "smoke" ? 0.8 : 0.55 + Math.random() * 0.45,
        maxLife: type === "smoke" ? 0.8 : 1,
        size: type === "smoke" ? 4 + Math.random() * 5 : 2 + Math.random() * 3,
        color,
        type
    });
}

function addBurst(x, y, color, count = 18) {
    for (let i = 0; i < count; i++) addParticle(x, y, color);
}

function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.life -= dt;

        if (p.life <= 0) particles.splice(i, 1);
    }
}

/* =========================================================
   CANVAS BACKGROUND AND TERRAIN
========================================================= */

function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, W, H);
    gradient.addColorStop(0, "#385e46");
    gradient.addColorStop(0.5, "#294c3c");
    gradient.addColorStop(1, "#1d3d36");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    // Subtle terrain grid.
    ctx.strokeStyle = "rgba(205,230,190,.045)";
    ctx.lineWidth = 1;

    for (let x = 0; x < W; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
        ctx.stroke();
    }

    for (let y = 0; y < H; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
    }

    // Landscape patches.
    for (let i = 0; i < 45; i++) {
        const x = (i * 173) % W;
        const y = (i * 97) % H;

        ctx.fillStyle = i % 2
            ? "rgba(13,43,35,.11)"
            : "rgba(180,197,112,.06)";

        ctx.beginPath();
        ctx.ellipse(x, y, 18 + (i % 4) * 7, 9 + (i % 3) * 5, 0.3, 0, Math.PI * 2);
        ctx.fill();
    }

    // Map border.
    ctx.strokeStyle = "rgba(220,240,230,.22)";
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, W - 16, H - 16);
}

/* =========================================================
   RAILWAY TRACKS
========================================================= */

function drawTrack(aId, bId) {
    const a = nodes[aId];
    const b = nodes[bId];

    if (!a || !b) return;

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(angle);

    // Track bed.
    ctx.strokeStyle = "#263238";
    ctx.lineWidth = 31;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.stroke();

    // Gravel bed.
    ctx.strokeStyle = "#58615a";
    ctx.lineWidth = 23;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(length, 0);
    ctx.stroke();

    // Sleepers.
    ctx.strokeStyle = "#403b32";
    ctx.lineWidth = 3.5;

    for (let x = 5; x < length - 4; x += 15) {
        ctx.beginPath();
        ctx.moveTo(x, -13);
        ctx.lineTo(x, 13);
        ctx.stroke();
    }

    // Steel rails.
    ctx.strokeStyle = "#c2cbd0";
    ctx.lineWidth = 3.3;

    [-7, 7].forEach(y => {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(length, y);
        ctx.stroke();
    });

    // Rail highlights.
    ctx.strokeStyle = "rgba(255,255,255,.36)";
    ctx.lineWidth = 1;

    [-8, 6].forEach(y => {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(length, y);
        ctx.stroke();
    });

    ctx.restore();
}

function drawTracks() {
    edges.forEach(([a, b]) => drawTrack(a, b));
}

/* =========================================================
   STATIONS AND JUNCTIONS
========================================================= */

function drawStation(id, node) {
    const x = node.x;
    const y = node.y;

    // Platform shadow.
    ctx.fillStyle = "rgba(0,0,0,.25)";
    ctx.fillRect(x - 43, y - 39, 86, 78);

    // Platform.
    ctx.fillStyle = "#9aa5a4";
    ctx.fillRect(x - 40, y - 36, 80, 72);

    ctx.fillStyle = "#d7d7c9";
    ctx.fillRect(x - 37, y - 33, 74, 66);

    // Platform safety line.
    ctx.strokeStyle = "#e5b94c";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x - 31, y - 28, 62, 56);
    ctx.setLineDash([]);

    // Small station building.
    ctx.fillStyle = "#344d5c";
    ctx.fillRect(x - 25, y - 25, 50, 20);

    ctx.fillStyle = "#8ec5d8";
    ctx.fillRect(x - 20, y - 21, 9, 9);
    ctx.fillRect(x - 5, y - 21, 9, 9);
    ctx.fillRect(x + 10, y - 21, 9, 9);

    // Platform lamps.
    ctx.fillStyle = "#ffe8a4";
    ctx.beginPath();
    ctx.arc(x - 32, y + 25, 3, 0, Math.PI * 2);
    ctx.arc(x + 32, y + 25, 3, 0, Math.PI * 2);
    ctx.fill();

    // Station label.
    ctx.fillStyle = "#f4f7ec";
    ctx.font = "bold 10px Inter, Arial";
    ctx.textAlign = "center";
    ctx.fillText(id.replaceAll("_", " "), x, y + 53);
}

function drawJunction(id, junction) {
    const node = nodes[id];
    const color = {
        RED: "#ff4f60",
        YELLOW: "#ffc04e",
        GREEN: "#49dfa0"
    }[junction.signal];

    ctx.save();

    // Junction plate.
    ctx.fillStyle = "#17242a";
    ctx.strokeStyle = "#c5b477";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.arc(node.x, node.y, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffe39a";
    ctx.font = "bold 10px Inter";
    ctx.textAlign = "center";
    ctx.fillText(id, node.x, node.y + 4);

    // Signal mast.
    ctx.fillStyle = "#18232b";
    ctx.fillRect(node.x + 24, node.y - 42, 15, 48);

    ctx.shadowColor = color;
    ctx.shadowBlur = 10 + Math.sin(signalPulse) * 3;
    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.arc(node.x + 31.5, node.y - 28, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;

    ctx.fillStyle = "#e5edf2";
    ctx.beginPath();
    ctx.arc(node.x + 31.5, node.y - 9, 4, 0, Math.PI * 2);
    ctx.fill();

    if (junction.occupiedBy !== null) {
        ctx.strokeStyle = "#fff0a8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 25 + Math.sin(signalPulse * 2) * 2, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.restore();
}

function drawStationsAndJunctions() {
    Object.entries(nodes).forEach(([id, node]) => {
        if (node.station) drawStation(id, node);
    });

    Object.entries(junctions).forEach(([id, junction]) => {
        drawJunction(id, junction);
    });

    ctx.textAlign = "left";
}

/* =========================================================
   TRAIN SPRITES
========================================================= */

function drawTrain(train) {
    if (train.delivered) return;

    ctx.save();
    ctx.translate(train.x, train.y);
    ctx.rotate(train.angle);

    // Train shadow.
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillRect(-CONFIG.trainLength / 2 + 4, -8, CONFIG.trainLength, 23);

    // Body.
    const bodyGradient = ctx.createLinearGradient(0, -12, 0, 12);
    bodyGradient.addColorStop(0, "#f7f8f7");
    bodyGradient.addColorStop(0.18, train.color);
    bodyGradient.addColorStop(1, "#252d37");

    ctx.fillStyle = bodyGradient;
    ctx.beginPath();
    ctx.roundRect(-CONFIG.trainLength / 2, -11, CONFIG.trainLength, 22, 6);
    ctx.fill();

    // Front cab.
    ctx.fillStyle = train.color;
    ctx.beginPath();
    ctx.roundRect(CONFIG.trainLength / 2 - 16, -10, 15, 20, 4);
    ctx.fill();

    // Windows.
    ctx.fillStyle = "#bce9f3";

    for (let x = -17; x <= 12; x += 13) {
        ctx.fillRect(x, -7, 9, 7);
    }

    // Roof detail.
    ctx.fillStyle = "rgba(255,255,255,.28)";
    ctx.fillRect(-20, -9, 37, 2);

    // Wheels.
    ctx.fillStyle = "#161b21";

    [-18, 17].forEach(x => {
        ctx.beginPath();
        ctx.arc(x, 12, 4, 0, Math.PI * 2);
        ctx.fill();
    });

    // Headlights.
    ctx.shadowColor = "#fff2b2";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#fff2b2";
    ctx.fillRect(CONFIG.trainLength / 2 - 3, -6, 4, 4);
    ctx.fillRect(CONFIG.trainLength / 2 - 3, 2, 4, 4);

    ctx.restore();

    // Train label.
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 10px Inter, Arial";
    ctx.textAlign = "center";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 4;
    ctx.fillText(`T${train.id} · ${train.type}`, train.x, train.y - 20);
    ctx.shadowBlur = 0;

    // Selected train highlight.
    if (game.selectedTrainId === train.id) {
        ctx.strokeStyle = "#fff1a6";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(train.x, train.y, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // Delay alert.
    if (train.delay > 5) {
        ctx.strokeStyle = `rgba(255,157,82,${0.45 + Math.sin(signalPulse * 2) * 0.2})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(train.x, train.y, 29, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.textAlign = "left";
}

/* =========================================================
   SELECTED ROUTE
========================================================= */

function drawSelectedRoute() {
    const train = trains.find(item => item.id === game.selectedTrainId);
    if (!train || !train.path || train.path.length < 2) return;

    ctx.save();
    ctx.strokeStyle = "#ffe477";
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.moveTo(train.x, train.y);

    for (let i = train.pathIndex + 1; i < train.path.length; i++) {
        const point = nodes[train.path[i]];
        if (point) ctx.lineTo(point.x, point.y);
    }

    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
}

/* =========================================================
   PARTICLE RENDERING
========================================================= */

function drawParticles() {
    ctx.save();

    particles.forEach(p => {
        const alpha = Math.max(0, p.life / p.maxLife);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;

        if (p.type === "ring") {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 9 + (1 - alpha) * 26, 0, Math.PI * 2);
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
            ctx.fill();
        }
    });

    ctx.restore();
}

/* =========================================================
   CANVAS MESSAGE AND DRAW
========================================================= */

function drawMessage() {
    ctx.fillStyle = "rgba(5,14,22,.78)";
    ctx.fillRect(12, H - 36, W - 24, 24);

    ctx.fillStyle = "#eaf3f8";
    ctx.font = "12px Inter, Arial";
    ctx.fillText(game.message, 22, H - 19);
}

function draw() {
    if (!game) return;

    ctx.clearRect(0, 0, W, H);

    drawBackground();
    drawTracks();
    drawStationsAndJunctions();
    drawSelectedRoute();

    trains.forEach(drawTrain);

    drawParticles();
    drawMessage();
}

/* =========================================================
   HUD
========================================================= */

function updateTimerWarning() {
    const warning = el("timerWarning");
    const card = el("timerCard");

    warning.classList.add("hidden");
    warning.classList.remove("critical");
    card.classList.remove("warning", "critical");

    if (game.state !== "playing") return;

    if (game.countdown <= 30) {
        warning.classList.remove("hidden");
        warning.classList.add("critical");
        card.classList.add("critical");
        setText("timerWarningText", `Critical! ${Math.ceil(game.countdown)} seconds remaining!`);
    } else if (game.countdown <= 60) {
        warning.classList.remove("hidden");
        card.classList.add("warning");
        setText("timerWarningText", "One minute remaining. Prioritize your deliveries!");
    } else if (game.countdown <= 120) {
        warning.classList.remove("hidden");
        card.classList.add("warning");
        setText("timerWarningText", "Two minutes remaining. Check waiting trains and routes.");
    }
}

function updateHUD() {
    if (!game) return;

    const settings = currentLevel();
    const active = activeTrains();

    setText("scoreValue", game.score);
    setText("scoreScopeValue", `Level ${game.level}: ${game.score} | Total: ${totalScore()}`);
    setText("timerValue", formatTime(game.countdown));
    setText("deliveredValue", game.delivered);
    setText("activeValue", active.length);
    setText("delayedValue", game.delayedCount);
    setText("collisionValue", game.collisions);

    setText("progressText", `${game.delivered} / ${settings.target}`);
    el("progressFill").style.width = `${Math.min(100, game.delivered / settings.target * 100)}%`;

    const selected = trains.find(train => train.id === game.selectedTrainId);

    if (selected) {
        setText("selectedTrain", `Train ${selected.id} · ${selected.type}`);
        setText("destinationInfo", `Destination: ${selected.destination ? nodes[selected.destination].name : "Not assigned"}`);
        setText("scheduleInfo", `Scheduled arrival: ${formatTime(selected.schedule)}`);
        setText("delayInfo", `Delay: ${Math.floor(selected.delay)} seconds`);
        el("delayInfo").classList.toggle("delay-alert", selected.delay > 5);
    } else {
        setText("selectedTrain", "No train selected");
        setText("destinationInfo", "Destination: Not assigned");
        setText("scheduleInfo", "Schedule: --");
        setText("delayInfo", "Delay: 0 seconds");
        el("delayInfo").classList.remove("delay-alert");
    }

    setText("statusValue", game.state === "victory" ? "LEVEL COMPLETE" :
        game.state === "failure" ? "GAME OVER" :
        game.paused ? "PAUSED" : "RUNNING");

    const status = el("statusValue");
    status.className = game.state === "failure" ? "status-danger" :
        game.state === "victory" ? "status-finished" :
        game.paused ? "status-paused" : "status-running";

    setText("eventValue", game.message);

    Object.values(junctions).forEach(junction => {
        const signalButton = document.querySelector(`[data-signal="${junction.id}"]`);
        const routeButton = document.querySelector(`[data-route="${junction.id}"]`);

        if (signalButton) {
            signalButton.textContent = junction.signal;
            signalButton.className = `signal-button signal-${junction.signal.toLowerCase()}`;
            signalButton.disabled = game.paused || terminal();
        }

        if (routeButton) {
            routeButton.textContent = junction.route;
            routeButton.disabled = game.paused || terminal();
        }
    });

    el("pauseButton").disabled = terminal();
    el("retryButton").disabled = false;

    setText("geometryTimer", game.level === 2
        ? `Track change: ${Math.ceil(game.geometryTimer)}s`
        : "Track change: Not active");

    setText("level1State", game.level === 1 ? "IN PROGRESS" : "COMPLETED");
    setText("level2State", levelOneUnlocked ? "UNLOCKED" : "LOCKED");

    updateTimerWarning();
}

/* =========================================================
   CANVAS INPUT
========================================================= */

function canvasPosition(event) {
    const rect = canvas.getBoundingClientRect();

    return {
        x: (event.clientX - rect.left) * W / rect.width,
        y: (event.clientY - rect.top) * H / rect.height
    };
}

function selectTrainAt(point) {
    return trains.find(train =>
        !train.delivered &&
        !train.collision &&
        Math.hypot(train.x - point.x, train.y - point.y) < 36
    );
}

function selectStationAt(point) {
    return Object.entries(nodes).find(([id, node]) =>
        node.station && Math.hypot(node.x - point.x, node.y - point.y) < 38
    );
}

canvas.addEventListener("click", event => {
    if (game.paused || terminal()) return;

    const point = canvasPosition(event);
    const train = selectTrainAt(point);

    if (train) {
        game.selectedTrainId = train.id;
        game.message = `Train ${train.id} selected. Choose a destination station.`;
        updateHUD();
        draw();
        return;
    }

    const station = selectStationAt(point);

    if (station) {
        const selected = trains.find(item => item.id === game.selectedTrainId);

        if (!selected) {
            game.message = "Select a train before choosing a destination.";
        } else {
            assignDestination(selected, station[0]);
        }

        updateHUD();
        draw();
    }
});

/* =========================================================
   BUTTON EVENTS
========================================================= */

document.querySelectorAll("[data-signal]").forEach(button => {
    button.addEventListener("click", () => cycleSignal(button.dataset.signal));
});

document.querySelectorAll("[data-route]").forEach(button => {
    button.addEventListener("click", () => changeRoute(button.dataset.route));
});

function togglePause() {
    if (terminal()) return;

    game.paused = !game.paused;
    document.body.classList.toggle("game-paused", game.paused);

    setText("pauseButton", game.paused ? "▶ Resume" : "Ⅱ Pause");
    game.message = game.paused
        ? "Simulation paused. Trains and timers are frozen."
        : "Simulation resumed. Continue managing the railway.";

    lastFrameTime = 0;
    updateHUD();
    draw();
}

function restartLevel() {
    startLevel(game.level);
}

el("pauseButton").addEventListener("click", togglePause);
el("retryButton").addEventListener("click", restartLevel);
el("retryResultButton").addEventListener("click", restartLevel);

el("nextLevelButton").addEventListener("click", () => {
    if (game.level === 1 && game.state === "victory" && levelOneUnlocked) {
        startLevel(2);
    }
});

el("muteButton").addEventListener("click", () => {
    initAudio();
    audioMuted = !audioMuted;
    updateAudioUI();
});

el("volumeControl").addEventListener("input", event => {
    audioVolume = Number(event.target.value) / 100;
    setText("volumeValue", `${event.target.value}%`);
    initAudio();
    updateAudioUI();
});

document.addEventListener("pointerdown", () => {
    if (!audioContext) initAudio();
}, { once: true });

document.addEventListener("keydown", event => {
    const target = event.target;

    if (target && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
    )) return;

    if (event.repeat || !game) return;

    const key = event.key.toLowerCase();

    if (key === "p" || key === " ") {
        event.preventDefault();
        togglePause();
    } else if (key === "r") {
        event.preventDefault();
        restartLevel();
    }
});

/* =========================================================
   SINGLE ANIMATION LOOP
========================================================= */

function gameLoop(timestamp) {
    animationId = null;

    if (!lastFrameTime) lastFrameTime = timestamp;

    const dt = Math.min((timestamp - lastFrameTime) / 1000, 0.05);
    lastFrameTime = timestamp;

    update(dt);
    draw();

    if (loopStarted && animationId === null) {
        animationId = requestAnimationFrame(gameLoop);
    }
}

function startLoop() {
    if (loopStarted) return;

    loopStarted = true;
    lastFrameTime = 0;
    animationId = requestAnimationFrame(gameLoop);
}

function stopLoop() {
    loopStarted = false;

    if (animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }
}

/* =========================================================
   INITIALIZATION
========================================================= */

function initializeGame() {
    game = newGameState(1);
    game.scores = { level1: 0, level2: 0 };

    setText("volumeValue", "35%");
    updateAudioUI();

    startLevel(1);
}

initializeGame();