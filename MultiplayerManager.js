import * as THREE from 'https://esm.sh/three@0.160.0';
import { MeshFactory } from './MeshFactory.js';

export class MultiplayerManager {
    constructor(game) {
        this.game = game;
        this.room = new WebsimSocket();
        this.peers = {};
        this.remotePlayers = {}; // { clientId: { mesh, targetPos, targetRot, velocity } }
        this.isHost = false;
        this.hostingPartyId = null;
        this.connectedToHostId = null;
        this.isMultiplayerActive = false;

        // Sync timers
        this.lastSyncTime = 0;
        this.syncInterval = 50; // ms (20 updates/sec)

        this.lastEnemySyncTime = 0;
        this.enemySyncInterval = 100; // ms (10 updates/sec)
    }

    async initialize() {
        await this.room.initialize();
        this.setupNetworking();

        this.room.subscribePresence((presence) => {
            this.handlePresenceUpdate(presence);
        });

        this.room.subscribeRoomState((state) => {
            if (this.game.ui) this.game.ui.updatePartyList(state.parties || {});
            
            // Sync Dropped Items
            if (this.isMultiplayerActive && state.droppedItems) {
                this.syncDroppedItems(state.droppedItems);
            }
            
            // Sync Chests
            if (this.isMultiplayerActive && state.chests) {
                this.syncChests(state.chests);
            }
        });
    }

    setupNetworking() {
        this.room.onmessage = (event) => {
            const data = event.data;
            switch (data.type) {
                case 'ENEMY_SYNC':
                    if (!this.isHost && this.connectedToHostId === data.hostId) {
                        this.syncEnemies(data.enemies);
                    }
                    break;
                case 'DAMAGE_REQUEST':
                    if (this.isHost && data.targetId) {
                        this.handleDamageRequest(data.targetId, data.amount, data.fromClientId);
                    }
                    break;
                case 'PLAYER_ATTACK':
                    if (data.clientId !== this.room.clientId) {
                        this.handleRemoteAttack(data.clientId, data.weaponType);
                    }
                    break;
            }
        };
    }

    startHosting(mapMode) {
        this.isHost = true;
        this.connectedToHostId = null;
        this.isMultiplayerActive = true;

        // Register party in Room State
        const parties = this.room.roomState.parties || {};
        this.hostingPartyId = this.room.clientId;

        const myName = this.room.peers[this.room.clientId]?.username || "Unknown Kobold";

        this.room.updateRoomState({
            parties: {
                ...parties,
                [this.hostingPartyId]: {
                    hostName: myName,
                    map: mapMode,
                    players: 1,
                    timestamp: Date.now()
                }
            }
        });
    }

    joinParty(hostId, mapMode) {
        this.isHost = false;
        this.hostingPartyId = null;
        this.connectedToHostId = hostId;
        this.isMultiplayerActive = true;

        // Load the map matching the host
        if (mapMode === 'dungeon') this.game.loadDungeonMap();
        else if (mapMode === 'arena') this.game.loadArenaMap();
        else this.game.loadTestMap();
    }

    goOffline() {
        this.isMultiplayerActive = false;
        this.isHost = false;
        this.connectedToHostId = null;

        // Remove from party list if hosting
        if (this.hostingPartyId) {
            const parties = { ...this.room.roomState.parties };
            delete parties[this.hostingPartyId];
            this.room.updateRoomState({ parties });
            this.hostingPartyId = null;
        }
    }

    update(dt) {
        if (!this.isMultiplayerActive) return;

        // 1. Sync Self
        const now = Date.now();
        if (now - this.lastSyncTime > this.syncInterval) {
            this.lastSyncTime = now;

            // Get Equipment Visuals
            const equipment = {};
            if (this.game.player.userData.armor && this.game.player.userData.armor.group.visible) {
                equipment.armor = true;
                // Could sync colors too
            }
            // Simplified equipment sync (just weapons in hand?)
            // For now just basic presence

            this.room.updatePresence({
                position: this.game.player.position,
                rotation: this.game.player.rotation.y,
                map: this.game.currentMapMode,
                animState: this.game.isAttacking ? 'attack' : (this.game.isBlocking ? 'block' : 'idle'),
                hostId: this.connectedToHostId
            });
        }

        // 2. Host Logic: Sync Enemies
        if (this.isHost && now - this.lastEnemySyncTime > this.enemySyncInterval) {
            this.lastEnemySyncTime = now;
            this.broadcastEnemies();
        }

        // 3. Interpolate Remote Players
        this.updateRemotePlayers(dt);
    }

    broadcastEnemies() {
        const enemyData = this.game.enemies.map(e => ({
            id: e.id,
            type: e.type,
            pos: e.mesh.position,
            rot: e.mesh.rotation.y,
            hp: e.health,
            maxHp: e.maxHealth,
            dead: e.dead
        }));

        this.room.send({
            type: 'ENEMY_SYNC',
            hostId: this.room.clientId,
            enemies: enemyData,
            echo: false
        });
    }

    syncEnemies(remoteEnemies) {
        // Simple sync: Match IDs, lerp positions
        // If ID missing locally, spawn it. If ID missing remotely, kill it locally.

        const localMap = new Map(this.game.enemies.map(e => [e.id, e]));
        const remoteIds = new Set();

        remoteEnemies.forEach(data => {
            remoteIds.add(data.id);
            let enemy = localMap.get(data.id);

            if (!enemy) {
                // Spawn new
                // Use EntityManager helper if possible, but we need specific ID
                // We'll manually inject for now to ensure ID match
                // Note: type is needed
                if (data.type === 'cultist') {
                    this.game.entityManager.spawnCultists(1, [data.pos]);
                } else if (data.type === 'dummy') {
                    this.game.entityManager.spawnDummies(1, [data.pos]);
                } else if (data.type === 'pedestal') {
                    this.game.entityManager.spawnPedestal(); 
                    // Move it to correct pos
                    const newPed = this.game.enemies[this.game.enemies.length-1];
                    newPed.mesh.position.copy(data.pos);
                }

                // Get the newly created enemy (last in list usually)
                enemy = this.game.enemies[this.game.enemies.length - 1];
                // Force ID match
                enemy.id = data.id;
                localMap.set(data.id, enemy); // Update map
            }

            // Update State
            // Don't snap position if dead to avoid corpse jitter
            if (!enemy.dead) {
                const targetPos = new THREE.Vector3(data.pos.x, data.pos.y, data.pos.z);
                if (enemy.mesh.position.distanceTo(targetPos) > 5.0) {
                    enemy.mesh.position.copy(targetPos); // Teleport if too far
                } else {
                    enemy.mesh.position.lerp(targetPos, 0.2);
                }

                // Rotation (lerp angle)
                // Simplified
                enemy.mesh.rotation.y = data.rot;
            }

            // Sync Health
            if (enemy.health !== data.hp) {
                const diff = enemy.health - data.hp;
                if (diff > 0) {
                    // Took damage
                    this.game.ui.spawnDamageNumber(Math.floor(diff), enemy.mesh.position.clone().add(new THREE.Vector3(0,2,0)));
                    this.game.vfx.spawnBlood(enemy.mesh.position.clone().add(new THREE.Vector3(0,1,0)), new THREE.Vector3(0,0,1), 0.5);
                }
                enemy.health = data.hp;
                enemy.maxHealth = data.maxHp;
            }

            // Sync Death
            if (data.dead && !enemy.dead) {
                this.game.killEnemy(enemy);
            }
        });

        // Cleanup local enemies that don't exist remotely (unless pedestal in arena, tricky logic)
        // Only if we have received a full list.
        if (remoteEnemies.length > 0) {
            this.game.enemies.forEach(e => {
                if (!remoteIds.has(e.id) && e.type !== 'pedestal') { // Keep pedestal for logic safety
                     // Remove silently
                     this.game.sceneManager.scene.remove(e.mesh);
                     e.dead = true; // Mark dead so loop skips
                }
            });
            this.game.enemies = this.game.enemies.filter(e => remoteIds.has(e.id) || e.type === 'pedestal');
        }
    }

    handleDamageRequest(targetId, amount, fromClientId) {
        const enemy = this.game.enemies.find(e => e.id === targetId);
        if (enemy && !enemy.dead) {
            enemy.health = Math.max(0, enemy.health - amount);
            // Visual feedback on host
            this.game.ui.spawnDamageNumber(amount, enemy.mesh.position.clone().add(new THREE.Vector3(0,2,0)), '#ffaaff'); // distinct color for remote dmg

            if (enemy.health <= 0) {
                this.game.killEnemy(enemy);
            }

            // Broadcast will happen next tick
        }
    }

    sendDamage(targetId, amount) {
        if (this.isHost) {
            this.handleDamageRequest(targetId, amount, this.room.clientId);
        } else if (this.connectedToHostId) {
            this.room.send({
                type: 'DAMAGE_REQUEST',
                hostId: this.connectedToHostId,
                targetId: targetId,
                amount: amount,
                echo: false
            });
            // Show local number immediately for feedback
            const enemy = this.game.enemies.find(e => e.id === targetId);
            if(enemy) this.game.ui.spawnDamageNumber(amount, enemy.mesh.position.clone().add(new THREE.Vector3(0,2,0)));
        }
    }

    handlePresenceUpdate(presence) {
        // Manage remote players
        const activeIds = new Set();

        Object.entries(presence).forEach(([clientId, data]) => {
            if (clientId === this.room.clientId) return; // Skip self

            // Filter: Only show players in same map and connected to same host (or if I am host, connected to me)
            // Or simplified: Just everyone in the same map type

            activeIds.add(clientId);

            if (!this.remotePlayers[clientId]) {
                this.createRemotePlayer(clientId);
            }

            const remote = this.remotePlayers[clientId];
            if (data.position) {
                 remote.targetPos.set(data.position.x, data.position.y, data.position.z);
            }
            if (data.rotation !== undefined) {
                 remote.targetRot = data.rotation;
            }

            // Visuals
            // TODO: Equipment sync
        });

        // Remove disconnected
        Object.keys(this.remotePlayers).forEach(id => {
            if (!activeIds.has(id)) {
                this.removeRemotePlayer(id);
            }
        });
    }

    createRemotePlayer(clientId) {
        const mesh = MeshFactory.createKobold();
        // Tint them slightly to distinguish?
        mesh.traverse(c => {
            if (c.isMesh && c.material) {
                // Clone material to avoid messing up local player
                c.material = c.material.clone();
                c.material.color.offsetHSL(0, 0, 0.1); 
            }
        });

        // Name tag
        const username = this.room.peers[clientId]?.username || "Unknown";
        // Simple sprite text? Or just ignore for now.

        this.game.sceneManager.scene.add(mesh);

        this.remotePlayers[clientId] = {
            mesh: mesh,
            targetPos: new THREE.Vector3(),
            targetRot: 0,
            velocity: new THREE.Vector3()
        };
    }

    removeRemotePlayer(clientId) {
        const p = this.remotePlayers[clientId];
        if (p) {
            this.game.sceneManager.scene.remove(p.mesh);
            delete this.remotePlayers[clientId];
        }
    }

    updateRemotePlayers(dt) {
        Object.values(this.remotePlayers).forEach(p => {
            p.mesh.position.lerp(p.targetPos, 10 * dt);
            // Angular lerp
            let diff = p.targetRot - p.mesh.rotation.y;
            while(diff > Math.PI) diff -= Math.PI*2;
            while(diff < -Math.PI) diff += Math.PI*2;
            p.mesh.rotation.y += diff * 10 * dt;
        });
    }

    handleRemoteAction(data) {
        // E.g. Attacks animations
        // Not implemented in this pass
    }
}