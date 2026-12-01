"use strict";

// =============================================
// 1. CANVAS AND GAME CONFIGURATION
// =============================================

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

if (!ctx) {
    throw new Error("HTML5 Canvas is not supported.");
}

const CONFIG = {
    width: 1200,
    height: 650,
    spawnInterval: 12,
    maxActiveTrains: 5,
    trainSpacing: 55,
    junctionApproachDistance: 65,
    junctionReleaseDistance: 55
};

const game = {
    lastTime: 0,
    deltaTime: 0,
    elapsedTime: 0,
    spawnTimer: 0,
    nextTrainId: 1,
    totalSpawned: 0,
    delivered: 0,
    activeCount: 0,
    selectedTrainId: null,
    message: "Select a train, then choose its destination."
};

// =============================================
// 2. RAILWAY NETWORK NODES
// =============================================

const nodes = {
    WEST:       { x: 100,  y: 220 },
    J1:         { x: 900,  y: 220 },
    EAST:       { x: 1120, y: 220 },
    NORTH:      { x: 900,  y: 100 },

    LOWER_WEST: { x: 100,  y: 450 },
    J2:         { x: 900,  y: 450 },
    LOWER_EAST: { x: 1120, y: 450 },
    SOUTH:      { x: 900,  y: 560 }
};

// =============================================
// 3. STATIONS
// =============================================

const stations = [
    { id: "WEST", name: "West Station", node: "WEST" },
    { id: "EAST", name: "East Station", node: "EAST" },
    { id: "NORTH", name: "North Station", node: "NORTH" },
    { id: "LOWER_WEST", name: "Cargo Depot", node: "LOWER_WEST" },
    { id: "LOWER_EAST", name: "Harbor Station", node: "LOWER_EAST" },
    { id: "SOUTH", name: "South Station", node: "SOUTH" }
];

// =============================================
// 4. VALID RAILWAY CONNECTIONS
// =============================================

const connections = [
    ["WEST", "J1"],
    ["J1", "EAST"],
    ["NORTH", "J1"],

    ["LOWER_WEST", "J2"],
    ["J2", "LOWER_EAST"],
    ["J2", "SOUTH"],

    ["J1", "J2"]
];

const adjacency = {};

Object.keys(nodes).forEach(id => {
    adjacency[id] = [];
});

connections.forEach(([a, b]) => {
    adjacency[a].push(b);
    adjacency[b].push(a);
});

// =============================================
// 5. SIGNAL CONFIGURATION
// =============================================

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

// Signal order when the player clicks a signal.
const SIGNAL_SEQUENCE = [
    SIGNAL_STATES.RED,
    SIGNAL_STATES.YELLOW,
    SIGNAL_STATES.GREEN
];

// =============================================
// 6. RAILWAY JUNCTIONS
// =============================================

const junctions = {
    J1: {
        id: "J1",
        x: 900,
        y: 220,

        selectedRoute: "horizontal",
        signalState: SIGNAL_STATES.GREEN,

        // Only one train can reserve a junction.
        reservedBy: null,
        occupiedBy: null,

        // Animation timer.
        animationTime: 0
    },

    J2: {
        id: "J2",
        x: 900,
        y: 450,

        selectedRoute: "horizontal",
        signalState: SIGNAL_STATES.GREEN,

        reservedBy: null,
        occupiedBy: null,

        animationTime: 0
    }
};

// =============================================
// 7. CONTROL PANEL POSITIONS
// =============================================

const controls = {
    panel: {
        x: 15,
        y: 15,
        width: 600,
        height: 145
    },

    j1Horizontal: { x: 30, y: 55, width: 105, height: 30 },
    j1Vertical:   { x: 140, y: 55, width: 95, height: 30 },
    j1Signal:     { x: 270, y: 70, radius: 12 },

    j2Horizontal: { x: 30, y: 105, width: 105, height: 30 },
    j2Vertical:   { x: 140, y: 105, width: 95, height: 30 },
    j2Signal:     { x: 270, y: 120, radius: 12 }
};

// =============================================
// 8. TRAIN TYPES
// =============================================

const trainTemplates = [
    {
        type: "express",
        color: "#c93636",
        darkColor: "#812323",
        speed: 105
    },
    {
        type: "passenger",
        color: "#277ac4",
        darkColor: "#174a7b",
        speed: 85
    },
    {
        type: "cargo",
        color: "#e5a329",
        darkColor: "#996716",
        speed: 65
    }
];

let trains = [];

// =============================================
// 9. ROUTE PLANNER - BREADTH FIRST SEARCH
// =============================================

function findPath(startNode, destinationNode) {
    if (!nodes[startNode] || !nodes[destinationNode]) {
        return null;
    }

    const queue = [[startNode]];
    const visited = new Set([startNode]);

    while (queue.length > 0) {
        const path = queue.shift();
        const current = path[path.length - 1];

        if (current === destinationNode) {
            return path;
        }

        for (const neighbor of adjacency[current]) {
            if (!visited.has(neighbor)) {
                visited.add(neighbor);
                queue.push([...path, neighbor]);
            }
        }
    }

    return null;
}

// =============================================
// 10. TRAIN CREATION
// =============================================

function createTrain(startStation, templateIndex) {
    const template =
        trainTemplates[templateIndex % trainTemplates.length];

    const start = nodes[startStation.node];

    const id = `T${String(game.nextTrainId).padStart(2, "0")}`;

    game.nextTrainId++;

    return {
        id,
        type: template.type,

        x: start.x,
        y: start.y,

        color: template.color,
        darkColor: template.darkColor,

        speed: template.speed,
        width: 48,
        height: 25,

        startStation: startStation.id,
        destinationStation: null,

        path: [startStation.node],
        pathIndex: 0,

        active: true,
        delivered: false,
        waiting: true,

        selected: false,
        waitingAtJunction: null
    };
}

// =============================================
// 11. INITIAL TRAINS
// =============================================

function initializeTrains() {
    trains = [];

    const initialStations = [
        "WEST",
        "NORTH",
        "LOWER_WEST"
    ];

    initialStations.forEach((stationId, index) => {
        const station = stations.find(s => s.id === stationId);

        trains.push(createTrain(station, index));
        game.totalSpawned++;
    });

    updateTrainCount();
}

// =============================================
// 12. AUTOMATIC TRAIN SPAWNING
// =============================================

function spawnTrain() {
    if (
        trains.filter(train => train.active).length >=
        CONFIG.maxActiveTrains
    ) {
        return;
    }

    const occupiedStations = new Set(
        trains
            .filter(train => train.active && train.waiting)
            .map(train => train.startStation)
    );

    const availableStation = stations.find(station => {
        return !occupiedStations.has(station.id);
    });

    if (!availableStation) return;

    const train = createTrain(
        availableStation,
        game.nextTrainId
    );

    trains.push(train);
    game.totalSpawned++;

    game.message = `${train.id} is waiting for a destination.`;
}

function updateSpawning(deltaTime) {
    game.spawnTimer += deltaTime;

    if (game.spawnTimer >= CONFIG.spawnInterval) {
        game.spawnTimer = 0;
        spawnTrain();
    }
}

// =============================================
// 13. DESTINATION ASSIGNMENT
// =============================================

function assignDestination(train, destination) {
    if (!train || !train.active) return;

    if (train.startStation === destination.id) {
        game.message = "Choose a different destination station.";
        return;
    }

    if (!train.waiting) {
        game.message = "This train has already started its journey.";
        return;
    }

    const path = findPath(
        train.startStation,
        destination.node
    );

    if (!path || path.length < 2) {
        game.message = "No valid railway path to that station.";
        return;
    }

    train.destinationStation = destination.id;
    train.path = path;
    train.pathIndex = 0;
    train.waiting = false;

    game.message =
        `${train.id}: ${getStationName(train.startStation)} → ${destination.name}`;
}

// =============================================
// 14. ROUTE INFORMATION
// =============================================

function getStationName(stationId) {
    const station = stations.find(s => s.id === stationId);
    return station ? station.name : stationId;
}

function getNextNode(train) {
    return train.path[train.pathIndex + 1] || null;
}

function getNextJunction(train) {
    const nextNode = getNextNode(train);

    return nextNode && junctions[nextNode]
        ? junctions[nextNode]
        : null;
}

function getConnectionOrientation(fromId, toId) {
    const from = nodes[fromId];
    const to = nodes[toId];

    if (!from || !to) return null;

    return Math.abs(from.x - to.x) > Math.abs(from.y - to.y)
        ? "horizontal"
        : "vertical";
}

// =============================================
// 15. SIGNAL ROUTE VALIDATION
// =============================================

function getRequiredJunctionRoute(train, junction) {
    const nextNode = train.path[train.pathIndex + 1];
    const nodeAfterJunction = train.path[train.pathIndex + 2];

    if (nextNode !== junction.id || !nodeAfterJunction) {
        return null;
    }

    return getConnectionOrientation(
        junction.id,
        nodeAfterJunction
    );
}

function isRouteSelected(train, junction) {
    const requiredRoute = getRequiredJunctionRoute(
        train,
        junction
    );

    return requiredRoute !== null &&
        requiredRoute === junction.selectedRoute;
}

// =============================================
// 16. SIGNAL PERMISSION
// =============================================

function isSignalPermissive(junction) {
    return (
        junction.signalState === SIGNAL_STATES.GREEN ||
        junction.signalState === SIGNAL_STATES.YELLOW
    );
}

function canTrainEnterJunction(train, junction) {
    // Red signals never grant new entry permission.
    if (!isSignalPermissive(junction)) {
        return false;
    }

    // The train must follow the selected junction route.
    if (!isRouteSelected(train, junction)) {
        return false;
    }

    // Another train already has the junction reserved.
    if (
        junction.reservedBy !== null &&
        junction.reservedBy !== train.id
    ) {
        return false;
    }

    // Another train is physically occupying the junction.
    if (
        junction.occupiedBy !== null &&
        junction.occupiedBy !== train.id
    ) {
        return false;
    }

    return true;
}

// =============================================
// 17. RESERVE A JUNCTION
// =============================================

function reserveJunction(train, junction) {
    if (junction.reservedBy === train.id) {
        return true;
    }

    if (!canTrainEnterJunction(train, junction)) {
        return false;
    }

    junction.reservedBy = train.id;

    game.message =
        `${train.id} reserved ${junction.id} (${junction.signalState.toUpperCase()}).`;

    return true;
}

// =============================================
// 18. CHANGE JUNCTION ROUTE SAFELY
// =============================================

function hasApproachingTrain(junction) {
    return trains.some(train => {
        if (!train.active || train.waiting) return false;

        if (junction.reservedBy === train.id) return true;

        const nextNode = getNextNode(train);

        if (nextNode !== junction.id) return false;

        const distance = Math.hypot(
            junction.x - train.x,
            junction.y - train.y
        );

        return distance <= CONFIG.junctionApproachDistance + 10;
    });
}

function changeJunctionRoute(junction, route) {
    if (junction.selectedRoute === route) {
        game.message = `${junction.id} is already set to ${route}.`;
        return;
    }

    // Never switch while a train has reserved or occupies the junction.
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
// =============================================
// 19. CYCLE SIGNAL STATE
// =============================================

function cycleSignal(junction) {
    const currentIndex = SIGNAL_SEQUENCE.indexOf(
        junction.signalState
    );

    const nextIndex =
        (currentIndex + 1) % SIGNAL_SEQUENCE.length;

    const nextState = SIGNAL_SEQUENCE[nextIndex];

    // Do not cancel permission for a train already
    // reserved to clear the junction.
    if (
        nextState === SIGNAL_STATES.RED &&
        junction.reservedBy !== null
    ) {
        game.message =
            `${junction.id}: train is clearing the junction. Red will apply after it exits.`;

        junction.pendingRed = true;
        return;
    }

    junction.signalState = nextState;
    junction.pendingRed = false;

    game.message =
        `${junction.id} signal changed to ${nextState.toUpperCase()}.`;
}

// =============================================
// 20. TRAIN SPACING
// =============================================

function hasTrainAhead(train, targetX, targetY) {
    return trains.some(other => {
        if (!other.active || other.id === train.id) {
            return false;
        }

        const sameHorizontalTrack =
            Math.abs(other.y - targetY) < 8 &&
            Math.abs(train.y - targetY) < 8;

        const sameVerticalTrack =
            Math.abs(other.x - targetX) < 8 &&
            Math.abs(train.x - targetX) < 8;

        if (!sameHorizontalTrack && !sameVerticalTrack) {
            return false;
        }

        const distance = Math.hypot(
            other.x - train.x,
            other.y - train.y
        );

        return distance < CONFIG.trainSpacing;
    });
}

// =============================================
// 21. RELEASE JUNCTION RESERVATION
// =============================================

function releaseJunction(junction, train) {
    if (junction.reservedBy !== train.id) return;

    junction.reservedBy = null;
    junction.occupiedBy = null;

    if (junction.pendingRed) {
        junction.signalState = SIGNAL_STATES.RED;
        junction.pendingRed = false;
    }

    game.message = `${junction.id} is clear.`;
}

// =============================================
// 22. UPDATE JUNCTION OCCUPANCY
// =============================================

function updateJunctionOccupancy() {
    Object.values(junctions).forEach(junction => {
        const train = trains.find(item =>
            item.id === junction.reservedBy && item.active
        );

        if (!train) {
            junction.reservedBy = null;
            junction.occupiedBy = null;

            if (junction.pendingRed) {
                junction.signalState = SIGNAL_STATES.RED;
                junction.pendingRed = false;
            }

            return;
        }

        const distance = Math.hypot(
            train.x - junction.x,
            train.y - junction.y
        );

        if (distance <= 30) {
            junction.occupiedBy = train.id;
        }

        if (
            junction.occupiedBy === train.id &&
            distance > CONFIG.junctionReleaseDistance
        ) {
            releaseJunction(junction, train);
        }
    });
}

// =============================================
// 23. TRAIN MOVEMENT
// =============================================

function updateTrainMovement(deltaTime) {
    trains.forEach(train => {
        if (!train.active || train.waiting) return;

        moveTrain(train, deltaTime);
    });

    updateJunctionOccupancy();
    updateTrainCount();
}

function moveTrain(train, deltaTime) {
    const nextNodeId = getNextNode(train);

    if (!nextNodeId) {
        deliverTrain(train);
        return;
    }

    const target = nodes[nextNodeId];

    const dx = target.x - train.x;
    const dy = target.y - train.y;
    const distance = Math.hypot(dx, dy);

    if (distance < 1) {
        arriveAtNode(train, nextNodeId);
        return;
    }

    const nextJunction = getNextJunction(train);

    let speedMultiplier = 1;

    if (nextJunction) {
        const canEnter = canTrainEnterJunction(
            train,
            nextJunction
        );

        // Reserve the junction before reaching it.
        if (
            distance <= CONFIG.junctionApproachDistance &&
            !reserveJunction(train, nextJunction)
        ) {
            train.waitingAtJunction = nextJunction.id;
            return;
        }

        // Stop before the junction if permission is unavailable.
        if (
            !canEnter &&
            nextJunction.reservedBy !== train.id
        ) {
            const safeDistance = CONFIG.junctionApproachDistance;

            if (distance <= safeDistance) {
                const allowedMovement = Math.max(
                    0,
                    distance - safeDistance
                );

                if (allowedMovement > 0) {
                    const stopX =
                        train.x + (dx / distance) * allowedMovement;

                    const stopY =
                        train.y + (dy / distance) * allowedMovement;

                    if (!hasTrainAhead(train, stopX, stopY)) {
                        train.x = stopX;
                        train.y = stopY;
                    }
                }

                train.waitingAtJunction = nextJunction.id;
                return;
            }
        }

        // Yellow means proceed cautiously at reduced speed.
        if (
            nextJunction.signalState === SIGNAL_STATES.YELLOW
        ) {
            speedMultiplier = 0.5;
        }
    }

    train.waitingAtJunction = null;

    const movement = Math.min(
        train.speed * speedMultiplier * deltaTime,
        distance
    );

    const nextX = train.x + (dx / distance) * movement;
    const nextY = train.y + (dy / distance) * movement;

    if (hasTrainAhead(train, nextX, nextY)) {
        return;
    }

    train.x = nextX;
    train.y = nextY;

    if (distance <= movement + 1) {
        train.x = target.x;
        train.y = target.y;

        arriveAtNode(train, nextNodeId);
    }
}

// =============================================
// 24. ARRIVE AT NODE
// =============================================

function arriveAtNode(train, nodeId) {
    train.pathIndex++;

    if (junctions[nodeId]) {
        const junction = junctions[nodeId];

        // The train must own the reservation to occupy it.
        if (
            junction.reservedBy !== train.id &&
            junction.occupiedBy !== train.id
        ) {
            train.pathIndex--;
            return;
        }

        junction.occupiedBy = train.id;
    }

    if (nodeId === train.destinationStation) {
        deliverTrain(train);
    }
}

// =============================================
// 25. TRAIN DELIVERY
// =============================================

function deliverTrain(train) {
    if (train.delivered) return;

    train.active = false;
    train.delivered = true;

    Object.values(junctions).forEach(junction => {
        if (junction.reservedBy === train.id) {
            releaseJunction(junction, train);
        }
    });

    game.delivered++;

    game.message =
        `${train.id} delivered to ${getStationName(train.destinationStation)}!`;

    if (game.selectedTrainId === train.id) {
        game.selectedTrainId = null;
    }
}

function removeDeliveredTrains() {
    trains = trains.filter(train => !train.delivered);
}

// =============================================
// 26. COUNTERS AND MAIN UPDATE
// =============================================

function updateTrainCount() {
    game.activeCount = trains.filter(
        train => train.active
    ).length;
}

function update(deltaTime) {
    game.elapsedTime += deltaTime;

    Object.values(junctions).forEach(junction => {
        junction.animationTime += deltaTime;
    });

    updateTrainMovement(deltaTime);
    updateSpawning(deltaTime);
    updateJunctionOccupancy();
    removeDeliveredTrains();
    updateTrainCount();
}

// =============================================
// 27. DRAW BACKGROUND
// =============================================

function drawBackground() {
    ctx.fillStyle = "#527c43";
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;

    for (let i = 0; i < 110; i++) {
        const x = (i * 137) % CONFIG.width;
        const y = (i * 83) % CONFIG.height;

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 5, y - 4);
        ctx.stroke();
    }
}

// =============================================
// 28. DRAW TRACKS
// =============================================

function drawTracks() {
    connections.forEach(([a, b]) => {
        const start = nodes[a];
        const end = nodes[b];

        ctx.strokeStyle = "#484848";
        ctx.lineWidth = 40;
        ctx.lineCap = "square";

        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();

        drawSleepers(start, end);

        ctx.strokeStyle = "#d9d9d9";
        ctx.lineWidth = 4;

        ctx.beginPath();
        ctx.moveTo(start.x, start.y - 12);
        ctx.lineTo(end.x, end.y - 12);

        ctx.moveTo(start.x, start.y + 12);
        ctx.lineTo(end.x, end.y + 12);

        ctx.stroke();
    });
}

function drawSleepers(start, end) {
    ctx.fillStyle = "#b9b9b9";

    const distance = Math.hypot(
        end.x - start.x,
        end.y - start.y
    );

    const count = Math.max(1, Math.floor(distance / 30));

    for (let i = 0; i <= count; i++) {
        const t = i / count;

        const x = start.x + (end.x - start.x) * t;
        const y = start.y + (end.y - start.y) * t;

        if (Math.abs(end.x - start.x) > 0) {
            ctx.fillRect(x - 3, y - 21, 6, 42);
        } else {
            ctx.fillRect(x - 21, y - 3, 42, 6);
        }
    }
}

// =============================================
// 29. DRAW ROUTE HIGHLIGHT
// =============================================

function drawSelectedRoute() {
    const train = trains.find(item =>
        item.id === game.selectedTrainId && item.active
    );

    if (!train || train.waiting || train.path.length < 2) {
        return;
    }

    ctx.save();

    ctx.strokeStyle = "#42e7ff";
    ctx.lineWidth = 7;
    ctx.globalAlpha = 0.8;
    ctx.setLineDash([12, 8]);

    ctx.beginPath();

    for (let i = train.pathIndex; i < train.path.length; i++) {
        const point = nodes[train.path[i]];

        if (i === train.pathIndex) {
            ctx.moveTo(train.x, train.y);
        } else {
            ctx.lineTo(point.x, point.y);
        }
    }

    ctx.stroke();
    ctx.restore();
}

// =============================================
// 30. DRAW STATIONS
// =============================================

function drawStations() {
    stations.forEach(station => {
        const point = nodes[station.node];

        const selectedTrain = trains.find(train =>
            train.id === game.selectedTrainId && train.active
        );

        const isDestination =
            selectedTrain &&
            selectedTrain.waiting &&
            station.id !== selectedTrain.startStation;

        ctx.fillStyle = isDestination ? "#ffe66b" : "#f1f1f1";
        ctx.fillRect(
            point.x - 48,
            point.y - 38,
            96,
            25
        );

        ctx.fillStyle = "#263c52";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            station.name,
            point.x,
            point.y - 21
        );

        ctx.fillStyle = isDestination ? "#ffe66b" : "#ffffff";

        ctx.beginPath();
        ctx.arc(point.x, point.y, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#273b4b";
        ctx.lineWidth = 2;
        ctx.stroke();
    });
}

// =============================================
// 31. DRAW JUNCTIONS AND SIGNAL LIGHTS
// =============================================

function drawJunctions() {
    Object.values(junctions).forEach(junction => {
        const occupied = junction.occupiedBy !== null;
        const color = SIGNAL_COLORS[junction.signalState];

        ctx.fillStyle = occupied ? "#c18a1e" : "#333333";

        ctx.fillRect(
            junction.x - 25,
            junction.y - 25,
            50,
            50
        );

        ctx.strokeStyle = occupied ? "#ffe36b" : "#eeeeee";
        ctx.lineWidth = 3;

        ctx.strokeRect(
            junction.x - 25,
            junction.y - 25,
            50,
            50
        );

        // Highlight the selected route.
        ctx.fillStyle = junction.selectedRoute === "horizontal"
            ? "#42e7ff"
            : "#ffdc58";

        ctx.fillRect(
            junction.x - 19,
            junction.y - 5,
            38,
            10
        );

        if (junction.selectedRoute === "vertical") {
            ctx.fillRect(
                junction.x - 5,
                junction.y - 19,
                10,
                38
            );
        }

        // Junction label.
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            occupied
                ? `${junction.id}: BUSY`
                : junction.reservedBy
                    ? `${junction.id}: RESERVED`
                    : `${junction.id}: CLEAR`,
            junction.x,
            junction.y - 35
        );

        drawAnimatedSignal(junction, color);
    });
}

// =============================================
// 32. ANIMATED SIGNAL
// =============================================

function drawAnimatedSignal(junction, color) {
    const pulse = 0.5 + Math.sin(
        junction.animationTime * 4
    ) * 0.5;

    const x = junction.x + 38;
    const y = junction.y - 30;

    ctx.save();

    // Light glow animation.
    ctx.globalAlpha = 0.15 + pulse * 0.25;
    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.arc(x, y, 17 + pulse * 4, 0, Math.PI * 2);
    ctx.fill();

    // Main signal lamp.
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#202020";

    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
}

// =============================================
// 33. DRAW TRAIN SPRITES
// =============================================

function drawTrains() {
    trains.forEach(train => {
        if (train.active) {
            drawTrain(train);
        }
    });
}

function drawTrain(train) {
    const selected = train.id === game.selectedTrainId;
    const nextNodeId = getNextNode(train);

    let angle = 0;

    if (nextNodeId) {
        const target = nodes[nextNodeId];

        angle = Math.atan2(
            target.y - train.y,
            target.x - train.x
        );
    }

    ctx.save();

    ctx.translate(train.x, train.y);
    ctx.rotate(angle);

    if (selected) {
        ctx.strokeStyle = "#42e7ff";
        ctx.lineWidth = 3;

        ctx.beginPath();
        ctx.ellipse(0, 0, 34, 23, 0, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(-24, -9, 50, 25);

    ctx.fillStyle = train.darkColor;
    ctx.fillRect(-24, -12, 48, 24);

    ctx.fillStyle = train.color;
    ctx.fillRect(-21, -11, 42, 19);

    ctx.fillStyle = "#bdeaff";

    for (let x = -14; x <= 9; x += 12) {
        ctx.fillRect(x, -7, 8, 7);
    }

    ctx.fillStyle = "#202020";

    ctx.beginPath();
    ctx.arc(-15, 12, 4, 0, Math.PI * 2);
    ctx.arc(15, 12, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff4a3";

    ctx.beginPath();
    ctx.arc(23, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";

    ctx.fillText(train.id, train.x, train.y - 24);
}

// =============================================
// 34. DRAW CONTROL PANEL
// =============================================

function drawControlPanel() {
    ctx.fillStyle = "rgba(15, 29, 45, 0.97)";

    ctx.fillRect(
        controls.panel.x,
        controls.panel.y,
        controls.panel.width,
        controls.panel.height
    );

    ctx.strokeStyle = "#8ba5bd";
    ctx.lineWidth = 2;

    ctx.strokeRect(
        controls.panel.x,
        controls.panel.y,
        controls.panel.width,
        controls.panel.height
    );

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px Arial";
    ctx.textAlign = "left";

    ctx.fillText("RAILWAY SIGNAL CONTROL", 30, 38);

    drawButton(
        controls.j1Horizontal,
        "J1 HORIZONTAL",
        junctions.J1.selectedRoute === "horizontal"
            ? "#087e9d" : "#45576a"
    );

    drawButton(
        controls.j1Vertical,
        "J1 VERTICAL",
        junctions.J1.selectedRoute === "vertical"
            ? "#a77b16" : "#45576a"
    );

    drawSignalButton(controls.j1Signal, junctions.J1);

    drawButton(
        controls.j2Horizontal,
        "J2 HORIZONTAL",
        junctions.J2.selectedRoute === "horizontal"
            ? "#087e9d" : "#45576a"
    );

    drawButton(
        controls.j2Vertical,
        "J2 VERTICAL",
        junctions.J2.selectedRoute === "vertical"
            ? "#a77b16" : "#45576a"
    );

    drawSignalButton(controls.j2Signal, junctions.J2);

    ctx.fillStyle = "#dce7f1";
    ctx.font = "10px Arial";

    ctx.fillText(
        "Click a signal lamp to cycle RED → YELLOW → GREEN.",
        330,
        75
    );

    ctx.fillText(
        "Route changes are locked while trains approach or occupy a junction.",
        330,
        95
    );

    ctx.fillStyle = "#b8c8d8";
    ctx.fillText(
        "Yellow permits cautious movement at reduced speed.",
        330,
        115
    );
}

// =============================================
// 35. DRAW ROUTE BUTTON
// =============================================

function drawButton(button, text, color) {
    ctx.fillStyle = color;

    ctx.fillRect(
        button.x,
        button.y,
        button.width,
        button.height
    );

    ctx.strokeStyle = "#d7e2ed";
    ctx.lineWidth = 1;

    ctx.strokeRect(
        button.x,
        button.y,
        button.width,
        button.height
    );

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 9px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        text,
        button.x + button.width / 2,
        button.y + 19
    );
}

// =============================================
// 36. DRAW CLICKABLE SIGNAL BUTTON
// =============================================

function drawSignalButton(position, junction) {
    const color = SIGNAL_COLORS[junction.signalState];

    const pulse = 0.5 + Math.sin(
        junction.animationTime * 4
    ) * 0.5;

    ctx.save();

    ctx.globalAlpha = 0.15 + pulse * 0.2;
    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.arc(
        position.x,
        position.y,
        position.radius + 7,
        0,
        Math.PI * 2
    );
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = "#222222";

    ctx.beginPath();
    ctx.arc(
        position.x,
        position.y,
        position.radius + 3,
        0,
        Math.PI * 2
    );
    ctx.fill();

    ctx.fillStyle = color;

    ctx.beginPath();
    ctx.arc(
        position.x,
        position.y,
        position.radius,
        0,
        Math.PI * 2
    );
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 10px Arial";
    ctx.textAlign = "left";

    ctx.fillText(
        `${junction.id}: ${junction.signalState.toUpperCase()}`,
        position.x + 20,
        position.y + 4
    );
}

// =============================================
// 37. DRAW TRAIN INFORMATION
// =============================================

function drawTrainInformation() {
    const x = 790;
    const y = 15;
    const width = 395;
    const height = 145;

    ctx.fillStyle = "rgba(15, 29, 45, 0.96)";
    ctx.fillRect(x, y, width, height);

    ctx.strokeStyle = "#8ba5bd";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, height);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px Arial";
    ctx.textAlign = "left";

    ctx.fillText("TRAIN ROUTE INFORMATION", x + 13, y + 23);

    const selected = trains.find(train =>
        train.id === game.selectedTrainId && train.active
    );

    if (!selected) {
        ctx.fillStyle = "#c6d5e4";
        ctx.font = "12px Arial";

        ctx.fillText("No train selected.", x + 13, y + 55);
        ctx.fillText("Click a train to plan its journey.", x + 13, y + 78);

        return;
    }

    ctx.font = "12px Arial";
    ctx.fillStyle = "#ffffff";

    ctx.fillText(`Train: ${selected.id}`, x + 13, y + 47);

    ctx.fillText(
        `From: ${getStationName(selected.startStation)}`,
        x + 13,
        y + 66
    );

    ctx.fillText(
        `Destination: ${selected.destinationStation
            ? getStationName(selected.destinationStation)
            : "Not selected"}`,
        x + 13,
        y + 85
    );

    ctx.fillText(
        `Path: ${selected.path.join(" → ")}`,
        x + 13,
        y + 104
    );

    ctx.fillStyle = selected.waiting
        ? "#ffdf65"
        : "#68ed9a";

    ctx.fillText(
        selected.waiting
            ? "STATUS: WAITING FOR ROUTE"
            : selected.waitingAtJunction
                ? `STATUS: WAITING AT ${selected.waitingAtJunction}`
                : "STATUS: JOURNEY IN PROGRESS",
        x + 13,
        y + 128
    );
}

// =============================================
// 38. DRAW GAME STATISTICS
// =============================================

function drawStatistics() {
    ctx.fillStyle = "rgba(15, 29, 45, 0.94)";
    ctx.fillRect(15, 590, 770, 43);

    ctx.font = "12px Arial";
    ctx.textAlign = "left";

    ctx.fillStyle = "#ffffff";
    ctx.fillText(`Active: ${game.activeCount}`, 28, 616);
    ctx.fillText(`Delivered: ${game.delivered}`, 125, 616);
    ctx.fillText(`Spawned: ${game.totalSpawned}`, 245, 616);

    ctx.fillStyle = "#a9e6ff";

    ctx.fillText(
        game.message.slice(0, 75),
        370,
        616
    );
}

// =============================================
// 39. DRAW COMPLETE GAME
// =============================================

function draw() {
    ctx.clearRect(0, 0, CONFIG.width, CONFIG.height);

    drawBackground();
    drawTracks();
    drawSelectedRoute();
    drawStations();
    drawJunctions();
    drawTrains();
    drawControlPanel();
    drawTrainInformation();
    drawStatistics();
}

// =============================================
// 40. MOUSE INTERACTION HELPERS
// =============================================

function insideButton(x, y, button) {
    return (
        x >= button.x &&
        x <= button.x + button.width &&
        y >= button.y &&
        y <= button.y + button.height
    );
}

function clickedSignal(x, y, signal) {
    return Math.hypot(
        x - signal.x,
        y - signal.y
    ) <= signal.radius + 9;
}

// =============================================
// 41. JUNCTION CONTROL INTERACTION
// =============================================

function handleControlClick(x, y) {
    if (insideButton(x, y, controls.j1Horizontal)) {
        changeJunctionRoute(junctions.J1, "horizontal");
        return true;
    }

    if (insideButton(x, y, controls.j1Vertical)) {
        changeJunctionRoute(junctions.J1, "vertical");
        return true;
    }

    if (clickedSignal(x, y, controls.j1Signal)) {
        cycleSignal(junctions.J1);
        return true;
    }

    if (insideButton(x, y, controls.j2Horizontal)) {
        changeJunctionRoute(junctions.J2, "horizontal");
        return true;
    }

    if (insideButton(x, y, controls.j2Vertical)) {
        changeJunctionRoute(junctions.J2, "vertical");
        return true;
    }

    if (clickedSignal(x, y, controls.j2Signal)) {
        cycleSignal(junctions.J2);
        return true;
    }

    return false;
}

// =============================================
// 42. SELECT TRAIN
// =============================================

function selectTrainAt(x, y) {
    const clickedTrain = trains.find(train => {
        return train.active &&
            Math.hypot(train.x - x, train.y - y) <= 32;
    });

    if (!clickedTrain) return false;

    game.selectedTrainId = clickedTrain.id;

    game.message = clickedTrain.waiting
        ? `${clickedTrain.id} selected. Choose a destination.`
        : `${clickedTrain.id} is already travelling.`;

    return true;
}

// =============================================
// 43. SELECT DESTINATION
// =============================================

function selectDestinationAt(x, y) {
    const station = stations.find(item => {
        const point = nodes[item.node];

        return Math.hypot(
            point.x - x,
            point.y - y
        ) <= 28;
    });

    if (!station) return false;

    const selectedTrain = trains.find(train =>
        train.id === game.selectedTrainId && train.active
    );

    if (!selectedTrain) {
        game.message = "Select a train first.";
        return true;
    }

    assignDestination(selectedTrain, station);

    return true;
}

// =============================================
// 44. MAIN CANVAS CLICK HANDLER
// =============================================

function handleCanvasClick(event) {
    const rect = canvas.getBoundingClientRect();

    const scaleX = CONFIG.width / rect.width;
    const scaleY = CONFIG.height / rect.height;

    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;

    if (handleControlClick(x, y)) return;

    if (selectTrainAt(x, y)) return;

    if (selectDestinationAt(x, y)) return;
}

canvas.addEventListener("click", handleCanvasClick);

// =============================================
// 45. RESPONSIVE CANVAS
// =============================================

function resizeCanvas() {
    const availableWidth = canvas.parentElement.clientWidth;

    const scale = Math.min(
        availableWidth / CONFIG.width,
        1
    );

    canvas.style.width = `${CONFIG.width * scale}px`;
    canvas.style.height = `${CONFIG.height * scale}px`;
}

// =============================================
// 46. GAME LOOP
// =============================================

function gameLoop(timestamp) {
    if (game.lastTime === 0) {
        game.lastTime = timestamp;
    }

    game.deltaTime = Math.min(
        (timestamp - game.lastTime) / 1000,
        0.05
    );

    game.lastTime = timestamp;

    update(game.deltaTime);
    draw();

    requestAnimationFrame(gameLoop);
}

// =============================================
// 47. START GAME
// =============================================

window.addEventListener("resize", resizeCanvas);

window.addEventListener("DOMContentLoaded", () => {
    try {
        canvas.width = CONFIG.width;
        canvas.height = CONFIG.height;

        resizeCanvas();
        initializeTrains();

        console.log("G0084 Phase 7 initialized successfully.");

        requestAnimationFrame(gameLoop);
    } catch (error) {
        console.error("Game initialization failed:", error);
    }
});