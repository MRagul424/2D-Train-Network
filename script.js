    ) {
        return false;
    }

    return true;
}

function getTrainNextNodes(train) {
    if (!train.path || train.path.length < 2) return null;

    return {
        current: train.path[train.pathIndex],
        next: train.path[train.pathIndex + 1]
    };
}

function canTrainEnterJunction(train, junctionId, nextNode) {
    const junction = junctions[junctionId];

    if (!junction) return true;

    if (!isJunctionSafe(junctionId, train.id)) {
        train.waitingAtSignal = junction.signalState === "RED";
        return false;
    }

    const direction = getSegmentDirection(junctionId, nextNode);

    if (
        direction !== "DIAGONAL" &&
        junction.selectedRoute !== direction
    ) {
        train.waitingAtSignal = false;
        return false;
    }

    train.waitingAtSignal = false;
    return true;
}

function reserveJunction(train, junctionId) {
    const junction = junctions[junctionId];
    if (!junction) return;

    if (
        junction.reservedBy !== null &&
        junction.reservedBy !== train.id
    ) {
        return;
    }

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
    const junction = junctions[junctionId];

    if (!junction || game.paused || game.gameOver || game.levelComplete) {
        return;
    }

    const currentIndex = SIGNAL_STATES.indexOf(junction.signalState);
    const nextState = SIGNAL_STATES[(currentIndex + 1) % SIGNAL_STATES.length];

    if (
        nextState === "RED" &&
        (junction.reservedBy !== null || junction.occupiedBy !== null)
    ) {
        junction.pendingRed = true;
        game.message =
            `${junctionId}: Red signal will activate after the train clears.`;
    } else {
        junction.signalState = nextState;
        junction.pendingRed = false;
        game.message = `${junctionId} signal changed to ${nextState}.`;
    }

    updateHUD();
}

function changeJunctionRoute(junctionId) {
    const junction = junctions[junctionId];

    if (!junction || game.paused || game.gameOver || game.levelComplete) {
        return;
    }

    if (
        junction.reservedBy !== null ||
        junction.occupiedBy !== null
    ) {
        game.message =
            `${junctionId} is locked until the train clears it.`;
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
   TRAIN MOVEMENT AND TRAFFIC SAFETY
========================================= */

function getDistance(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
}

function getTrainTarget(train) {
    if (!train.path || train.pathIndex >= train.path.length - 1) {
        return null;
    }

    const nextNodeId = train.path[train.pathIndex + 1];
    return {
        id: nextNodeId,
        node: nodes[nextNodeId]
    };
}

function hasTrainAhead(train) {
    const target = getTrainTarget(train);
    if (!target) return false;

    const currentNodeId = train.path[train.pathIndex];
    const nextNodeId = target.id;

    return trains.some(other => {
        if (
            other.id === train.id ||
            other.delivered ||
            other.collision ||
            !other.moving
        ) {
            return false;
        }

        const otherCurrent = other.path[other.pathIndex];
        const otherNext = other.path[other.pathIndex + 1];

        const sameEdge =
            (otherCurrent === currentNodeId && otherNext === nextNodeId) ||
            (otherCurrent === nextNodeId && otherNext === currentNodeId);

        if (!sameEdge) return false;

        return getDistance(train, other) < CONFIG.trainSpacing;
    });
}

function getTrainDelay(train) {
    if (!train.scheduledArrival) return 0;

    const expected = train.scheduledArrival;
    const current = train.delivered
        ? train.actualArrival
        : game.elapsedTime;

    return Math.max(0, current - expected);
}

function updateDelayManagement(train, deltaTime) {
    if (!train.delivered && train.waitingAtSignal) {
        train.waitTime += deltaTime;
    }

    train.delaySeconds = getTrainDelay(train);

    if (
        !train.delayCounted &&
        train.scheduledArrival > 0 &&
        game.elapsedTime > train.scheduledArrival
    ) {
        train.delayCounted = true;
        game.delayedCount++;
    }
}

function updateTrain(train, deltaTime) {
    if (
        !train.moving ||
        train.delivered ||
        train.collision ||
        game.gameOver
    ) {
        return;
    }

    const target = getTrainTarget(train);

    if (!target) {
        deliverTrain(train);
        return;
    }

    const currentNodeId = train.path[train.pathIndex];
    const nextNodeId = target.id;

    // If the next node is a junction, check its signal and route.
    if (junctions[nextNodeId]) {
        if (!canTrainEnterJunction(train, nextNodeId, train.path[train.pathIndex + 2] || currentNodeId)) {
            train.waitTime += deltaTime;
            train.waitingAtSignal =
                junctions[nextNodeId].signalState === "RED";
            updateDelayManagement(train, deltaTime);
            return;
        }

        reserveJunction(train, nextNodeId);
    }

    if (hasTrainAhead(train)) {
        train.waitTime += deltaTime;
        updateDelayManagement(train, deltaTime);
        return;
    }

    const dx = target.node.x - train.x;
    const dy = target.node.y - train.y;
    const distance = Math.hypot(dx, dy);

    if (distance < 1) {
        train.x = target.node.x;
        train.y = target.node.y;

        const previousNode = currentNodeId;
        train.pathIndex++;

        if (junctions[previousNode]) {
            releaseJunction(train);
        }

        if (train.pathIndex >= train.path.length - 1) {
            deliverTrain(train);
            return;
        }

        updateTrain(train, deltaTime);
        return;
    }

    train.angle = Math.atan2(dy, dx);

    let movementSpeed = train.speed;

    if (train.reservedJunction) {
        const activeJunction = junctions[train.reservedJunction];

        if (activeJunction && activeJunction.signalState === "YELLOW") {
            movementSpeed *= 0.5;
        }
    }

    const movement = Math.min(distance, movementSpeed * deltaTime);

    train.x += (dx / distance) * movement;
    train.y += (dy / distance) * movement;

    train.waitingAtSignal = false;

    updateDelayManagement(train, deltaTime);
}

function deliverTrain(train) {
    if (train.delivered) return;

    train.delivered = true;
    train.moving = false;
    train.waiting = false;

    train.actualArrival = game.elapsedTime;
    train.delaySeconds = getTrainDelay(train);

    releaseJunction(train);

    game.delivered++;
    game.safeDeliveries++;

    // PHASE 16: delivery and punctuality rewards.
    const deliveryPoints = 100;
    addScore(deliveryPoints, "deliveryPoints");

    let onTimeBonus = 0;

    if (train.delaySeconds <= 0.01) {
        onTimeBonus = 50;
        addScore(onTimeBonus, "onTimeBonuses");
    }

    // Late trains receive a penalty for every full five seconds late.
    // The penalty is capped at 75 points per delivery.
    let delayPenalty = 0;

    if (train.delaySeconds > 0.01) {
        delayPenalty = Math.min(
            75,
            Math.floor(train.delaySeconds / 5) * 5
        );

        if (delayPenalty > 0) {
            game.score = Math.max(0, game.score - delayPenalty);
            game.scoreBreakdown.delayPenalties += delayPenalty;
            syncCurrentLevelScore();
        }
    }

    game.message =
        `Train ${train.id} delivered! +${deliveryPoints}` +
        (onTimeBonus ? ` +${onTimeBonus} on-time bonus` : "") +
        (delayPenalty ? ` -${delayPenalty} delay penalty` : "");

    if (game.delivered >= currentSettings().requiredDeliveries) {
        completeLevel();
    }

    updateHUD();
}

/* =========================================
   COLLISION DETECTION
========================================= */

function getTrainBounds(train) {
    const cosine = Math.abs(Math.cos(train.angle));
    const sine = Math.abs(Math.sin(train.angle));

    const width =
        CONFIG.trainLength * cosine +
        CONFIG.trainWidth * sine;

    const height =
        CONFIG.trainLength * sine +
        CONFIG.trainWidth * cosine;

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
    if (game.gameOver || game.levelComplete) return;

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
    if (game.gameOver || game.levelComplete) return;

    game.gameOver = true;
    game.message = message;
    game.collisionEvents++;

    trains.forEach(train => {
        train.moving = false;
        train.waiting = true;
        releaseJunction(train);
    });

    syncCurrentLevelScore();
    showResult(false);
}

/* =========================================
   LEVEL 2 - DYNAMIC TRAFFIC
========================================= */

function spawnTrain() {
    if (game.gameOver || game.levelComplete) return;

    const traffic = getTrafficSettings();

    if (getActiveTrainCount() >= traffic.maxTrains) return;

    const possibleStarts = currentSettings().starts;
    const availableStarts = possibleStarts.filter(start =>
        !trains.some(train =>
            !train.delivered &&
            !train.collision &&
            train.start === start &&
            train.waiting
        )
    );

    if (availableStarts.length === 0) return;

    const start =
        availableStarts[Math.floor(Math.random() * availableStarts.length)];

    const typeIndex = Math.floor(Math.random() * TRAIN_TYPES.length);
    const train = createTrain(start, typeIndex);

    trains.push(train);
    game.message = `New ${train.type} train ${train.id} is waiting at ${nodes[start].name}.`;
}

function updateSpawning(deltaTime) {
    if (game.gameOver || game.levelComplete) return;

    const traffic = getTrafficSettings();

    game.spawnTimer += deltaTime;

    if (game.spawnTimer >= traffic.spawnInterval) {
        game.spawnTimer = 0;
        spawnTrain();
    }
}

/* =========================================
   LEVEL 2 - TRACK GEOMETRY CHANGES
========================================= */

function canChangeGeometry() {
    const junction = junctions.J2;

    if (
        junction &&
        (junction.reservedBy !== null || junction.occupiedBy !== null)
    ) {
        return false;
    }

    // Do not change the layout while a train is close to J2.
    return !trains.some(train =>
        !train.delivered &&
        !train.collision &&
        getDistance(train, nodes.J2) < 100
    );
}

function updateGeometry(deltaTime) {
    if (game.level !== 2 || game.gameOver || game.levelComplete) return;

    game.geometryTimer -= deltaTime;

    if (game.geometryTimer > 0) return;

    if (!canChangeGeometry()) {
        game.geometryTimer = 3;
        game.message = "Track layout change waiting for a safe moment.";
        return;
    }

    game.alternateGeometry = !game.alternateGeometry;

    // Rebuild the network using the new geometry.
    const previousPaths = trains
        .filter(train => train.moving && !train.delivered)
        .map(train => ({
            train,
            remainingPath: train.path.slice(train.pathIndex)
        }));

    createNetwork(2);

    // Recalculate paths after the layout changes.
    previousPaths.forEach(item => {
        const train = item.train;

        if (train.destination) {
            const newPath = findPath(
                item.remainingPath[0],
                train.destination
            );

            if (newPath) {
                train.path = newPath;
                train.pathIndex = 0;
            }
        }
    });

    game.geometryTimer = CONFIG.geometryChangeInterval;
    game.message = game.alternateGeometry
        ? "Track layout changed: alternate connection is active."
        : "Track layout changed: standard connection is active.";
}
"use strict";

/* =========================================
   G0084 - TRAIN NETWORK
   PHASE 16: SCORE AND REWARD SYSTEM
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

    geometryChangeInterval: 18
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
            ["WEST", "J1"],
            ["J1", "EAST"],
            ["NORTH", "J1"],
            ["LOWER_WEST", "J2"],
            ["J2", "LOWER_EAST"],
            ["J2", "SOUTH"],
            ["J1", "J2"]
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
            ["WEST", "J1"],
            ["J1", "EAST"],
            ["NORTH_WEST", "J1"],
            ["J1", "J3"],
            ["J1", "J2"],
            ["J2", "EAST"],
            ["NORTH_EAST", "J2"],
            ["J2", "CENTRAL"],
            ["SOUTH_WEST", "J3"],
            ["J3", "J4"],
            ["J4", "SOUTH_EAST"],
            ["J4", "SOUTH"],
            ["CENTRAL", "J4"],
            ["J3", "SOUTH"]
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
let levelOneUnlocked = false;
let lastTimerWarning = "";

/* =========================================
   PHASE 16 - PERSISTENT SCORE LEDGER
========================================= */

// Each level has its own score. The total is calculated from both levels.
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
        game.scoreBreakdown.delayPenalties += Math.max(0, -safePoints);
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

function getTrafficSettings() {
    if (game.level === 1) {
        return {
            maxTrains: CONFIG.level1MaxTrains,
            spawnInterval: CONFIG.level1SpawnInterval
        };
    }

    const elapsed = currentSettings().time - game.countdown;

    if (elapsed < 90) {
        return {
            maxTrains: 4,
            spawnInterval: 15
        };
    }

    if (elapsed < 180) {
        return {
            maxTrains: 5,
            spawnInterval: 12
        };
    }

    return {
        maxTrains: 6,
        spawnInterval: 9
    };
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

        if (current === destination) return path;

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
        game.message = "Select a train that is waiting at its station.";
        return;
    }

    if (!nodes[destination] || !nodes[destination].station) return;

    if (destination === train.start) {
        game.message = "Choose a different destination station.";
        return;
    }

    const path = findPath(train.start, destination);

    if (!path || path.length < 2) {
        game.message = "No valid route is available for that destination.";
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

        distance += Math.hypot(b.x - a.x, b.y - a.y);
    }

    return distance;
}
/* =========================================
   JUNCTION AND SIGNAL MANAGEMENT
========================================= */

function getSegmentDirection(a, b) {
    const first = nodes[a];
    const second = nodes[b];

    if (Math.abs(first.y - second.y) < 1) return "HORIZONTAL";
    if (Math.abs(first.x - second.x) < 1) return "VERTICAL";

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
    if (game.paused || game.gameOver || game.levelComplete) return;

    const junction = junctions[junctionId];
    if (!junction) return;

    const currentIndex = SIGNAL_STATES.indexOf(junction.signalState);
    const nextState =
        SIGNAL_STATES[(currentIndex + 1) % SIGNAL_STATES.length];

    if (
        nextState === "RED" &&
        (junction.reservedBy !== null || junction.occupiedBy !== null)
    ) {
        junction.pendingRed = true;
        game.message =
            `${junctionId}: Red will activate after the train clears.`;
        updateHUD();
        return;
    }

    junction.signalState = nextState;
    game.message = `${junctionId} signal changed to ${nextState}.`;

    updateHUD();
}

function changeJunctionRoute(junctionId) {
    if (game.paused || game.gameOver || game.levelComplete) return;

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
    game.delivered++;
    game.safeDeliveries++;

    // Every successful delivery receives the same base reward.
    const deliveryPoints = 100;
    addScore(deliveryPoints, "deliveryPoints");

    let rewardMessage = `+${deliveryPoints} delivery`;

    if (lateBy <= 0.01) {
        const onTimeBonus = 50;
        addScore(onTimeBonus, "onTimeBonuses");
        rewardMessage += `, +${onTimeBonus} on-time bonus`;
    } else {
        // Five points are deducted for each complete five seconds late.
        // The penalty is capped at 75 points for one delivery.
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

        if (warning === "120") {
            game.message = "2 minutes remaining! Prioritize your routes.";
        } else if (warning === "60") {
            game.message = "1 minute remaining! Complete outstanding deliveries.";
        } else if (warning === "30") {
            game.message = "30 seconds remaining! Check waiting trains and signals.";
        } else if (warning === "10") {
            game.message = "Final 10 seconds! Complete the remaining deliveries.";
        }
    }

    if (remaining <= 0) {
        failLevel();
    }
}

function failLevel() {
    if (game.gameOver || game.levelComplete) return;

    if (game.delivered >= currentSettings().requiredDeliveries) {
        completeLevel();
        return;
    }

    game.countdown = 0;
    game.gameOver = true;
    syncCurrentLevelScore();

    trains.forEach(train => {
        train.moving = false;
    });

    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;
        junction.pendingRed = false;
    });

    game.message =
        "Time expired before all required deliveries were completed.";

    showResultScreen(
        "TIME CHALLENGE FAILED",
        `You delivered ${game.delivered} of ${currentSettings().requiredDeliveries} required trains.`,
        false
    );

    updateHUD();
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
    if (game.gameOver || game.levelComplete) return;

    game.gameOver = true;
    game.collisionEvents++;
    syncCurrentLevelScore();
    game.message = message;

    trains.forEach(train => {
        train.moving = false;
    });

    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;
    });

    showResultScreen("GAME OVER", message, false);
}

/* =========================================
   LEVEL COMPLETION
========================================= */

function completeLevel() {
    if (game.levelComplete || game.gameOver) return;

    if (game.delivered < currentSettings().requiredDeliveries) {
        return;
    }

    game.levelComplete = true;

    // One-time level bonus for completing the objective without collisions.
    if (
        game.collisionEvents === 0 &&
        !game.collisionFreeBonusAwarded
    ) {
        game.collisionFreeBonusAwarded = true;
        addScore(200, "collisionFreeBonus");
        game.message += " Collision-free completion bonus: +200 points.";
    }

    syncCurrentLevelScore();

    trains.forEach(train => {
        train.moving = false;
    });

    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;
        junction.pendingRed = false;
    });

    game.message = `Level ${game.level} completed successfully!`;

    showResultScreen(
        `LEVEL ${game.level} COMPLETE!`,
        game.message,
        true
    );
}

function showResultScreen(title, message, victory) {
    document.getElementById("resultTitle").textContent = title;
    document.getElementById("resultMessage").textContent = message;

    document.getElementById("finalScore").textContent = game.score;
    setText("finalTotalScore", getTotalScore());
    setText("finalDeliveryPoints", game.scoreBreakdown.deliveryPoints);
    setText("finalOnTimeBonus", game.scoreBreakdown.onTimeBonuses);
    setText("finalDelayPenalty", game.scoreBreakdown.delayPenalties);
    setText("finalCollisionBonus", game.scoreBreakdown.collisionFreeBonus);
    setText("finalRating", getPerformanceRating());

    document.getElementById("finalDeliveries").textContent = game.delivered;
    document.getElementById("finalRequired").textContent =
        currentSettings().requiredDeliveries;
    document.getElementById("finalDelayed").textContent = game.delayedCount;
    document.getElementById("finalCollisions").textContent =
        game.collisionEvents;
    document.getElementById("finalTime").textContent =
        formatTime(game.countdown);

    const nextButton = document.getElementById("nextLevelButton");

    if (victory && game.level === 1) {
        nextButton.textContent = "Proceed to Level 2";
        nextButton.disabled = false;
        nextButton.style.display = "inline-block";
    } else if (victory && game.level === 2) {
        nextButton.textContent = "Level 2 Completed";
        nextButton.disabled = true;
        nextButton.style.display = "inline-block";
    } else {
        nextButton.style.display = "none";
    }

    document.getElementById("resultOverlay").classList.remove("hidden");
}

/* =========================================
   START AND RETRY LEVELS
========================================= */

function startLevel(level) {
    if (!LEVELS[level]) return;
    if (level === 2 && !levelOneUnlocked) return;

    // Starting a fresh Level 1 run clears both level scores.
    // Retrying Level 2 keeps the completed Level 1 score intact.
    if (level === 1) {
        scoreLedger.level1 = 0;
        scoreLedger.level2 = 0;
    } else {
        scoreLedger.level2 = 0;
    }

    game = createGameState(level);
    syncCurrentLevelScore();

    createNetwork(level);
    createInitialTrains();

    lastTimerWarning = "";

    document.body.classList.toggle("level-two", level === 2);

    document.getElementById("resultOverlay").classList.add("hidden");
    document.getElementById("timerWarning").classList.add("hidden");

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

    updateHUD();
    draw();
}

/* =========================================
   MAIN UPDATE
========================================= */

function update(deltaTime) {
    if (
        game.paused ||
        game.gameOver ||
        game.levelComplete
    ) {
        return;
    }

    game.elapsedTime += deltaTime;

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
    edges.forEach(([a, b]) => drawTrackSegment(a, b));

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
        ctx.fillText(node.name, node.x, node.y - 32);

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
        ctx.fillText(junction.id, node.x, node.y + 4);

        const signalColor = {
            RED: "#ed4b4b",
            YELLOW: "#f5c75e",
            GREEN: "#4bd68a"
        }[junction.signalState];

        ctx.fillStyle = "#172438";
        ctx.fillRect(node.x + 20, node.y - 28, 17, 50);

        ctx.fillStyle = signalColor;
        ctx.beginPath();
        ctx.arc(node.x + 28, node.y - 13, 6, 0, Math.PI * 2);
        ctx.fill();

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
    ctx.save();
    ctx.translate(train.x, train.y);
    ctx.rotate(train.angle);

    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(
        -CONFIG.trainLength / 2 + 3,
        -CONFIG.trainWidth / 2 + 4,
        CONFIG.trainLength,
        CONFIG.trainWidth
    );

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

    ctx.fillStyle = "#d9f2ff";

    for (let i = -1; i <= 1; i++) {
        ctx.fillRect(i * 12 - 5, -7, 9, 14);
    }

    ctx.fillStyle = "#fff4a3";
    ctx.fillRect(CONFIG.trainLength / 2 - 5, -7, 5, 14);

    ctx.fillStyle = "#202020";
    ctx.beginPath();
    ctx.arc(-17, -13, 4, 0, Math.PI * 2);
    ctx.arc(17, -13, 4, 0, Math.PI * 2);
    ctx.arc(-17, 13, 4, 0, Math.PI * 2);
    ctx.arc(17, 13, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";
    ctx.fillText(`T${train.id}`, train.x, train.y - 23);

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

    if (!train || !train.path || train.path.length < 2) return;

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
    ctx.fillRect(12, canvas.height - 38, canvas.width - 24, 27);

    ctx.fillStyle = "#ffffff";
    ctx.font = "13px Arial";
    ctx.fillText(game.message, 22, canvas.height - 20);
}

function draw() {
    drawBackground();
    drawTracks();
    drawStations();
    drawJunctions();
    drawRouteForSelectedTrain();

    trains.forEach(drawTrain);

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
    const warningElement = document.getElementById("timerWarning");
    const warningText = document.getElementById("timerWarningText");
    const timerCard = document.getElementById("timerCard");

    warningElement.classList.add("hidden");
    warningElement.classList.remove("critical");
    timerCard.classList.remove("warning", "critical");

    if (game.level !== 2 || game.levelComplete || game.gameOver) {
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
    } else {
        setText("selectedTrain", "No train selected");
        setText("destinationInfo", "Destination: Not assigned");
        setText("scheduleInfo", "Schedule: --");
        setText("delayInfo", "Delay: 0 seconds");
    }

    setText("statusValue", getStatus());
    setText("eventValue", game.message);

    const statusElement = document.getElementById("statusValue");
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

document.getElementById("pauseButton").addEventListener("click", () => {
    if (game.gameOver || game.levelComplete) return;

    game.paused = !game.paused;

    document.getElementById("pauseButton").textContent =
        game.paused ? "Resume" : "Pause";

    game.message = game.paused
        ? "Game paused. Countdown is paused too."
        : "Game resumed. Countdown continues.";

    updateHUD();
});

document.getElementById("retryButton").addEventListener("click", () => {
    startLevel(game.level);
});

document.getElementById("retryResultButton").addEventListener("click", () => {
    startLevel(game.level);
});

document.getElementById("nextLevelButton").addEventListener("click", () => {
    if (game.level === 1 && game.levelComplete) {
        levelOneUnlocked = true;
        startLevel(2);
    }
});

/* =========================================
   GAME LOOP
========================================= */

function gameLoop(timestamp) {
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

    animationId = requestAnimationFrame(gameLoop);
}

/* =========================================
   INITIALIZATION
========================================= */

function initializeGame() {
    startLevel(1);

    if (animationId !== null) {
        cancelAnimationFrame(animationId);
    }

    lastFrameTime = 0;
    animationId = requestAnimationFrame(gameLoop);
}

initializeGame();