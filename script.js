// ======================================================
// G0084: TRAIN NETWORK
// PHASE 08 - COLLISION DETECTION AND SAFETY SYSTEM
// ======================================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const CONFIG = {
    width: 1200,
    height: 650,
    spawnInterval: 12,
    maxActiveTrains: 5,
    trainSpacing: 58,
    approachDistance: 65,
    junctionReleaseDistance: 65,
    collisionPadding: 5
};

const game = {
    lastTime: 0,
    elapsedTime: 0,
    spawnTimer: 0,
    nextTrainId: 1,
    totalSpawned: 0,
    delivered: 0,
    collisionEvents: 0,
    activeCount: 0,
    selectedTrainId: null,
    message: "Select a train and assign a destination.",
    warning: "",
    warningTimer: 0,
    gameOver: false,
    trains: []
};

// ======================================================
// RAILWAY NETWORK
// ======================================================

const nodes = {
    WEST:        { x: 100,  y: 220 },
    J1:          { x: 900,  y: 220 },
    EAST:        { x: 1120, y: 220 },
    NORTH:       { x: 900,  y: 100 },

    LOWER_WEST:  { x: 100,  y: 450 },
    J2:          { x: 900,  y: 450 },
    LOWER_EAST:  { x: 1120, y: 450 },
    SOUTH:       { x: 900,  y: 560 }
};

const connections = [
    ["WEST", "J1"],
    ["J1", "EAST"],
    ["NORTH", "J1"],
    ["LOWER_WEST", "J2"],
    ["J2", "LOWER_EAST"],
    ["J2", "SOUTH"],
    ["J1", "J2"]
];

const stations = [
    { name: "West Station", node: "WEST" },
    { name: "East Station", node: "EAST" },
    { name: "North Station", node: "NORTH" },
    { name: "Cargo Depot", node: "LOWER_WEST" },
    { name: "Harbor Station", node: "LOWER_EAST" },
    { name: "South Station", node: "SOUTH" }
];

const graph = {};

Object.keys(nodes).forEach(node => {
    graph[node] = [];
});

connections.forEach(([a, b]) => {
    graph[a].push(b);
    graph[b].push(a);
});

// ======================================================
// TRAIN TYPES
// ======================================================

const trainTypes = [
    {
        type: "express",
        color: "#e74c3c",
        speed: 105,
        label: "EXP"
    },
    {
        type: "passenger",
        color: "#3498db",
        speed: 85,
        label: "PASS"
    },
    {
        type: "cargo",
        color: "#f1c40f",
        speed: 65,
        label: "CARGO"
    }
];

// ======================================================
// SIGNALS AND JUNCTIONS
// ======================================================

const SIGNAL_STATES = {
    RED: "red",
    YELLOW: "yellow",
    GREEN: "green"
};

const SIGNAL_COLORS = {
    red: "#ff4242",
    yellow: "#ffd447",
    green: "#39e875"
};

const junctions = {
    J1: {
        id: "J1",
        x: nodes.J1.x,
        y: nodes.J1.y,
        selectedRoute: "horizontal",
        signalState: "green",
        reservedBy: null,
        occupiedBy: null,
        pendingRed: false
    },

    J2: {
        id: "J2",
        x: nodes.J2.x,
        y: nodes.J2.y,
        selectedRoute: "horizontal",
        signalState: "green",
        reservedBy: null,
        occupiedBy: null,
        pendingRed: false
    }
};

// ======================================================
// ROUTE PLANNING
// ======================================================

function findPath(start, destination) {
    if (!graph[start] || !graph[destination]) {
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

function getOrientation(from, to) {
    const a = nodes[from];
    const b = nodes[to];

    return Math.abs(a.x - b.x) >= Math.abs(a.y - b.y)
        ? "horizontal"
        : "vertical";
}

function getRequiredRoute(train, junction) {
    const from = train.path[train.pathIndex - 1];
    const to = train.path[train.pathIndex + 1];

    if (!from || !to) return null;

    const incoming = getOrientation(from, junction.id);
    const outgoing = getOrientation(junction.id, to);

    // The route control is based on the direction the train
    // needs to travel through the junction.
    if (incoming !== outgoing) {
        return outgoing;
    }

    return outgoing;
}

// ======================================================
// TRAIN CREATION
// ======================================================

function createTrain(startNode, template) {
    const position = nodes[startNode];

    return {
        id: game.nextTrainId++,
        type: template.type,
        color: template.color,
        label: template.label,
        speed: template.speed,

        x: position.x,
        y: position.y,

        width: 48,
        height: 24,

        angle: 0,
        direction: "horizontal",

        currentNode: startNode,
        destination: null,
        path: [],
        pathIndex: 0,

        moving: false,
        waiting: false,
        delivered: false,
        collision: false,

        reservedJunction: null,
        distanceTravelled: 0
    };
}

function initializeTrains() {
    game.trains = [
        createTrain("WEST", trainTypes[0]),
        createTrain("LOWER_WEST", trainTypes[1]),
        createTrain("NORTH", trainTypes[2])
    ];

    game.totalSpawned = game.trains.length;
    updateCounts();
}

function spawnTrain() {
    if (game.gameOver) return;

    if (game.trains.length >= CONFIG.maxActiveTrains) {
        return;
    }

    const possibleStarts = [
        "WEST",
        "LOWER_WEST",
        "NORTH"
    ];

    const available = possibleStarts.filter(node => {
        return !game.trains.some(train =>
            train.currentNode === node &&
            !train.moving &&
            !train.delivered
        );
    });

    if (available.length === 0) return;

    const start = available[
        Math.floor(Math.random() * available.length)
    ];

    const template = trainTypes[
        game.totalSpawned % trainTypes.length
    ];

    const train = createTrain(start, template);

    game.trains.push(train);
    game.totalSpawned++;

    updateCounts();
}

// ======================================================
// DESTINATION ASSIGNMENT
// ======================================================

function assignDestination(train, station) {
    if (game.gameOver || train.moving) return;

    if (train.currentNode === station.node) {
        game.message = "Choose a different destination.";
        return;
    }

    const path = findPath(train.currentNode, station.node);

    if (!path) {
        game.message = "No valid railway route available.";
        return;
    }

    train.destination = station.node;
    train.path = path;
    train.pathIndex = 0;
    train.moving = true;
    train.waiting = false;

    game.message =
        `Train ${train.id} assigned to ${station.name}.`;
}

// ======================================================
// COLLISION DETECTION
// ======================================================

// Get the correct bounding box for the train's orientation.
function getTrainBounds(train, padding = 0) {
    const horizontal = train.direction === "horizontal";

    const width = horizontal
        ? train.width
        : train.height;

    const height = horizontal
        ? train.height
        : train.width;

    return {
        left: train.x - width / 2 + padding,
        right: train.x + width / 2 - padding,
        top: train.y - height / 2 + padding,
        bottom: train.y + height / 2 - padding
    };
}

// Axis-aligned bounding-box intersection test.
// A small padding reduces false positives from sprite edges.
function boxesOverlap(a, b) {
    return (
        a.left < b.right &&
        a.right > b.left &&
        a.top < b.bottom &&
        a.bottom > b.top
    );
}

function checkActualCollisions() {
    if (game.gameOver) return false;

    const trains = game.trains.filter(train =>
        !train.delivered
    );

    for (let i = 0; i < trains.length; i++) {
        for (let j = i + 1; j < trains.length; j++) {
            const first = trains[i];
            const second = trains[j];

            const firstBounds = getTrainBounds(
                first,
                CONFIG.collisionPadding
            );

            const secondBounds = getTrainBounds(
                second,
                CONFIG.collisionPadding
            );

            if (boxesOverlap(firstBounds, secondBounds)) {
                triggerCollision(first, second);
                return true;
            }
        }
    }

    return false;
}

function triggerCollision(first, second) {
    if (game.gameOver) return;

    first.collision = true;
    second.collision = true;

    first.moving = false;
    second.moving = false;

    game.collisionEvents++;
    game.gameOver = true;

    game.warning =
        `COLLISION: Train ${first.id} and Train ${second.id}`;

    game.message = "GAME OVER - Train collision detected.";

    releaseAllJunctions();

    updateCounts();
}

// ======================================================
// PREDICTIVE SAFETY CHECKS
// ======================================================

// Checks whether a train has another train immediately ahead
// on the same track section. Perpendicular tracks are not
// treated as occupied merely because their coordinates cross.
function hasTrainAhead(train, nextNode) {
    const target = nodes[nextNode];

    const horizontal = Math.abs(target.x - train.x) >=
        Math.abs(target.y - train.y);

    const direction = horizontal
        ? Math.sign(target.x - train.x)
        : Math.sign(target.y - train.y);

    for (const other of game.trains) {
        if (other.id === train.id || other.delivered) continue;

        const sameTrack = horizontal
            ? Math.abs(other.y - train.y) < 12
            : Math.abs(other.x - train.x) < 12;

        if (!sameTrack) continue;

        const distance = horizontal
            ? (other.x - train.x) * direction
            : (other.y - train.y) * direction;

        if (
            distance > 0 &&
            distance < CONFIG.trainSpacing
        ) {
            return true;
        }
    }

    return false;
}

// Predicts whether the train's next movement step would overlap
// another train. This helps stop trains before actual contact.
function wouldOverlapNextStep(train, nextX, nextY) {
    const futureTrain = {
        ...train,
        x: nextX,
        y: nextY
    };

    const futureBounds = getTrainBounds(
        futureTrain,
        CONFIG.collisionPadding
    );

    for (const other of game.trains) {
        if (other.id === train.id || other.delivered) continue;

        const otherBounds = getTrainBounds(
            other,
            CONFIG.collisionPadding
        );

        if (boxesOverlap(futureBounds, otherBounds)) {
            return true;
        }
    }

    return false;
}

// ======================================================
// JUNCTION SAFETY
// ======================================================

function getNextJunction(train) {
    const nextNode = train.path[train.pathIndex + 1];

    if (!nextNode || !junctions[nextNode]) {
        return null;
    }

    return junctions[nextNode];
}

function canEnterJunction(train, junction) {
    if (junction.signalState === SIGNAL_STATES.RED) {
        return false;
    }

    if (junction.reservedBy !== null &&
        junction.reservedBy !== train.id) {
        return false;
    }

    if (junction.occupiedBy !== null &&
        junction.occupiedBy !== train.id) {
        return false;
    }

    const requiredRoute = getRequiredRoute(train, junction);

    if (requiredRoute !== junction.selectedRoute) {
        return false;
    }

    return true;
}

function reserveJunction(train, junction) {
    if (!canEnterJunction(train, junction)) {
        return false;
    }

    junction.reservedBy = train.id;
    train.reservedJunction = junction.id;

    return true;
}

function releaseJunctionForTrain(train) {
    if (!train.reservedJunction) return;

    const junction = junctions[train.reservedJunction];

    if (!junction) {
        train.reservedJunction = null;
        return;
    }

    if (junction.reservedBy === train.id) {
        junction.reservedBy = null;
    }

    if (junction.occupiedBy === train.id) {
        junction.occupiedBy = null;
    }

    if (junction.pendingRed) {
        junction.signalState = SIGNAL_STATES.RED;
        junction.pendingRed = false;
    }

    train.reservedJunction = null;
}

function releaseAllJunctions() {
    Object.values(junctions).forEach(junction => {
        junction.reservedBy = null;
        junction.occupiedBy = null;

        if (junction.pendingRed) {
            junction.signalState = SIGNAL_STATES.RED;
            junction.pendingRed = false;
        }
    });

    game.trains.forEach(train => {
        train.reservedJunction = null;
    });
}

function changeJunctionRoute(junction, route) {
    if (junction.selectedRoute === route) {
        game.message =
            `${junction.id} is already set to ${route}.`;
        return;
    }

    // Do not change the route while a train owns the junction.
    // A train waiting outside the junction does not lock it.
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
    const states = [
        SIGNAL_STATES.RED,
        SIGNAL_STATES.YELLOW,
        SIGNAL_STATES.GREEN
    ];

    const currentIndex = states.indexOf(junction.signalState);
    const nextState = states[(currentIndex + 1) % states.length];

    // A train that already reserved the junction is allowed
    // to clear it. Red then becomes active.
    if (
        nextState === SIGNAL_STATES.RED &&
        (
            junction.reservedBy !== null ||
            junction.occupiedBy !== null
        )
    ) {
        junction.pendingRed = true;
        game.message =
            `${junction.id}: Red will activate after the train clears.`;
        return;
    }

    junction.signalState = nextState;
    junction.pendingRed = false;

    game.message =
        `${junction.id} signal changed to ${nextState.toUpperCase()}.`;
}

// ======================================================
// TRAIN MOVEMENT
// ======================================================

function stopTrain(train, reason) {
    train.waiting = true;

    if (game.warningTimer <= 0) {
        game.warning = reason;
        game.warningTimer = 2;
    }
}

function arriveAtNode(train) {
    const reachedNode = train.path[train.pathIndex + 1];

    train.currentNode = reachedNode;
    train.pathIndex++;

    const junction = junctions[reachedNode];

    if (junction) {
        if (junction.reservedBy !== train.id) {
            stopTrain(
                train,
                `SAFETY STOP: Train ${train.id} has no junction reservation.`
            );
            return;
        }

        junction.occupiedBy = train.id;
    }

    const point = nodes[reachedNode];

    train.x = point.x;
    train.y = point.y;

    if (reachedNode === train.destination) {
        deliverTrain(train);
        return;
    }

    // Release the junction once the train has cleared it.
    if (train.reservedJunction) {
        const reserved = junctions[train.reservedJunction];

        if (reserved && reserved.id === reachedNode) {
            // Keep the reservation while the train is at the
            // junction. It is released after moving away.
        }
    }

    train.waiting = false;
}

function deliverTrain(train) {
    train.delivered = true;
    train.moving = false;

    releaseJunctionForTrain(train);

    game.delivered++;
    game.message = `Train ${train.id} delivered successfully.`;

    updateCounts();
}

function moveTrain(train, deltaTime) {
    if (
        !train.moving ||
        train.delivered ||
        game.gameOver
    ) {
        return;
    }

    const nextNodeName = train.path[train.pathIndex + 1];

    if (!nextNodeName) return;

    const target = nodes[nextNodeName];

    const dx = target.x - train.x;
    const dy = target.y - train.y;
    const distance = Math.hypot(dx, dy);

    if (distance < 1) {
        arriveAtNode(train);
        return;
    }

    train.direction =
        Math.abs(dx) >= Math.abs(dy)
            ? "horizontal"
            : "vertical";

    train.angle = train.direction === "horizontal" ? 0 : Math.PI / 2;

    const junction = getNextJunction(train);

    // Reserve a junction before reaching its entry point.
    if (junction && distance <= CONFIG.approachDistance) {
        if (
            junction.reservedBy !== train.id &&
            junction.occupiedBy !== train.id
        ) {
            if (!reserveJunction(train, junction)) {
                stopTrain(
                    train,
                    `SAFETY WARNING: Train ${train.id} waiting at ${junction.id}.`
                );
                return;
            }
        }
    }

    // Never enter a junction without owning its reservation.
    if (
        junction &&
        distance <= CONFIG.approachDistance &&
        junction.reservedBy !== train.id &&
        junction.occupiedBy !== train.id
    ) {
        stopTrain(
            train,
            `SAFETY STOP: Junction ${junction.id} is unavailable.`
        );
        return;
    }

    if (hasTrainAhead(train, nextNodeName)) {
        stopTrain(
            train,
            `TRACK BLOCKED: Train ${train.id} is waiting for clearance.`
        );
        return;
    }

    let speed = train.speed;

    if (junction && junction.signalState === SIGNAL_STATES.YELLOW) {
        speed *= 0.5;
    }

    const step = Math.min(speed * deltaTime, distance);
    const moveX = (dx / distance) * step;
    const moveY = (dy / distance) * step;

    const nextX = train.x + moveX;
    const nextY = train.y + moveY;

    if (wouldOverlapNextStep(train, nextX, nextY)) {
        stopTrain(
            train,
            `COLLISION WARNING: Train ${train.id} stopped to maintain clearance.`
        );
        return;
    }

    train.x = nextX;
    train.y = nextY;
    train.distanceTravelled += step;
    train.waiting = false;

    // Release a junction after the train has physically cleared it.
    if (train.reservedJunction) {
        const reserved = junctions[train.reservedJunction];

        if (reserved) {
            const clearedDistance = Math.hypot(
                train.x - reserved.x,
                train.y - reserved.y
            );

            if (clearedDistance > CONFIG.junctionReleaseDistance) {
                releaseJunctionForTrain(train);
            }
        }
    }

    if (step >= distance - 0.5) {
        arriveAtNode(train);
    }
}

// ======================================================
// UPDATE
// ======================================================

function updateCounts() {
    game.activeCount = game.trains.filter(train =>
        !train.delivered
    ).length;
}

function update(deltaTime) {
    if (game.gameOver) return;

    game.elapsedTime += deltaTime;
    game.spawnTimer += deltaTime;

    if (game.warningTimer > 0) {
        game.warningTimer -= deltaTime;

        if (game.warningTimer <= 0) {
            game.warning = "";
        }
    }

    if (game.spawnTimer >= CONFIG.spawnInterval) {
        game.spawnTimer = 0;
        spawnTrain();
    }

    for (const train of game.trains) {
        moveTrain(train, deltaTime);

        if (game.gameOver) return;
    }

    // Actual collision check is separate from predictive checks.
    // Only real bounding-box overlap triggers game over.
    checkActualCollisions();

    game.trains = game.trains.filter(train =>
        !train.delivered
    );

    updateCounts();
}

// ======================================================
// DRAW BACKGROUND AND TRACKS
// ======================================================

function drawBackground() {
    ctx.fillStyle = "#527c43";
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

    // Grass texture
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;

    for (let x = 15; x < CONFIG.width; x += 40) {
        for (let y = 15; y < CONFIG.height; y += 40) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 5, y - 3);
            ctx.stroke();
        }
    }

    // Decorative trees
    const trees = [
        [80, 80], [200, 100], [420, 100],
        [500, 350], [700, 100], [1080, 550],
        [350, 550], [80, 550], [1100, 90]
    ];

    trees.forEach(([x, y]) => {
        ctx.fillStyle = "#654321";
        ctx.fillRect(x - 3, y, 6, 15);

        ctx.fillStyle = "#205b32";
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawTrackSegment(a, b) {
    const start = nodes[a];
    const end = nodes[b];

    ctx.lineCap = "butt";

    // Track bed
    ctx.strokeStyle = "#6d6251";
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    // Sleepers
    ctx.strokeStyle = "#3d3025";
    ctx.lineWidth = 3;

    const horizontal = Math.abs(end.x - start.x) >=
        Math.abs(end.y - start.y);

    const length = Math.hypot(
        end.x - start.x,
        end.y - start.y
    );

    for (let d = 0; d <= length; d += 20) {
        const t = d / length;
        const x = start.x + (end.x - start.x) * t;
        const y = start.y + (end.y - start.y) * t;

        ctx.beginPath();

        if (horizontal) {
            ctx.moveTo(x, y - 13);
            ctx.lineTo(x, y + 13);
        } else {
            ctx.moveTo(x - 13, y);
            ctx.lineTo(x + 13, y);
        }

        ctx.stroke();
    }

    // Rails
    ctx.strokeStyle = "#c8cdd2";
    ctx.lineWidth = 4;

    if (horizontal) {
        [-7, 7].forEach(offset => {
            ctx.beginPath();
            ctx.moveTo(start.x, start.y + offset);
            ctx.lineTo(end.x, end.y + offset);
            ctx.stroke();
        });
    } else {
        [-7, 7].forEach(offset => {
            ctx.beginPath();
            ctx.moveTo(start.x + offset, start.y);
            ctx.lineTo(end.x + offset, end.y);
            ctx.stroke();
        });
    }
}

function drawTracks() {
    connections.forEach(([a, b]) => {
        drawTrackSegment(a, b);
    });
}

// ======================================================
// DRAW STATIONS
// ======================================================

function drawStations() {
    stations.forEach(station => {
        const point = nodes[station.node];

        ctx.fillStyle = "#f4f4f4";
        ctx.fillRect(point.x - 30, point.y - 30, 60, 15);

        ctx.strokeStyle = "#263238";
        ctx.lineWidth = 2;
        ctx.strokeRect(point.x - 30, point.y - 30, 60, 15);

        ctx.fillStyle = "#17212d";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";
        ctx.fillText(
            station.name,
            point.x,
            point.y - 39
        );

        ctx.fillStyle = "#f9d342";
        ctx.beginPath();
        ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
        ctx.fill();
    });
}

// ======================================================
// DRAW JUNCTIONS AND SIGNALS
// ======================================================

function drawJunctions() {
    Object.values(junctions).forEach(junction => {
        ctx.fillStyle = "#303a46";
        ctx.beginPath();
        ctx.arc(junction.x, junction.y, 20, 0, Math.PI * 2);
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

        // Reservation indicator
        if (junction.reservedBy !== null) {
            ctx.strokeStyle = "#00e5ff";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(
                junction.x,
                junction.y,
                26,
                0,
                Math.PI * 2
            );
            ctx.stroke();
        }

        // Signal lamp
        ctx.fillStyle = "#17212d";
        ctx.fillRect(
            junction.x + 24,
            junction.y - 30,
            18,
            50
        );

        ctx.fillStyle = SIGNAL_COLORS[junction.signalState];
        ctx.beginPath();
        ctx.arc(
            junction.x + 33,
            junction.y - 17,
            6,
            0,
            Math.PI * 2
        );
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.font = "10px Arial";
        ctx.fillText(
            junction.signalState.toUpperCase(),
            junction.x + 33,
            junction.y + 31
        );

        if (junction.pendingRed) {
            ctx.fillStyle = "#ffb347";
            ctx.font = "bold 10px Arial";
            ctx.fillText(
                "RED PENDING",
                junction.x,
                junction.y + 43
            );
        }
    });
}

// ======================================================
// DRAW TRAIN SPRITES
// ======================================================

function drawTrain(train) {
    ctx.save();
    ctx.translate(train.x, train.y);

    if (train.direction === "vertical") {
        ctx.rotate(Math.PI / 2);
    }

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(-22, -8, 48, 24);

    // Train body
    ctx.fillStyle = train.color;
    ctx.fillRect(-24, -12, 48, 24);

    // Front section
    ctx.fillStyle = "#202a35";
    ctx.fillRect(12, -12, 12, 24);

    // Windows
    ctx.fillStyle = "#bde7f7";
    ctx.fillRect(-15, -8, 9, 7);
    ctx.fillRect(-3, -8, 9, 7);

    // Wheels
    ctx.fillStyle = "#161616";
    ctx.fillRect(-17, 10, 9, 5);
    ctx.fillRect(8, 10, 9, 5);

    // Headlight
    ctx.fillStyle = "#fff4a8";
    ctx.fillRect(21, -4, 4, 8);

    // Train label
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 7px Arial";
    ctx.textAlign = "center";
    ctx.fillText(train.label, 0, 4);

    ctx.restore();

    // Selected train marker
    if (train.id === game.selectedTrainId) {
        ctx.strokeStyle = "#00ffff";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(train.x, train.y, 32, 0, Math.PI * 2);
        ctx.stroke();
    }

    // Waiting indicator
    if (train.waiting) {
        ctx.fillStyle = "#ffdf55";
        ctx.font = "bold 12px Arial";
        ctx.textAlign = "center";
        ctx.fillText("WAIT", train.x, train.y - 28);
    }

    // Actual collision indicator
    if (train.collision) {
        ctx.strokeStyle = "#ff0000";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(train.x, train.y, 35, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function drawTrains() {
    game.trains.forEach(drawTrain);
}

// ======================================================
// CONTROL PANEL
// ======================================================

function drawButton(x, y, width, height, label, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, width, height);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";
    ctx.fillText(label, x + width / 2, y + 17);
}

function drawControlPanel() {
    ctx.fillStyle = "rgba(15,23,42,0.92)";
    ctx.fillRect(15, 15, 290, 170);

    ctx.strokeStyle = "#aab8cc";
    ctx.lineWidth = 1;
    ctx.strokeRect(15, 15, 290, 170);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px Arial";
    ctx.textAlign = "left";
    ctx.fillText("RAILWAY CONTROL PANEL", 28, 38);

    ctx.font = "12px Arial";
    ctx.fillStyle = "#d8e2ef";

    ctx.fillText(
        `Active Trains: ${game.activeCount}`,
        28,
        62
    );

    ctx.fillText(
        `Delivered: ${game.delivered}`,
        28,
        82
    );

    ctx.fillText(
        `Collision Events: ${game.collisionEvents}`,
        28,
        102
    );

    ctx.fillText(
        `Selected Train: ${game.selectedTrainId ?? "None"}`,
        28,
        122
    );

    ctx.fillText(
        `J1: ${junctions.J1.selectedRoute.toUpperCase()}`,
        28,
        145
    );

    ctx.fillText(
        `J2: ${junctions.J2.selectedRoute.toUpperCase()}`,
        160,
        145
    );
}

function drawJunctionControls() {
    // J1 controls
    drawButton(780, 155, 65, 25, "J1 H", "#1769aa");
    drawButton(850, 155, 65, 25, "J1 V", "#1769aa");
    drawButton(920, 155, 80, 25, "J1 SIGNAL", "#596579");

    // J2 controls
    drawButton(780, 485, 65, 25, "J2 H", "#1769aa");
    drawButton(850, 485, 65, 25, "J2 V", "#1769aa");
    drawButton(920, 485, 80, 25, "J2 SIGNAL", "#596579");
}

// ======================================================
// TRAIN INFORMATION
// ======================================================

function drawTrainInfo() {
    const train = game.trains.find(item =>
        item.id === game.selectedTrainId
    );

    if (!train) return;

    ctx.fillStyle = "rgba(15,23,42,0.92)";
    ctx.fillRect(900, 15, 280, 95);

    ctx.strokeStyle = "#aab8cc";
    ctx.strokeRect(900, 15, 280, 95);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "left";
    ctx.fillText(`TRAIN ${train.id}`, 915, 38);

    ctx.font = "12px Arial";
    ctx.fillStyle = "#d8e2ef";

    ctx.fillText(
        `Type: ${train.type.toUpperCase()}`,
        915,
        58
    );

    ctx.fillText(
        `Destination: ${train.destination || "Not assigned"}`,
        915,
        77
    );

    ctx.fillText(
        `Status: ${train.waiting ? "WAITING" : "MOVING"}`,
        915,
        96
    );
}

// ======================================================
// WARNINGS AND GAME OVER
// ======================================================

function drawWarning() {
    if (!game.warning) return;

    ctx.fillStyle = "rgba(130,20,20,0.95)";
    ctx.fillRect(330, 20, 540, 42);

    ctx.strokeStyle = "#ff7777";
    ctx.lineWidth = 2;
    ctx.strokeRect(330, 20, 540, 42);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px Arial";
    ctx.textAlign = "center";
    ctx.fillText(game.warning, 600, 46);
}

function drawGameOver() {
    if (!game.gameOver) return;

    ctx.fillStyle = "rgba(0,0,0,0.78)";
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

    ctx.fillStyle = "#ff4545";
    ctx.font = "bold 48px Arial";
    ctx.textAlign = "center";
    ctx.fillText("GAME OVER", 600, 260);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 20px Arial";
    ctx.fillText("Train collision detected!", 600, 305);

    ctx.font = "16px Arial";
    ctx.fillText(
        `Collision Events: ${game.collisionEvents}`,
        600,
        345
    );

    ctx.fillText(
        `Successful Deliveries: ${game.delivered}`,
        600,
        375
    );

    ctx.fillStyle = "#ffd447";
    ctx.font = "15px Arial";
    ctx.fillText(
        "Refresh the page to start a new game.",
        600,
        425
    );
}

// ======================================================
// DRAW
// ======================================================

function draw() {
    ctx.clearRect(0, 0, CONFIG.width, CONFIG.height);

    drawBackground();
    drawTracks();
    drawStations();
    drawJunctions();
    drawTrains();

    drawControlPanel();
    drawJunctionControls();
    drawTrainInfo();
    drawWarning();
    drawGameOver();
}

// ======================================================
// MOUSE CONTROLS
// ======================================================

function getCanvasPosition(event) {
    const rect = canvas.getBoundingClientRect();

    return {
        x: (event.clientX - rect.left) *
            (CONFIG.width / rect.width),

        y: (event.clientY - rect.top) *
            (CONFIG.height / rect.height)
    };
}

function pointInside(x, y, left, top, width, height) {
    return (
        x >= left &&
        x <= left + width &&
        y >= top &&
        y <= top + height
    );
}

function handleJunctionControls(x, y) {
    // J1 horizontal
    if (pointInside(x, y, 780, 155, 65, 25)) {
        changeJunctionRoute(junctions.J1, "horizontal");
        return true;
    }

    // J1 vertical
    if (pointInside(x, y, 850, 155, 65, 25)) {
        changeJunctionRoute(junctions.J1, "vertical");
        return true;
    }

    // J1 signal
    if (pointInside(x, y, 920, 155, 80, 25)) {
        cycleSignal(junctions.J1);
        return true;
    }

    // J2 horizontal
    if (pointInside(x, y, 780, 485, 65, 25)) {
        changeJunctionRoute(junctions.J2, "horizontal");
        return true;
    }

    // J2 vertical
    if (pointInside(x, y, 850, 485, 65, 25)) {
        changeJunctionRoute(junctions.J2, "vertical");
        return true;
    }

    // J2 signal
    if (pointInside(x, y, 920, 485, 80, 25)) {
        cycleSignal(junctions.J2);
        return true;
    }

    return false;
}

canvas.addEventListener("click", event => {
    if (game.gameOver) return;

    const { x, y } = getCanvasPosition(event);

    if (handleJunctionControls(x, y)) {
        return;
    }

    // Select a train
    for (const train of game.trains) {
        const bounds = getTrainBounds(train, -5);

        if (
            x >= bounds.left &&
            x <= bounds.right &&
            y >= bounds.top &&
            y <= bounds.bottom
        ) {
            game.selectedTrainId = train.id;
            game.message = `Train ${train.id} selected.`;
            return;
        }
    }

    // Assign a destination by clicking a station
    const station = stations.find(item => {
        const point = nodes[item.node];

        return Math.hypot(
            x - point.x,
            y - point.y
        ) < 35;
    });

    if (station && game.selectedTrainId !== null) {
        const train = game.trains.find(item =>
            item.id === game.selectedTrainId
        );

        if (train) {
            assignDestination(train, station);
        }
    }
});

// ======================================================
// MAIN GAME LOOP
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
// START GAME
// ======================================================

function initializeGame() {
    initializeTrains();
    updateCounts();
    requestAnimationFrame(gameLoop);
}

initializeGame();