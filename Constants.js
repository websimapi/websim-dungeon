export const GAME_STATE = {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    INVENTORY: 'INVENTORY',
    GAME_OVER: 'GAME_OVER'
};

export const DAMAGE_TYPES = {
    PHYSICAL: 'physical',
    FIRE: 'fire',
    ICE: 'ice',
    LIGHTNING: 'lightning',
    POISON: 'poison'
};

export const COMBAT_CONFIG = {
    // Attack Range and Visuals (Defaults, overwritten by sizes)
    ATTACK_RANGE: 3.5, 
    SLASH_INNER: 0.5,
    SLASH_OUTER: 2.0, 
    SLASH_ANGLE: Math.PI * 0.6, 

    // Weapon Size Configs
    SIZES: {
        small: { range: 2.0, angle: Math.PI * 0.4, inner: 0.4, outer: 1.5, durationMult: 0.8 },
        medium: { range: 3.5, angle: Math.PI * 0.6, inner: 0.5, outer: 2.5, durationMult: 1.5 }, // Much Slower
        large: { range: 5.0, angle: Math.PI * 0.8, inner: 0.8, outer: 4.0, durationMult: 2.2 },   // Much Slower
        torch: { range: 2.0, angle: Math.PI * 0.4, inner: 0.4, outer: 1.5, durationMult: 0.8 }
    },
    
    // Attack Types
    ATTACK_TYPE: {
        SLASH: 'slash',
        THRUST: 'thrust'
    },

    // Elements
    ELEMENTS: {
        FIRE: 'fire'
    },

    // Timings
    ATTACK_COOLDOWN: 300, 
    COMBO_WINDOW: 1000, 
    
    // Enemy Timings
    ENEMY_ATTACK_COOLDOWN: 1500,
    ENEMY_WINDUP: 500, 
    ENEMY_RECOVERY: 500,

    // Dash
    DASH_DISTANCE: 8.0, 
    ROLL_DISTANCE: 5.0, 
    DASH_COOLDOWN: 1000,
    DASH_STAMINA_COST: 30,
    DASH_IFRAMES: 300, 
    ROLL_DURATION: 0.35, 
    
    // Screen Shake
    SHAKE_ON_HIT: 0.3,
    SHAKE_ON_DAMAGE: 0.6,
    SHAKE_DECAY: 10.0
};
