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
            el.appendChild(this._buildGroupRow(group, "action"));
        }

        // ── Section A: Reaction groups ──────────────────────────────────────
        for (const group of combatant.reactionsAvailable ?? []) {
            el.appendChild(this._buildGroupRow(group, "reaction"));
        }

        // ── Section B: Movement budget ──────────────────────────────────────
        el.appendChild(this._buildMovementSection(combatant));
    }

    // -----------------------------------------------------------------------
    // DOM builders
    // -----------------------------------------------------------------------

    /**
     * Build one row of cosmere-icon pips for a single ActionGroup.
     * Uses a single character with CSS masking for partial spend states.
     * No click handlers — display only.
     *
     * @param {object} group       - CAE ActionGroup instance
     * @param {string} type        - "action" or "reaction"
     * @returns {HTMLElement}
     */
    _buildGroupRow(group, type) {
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

        let total = group.max ?? 0;
        let remaining = group.remaining ?? 0;
        
        let charsToRender = [];
        if (type === "reaction") {
            // Reactions are typically 'r' repeated
            for (let i = 0; i < total; i++) {
                charsToRender.push({
                    glyph: "r",
                    spentRatio: i >= remaining ? 100 : 0
                });
            }
        } else {
            // Actions use condensed glyphs (1, 2, 3)
            let tempTotal = total;
            let tempRemaining = remaining;
            
            while (tempTotal > 0) {
                let size = Math.min(tempTotal, 3);
                let glyphRem = Math.max(0, Math.min(tempRemaining, size));
                
                charsToRender.push({
                    glyph: size.toString(),
                    spentRatio: size === 0 ? 0 : ((size - glyphRem) / size) * 100
                });
                
                tempTotal -= size;
                tempRemaining -= size;
            }
        }

        for (const pipObj of charsToRender) {
            const icon = document.createElement("i");
            icon.classList.add("cosmere-icon", "ae-pip");
            icon.textContent = pipObj.glyph;
            icon.style.setProperty("--pip-spent-ratio", `${pipObj.spentRatio}%`);
            pips.appendChild(icon);
        }

        row.appendChild(pips);
        return row;
    }

    /**
     * Build the movement matrix display.
     * Iterates over all movement modes and builds groups for valid ones.
     *
     * @param {Combatant} combatant
     * @returns {HTMLElement}
     */
    _buildMovementSection(combatant) {
        const section = document.createElement("div");
        section.classList.add("ae-movement-matrix");

        const activeMode = this.token?.document?.movementAction ?? "walk";
        const sceneDistance = canvas?.scene?.dimensions?.distance ?? 5;
        
        // Grab remaining actions for potential movement
        const baseGroup = combatant.actionsAvailableGroups?.find(g => (g.name ?? "base") === "base");
        const remainingActions = baseGroup?.remaining ?? 0;

        const consumedMovementFlags = combatant.getFlag("enhancedcombathud-cosmere-rpg", "consumedMovement") || {};
        const remainingMovementFlags = combatant.getFlag(AE_MODULE_ID, "remainingMovementFromLastAction") || {};

        const movementModes = ["walk", "swim", "fly", "burrow", "climb"];

        const createMovementSquare = (type) => {
            const sq = document.createElement("div");
            sq.classList.add("ae-movement-square", type);
            return sq;
        };

        for (const mode of movementModes) {
            const actorSpeed = this.actor?.system?.movement?.[mode]?.rate?.value ?? 0;
            const consumedFeet = consumedMovementFlags[mode] ?? 0;
            const budgetFeet = remainingMovementFlags[mode] ?? 0;
            
            // Only show mode if actor naturally has it, or has moved/banked it
            if (actorSpeed <= 0 && consumedFeet <= 0 && budgetFeet <= 0) continue;

            const baseSpeedSquares = Math.max(1, Math.floor(actorSpeed / sceneDistance));
            const consumedSquares = Math.max(0, Math.floor(consumedFeet / sceneDistance));
            const budgetSquares = Math.max(0, Math.floor(budgetFeet / sceneDistance));
            const isSelected = (mode === activeMode);
            const safeRemainingActions = Math.max(0, remainingActions);
            const committedSquares = consumedSquares + budgetSquares;
            const committedColumns = Math.max(1, Math.ceil(committedSquares / baseSpeedSquares));
            const potentialColumns = isSelected ? safeRemainingActions : 0;
            
            // Render the mode group
            const groupEl = document.createElement("div");
            groupEl.classList.add("ae-mode-group");
            if (isSelected) groupEl.classList.add("ae-mode-active");

            // Build grid wrapper with inline height constraint
            const gridEl = document.createElement("div");
            gridEl.classList.add("ae-grid-container");
            gridEl.style.setProperty("--ae-grid-rows", String(baseSpeedSquares));

            // Build committed movement columns: consumed first, then budget.
            let remainingConsumed = consumedSquares;
            let remainingBudget = budgetSquares;
            for (let colIdx = 0; colIdx < committedColumns; colIdx++) {
                const columnEl = document.createElement("div");
                columnEl.classList.add("ae-action-column");

                for (let rowIdx = 0; rowIdx < baseSpeedSquares; rowIdx++) {
                    if (remainingConsumed > 0) {
                        columnEl.appendChild(createMovementSquare("consumed"));
                        remainingConsumed -= 1;
                        continue;
                    }
                    if (remainingBudget > 0) {
                        columnEl.appendChild(createMovementSquare("budget"));
                        remainingBudget -= 1;
                        continue;
                    }
                    break;
                }

                gridEl.appendChild(columnEl);
            }

            // Build one full potential column per remaining action for active mode.
            for (let actionIdx = 0; actionIdx < potentialColumns; actionIdx++) {
                const columnEl = document.createElement("div");
                columnEl.classList.add("ae-action-column");

                for (let rowIdx = 0; rowIdx < baseSpeedSquares; rowIdx++) {
                    columnEl.appendChild(createMovementSquare("potential"));
                }

                gridEl.appendChild(columnEl);
            }
            
            groupEl.appendChild(gridEl);

            // Labels
            const labelEl = document.createElement("div");
            labelEl.classList.add("ae-mode-label");
            let labelHtml = `<span>${consumedFeet} / ${budgetFeet} ft</span><br/><span class="ae-mode-name">${mode}</span>`;
            if (isSelected && safeRemainingActions > 0) {
                labelHtml += `<br/><span class="ae-mode-potential">+${actorSpeed * remainingActions} ft pot.</span>`;
            }
            labelEl.innerHTML = labelHtml;
            groupEl.appendChild(labelEl);

            section.appendChild(groupEl);
        }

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

    onTokenUpdate(updates, context) {
    }
}
