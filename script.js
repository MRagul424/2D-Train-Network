
"use strict";

// ======================================================
// G0084: TRAIN NETWORK
// PHASE 13 - LEVEL 1 COMPLETION SYSTEM
// ======================================================

// ------------------------------------------------------
// 1. CANVAS AND CONFIGURATION
// ------------------------------------------------------

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const CONFIG = {
    width: 1200,
    height: 650,

    trainLength: 58,
    trainWidth: 24,

    trainSpacing: 65,
    junctionApproachDistance: 85,
    junctionReleaseDistance: 65,

    spawnInterval: 25,
    maxActiveTrains: 3,

    startingTime: 300,
    requiredDeliveries: 3,

    scheduleBuffer: 20,

    safeDeliveryPoints: 100,
    onTimeBonus: 50,
    maximumDelayPenalty: 50
};

// ------------------------------------------------------
// 2. GAME STATE
// ------------------------------------------------------

const game = {
    trains: [],

    elapsedTime: 0,
    lastTime: 0,
    spawnTimer: 0,
    nextTrainId: 1,

    selectedTrainId: null,

    delivered: 0,
    onTimeDeliveries: 0,
    delayedCount: 0,
    collisionEvents: 0,

    deliveryPoints: 0,
    bonusPoints: 0,
    delayPenalties: 0,
    currentScore: 0,

    totalDelay: 0,

    countdown: CONFIG.startingTime,
    level: 1,

    gameOver: false,
    timeUp: false,
    paused: false,
    levelComplete: false,
    level2Unlocked: false,
    level2Screen: false,

    collisionWarning: false,

    message: "Select a train and assign its destination."
};

// ------------------------------------------------------
// 3. RAILWAY NETWORK
// ------------------------------------------------------

const nodes = {
    WEST: { x: 100, y: 220, name: "West Station" },
    J1: { x: 900, y: 220, name: "Junction J1" },
    EAST: { x: 1120, y: 220, name: "East Station" },
    NORTH: { x: 900, y: 100, name: "North Station" },

    LOWER_WEST: { x: 100, y: 450, name: "Cargo Depot" },
    J2: { x: 900, y: 450, name: "Junction J2" },
    LOWER_EAST: { x: 1120, y: 450, name: "Harbor Station" },
    SOUTH: { x: 900, y: 560, name: "South Station" }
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

const graph = {};

Object.keys(nodes).forEach(id => {
    graph[id] = [];
});

connections.forEach(([a, b]) => {
    graph[a].push(b);
    graph[b].push(a);
});

// ------------------------------------------------------
// 4. JUNCTIONS AND SIGNALS
// ------------------------------------------------------

const SIGNAL_STATES = ["RED", "YELLOW", "GREEN"];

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

// ------------------------------------------------------
// 5. TRAIN TYPES
// ------------------------------------------------------

const trainTypes = [
    { type: "Express", color: "#e74c3c", speed: 100 },
    { type: "Passenger", color: "#3498db", speed: 82 },
    { type: "Cargo", color: "#f1c40f", speed: 65 }
];

// ------------------------------------------------------
// 6. DOM HELPERS
// ------------------------------------------------------

function setText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

function showElement(id) {
    const element = document.getElementById(id);

    if (element) {
        element.classList.remove("hidden");
    }
}

function hideElement(id) {
    const element = document.getElementById(id);

    if (element) {
        element.classList.add("hidden");
    }
}

function formatTime(seconds) {
    if (seconds === null || seconds === undefined) {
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

// ------------------------------------------------------
// 7. ROUTE PLANNING
// ------------------------------------------------------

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
                queue.push([...path, next]);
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
    const nextId = train.path[train.pathIndex + 1];

    if (!nextId) {
        return null;
    }

    return getRouteOrientation(
        train.path[train.pathIndex],
        nextId
    );
}

function getRouteDescription(train) {
    if (!train.path.length) {
        return "Destination not assigned";
    }

    return train.path
        .map(id => nodes[id].name)
        .join(" → ");
}

function getNextJunction(train) {
    for (
        let i = train.pathIndex + 1;
        i < train.path.length;
        i++
    ) {
        if (junctions[train.path[i]]) {
            return train.path[i];
        }
    }

    return "None";
}

// ------------------------------------------------------
// 8. TRAIN CREATION
// ------------------------------------------------------

function createTrain(start, typeIndex) {
    const template =
        trainTypes[typeIndex % trainTypes.length];

    const point = nodes[start];

    return {
        id: game.nextTrainId++,

        type: template.type,
        color: template.color,
        speed: template.speed,

        x: point.x,
        y: point.y,

        angle: 0,

        startNode: start,
        currentNode: start,
        destination: null,

        path: [],
        pathIndex: 0,

        moving: false,
        waiting: false,
        waitingAtRed: false,

        delivered: false,
        collision: false,

        reservedJunction: null,

        scheduledArrival: null,
        actualArrival: null,

        redWaitingTime: 0,
        currentDelay: 0,

        delayCounted: false,
        previousWaitingAtRed: false,
        rewardClaimed: false,

        createdAt: game.elapsedTime
    };
}

// ------------------------------------------------------
// 9. LEVEL INITIALIZATION
// ------------------------------------------------------

function resetJunctions() {
    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;
        junction.pendingRed = false;
        junction.signalState = "GREEN";
        junction.selectedRoute = "horizontal";
    });
}

function initializeTrains() {
    game.nextTrainId = 1;

    game.trains = [
        createTrain("WEST", 0),
        createTrain("LOWER_WEST", 1),
        createTrain("NORTH", 2)
    ];

    game.elapsedTime = 0;
    game.lastTime = 0;
    game.spawnTimer = 0;

    game.selectedTrainId = null;

    game.delivered = 0;
    game.onTimeDeliveries = 0;
    game.delayedCount = 0;
    game.collisionEvents = 0;

    game.deliveryPoints = 0;
    game.bonusPoints = 0;
    game.delayPenalties = 0;
    game.currentScore = 0;

    game.totalDelay = 0;

    game.countdown = CONFIG.startingTime;
    game.level = 1;

    game.gameOver = false;
    game.timeUp = false;
    game.paused = false;
    game.levelComplete = false;
    game.level2Unlocked = false;
    game.level2Screen = false;

    game.collisionWarning = false;

    game.message =
        "Three trains are ready. Assign destinations and manage signals.";

    resetJunctions();

    hideElement("victoryPanel");
    hideElement("level2Panel");

    const pauseButton = document.getElementById("pauseBtn");

    if (pauseButton) {
        pauseButton.textContent = "Pause";
        pauseButton.disabled = false;
    }

    updateHUD();
}

// ------------------------------------------------------
// 10. SCHEDULE AND DELAY CALCULATION
// ------------------------------------------------------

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
        CONFIG.scheduleBuffer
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

// ------------------------------------------------------
// 11. ASSIGN TRAIN DESTINATION
// ------------------------------------------------------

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
        game.message = "Choose a different destination.";
        updateHUD();
        return;
    }

    const path = findPath(
        train.currentNode,
        destination
    );

    if (!path || path.length < 2) {
        game.message = "No valid route to this station.";
        updateHUD();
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

    game.message =
        `Train ${train.id}: route assigned to ${nodes[destination].name}.`;

    updateHUD();
}

// ------------------------------------------------------
// 12. JUNCTION SAFETY
// ------------------------------------------------------

function canTrainEnterJunction(train, junction) {
    const requiredRoute =
        getRequiredJunctionRoute(train, junction.id);

    if (!requiredRoute) return false;
    if (junction.signalState === "RED") return false;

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
    Object.values(junctions).forEach(junction => {
        if (
            junction.reservedBy !== train.id &&
            junction.occupiedBy !== train.id
        ) {
            return;
        }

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
    });
}

// ------------------------------------------------------
// 13. SIGNAL AND ROUTE CONTROLS
// ------------------------------------------------------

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
            `${junction.id}: red will apply after the train clears.`;

        updateHUD();
        return;
    }

    junction.signalState = nextState;
    junction.pendingRed = false;

    game.message =
        `${junction.id} signal changed to ${nextState}.`;

    updateHUD();
}

function changeJunctionRoute(junction, route) {
    if (junction.selectedRoute === route) {
        game.message =
            `${junction.id} is already set to ${route}.`;

        updateHUD();
        return;
    }

    if (
        junction.reservedBy !== null ||
        junction.occupiedBy !== null
    ) {
        game.message =
            `${junction.id} is locked until the train clears it.`;

        updateHUD();
        return;
    }

    junction.selectedRoute = route;

    game.message =
        `${junction.id} route changed to ${route.toUpperCase()}.`;

    updateHUD();
}

// ------------------------------------------------------
// 14. COLLISION DETECTION
// ------------------------------------------------------

function isHorizontalTrain(train) {
    return Math.abs(Math.sin(train.angle)) < 0.01;
}

function getTrainBoundsAt(train, x, y) {
    const horizontal = isHorizontalTrain(train);

    const width = horizontal
        ? CONFIG.trainLength
        : CONFIG.trainWidth;

    const height = horizontal
        ? CONFIG.trainWidth
        : CONFIG.trainLength;

    return {
        left: x - width / 2,
        right: x + width / 2,
        top: y - height / 2,
        bottom: y + height / 2
    };
}

function getTrainBounds(train) {
    return getTrainBoundsAt(train, train.x, train.y);
}

function boxesOverlap(a, b) {
    return (
        a.left < b.right &&
        a.right > b.left &&
        a.top < b.bottom &&
        a.bottom > b.top
    );
}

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

        if (
            boxesOverlap(
                proposedBounds,
                getTrainBounds(other)
            )
        ) {
            return false;
        }
    }

    return true;
}

function triggerGameOver(trainA, trainB) {
    if (game.gameOver || game.levelComplete) {
        return;
    }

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
        `Collision detected between Train ${trainA.id} and Train ${trainB.id}.`;

    updateHUD();
}

function checkActualCollisions() {
    const activeTrains = game.trains.filter(
        train => !train.delivered
    );

    for (let i = 0; i < activeTrains.length; i++) {
        for (let j = i + 1; j < activeTrains.length; j++) {
            const a = activeTrains[i];
            const b = activeTrains[j];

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

// ------------------------------------------------------
// 15. TRAIN SPACING
// ------------------------------------------------------

function isSameTrackDirection(a, b) {
    const sameHorizontal =
        Math.abs(a.y - b.y) < 10 &&
        isHorizontalTrain(a) &&
        isHorizontalTrain(b);

    const sameVertical =
        Math.abs(a.x - b.x) < 10 &&
        !isHorizontalTrain(a) &&
        !isHorizontalTrain(b);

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

// ------------------------------------------------------
// 16. TRAIN MOVEMENT
// ------------------------------------------------------

function markWaitingAtJunction(train, junction) {
    train.waiting = true;
    train.waitingAtRed =
        junction.signalState === "RED";

    if (junction.signalState === "RED") {
        game.message =
            `Train ${train.id} stopped at red signal ${junction.id}.`;
    } else {
        const needed =
            getRequiredJunctionRoute(train, junction.id);

        if (junction.selectedRoute !== needed) {
            game.message =
                `Train ${train.id} needs ${needed.toUpperCase()} at ${junction.id}.`;
        } else {
            game.message =
                `Train ${train.id} is waiting for ${junction.id} to clear.`;
        }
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

    const targetId =
        train.path[train.pathIndex + 1];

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

    train.angle =
        Math.abs(dx) >= Math.abs(dy)
            ? (dx >= 0 ? 0 : Math.PI)
            : (dy >= 0 ? Math.PI / 2 : -Math.PI / 2);

    const junction = junctions[targetId];

    if (junction) {
        const approachDistance = Math.hypot(
            train.x - junction.x,
            train.y - junction.y
        );

        if (
            approachDistance <= CONFIG.junctionApproachDistance &&
            !reserveJunction(train, junction)
        ) {
            markWaitingAtJunction(train, junction);
            return;
        }
    }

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

    if (hasTrainAhead(train, nextX, nextY)) {
        train.waiting = true;
        train.waitingAtRed = false;
        return;
    }

    if (!isSafeTrainPosition(train, nextX, nextY)) {
        train.waiting = true;
        train.waitingAtRed = false;

        game.collisionWarning = true;

        game.message =
            `Safety stop: Train ${train.id} is waiting for another train.`;

        return;
    }

    game.collisionWarning = false;

    train.waiting = false;
    train.waitingAtRed = false;

    train.x = nextX;
    train.y = nextY;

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

    const junction = junctions[nodeId];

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

// ------------------------------------------------------
// 17. FINAL SCORE CALCULATION
// ------------------------------------------------------

function calculateDeliveryScore(train) {
    const delay = getTrainDelay(train);

    const safePoints = CONFIG.safeDeliveryPoints;

    const onTimePoints =
        delay <= 0 ? CONFIG.onTimeBonus : 0;

    const delayPenalty =
        delay > 0
            ? Math.min(
                CONFIG.maximumDelayPenalty,
                Math.ceil(delay * 2)
            )
            : 0;

    game.deliveryPoints += safePoints;
    game.bonusPoints += onTimePoints;
    game.delayPenalties += delayPenalty;

    game.currentScore =
        game.deliveryPoints +
        game.bonusPoints -
        game.delayPenalties;

    if (delay <= 0) {
        game.onTimeDeliveries++;
    }

    game.totalDelay += delay;
}

// ------------------------------------------------------
// 18. TRAIN DELIVERY
// ------------------------------------------------------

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

    calculateDeliveryScore(train);

    Object.values(junctions).forEach(junction => {
        if (
            junction.reservedBy === train.id ||
            junction.occupiedBy === train.id
        ) {
            releaseJunction(train, junction);
        }
    });

    if (game.selectedTrainId === train.id) {
        game.selectedTrainId = null;
    }

    if (train.currentDelay <= 0) {
        game.message =
            `Train ${train.id} delivered on time! Delivery and on-time bonus awarded.`;
    } else {
        game.message =
            `Train ${train.id} delivered with a delay. Delay penalty applied.`;
    }

    // Only complete after the required number of deliveries.

    checkLevelCompletion();

    updateHUD();
}

// ------------------------------------------------------
// 19. LEVEL COMPLETION CHECK
// ------------------------------------------------------

function checkLevelCompletion() {
    if (
        game.levelComplete ||
        game.gameOver ||
        game.timeUp
    ) {
        return false;
    }

    const objectiveCompleted =
        game.delivered >= CONFIG.requiredDeliveries;

    const noCollision =
        game.collisionEvents === 0;

    if (!objectiveCompleted || !noCollision) {
        return false;
    }

    completeLevelOne();

    return true;
}

function completeLevelOne() {
    if (
        game.levelComplete ||
        game.gameOver ||
        game.timeUp ||
        game.delivered < CONFIG.requiredDeliveries
    ) {
        return;
    }

    game.levelComplete = true;
    game.level2Unlocked = true;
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
        "LEVEL 1 COMPLETE! All required trains were delivered safely.";

    showVictoryScreen();
    updateHUD();
}

// ------------------------------------------------------
// 20. VICTORY SCREEN AND PERFORMANCE SUMMARY
// ------------------------------------------------------

function showVictoryScreen() {
    if (!game.levelComplete) {
        return;
    }

    setText("finalScoreValue", game.currentScore);

    setText(
        "resultDelivered",
        `${game.delivered} / ${CONFIG.requiredDeliveries}`
    );

    setText(
        "resultOnTime",
        game.onTimeDeliveries
    );

    setText(
        "resultDelayed",
        game.delayedCount
    );

    setText(
        "resultCollisions",
        game.collisionEvents
    );

    setText(
        "resultDelayTime",
        `${game.totalDelay.toFixed(1)}s`
    );

    setText(
        "resultTime",
        formatTime(game.countdown)
    );

    setText(
        "deliveryPointsValue",
        game.deliveryPoints
    );

    setText(
        "onTimeBonusValue",
        `+${game.bonusPoints}`
    );

    setText(
        "delayPenaltyValue",
        `-${game.delayPenalties}`
    );

    showElement("victoryPanel");

    const pauseButton =
        document.getElementById("pauseBtn");

    if (pauseButton) {
        pauseButton.disabled = true;
    }
}

// ------------------------------------------------------
// 21. LEVEL 2 UNLOCK SCREEN
// ------------------------------------------------------

function showLevel2Screen() {
    if (!game.levelComplete || !game.level2Unlocked) {
        return;
    }

    game.level2Screen = true;

    hideElement("victoryPanel");
    showElement("level2Panel");
}

function returnToVictoryScreen() {
    game.level2Screen = false;

    hideElement("level2Panel");
    showElement("victoryPanel");
}

// ------------------------------------------------------
// 22. DELAY MANAGEMENT
// ------------------------------------------------------

function updateDelayManagement(train, deltaTime) {
    if (train.delivered || !train.moving) {
        return;
    }

    if (train.waitingAtRed) {
        train.redWaitingTime += deltaTime;
    }

    train.currentDelay = getTrainDelay(train);

    if (
        train.scheduledArrival !== null &&
        !train.delayCounted &&
        game.elapsedTime > train.scheduledArrival
    ) {
        train.delayCounted = true;
        game.delayedCount++;

        game.message =
            `Train ${train.id} is delayed. Check its route and signals.`;
    }

    if (
        train.previousWaitingAtRed &&
        !train.waitingAtRed &&
        !train.waiting &&
        !train.rewardClaimed
    ) {
        train.rewardClaimed = true;
    }

    train.previousWaitingAtRed =
        train.waitingAtRed;
}

// ------------------------------------------------------
// 23. COUNTDOWN
// ------------------------------------------------------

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
            "TIME UP! Complete the required deliveries before the timer ends.";

        updateHUD();
    }
}

// ------------------------------------------------------
// 24. SPAWN ADDITIONAL TRAINS
// ------------------------------------------------------

function getActiveTrainCount() {
    return game.trains.filter(
        train => !train.delivered
    ).length;
}

function spawnTrain() {
    if (
        getActiveTrainCount() >= CONFIG.maxActiveTrains ||
        game.gameOver ||
        game.timeUp ||
        game.levelComplete
    ) {
        return;
    }

    const starts = [
        "WEST",
        "LOWER_WEST",
        "NORTH"
    ];

    const safeStarts = starts.filter(start => {
        const point = nodes[start];

        return !game.trains.some(train => {
            if (train.delivered) return false;

            return Math.hypot(
                train.x - point.x,
                train.y - point.y
            ) < CONFIG.trainSpacing * 2;
        });
    });

    if (safeStarts.length === 0) {
        return;
    }

    const start =
        safeStarts[
            Math.floor(Math.random() * safeStarts.length)
        ];

    const train = createTrain(
        start,
        game.nextTrainId % trainTypes.length
    );

    game.trains.push(train);

    game.message =
        `New Train ${train.id} arrived at ${nodes[start].name}.`;
}

// ------------------------------------------------------
// 25. MAIN UPDATE
// ------------------------------------------------------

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
        return;
    }

    game.elapsedTime += deltaTime;
    game.spawnTimer += deltaTime;

    if (game.spawnTimer >= CONFIG.spawnInterval) {
        game.spawnTimer = 0;

        if (
            getActiveTrainCount() <
            CONFIG.maxActiveTrains
        ) {
            spawnTrain();
        }
    }

    for (const train of game.trains) {
        if (train.delivered) {
            continue;
        }

        moveTrain(train, deltaTime);

        if (
            game.gameOver ||
            game.levelComplete
        ) {
            return;
        }

        updateDelayManagement(train, deltaTime);
    }

    if (checkActualCollisions()) {
        return;
    }

    game.trains = game.trains.filter(train => {
        if (!train.delivered) {
            return true;
        }

        return (
            game.elapsedTime - train.actualArrival < 4
        );
    });

    updateHUD();
}

// ------------------------------------------------------
// 26. BACKGROUND DRAWING
// ------------------------------------------------------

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

    const trees = [
        [45, 70],
        [180, 90],
        [420, 100],
        [730, 80],
        [1080, 80],
        [60, 560],
        [350, 570],
        [680, 570],
        [1080, 570]
    ];

    trees.forEach(([x, y]) => {
        ctx.fillStyle = "#315d35";

        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#704a2c";
        ctx.fillRect(x - 3, y + 8, 6, 12);
    });
}

// ------------------------------------------------------
// 27. TRACK DRAWING
// ------------------------------------------------------

function drawTrackSegment(a, b) {
    const horizontal =
        Math.abs(b.x - a.x) > Math.abs(b.y - a.y);

    ctx.lineCap = "round";

    ctx.strokeStyle = "#77766e";
    ctx.lineWidth = 45;

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    const length = Math.hypot(
        b.x - a.x,
        b.y - a.y
    );

    const count = Math.max(
        1,
        Math.floor(length / 25)
    );

    ctx.strokeStyle = "#493a2d";
    ctx.lineWidth = 5;

    for (let i = 0; i <= count; i++) {
        const ratio = i / count;

        const x = a.x + (b.x - a.x) * ratio;
        const y = a.y + (b.y - a.y) * ratio;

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
        drawTrackSegment(nodes[a], nodes[b]);
    });
}

// ------------------------------------------------------
// 28. STATION DRAWING
// ------------------------------------------------------

function drawStations() {
    stations.forEach(station => {
        const point = nodes[station.id];

        ctx.fillStyle = "#f5f5f5";

        ctx.fillRect(
            point.x - 36,
            point.y - 43,
            72,
            24
        );

        ctx.strokeStyle = "#273849";
        ctx.lineWidth = 2;

        ctx.strokeRect(
            point.x - 36,
            point.y - 43,
            72,
            24
        );

        ctx.fillStyle = "#172536";
        ctx.font = "bold 10px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            station.name,
            point.x,
            point.y - 28
        );

        ctx.fillStyle = "#f8d15b";

        ctx.beginPath();
        ctx.arc(point.x, point.y, 7, 0, Math.PI * 2);
        ctx.fill();
    });
}

// ------------------------------------------------------
// 29. JUNCTION DRAWING
// ------------------------------------------------------

function getSignalColor(state) {
    return {
        RED: "#ff5555",
        YELLOW: "#ffc857",
        GREEN: "#55e28b"
    }[state] || "#ffffff";
}

function drawJunction(junction) {
    ctx.fillStyle = "#313b47";

    ctx.beginPath();
    ctx.arc(junction.x, junction.y, 18, 0, Math.PI * 2);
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

    ctx.fillStyle = "#202833";

    ctx.fillRect(
        junction.x + 23,
        junction.y - 28,
        17,
        58
    );

    ctx.fillStyle = getSignalColor(junction.signalState);

    ctx.beginPath();
    ctx.arc(
        junction.x + 31.5,
        junction.y - 17,
        6,
        0,
        Math.PI * 2
    );
    ctx.fill();

    ctx.fillStyle = "#606b78";

    [-0, 17].forEach(offset => {
        ctx.beginPath();

        ctx.arc(
            junction.x + 31.5,
            junction.y + offset,
            5,
            0,
            Math.PI * 2
        );

        ctx.fill();
    });

    ctx.fillStyle = "#ffffff";
    ctx.font = "10px Arial";

    ctx.fillText(
        junction.selectedRoute.toUpperCase(),
        junction.x,
        junction.y + 36
    );

    if (junction.pendingRed) {
        ctx.fillStyle = "#ffcccc";

        ctx.fillText(
            "RED PENDING",
            junction.x,
            junction.y + 50
        );
    }
}

function drawJunctions() {
    Object.values(junctions).forEach(drawJunction);
}

// ------------------------------------------------------
// 30. TRAIN DRAWING
// ------------------------------------------------------

function drawTrain(train) {
    ctx.save();

    ctx.translate(train.x, train.y);
    ctx.rotate(train.angle);

    ctx.fillStyle = "rgba(0,0,0,0.25)";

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

    ctx.fillStyle = "#26394a";

    ctx.fillRect(
        CONFIG.trainLength / 2 - 14,
        -CONFIG.trainWidth / 2,
        14,
        CONFIG.trainWidth
    );

    ctx.fillStyle = "#bcecff";

    for (let x = -17; x <= 9; x += 13) {
        ctx.fillRect(x, -7, 9, 14);
    }

    ctx.fillStyle = "#171717";

    ctx.fillRect(-19, -15, 9, 4);
    ctx.fillRect(10, -15, 9, 4);
    ctx.fillRect(-19, 11, 9, 4);
    ctx.fillRect(10, 11, 9, 4);

    ctx.fillStyle = "#fff5a8";

    ctx.fillRect(
        CONFIG.trainLength / 2 - 4,
        -4,
        5,
        8
    );

    ctx.restore();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        `T${train.id}`,
        train.x,
        train.y - 23
    );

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

    if (train.waitingAtRed) {
        ctx.fillStyle = "#ffdddd";
        ctx.font = "bold 11px Arial";

        ctx.fillText(
            "RED WAIT",
            train.x,
            train.y + 32
        );
    } else if (train.waiting && train.moving) {
        ctx.fillStyle = "#ffe19a";
        ctx.font = "bold 11px Arial";

        ctx.fillText(
            "WAITING",
            train.x,
            train.y + 32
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

// ------------------------------------------------------
// 31. GAME MESSAGE
// ------------------------------------------------------

function drawGameMessage() {
    ctx.fillStyle = "rgba(10,20,30,0.88)";
    ctx.fillRect(230, 600, 740, 34);

    if (game.gameOver) {
        ctx.fillStyle = "#ff7777";
    } else if (game.timeUp || game.collisionWarning) {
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
        710
    );
}

// ------------------------------------------------------
// 32. END GAME OVERLAY
// ------------------------------------------------------

function drawEndOverlay() {
    if (
        !game.gameOver &&
        !game.timeUp &&
        !game.paused
    ) {
        return;
    }

    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

    ctx.textAlign = "center";

    if (game.gameOver) {
        ctx.fillStyle = "#ff5555";
        ctx.font = "bold 48px Arial";

        ctx.fillText("GAME OVER", 600, 285);

        ctx.fillStyle = "#ffffff";
        ctx.font = "20px Arial";

        ctx.fillText(
            "A train collision was detected.",
            600,
            325
        );

    } else if (game.timeUp) {
        ctx.fillStyle = "#ffc857";
        ctx.font = "bold 48px Arial";

        ctx.fillText("TIME UP", 600, 285);

        ctx.fillStyle = "#ffffff";
        ctx.font = "20px Arial";

        ctx.fillText(
            `Deliveries completed: ${game.delivered}/${CONFIG.requiredDeliveries}`,
            600,
            325
        );

    } else if (game.paused) {
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 42px Arial";

        ctx.fillText("PAUSED", 600, 305);
    }

    ctx.fillStyle = "#ffffff";
    ctx.font = "18px Arial";

    ctx.fillText(
        "Press Retry Level 1 to play again",
        600,
        375
    );
}

// ------------------------------------------------------
// 33. MAIN DRAW
// ------------------------------------------------------

function draw() {
    drawBackground();
    drawTracks();
    drawStations();
    drawJunctions();
    drawTrains();
    drawGameMessage();
    drawEndOverlay();
}

// ------------------------------------------------------
// 34. GAME STATUS AND HUD
// ------------------------------------------------------

function getGameStatus() {
    if (game.gameOver) return "GAME OVER";
    if (game.timeUp) return "TIME UP";
    if (game.levelComplete) return "LEVEL COMPLETE";
    if (game.paused) return "PAUSED";

    return "RUNNING";
}

function updateStatusStyle() {
    const element = document.getElementById("statusValue");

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

function getJunctionOccupancyText(junction) {
    if (junction.occupiedBy !== null) {
        return `OCCUPIED BY T${junction.occupiedBy}`;
    }

    if (junction.reservedBy !== null) {
        return `RESERVED BY T${junction.reservedBy}`;
    }

    return "CLEAR";
}

function updateHUD() {
    const remaining = Math.max(
        0,
        CONFIG.requiredDeliveries - game.delivered
    );

    const progress = Math.min(
        100,
        (game.delivered / CONFIG.requiredDeliveries) * 100
    );

    setText("scoreValue", game.currentScore);
    setText("timerValue", formatTime(game.countdown));

    setText(
        "deliveredValue",
        `${game.delivered} / ${CONFIG.requiredDeliveries}`
    );

    setText("activeValue", getActiveTrainCount());
    setText("delayedValue", game.delayedCount);
    setText("collisionValue", game.collisionEvents);

    setText("levelValue", game.level);

    setText(
        "objectiveText",
        `Deliver ${CONFIG.requiredDeliveries} trains safely`
    );

    setText(
        "progressText",
        `Completed: ${game.delivered} / ${CONFIG.requiredDeliveries}`
    );

    setText(
        "remainingText",
        `Remaining: ${remaining}`
    );

    const progressBar =
        document.getElementById("objectiveProgress");

    if (progressBar) {
        progressBar.style.width = `${progress}%`;
    }

    updateStatusStyle();

    setText("eventValue", game.message);

    // Junction HUD.

    Object.values(junctions).forEach(junction => {
        const prefix = junction.id.toLowerCase();

        setText(
            `${prefix}SignalValue`,
            junction.signalState
        );

        setText(
            `${prefix}RouteValue`,
            junction.selectedRoute.toUpperCase()
        );

        setText(
            `${prefix}OccupancyValue`,
            getJunctionOccupancyText(junction)
        );
    });

    // Selected train information.

    const selected = game.trains.find(
        train => train.id === game.selectedTrainId
    );

    if (!selected) {
        setText("selectedTrain", "Select a train on the map.");
        setText("destinationInfo", "Destination: —");
        setText("routeInfo", "Route: —");
        setText("nextJunctionInfo", "Next junction: —");
        setText("scheduleInfo", "Scheduled arrival: —");
        setText("actualInfo", "Actual arrival: —");
        setText("waitingInfo", "Red signal waiting: 0.0s");
        setText("delayInfo", "Current delay: 0.0s");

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
        "routeInfo",
        `Route: ${getRouteDescription(selected)}`
    );

    setText(
        "nextJunctionInfo",
        `Next junction: ${getNextJunction(selected)}`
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

// ------------------------------------------------------
// 35. CANVAS CLICK HANDLING
// ------------------------------------------------------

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

    // Select train.

    for (const train of game.trains) {
        if (train.delivered) continue;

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

        if (!selected) return;

        for (const station of stations) {
            const point = nodes[station.id];

            const distance = Math.hypot(
                mouse.x - point.x,
                mouse.y - point.y
            );

            if (distance < 35) {
                assignDestination(selected, station.id);
                return;
            }
        }
    }
});

// ------------------------------------------------------
// 36. SIGNAL BUTTON EVENTS
// ------------------------------------------------------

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
        }
    });
});

// ------------------------------------------------------
// 37. ROUTE BUTTON EVENTS
// ------------------------------------------------------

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
        }
    });
});

// ------------------------------------------------------
// 38. PAUSE AND RESUME
// ------------------------------------------------------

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

// ------------------------------------------------------
// 39. RETRY LEVEL 1
// ------------------------------------------------------

function retryLevelOne() {
    initializeTrains();
}

document.getElementById("restartBtn").addEventListener(
    "click",
    retryLevelOne
);

document.getElementById("retryVictoryBtn").addEventListener(
    "click",
    retryLevelOne
);

// ------------------------------------------------------
// 40. PROCEED TO LEVEL 2
// ------------------------------------------------------

document.getElementById("nextLevelBtn").addEventListener(
    "click",
    showLevel2Screen
);

document.getElementById("backToVictoryBtn").addEventListener(
    "click",
    returnToVictoryScreen
);

// ------------------------------------------------------
// 41. MAIN GAME LOOP
// ------------------------------------------------------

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

// ------------------------------------------------------
// 42. START GAME
// ------------------------------------------------------

function initializeGame() {
    initializeTrains();
    updateHUD();

    requestAnimationFrame(gameLoop);
}

initializeGame();
