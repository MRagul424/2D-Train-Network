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
    trainSpacing: 55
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
// 2. RAILWAY STATIONS AND NETWORK NODES
// =============================================

// Each node represents a valid point on the railway.

const nodes = {
    WEST:  { x: 100,  y: 220 },
    J1:    { x: 900,  y: 220 },
    EAST:  { x: 1120, y: 220 },

    NORTH: { x: 900,  y: 100 },

    LOWER_WEST: { x: 100,  y: 450 },
    J2:          { x: 900,  y: 450 },
    LOWER_EAST:  { x: 1120, y: 450 },

    SOUTH: { x: 900, y: 560 }
};

const stations = [
    { id: "WEST", name: "West Station", node: "WEST" },
    { id: "EAST", name: "East Station", node: "EAST" },
    { id: "NORTH", name: "North Station", node: "NORTH" },
    { id: "LOWER_WEST", name: "Cargo Depot", node: "LOWER_WEST" },
    { id: "LOWER_EAST", name: "Harbor Station", node: "LOWER_EAST" },
    { id: "SOUTH", name: "South Station", node: "SOUTH" }
];

// =============================================
// 3. VALID RAILWAY CONNECTIONS
// =============================================

// These are the only permitted railway connections.
// The route planner cannot use disconnected tracks.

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
// 4. JUNCTION CONTROLS
// =============================================

const junctions = {
    J1: {
        id: "J1",
        x: 900,
        y: 220,
        selectedRoute: "horizontal",
        signalGreen: true,
        occupiedBy: null,
        radius: 42
    },

    J2: {
        id: "J2",
        x: 900,
        y: 450,
        selectedRoute: "horizontal",
        signalGreen: true,
        occupiedBy: null,
        radius: 42
    }
};

// =============================================
// 5. CONTROL PANEL POSITIONS
// =============================================

const controls = {
    panel: {
        x: 15,
        y: 15,
        width: 345,
        height: 145
    },

    j1Horizontal: { x: 385, y: 30, width: 95, height: 30 },
    j1Vertical:   { x: 485, y: 30, width: 85, height: 30 },
    j1Signal:     { x: 590, y: 45, radius: 11 },

    j2Horizontal: { x: 385, y: 95, width: 95, height: 30 },
    j2Vertical:   { x: 485, y: 95, width: 85, height: 30 },
    j2Signal:     { x: 590, y: 110, radius: 11 }
};

// =============================================
// 6. TRAIN DATA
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
// 7. ROUTE PLANNER
// =============================================

// Breadth-first search finds a valid path
// between two connected stations.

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
// 8. CREATE TRAIN
// =============================================

function createTrain(startStation, templateIndex) {
    const template = trainTemplates[
        templateIndex % trainTemplates.length
    ];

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

        // A train must be assigned a destination before moving.
        selected: false
    };
}

// =============================================
// 9. INITIAL TRAIN CREATION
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
// 10. AUTOMATIC TRAIN SPAWNING
// =============================================

function spawnTrain() {
    if (trains.filter(t => t.active).length >= CONFIG.maxActiveTrains) {
        return;
    }

    const occupiedStations = new Set(
        trains
            .filter(t => t.active && t.waiting)
            .map(t => t.startStation)
    );

    const availableStation = stations.find(station => {
        return !occupiedStations.has(station.id) &&
            !trains.some(train =>
                train.active &&
                train.waiting &&
                train.startStation === station.id
            );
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
// 11. ASSIGN TRAIN DESTINATION
// =============================================

function assignDestination(train, destination) {
    if (!train || !train.active) return;

    if (train.startStation === destination.id) {
        game.message = "Choose a different destination station.";
        return;
    }

    // This version assigns destinations while trains are waiting.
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

    console.log(
        `${train.id} assigned route: ${path.join(" → ")}`
    );
}

// =============================================
// 12. ROUTE INFORMATION
// =============================================

function getStationName(stationId) {
    const station = stations.find(s => s.id === stationId);
    return station ? station.name : stationId;
}

function getTrainRouteText(train) {
    if (!train.destinationStation) {
        return "Waiting for destination";
    }

    const destination = getStationName(train.destinationStation);

    return `${getStationName(train.startStation)} → ${destination}`;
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

// =============================================
// 13. TRACK DIRECTION
// =============================================

function getConnectionOrientation(fromId, toId) {
    const from = nodes[fromId];
    const to = nodes[toId];

    if (!from || !to) return null;

    return Math.abs(from.x - to.x) > Math.abs(from.y - to.y)
        ? "horizontal"
        : "vertical";
}

// =============================================
// 14. JUNCTION SAFETY
// =============================================

function canTrainEnterJunction(train, junction) {
    if (!junction.signalGreen) {
        return false;
    }

    if (
        junction.occupiedBy !== null &&
        junction.occupiedBy !== train.id
    ) {
        return false;
    }

    const nextNode = train.path[train.pathIndex + 2];

    if (!nextNode) return false;

    const requiredOrientation = getConnectionOrientation(
        junction.id,
        nextNode
    );

    if (requiredOrientation !== junction.selectedRoute) {
        return false;
    }

    return true;
}

// =============================================
// 15. CHECK TRAIN SPACING
// =============================================

function hasTrainAhead(train, targetX, targetY) {
    return trains.some(other => {
        if (!other.active || other.id === train.id) {
            return false;
        }

        const sameTrack =
            (Math.abs(other.y - targetY) < 8 &&
             Math.abs(train.y - targetY) < 8) ||
            (Math.abs(other.x - targetX) < 8 &&
             Math.abs(train.x - targetX) < 8);

        if (!sameTrack) return false;

        const distance = Math.hypot(
            other.x - train.x,
            other.y - train.y
        );

        return distance < CONFIG.trainSpacing;
    });
}

// =============================================
// 16. TRAIN MOVEMENT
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

    // Before entering a junction, check its signal,
    // selected route, and occupancy.
    const nextJunction = getNextJunction(train);

    if (nextJunction) {
        if (!canTrainEnterJunction(train, nextJunction)) {
            train.waitingAtJunction = nextJunction.id;
            return;
        }
    }

    train.waitingAtJunction = null;

    const dx = target.x - train.x;
    const dy = target.y - train.y;
    const distance = Math.hypot(dx, dy);

    if (distance < 1) {
        arriveAtNode(train, nextNodeId);
        return;
    }

    const movement = Math.min(
        train.speed * deltaTime,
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
// 17. ARRIVE AT RAILWAY NODE
// =============================================

function arriveAtNode(train, nodeId) {
    train.pathIndex++;

    if (junctions[nodeId]) {
        junctions[nodeId].occupiedBy = train.id;
    }

    if (nodeId === train.destinationStation) {
        deliverTrain(train);
    }
}

// =============================================
// 18. JUNCTION OCCUPANCY
// =============================================

function updateJunctionOccupancy() {
    Object.values(junctions).forEach(junction => {
        if (!junction.occupiedBy) return;

        const train = trains.find(t =>
            t.id === junction.occupiedBy && t.active
        );

        if (!train) {
            junction.occupiedBy = null;
            return;
        }

        const distance = Math.hypot(
            train.x - junction.x,
            train.y - junction.y
        );

        if (distance > 65) {
            junction.occupiedBy = null;
        }
    });
}

// =============================================
// 19. TRAIN DELIVERY
// =============================================

function deliverTrain(train) {
    if (train.delivered) return;

    train.active = false;
    train.delivered = true;

    Object.values(junctions).forEach(junction => {
        if (junction.occupiedBy === train.id) {
            junction.occupiedBy = null;
        }
    });

    game.delivered++;

    game.message =
        `${train.id} successfully delivered to ${getStationName(train.destinationStation)}!`;

    console.log(game.message);

    if (game.selectedTrainId === train.id) {
        game.selectedTrainId = null;
    }
}

function removeDeliveredTrains() {
    trains = trains.filter(train => !train.delivered);
}

// =============================================
// 20. TRAIN COUNTER
// =============================================

function updateTrainCount() {
    game.activeCount = trains.filter(t => t.active).length;
}

// =============================================
// 21. MAIN UPDATE
// =============================================

function update(deltaTime) {
    game.elapsedTime += deltaTime;

    updateTrainMovement(deltaTime);
    updateSpawning(deltaTime);
    removeDeliveredTrains();
    updateJunctionOccupancy();
    updateTrainCount();
}

// =============================================
// 22. DRAW BACKGROUND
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
// 23. DRAW TRACK NETWORK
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

    const count = Math.floor(distance / 30);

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
// 24. DRAW ROUTE HIGHLIGHTS
// =============================================

function drawSelectedRoute() {
    const train = trains.find(t =>
        t.id === game.selectedTrainId && t.active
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
// 25. DRAW STATIONS
// =============================================

function drawStations() {
    stations.forEach(station => {
        const point = nodes[station.node];

        const selectedTrain = trains.find(t =>
            t.id === game.selectedTrainId && t.active
        );

        const isDestination =
            selectedTrain &&
            selectedTrain.waiting &&
            station.id !== selectedTrain.startStation;

        ctx.fillStyle = isDestination ? "#ffe66b" : "#f1f1f1";
        ctx.fillRect(point.x - 48, point.y - 38, 96, 25);

        ctx.fillStyle = "#263c52";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            station.name,
            point.x,
            point.y - 21
        );

        // Station marker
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
// 26. DRAW JUNCTIONS
// =============================================

function drawJunctions() {
    Object.values(junctions).forEach(junction => {
        const occupied = junction.occupiedBy !== null;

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

        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 11px Arial";
        ctx.textAlign = "center";

        ctx.fillText(
            occupied ? `${junction.id}: BUSY` : `${junction.id}: CLEAR`,
            junction.x,
            junction.y - 34
        );

        // Junction signal
        ctx.fillStyle = junction.signalGreen ? "#24d45b" : "#ed3939";

        ctx.beginPath();
        ctx.arc(
            junction.x + 35,
            junction.y - 30,
            9,
            0,
            Math.PI * 2
        );
        ctx.fill();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.stroke();
    });
}

// =============================================
// 27. DRAW TRAIN SPRITES
// =============================================

function drawTrains() {
    trains.forEach(train => {
        if (train.active) drawTrain(train);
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

    // Train ID above sprite
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";
    ctx.fillText(train.id, train.x, train.y - 24);
}

// =============================================
// 28. DRAW CONTROL PANEL
// =============================================

function drawControlPanel() {
    ctx.fillStyle = "rgba(15, 29, 45, 0.96)";
    ctx.fillRect(controls.panel.x, controls.panel.y, 600, 145);

    ctx.strokeStyle = "#8ba5bd";
    ctx.lineWidth = 2;
    ctx.strokeRect(controls.panel.x, controls.panel.y, 600, 145);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px Arial";
    ctx.textAlign = "left";
    ctx.fillText("JUNCTION CONTROL PANEL", 30, 37);

    drawButton(
        controls.j1Horizontal,
        "J1 HORIZONTAL",
        junctions.J1.selectedRoute === "horizontal" ? "#087e9d" : "#45576a"
    );

    drawButton(
        controls.j1Vertical,
        "J1 VERTICAL",
        junctions.J1.selectedRoute === "vertical" ? "#a77b16" : "#45576a"
    );

    drawSignalControl(
        controls.j1Signal,
        junctions.J1,
        "J1"
    );

    drawButton(
        controls.j2Horizontal,
        "J2 HORIZONTAL",
        junctions.J2.selectedRoute === "horizontal" ? "#087e9d" : "#45576a"
    );

    drawButton(
        controls.j2Vertical,
        "J2 VERTICAL",
        junctions.J2.selectedRoute === "vertical" ? "#a77b16" : "#45576a"
    );

    drawSignalControl(
        controls.j2Signal,
        junctions.J2,
        "J2"
    );

    ctx.fillStyle = "#dce7f1";
    ctx.font = "10px Arial";
    ctx.fillText(
        "Select a route and signal for each junction.",
        30,
        133
    );
}

function drawButton(button, text, color) {
    ctx.fillStyle = color;
    ctx.fillRect(button.x, button.y, button.width, button.height);

    ctx.strokeStyle = "#d7e2ed";
    ctx.lineWidth = 1;
    ctx.strokeRect(button.x, button.y, button.width, button.height);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 9px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        text,
        button.x + button.width / 2,
        button.y + 19
    );
}

function drawSignalControl(position, junction, label) {
    ctx.fillStyle = junction.signalGreen ? "#27d65a" : "#e83e3e";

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

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 10px Arial";
    ctx.textAlign = "left";

    ctx.fillText(
        `${label} ${junction.signalGreen ? "GREEN" : "RED"}`,
        position.x + 17,
        position.y + 4
    );
}

// =============================================
// 29. DRAW TRAIN INFORMATION PANEL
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

    const selected = trains.find(t =>
        t.id === game.selectedTrainId && t.active
    );

    if (selected) {
        ctx.font = "12px Arial";

        ctx.fillText(`Train: ${selected.id}`, x + 13, y + 48);
        ctx.fillText(
            `From: ${getStationName(selected.startStation)}`,
            x + 13,
            y + 69
        );

        ctx.fillText(
            `Destination: ${selected.destinationStation
                ? getStationName(selected.destinationStation)
                : "Not selected"}`,
            x + 13,
            y + 90
        );

        ctx.fillText(
            `Path: ${selected.path.join(" → ")}`,
            x + 13,
            y + 112
        );

        ctx.fillStyle = selected.waiting ? "#ffdf65" : "#68ed9a";

        ctx.fillText(
            selected.waiting
                ? "STATUS: WAITING FOR ROUTE"
                : "STATUS: JOURNEY IN PROGRESS",
            x + 13,
            y + 132
        );
    } else {
        ctx.fillStyle = "#c6d5e4";
        ctx.font = "12px Arial";
        ctx.fillText("No train selected.", x + 13, y + 55);
        ctx.fillText("Click a train to plan its journey.", x + 13, y + 78);
    }
}

// =============================================
// 30. DRAW GAME STATISTICS
// =============================================

function drawStatistics() {
    ctx.fillStyle = "rgba(15, 29, 45, 0.92)";
    ctx.fillRect(15, 590, 600, 43);

    ctx.font = "12px Arial";
    ctx.textAlign = "left";

    ctx.fillStyle = "#ffffff";
    ctx.fillText(`Active: ${game.activeCount}`, 28, 616);
    ctx.fillText(`Delivered: ${game.delivered}`, 125, 616);
    ctx.fillText(`Spawned: ${game.totalSpawned}`, 245, 616);

    ctx.fillStyle = "#a9e6ff";
    ctx.fillText(game.message.slice(0, 48), 370, 616);
}

// =============================================
// 31. DRAW COMPLETE GAME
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
// 32. CANVAS MOUSE INTERACTION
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
    ) <= signal.radius + 8;
}

function handleControlClick(x, y) {
    // J1 route controls
    if (insideButton(x, y, controls.j1Horizontal)) {
        junctions.J1.selectedRoute = "horizontal";
        game.message = "J1 switched to horizontal route.";
        return true;
    }

    if (insideButton(x, y, controls.j1Vertical)) {
        junctions.J1.selectedRoute = "vertical";
        game.message = "J1 switched to vertical route.";
        return true;
    }

    // J1 signal
    if (clickedSignal(x, y, controls.j1Signal)) {
        junctions.J1.signalGreen = !junctions.J1.signalGreen;
        game.message = `J1 signal: ${junctions.J1.signalGreen ? "GREEN" : "RED"}`;
        return true;
    }

    // J2 route controls
    if (insideButton(x, y, controls.j2Horizontal)) {
        junctions.J2.selectedRoute = "horizontal";
        game.message = "J2 switched to horizontal route.";
        return true;
    }

    if (insideButton(x, y, controls.j2Vertical)) {
        junctions.J2.selectedRoute = "vertical";
        game.message = "J2 switched to vertical route.";
        return true;
    }

    // J2 signal
    if (clickedSignal(x, y, controls.j2Signal)) {
        junctions.J2.signalGreen = !junctions.J2.signalGreen;
        game.message = `J2 signal: ${junctions.J2.signalGreen ? "GREEN" : "RED"}`;
        return true;
    }

    return false;
}

// =============================================
// 33. SELECT TRAIN
// =============================================

function selectTrainAt(x, y) {
    const clickedTrain = trains.find(train => {
        return train.active &&
            Math.hypot(train.x - x, train.y - y) <= 32;
    });

    if (!clickedTrain) return false;

    game.selectedTrainId = clickedTrain.id;

    game.message = clickedTrain.waiting
        ? `${clickedTrain.id} selected. Choose a destination station.`
        : `${clickedTrain.id} is already travelling.`;

    return true;
}

// =============================================
// 34. SELECT DESTINATION STATION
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
// 35. HANDLE CANVAS CLICK
// =============================================

function handleCanvasClick(event) {
    const rect = canvas.getBoundingClientRect();

    const scaleX = CONFIG.width / rect.width;
    const scaleY = CONFIG.height / rect.height;

    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;

    if (handleControlClick(x, y)) return;

    // Clicking a train selects it.
    if (selectTrainAt(x, y)) return;

    // Clicking a station assigns its destination.
    if (selectDestinationAt(x, y)) return;
}

canvas.addEventListener("click", handleCanvasClick);

// =============================================
// 36. CANVAS RESPONSIVE SCALING
// =============================================

function resizeCanvas() {
    const availableWidth = canvas.parentElement.clientWidth;
    const scale = Math.min(availableWidth / CONFIG.width, 1);

    canvas.style.width = `${CONFIG.width * scale}px`;
    canvas.style.height = `${CONFIG.height * scale}px`;
}

// =============================================
// 37. GAME LOOP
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
// 38. START GAME
// =============================================

window.addEventListener("resize", resizeCanvas);

window.addEventListener("DOMContentLoaded", () => {
    try {
        canvas.width = CONFIG.width;
        canvas.height = CONFIG.height;

        resizeCanvas();
        initializeTrains();

        console.log("G0084 Phase 6 started successfully.");

        requestAnimationFrame(gameLoop);
    } catch (error) {
        console.error("Game initialization failed:", error);
    }
});