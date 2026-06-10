import CosmerePortrait from "./ui/portrait.js";
import { CosmereTurnPanel } from "./ui/turn-panel/index.js";
import CosmereSkillsDrawer from "./ui/drawer.js";
import CosmereWeaponSets from "./ui/weapon-sets.js"
import CosmereMovementHUD from "./ui/movement-hud.js";
import AdvancedEncountersResourceHud from "./ui/advanced-encounters-resource-hud.js";
import CosmereRestButtons from "./ui/rest-buttons.js";
import CosmereStrikeHUD from "./ui/strike-hud.js";
import CosmereActionHUD from "./ui/action-hud.js";
import setupUtilities from "./utilities.js";
import registerSettings from "./settings.js";
import { MODULE_ID, refreshAllActions } from "./utilities.js";

const ADVANCED_ENCOUNTERS_ID = "cosmere-advanced-encounters";

// ---------------------------------------------------------------------------
// Turn and Movement Lifecycle Tracking
// ---------------------------------------------------------------------------

/**
 * Track movement per mode as the token physically moves on the canvas.
 * Relies on the v12 updateToken hook (after movement has occurred and not been blocked).
 */
Hooks.on("updateToken", (token, changes) => {
    // Only care if x, y, or elevation changed (meaning they actually moved)
    if (!("x" in changes || "y" in changes || "elevation" in changes)) return;

    if (!game.combat?.started || !token.inCombat) return;

    // Use movementHistory array from Foundry core to find the total cost of all movement segments
    const history = token.movementHistory;
    if (!history) return;

    let totalHistory = 0;
    for (const move of history) {
        totalHistory += (move.cost || 0);
    }

    const combatant = game.combat.getCombatantsByToken(token)?.[0];
    if (!combatant) return;

    // Only track if it's currently their phase
    if (game.combat.combatant?.id !== combatant.id) return;

    const mode = token.movementAction || "walk";
    const currentConsumed = combatant.getFlag(MODULE_ID, "consumedMovement") || {};
    
    let totalFlag = 0;
    for (const key of Object.keys(currentConsumed)) {
        totalFlag += (currentConsumed[key] || 0);
    }

    const delta = totalHistory - totalFlag;

    if (delta === 0) return;

    const newConsumed = { ...currentConsumed };

    if (delta > 0) {
        newConsumed[mode] = (newConsumed[mode] || 0) + delta;
    } else {
        // Delta is negative (e.g. GM hit Undo)
        // Subtract the absolute delta from the current mode, floor at 0
        newConsumed[mode] = Math.max(0, (newConsumed[mode] || 0) - Math.abs(delta));
    }

    combatant.setFlag(MODULE_ID, "consumedMovement", newConsumed);
});

/**
 * Reset tracked consumed movement when turns change
 */
Hooks.on("updateCombat", (combat, updates) => {
    if ("turn" in updates || "round" in updates) {
        const combatant = combat.combatant;
        if (combatant) {
            combatant.unsetFlag(MODULE_ID, "consumedMovement");
        }
    }
});

Hooks.once("argonInit", (CoreHUD) => {
    console.log("Loading Cosmere Combat HUD");
    CoreHUD.definePortraitPanel(CosmerePortrait);
    CoreHUD.defineDrawerPanel(CosmereSkillsDrawer);

    const mainPanels = [
        CosmereStrikeHUD,
        CosmereActionHUD,
        class extends CosmereActionHUD { get actionCost() { return 2; } },
        class extends CosmereActionHUD { get actionCost() { return 3; } },
        class extends CosmereActionHUD { get actionType() { return 'fre'; } },
        class extends CosmereActionHUD { get actionType() { return 'rea'; } },
        ];

    const includeSpeActions = game.settings.get(MODULE_ID, "includeSpePanel");
    if(includeSpeActions)
        mainPanels.push(class extends CosmereActionHUD { get actionType() { return 'spe'; } })

    const includePassTurn = game.settings.get(MODULE_ID, "includePassTurn"); //TODO: Make this a setting
    if(includePassTurn)
        mainPanels.push(CosmereTurnPanel);

    CoreHUD.defineMainPanels(mainPanels);
    CoreHUD.defineWeaponSets(CosmereWeaponSets);
    if (game.modules.get(ADVANCED_ENCOUNTERS_ID)?.active) {
        CoreHUD.defineMovementHud(AdvancedEncountersResourceHud);
    } else {
        CoreHUD.defineMovementHud(CosmereMovementHUD);
    }
    CoreHUD.defineButtonHud(CosmereRestButtons);
    CoreHUD.defineSupportedActorTypes(["character", "adversary"]);
});

//Gotta make sure settings are registered before the argon stuff is invoked
Hooks.once("init", registerSettings);
Hooks.once("ready", setupUtilities);

// Argon has no listener for updateCombatant (e.g. toggleTurnSpeed, markActivated, CAE action use).
// Refresh combat panel visibility and the resource HUD (pips + movement budget) on any combatant change.
Hooks.on("updateCombatant", () => {
    ui.ARGON?.components?.combat?.forEach((p) => p.updateVisibility());
    ui.ARGON?.components?.movement?.updateResource?.();
});

Hooks.on("renderSettingsConfig", (app, html, data) => {
    html = html instanceof jQuery ? html[0] : html;
    const thing = html.querySelector(`section[data-tab=${MODULE_ID}]`);
    thing.insertAdjacentHTML("beforeend",
        `<button id="${MODULE_ID}.refresh" title="Refreshes all cached actions and compendiums." style="flex:1"><i class="fa-solid fa-arrows-rotate"></i><label>Refresh All Actions</label></button>
         <p class="notes">Refreshes all cached compendiums and actions. Useful if you have added or removed actions or compendiums and want to refresh Argon.</p>                
    `);
    html.querySelector(`button[id="${MODULE_ID}.refresh"]`).addEventListener("click", (event) => { refreshAllActions().then(() => ui.ARGON.refresh()); });
});
