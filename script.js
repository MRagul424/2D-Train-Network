
"use strict";

// ======================================================
// G0084: TRAIN NETWORK
// PHASE 11 - LEVEL 1: BEGINNER RAILWAY ROOM
// ======================================================

// ======================================================
// 1. CANVAS INITIALIZATION
// ======================================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const CONFIG = {
    width: 1200,
    height: 650,

    trainLength: 58,
    trainWidth: 24,

    trainSpacing: 65,
    junctionApproachDistance: 75,
    junctionReleaseDistance: 55,

    spawnInterval: 25,
    maxActiveTrains: 2,

    startingTime: 300,
    deliveriesPerLevel: 3
};

// ======================================================
// 2. GAME STATE
// ======================================================

const game = {
    trains: [],

    elapsedTime: 0,
    lastTime: 0,
    spawnTimer: 0,
    nextTrainId: 1,

    selectedTrainId: null,

    delivered: 0,
    delayedCount: 0,
    collisionEvents: 0,

    currentScore: 0,
    efficiencyScore: 0,
    totalWaiting: 0,

    countdown: CONFIG.startingTime,
    level: 1,

    gameOver: false,
    timeUp: false,
    paused: false,
    levelComplete: false,

    message: "Welcome to Level 1! Select a train to begin.",

    collisionWarning: false
};

// ======================================================
// 3. RAILWAY NETWORK
// ======================================================

const nodes = {
    WEST: {
        x: 100,
        y: 220,
        name: "West Station"
    },

    J1: {
        x: 900,
        y: 220,
        name: "Junction J1"
    },

    EAST: {
        x: 1120,
        y: 220,
        name: "East Station"
    },

    NORTH: {
        x: 900,
        y: 100,
        name: "North Station"
    },

    LOWER_WEST: {
        x: 100,
        y: 450,
        name: "Cargo Depot"
    },

    J2: {
        x: 900,
        y: 450,
        name: "Junction J2"
    },

    LOWER_EAST: {
        x: 1120,
        y: 450,
        name: "Harbor Station"
    },

    SOUTH: {
        x: 900,
        y: 560,
        name: "South Station"
    }
};

const stations = [
    { id: "WEST", name: "West Station" },
    { id: "EAST", name: "East Station" },
    { id: "NORTH", name: "North Station" },
    { id: "LOWER_WEST", name: "Cargo Depot" },
    { id: "LOWER_EAST", name: "Harbor Station" },
    { id: "SOUTH", name: "South Station" }
];

const connections = [
    ["WEST", "J1"],
    ["J1", "EAST"],
    ["NORTH", "J1"],

    ["LOWER_WEST", "J2"],
    ["J2", "LOWER_EAST"],
    ["J2", "SOUTH"],

    ["J1", "J2"]
];

// Build railway graph

const graph = {};

Object.keys(nodes).forEach(id => {
    graph[id] = [];
});

connections.forEach(([a, b]) => {
    graph[a].push(b);
    graph[b].push(a);
});

// ======================================================
// 4. JUNCTION AND SIGNAL SYSTEM
// ======================================================

const SIGNAL_STATES = [
    "RED",
    "YELLOW",
    "GREEN"
];

const junctions = {
    J1: {
        id: "J1",
        x: nodes.J1.x,
        y: nodes.J1.y,

        selectedRoute: "horizontal",
        signalState: "GREEN",

        reservedBy: null,
        occupiedBy: null,

        pendingRed: false
    },

    J2: {
        id: "J2",
        x: nodes.J2.x,
        y: nodes.J2.y,

        selectedRoute: "horizontal",
        signalState: "GREEN",

        reservedBy: null,
        occupiedBy: null,

        pendingRed: false
    }
};

// ======================================================
// 5. TRAIN TYPES
// ======================================================

const trainTypes = [
    {
        type: "Express",
        color: "#e74c3c",
        speed: 105
    },

    {
        type: "Passenger",
        color: "#3498db",
        speed: 85
    },

    {
        type: "Cargo",
        color: "#f1c40f",
        speed: 65
    }
];

// ======================================================
// 6. LEVEL 1 SETTINGS
// ======================================================

function getLevel() {
    return 1;
}

function getGameStatus() {
    if (game.gameOver) {
        return "GAME OVER";
    }

    if (game.timeUp) {
        return "TIME UP";
    }

    if (game.levelComplete) {
        return "LEVEL COMPLETE";
    }

    if (game.paused) {
        return "PAUSED";
    }

    return "RUNNING";
}

// ======================================================
// 7. ROUTE PLANNING
// ======================================================

function findPath(start, destination) {
    if (!nodes[start] || !nodes[destination]) {
        return null;
    }

    const queue = [[start]];
    const visited = new Set([start]);

    while (queue.length > 0) {
        const path = queue.shift();

        const current = path[path.length - 1];

        if (current === destination) {
            return path;
        }

        for (const next of graph[current]) {
            if (!visited.has(next)) {
                visited.add(next);

                queue.push([
                    ...path,
                    next
                ]);
            }
        }
    }

    return null;
}

function getRouteOrientation(from, to) {
    const a = nodes[from];
    const b = nodes[to];

    return Math.abs(a.x - b.x) > Math.abs(a.y - b.y)
        ? "horizontal"
        : "vertical";
}

function getRequiredJunctionRoute(train, junctionId) {
    const nextIndex = train.pathIndex + 1;

    if (nextIndex >= train.path.length) {
        return null;
    }

    return getRouteOrientation(
        train.path[train.pathIndex],
        train.path[nextIndex]
    );
}

// ======================================================
// 8. TRAIN CREATION
// ======================================================

function createTrain(start, typeIndex) {
    const template =
        trainTypes[typeIndex % trainTypes.length];

    const startNode = nodes[start];

    return {
        id: game.nextTrainId++,

        type: template.type,
        color: template.color,
        speed: template.speed,

        x: startNode.x,
        y: startNode.y,

        width: CONFIG.trainWidth,
        length: CONFIG.trainLength,

        angle: 0,

        startNode: start,
        currentNode: start,
        destination: null,

        path: [],
        pathIndex: 0,

        moving: false,
        waiting: false,

        delivered: false,
        collision: false,

        reservedJunction: null,

        distanceTravelled: 0,

        scheduledArrival: null,
        actualArrival: null,

        redWaitingTime: 0,
        currentDelay: 0,

        delayCounted: false,
        waitingAtRed: false,
        previousWaitingAtRed: false,

        rewardClaimed: false
    };
}

// ======================================================
// 9. INITIALIZE BEGINNER LEVEL
// ======================================================

function initializeTrains() {
    game.nextTrainId = 1;

    game.trains = [
        createTrain("WEST", 0),
        createTrain("LOWER_WEST", 1)
    ];

    game.elapsedTime = 0;
    game.lastTime = 0;
    game.spawnTimer = 0;

    game.delivered = 0;
    game.delayedCount = 0;
    game.collisionEvents = 0;

    game.currentScore = 0;
    game.efficiencyScore = 0;
    game.totalWaiting = 0;

    game.countdown = CONFIG.startingTime;
    game.level = 1;

    game.selectedTrainId = null;

    game.gameOver = false;
    game.timeUp = false;
    game.paused = false;
    game.levelComplete = false;

    game.collisionWarning = false;

    game.message =
        "Welcome to Level 1! Select a train to begin.";

    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;

        junction.pendingRed = false;

        junction.signalState = "GREEN";
        junction.selectedRoute = "horizontal";
    });

    const pauseButton =
        document.getElementById("pauseBtn");

    if (pauseButton) {
        pauseButton.textContent = "Pause";
    }

    updateHUD();
}

// ======================================================
// 10. DESTINATION AND SCHEDULE MANAGEMENT
// ======================================================

function calculateScheduledArrival(train, path) {
    let distance = 0;

    for (let i = 0; i < path.length - 1; i++) {
        const a = nodes[path[i]];
        const b = nodes[path[i + 1]];

        distance += Math.hypot(
            b.x - a.x,
            b.y - a.y
        );
    }

    return (
        game.elapsedTime +
        distance / train.speed +
        8
    );
}

function assignDestination(train, destination) {
    if (
        !train ||
        train.delivered ||
        train.moving ||
        game.gameOver ||
        game.timeUp ||
        game.levelComplete
    ) {
        return;
    }

    if (train.currentNode === destination) {
        game.message =
            "Choose a different destination station.";

        return;
    }

    const path = findPath(
        train.currentNode,
        destination
    );

    if (!path || path.length < 2) {
        game.message =
            "No valid railway route to that station.";

        return;
    }

    train.destination = destination;

    train.path = path;
    train.pathIndex = 0;

    train.moving = true;
    train.waiting = false;

    train.scheduledArrival =
        calculateScheduledArrival(train, path);

    train.actualArrival = null;

    train.currentDelay = 0;
    train.delayCounted = false;

    train.redWaitingTime = 0;
    train.waitingAtRed = false;
    train.previousWaitingAtRed = false;

    train.rewardClaimed = false;

    game.collisionWarning = false;

    game.message =
        `Train ${train.id}: route assigned to ${nodes[destination].name}.`;

    updateHUD();
}

// ======================================================
// 11. TIME FORMATTING
// ======================================================

function formatTime(seconds) {
    if (
        seconds === null ||
        seconds === undefined
    ) {
        return "—";
    }

    const safeSeconds = Math.max(0, seconds);

    const minutes = Math.floor(safeSeconds / 60);

    const remaining = Math.floor(safeSeconds % 60);

    return (
        String(minutes).padStart(2, "0") +
        ":" +
        String(remaining).padStart(2, "0")
    );
}

function getTrainDelay(train) {
    if (train.scheduledArrival === null) {
        return 0;
    }

    const comparisonTime =
        train.actualArrival === null
            ? game.elapsedTime
            : train.actualArrival;

    return Math.max(
        0,
        comparisonTime - train.scheduledArrival
    );
}

// ======================================================
// 12. HUD HELPER FUNCTIONS
// ======================================================

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function getActiveTrainCount() {
    return game.trains.filter(
        train => !train.delivered
    ).length;
}

function getSignalColor(state) {
    const colors = {
        RED: "#ff6666",
        YELLOW: "#ffc857",
        GREEN: "#55e28b"
    };

    return colors[state] || "#ffffff";
}

function getJunctionOccupancyText(junction) {
    if (junction.occupiedBy !== null) {
        return `OCCUPIED BY T${junction.occupiedBy}`;
    }

    if (junction.reservedBy !== null) {
        return `RESERVED BY T${junction.reservedBy}`;
    }

    return "CLEAR";
}

function updateStatusStyle() {
    const element =
        document.getElementById("statusValue");

    if (!element) return;

    const status = getGameStatus();

    element.textContent = status;
    element.className = "";

    if (status === "RUNNING") {
        element.classList.add("status-running");
    } else if (status === "PAUSED") {
        element.classList.add("status-paused");
    } else if (status === "TIME UP") {
        element.classList.add("status-warning");
    } else if (status === "GAME OVER") {
        element.classList.add("status-danger");
    } else if (status === "LEVEL COMPLETE") {
        element.classList.add("status-finished");
    }
}

// ======================================================
// 13. JUNCTION SAFETY SYSTEM
// ======================================================

function getJunctionForNode(nodeId) {
    return junctions[nodeId] || null;
}

function canTrainEnterJunction(train, junction) {
    const requiredRoute =
        getRequiredJunctionRoute(train, junction.id);

    if (!requiredRoute) {
        return false;
    }

    if (junction.signalState === "RED") {
        return false;
    }

    if (junction.selectedRoute !== requiredRoute) {
        return false;
    }

    if (
        junction.reservedBy !== null &&
        junction.reservedBy !== train.id
    ) {
        return false;
    }

    if (
        junction.occupiedBy !== null &&
        junction.occupiedBy !== train.id
    ) {
        return false;
    }

    return true;
}

function reserveJunction(train, junction) {
    if (!canTrainEnterJunction(train, junction)) {
        return false;
    }

    junction.reservedBy = train.id;

    train.reservedJunction = junction.id;

    return true;
}

function releaseJunction(train, junction) {
    if (junction.reservedBy === train.id) {
        junction.reservedBy = null;
    }

    if (junction.occupiedBy === train.id) {
        junction.occupiedBy = null;
    }

    if (train.reservedJunction === junction.id) {
        train.reservedJunction = null;
    }

    if (junction.pendingRed) {
        junction.signalState = "RED";
        junction.pendingRed = false;
    }
}

function updateJunctionRelease(train) {
    for (const junction of Object.values(junctions)) {
        if (
            junction.occupiedBy === train.id ||
            junction.reservedBy === train.id
        ) {
            const distance = Math.hypot(
                train.x - junction.x,
                train.y - junction.y
            );

            if (
                train.currentNode !== junction.id &&
                distance > CONFIG.junctionReleaseDistance
            ) {
                releaseJunction(train, junction);
            }
        }
    }
}

function changeJunctionRoute(junction, route) {
    if (junction.selectedRoute === route) {
        game.message =
            `${junction.id} is already set to ${route}.`;

        return;
    }

    if (
        junction.reservedBy !== null ||
        junction.occupiedBy !== null
    ) {
        game.message =
            `${junction.id} is locked until the train clears it.`;

        return;
    }

    junction.selectedRoute = route;

    game.message =
        `${junction.id} route changed to ${route.toUpperCase()}.`;
}

function cycleSignal(junction) {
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

        game.message =
            `${junction.id}: red signal will apply after the train clears.`;

        return;
    }

    junction.signalState = nextState;
    junction.pendingRed = false;

    game.message =
        `${junction.id} signal changed to ${nextState}.`;
}

// ======================================================
// 14. COLLISION DETECTION
// ======================================================

function getTrainBoundsAt(train, x, y) {
    const horizontal =
        Math.abs(train.angle) < 0.01 ||
        Math.abs(Math.abs(train.angle) - Math.PI) < 0.01;

    const width = horizontal
        ? train.length
        : train.width;

    const height = horizontal
        ? train.width
        : train.length;

    return {
        left: x - width / 2,
        right: x + width / 2,

        top: y - height / 2,
        bottom: y + height / 2
    };
}

function getTrainBounds(train) {
    return getTrainBoundsAt(
        train,
        train.x,
        train.y
    );
}

function boxesOverlap(a, b) {
    return (
        a.left < b.right &&
        a.right > b.left &&
        a.top < b.bottom &&
        a.bottom > b.top
    );
}

// Check a proposed train position before movement.
// This prevents an unsafe move into another train.

function isSafeTrainPosition(train, nextX, nextY) {
    const proposedBounds =
        getTrainBoundsAt(train, nextX, nextY);

    for (const other of game.trains) {
        if (
            other.id === train.id ||
            other.delivered ||
            other.collision
        ) {
            continue;
        }

        const otherBounds = getTrainBounds(other);

        if (boxesOverlap(proposedBounds, otherBounds)) {
            return false;
        }
    }

    return true;
}

// Check actual overlapping train sprites.

function checkActualCollisions() {
    const activeTrains = game.trains.filter(
        train => !train.delivered
    );

    for (let i = 0; i < activeTrains.length; i++) {
        for (
            let j = i + 1;
            j < activeTrains.length;
            j++
        ) {
            const a = activeTrains[i];
            const b = activeTrains[j];

            if (a.collision || b.collision) {
                continue;
            }

            if (
                boxesOverlap(
                    getTrainBounds(a),
                    getTrainBounds(b)
                )
            ) {
                triggerGameOver(a, b);

                return true;
            }
        }
    }

    return false;
}

function triggerGameOver(trainA, trainB) {
    game.gameOver = true;

    game.collisionEvents++;

    trainA.collision = true;
    trainB.collision = true;

    game.trains.forEach(train => {
        train.moving = false;
        train.waiting = true;
        train.waitingAtRed = false;
    });

    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;
        junction.pendingRed = false;
    });

    game.message =
        `COLLISION! Train ${trainA.id} and Train ${trainB.id}. Game over.`;

    updateHUD();
}

// ======================================================
// 15. TRAIN SPACING
// ======================================================

function isSameTrackDirection(a, b) {
    const sameHorizontal =
        Math.abs(a.y - b.y) < 10 &&
        Math.abs(a.angle) < 0.01 &&
        Math.abs(b.angle) < 0.01;

    const sameVertical =
        Math.abs(a.x - b.x) < 10 &&
        Math.abs(Math.abs(a.angle) - Math.PI / 2) < 0.01 &&
        Math.abs(Math.abs(b.angle) - Math.PI / 2) < 0.01;

    return sameHorizontal || sameVertical;
}

function hasTrainAhead(train, nextX, nextY) {
    for (const other of game.trains) {
        if (
            other.id === train.id ||
            other.delivered ||
            other.collision
        ) {
            continue;
        }

        if (!isSameTrackDirection(train, other)) {
            continue;
        }

        const distance = Math.hypot(
            nextX - other.x,
            nextY - other.y
        );

        if (distance < CONFIG.trainSpacing) {
            return true;
        }
    }

    return false;
}

// ======================================================
// 16. TRAIN MOVEMENT
// ======================================================

function getTargetNode(train) {
    return train.path[train.pathIndex + 1] || null;
}

function markWaitingAtRed(train, junction) {
    train.waiting = true;

    train.waitingAtRed =
        junction.signalState === "RED";

    if (junction.signalState === "RED") {
        game.message =
            `Train ${train.id} waiting at red signal ${junction.id}.`;
    } else if (
        junction.selectedRoute !==
        getRequiredJunctionRoute(train, junction.id)
    ) {
        game.message =
            `Train ${train.id} waiting: change ${junction.id} route.`;
    } else {
        game.message =
            `Train ${train.id} waiting: ${junction.id} is occupied.`;
    }
}

function moveTrain(train, deltaTime) {
    if (
        !train.moving ||
        train.delivered ||
        train.collision ||
        game.gameOver ||
        game.timeUp ||
        game.levelComplete
    ) {
        return;
    }

    const targetId = getTargetNode(train);

    if (!targetId) {
        deliverTrain(train);
        return;
    }

    const target = nodes[targetId];

    const dx = target.x - train.x;
    const dy = target.y - train.y;

    const distance = Math.hypot(dx, dy);

    if (distance < 0.5) {
        arriveAtNode(train, targetId);
        return;
    }

    // Set train orientation.

    train.angle = Math.abs(dx) >= Math.abs(dy)
        ? (dx >= 0 ? 0 : Math.PI)
        : (dy >= 0 ? Math.PI / 2 : -Math.PI / 2);

    // Check junction safety before approaching.

    const junction =
        getJunctionForNode(targetId);

    if (junction) {
        const approachDistance = Math.hypot(
            train.x - junction.x,
            train.y - junction.y
        );

        if (
            approachDistance <= CONFIG.junctionApproachDistance &&
            !reserveJunction(train, junction)
        ) {
            markWaitingAtRed(train, junction);
            return;
        }
    }

    // Yellow signal reduces speed.

    let speed = train.speed;

    if (
        junction &&
        junction.signalState === "YELLOW"
    ) {
        speed *= 0.5;
    }

    const travelDistance = Math.min(
        distance,
        speed * deltaTime
    );

    const nextX =
        train.x + (dx / distance) * travelDistance;

    const nextY =
        train.y + (dy / distance) * travelDistance;

    // Maintain safe spacing on the same track.

    if (hasTrainAhead(train, nextX, nextY)) {
        train.waiting = true;
        train.waitingAtRed = false;
        return;
    }

    // Check all train sprite bounding boxes before movement.

    if (!isSafeTrainPosition(train, nextX, nextY)) {
        train.waiting = true;
        train.waitingAtRed = false;

        game.collisionWarning = true;

        game.message =
            `Safety warning: Train ${train.id} stopped to prevent a collision.`;

        return;
    }

    game.collisionWarning = false;

    train.waiting = false;
    train.waitingAtRed = false;

    train.x = nextX;
    train.y = nextY;

    train.distanceTravelled += travelDistance;

    updateJunctionRelease(train);

    if (travelDistance >= distance - 0.5) {
        train.x = target.x;
        train.y = target.y;

        arriveAtNode(train, targetId);
    }
}

function arriveAtNode(train, nodeId) {
    train.currentNode = nodeId;

    train.pathIndex++;

    const junction =
        getJunctionForNode(nodeId);

    if (junction) {
        if (
            junction.reservedBy !== train.id &&
            junction.occupiedBy !== train.id
        ) {
            train.moving = false;
            train.waiting = true;

            game.message =
                `Safety stop: Train ${train.id} has no junction reservation.`;

            return;
        }

        junction.occupiedBy = train.id;
    }

    if (nodeId === train.destination) {
        deliverTrain(train);
        return;
    }

    train.waiting = false;
    train.waitingAtRed = false;
}

// ======================================================
// 17. DELIVERY AND SCORING
// ======================================================

function deliverTrain(train) {
    if (
        train.delivered ||
        game.levelComplete ||
        game.gameOver
    ) {
        return;
    }

    train.delivered = true;

    train.moving = false;
    train.waiting = false;
    train.waitingAtRed = false;

    train.actualArrival = game.elapsedTime;

    train.currentDelay = getTrainDelay(train);

    game.delivered++;

    if (train.currentDelay <= 0) {
        game.currentScore += 100;
        game.efficiencyScore += 100;

        game.message =
            `Train ${train.id} arrived on time! +100 points.`;
    } else {
        game.currentScore += 50;
        game.efficiencyScore += 50;

        game.message =
            `Train ${train.id} delivered ${train.currentDelay.toFixed(1)}s late. +50 points.`;
    }

    // Release junctions occupied by this train.

    for (const junction of Object.values(junctions)) {
        if (
            junction.reservedBy === train.id ||
            junction.occupiedBy === train.id
        ) {
            releaseJunction(train, junction);
        }
    }

    if (game.selectedTrainId === train.id) {
        game.selectedTrainId = null;
    }

    // Level 1 objective.

    if (game.delivered >= CONFIG.deliveriesPerLevel) {
        completeLevelOne();
    }

    updateHUD();
}

// ======================================================
// 18. LEVEL 1 COMPLETION
// ======================================================

function completeLevelOne() {
    if (game.levelComplete) {
        return;
    }

    game.levelComplete = true;
    game.level = 1;

    game.trains.forEach(train => {
        train.moving = false;
        train.waiting = true;
        train.waitingAtRed = false;
    });

    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;
        junction.pendingRed = false;
    });

    game.message =
        "LEVEL 1 COMPLETE! You safely delivered 3 trains.";
}

// ======================================================
// 19. DELAY MANAGEMENT
// ======================================================

function updateDelayManagement(train, deltaTime) {
    if (
        train.delivered ||
        !train.moving
    ) {
        return;
    }

    // Track red signal waiting time.

    if (train.waitingAtRed) {
        train.redWaitingTime += deltaTime;

        game.totalWaiting += deltaTime;
    }

    train.currentDelay = getTrainDelay(train);

    // Count a delayed train once.

    if (
        train.scheduledArrival !== null &&
        train.actualArrival === null &&
        !train.delayCounted &&
        game.elapsedTime >
            train.scheduledArrival + 0.1
    ) {
        train.delayCounted = true;

        game.delayedCount++;

        game.message =
            `Train ${train.id} is delayed! Check its signal and route.`;
    }

    // Reward a safe release after red signal waiting.

    if (
        train.previousWaitingAtRed &&
        !train.waitingAtRed &&
        !train.waiting &&
        train.moving &&
        !train.rewardClaimed
    ) {
        const reward = Math.min(
            50,
            Math.floor(train.redWaitingTime * 2)
        );

        if (reward > 0) {
            game.efficiencyScore += reward;
            game.currentScore += reward;

            game.message =
                `Train ${train.id} safely resumed. +${reward} points.`;
        }

        train.rewardClaimed = true;
    }

    if (!train.waitingAtRed) {
        train.rewardClaimed = false;
    }

    train.previousWaitingAtRed =
        train.waitingAtRed;
}

// ======================================================
// 20. COUNTDOWN MANAGEMENT
// ======================================================

function updateCountdown(deltaTime) {
    if (
        game.gameOver ||
        game.timeUp ||
        game.paused ||
        game.levelComplete
    ) {
        return;
    }

    game.countdown -= deltaTime;

    if (game.countdown <= 0) {
        game.countdown = 0;

        game.timeUp = true;

        game.trains.forEach(train => {
            train.moving = false;
            train.waiting = true;
            train.waitingAtRed = false;
        });

        Object.values(junctions).forEach(junction => {
            junction.reservedBy = null;
            junction.occupiedBy = null;
            junction.pendingRed = false;
        });

        game.message =
            "TIME UP! The Level 1 countdown has ended.";
    }
}

// ======================================================
// 21. TRAIN SPAWNING
// ======================================================

function spawnTrain() {
    if (
        getActiveTrainCount() >= CONFIG.maxActiveTrains ||
        game.levelComplete ||
        game.gameOver ||
        game.timeUp
    ) {
        return;
    }

    const availableStarts = [
        "WEST",
        "LOWER_WEST",
        "NORTH"
    ];

    const start = availableStarts[
        Math.floor(Math.random() * availableStarts.length)
    ];

    const train = createTrain(
        start,
        game.nextTrainId % trainTypes.length
    );

    game.trains.push(train);

    game.message =
        `Train ${train.id} entered the railway network. Select it to assign a route.`;
}

// ======================================================
// 22. MAIN UPDATE FUNCTION
// ======================================================

function update(deltaTime) {
    if (
        game.gameOver ||
        game.paused ||
        game.timeUp ||
        game.levelComplete
    ) {
        return;
    }

    updateCountdown(deltaTime);

    if (game.timeUp) {
        updateHUD();
        return;
    }

    game.elapsedTime += deltaTime;

    game.spawnTimer += deltaTime;

    // Spawn trains slowly for beginner level.

    if (game.spawnTimer >= CONFIG.spawnInterval) {
        game.spawnTimer = 0;

        if (
            getActiveTrainCount() <
            CONFIG.maxActiveTrains
        ) {
            spawnTrain();
        }
    }

    // Move active trains.

    for (const train of game.trains) {
        if (train.delivered) {
            continue;
        }

        moveTrain(train, deltaTime);

        if (
            game.gameOver ||
            game.levelComplete
        ) {
            updateHUD();
            return;
        }

        updateDelayManagement(train, deltaTime);
    }

    // Verify actual collisions.

    if (checkActualCollisions()) {
        return;
    }

    // Remove delivered trains after a short display period.

    game.trains = game.trains.filter(train => {
        if (!train.delivered) {
            return true;
        }

        return (
            game.elapsedTime - train.actualArrival < 3
        );
    });

    game.level = 1;

    updateHUD();
}

// ======================================================
// 23. DRAW BACKGROUND
// ======================================================

function drawBackground() {
    ctx.fillStyle = "#527c43";

    ctx.fillRect(
        0,
        0,
        CONFIG.width,
        CONFIG.height
    );

    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;

    for (let x = 20; x < CONFIG.width; x += 55) {
        for (let y = 20; y < CONFIG.height; y += 55) {
            ctx.beginPath();

            ctx.moveTo(x, y);
            ctx.lineTo(x + 7, y + 3);

            ctx.stroke();
        }
    }
}

// ======================================================
// 24. DRAW RAILWAY TRACKS
// ======================================================

function drawTrackSegment(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;

    const horizontal =
        Math.abs(dx) > Math.abs(dy);

    ctx.lineCap = "round";

    // Track bed.

    ctx.strokeStyle = "#77766e";
    ctx.lineWidth = 45;

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Sleepers.

    ctx.strokeStyle = "#493a2d";
    ctx.lineWidth = 5;

    const length = Math.hypot(dx, dy);

    const count = Math.max(
        1,
        Math.floor(length / 25)
    );

    for (let i = 0; i <= count; i++) {
        const ratio = i / count;

        const x = a.x + dx * ratio;
        const y = a.y + dy * ratio;

        ctx.beginPath();

        if (horizontal) {
            ctx.moveTo(x, y - 19);
            ctx.lineTo(x, y + 19);
        } else {
            ctx.moveTo(x - 19, y);
            ctx.lineTo(x + 19, y);
        }

        ctx.stroke();
    }

    // Rails.

    ctx.strokeStyle = "#d7d9d9";
    ctx.lineWidth = 4;

    for (const offset of [-11, 11]) {
        ctx.beginPath();

        if (horizontal) {
            ctx.moveTo(a.x, a.y + offset);
            ctx.lineTo(b.x, b.y + offset);
        } else {
            ctx.moveTo(a.x + offset, a.y);
            ctx.lineTo(b.x + offset, b.y);
        }

        ctx.stroke();
    }
}

function drawTracks() {
    connections.forEach(([a, b]) => {
        drawTrackSegment(
            nodes[a],
            nodes[b]
        );
    });
}

// ======================================================
// 25. DRAW STATIONS
// ======================================================

function drawStations() {
    stations.forEach(station => {
        const node = nodes[station.id];

        ctx.fillStyle = "#f5f5f5";

        ctx.fillRect(
            node.x - 32,
            node.y - 42,
            64,
            23
        );

        ctx.strokeStyle = "#273849";
        ctx.lineWidth = 2;

        ctx.strokeRect(
            node.x - 32,
            node.y - 42,
            64,
            23
        );

        ctx.fillStyle = "#172536";

        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            station.name,
            node.x,
            node.y - 27
        );

        ctx.fillStyle = "#f8d15b";

        ctx.beginPath();

        ctx.arc(
            node.x,
            node.y,
            7,
            0,
            Math.PI * 2
        );

        ctx.fill();
    });
}

// ======================================================
// 26. DRAW JUNCTIONS AND SIGNALS
// ======================================================

function drawJunction(junction) {
    ctx.fillStyle = "#313b47";

    ctx.beginPath();

    ctx.arc(
        junction.x,
        junction.y,
        18,
        0,
        Math.PI * 2
    );

    ctx.fill();

    ctx.strokeStyle = "#f4f4f4";
    ctx.lineWidth = 2;

    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        junction.id,
        junction.x,
        junction.y + 4
    );

    // Signal housing.

    ctx.fillStyle = "#202833";

    ctx.fillRect(
        junction.x + 23,
        junction.y - 28,
        17,
        58
    );

    // Active signal lamp.

    ctx.fillStyle =
        getSignalColor(junction.signalState);

    ctx.beginPath();

    ctx.arc(
        junction.x + 31.5,
        junction.y - 17,
        6,
        0,
        Math.PI * 2
    );

    ctx.fill();

    // Other signal lamps.

    ctx.fillStyle = "#606b78";

    ctx.beginPath();

    ctx.arc(
        junction.x + 31.5,
        junction.y,
        5,
        0,
        Math.PI * 2
    );

    ctx.fill();

    ctx.beginPath();

    ctx.arc(
        junction.x + 31.5,
        junction.y + 17,
        5,
        0,
        Math.PI * 2
    );

    ctx.fill();

    if (junction.pendingRed) {
        ctx.fillStyle = "#ffffff";
        ctx.font = "10px Arial";

        ctx.fillText(
            "RED PENDING",
            junction.x,
            junction.y + 42
        );
    }
}

function drawJunctions() {
    Object.values(junctions).forEach(
        drawJunction
    );
}

// ======================================================
// 27. DRAW TRAIN SPRITES
// ======================================================

function drawTrain(train) {
    ctx.save();

    ctx.translate(train.x, train.y);
    ctx.rotate(train.angle);

    // Shadow.

    ctx.fillStyle = "rgba(0,0,0,0.25)";

    ctx.fillRect(
        -CONFIG.trainLength / 2 + 3,
        -CONFIG.trainWidth / 2 + 4,
        CONFIG.trainLength,
        CONFIG.trainWidth
    );

    // Train body.

    ctx.fillStyle = train.collision
        ? "#ff00ff"
        : train.color;

    ctx.fillRect(
        -CONFIG.trainLength / 2,
        -CONFIG.trainWidth / 2,
        CONFIG.trainLength,
        CONFIG.trainWidth
    );

    // Front cabin.

    ctx.fillStyle = "#26394a";

    ctx.fillRect(
        CONFIG.trainLength / 2 - 14,
        -CONFIG.trainWidth / 2,
        14,
        CONFIG.trainWidth
    );

    // Windows.

    ctx.fillStyle = "#bcecff";

    for (let x = -17; x <= 9; x += 13) {
        ctx.fillRect(
            x,
            -7,
            9,
            14
        );
    }

    // Wheels.

    ctx.fillStyle = "#171717";

    ctx.fillRect(-19, -15, 9, 4);
    ctx.fillRect(10, -15, 9, 4);

    ctx.fillRect(-19, 11, 9, 4);
    ctx.fillRect(10, 11, 9, 4);

    // Headlight.

    ctx.fillStyle = "#fff5a8";

    ctx.fillRect(
        CONFIG.trainLength / 2 - 4,
        -4,
        5,
        8
    );

    ctx.restore();

    // Train number.

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        `T${train.id}`,
        train.x,
        train.y - 23
    );

    // Selected train outline.

    if (game.selectedTrainId === train.id) {
        const bounds = getTrainBounds(train);

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;

        ctx.setLineDash([5, 4]);

        ctx.strokeRect(
            bounds.left - 5,
            bounds.top - 5,
            bounds.right - bounds.left + 10,
            bounds.bottom - bounds.top + 10
        );

        ctx.setLineDash([]);
    }

    // Red signal waiting indicator.

    if (train.waitingAtRed) {
        ctx.fillStyle = "#ffdddd";
        ctx.font = "bold 12px Arial";

        ctx.fillText(
            "RED WAIT",
            train.x,
            train.y + 32
        );
    }

    // Delay indicator.

    if (train.delayCounted && !train.delivered) {
        ctx.fillStyle = "#ffcf5c";
        ctx.font = "bold 12px Arial";

        ctx.fillText(
            "DELAYED",
            train.x,
            train.y + 45
        );
    }
}

function drawTrains() {
    game.trains.forEach(train => {
        if (!train.delivered) {
            drawTrain(train);
        }
    });
}

// ======================================================
// 28. DRAW GAME MESSAGE
// ======================================================

function drawGameMessage() {
    ctx.fillStyle = "rgba(10,20,30,0.88)";

    ctx.fillRect(
        250,
        600,
        700,
        34
    );

    if (game.gameOver) {
        ctx.fillStyle = "#ff7777";
    } else if (game.timeUp) {
        ctx.fillStyle = "#ffc857";
    } else if (game.collisionWarning) {
        ctx.fillStyle = "#ffc857";
    } else {
        ctx.fillStyle = "#ffffff";
    }

    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        game.message,
        600,
        622,
        670
    );
}

// ======================================================
// 29. DRAW GAME END OVERLAY
// ======================================================

function drawEndOverlay() {
    if (
        !game.gameOver &&
        !game.timeUp &&
        !game.paused &&
        !game.levelComplete
    ) {
        return;
    }

    ctx.fillStyle = "rgba(0,0,0,0.72)";

    ctx.fillRect(
        0,
        0,
        CONFIG.width,
        CONFIG.height
    );

    ctx.textAlign = "center";

    if (game.gameOver) {
        ctx.fillStyle = "#ff5555";

        ctx.font = "bold 48px Arial";

        ctx.fillText(
            "GAME OVER",
            600,
            285
        );

        ctx.fillStyle = "#ffffff";
        ctx.font = "20px Arial";

        ctx.fillText(
            "Train collision detected",
            600,
            325
        );

    } else if (game.levelComplete) {
        ctx.fillStyle = "#55e28b";

        ctx.font = "bold 44px Arial";

        ctx.fillText(
            "LEVEL 1 COMPLETE!",
            600,
            285
        );

        ctx.fillStyle = "#ffffff";
        ctx.font = "20px Arial";

        ctx.fillText(
            "You successfully delivered 3 trains.",
            600,
            325
        );

        ctx.fillText(
            `Final Score: ${game.currentScore}`,
            600,
            365
        );

        ctx.fillText(
            "Beginner Railway Room completed!",
            600,
            405
        );

        return;

    } else if (game.timeUp) {
        ctx.fillStyle = "#ffc857";

        ctx.font = "bold 48px Arial";

        ctx.fillText(
            "TIME UP",
            600,
            285
        );

        ctx.fillStyle = "#ffffff";
        ctx.font = "20px Arial";

        ctx.fillText(
            `Final Score: ${game.currentScore}`,
            600,
            325
        );

    } else if (game.paused) {
        ctx.fillStyle = "#ffffff";

        ctx.font = "bold 42px Arial";

        ctx.fillText(
            "PAUSED",
            600,
            305
        );
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = "18px Arial";

    ctx.fillText(
        "Press Restart to play again",
        600,
        365
    );
}

// ======================================================
// 30. DRAW FUNCTION
// ======================================================

function draw() {
    drawBackground();

    drawTracks();

    drawStations();

    drawJunctions();

    drawTrains();

    drawGameMessage();

    drawEndOverlay();
}

// ======================================================
// 31. UPDATE PROFESSIONAL HUD
// ======================================================

function updateHUD() {
    game.level = 1;

    // Main HUD values.

    setText(
        "scoreValue",
        game.currentScore
    );

    setText(
        "timerValue",
        formatTime(game.countdown)
    );

    setText(
        "deliveredValue",
        game.delivered
    );

    setText(
        "activeValue",
        getActiveTrainCount()
    );

    setText(
        "delayedValue",
        game.delayedCount
    );

    setText(
        "collisionValue",
        game.collisionEvents
    );

    // Level and status.

    setText(
        "levelValue",
        game.level
    );

    updateStatusStyle();

    setText(
        "eventValue",
        game.message
    );

    // Level 1 objective.

    setText(
        "levelObjective",
        `Deliver 3 trains safely (${Math.min(game.delivered, 3)}/3)`
    );

    // Junction information.

    for (const junction of Object.values(junctions)) {
        const id = junction.id.toLowerCase();

        setText(
            `${id}SignalValue`,
            junction.signalState
        );

        setText(
            `${id}RouteValue`,
            junction.selectedRoute.toUpperCase()
        );

        setText(
            `${id}OccupancyValue`,
            getJunctionOccupancyText(junction)
        );

        setText(
            `${id}Signal`,
            junction.signalState
        );
    }

    // Selected train information.

    const selected = game.trains.find(
        train => train.id === game.selectedTrainId
    );

    if (!selected) {
        setText(
            "selectedTrain",
            "Select a train on the map."
        );

        setText(
            "destinationInfo",
            "Destination: —"
        );

        setText(
            "scheduleInfo",
            "Scheduled arrival: —"
        );

        setText(
            "actualInfo",
            "Actual arrival: —"
        );

        setText(
            "waitingInfo",
            "Red signal waiting: 0.0s"
        );

        setText(
            "delayInfo",
            "Current delay: 0.0s"
        );

        return;
    }

    setText(
        "selectedTrain",
        `Train ${selected.id} – ${selected.type}`
    );

    setText(
        "destinationInfo",
        `Destination: ${
            selected.destination
                ? nodes[selected.destination].name
                : "Not assigned"
        }`
    );

    setText(
        "scheduleInfo",
        `Scheduled arrival: ${formatTime(selected.scheduledArrival)}`
    );

    setText(
        "actualInfo",
        `Actual arrival: ${formatTime(selected.actualArrival)}`
    );

    setText(
        "waitingInfo",
        `Red signal waiting: ${selected.redWaitingTime.toFixed(1)}s`
    );

    setText(
        "delayInfo",
        `Current delay: ${getTrainDelay(selected).toFixed(1)}s`
    );
}

// ======================================================
// 32. CANVAS INPUT
// ======================================================

function getCanvasPosition(event) {
    const rect = canvas.getBoundingClientRect();

    return {
        x:
            (event.clientX - rect.left) *
            (canvas.width / rect.width),

        y:
            (event.clientY - rect.top) *
            (canvas.height / rect.height)
    };
}

canvas.addEventListener("click", event => {
    if (
        game.gameOver ||
        game.timeUp ||
        game.paused ||
        game.levelComplete
    ) {
        return;
    }

    const mouse = getCanvasPosition(event);

    // Select a train.

    for (const train of game.trains) {
        if (train.delivered) {
            continue;
        }

        const bounds = getTrainBounds(train);

        if (
            mouse.x >= bounds.left - 8 &&
            mouse.x <= bounds.right + 8 &&
            mouse.y >= bounds.top - 8 &&
            mouse.y <= bounds.bottom + 8
        ) {
            game.selectedTrainId = train.id;

            game.message =
                `Train ${train.id} selected. Choose a destination station.`;

            updateHUD();

            return;
        }
    }

    // Assign destination.

    if (game.selectedTrainId !== null) {
        const selected = game.trains.find(
            train => train.id === game.selectedTrainId
        );

        if (!selected) {
            return;
        }

        for (const station of stations) {
            const node = nodes[station.id];

            const distance = Math.hypot(
                mouse.x - node.x,
                mouse.y - node.y
            );

            if (distance < 35) {
                assignDestination(
                    selected,
                    station.id
                );

                return;
            }
        }
    }
});

// ======================================================
// 33. SIGNAL BUTTON CONTROLS
// ======================================================

document.querySelectorAll("[data-signal]").forEach(button => {
    button.addEventListener("click", () => {
        if (
            game.gameOver ||
            game.timeUp ||
            game.levelComplete
        ) {
            return;
        }

        const junction =
            junctions[button.dataset.signal];

        if (junction) {
            cycleSignal(junction);

            updateHUD();
        }
    });
});

// ======================================================
// 34. JUNCTION ROUTE BUTTON CONTROLS
// ======================================================

document.querySelectorAll("[data-route]").forEach(button => {
    button.addEventListener("click", () => {
        if (
            game.gameOver ||
            game.timeUp ||
            game.levelComplete
        ) {
            return;
        }

        const junction =
            junctions[button.dataset.route];

        if (junction) {
            changeJunctionRoute(
                junction,
                button.dataset.value
            );

            updateHUD();
        }
    });
});

// ======================================================
// 35. PAUSE AND RESUME
// ======================================================

document.getElementById("pauseBtn").addEventListener("click", () => {
    if (
        game.gameOver ||
        game.timeUp ||
        game.levelComplete
    ) {
        return;
    }

    game.paused = !game.paused;

    document.getElementById("pauseBtn").textContent =
        game.paused ? "Resume" : "Pause";

    game.message = game.paused
        ? "Game paused."
        : "Game resumed.";

    updateHUD();
});

// ======================================================
// 36. RESTART LEVEL
// ======================================================

document.getElementById("restartBtn").addEventListener("click", () => {
    initializeTrains();
});

// ======================================================
// 37. MAIN GAME LOOP
// ======================================================

function gameLoop(timestamp) {
    if (!game.lastTime) {
        game.lastTime = timestamp;
    }

    const deltaTime = Math.min(
        (timestamp - game.lastTime) / 1000,
        0.05
    );

    game.lastTime = timestamp;

    update(deltaTime);

    draw();

    requestAnimationFrame(gameLoop);
}

// ======================================================
// 38. INITIALIZE GAME
// ======================================================

function initializeGame() {
    initializeTrains();

    updateHUD();

    requestAnimationFrame(gameLoop);
}

// START LEVEL 1

initializeGame();
