const ARGON = CONFIG.ARGON;
import { MODULE_ID } from "../utilities.js";

class CosmereSkillDrawerButton extends ARGON.DRAWER.DrawerButton {
    constructor(actor, skillKey, skillConfig, actorSkillData, surgePowerItem = null) {
        const rank = actorSkillData?.rank ?? 0;
        const mod = actorSkillData?.mod?.value ?? 0;
        const isSurge = skillConfig?.core === false;
        const iconSrc = isSurge
            ? (surgePowerItem?.img ?? "systems/cosmere-rpg/assets/icons/cosmere/svg/star_cosmere.svg")
            : `modules/enhancedcombathud-cosmere-rpg/imgs/skills/${SKILL_ICON_MAP[skillKey]}`;

        const modWeight = rank >= 1 ? "700" : "400";
        const opacity = rank === 0 ? "0.5" : "1";
        const iconClass = isSurge ? "cosmere-skill-icon cosmere-skill-icon-surge" : "cosmere-skill-icon";
        const labelHTML = `<img src="${iconSrc}" class="${iconClass}"><span class="cosmere-skill-mod" style="font-weight:${modWeight};">${mod}</span>`;

        super([{
            label: labelHTML,
            style: `opacity:${opacity};`,
            onClick: () => actor.rollSkill(skillKey),
            interactive: true,
        }]);

        this._actor = actor;
        this.skillKey = skillKey;
        this.skillConfig = skillConfig;
        this.rank = rank;
        this.mod = mod;
    }

    get actor() { return this._actor; }

    get hasTooltip() { return true; }

    async getTooltipData() {
        const attrKey = this.skillConfig?.attribute;
        const attrCfg = CONFIG.COSMERE.attributes[attrKey] ?? {};
        const attrValue = this.actor?.system?.attributes?.[attrKey]?.value ?? 0;
        return {
            title: game.i18n.localize(this.skillConfig?.label ?? this.skillKey),
            subtitle: game.i18n.localize(attrCfg?.label ?? ""),
            description: `<p>Rank: ${this.rank}<br>Mod: ${attrValue} (attr) + ${this.rank} (rank) = ${this.mod}</p>`,
        };
    }
}

const SKILL_ICON_MAP = {
    ath: "sprint.svg",
    hwp: "battle-axe.svg",
    agi: "feather.svg",
    lwp: "stiletto.svg",
    stl: "hood.svg",
    thv: "lockpicks.svg",
    cra: "anvil-impact.svg",
    ded: "brain.svg",
    lor: "book-cover.svg",
    med: "health-normal.svg",
    dis: "yin-yang.svg",
    inm: "terror.svg",
    ins: "light-bulb.svg",
    prc: "eye.svg",
    sur: "campfire.svg",
    dec: "drama-masks.svg",
    lea: "flying-flag.svg",
    prs: "talk.svg",
};

function resolvePowerSkillKey(item) {
    return item?.system?.customSkill ? item?.system?.skill : item?.system?.id;
}

function buildSurgePowerMap(actor) {
    const map = {};
    for (const item of actor?.items ?? []) {
        if (item.type !== "power") { continue; }
        const skillKey = resolvePowerSkillKey(item);
        if (skillKey) {
            map[skillKey] = item;
        }
    }
    return map;
}

export default class CosmereSkillsDrawer extends ARGON.DRAWER.DrawerPanel {
    constructor(...args) {
        super(...args);
    }

    get classes() {
        return [...super.classes, "cosmere-skills-drawer"];
    }

    get title() { return `${game.i18n.localize("COSMERE.Actor.Attribute.name_plural")} / ${game.i18n.localize("COSMERE.Actor.Skill.label_p")}`; }

    get categories() {
        const layout = game.settings.get(MODULE_ID, "skillsDrawerLayout");
        return layout === "grid"
            ? this._getGridCategories()
            : this._getTextCategories();
    }

    _getTextCategories() {
        const skills = CONFIG.COSMERE.skills;

        const skillButtons = [];
        const actorSkills = this.actor.system.skills;
        for (const skill in skills) {
            if (actorSkills[skill]?.unlocked === false) { continue; }

            skillButtons.push(new ARGON.DRAWER.DrawerButton([{
                label: game.i18n.localize(skills[skill].label),
                onClick: () => {
                    this.actor.rollSkill(skill);
                }
            }]));
        }

        const attributes = CONFIG.COSMERE.attributes;
        const attrButtons = [];
        for(const attr in attributes) {
            attrButtons.push(new ARGON.DRAWER.DrawerButton([{
                label: game.i18n.localize(attributes[attr].label),
                onClick: () => {
                    this.actor.rollSkill(skill);
                }
            }]));
        }

        return [{
            captions: [
                {
                    label: game.i18n.localize("COSMERE.Actor.Skill.label_p"),
                    align: "left",
                }
            ],
            buttons: skillButtons,
        },
        {
            captions: [
                {
                    label: game.i18n.localize("COSMERE.Actor.Attribute.name_plural"),
                    align: "left",
                }
            ],
            buttons: attrButtons,
        }];
    }

    _getGridCategories() {
        const skillsCfg = CONFIG.COSMERE.skills;
        const attrsCfg = CONFIG.COSMERE.attributes;
        const groupsCfg = CONFIG.COSMERE.attributeGroups;
        const actorSkills = this.actor.system.skills;
        const surgePowerMap = buildSurgePowerMap(this.actor);

        const buildSkillButton = (skillKey) => new CosmereSkillDrawerButton(
            this.actor,
            skillKey,
            skillsCfg[skillKey],
            actorSkills[skillKey] ?? {},
            surgePowerMap[skillKey] ?? null,
        );

        const buildGroupSection = (groupKey, i18nKey) => {
            const group = groupsCfg[groupKey];
            const skillKeys = group.attributes.flatMap((attrKey) => attrsCfg[attrKey].skills);
            const visibleSkillKeys = skillKeys.filter((skillKey) => actorSkills[skillKey]?.unlocked !== false);

            return {
                captions: [{
                    label: game.i18n.localize(i18nKey),
                    align: "left",
                }],
                gridCols: "1fr",
                buttons: visibleSkillKeys.map(buildSkillButton),
            };
        };

        const sections = [
            buildGroupSection("phy", "COSMERE.AttributeGroup.Physical.long"),
            buildGroupSection("cog", "COSMERE.AttributeGroup.Cognitive.long"),
            buildGroupSection("spi", "COSMERE.AttributeGroup.Spiritual.long"),
        ];

        const surgeKeys = Object.keys(skillsCfg).filter((skillKey) =>
            skillsCfg[skillKey].core === false && actorSkills[skillKey]?.unlocked === true
        );

        if (surgeKeys.length > 0) {
            sections.push({
                captions: [{
                    label: game.i18n.localize("enhancedcombathud-cosmere-rpg.skills.group.surge"),
                    align: "left",
                }],
                gridCols: "1fr",
                buttons: surgeKeys.map(buildSkillButton),
            });
        }

        return sections;
    }

    async _renderInner(...args) {
        const result = await super._renderInner(...args);
        const isGrid = game.settings.get(MODULE_ID, "skillsDrawerLayout") === "grid";
        this.element?.classList?.toggle("skills-grid-mode", isGrid);
        return result;
    }
}
