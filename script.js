"use strict";

/* =========================================
   G0084 - TRAIN NETWORK
   PHASE 20 - FINAL TESTING AND OPTIMIZATION
========================================= */

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const CONFIG = {
    width: 1200,
    height: 650,
    trainLength: 54,
    trainWidth: 22,
    trainSpacing: 68,
    level1Time: 300,
    level2Time: 360,
    level1Deliveries: 3,
    level2Deliveries: 5,
    level1MaxTrains: 2,
    level2BaseMaxTrains: 4,
    level1SpawnInterval: 25,
    level2BaseSpawnInterval: 15,
    geometryChangeInterval: 18,
    maxVisualEffects: 300
};

const SIGNAL_STATES = ["RED", "YELLOW", "GREEN"];

const TRAIN_TYPES = [
    { name: "Express", color: "#e34b4b", speed: 105 },
    { name: "Passenger", color: "#328fe0", speed: 85 },
    { name: "Cargo", color: "#e5b33e", speed: 68 },
    { name: "Metro", color: "#a16be0", speed: 95 }
];

const LEVELS = {
    1: {
        name: "Beginner Railway Room",
        requiredDeliveries: CONFIG.level1Deliveries,
        time: CONFIG.level1Time,
        nodes: {
            WEST: { x: 100, y: 220, name: "West Station", station: true },
            J1: { x: 600, y: 220, name: "Junction J1", junction: true },
            EAST: { x: 1100, y: 220, name: "East Station", station: true },
            NORTH: { x: 600, y: 90, name: "North Station", station: true },
            LOWER_WEST: { x: 100, y: 450, name: "Cargo Depot", station: true },
            J2: { x: 600, y: 450, name: "Junction J2", junction: true },
            LOWER_EAST: { x: 1100, y: 450, name: "Harbor Station", station: true },
            SOUTH: { x: 600, y: 570, name: "South Station", station: true }
        },
        edges: [
            ["WEST", "J1"], ["J1", "EAST"], ["NORTH", "J1"],
            ["LOWER_WEST", "J2"], ["J2", "LOWER_EAST"],
            ["J2", "SOUTH"], ["J1", "J2"]
        ],
        junctionIds: ["J1", "J2"],
        starts: ["WEST", "LOWER_WEST", "NORTH"]
    },

    2: {
        name: "Advanced Railway Room",
        requiredDeliveries: CONFIG.level2Deliveries,
        time: CONFIG.level2Time,
        nodes: {
            WEST: { x: 70, y: 180, name: "West Terminal", station: true },
            J1: { x: 340, y: 180, name: "Junction J1", junction: true },
            EAST: { x: 1120, y: 180, name: "East Terminal", station: true },
            NORTH_WEST: { x: 340, y: 65, name: "North West Station", station: true },
            J2: { x: 700, y: 180, name: "Junction J2", junction: true },
            NORTH_EAST: { x: 700, y: 65, name: "North East Station", station: true },
            SOUTH_WEST: { x: 70, y: 480, name: "South West Depot", station: true },
            J3: { x: 340, y: 480, name: "Junction J3", junction: true },
            J4: { x: 850, y: 480, name: "Junction J4", junction: true },
            SOUTH_EAST: { x: 1120, y: 480, name: "South East Harbor", station: true },
            CENTRAL: { x: 700, y: 330, name: "Central Station", station: true },
            SOUTH: { x: 700, y: 590, name: "South Station", station: true }
        },
        edges: [
            ["WEST", "J1"], ["J1", "EAST"], ["NORTH_WEST", "J1"],
            ["J1", "J3"], ["J1", "J2"], ["J2", "EAST"],
            ["NORTH_EAST", "J2"], ["J2", "CENTRAL"],
            ["SOUTH_WEST", "J3"], ["J3", "J4"],
            ["J4", "SOUTH_EAST"], ["J4", "SOUTH"],
            ["CENTRAL", "J4"], ["J3", "SOUTH"]
        ],
        junctionIds: ["J1", "J2", "J3", "J4"],
        starts: ["WEST", "SOUTH_WEST", "NORTH_WEST", "SOUTH"]
    }
};

let game;
let nodes = {};
let edges = [];
let junctions = {};
let trains = [];

let lastFrameTime = 0;
let animationId = null;
let loopStarted = false;
let levelOneUnlocked = false;
let lastTimerWarning = "";

/* =========================================
   PHASE 19 - AUDIO ENGINE
========================================= */

const audioSettings = {
    muted: false,
    volume: 0.35
};

let audioContext = null;
let masterGain = null;
let trainOscillator = null;
let trainGain = null;
let trainSoundActive = false;
let audioUnlocked = false;

function ensureAudio() {
    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
        setText("audioStatus", "Audio is not supported by this browser");
        return false;
    }

    if (!audioContext) {
        audioContext = new AudioContextClass();
        masterGain = audioContext.createGain();
        masterGain.gain.value =
            audioSettings.muted ? 0 : audioSettings.volume;
        masterGain.connect(audioContext.destination);
    }

    if (audioContext.state === "suspended") {
        audioContext.resume();
    }

    audioUnlocked = true;

    setText(
        "audioStatus",
        audioSettings.muted ? "Audio muted" : "Sound effects enabled"
    );

    return true;
}

function playTone(
    frequency,
    duration,
    type = "sine",
    peak = 0.18,
    endFrequency = null
) {
    if (audioSettings.muted || !ensureAudio()) return;

    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(
        Math.max(1, frequency),
        now
    );

    if (endFrequency) {
        oscillator.frequency.exponentialRampToValueAtTime(
            Math.max(1, endFrequency),
            now + duration
        );
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(
        Math.max(0.001, peak),
        now + 0.015
    );
    gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + duration
    );

    oscillator.connect(gain);
    gain.connect(masterGain);

    oscillator.start(now);
    oscillator.stop(now + duration + 0.03);
}

function playSound(kind) {
    if (audioSettings.muted) return;

    switch (kind) {
        case "signal":
            playTone(620, 0.09, "square", 0.07);
            playTone(820, 0.11, "sine", 0.06);
            break;

        case "delivery":
            playTone(523, 0.13, "sine", 0.12);
            window.setTimeout(
                () => playTone(659, 0.15, "sine", 0.12),
                100
            );
            window.setTimeout(
                () => playTone(784, 0.2, "sine", 0.13),
                210
            );
            break;

        case "collision":
            playTone(180, 0.42, "sawtooth", 0.16, 65);
            break;

        case "warning":
            playTone(880, 0.12, "square", 0.08);
            break;

        case "victory":
            playTone(523, 0.16, "triangle", 0.12);
            window.setTimeout(
                () => playTone(659, 0.16, "triangle", 0.12),
                150
            );
            window.setTimeout(
                () => playTone(784, 0.24, "triangle", 0.13),
                300
            );
            break;

        case "failure":
            playTone(330, 0.22, "triangle", 0.12, 220);
            window.setTimeout(
                () => playTone(220, 0.35, "triangle", 0.1, 110),
                190
            );
            break;
    }
}

/* Continuous low-volume train movement ambience */

function updateTrainAudio() {
    const shouldPlay =
        !audioSettings.muted &&
        !game.paused &&
        !isTerminalState() &&
        trains.some(train =>
            train.moving && !train.delivered && !train.collision
        );

    if (!shouldPlay) {
        stopTrainAudio();
        return;
    }

    if (!ensureAudio() || trainSoundActive) return;

    const now = audioContext.currentTime;

    trainOscillator = audioContext.createOscillator();
    trainGain = audioContext.createGain();

    trainOscillator.type = "triangle";
    trainOscillator.frequency.value = 72;

    trainGain.gain.setValueAtTime(0.0001, now);
    trainGain.gain.linearRampToValueAtTime(0.025, now + 0.25);

    trainOscillator.connect(trainGain);
    trainGain.connect(masterGain);

    trainOscillator.start();
    trainSoundActive = true;
}

function stopTrainAudio() {
    if (!trainSoundActive || !trainOscillator) return;

    try {
        const now = audioContext.currentTime;

        trainGain.gain.cancelScheduledValues(now);
        trainGain.gain.setTargetAtTime(0.0001, now, 0.04);
        trainOscillator.stop(now + 0.2);
    } catch (_) {
        // Audio node may already have stopped.
    }

    trainOscillator = null;
    trainGain = null;
    trainSoundActive = false;
}

function applyAudioSettings() {
    if (masterGain && audioContext) {
        masterGain.gain.setTargetAtTime(
            audioSettings.muted ? 0 : audioSettings.volume,
            audioContext.currentTime,
            0.04
        );
    }

    const muteButton = document.getElementById("muteButton");

    muteButton.textContent = audioSettings.muted
        ? "Unmute Audio"
        : "Mute Audio";

    muteButton.classList.toggle("muted", audioSettings.muted);
    muteButton.setAttribute(
        "aria-pressed",
        String(audioSettings.muted)
    );

    setText(
        "audioStatus",
        audioSettings.muted ? "Audio muted" : "Sound effects enabled"
    );

    if (audioSettings.muted) {
        stopTrainAudio();
    } else {
        updateTrainAudio();
    }
}

/* =========================================
   PHASE 20 - OPTIMIZED VISUAL EFFECTS
========================================= */

let visualEffects = [];
let signalPulse = 0;
let lastDelayedWarningAt = -10;

function addEffect(
    x,
    y,
    color,
    count = 12,
    type = "spark"
) {
    for (let i = 0; i < count; i++) {
        // Prevent unlimited particle growth.
        if (visualEffects.length >= CONFIG.maxVisualEffects) {
            break;
        }

        const angle = Math.random() * Math.PI * 2;
        const speed = 25 + Math.random() * 85;

        visualEffects.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.45 + Math.random() * 0.55,
            maxLife: 1,
            color,
            size: 2 + Math.random() * 3,
            type
        });
    }
}

function updateVisualEffects(deltaTime) {
    signalPulse += deltaTime * 3;

    // Compact the existing array in place.
    // This avoids allocating a new array every animation frame.
    let writeIndex = 0;

    for (
        let readIndex = 0;
        readIndex < visualEffects.length;
        readIndex++
    ) {
        const effect = visualEffects[readIndex];

        effect.x += effect.vx * deltaTime;
        effect.y += effect.vy * deltaTime;

        effect.vx *= 0.97;
        effect.vy *= 0.97;

        effect.life -= deltaTime;

        if (effect.life > 0) {
            visualEffects[writeIndex] = effect;
            writeIndex++;
        }
    }

    visualEffects.length = writeIndex;
}

function drawVisualEffects() {
    visualEffects.forEach(effect => {
        const alpha = Math.max(
            0,
            Math.min(1, effect.life / effect.maxLife)
        );

        ctx.globalAlpha = alpha;
        ctx.fillStyle = effect.color;

        if (effect.type === "ring") {
            ctx.strokeStyle = effect.color;
            ctx.lineWidth = 3;

            ctx.beginPath();
            ctx.arc(
                effect.x,
                effect.y,
                8 + (1 - alpha) * 30,
                0,
                Math.PI * 2
            );
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.arc(
                effect.x,
                effect.y,
                effect.size * alpha,
                0,
                Math.PI * 2
            );
            ctx.fill();
        }
    });

    ctx.globalAlpha = 1;
}

/* =========================================
   PHASE 16 - SCORE SYSTEM
========================================= */

let scoreLedger = {
    level1: 0,
    level2: 0
};

function getLevelScore(level = game.level) {
    return scoreLedger[`level${level}`] || 0;
}

function getTotalScore() {
    return scoreLedger.level1 + scoreLedger.level2;
}

function syncCurrentLevelScore() {
    if (game) {
        scoreLedger[`level${game.level}`] = game.score;
    }
}

function addScore(points, category) {
    const safePoints = Math.trunc(points);

    game.score = Math.max(0, game.score + safePoints);

    game.scoreBreakdown[category] += Math.max(0, safePoints);

    if (category === "delayPenalties") {
        game.scoreBreakdown.delayPenalties +=
            Math.max(0, -safePoints);
    }

    syncCurrentLevelScore();
}

function getPerformanceRating() {
    const maximumPossible =
        currentSettings().requiredDeliveries * 150 + 200;

    const percentage = maximumPossible > 0
        ? (game.score / maximumPossible) * 100
        : 0;

    if (
        game.levelComplete &&
        percentage >= 90 &&
        game.collisionEvents === 0
    ) {
        return "EXCELLENT";
    }

    if (percentage >= 75) return "GOOD";
    if (percentage >= 50) return "AVERAGE";

    return "NEEDS IMPROVEMENT";
}

/* =========================================
   GAME STATE
========================================= */

function createGameState(level) {
    const settings = LEVELS[level];

    return {
        level,

        elapsedTime: 0,
        countdown: settings.time,
        spawnTimer: 0,
        nextTrainId: 1,

        delivered: 0,
        delayedCount: 0,
        collisionEvents: 0,
        safeDeliveries: 0,

        score: 0,

        scoreBreakdown: {
            deliveryPoints: 0,
            onTimeBonuses: 0,
            delayPenalties: 0,
            collisionFreeBonus: 0
        },

        collisionFreeBonusAwarded: false,
        selectedTrainId: null,

        paused: false,
        gameOver: false,
        levelComplete: false,

        terminalState: "playing",
        terminalReason: "",
        finishedAt: null,

        message: "Select a train and assign its destination.",

        geometryTimer: CONFIG.geometryChangeInterval,
        alternateGeometry: false,

        warningLevel: "",
        lastSpawnElapsed: 0
    };
}

function currentSettings() {
    return LEVELS[game.level];
}

function isTerminalState() {
    return game.terminalState === "victory" ||
        game.terminalState === "failure" ||
        game.gameOver ||
        game.levelComplete;
}

function setGameplayControlsDisabled(disabled) {
    document.querySelectorAll("[data-signal], [data-route]")
        .forEach(button => {
            button.disabled = disabled;
        });

    const pauseButton = document.getElementById("pauseButton");

    if (pauseButton) {
        pauseButton.disabled = disabled;
    }

    const retryButton = document.getElementById("retryButton");

    if (retryButton) {
        retryButton.disabled = false;
    }
}

function getTrafficSettings() {
    if (game.level === 1) {
        return {
            maxTrains: CONFIG.level1MaxTrains,
            spawnInterval: CONFIG.level1SpawnInterval
        };
    }

    const elapsed = currentSettings().time - game.countdown;

    if (elapsed < 90) {
        return { maxTrains: 4, spawnInterval: 15 };
    }

    if (elapsed < 180) {
        return { maxTrains: 5, spawnInterval: 12 };
    }

    return { maxTrains: 6, spawnInterval: 9 };
}

/* =========================================
   NETWORK CREATION
========================================= */

function createNetwork(level) {
    const settings = LEVELS[level];

    nodes = settings.nodes;
    edges = settings.edges.map(edge => [...edge]);

    if (level === 2) {
        applyShiftingGeometry();
    }

    junctions = {};

    settings.junctionIds.forEach(id => {
        junctions[id] = {
            id,
            signalState: "GREEN",
            selectedRoute: "HORIZONTAL",
            reservedBy: null,
            occupiedBy: null,
            pendingRed: false
        };
    });
}

function applyShiftingGeometry() {
    if (game.alternateGeometry) {
        edges.push(["J2", "J4"]);
    } else {
        edges.push(["J2", "SOUTH"]);
    }
}

function getNeighbors(nodeId) {
    const result = [];

    edges.forEach(([a, b]) => {
        if (a === nodeId) result.push(b);
        if (b === nodeId) result.push(a);
    });

    return result;
}

function findPath(start, destination) {
    if (!nodes[start] || !nodes[destination]) return null;

    const queue = [[start]];
    const visited = new Set([start]);

    while (queue.length > 0) {
        const path = queue.shift();
        const current = path[path.length - 1];

        if (current === destination) {
            return path;
        }

        for (const neighbor of getNeighbors(current)) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push([...path, neighbor]);
            }
        }
    }

    return null;
}

function edgeExists(a, b) {
    return edges.some(([first, second]) =>
        (first === a && second === b) ||
        (first === b && second === a)
    );
}
/* =========================================
   TRAIN CREATION
========================================= */

function createTrain(start, typeIndex) {
    const type = TRAIN_TYPES[typeIndex % TRAIN_TYPES.length];
    const node = nodes[start];

    return {
        id: game.nextTrainId++,
        type: type.name,
        color: type.color,
        speed: type.speed,

        x: node.x,
        y: node.y,

        start,
        destination: null,

        path: [],
        pathIndex: 0,

        moving: false,
        delivered: false,
        collision: false,

        waiting: true,
        waitingAtSignal: false,

        angle: 0,

        scheduledArrival: 0,
        actualArrival: 0,

        delaySeconds: 0,
        delayCounted: false,

        waitTime: 0,
        reservedJunction: null
    };
}

function createInitialTrains() {
    trains = [];

    const starts = game.level === 1
        ? ["WEST", "LOWER_WEST"]
        : ["WEST", "SOUTH_WEST", "NORTH_WEST", "SOUTH"];

    starts.forEach((start, index) => {
        trains.push(createTrain(start, index));
    });
}

function getActiveTrainCount() {
    return trains.filter(train =>
        !train.delivered && !train.collision
    ).length;
}

/* =========================================
   DESTINATION ASSIGNMENT
========================================= */

function assignDestination(train, destination) {
    if (!train || !train.waiting || train.moving) {
        game.message =
            "Select a train that is waiting at its station.";
        return;
    }

    if (!nodes[destination] || !nodes[destination].station) {
        return;
    }

    if (destination === train.start) {
        game.message = "Choose a different destination station.";
        return;
    }

    const path = findPath(train.start, destination);

    if (!path || path.length < 2) {
        game.message =
            "No valid route is available for that destination.";
        return;
    }

    train.destination = destination;
    train.path = path;
    train.pathIndex = 0;
    train.waiting = false;
    train.moving = true;

    const distance = calculatePathDistance(path);

    train.scheduledArrival =
        game.elapsedTime + distance / train.speed + 12;

    train.delaySeconds = 0;
    train.delayCounted = false;

    game.message =
        `Train ${train.id}: ${nodes[train.start].name} → ${nodes[destination].name}`;

    updateHUD();
}

function calculatePathDistance(path) {
    let distance = 0;

    for (let i = 0; i < path.length - 1; i++) {
        const a = nodes[path[i]];
        const b = nodes[path[i + 1]];

        distance += Math.hypot(
            b.x - a.x,
            b.y - a.y
        );
    }

    return distance;
}

/* =========================================
   JUNCTION AND SIGNAL MANAGEMENT
========================================= */

function getSegmentDirection(a, b) {
    const first = nodes[a];
    const second = nodes[b];

    if (Math.abs(first.y - second.y) < 1) {
        return "HORIZONTAL";
    }

    if (Math.abs(first.x - second.x) < 1) {
        return "VERTICAL";
    }

    return "DIAGONAL";
}

function isJunctionSafe(junctionId, trainId) {
    const junction = junctions[junctionId];

    if (!junction) return true;
    if (junction.signalState === "RED") return false;

    if (
        junction.reservedBy !== null &&
        junction.reservedBy !== trainId
    ) {
        return false;
    }

    if (
        junction.occupiedBy !== null &&
        junction.occupiedBy !== trainId
    ) {
        return false;
    }

    return true;
}

function canEnterNextNode(train, nextNodeId) {
    if (!nodes[nextNodeId].junction) return true;

    const junction = junctions[nextNodeId];

    if (!junction || !isJunctionSafe(nextNodeId, train.id)) {
        return false;
    }

    const direction = getSegmentDirection(
        train.path[train.pathIndex],
        nextNodeId
    );

    if (
        direction !== "DIAGONAL" &&
        junction.selectedRoute !== direction
    ) {
        return false;
    }

    return true;
}

function reserveJunction(train, junctionId) {
    const junction = junctions[junctionId];

    if (!junction) return;

    junction.reservedBy = train.id;
    junction.occupiedBy = train.id;
    train.reservedJunction = junctionId;
}

function releaseJunction(train) {
    if (!train.reservedJunction) return;

    const junction = junctions[train.reservedJunction];

    if (junction) {
        if (junction.reservedBy === train.id) {
            junction.reservedBy = null;
        }

        if (junction.occupiedBy === train.id) {
            junction.occupiedBy = null;
        }

        if (junction.pendingRed) {
            junction.signalState = "RED";
            junction.pendingRed = false;
        }
    }

    train.reservedJunction = null;
}

function cycleSignal(junctionId) {
    if (game.paused || game.gameOver || game.levelComplete) {
        return;
    }

    const junction = junctions[junctionId];

    if (!junction) return;

    const currentIndex =
        SIGNAL_STATES.indexOf(junction.signalState);

    const nextState =
        SIGNAL_STATES[
            (currentIndex + 1) % SIGNAL_STATES.length
        ];

    if (
        nextState === "RED" &&
        (
            junction.reservedBy !== null ||
            junction.occupiedBy !== null
        )
    ) {
        junction.pendingRed = true;
        playSound("signal");

        game.message =
            `${junctionId}: Red will activate after the train clears.`;

        updateHUD();
        return;
    }

    junction.signalState = nextState;
    playSound("signal");

    const signalButton = document.querySelector(
        `[data-signal="${junctionId}"]`
    );

    if (signalButton) {
        signalButton.classList.remove("signal-flash");
        void signalButton.offsetWidth;
        signalButton.classList.add("signal-flash");
    }

    game.message =
        `${junctionId} signal changed to ${nextState}.`;

    updateHUD();
}

function changeJunctionRoute(junctionId) {
    if (game.paused || game.gameOver || game.levelComplete) {
        return;
    }

    const junction = junctions[junctionId];

    if (!junction) return;

    if (
        junction.reservedBy !== null ||
        junction.occupiedBy !== null
    ) {
        game.message =
            `${junctionId} is occupied. Wait until the train clears it.`;

        updateHUD();
        return;
    }

    junction.selectedRoute =
        junction.selectedRoute === "HORIZONTAL"
            ? "VERTICAL"
            : "HORIZONTAL";

    game.message =
        `${junctionId} route changed to ${junction.selectedRoute}.`;

    updateHUD();
}

/* =========================================
   TRAIN SPACING AND MOVEMENT
========================================= */

function hasTrainAhead(train, nextNode) {
    return trains.some(other => {
        if (
            other.id === train.id ||
            other.delivered ||
            other.collision ||
            !other.moving
        ) {
            return false;
        }

        const dx = other.x - train.x;
        const dy = other.y - train.y;

        const horizontal =
            Math.abs(train.y - other.y) < 5 &&
            Math.abs(dy) < 5 &&
            Math.sign(dx) === Math.sign(nextNode.x - train.x);

        const vertical =
            Math.abs(train.x - other.x) < 5 &&
            Math.abs(dx) < 5 &&
            Math.sign(dy) === Math.sign(nextNode.y - train.y);

        return (
            (horizontal || vertical) &&
            Math.hypot(dx, dy) < CONFIG.trainSpacing
        );
    });
}

function moveTrain(train, deltaTime) {
    if (
        !train.moving ||
        train.delivered ||
        train.collision ||
        game.gameOver ||
        game.levelComplete
    ) {
        return;
    }

    const nextNodeId = train.path[train.pathIndex + 1];

    if (!nextNodeId || !nodes[nextNodeId]) return;

    if (!edgeExists(train.path[train.pathIndex], nextNodeId)) {
        train.moving = false;
        train.waiting = true;
        train.path = [];
        train.destination = null;
        releaseJunction(train);

        game.message =
            `Train ${train.id}: Route unavailable. Assign a new destination.`;
        return;
    }

    const target = nodes[nextNodeId];

    const dx = target.x - train.x;
    const dy = target.y - train.y;
    const distance = Math.hypot(dx, dy);

    train.angle = Math.atan2(dy, dx);

    const isJunction = !!target.junction;

    if (isJunction && distance <= 75) {
        if (!isJunctionSafe(nextNodeId, train.id)) {
            train.waitingAtSignal = true;
            train.waitTime += deltaTime;
            return;
        }

        if (!canEnterNextNode(train, nextNodeId)) {
            train.waitingAtSignal = true;
            train.waitTime += deltaTime;
            return;
        }

        if (train.reservedJunction !== nextNodeId) {
            reserveJunction(train, nextNodeId);
        }
    }

    if (hasTrainAhead(train, target)) {
        train.waitTime += deltaTime;
        return;
    }

    train.waitingAtSignal = false;

    // Movement particles are emitted at a limited interval.
    train.effectTimer = (train.effectTimer || 0) + deltaTime;

    if (train.effectTimer >= 0.16) {
        train.effectTimer = 0;

        addEffect(
            train.x - Math.cos(train.angle) * 25,
            train.y - Math.sin(train.angle) * 25,
            "#d8e0e8",
            1,
            "spark"
        );
    }

    const junction = train.reservedJunction
        ? junctions[train.reservedJunction]
        : null;

    let speed = train.speed;

    if (junction && junction.signalState === "YELLOW") {
        speed *= 0.5;
    }

    const movement = Math.min(speed * deltaTime, distance);

    if (distance > 0) {
        train.x += (dx / distance) * movement;
        train.y += (dy / distance) * movement;
    }

    if (distance <= movement + 0.5) {
        train.x = target.x;
        train.y = target.y;

        if (isJunction) {
            reserveJunction(train, nextNodeId);
        }

        if (
            train.reservedJunction &&
            train.reservedJunction !== nextNodeId
        ) {
            releaseJunction(train);
        }

        train.pathIndex++;

        if (train.pathIndex >= train.path.length - 1) {
            deliverTrain(train);
        }
    }
}

/* =========================================
   DELIVERY AND SCORING
========================================= */

function deliverTrain(train) {
    train.moving = false;
    train.delivered = true;
    train.actualArrival = game.elapsedTime;

    releaseJunction(train);

    const lateBy = Math.max(
        0,
        train.actualArrival - train.scheduledArrival
    );

    train.delaySeconds = lateBy;

    // Delivery visual and sound effects.
    addEffect(train.x, train.y, "#75e6a2", 24, "spark");
    addEffect(train.x, train.y, "#fff2a8", 1, "ring");
    playSound("delivery");

    game.delivered++;
    game.safeDeliveries++;

    const deliveryPoints = 100;
    addScore(deliveryPoints, "deliveryPoints");

    let rewardMessage = `+${deliveryPoints} delivery`;

    if (lateBy <= 0.01) {
        const onTimeBonus = 50;
        addScore(onTimeBonus, "onTimeBonuses");

        rewardMessage += `, +${onTimeBonus} on-time bonus`;
    } else {
        const delayPenalty = Math.min(
            75,
            Math.floor(lateBy / 5) * 5
        );

        if (delayPenalty > 0) {
            game.score = Math.max(0, game.score - delayPenalty);
            game.scoreBreakdown.delayPenalties += delayPenalty;
            syncCurrentLevelScore();

            rewardMessage += `, -${delayPenalty} delay penalty`;
        } else {
            rewardMessage += `, ${Math.ceil(lateBy)}s late (no penalty yet)`;
        }
    }

    if (lateBy > 0 && !train.delayCounted) {
        game.delayedCount++;
        train.delayCounted = true;
    }

    game.message =
        `Train ${train.id} delivered! ${rewardMessage}.`;

    if (game.delivered >= currentSettings().requiredDeliveries) {
        completeLevel();
    }

    updateHUD();
}

function updateTrainDelays() {
    trains.forEach(train => {
        if (
            train.delivered ||
            !train.destination ||
            !train.moving
        ) {
            return;
        }

        train.delaySeconds = Math.max(
            0,
            game.elapsedTime - train.scheduledArrival
        );

        if (
            train.delaySeconds > 0 &&
            !train.delayCounted
        ) {
            game.delayedCount++;
            train.delayCounted = true;
        }

        // Periodic sound warning for a significantly delayed train.
        if (
            train.delaySeconds > 15 &&
            game.elapsedTime - lastDelayedWarningAt > 10
        ) {
            lastDelayedWarningAt = game.elapsedTime;

            game.message =
                `Warning: Train ${train.id} is delayed by ${Math.floor(train.delaySeconds)} seconds.`;

            playSound("warning");
        }
    });
}

/* =========================================
   SPAWNING AND INCREASING TRAFFIC
========================================= */

function spawnTrain() {
    const traffic = getTrafficSettings();

    if (getActiveTrainCount() >= traffic.maxTrains) return;

    const startStations = currentSettings().starts.filter(id =>
        !trains.some(train =>
            !train.delivered &&
            !train.collision &&
            train.start === id &&
            train.waiting
        )
    );

    if (startStations.length === 0) return;

    const start =
        startStations[Math.floor(Math.random() * startStations.length)];

    const train = createTrain(
        start,
        Math.floor(Math.random() * TRAIN_TYPES.length)
    );

    trains.push(train);

    game.message =
        `New ${train.type} train ${train.id} is waiting at ${nodes[start].name}.`;

    updateHUD();
}

/* =========================================
   SHIFTING LEVEL 2 TRACK GEOMETRY
========================================= */

function updateShiftingGeometry(deltaTime) {
    if (game.level !== 2) return;

    game.geometryTimer -= deltaTime;

    if (game.geometryTimer > 0) return;

    const junction = junctions.J2;

    const junctionBusy = junction && (
        junction.reservedBy !== null ||
        junction.occupiedBy !== null
    );

    const nearbyTrain = trains.some(train =>
        !train.delivered &&
        !train.collision &&
        Math.hypot(
            train.x - nodes.J2.x,
            train.y - nodes.J2.y
        ) < 100
    );

    if (junctionBusy || nearbyTrain) {
        game.geometryTimer = 3;

        game.message =
            "Track change postponed: waiting for J2 to clear.";

        return;
    }

    game.alternateGeometry = !game.alternateGeometry;

    edges = LEVELS[2].edges.map(edge => [...edge]);
    applyShiftingGeometry();

    game.geometryTimer = CONFIG.geometryChangeInterval;

    game.message = game.alternateGeometry
        ? "Track layout shifted: alternate connection activated."
        : "Track layout shifted: standard connection restored.";

    updateHUD();
}
/* =========================================
   COUNTDOWN CHALLENGE AND WARNINGS
========================================= */

function updateCountdown(deltaTime) {
    if (
        game.level !== 2 ||
        game.paused ||
        game.gameOver ||
        game.levelComplete
    ) {
        return;
    }

    game.countdown = Math.max(0, game.countdown - deltaTime);

    const remaining = game.countdown;

    let warning = "";

    if (remaining <= 10) {
        warning = "10";
    } else if (remaining <= 30) {
        warning = "30";
    } else if (remaining <= 60) {
        warning = "60";
    } else if (remaining <= 120) {
        warning = "120";
    }

    if (warning && warning !== game.warningLevel) {
        game.warningLevel = warning;
        playSound("warning");

        if (warning === "120") {
            game.message =
                "2 minutes remaining! Prioritize your routes.";
        } else if (warning === "60") {
            game.message =
                "1 minute remaining! Complete outstanding deliveries.";
        } else if (warning === "30") {
            game.message =
                "30 seconds remaining! Check waiting trains and signals.";
        } else if (warning === "10") {
            game.message =
                "Final 10 seconds! Complete the remaining deliveries.";
        }
    }

    if (remaining <= 0) {
        failLevel();
    }
}

function failLevel() {
    if (isTerminalState()) return;

    if (game.delivered >= currentSettings().requiredDeliveries) {
        completeLevel();
        return;
    }

    game.countdown = 0;

    const message =
        `Time expired. You delivered ${game.delivered} of ` +
        `${currentSettings().requiredDeliveries} required trains.`;

    finishGame("failure", "TIME CHALLENGE FAILED", message);
}

/* =========================================
   COLLISION DETECTION
========================================= */

function getTrainBounds(train) {
    const horizontal =
        Math.abs(Math.sin(train.angle)) < 0.01;

    const width = horizontal
        ? CONFIG.trainLength
        : CONFIG.trainWidth;

    const height = horizontal
        ? CONFIG.trainWidth
        : CONFIG.trainLength;

    return {
        left: train.x - width / 2,
        right: train.x + width / 2,
        top: train.y - height / 2,
        bottom: train.y + height / 2
    };
}

function boxesOverlap(a, b) {
    return (
        a.left < b.right &&
        a.right > b.left &&
        a.top < b.bottom &&
        a.bottom > b.top
    );
}

function checkActualCollisions() {
    const activeTrains = trains.filter(train =>
        !train.delivered && !train.collision
    );

    for (let i = 0; i < activeTrains.length; i++) {
        for (let j = i + 1; j < activeTrains.length; j++) {
            const first = activeTrains[i];
            const second = activeTrains[j];

            if (
                boxesOverlap(
                    getTrainBounds(first),
                    getTrainBounds(second)
                )
            ) {
                triggerGameOver(
                    `Collision detected between Train ${first.id} and Train ${second.id}.`
                );

                return;
            }
        }
    }
}

function triggerGameOver(message) {
    if (isTerminalState()) return;

    game.collisionEvents++;

    const firstTrain = trains.find(train =>
        !train.delivered && !train.collision
    );

    if (firstTrain) {
        addEffect(
            firstTrain.x,
            firstTrain.y,
            "#ff5b5b",
            34,
            "spark"
        );
    }

    playSound("collision");

    finishGame("failure", "GAME OVER", message);
}

/* =========================================
   LEVEL COMPLETION
========================================= */

function completeLevel() {
    if (isTerminalState()) return;

    const required = currentSettings().requiredDeliveries;

    if (game.delivered < required) return;

    if (game.level === 2 && game.countdown <= 0) {
        failLevel();
        return;
    }

    if (
        game.collisionEvents === 0 &&
        !game.collisionFreeBonusAwarded
    ) {
        game.collisionFreeBonusAwarded = true;
        addScore(200, "collisionFreeBonus");
    }

    const message = game.level === 1
        ? "All Level 1 delivery objectives completed. Level 2 is now unlocked."
        : "All Level 2 objectives completed before the countdown expired. You finished the game!";

    finishGame(
        "victory",
        `LEVEL ${game.level} COMPLETE!`,
        message
    );
}

/* =========================================
   CENTRAL TERMINAL-STATE HANDLER
========================================= */

function finishGame(outcome, title, message) {
    if (isTerminalState()) return;

    game.terminalState = outcome;
    game.terminalReason = message;
    game.finishedAt = game.elapsedTime;
    game.gameOver = outcome === "failure";
    game.levelComplete = outcome === "victory";
    game.paused = false;
    game.message = message;

    // Freeze trains and release junction reservations.
    trains.forEach(train => {
        train.moving = false;
        train.waitingAtSignal = false;
        releaseJunction(train);
    });

    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;
        junction.pendingRed = false;
    });

    syncCurrentLevelScore();
    setGameplayControlsDisabled(true);

    document.getElementById("pauseButton").textContent = "Pause";
    document.body.classList.remove("game-paused");

    stopTrainAudio();
    playSound(outcome === "victory" ? "victory" : "failure");

    showResultScreen(title, message, outcome === "victory");

    updateHUD();
    draw();
}

function showResultScreen(title, message, victory) {
    const overlay = document.getElementById("resultOverlay");
    const card = overlay.querySelector(".result-card");

    overlay.classList.remove("result-victory", "result-failure");
    overlay.classList.add(
        victory ? "result-victory" : "result-failure"
    );

    card.classList.remove(
        "result-victory-card",
        "result-failure-card"
    );

    card.classList.add(
        victory ? "result-victory-card" : "result-failure-card"
    );

    document.getElementById("resultTitle").textContent = title;
    document.getElementById("resultMessage").textContent = message;

    setText("finalOutcome", victory ? "VICTORY" : "GAME OVER");
    setText("finalScore", game.score);
    setText("finalTotalScore", getTotalScore());
    setText("finalDeliveryPoints", game.scoreBreakdown.deliveryPoints);
    setText("finalOnTimeBonus", game.scoreBreakdown.onTimeBonuses);
    setText("finalDelayPenalty", game.scoreBreakdown.delayPenalties);
    setText("finalCollisionBonus", game.scoreBreakdown.collisionFreeBonus);
    setText("finalRating", getPerformanceRating());
    setText("finalDeliveries", game.delivered);
    setText("finalRequired", currentSettings().requiredDeliveries);
    setText("finalDelayed", game.delayedCount);
    setText("finalCollisions", game.collisionEvents);
    setText("finalTime", formatTime(game.countdown));
    setText(
        "finalElapsed",
        formatTime(game.finishedAt ?? game.elapsedTime)
    );
    setText("finalActive", getActiveTrainCount());

    const nextButton = document.getElementById("nextLevelButton");

    if (victory && game.level === 1) {
        levelOneUnlocked = true;
        nextButton.textContent = "Proceed to Level 2";
        nextButton.disabled = false;
        nextButton.style.display = "inline-block";
    } else if (victory && game.level === 2) {
        nextButton.textContent = "All Levels Completed";
        nextButton.disabled = true;
        nextButton.style.display = "inline-block";
    } else {
        nextButton.disabled = true;
        nextButton.style.display = "none";
    }

    overlay.classList.remove("hidden");
}

/* =========================================
   START AND RETRY LEVELS
========================================= */

function startLevel(level) {
    if (!LEVELS[level]) return;
    if (level === 2 && !levelOneUnlocked) return;

    // Starting Level 1 clears both scores.
    // Restarting Level 2 preserves the completed Level 1 score.
    if (level === 1) {
        scoreLedger.level1 = 0;
        scoreLedger.level2 = 0;
    } else {
        scoreLedger.level2 = 0;
    }

    game = createGameState(level);

    visualEffects = [];
    lastDelayedWarningAt = -10;

    stopTrainAudio();
    syncCurrentLevelScore();

    lastFrameTime = 0;

    createNetwork(level);
    createInitialTrains();

    lastTimerWarning = "";

    document.body.classList.toggle("level-two", level === 2);

    document.getElementById("resultOverlay").classList.add("hidden");

    document.getElementById("resultOverlay").classList.remove(
        "result-victory",
        "result-failure"
    );

    document.getElementById("timerWarning").classList.add("hidden");

    setGameplayControlsDisabled(false);

    document.getElementById("levelBadge").textContent =
        `LEVEL ${level}`;

    document.getElementById("objectiveTitle").textContent =
        `Level ${level} Objective`;

    document.getElementById("objectiveText").textContent =
        `Deliver ${currentSettings().requiredDeliveries} trains safely${
            level === 2 ? " before time runs out." : "."
        }`;

    document.getElementById("level1State").textContent =
        level === 1 ? "Currently Playing" : "Completed";

    document.getElementById("level2State").textContent =
        level === 2
            ? "Currently Playing"
            : levelOneUnlocked
                ? "Unlocked"
                : "Locked";

    document.getElementById("geometryInfo").textContent =
        level === 2
            ? "Dynamic track connections active"
            : "Standard railway layout";

    document.getElementById("geometryTimer").textContent =
        level === 2
            ? `Track change: ${CONFIG.geometryChangeInterval}s`
            : "Track change: Not active";

    document.getElementById("pauseButton").textContent = "Pause";

    document.body.classList.remove("game-paused");

    updateHUD();
    draw();
}

/* =========================================
   MAIN UPDATE
========================================= */

function update(deltaTime) {
    if (game.paused || isTerminalState()) {
        return;
    }

    game.elapsedTime += deltaTime;

    updateVisualEffects(deltaTime);
    updateCountdown(deltaTime);

    if (game.gameOver || game.levelComplete) return;

    const traffic = getTrafficSettings();

    game.spawnTimer += deltaTime;

    if (game.spawnTimer >= traffic.spawnInterval) {
        game.spawnTimer = 0;
        spawnTrain();
    }

    updateShiftingGeometry(deltaTime);

    for (const train of trains) {
        moveTrain(train, deltaTime);

        if (game.gameOver || game.levelComplete) {
            break;
        }
    }

    updateTrainDelays();
    checkActualCollisions();
    updateTrainAudio();

    trains = trains.filter(train =>
        !train.delivered ||
        game.elapsedTime - train.actualArrival < 2
    );

    updateHUD();
}

/* =========================================
   DRAW BACKGROUND
========================================= */

function drawBackground() {
    ctx.fillStyle = game.level === 1
        ? "#527c43"
        : "#435c55";

    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "rgba(255,255,255,0.035)";

    for (let x = 0; x < canvas.width; x += 45) {
        for (let y = 0; y < canvas.height; y += 45) {
            ctx.beginPath();
            ctx.arc(x + 10, y + 10, 2, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

/* =========================================
   DRAW TRACKS
========================================= */

function drawTrackSegment(a, b) {
    const first = nodes[a];
    const second = nodes[b];

    ctx.strokeStyle = "#343a40";
    ctx.lineWidth = 30;

    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(second.x, second.y);
    ctx.stroke();

    ctx.strokeStyle = "#aeb5b8";
    ctx.lineWidth = 18;

    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(second.x, second.y);
    ctx.stroke();

    ctx.strokeStyle = "#515b60";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(second.x, second.y);
    ctx.stroke();

    const distance = Math.hypot(
        second.x - first.x,
        second.y - first.y
    );

    const count = Math.floor(distance / 22);

    ctx.strokeStyle = "#674b32";
    ctx.lineWidth = 5;

    for (let i = 0; i <= count; i++) {
        const t = i / Math.max(1, count);

        const x = first.x + (second.x - first.x) * t;
        const y = first.y + (second.y - first.y) * t;

        ctx.beginPath();

        if (Math.abs(first.y - second.y) < 1) {
            ctx.moveTo(x, y - 12);
            ctx.lineTo(x, y + 12);
        } else {
            ctx.moveTo(x - 12, y);
            ctx.lineTo(x + 12, y);
        }

        ctx.stroke();
    }
}

function drawTracks() {
    edges.forEach(([a, b]) => {
        drawTrackSegment(a, b);
    });

    if (game.level === 2) {
        ctx.fillStyle = "rgba(255,255,255,0.14)";
        ctx.font = "bold 13px Arial";
        ctx.fillText("LEVEL 2 - ADVANCED NETWORK", 35, 30);
    }
}

/* =========================================
   DRAW STATIONS
========================================= */

function drawStations() {
    Object.entries(nodes).forEach(([id, node]) => {
        if (!node.station) return;

        ctx.fillStyle = "#172438";
        ctx.fillRect(node.x - 40, node.y - 48, 80, 24);

        ctx.fillStyle = "#ffffff";
        ctx.font = "11px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            node.name,
            node.x,
            node.y - 32
        );

        ctx.fillStyle = "#e8e8e8";

        ctx.beginPath();
        ctx.arc(node.x, node.y, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#333";
        ctx.lineWidth = 2;
        ctx.stroke();
    });

    ctx.textAlign = "left";
}

/* =========================================
   DRAW JUNCTIONS AND SIGNALS
========================================= */

function drawJunctions() {
    Object.values(junctions).forEach(junction => {
        const node = nodes[junction.id];

        ctx.fillStyle = "#f5c75e";

        ctx.beginPath();
        ctx.arc(node.x, node.y, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#382d17";
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = "#172438";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            junction.id,
            node.x,
            node.y + 4
        );

        const signalColor = {
            RED: "#ed4b4b",
            YELLOW: "#f5c75e",
            GREEN: "#4bd68a"
        }[junction.signalState];

        ctx.fillStyle = "#172438";
        ctx.fillRect(node.x + 20, node.y - 28, 17, 50);

        // Pulsing signal light.
        ctx.save();

        ctx.shadowColor = signalColor;
        ctx.shadowBlur = 7 + (Math.sin(signalPulse) + 1) * 4;

        ctx.fillStyle = signalColor;

        ctx.beginPath();
        ctx.arc(node.x + 28, node.y - 13, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        ctx.fillStyle = junction.reservedBy !== null
            ? "#ff7777"
            : "#ffffff";

        ctx.beginPath();
        ctx.arc(node.x + 28, node.y + 7, 5, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.textAlign = "left";
}
/* =========================================
   DRAW TRAINS AND SELECTED ROUTE
========================================= */

function drawTrain(train) {
    // Delayed train warning ring.
    if (train.moving && train.delaySeconds > 5) {
        const pulse =
            0.35 + (Math.sin(signalPulse * 2) + 1) * 0.12;

        ctx.strokeStyle = `rgba(255,125,75,${pulse})`;
        ctx.lineWidth = 3;

        ctx.beginPath();

        ctx.arc(
            train.x,
            train.y,
            24 + Math.sin(signalPulse * 2) * 2,
            0,
            Math.PI * 2
        );

        ctx.stroke();
    }

    ctx.save();

    ctx.translate(train.x, train.y);
    ctx.rotate(train.angle);

    // Train shadow.
    ctx.fillStyle = "rgba(0,0,0,0.3)";

    ctx.fillRect(
        -CONFIG.trainLength / 2 + 3,
        -CONFIG.trainWidth / 2 + 4,
        CONFIG.trainLength,
        CONFIG.trainWidth
    );

    // Train body.
    ctx.fillStyle = train.color;

    ctx.fillRect(
        -CONFIG.trainLength / 2,
        -CONFIG.trainWidth / 2,
        CONFIG.trainLength,
        CONFIG.trainWidth
    );

    ctx.strokeStyle = "#f5f5f5";
    ctx.lineWidth = 2;

    ctx.strokeRect(
        -CONFIG.trainLength / 2,
        -CONFIG.trainWidth / 2,
        CONFIG.trainLength,
        CONFIG.trainWidth
    );

    // Windows.
    ctx.fillStyle = "#d9f2ff";

    for (let i = -1; i <= 1; i++) {
        ctx.fillRect(i * 12 - 5, -7, 9, 14);
    }

    // Headlight.
    ctx.fillStyle = "#fff4a3";
    ctx.fillRect(CONFIG.trainLength / 2 - 5, -7, 5, 14);

    // Wheels.
    ctx.fillStyle = "#202020";

    ctx.beginPath();

    ctx.arc(-17, -13, 4, 0, Math.PI * 2);
    ctx.arc(17, -13, 4, 0, Math.PI * 2);
    ctx.arc(-17, 13, 4, 0, Math.PI * 2);
    ctx.arc(17, 13, 4, 0, Math.PI * 2);

    ctx.fill();

    ctx.restore();

    // Train ID.
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        `T${train.id}`,
        train.x,
        train.y - 23
    );

    // Selected train highlight.
    if (game.selectedTrainId === train.id) {
        ctx.strokeStyle = "#fff45c";
        ctx.lineWidth = 3;

        ctx.beginPath();
        ctx.arc(train.x, train.y, 34, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.textAlign = "left";
}

function drawRouteForSelectedTrain() {
    const train = trains.find(item =>
        item.id === game.selectedTrainId
    );

    if (!train || !train.path || train.path.length < 2) {
        return;
    }

    ctx.strokeStyle = "#fff45c";
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);

    ctx.beginPath();
    ctx.moveTo(train.x, train.y);

    for (
        let i = train.pathIndex + 1;
        i < train.path.length;
        i++
    ) {
        const node = nodes[train.path[i]];
        ctx.lineTo(node.x, node.y);
    }

    ctx.stroke();
    ctx.setLineDash([]);
}

function drawMessage() {
    ctx.fillStyle = "rgba(15, 25, 38, 0.85)";

    ctx.fillRect(
        12,
        canvas.height - 38,
        canvas.width - 24,
        27
    );

    ctx.fillStyle = "#ffffff";
    ctx.font = "13px Arial";

    ctx.fillText(
        game.message,
        22,
        canvas.height - 20
    );
}

function draw() {
    drawBackground();
    drawTracks();
    drawStations();
    drawJunctions();
    drawRouteForSelectedTrain();

    trains.forEach(drawTrain);

    // Particles and delivery effects.
    drawVisualEffects();

    drawMessage();
}

/* =========================================
   HUD AND TIMER DISPLAY
========================================= */

function formatTime(seconds) {
    const safeSeconds = Math.max(0, Math.ceil(seconds));

    const minutes = Math.floor(safeSeconds / 60);
    const remaining = safeSeconds % 60;

    return (
        String(minutes).padStart(2, "0") +
        ":" +
        String(remaining).padStart(2, "0")
    );
}

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function updateTimerWarning() {
    const warningElement =
        document.getElementById("timerWarning");

    const warningText =
        document.getElementById("timerWarningText");

    const timerCard =
        document.getElementById("timerCard");

    warningElement.classList.add("hidden");
    warningElement.classList.remove("critical");

    timerCard.classList.remove("warning", "critical");

    if (
        game.level !== 2 ||
        game.levelComplete ||
        game.gameOver
    ) {
        return;
    }

    if (game.countdown <= 30) {
        warningElement.classList.remove("hidden");
        warningElement.classList.add("critical");
        timerCard.classList.add("critical");

        warningText.textContent =
            `Critical! Only ${Math.ceil(game.countdown)} seconds remaining!`;
    } else if (game.countdown <= 60) {
        warningElement.classList.remove("hidden");
        timerCard.classList.add("warning");

        warningText.textContent =
            "1 minute remaining! Prioritize your deliveries!";
    } else if (game.countdown <= 120) {
        warningElement.classList.remove("hidden");
        timerCard.classList.add("warning");

        warningText.textContent =
            "2 minutes remaining! Check waiting trains and routes.";
    }
}

function updateHUD() {
    const settings = currentSettings();

    setText("scoreValue", game.score);

    setText(
        "scoreScopeValue",
        `Level ${game.level}: ${game.score}  |  Total: ${getTotalScore()}`
    );

    setText("timerValue", formatTime(game.countdown));
    setText("deliveredValue", game.delivered);
    setText("activeValue", getActiveTrainCount());
    setText("delayedValue", game.delayedCount);
    setText("collisionValue", game.collisionEvents);

    setText(
        "progressText",
        `${game.delivered} / ${settings.requiredDeliveries}`
    );

    const progress = Math.min(
        100,
        (game.delivered / settings.requiredDeliveries) * 100
    );

    document.getElementById("progressFill").style.width =
        `${progress}%`;

    const selectedTrain = trains.find(train =>
        train.id === game.selectedTrainId
    );

    if (selectedTrain) {
        setText(
            "selectedTrain",
            `Train ${selectedTrain.id} – ${selectedTrain.type}`
        );

        setText(
            "destinationInfo",
            `Destination: ${
                selectedTrain.destination
                    ? nodes[selectedTrain.destination].name
                    : "Not assigned"
            }`
        );

        setText(
            "scheduleInfo",
            selectedTrain.scheduledArrival
                ? `Scheduled elapsed time: ${formatTime(selectedTrain.scheduledArrival)}`
                : "Schedule: Waiting for destination"
        );

        setText(
            "delayInfo",
            `Delay: ${Math.floor(selectedTrain.delaySeconds)} seconds`
        );

        document.getElementById("delayInfo").classList.toggle(
            "delay-alert",
            selectedTrain.delaySeconds > 5 &&
            !selectedTrain.delivered
        );
    } else {
        setText("selectedTrain", "No train selected");
        setText("destinationInfo", "Destination: Not assigned");
        setText("scheduleInfo", "Schedule: --");
        setText("delayInfo", "Delay: 0 seconds");

        document.getElementById("delayInfo")
            .classList.remove("delay-alert");
    }

    setText("statusValue", getStatus());
    setText("eventValue", game.message);

    const statusElement =
        document.getElementById("statusValue");

    statusElement.className = "";

    if (game.gameOver) {
        statusElement.classList.add("status-danger");
    } else if (game.levelComplete) {
        statusElement.classList.add("status-finished");
    } else if (game.paused) {
        statusElement.classList.add("status-paused");
    } else {
        statusElement.classList.add("status-running");
    }

    Object.values(junctions).forEach(junction => {
        const signalButton = document.querySelector(
            `[data-signal="${junction.id}"]`
        );

        const routeButton = document.querySelector(
            `[data-route="${junction.id}"]`
        );

        if (signalButton) {
            signalButton.textContent = junction.signalState;

            signalButton.className =
                "signal-button " +
                `signal-${junction.signalState.toLowerCase()}`;
        }

        if (routeButton) {
            routeButton.textContent = junction.selectedRoute;
        }
    });

    setText(
        "geometryTimer",
        game.level === 2
            ? `Track change: ${Math.ceil(game.geometryTimer)}s`
            : "Track change: Not active"
    );

    updateTimerWarning();
    setGameplayControlsDisabled(isTerminalState());
}

function getStatus() {
    if (game.gameOver) return "GAME OVER";
    if (game.levelComplete) return "LEVEL COMPLETE";
    if (game.paused) return "PAUSED";

    return "RUNNING";
}

/* =========================================
   CANVAS INPUT
========================================= */

function getCanvasPosition(event) {
    const rect = canvas.getBoundingClientRect();

    return {
        x: (event.clientX - rect.left) *
            (canvas.width / rect.width),

        y: (event.clientY - rect.top) *
            (canvas.height / rect.height)
    };
}

function selectTrainAt(position) {
    return trains.find(train =>
        !train.delivered &&
        !train.collision &&
        Math.abs(train.x - position.x) < 35 &&
        Math.abs(train.y - position.y) < 30
    );
}

function selectStationAt(position) {
    return Object.entries(nodes).find(([id, node]) =>
        node.station &&
        Math.hypot(
            node.x - position.x,
            node.y - position.y
        ) < 30
    );
}

canvas.addEventListener("click", event => {
    if (
        game.paused ||
        game.gameOver ||
        game.levelComplete
    ) {
        return;
    }

    const position = getCanvasPosition(event);
    const clickedTrain = selectTrainAt(position);

    if (clickedTrain) {
        game.selectedTrainId = clickedTrain.id;

        game.message =
            `Train ${clickedTrain.id} selected. Choose a destination station.`;

        updateHUD();
        return;
    }

    const clickedStation = selectStationAt(position);

    if (clickedStation) {
        const selectedTrain = trains.find(train =>
            train.id === game.selectedTrainId
        );

        if (!selectedTrain) {
            game.message =
                "Select a train before choosing a destination.";
        } else {
            assignDestination(selectedTrain, clickedStation[0]);
        }

        updateHUD();
    }
});

/* =========================================
   BUTTON CONTROLS
========================================= */

document.querySelectorAll("[data-signal]").forEach(button => {
    button.addEventListener("click", () => {
        cycleSignal(button.dataset.signal);
    });
});

document.querySelectorAll("[data-route]").forEach(button => {
    button.addEventListener("click", () => {
        changeJunctionRoute(button.dataset.route);
    });
});

/* =========================================
   PHASE 18 - PAUSE AND RESTART
========================================= */

function togglePause() {
    if (isTerminalState()) return;

    game.paused = !game.paused;

    if (game.paused) {
        stopTrainAudio();
    } else {
        updateTrainAudio();
    }

    document.getElementById("pauseButton").textContent =
        game.paused ? "Resume" : "Pause";

    document.body.classList.toggle(
        "game-paused",
        game.paused
    );

    game.message = game.paused
        ? "Game paused. Trains, timers, and spawning are frozen."
        : "Game resumed. Continue managing your trains.";

    lastFrameTime = 0;

    updateHUD();
    draw();
}

/* =========================================
   RESTART CURRENT LEVEL
========================================= */

function restartCurrentLevel() {
    if (!game) return;

    startLevel(game.level);
}

/* =========================================
   PHASE 19 - AUDIO CONTROLS
========================================= */

document.getElementById("muteButton").addEventListener("click", () => {
    ensureAudio();

    audioSettings.muted = !audioSettings.muted;

    applyAudioSettings();
});

document.getElementById("volumeControl").addEventListener(
    "input",
    event => {
        audioSettings.volume =
            Number(event.target.value) / 100;

        setText(
            "volumeValue",
            `${event.target.value}%`
        );

        ensureAudio();
        applyAudioSettings();
    }
);

// Browsers require a user gesture before Web Audio can play.
document.addEventListener("pointerdown", () => {
    if (!audioUnlocked) {
        ensureAudio();
    }
}, { once: true });

/* =========================================
   PHASE 18 - BUTTON EVENTS
========================================= */

document.getElementById("pauseButton")
    .addEventListener("click", togglePause);

document.getElementById("retryButton")
    .addEventListener("click", restartCurrentLevel);

document.getElementById("retryResultButton")
    .addEventListener("click", restartCurrentLevel);

// Keyboard shortcuts:
// P or Space = pause/resume
// R = restart current level

document.addEventListener("keydown", event => {
    const target = event.target;

    const isTyping = target && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
    );

    if (isTyping || event.repeat || !game) return;

    const key = event.key.toLowerCase();

    if (key === "p" || key === " ") {
        event.preventDefault();
        togglePause();
    } else if (key === "r") {
        event.preventDefault();
        restartCurrentLevel();
    }
});

document.getElementById("nextLevelButton")
    .addEventListener("click", () => {
        if (game.level === 1 && game.levelComplete) {
            levelOneUnlocked = true;
            startLevel(2);
        }
    });

/* =========================================
   GAME LOOP
========================================= */

function gameLoop(timestamp) {
    animationId = null;

    if (!lastFrameTime) {
        lastFrameTime = timestamp;
    }

    const deltaTime = Math.max(
        0,
        (timestamp - lastFrameTime) / 1000
    );

    lastFrameTime = timestamp;

    update(deltaTime);
    draw();

    // Only one animation-frame callback is scheduled at a time.
    if (loopStarted && animationId === null) {
        animationId = requestAnimationFrame(gameLoop);
    }
}

function startGameLoop() {
    if (loopStarted) return;

    loopStarted = true;
    lastFrameTime = 0;

    animationId = requestAnimationFrame(gameLoop);
}

function stopGameLoop() {
    loopStarted = false;

    if (animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }
}

/* =========================================
   INITIALIZATION
========================================= */

function initializeGame() {
    stopGameLoop();

    startLevel(1);

    setText(
        "volumeValue",
        `${Math.round(audioSettings.volume * 100)}%`
    );

    applyAudioSettings();

    startGameLoop();
}

initializeGame();
