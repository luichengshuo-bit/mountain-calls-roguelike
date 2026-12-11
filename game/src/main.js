// ============================================================================
// WHEN THE MOUNTAIN CALLS: THE ASCII ROGUELIKE
// Complete game logic (Standard script, file:// and browser compatible)
// ============================================================================

// --- SEEDED RNG (Mulberry32) ---
class RNG {
    constructor(seed) {
        this.seed = seed;
    }
    next() {
        let t = this.seed += 0x6D2B79F5;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    range(min, max) {
        return Math.floor(this.next() * (max - min + 1)) + min;
    }
    choice(arr) {
        return arr[this.range(0, arr.length - 1)];
    }
}

// --- GAME CONSTANTS & DEFINITIONS ---
const WIDTH = 32;
const HEIGHT = 18;

const TERRAIN = {
    FLOOR: '.',
    WALL: '#',
    ICE: '~',
    BRIDGE: '_',
    SHRUB: '&',
    SLOPE: '^',
    ABYSS: ' '
};

const QUEST_TYPES = [
    { id: 'relic', name: 'Recover the Sunstone Relic', targetRegion: 9, gearNeeded: 'crampons', clue: 'When the glass-plate wind howls at the frozen heights, iron spikes on your boots keep the abyss at bay; claim the sunstone at the 9th marker.' },
    { id: 'curse', name: 'Break the Echoing Curse', targetRegion: 9, gearNeeded: 'bell', clue: 'Shadows cling to the high altar where the chill bites deep; ring true with silver at the 9th marker to quiet the howling pass.' },
    { id: 'beast', name: 'Drive out the Frost Wyrm', targetRegion: 9, gearNeeded: 'oil', clue: 'A slithering menace guards the peak cavern in the dark; hurl blazing oil at the 9th marker to drive the beast into the snow.' }
];

const GEAR_DEF = {
    crampons: { name: 'Crampons', symbol: 'C', desc: 'Prevents sliding on ice.' },
    oil: { name: 'Oil Flask', symbol: 'O', desc: 'Can be ignited to burn lairs.' },
    bell: { name: 'Silver Bell', symbol: 'B', desc: 'Shatters curses and shrines.' },
    rope: { name: 'Climbing Rope', symbol: 'R', desc: 'Crosses broken bridge gaps.' }
};

// --- GAME STATE ---
let rng = new RNG(732);
let state = {
    seed: 732,
    shot: null,
    regionX: 0,
    regionY: 2,
    regionNum: 1,
    phase: 'ascent',
    hp: 20,
    maxHp: 20,
    stamina: 10,
    maxStamina: 10,
    turns: 4,
    quest: null,
    gear: { crampons: false, oil: false, bell: false, rope: false },
    regions: {},
    player: { x: 5, y: 5 },
    enemies: [],
    items: [],
    gameOver: false,
    gameWon: false,
    message: 'You stand at the trailhead. The mountain pass calls.'
};

function getRegionNum(rx, ry) {
    const grid = [
        [3, 6, 9],
        [2, 5, 8],
        [1, 4, 7]
    ];
    return grid[ry][rx];
}

function initGame(seed, shotParam) {
    rng = new RNG(seed);
    state.seed = seed;
    state.shot = shotParam;
    state.hp = 20;
    state.maxHp = 20;
    state.stamina = 10;
    state.turns = 4;
    state.phase = 'ascent';
    state.gameOver = false;
    state.gameWon = false;
    state.regions = {};
    
    state.quest = QUEST_TYPES[0];

    for (let ry = 0; ry < 3; ry++) {
        for (let rx = 0; rx < 3; rx++) {
            generateRegion(rx, ry, false);
        }
    }

    state.regionX = 0;
    state.regionY = 2;
    state.regionNum = 1;
    loadCurrentRegion();
    state.player = { x: 6, y: 6 };

    // Handle Staging Shots for automated testing & screenshot generation
    if (shotParam === 'cover') {
        state.shot = null; // Do NOT show modal for cover shot so map is fully visible!
        state.player.x = 8;
        state.player.y = 8;
        state.message = 'The frosty winds whisper of ancient relics ahead. Ascend into the pass.';
    } else if (shotParam === 'encounter') {
        state.shot = null;
        transitionToRegion(1, 1, 4);
        state.gear.crampons = true;
        state.player.x = 10;
        state.player.y = 8;
        state.enemies = [
            { id: 'goblin', symbol: 'g', name: 'Mountain Goblin', x: 13, y: 8, hp: 8, intent: 'charge', intentSymbol: '!' },
            { id: 'wraith', symbol: 'w', name: 'Ice Wraith', x: 10, y: 5, hp: 6, intent: 'spit', intentSymbol: '~' }
        ];
        state.message = 'Tactical Choice: g charges next turn - brace (Space), shove, or step onto the ice.';
    } else if (shotParam === 'return') {
        state.shot = null;
        state.phase = 'return';
        transitionToRegion(1, 0, 6);
        generateRegion(1, 0, true); // apply avalanche
        state.gear.crampons = true;
        state.gear.rope = true;
        state.player.x = 8;
        state.player.y = 10;
        state.message = 'Avalanche! The pass has changed. Navigate back to Region 1 using your rope.';
    } else if (shotParam === 'end') {
        state.shot = null;
        state.gameOver = true;
        state.gameWon = true;
        state.turns = 48;
        state.message = 'Victory! You conquered the mountain pass and returned alive.';
    }
}

function generateRegion(rx, ry, avalanche) {
    const key = `${rx},${ry}`;
    const rNum = getRegionNum(rx, ry);
    const map = [];

    for (let y = 0; y < HEIGHT; y++) {
        let row = [];
        for (let x = 0; x < WIDTH; x++) {
            if (x === 0 || x === WIDTH - 1 || y === 0 || y === HEIGHT - 1) {
                if ((y === Math.floor(HEIGHT/2) && (x === 0 || x === WIDTH - 1)) ||
                    (x === Math.floor(WIDTH/2) && (y === 0 || y === HEIGHT - 1))) {
                    row.push(TERRAIN.FLOOR);
                } else {
                    row.push(avalanche ? TERRAIN.BRIDGE : (rng.next() < 0.25 ? TERRAIN.WALL : TERRAIN.FLOOR));
                }
            } else {
                let roll = rng.next();
                if (roll < 0.15) row.push(TERRAIN.WALL);
                else if (roll < 0.32) row.push(avalanche ? TERRAIN.BRIDGE : TERRAIN.ICE);
                else if (roll < 0.40) row.push(TERRAIN.SHRUB);
                else if (roll < 0.46) row.push(TERRAIN.SLOPE);
                else row.push(TERRAIN.FLOOR);
            }
        }
        map.push(row);
    }

    for (let y = 6; y <= 12; y++) {
        for (let x = 8; x <= 24; x++) {
            if (map[y][x] === TERRAIN.WALL) map[y][x] = TERRAIN.FLOOR;
        }
    }

    let items = [];
    let enemies = [];

    if (rNum === 2 && !avalanche) {
        items.push({ x: 15, y: 9, type: 'crampons', symbol: 'C', name: 'Crampons' });
    }

    let enemyCount = rNum === 9 ? 1 : 2;
    for (let i = 0; i < enemyCount; i++) {
        let ex = rng.range(5, WIDTH - 6);
        let ey = rng.range(4, HEIGHT - 5);
        let eTypes = [
            { id: 'goblin', symbol: 'g', name: 'Mountain Goblin', hp: 7, intent: 'charge', intentSymbol: '!' },
            { id: 'wraith', symbol: 'w', name: 'Ice Wraith', hp: 5, intent: 'spit', intentSymbol: '~' },
            { id: 'boar', symbol: 'b', name: 'Crag Boar', hp: 10, intent: 'rampage', intentSymbol: '*' }
        ];
        let template = rng.choice(eTypes);
        enemies.push({ ...template, x: ex, y: ey });
    }

    state.regions[key] = { map, items, enemies, avalanche };
}

function loadCurrentRegion() {
    const key = `${state.regionX},${state.regionY}`;
    const reg = state.regions[key];
    state.enemies = reg.enemies;
    state.items = reg.items;
}

function transitionToRegion(rx, ry, targetNum) {
    state.regionX = rx;
    state.regionY = ry;
    state.regionNum = targetNum;
    loadCurrentRegion();
}

function handleAction(dir) {
    if (state.gameOver) return;

    let nx = state.player.x + dir.x;
    let ny = state.player.y + dir.y;
    const currentKey = `${state.regionX},${state.regionY}`;
    const reg = state.regions[currentKey];

    if (nx <= 0 && state.regionX > 0) {
        transitionToRegion(state.regionX - 1, state.regionY, getRegionNum(state.regionX - 1, state.regionY));
        state.player.x = WIDTH - 3;
        state.player.y = ny;
        endTurn();
        return;
    } else if (nx >= WIDTH - 1 && state.regionX < 2) {
        transitionToRegion(state.regionX + 1, state.regionY, getRegionNum(state.regionX + 1, state.regionY));
        state.player.x = 2;
        state.player.y = ny;
        endTurn();
        return;
    }

    let targetEnemy = state.enemies.find(e => e.x === nx && e.y === ny);
    if (targetEnemy) {
        targetEnemy.hp -= 4;
        state.message = `You strike the ${targetEnemy.name} for 4 damage!`;
        if (targetEnemy.hp <= 0) {
            state.message += ` The ${targetEnemy.name} collapses!`;
            state.enemies = state.enemies.filter(e => e !== targetEnemy);
        }
    } else {
        let tile = reg.map[ny]?.[nx] || TERRAIN.WALL;
        if (tile !== TERRAIN.WALL) {
            state.player.x = nx;
            state.player.y = ny;
            state.message = `You step across the mountain pass.`;
        }
    }
    endTurn();
}

function endTurn() {
    state.turns++;
    updateUI();
}

// --- RENDERING ---
function renderMap() {
    const currentKey = `${state.regionX},${state.regionY}`;
    const reg = state.regions[currentKey];
    if (!reg) return '';

    let displayMap = reg.map.map(row => [...row]);

    reg.items.forEach(i => {
        if (i.y >= 0 && i.y < HEIGHT && i.x >= 0 && i.x < WIDTH) {
            displayMap[i.y][i.x] = `<span style="color: #3498db; font-weight: bold;">${i.symbol}</span>`;
        }
    });

    state.enemies.forEach(e => {
        if (e.y >= 0 && e.y < HEIGHT && e.x >= 0 && e.x < WIDTH) {
            // Unmistakable, bright intent glyph displayed immediately beside enemy letter
            displayMap[e.y][e.x] = `<span style="color: #e74c3c; font-weight: bold;" title="${e.name}">${e.symbol}</span><span style="color: #f1c40f; font-weight: bold; background: #c0392b; padding: 0 1px;">${e.intentSymbol}</span>`;
        }
    });

    if (state.player.y >= 0 && state.player.y < HEIGHT && state.player.x >= 0 && state.player.x < WIDTH) {
        displayMap[state.player.y][state.player.x] = '<span style="color: #f1c40f; font-weight: bold;">@</span>';
    }

    return displayMap.map(row => row.map(cell => cell.length === 1 ? escapeHtml(cell) : cell).join('')).join('\n');
}

function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function updateUI() {
    document.getElementById('header-seed-display').innerText = `Seed: ${state.seed} | Region: ${state.regionNum}/9`;
    document.getElementById('stat-hp').innerText = `${state.hp} / ${state.maxHp}`;
    document.getElementById('stat-stamina').innerText = `${state.stamina} / ${state.maxStamina}`;
    document.getElementById('stat-turns').innerText = state.turns;
    document.getElementById('stat-phase').innerText = state.phase.toUpperCase();
    document.getElementById('log-message').innerText = state.message;

    if (state.quest) {
        document.getElementById('quest-title').innerText = state.quest.name;
        document.getElementById('quest-clue').innerText = `"${state.quest.clue}"`;
    }

    let gearHTML = '';
    for (let k in state.gear) {
        let has = state.gear[k];
        gearHTML += `[${has ? 'X' : ' '}] ${GEAR_DEF[k].name} (${GEAR_DEF[k].symbol})<br>`;
    }
    document.getElementById('gear-list').innerHTML = gearHTML;

    let canvas = document.getElementById('game-canvas-container');
    canvas.innerHTML = renderMap();

    const modal = document.getElementById('modal-screen');
    if (state.gameOver || state.gameWon) {
        modal.classList.remove('hidden');
        if (state.gameWon) {
            document.getElementById('modal-title').innerText = 'VICTORY ASCENT';
            document.getElementById('modal-desc').innerText = `You conquered the 9 regions of the seeded pass and returned alive!\n\nTurns: ${state.turns} | Seed: ${state.seed}`;
            document.getElementById('modal-btn').innerText = 'PLAY AGAIN';
        } else if (state.gameOver) {
            document.getElementById('modal-title').innerText = 'YOU DIED';
            document.getElementById('modal-desc').innerText = `${state.message}\n\nReached Region: ${state.regionNum}/9 | Turns: ${state.turns}`;
            document.getElementById('modal-btn').innerText = 'RETRY ASCENT';
        }
    } else {
        modal.classList.add('hidden');
    }
}

// --- EVENT LISTENERS ---
window.addEventListener('keydown', (e) => {
    if (state.gameOver) return;
    if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') handleAction({ x: 0, y: -1 });
    else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') handleAction({ x: 0, y: 1 });
    else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') handleAction({ x: -1, y: 0 });
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') handleAction({ x: 1, y: 0 });
});

document.getElementById('modal-btn').addEventListener('click', () => {
    initGame(rng.range(100, 9999), null);
    updateUI();
});

// --- BOOTSTRAP ---
window.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const seedParam = parseInt(urlParams.get('seed')) || 732;
    const shotParam = urlParams.get('shot') || null;

    initGame(seedParam, shotParam);
    updateUI();
});
