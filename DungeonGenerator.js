
export class DungeonGenerator {
    constructor(width, height, seed = null) {
        this.width = width;
        this.height = height;
        this.seed = seed ? seed : Math.random();
        // -1 = Void, 0 = Wall, 1 = Floor
        this.grid = []; 
        this.rooms = [];
    }

    random() {
        if (typeof this.seed === 'number') {
            const x = Math.sin(this.seed++) * 10000;
            return x - Math.floor(x);
        }
        return Math.random();
    }

    generate() {
        // Initialize with Void (-1)
        for (let y = 0; y < this.height; y++) {
            this.grid[y] = [];
            for (let x = 0; x < this.width; x++) {
                this.grid[y][x] = -1;
            }
        }

        const roomCount = 25; 
        const minSize = 4;
        const maxSize = 8; 

        for (let i = 0; i < roomCount; i++) {
            const w = Math.floor(this.random() * (maxSize - minSize + 1)) + minSize;
            const h = Math.floor(this.random() * (maxSize - minSize + 1)) + minSize;
            
            const x = Math.floor(this.random() * (this.width - w - 4)) + 2;
            const y = Math.floor(this.random() * (this.height - h - 4)) + 2;

            const newRoom = { x, y, w, h, center: { x: Math.floor(x + w / 2), y: Math.floor(y + h / 2) } };

            let failed = false;
            for (const other of this.rooms) {
                if (
                    newRoom.x < other.x + other.w + 1 &&
                    newRoom.x + newRoom.w > other.x - 1 &&
                    newRoom.y < other.y + other.h + 1 &&
                    newRoom.y + newRoom.h > other.y - 1
                ) {
                    failed = true;
                    break;
                }
            }

            if (!failed) {
                this.createRoom(newRoom);
                
                if (this.rooms.length > 0) {
                    const prev = this.rooms[this.rooms.length - 1];
                    this.connectRooms(prev.center, newRoom.center);
                }
                
                this.rooms.push(newRoom);
            }
        }

        this.generateWalls();

        let start = { x: Math.floor(this.width/2), y: Math.floor(this.height/2) };
        if (this.rooms.length > 0) {
            start = this.rooms[0].center;
        } else {
            // Fallback: Scan for first valid floor tile
            outer: for(let y = 0; y < this.height; y++) {
                for(let x = 0; x < this.width; x++) {
                    if (this.grid[y][x] === 1) {
                        start = {x, y};
                        break outer;
                    }
                }
            }
        }

        return {
            grid: this.grid,
            rooms: this.rooms,
            playerStart: start
        };
    }

    createRoom(room) {
        for (let y = room.y; y < room.y + room.h; y++) {
            for (let x = room.x; x < room.x + room.w; x++) {
                this.grid[y][x] = 1; // Floor
            }
        }
    }

    connectRooms(c1, c2) {
        // Use Manhattan L-shape routing instead of zigzag
        const x1 = c1.x;
        const y1 = c1.y;
        const x2 = c2.x;
        const y2 = c2.y;

        // Randomly decide whether to go Horizontal first or Vertical first
        if (this.random() < 0.5) {
            // Horizontal then Vertical
            this.createTunnel(x1, x2, y1, true);
            this.createTunnel(y1, y2, x2, false);
        } else {
            // Vertical then Horizontal
            this.createTunnel(y1, y2, x1, false);
            this.createTunnel(x1, x2, y2, true);
        }
    }

    createTunnel(start, end, constant, isHorizontal) {
        const min = Math.min(start, end);
        const max = Math.max(start, end);

        for (let i = min; i <= max; i++) {
            if (isHorizontal) {
                this.grid[constant][i] = 1;
                // Make tunnels wider (2 wide)
                if (constant + 1 < this.height) this.grid[constant+1][i] = 1;
            } else {
                this.grid[i][constant] = 1;
                if (constant + 1 < this.width) this.grid[i][constant+1] = 1;
            }
        }
    }

    generateWalls() {
        const changes = [];

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                if (this.grid[y][x] === -1) {
                    // Check neighbors
                    let hasFloorNeighbor = false;
                    for(let dy = -1; dy <= 1; dy++) {
                        for(let dx = -1; dx <= 1; dx++) {
                            if (dy === 0 && dx === 0) continue;
                            const ny = y + dy;
                            const nx = x + dx;
                            if (ny >= 0 && ny < this.height && nx >= 0 && nx < this.width) {
                                if (this.grid[ny][nx] === 1) {
                                    hasFloorNeighbor = true;
                                    break;
                                }
                            }
                        }
                        if(hasFloorNeighbor) break;
                    }

                    if (hasFloorNeighbor) {
                        changes.push({x, y});
                    }
                }
            }
        }

        // Apply changes
        for (const c of changes) {
            this.grid[c.y][c.x] = 0; // Wall
        }
    }

    getFloorPositions() {
        const floors = [];
        for(let y=0; y<this.height; y++) {
            for(let x=0; x<this.width; x++) {
                if(this.grid[y][x] === 1) {
                    floors.push({x, y});
                }
            }
        }
        return floors;
    }
}
