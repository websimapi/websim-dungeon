
import * as THREE from 'https://esm.sh/three@0.160.0';

export const BUFF_TYPES = {
    REGEN: 'regen',
    POISON: 'poison' // Example for future use
};

export class BuffSystem {
    /**
     * Creates a buff object.
     * @param {string} type - From BUFF_TYPES
     * @param {number} duration - Seconds
     * @param {object} data - Extra data (e.g., amountPerTick)
     */
    static createBuff(type, duration, data = {}) {
        return { 
            type, 
            duration, 
            maxDuration: duration, 
            data, 
            tickTimer: 0 
        };
    }

    /**
     * Applies a buff to an entity. If buff exists, refreshes it.
     */
    static applyBuff(entity, type, duration, data = {}) {
        if (!entity.buffs) entity.buffs = [];

        const existing = entity.buffs.find(b => b.type === type);
        if (existing) {
            // Refresh
            existing.duration = duration;
            existing.maxDuration = duration;
            existing.data = data;
            existing.tickTimer = 0;
            return existing;
        } else {
            const newBuff = BuffSystem.createBuff(type, duration, data);
            entity.buffs.push(newBuff);
            return newBuff;
        }
    }

    /**
     * Updates buffs on an entity.
     * @param {object} entity - The player or enemy object.
     * @param {number} dt - Delta time in seconds.
     * @param {function} visualCallback - Function(position, text, color) to spawn UI numbers.
     */
    static update(entity, dt, visualCallback) {
        if (!entity.buffs) return;

        for (let i = entity.buffs.length - 1; i >= 0; i--) {
            const buff = entity.buffs[i];
            buff.duration -= dt;
            buff.tickTimer += dt;

            // Handle Ticks
            if (buff.type === BUFF_TYPES.REGEN) {
                // Tick every 1 second
                if (buff.tickTimer >= 1.0) {
                    const amount = buff.data.amountPerTick || 1;
                    let healed = false;
                    let pos = null;

                    // Handle Player Stats Structure
                    if (entity.playerStats) {
                        if (entity.playerStats.hp < entity.playerStats.maxHp) {
                            entity.playerStats.hp = Math.min(entity.playerStats.maxHp, entity.playerStats.hp + amount);
                            healed = true;
                            pos = entity.position ? entity.position.clone() : new THREE.Vector3(0,0,0); 
                        }
                    } 
                    // Handle Enemy Stats Structure
                    else if (entity.health !== undefined) {
                        if (entity.health < entity.maxHealth) {
                            entity.health = Math.min(entity.maxHealth, entity.health + amount);
                            healed = true;
                            pos = entity.mesh.position.clone();
                        }
                    }

                    if (healed && visualCallback && pos) {
                        pos.y += 2.0;
                        visualCallback(pos, `+${amount.toFixed(0)}`, '#00ff00');
                    }

                    buff.tickTimer = 0;
                }
            }

            // Cleanup expired
            if (buff.duration <= 0) {
                entity.buffs.splice(i, 1);
            }
        }
    }
}
