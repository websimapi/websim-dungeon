
import * as THREE from 'https://esm.sh/three@0.160.0';
import { DungeonGenerator } from './DungeonGenerator.js';
import { DungeonMesher } from './DungeonMesher.js';
import { MeshFactory } from './MeshFactory.js';

export class MapManager {
    constructor(game) {
        this.game = game;
        this.currentLevelMesh = null;
        this.dungeonGrid = null;
        this.mapScale = 1.0;
        this.dungeonMesher = null;
        this.plane = null;
        this.chunks = []; 
    }

    clearMap() {
        if (this.currentLevelMesh) {
            this.game.sceneManager.scene.remove(this.currentLevelMesh);
            this.currentLevelMesh = null;
        }
        this.chunks = [];
        this.game.entityManager.clear();
        this.game.projectiles.forEach(p => {
            this.game.sceneManager.scene.remove(p.mesh);
        });
        this.game.projectiles = [];
        this.game.targetPos = null;
        this.game.targetEnemy = null;
        this.game.targetItem = null;
        this.game.targetChest = null;
        this.game.interactionTarget = null;
        this.game.autoAttackTarget = null;
        this.game.hitTargets = new Set();
        this.dungeonMesher = null;
        this.dungeonGrid = null;
        this.game.arenaState.pedestal = null;
    }

    loadTestMap() {
        this.clearMap();
        this.game.currentMapMode = 'test';
        this.mapScale = 1.0;
        this.game.arenaState = { active: false };
        this.game.gameState = 'PLAYING';

        this.game.sceneManager.ambientLight.intensity = 1.5;
        this.game.sceneManager.dirLight.intensity = 0.5;
        this.game.sceneManager.dirLight.castShadow = true;

        const gridHelper = new THREE.GridHelper(100, 100, 0x444444, 0x222222);
        this.currentLevelMesh = new THREE.Group();
        this.currentLevelMesh.add(gridHelper);

        const planeGeo = new THREE.PlaneGeometry(100, 100);
        const planeMat = new THREE.MeshStandardMaterial({ color: 0x111111 });
        const plane = new THREE.Mesh(planeGeo, planeMat);
        plane.rotation.x = -Math.PI / 2;
        plane.receiveShadow = true;
        this.currentLevelMesh.add(plane);
        this.plane = plane;

        this.game.sceneManager.scene.add(this.currentLevelMesh);

        this.game.player.position.set(0, 0, 0);
        this.game.cameraBasePos.set(20, 20, 20); 
        this.game.sceneManager.camera.position.set(20, 20, 20);

        this.game.entityManager.spawnDummies(2);
        this.game.entityManager.spawnCultists(2);
        this.spawnChestsTestMap(3);
        this.game.entityManager.spawnItems(10);
        
        if(this.game.ui) this.game.ui.showGameUI();
    }

    async loadArenaMap() {
        this.clearMap();
        this.game.currentMapMode = 'arena';
        this.mapScale = 1.0;
        this.game.arenaState = { active: true, wave: 0, complete: false, pedestal: null }; 
        this.game.gameState = 'PLAYING';

        this.game.sceneManager.ambientLight.intensity = 0.8;
        this.game.sceneManager.dirLight.intensity = 0.6;
        this.game.sceneManager.dirLight.castShadow = true;

        const radius = 10; 
        const group = new THREE.Group();
        
        const tileSize = 2;
        const matA = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.8 });
        const matB = new THREE.MeshStandardMaterial({ color: 0x444444, roughness: 0.8 });
        
        // Build floor tiles in chunks to avoid freeze
        const tiles = [];
        for (let x = -radius; x <= radius; x+=tileSize) {
            for (let z = -radius; z <= radius; z+=tileSize) {
                if (x*x + z*z < radius*radius) {
                    tiles.push({x, z});
                }
            }
        }
        
        // Add tiles in small batches
        const batchSize = 20;
        for(let i = 0; i < tiles.length; i += batchSize) {
            const batch = tiles.slice(i, i + batchSize);
            batch.forEach(({x, z}) => {
                const useA = ((x/tileSize + z/tileSize) % 2 === 0);
                const tile = new THREE.Mesh(new THREE.BoxGeometry(tileSize, 0.5, tileSize), useA ? matA : matB);
                tile.position.set(x + tileSize/2, -0.25, z + tileSize/2);
                tile.receiveShadow = true;
                group.add(tile);
            });
            if (i + batchSize < tiles.length) {
                await new Promise(r => requestAnimationFrame(r));
            }
        }
        
        const numTorches = 8;
        for (let i = 0; i < numTorches; i++) {
            const angle = (i / numTorches) * Math.PI * 2;
            const tx = Math.cos(angle) * (radius - 1);
            const tz = Math.sin(angle) * (radius - 1);
            
            const torch = MeshFactory.createTorch();
            torch.position.set(tx, 0.5, tz);
            group.add(torch);
            this.game.entityManager.torches.push(torch);
        }

        const planeGeo = new THREE.PlaneGeometry(radius * 3, radius * 3);
        const planeMat = new THREE.MeshBasicMaterial({ visible: false });
        this.plane = new THREE.Mesh(planeGeo, planeMat);
        this.plane.rotation.x = -Math.PI / 2;
        group.add(this.plane);
        
        this.currentLevelMesh = group;
        this.game.sceneManager.scene.add(this.currentLevelMesh);

        this.game.player.position.set(0, 0, 0);
        this.game.cameraBasePos.set(20, 20, 20); 
        this.game.sceneManager.camera.position.set(20, 20, 20);

        this.game.entityManager.spawnPedestal();
        if(this.game.ui) this.game.ui.showGameUI();
    }

    async loadDungeonMap() {
        this.game.gameState = 'PLAYING';
        const loadingOverlay = document.getElementById('loading-overlay');
        const loadingBar = document.getElementById('loading-bar-fill');
        const loadingText = document.getElementById('loading-text');
        
        loadingOverlay.classList.remove('hidden');
        loadingBar.style.width = '0%';
        loadingText.textContent = "Clearing previous zone...";
        
        await new Promise(r => requestAnimationFrame(r));
        
        this.clearMap();
        this.game.currentMapMode = 'dungeon';
        this.game.arenaState = { active: false };
        
        // Pitch black lighting settings
        this.game.sceneManager.ambientLight.intensity = 0.05; 
        this.game.sceneManager.dirLight.intensity = 0.0; 
        this.game.sceneManager.dirLight.castShadow = false;

        this.mapScale = 1.0;

        loadingText.textContent = "Generating Layout...";
        loadingBar.style.width = '20%';
        await new Promise(r => requestAnimationFrame(r));

        const gen = new DungeonGenerator(60, 60);
        const data = gen.generate();
        this.dungeonGrid = data.grid;
        
        // Immediately position player on safe grid tile before physics/meshing runs
        // This prevents the player from falling into void or getting stuck in walls during load
        const start = data.playerStart;
        this.game.player.position.set(start.x * this.mapScale, 0, start.y * this.mapScale);

        loadingText.textContent = "Meshing Geometry...";
        loadingBar.style.width = '40%';
        await new Promise(r => requestAnimationFrame(r));

        this.dungeonMesher = new DungeonMesher();
        
        // Use new chunked generation
        const chunksData = this.dungeonMesher.generateMesh(data.grid, this.mapScale);
        this.currentLevelMesh = new THREE.Group();
        
        // Re-create the logical plane for raycasting
        const planeGeo = new THREE.PlaneGeometry(300, 300);
        const planeMat = new THREE.MeshBasicMaterial({ visible: false });
        this.plane = new THREE.Mesh(planeGeo, planeMat);
        this.plane.rotation.x = -Math.PI / 2;
        this.currentLevelMesh.add(this.plane);

        chunksData.forEach(chunkData => {
            this.currentLevelMesh.add(chunkData.mesh);
            this.chunks.push({
                mesh: chunkData.mesh,
                center: chunkData.center,
                torches: []
            });
        });

        this.game.sceneManager.scene.add(this.currentLevelMesh);

        loadingText.textContent = "Placing Props & Lights...";
        loadingBar.style.width = '60%';
        await new Promise(r => requestAnimationFrame(r));

        // Optimized chunk processor with adaptive batch sizing
        const processChunk = async (arr, fn, baseSize) => {
            let frameTime = 16; // Target 60fps
            let dynamicSize = baseSize;
            
            for(let i = 0; i < arr.length; i += dynamicSize) {
                const start = performance.now();
                arr.slice(i, i + dynamicSize).forEach(fn);
                const elapsed = performance.now() - start;
                
                // Adapt batch size to maintain frame rate
                if (elapsed < frameTime * 0.5) {
                    dynamicSize = Math.min(dynamicSize + 2, baseSize * 3);
                } else if (elapsed > frameTime) {
                    dynamicSize = Math.max(Math.floor(dynamicSize * 0.7), 1);
                }
                
                if (i + dynamicSize < arr.length) {
                    await new Promise(r => requestAnimationFrame(r));
                    // Update progress more frequently
                    const progress = 60 + (i / arr.length) * 15;
                    loadingBar.style.width = progress + '%';
                }
            }
        };

        const torchLocs = this.dungeonMesher.generateTorches(data.grid, this.mapScale);
        
        // Helper to attach torch to nearest chunk
        const getChunkForPos = (pos) => {
            let best = null;
            let minDist = Infinity;
            for(const c of this.chunks) {
                const d = Math.abs(c.center.x - pos.x) + Math.abs(c.center.z - pos.z);
                if (d < minDist) { minDist = d; best = c; }
            }
            return best;
        };

        await processChunk(torchLocs, (t) => {
            const torch = MeshFactory.createTorch();
            torch.position.copy(t.position);
            torch.rotation.copy(t.rotation);
            
            const chunk = getChunkForPos(t.position);
            if (chunk) {
                chunk.mesh.add(torch);
                chunk.torches.push(torch);
            } else {
                this.game.sceneManager.scene.add(torch);
            }
            
            this.game.entityManager.torches.push(torch);
        }, 3); // Smaller initial batch for torches (heavier)

        await new Promise(r => requestAnimationFrame(r));

        this.generateSkylights(data.rooms, this.mapScale);

        loadingText.textContent = "Spawning Entities...";
        loadingBar.style.width = '80%';
        await new Promise(r => requestAnimationFrame(r));

        // Player is already positioned, just sync camera target
        this.game.cameraBasePos.set(this.game.player.position.x + 20, 20, this.game.player.position.z + 20);
        this.game.sceneManager.camera.position.set(this.game.cameraBasePos.x, this.game.cameraBasePos.y, this.game.cameraBasePos.z);
        
        // Split entity spawning with adaptive batching
        await this.spawnEntitiesForDungeon(data.rooms, this.mapScale, processChunk);
        this.generateDungeonChests(data, this.mapScale);

        loadingText.textContent = "Done!";
        loadingBar.style.width = '100%';
        await new Promise(r => setTimeout(r, 100));
        
        loadingOverlay.classList.add('hidden');
        if(this.game.ui) this.game.ui.showGameUI();
    }
    
    generateSkylights(rooms, scale) {
        if (rooms.length === 0) return;
        
        const numSkylights = Math.max(3, Math.floor(rooms.length / 4));
        const usedRooms = new Set();
        
        for(let i=0; i<numSkylights; i++) {
            let roomIdx = Math.floor(Math.random() * rooms.length);
            if (usedRooms.has(roomIdx) && rooms.length > numSkylights) {
                 i--; // retry
                 continue;
            }
            usedRooms.add(roomIdx);
            
            const r = rooms[roomIdx];
            // Pick random point in room
            const tileX = r.x + Math.floor(Math.random() * r.w);
            const tileY = r.y + Math.floor(Math.random() * r.h);
            
            const posX = tileX * scale;
            const posZ = tileY * scale;
            
            const skylightColor = 0x88ccff;
            // Removed 3D skylight cone visuals; keep only lighting
            
            const light = new THREE.SpotLight(skylightColor, 4.0);
            light.position.set(posX, 20, posZ);
            light.target.position.set(posX, 0, posZ);
            light.angle = 0.5;
            light.penumbra = 0.5;
            light.distance = 80;
            light.castShadow = true;
            this.game.sceneManager.scene.add(light);
            this.game.sceneManager.scene.add(light.target);
            
            // Stronger bounce light near ground for better local brightness
            const bounce = new THREE.PointLight(skylightColor, 1.2, 25);
            bounce.position.set(posX, 1, posZ);
            this.game.sceneManager.scene.add(bounce);
        }
    }

    generateDungeonChests(data, scale) {
        data.rooms.forEach(room => {
            const candidates = [];
            for (let y = room.y; y < room.y + room.h; y++) {
                for (let x = room.x; x < room.x + room.w; x++) {
                    if (data.grid[y][x] === 1) { 
                        const neighbors = [
                            { dx: 0, dy: -1, rot: 0 },         
                            { dx: 0, dy: 1, rot: Math.PI },    
                            { dx: -1, dy: 0, rot: -Math.PI/2 },
                            { dx: 1, dy: 0, rot: Math.PI/2 }   
                        ];

                        let validWall = null;
                        for (const n of neighbors) {
                            if (data.grid[y + n.dy][x + n.dx] === 0) {
                                validWall = n;
                                break; 
                            }
                        }

                        if (validWall) {
                            let tooClose = false;
                            for (const c of candidates) {
                                if (Math.abs(c.x - x) + Math.abs(c.y - y) < 2) { 
                                    tooClose = true;
                                    break;
                                }
                            }
                            if (!tooClose) {
                                const facingAwayRot = validWall.rot + Math.PI; 
                                candidates.push({ x, y, rot: facingAwayRot });
                            }
                        }
                    }
                }
            }

            if (candidates.length > 0) {
                const count = Math.floor(Math.random() * 3) + 1; 
                for (let i = 0; i < count; i++) {
                    if (candidates.length === 0) break;
                    const idx = Math.floor(Math.random() * candidates.length);
                    const spot = candidates.splice(idx, 1)[0];
                    const worldPos = new THREE.Vector3(spot.x * scale, 0, spot.y * scale);
                    const r = Math.random();
                    let size = 'medium';
                    if (r < 0.4) size = 'small';
                    else if (r < 0.8) size = 'medium';
                    else size = 'large';
                    
                    let type = 'wooden';
                    const tr = Math.random();
                    if (tr < 0.5) type = 'wooden';
                    else if (tr < 0.75) type = 'reinforced';
                    else if (tr < 0.90) type = 'bronze';
                    else if (tr < 0.98) type = 'ornate';
                    else type = 'golden';

                    this.game.entityManager.spawnChest(worldPos, spot.rot, size, type);
                }
            }
        });
    }

    async spawnEntitiesForDungeon(rooms, scale) {
        for (let i = 1; i < rooms.length; i++) {
            const r = rooms[i];
            const cx = r.center.x * scale;
            const cz = r.center.y * scale;
            const pos = new THREE.Vector3(cx, 0, cz);

            const rand = Math.random();
            if (rand < 0.4) {
                this.game.entityManager.spawnCultists(Math.floor(Math.random() * 2) + 1, [pos]);
            } else if (rand < 0.7) {
                 this.game.entityManager.spawnDummies(1, [pos]);
            } else {
                 this.game.entityManager.spawnItems(2, [pos]);
            }
        }
    }

    spawnChestsTestMap(count) {
        for(let i=0; i<count; i++) {
            const range = 30;
            const pos = new THREE.Vector3((Math.random()-0.5)*range, 0, (Math.random()-0.5)*range);
            const types = ['wooden', 'reinforced', 'ornate', 'bronze', 'golden'];
            const type = types[Math.floor(Math.random()*types.length)];
            this.game.entityManager.spawnChest(pos, Math.random() * Math.PI * 2, 'medium', type);
        }
    }

    updateChunks(playerPos) {
        if (!this.chunks.length) return;
        
        // Render Distance ~45 units (covers roughly 2-3 20-unit chunks)
        const renderDistSq = 45 * 45;
        
        for (const chunk of this.chunks) {
            const dx = chunk.center.x - playerPos.x;
            const dz = chunk.center.z - playerPos.z;
            const distSq = dx*dx + dz*dz;
            
            const visible = distSq < renderDistSq;
            if (chunk.mesh.visible !== visible) {
                chunk.mesh.visible = visible;
            }
        }
    }

    generateTorches(grid, scale) {
        const height = grid.length;
        const width = grid[0].length;
        const torches = [];
        const minDistance = 8; 

        const candidates = [];

        // Identify Wall faces adjacent to floors
        for (let y = 1; y < height - 1; y++) {
            for (let x = 1; x < width - 1; x++) {
                if (grid[y][x] === 0) { // Is Wall
                    if (grid[y][x+1] === 1) candidates.push({x, y, dir: 'right', faceX: x+1, faceY: y});
                    else if (grid[y][x-1] === 1) candidates.push({x, y, dir: 'left', faceX: x-1, faceY: y});
                    else if (grid[y+1][x] === 1) candidates.push({x, y, dir: 'down', faceX: x, faceY: y+1});
                    else if (grid[y-1][x] === 1) candidates.push({x, y, dir: 'up', faceX: x, faceY: y-1});
                }
            }
        }

        for (let i = candidates.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
        }

        const placedTorches = [];

        for (const cand of candidates) {
            let tooClose = false;
            for (const placed of placedTorches) {
                const dist = Math.abs(placed.x - cand.x) + Math.abs(placed.y - cand.y); 
                if (dist < minDistance) {
                    tooClose = true;
                    break;
                }
            }

            if (!tooClose) {
                placedTorches.push(cand);
                
                const wx = cand.x * scale;
                const wz = cand.y * scale;
                
                const pos = new THREE.Vector3(wx, 2, wz); 
                const rot = new THREE.Euler();

                const offset = scale * 0.55; 

                if (cand.dir === 'right') { pos.x += offset; rot.y = Math.PI / 2; }
                if (cand.dir === 'left') { pos.x -= offset; rot.y = -Math.PI / 2; }
                if (cand.dir === 'down') { pos.z += offset; rot.y = 0; }
                if (cand.dir === 'up') { pos.z -= offset; rot.y = Math.PI; }

                torches.push({ position: pos, rotation: rot });
            }
        }

        return torches;
    }

    resolveWallCollision(position, radius) {
        // Handle Arena Bounds
        if (!this.dungeonGrid) {
            if (this.game.currentMapMode === 'arena') {
                const limit = 9.5; // Radius 10
                const distSq = position.x * position.x + position.z * position.z;
                if (distSq > limit * limit) {
                    const angle = Math.atan2(position.z, position.x);
                    position.x = Math.cos(angle) * limit;
                    position.z = Math.sin(angle) * limit;
                }
            }
            return;
        }

        const x = Math.round(position.x);
        const z = Math.round(position.z);
        
        // Check 3x3 surrounding grid cells
        for (let dz = -1; dz <= 1; dz++) {
            for (let dx = -1; dx <= 1; dx++) {
                const gx = x + dx;
                const gz = z + dz;
                
                // Bounds check
                if (gz >= 0 && gz < this.dungeonGrid.length && gx >= 0 && gx < this.dungeonGrid[0].length) {
                    // Check for Wall (0) or Void (-1) - Treat anything not Floor (1) as solid
                    if (this.dungeonGrid[gz][gx] !== 1) {
                        // Wall AABB
                        const minX = gx - 0.5;
                        const maxX = gx + 0.5;
                        const minZ = gz - 0.5;
                        const maxZ = gz + 0.5;
                        
                        // Closest point on Wall AABB to entity
                        const closestX = Math.max(minX, Math.min(position.x, maxX));
                        const closestZ = Math.max(minZ, Math.min(position.z, maxZ));
                        
                        const distX = position.x - closestX;
                        const distZ = position.z - closestZ;
                        const distSq = distX * distX + distZ * distZ;
                        
                        // Push out if overlapping
                        if (distSq < radius * radius && distSq > 0.000001) {
                            const dist = Math.sqrt(distSq);
                            const overlap = radius - dist;
                            
                            // Normalize push vector
                            const nX = distX / dist;
                            const nZ = distZ / dist;
                            
                            position.x += nX * overlap;
                            position.z += nZ * overlap;
                        }
                    }
                }
            }
        }
    }
}