
import * as THREE from 'https://esm.sh/three@0.160.0';
import { mergeGeometries } from 'https://esm.sh/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js';

export class DungeonMesher {
    constructor() {
        this.playerPos = new THREE.Vector3(0, -999, 0); // Start far away

        this.wallMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x555555, 
            roughness: 0.8,
            metalness: 0.1,
            transparent: false, // We use discard for performance (alpha test style)
            side: THREE.FrontSide
        });

        // Inject custom logic into the standard material shader
        this.wallMaterial.onBeforeCompile = (shader) => {
            shader.uniforms.playerPos = { value: this.playerPos };
            
            // Inject varying for world position
            shader.vertexShader = `
                varying vec3 vWorldPos;
                ${shader.vertexShader}
            `.replace(
                '#include <worldpos_vertex>',
                `
                #include <worldpos_vertex>
                vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
                `
            );

            // Inject occlusion logic in fragment shader
            shader.fragmentShader = `
                uniform vec3 playerPos;
                varying vec3 vWorldPos;
                
                // Simple pseudo-random noise for dithering - RENAMED to avoid conflict
                float ditherRand(vec2 co){
                    return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
                }

                ${shader.fragmentShader}
            `.replace(
                '#include <dithering_fragment>',
                `
                #include <dithering_fragment>
                
                // Occlusion Logic
                // Offset the center of the culling sphere towards the camera (which is roughly +X +Z)
                // This ensures walls *between* camera and player are culled, but walls *behind* player remain opaque.
                vec3 offset = vec3(5.0, 0.0, 5.0); 
                
                float dist = distance(vWorldPos.xz, playerPos.xz + offset.xz);
                
                float radius = 8.0; 
                float fadeWidth = 5.0;
                
                // Calculate opacity: 0.0 near center, 1.0 outside radius
                float alpha = smoothstep(radius - fadeWidth, radius, dist);
                
                // Dither discard "Screen Door Transparency"
                if (alpha < 0.98) {
                     float noise = ditherRand(gl_FragCoord.xy);
                     if (noise > alpha) discard;
                }
                `
            );
        };
        
        this.floorMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x1a1a1a, 
            roughness: 0.9,
            metalness: 0.1
        });
    }

    generateMesh(grid, scale) {
        const chunks = [];
        const chunkSize = 20; // 20x20 tiles per chunk
        const height = grid.length;
        const width = grid[0].length;

        for (let y = 0; y < height; y += chunkSize) {
            for (let x = 0; x < width; x += chunkSize) {
                const chunkGroup = this.generateChunk(grid, scale, x, y, Math.min(x + chunkSize, width), Math.min(y + chunkSize, height));
                if (chunkGroup) {
                    const centerX = (x + (chunkSize / 2)) * scale;
                    const centerZ = (y + (chunkSize / 2)) * scale;

                    chunks.push({
                        mesh: chunkGroup,
                        x: x,
                        y: y,
                        center: new THREE.Vector3(centerX, 0, centerZ)
                    });
                }
            }
        }
        return chunks;
    }

    generateChunk(grid, scale, startX, startY, endX, endY) {
        const group = new THREE.Group();
        group.position.set(0, 0, 0); // Chunks are positioned in world space

        const chunkWidth = endX - startX;
        const chunkHeight = endY - startY;

        // 1. Generate Floor (Greedy Mesh logic within bounds)
        const floorVisited = new Array(chunkHeight).fill(0).map(() => new Array(chunkWidth).fill(false));
        const floorGeometries = [];
        
        for (let y = 0; y < chunkHeight; y++) {
            for (let x = 0; x < chunkWidth; x++) {
                const worldY = startY + y;
                const worldX = startX + x;

                if (grid[worldY][worldX] === 1 && !floorVisited[y][x]) {
                     // Greedy Floor
                     let w = 1;
                     while (x + w < chunkWidth && grid[worldY][worldX + w] === 1 && !floorVisited[y][x + w]) w++;
 
                     let h = 1;
                     let canExtend = true;
                     while (y + h < chunkHeight && canExtend) {
                         for (let k = 0; k < w; k++) {
                             if (grid[worldY + h][worldX + k] !== 1 || floorVisited[y + h][x + k]) {
                                 canExtend = false;
                                 break;
                             }
                         }
                         if (canExtend) h++;
                     }
 
                     for (let dy = 0; dy < h; dy++) {
                         for (let dx = 0; dx < w; dx++) {
                             floorVisited[y + dy][x + dx] = true;
                         }
                     }
 
                     const rectW = w * scale;
                     const rectD = h * scale;
                     const geometry = new THREE.PlaneGeometry(rectW, rectD);
                     
                     // Position (Geometry relative to world)
                     const centerX = (worldX * scale) + (rectW / 2) - (scale/2);
                     const centerZ = (worldY * scale) + (rectD / 2) - (scale/2);
                     
                     geometry.rotateX(-Math.PI / 2);
                     geometry.translate(centerX, 0, centerZ);
                     
                     floorGeometries.push(geometry);
                }
            }
        }

        if (floorGeometries.length > 0) {
            const mergedFloor = mergeGeometries(floorGeometries);
            const floorMesh = new THREE.Mesh(mergedFloor, this.floorMaterial);
            floorMesh.receiveShadow = true;
            group.add(floorMesh);
        }

        // 2. Greedy Meshing for Walls (0)
        const visited = new Array(chunkHeight).fill(0).map(() => new Array(chunkWidth).fill(false));
        const wallGeometries = [];

        for (let y = 0; y < chunkHeight; y++) {
            for (let x = 0; x < chunkWidth; x++) {
                const worldY = startY + y;
                const worldX = startX + x;

                if (grid[worldY][worldX] === 0 && !visited[y][x]) {
                    
                    let w = 1;
                    while (x + w < chunkWidth && grid[worldY][worldX + w] === 0 && !visited[y][x + w]) w++;

                    let h = 1;
                    let canExtend = true;
                    while (y + h < chunkHeight && canExtend) {
                        for (let k = 0; k < w; k++) {
                            if (grid[worldY + h][worldX + k] !== 0 || visited[y + h][x + k]) {
                                canExtend = false;
                                break;
                            }
                        }
                        if (canExtend) h++;
                    }

                    for (let dy = 0; dy < h; dy++) {
                        for (let dx = 0; dx < w; dx++) {
                            visited[y + dy][x + dx] = true;
                        }
                    }

                    const boxW = w * scale;
                    const boxD = h * scale; 
                    const boxH = 5.0; 

                    const geometry = new THREE.BoxGeometry(boxW, boxH, boxD);
                    const centerX = (worldX * scale) + (boxW / 2) - (scale/2);
                    const centerZ = (worldY * scale) + (boxD / 2) - (scale/2);
                    
                    geometry.translate(centerX, boxH / 2, centerZ);
                    wallGeometries.push(geometry);
                }
            }
        }

        if (wallGeometries.length > 0) {
            const mergedWall = mergeGeometries(wallGeometries);
            const wallMesh = new THREE.Mesh(mergedWall, this.wallMaterial);
            wallMesh.castShadow = true;
            wallMesh.receiveShadow = true;
            group.add(wallMesh);
        }

        return group.children.length > 0 ? group : null;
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
}
