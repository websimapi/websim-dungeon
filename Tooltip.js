
export class Tooltip {
    constructor() {
        this.element = document.getElementById('tooltip');
        this.nameEl = document.getElementById('tooltip-name');
        this.subEl = document.getElementById('tooltip-sub');
        this.statsEl = document.getElementById('tooltip-stats');
        this.funcEl = document.getElementById('tooltip-func');
        this.descEl = document.getElementById('tooltip-desc');
        this.visible = false;
        
        window.addEventListener('mousemove', this.updatePosition.bind(this));
    }

    show(item) {
        this.visible = true;
        this.element.classList.remove('hidden');
        
        this.nameEl.textContent = item.name;
        
        // Type / Rarity Sub-header
        const typeStr = item.slot ? item.slot.toUpperCase() : (item.type ? item.type.toUpperCase() : 'MISC');
        const rarityStr = item.rarity ? item.rarity.toUpperCase() : 'COMMON';
        this.subEl.textContent = `${rarityStr} ${typeStr}`;
        this.subEl.style.fontStyle = 'italic'; // Ensure italic

        // Color Support
        if (item.color) {
            this.nameEl.style.color = item.color;
            this.element.style.borderColor = item.color;
            this.element.style.backgroundColor = this.darkenColor(item.color, 0.15);
            this.subEl.style.color = this.darkenColor(item.color, 0.8);
        } else {
            this.nameEl.style.color = 'var(--highlight-color)';
            this.element.style.borderColor = 'var(--fg-color)';
            this.element.style.backgroundColor = '#000';
            this.subEl.style.color = '#888';
        }

        // Stats
        this.statsEl.innerHTML = '';
        if (item.stats) {
            for (const [key, value] of Object.entries(item.stats)) {
                // Skip 'Effect' stat if functional description handles it (cleaner)
                // But keeping generic stats logic is safer, factory handles keys
                const row = document.createElement('div');
                row.className = 'stat-row';
                row.innerHTML = `<span style="color: #999">${key}</span> <span style="color: #eee; font-weight:bold;">${value}</span>`;
                this.statsEl.appendChild(row);
            }
        }

        // Functional Description (e.g. Heals X)
        if (item.functionalDescription) {
            this.funcEl.textContent = item.functionalDescription;
            this.funcEl.style.display = 'block';
        } else {
            this.funcEl.style.display = 'none';
        }

        // Flavor Description
        this.descEl.textContent = item.description;
        
        // Value appended to desc container? Or separate? 
        // Prompt says "in the info box". Current implementation appends value to desc.
        const def = item.id && window.game && window.game.factory ? window.game.factory.definitions[item.id] : null;
        const val = def ? def.value : (item.value || '0g');
        const valDiv = document.createElement('div');
        valDiv.className = 'tooltip-value';
        valDiv.textContent = val;
        this.descEl.appendChild(valDiv);
    }

    hide() {
        this.visible = false;
        this.element.classList.add('hidden');
    }

    darkenColor(color, factor = 0.2) {
        if(!color) return '#111';
        let c = color.substring(1);
        if (c.length === 3) c = c.split('').map(x=>x+x).join('');
        const num = parseInt(c, 16);
        let r = (num >> 16) & 255;
        let g = (num >> 8) & 255;
        let b = num & 255;
        return `rgb(${Math.floor(r*factor)},${Math.floor(g*factor)},${Math.floor(b*factor)})`;
    }

    updatePosition(event) {
        if (!this.visible) return;
        
        const offset = 15;
        let x = event.clientX + offset;
        let y = event.clientY + offset;
        
        const rect = this.element.getBoundingClientRect();
        if (x + rect.width > window.innerWidth) {
            x = event.clientX - rect.width - offset;
        }
        if (y + rect.height > window.innerHeight) {
            y = event.clientY - rect.height - offset;
        }
        
        this.element.style.left = x + 'px';
        this.element.style.top = y + 'px';
    }
}
