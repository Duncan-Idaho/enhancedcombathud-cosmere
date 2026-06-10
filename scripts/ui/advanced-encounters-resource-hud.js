const AE_MODULE_ID = "cosmere-advanced-encounters";

export default class AdvancedEncountersResourceHud extends CONFIG.ARGON.MovementHud {

    // -----------------------------------------------------------------------
    // Combatant resolution
    // -----------------------------------------------------------------------

    /**
     * Returns the CAE combatant whose action state should be displayed in the
     * HUD for this actor.
     *
     * For regular actors there is exactly one combatant entry per actor.
     *
     * For boss actors Advanced Encounters creates two entries (fast + slow).
     * We display the fast combatant's groups as long as the fast turn has not
     * fully ended, i.e. while:
     *   - the fast combatant has not yet been marked activated, OR
     *   - the fast combatant is the currently acting combatant
     *     (activated but its turn not yet ended via nextTurn).
     * Once both conditions fail we fall through to the slow combatant.
     *
     * @returns {Combatant|undefined}
     */
    getCombatant() {
        const combatants = game.combat?.getCombatantsByActor(this.actor) ?? [];
        if (combatants.length === 0) return undefined;
        if (combatants.length === 1) return combatants[0];

        // Boss: find the fast and slow entries
        const fast = combatants.find(c => c.turnSpeed === "fast");
        const slow = combatants.find(c => c.turnSpeed === "slow") ?? combatants[0];

        if (!fast) return slow;

        const fastPhaseActive =
            !fast.activated ||
            game.combat?.combatant?.id === fast.id;

        return fastPhaseActive ? fast : slow;
    }

    // -----------------------------------------------------------------------
    // Base class overrides
    // -----------------------------------------------------------------------

    get classes() {
        return ["movement-hud", "ae-resource-hud"];
    }

    get visible() {
        return game.combat?.started;
    }

    // -----------------------------------------------------------------------
    // Main render
    // -----------------------------------------------------------------------

    /**
     * Rebuild the resource HUD contents:
     *   Section A – action/reaction pips (one icon per pip, cosmere font)
     *   Section B – CAE movement budget for the current token movement mode
     */
    updateResource() {
        const el = this.element;
        if (!el) return;

        el.innerHTML = "";

        const combatant = this.getCombatant();
        if (!combatant) return;

        // ── Section A: Action groups ────────────────────────────────────────
        for (const group of combatant.actionsAvailableGroups ?? []) {
            el.appendChild(this._buildGroupRow(group, "1"));
        }

        // ── Section A: Reaction groups ──────────────────────────────────────
        for (const group of combatant.reactionsAvailable ?? []) {
            el.appendChild(this._buildGroupRow(group, "r"));
        }

        // ── Section B: Movement budget ──────────────────────────────────────
        const movementBudget = combatant.getFlag(AE_MODULE_ID, "remainingMovementFromLastAction");
        if (movementBudget) {
            el.appendChild(this._buildMovementSection(movementBudget));
        }
    }

    // -----------------------------------------------------------------------
    // DOM builders
    // -----------------------------------------------------------------------

    /**
     * Build one row of cosmere-icon pips for a single ActionGroup.
     * Remaining pips use the active glyph; spent pips are dimmed.
     * No click handlers — display only.
     *
     * @param {object} group       - CAE ActionGroup instance
     * @param {string} glyph       - Cosmere font character: "1" for actions, "r" for reactions
     * @returns {HTMLElement}
     */
    _buildGroupRow(group, glyph) {
        const row = document.createElement("div");
        row.classList.add("ae-action-group");

        // Only show a group label when the group has a non-default name
        const rawName = group.name ?? "base";
        if (rawName !== "base") {
            const label = document.createElement("span");
            label.classList.add("ae-group-label");
            label.textContent = rawName;
            row.appendChild(label);
        }

        const pips = document.createElement("div");
        pips.classList.add("ae-pips");

        const total = group.max ?? 0;
        const remaining = group.remaining ?? 0;

        for (let i = 0; i < total; i++) {
            const icon = document.createElement("i");
            icon.classList.add("cosmere-icon", "ae-pip");
            icon.classList.toggle("ae-pip-spent", i >= remaining);
            icon.textContent = glyph;
            pips.appendChild(icon);
        }

        row.appendChild(pips);
        return row;
    }

    /**
     * Build the movement budget display for the current token movement mode.
     *
     * @param {Record<string, number>} movementBudget
     * @returns {HTMLElement}
     */
    _buildMovementSection(movementBudget) {
        const section = document.createElement("div");
        section.classList.add("ae-movement-section");

        const mode = this.token?.document?.movementAction ?? "walk";
        const grantedFeet = movementBudget[mode] ?? 0;
        const sceneDistance = canvas?.scene?.dimensions?.distance ?? 5;
        const grantedSquares = Math.floor(grantedFeet / sceneDistance);

        // Spaces bar — always at least one cell so the section stays visible
        const spacesEl = document.createElement("div");
        spacesEl.classList.add("movement-spaces");
        const cells = Math.max(grantedSquares, 1);
        for (let i = 0; i < cells; i++) {
            const space = document.createElement("div");
            space.classList.add("movement-space");
            if (i < grantedSquares) space.classList.add("ae-movement-granted");
            spacesEl.appendChild(space);
        }
        section.appendChild(spacesEl);

        // Text: squares remaining + movement icon
        const textEl = document.createElement("div");
        textEl.classList.add("movement-text");

        const inner = document.createElement("div");
        const currentSpan = document.createElement("span");
        currentSpan.classList.add("movement-current");
        currentSpan.textContent = String(grantedSquares);
        inner.appendChild(currentSpan);

        const movementIcon = CONFIG.Token?.movement?.actions?.[mode]?.img;
        if (movementIcon) {
            const img = document.createElement("img");
            img.src = movementIcon;
            inner.appendChild(img);
        } else {
            const icon = document.createElement("i");
            icon.classList.add("fas", "fa-person-walking");
            inner.appendChild(icon);
        }
        textEl.appendChild(inner);

        textEl.appendChild(document.createElement("br"));
        textEl.appendChild(document.createTextNode(`${grantedFeet} ft`));

        section.appendChild(textEl);
        return section;
    }

    // -----------------------------------------------------------------------
    // Lifecycle hooks
    // -----------------------------------------------------------------------

    async render(...args) {
        await super.render(...args);
        this.updateResource();
    }

    _onNewTurn(combat, updates) {
        this.updateResource();
    }

    _onNewRound(combat, updates) {
        this.updateResource();
    }
}
