/* =====================================================================
   RISEN BALLBYLON (paid DLC, released Nov 12, 2026). DRAFT DATA.
   Recipes and character/building links come from launch guides
   (GameRant, Treyex Gaming, ballxpitguides.wiki). Every entry marked
   verify:true still needs checking against ballxpit.wiki.gg before merge.
   Descriptions now come from the game's own text (GAME_TEXT below). A "?" is a number the game
   fills in that the tracker doesn't have yet. "Pending wiki check" remains only for unlock text.
   ===================================================================== */
(function(){
  const D = window.GAME_DATA;
  const P = "Pending wiki check.";
  const tag = (arr, dlc) => arr.forEach(x => { x.dlc = x.dlc || dlc; });

  // Tag existing base game content so the DLC toggle can filter cleanly.
  ["baseBalls","evolvedBalls","basePassives","evolvedPassives","characters"].forEach(k => tag(D[k], "base"));

  const newBase = [
    { name:"Beast", description:"Latches onto an enemy and keeps damaging it until it dies.", characters:["The Scandalmonger"], unlock:P, damageTypes:["Base"], statusEffects:[], verify:true },
    { name:"Force", description:P, characters:["The Scrupulous Scoundrel","The Sentinel"], unlock:P, damageTypes:["Base"], statusEffects:[], verify:true },
    { name:"Water", description:P, characters:[], unlock:P, damageTypes:["Base"], statusEffects:[], verify:true },
    { name:"Wood",  description:P, characters:["The Potager"], unlock:P, damageTypes:["Base"], statusEffects:[], verify:true }
  ];

  const E = (name, a, b, description) => ({ name, slots:[[a],[b]], description: description || P, evolvesInto:[], tier:1, damageTypes:["Base"], statusEffects:[], verify:true });
  const newEvo = [
    E("Hedgehog","Beast","Bleed","Covered in spikes."),
    E("Kaiju","Beast","Earthquake","Causes earthquakes."),
    E("Thunderbird","Beast","Lightning"),
    E("Werewolf","Beast","Vampire"),
    E("Wolfpack","Beast","Brood Mother"),
    E("Bullet","Force","Iron"),
    E("Gale","Force","Wind"),
    E("Misfortune","Force","Dark","Curses enemies."),
    E("Stalagmite","Force","Earthquake"),
    E("Waterfall","Force","Water"),
    E("Rot","Water","Wood"),
    E("Siren","Water","Charm"),
    E("Steam","Water","Burn"),
    E("Tsunami","Water","Earthquake"),
    E("Water Bug","Water","Brood Mother"),
    E("Mudslide","Landslide","Water"),
    E("Ash","Wood","Burn"),
    E("Fruit","Wood","Cell"),
    E("Ironwood","Wood","Iron"),
    E("Ivy","Wood","Poison")
  ];

  // [passive, tied character, partner item, evolution]
  const PAS = [
    ["Ancient Ladle","The Potager","Magic Staff","Mystic Dipper"],
    ["Bent Spyglass","The Sentinel","Silver Blindfold","Eyeless Spyglass"],
    ["Charged Bracelet","The Conduit","Shortbow","Charged Bow"],
    ["Cracked Cinderblock","The Wallbreaker","Fractured Boulder","Handheld Rupture"],
    ["Crystal Decanter","The Scandalmonger","Midnight Oil","Liquid Flame"],
    ["Eldritch Gauntlet","The Right Hand Man","Diamond Hilted Dagger","Eldritch Dagger"],
    ["Fractured Boulder","The Makeshift Sisyphus","Magic Staff","Levitating Rock"],
    ["Goniometer","The Scrupulous Scoundrel","Emerald Hilted Dagger","Tilted Dagger"],
    ["Hand Drill","The Tunneller","Reacher's Spear","Reacher's Drill"],
    ["Hand Me Downs","The Empty Nester","Iron Onesie","Baby Armor"],
    ["Juggler's Club","The Juggler","Wagon Wheel","Juggler's Wheel"],
    ["Kris Knife","The Shade","Ruby Hilted Dagger","Shadow Blade"],
    ["Kunai","The Tiptoer","Everflowing Goblet","Blood Kunai"],
    ["Lucky Coin","The Spendthrift",null,null],
    ["Refracting Glass","The Recollector","Dynamite","Refracted Echo"],
    ["Rusted Blade","The Warrior","Vampiric Sword","Vampire's Kiss"],
    ["Silver Revolver","The Itchy Finger","Silver Bullet","Peacemaker"],
    ["Spiked Discipline","The Flagellant","Bottled Tornado","Relentless Whip"],
    ["Steel Bulwark","The Shieldbearer","Spiked Collar","Spiked Shield"],
    ["Teardrop Necklace","The Repentant","Sapphire Hilted Dagger","Teardrop Dagger"],
    ["Test Tube","The Physicist","Hourglass","Sands of Time"],
    ["Unkempt Cradle","The Cohabitants","Baby Rattle","Cradle of Filth"],
    ["Wrapped Explosive","The Embedded","Pressure Valve","Volatile Explosive"]
  ];
  const newPas = PAS.map(([name, ch]) => ({ name, description:P, appearance:"None", unlock:P, character:ch, verify:true }));
  // Crystal Decanter is also listed for The Carouser by one guide.
  newPas.find(p=>p.name==="Crystal Decanter").alsoCharacter = "The Carouser";

  const newEpas = PAS.filter(p=>p[3]).map(([a,, b, evo]) => ({ name:evo, slots:[[a],[b]], description:P, tier:1, verify:true }));
  // Fractured Boulder has a second recipe with Cracked Cinderblock (same as Handheld Rupture), already covered above.

  // [name, housing, blueprint stage, starting ball or null, ability]
  // Starting balls and abilities from the v1.308 game files (extracted by Tomas Kirnak, ball-x-pit-companion).
  const CH = [
    ["The Wallbreaker","Unwalled Garden","The FLOODEDxSEWERS","Earthquake","Balls teleport to the opposite side of the screen the first time hitting a wall."],
    ["The Scrupulous Scoundrel","Chiseled Dwelling","The FLOODEDxSEWERS","Force","Balls only bounce in perfect diagonals."],
    ["The Conduit","Copper Cottage","The SHADOWEDxALLEYS","Lightning","Area-of-effect damage from balls is centered on the player."],
    ["The Sentinel","Guard House","The CASTLExRAMPARTS","Force","Can aim and shoot in any direction (including behind you)."],
    ["The Recollector","Disheveled Studio","The CASTLExRAMPARTS","Time","Balls return to you after reaching your aim cursor, piercing enemies there and back."],
    ["The Right Hand Man","Circus Tent","The CASTLExRAMPARTS","Stone","After hitting the right wall, balls deal double damage. After hitting the left wall, balls deal half damage and go through enemies."],
    ["The Scandalmonger","Glass House","The OUTSTRETCHEDxSPIRE","Beast","Balls can briefly orbit around the aim cursor when on a return trajectory."],
    ["The Potager","Soup Kitchen","The OUTSTRETCHEDxSPIRE","Wood","All equipped special balls are fused into one ball when shot. Cannot fuse balls normally, and has no baby balls."]
  ];
  const newChars = CH.map(([name, house, stage, ball, ability]) => ({
    name, ball: ball || "Unknown", ability, unlock:`Build the ${house} (blueprint: ${stage})`, flavor:"", tags:[]
  }));

  // Descriptions as the game shows them (English text read from the game files dated Nov 21 2026).
  // {[name]} marks a number the game fills in from its own data; the site shows it as "?".
  const GAME_TEXT = {
    "Beast": "Attaches to enemies, dealing {[min_damage_second]}-{[max_damage_second]} damage per second until it's dead.",
    "Force": "Pierces enemies. Damage increases by {[damage_pct]} each time it hits an enemy (max {[max_damage_pct]}).",
    "Water": "Explodes into {[min_babies]}-{[max_babies]} baby water balls on hitting an enemy, dealing {[min_water_damage]}-{[max_water_damage]} damage to nearby enemies. Baby water balls deal reduced damage to an area around them on hit. Has a {[cooldown_length]} second cooldown before it can be shot again.",
    "Wood": "Deals {[min_aoe_damage]}-{[max_aoe_damage]} damage to nearby enemies. AOE damage increases by {[damage_pct]} each hit (max {[max_damage_pct]}).",
    "Hedgehog": "Inflicts {[bleed_amt]} stacks of bleed (Max {[bleed_max_stacks]} stacks) and emits {[min_babies]} - {[max_babies]} spiky baby balls on hitting an enemy.",
    "Kaiju": "Moves slowly and deals triple damage. Deals {[min_earthquake_damage]}-{[max_earthquake_damage]} damage to nearby units every second",
    "Thunderbird": "Attaches to enemies, dealing {[min_damage_second]}-{[max_damage_second]} damage per second while emitting lightning that deals {[min_lightning_damage]}-{[max_lightning_damage]} damage to nearby enemies.",
    "Werewolf": "Attaches to enemies, dealing {[min_damage_second]}-{[max_damage_second]} damage per second until it's dead. {[lifesteal_chance]} chance to heal you for {[lifesteal_heal]} when target dies.",
    "Wolfpack": "Spawns with {[pack_size]} other copies. Attaches to enemies, dealing {[min_damage_second]}-{[max_damage_second]} damage per second until it's dead.",
    "Bullet": "Pierces enemies. Initially deals {[damage_pct]} damage. Damage erodes by {[reduce_dmg_pct]} each time hitting an enemy (minimum {[min_damage_pct]}).",
    "Gale": "Knocks enemies into the air briefly, allowing balls to pass under them. Enemies are hurt for {[min_fall_damage]} - {[max_fall_damage]} damage upon falling back to the ground.",
    "Misfortune": "Deals {[damage_multiplier]}x damage and curses all enemies on first hit, destroying self afterwards. Cursed enemies are dealt {[min_curse_damage]}-{[max_curse_damage]} damage after being hit {[curse_delay]} times. {[cooldown_length]} second cooldown.",
    "Stalagmite": "Deals {[min_earthquake_damage]}-{[max_earthquake_damage]} damage to nearby units in a {[range]}x{[range]} tile square and knocks them into the air briefly, allowing balls to pass under them.",
    "Waterfall": "Creates a waterfall and destroys self upon hitting an enemy. The waterfall lasts for {[duration]} seconds and deals {[min_water_damage]}-{[max_water_damage]} damage / second to enemies within a {[range]} tile radius.",
    "Rot": "Deals {[damage_pct]} of enemy's current health as bonus damage but destroys itself after hitting an enemy. {[cooldown_length]} second cooldown.",
    "Siren": "Goes through enemies. Each hit has a {[charm_chance]} chance of charming the enemy for {[charm_length]} seconds.",
    "Steam": "Goes through enemies and leaves behind a trail of steam for the first {[emission_length]} seconds after being launched. Steam lasts for {[steam_lifetime]} seconds and deals {[min_steam_damage]} - {[max_steam_damage]} damage per second.",
    "Tsunami": "Goes through enemies and deals {[min_water_damage]} - {[max_water_damage]} damage in a large area, but is destroyed upon hitting an edge of the field.",
    "Water Bug": "Births a baby ball each time it hits an enemy.",
    "Mudslide": "Creates a mudslide and destroys self upon hitting an enemy. The landslide lasts for {[landslide_len]} seconds and deals {[min_landslide_damage]}-{[max_landslide_damage]} damage / second to enemies and slowing them within a {[range]} tile radius.",
    "Ash": "Goes through enemies and leaves behind a trail of ash for the first {[emission_length]} after being launched. Ash lasts for {[steam_lifetime]} seconds and applies 1 stack of burn per second (max {[max_burn_stacks]} stacks). Burn lasts for {[burn_length]} seconds. Burnt units are dealt {[min_burn_damage]}-{[max_burn_damage]} damage per stack per second.",
    "Fruit": "Destroyed after hitting {[hit_limit]} enemies, but heals you by {[heal_amt]} if it returns to you.",
    "Ironwood": "Deals {[min_aoe_damage]}-{[max_aoe_damage]} damage to nearby enemies. AOE damage increases by {[damage_pct]} each hit (max {[max_damage_pct]}).",
    "Ivy": "Applies 1 stack of ivy. Each stack deals {[min_poison_damage]}-{[max_poison_damage]} damage per second. Upon reaching {[max_overgrowth_stacks]}, consume all stacks and deal {[min_overgrowth_damage]}-{[max_overgrowth_damage]} damage to all nearby enemies.",
    "Ancient Ladle": "Your combined ball has a {[birth_chance]} chance of birthing a copy of one of its components with each bounce.",
    "Bent Spyglass": "Balls that are shot while aiming backwards deal {[damage_pct]} more damage.",
    "Charged Bracelet": "Increase range of all ball area-of-effects by an extra {[range_pct]}.",
    "Cracked Cinderblock": "After a special ball passes through a wall, spawn {[min_babies]} - {[max_babies]} baby balls where it emerges.",
    "Crystal Decanter": "Balls deal {[damage_pct]} more damage when in orbit.",
    "Eldritch Gauntlet": "Increase bonus damage after hitting the right wall by {[damage_pct]}.",
    "Fractured Boulder": "Increase area-of-effect damage (such as earthquake, laser, and lightning) and status effect damage (such as burn and poison) by {[damage_pct]}.",
    "Goniometer": "Balls' first bounce deals more damage based on how close to a perfect diagonal it is (up to {[damage_pct]}).",
    "Hand Drill": "Each time a ball loops around, it deals {[damage_pct]} extra damage on the next hit",
    "Hand Me Downs": "Launch {[min_babies]} - {[max_babies]} baby balls randomly with each shot.",
    "Juggler's Club": "Balls deal an extra {[min_damage]} - {[max_damage]} damage to nearby enemies upon first landing.",
    "Kris Knife": "Backstabs deal {[min_damage]} - {[max_damage]} bonus damage until they hit the back of the field",
    "Kunai": "Balls deal {[min_damage]} - {[max_damage]} bonus damage to bosses and minibosses.",
    "Lucky Coin": "{[bonus_gold_pct]} bonus gold dropped. Launch {[min_babies]} - {[max_babies]} baby balls when picking up gold or other resources.",
    "Refracting Glass": "After a special ball reaches its target position, spawn {[min_babies]} - {[max_babies]} baby balls from that position.",
    "Rusted Blade": "Whenever bleed is applied, add {[bleed_amt]} extra stacks.",
    "Silver Revolver": "Balls pierce and deal {[damage_pct]} extra damage to the first enemy they hit.",
    "Spiked Discipline": "Each time a ball hits the bottom of the screen, it deals {[damage_pct]} extra damage on the next hit",
    "Steel Bulwark": "Increase shield size by {[size_pct]}.",
    "Teardrop Necklace": "Balls deal {[damage_pct]} more damage when on a return trajectory.",
    "Test Tube": "Balls deal more damage the faster they move (up to {[damage_pct]}).",
    "Unkempt Cradle": "Shots made while characters are facing each other have a {[baby_chance]} chance to shoot an extra baby ball straight forward.",
    "Wrapped Explosive": "The first time balls hit a wall, they emit an explosion, dealing {[min_damage]} - {[max_damage]} to nearby enemies.",
    "Mystic Dipper": "Your combined ball has a {[birth_chance]} chance of birthing a copy of one of its components with each bounce. Increase area-of-effect damage by {[aoe_dmg_pct]}.",
    "Eyeless Spyglass": "Increase crit chance to {[crit_chance]} while you're looking backwards.",
    "Charged Bow": "Area-of-effects trigger at the nearest enemy. Increase range of all ball area-of-effects by an extra {[range_pct]}. Increase fire rate by {[fire_rate_pct]}.",
    "Handheld Rupture": "Whenever a special ball warps, emit an earthquake that deals {[min_earthquake_damage]} - {[max_earthquake_damage]} damage to nearby enemies. Increase area-of-effect damage and status effect damage by {[damage_pct]}.",
    "Liquid Flame": "Balls that hit flaming enemies light on fire and deal {[min_damage]}-{[max_damage]} bonus fire damage on the next hit. Orbiting balls are always on fire.",
    "Eldritch Dagger": "First hit after hitting a right wall creates an explosion that deals {[min_aoe_damage]}-{[max_aoe_damage]} damage to nearby enemies.",
    "Levitating Rock": "Increase area-of-effect damage (such as earthquake, laser, and lightning) and status effect damage (such as burn and poison) by {[damage_pct]}.",
    "Tilted Dagger": "When balls hit enemies on their right side, increase crit chance to {[crit_chance]} and bounce horizontally.",
    "Reacher's Drill": "After a ball loops around, increase its crit hit chance to {[crit_chance]}.",
    "Baby Armor": "Each shot, launch {[min_babies]} - {[max_babies]} baby balls with the properties of the ball being shot.",
    "Juggler's Wheel": "Balls deal an extra {[min_damage]} - {[max_damage]} damage to nearby enemies in a large area upon first landing.",
    "Shadow Blade": "Increase crit chance to {[crit_chance]} when hitting enemies in the back.",
    "Blood Kunai": "Balls deal {[damage_pct_tenth]} of target's current health as bonus damage.",
    "Refracted Echo": "After a special ball reaches its target position, {[birth_chance]} chance to spawn a clone from that position.",
    "Vampire's Kiss": "Whenever bleed is applied, add {[bleed_amt]} extra stacks. Dealing bleed damage has a {[lifesteal_chance]} chance of healing {[lifesteal_heal]} health.",
    "Peacemaker": "Balls pierce and deal {[damage_pct]} extra damage to the first enemy they hit.",
    "Relentless Whip": "Each time a special ball hits the bottom of the screen, it launches {[min_babies]} - {[max_babies]} baby balls with its properties.",
    "Spiked Shield": "Increase shield size by {[size_pct]}. Whenever you bounce a special ball, eject a spike at a random enemy that deals {[min_damage]}-{[max_damage]}.",
    "Teardrop Dagger": "Balls deal {[damage_pct]} more damage and move {[base_speed]} faster when on a return trajectory.",
    "Sands of Time": "Balls deal more damage the faster they move (up to {[damage_pct]}).",
    "Cradle of Filth": "Shots made while characters are facing each other have a {[baby_chance]} chance to shoot an extra baby ball in a random direction.",
    "Volatile Explosive": "Enemies create a large explosion on death, dealing {[min_damage]}-{[max_damage]} damage to nearby enemies."
  };
  [...newBase, ...newEvo, ...newPas, ...newEpas].forEach(x => {
    const t = GAME_TEXT[x.name]; if(!t) return;
    x.description = t.replace(/\{\[[a-z_]+\]\}/g, "?");
    x.textFromGame = true;
    if(/\?/.test(x.description)) x.numbersPending = true;
  });

  tag(newBase,"ballbylon"); tag(newEvo,"ballbylon"); tag(newPas,"ballbylon"); tag(newEpas,"ballbylon"); tag(newChars,"ballbylon");
  D.baseBalls.push(...newBase);
  D.evolvedBalls.push(...newEvo);
  D.basePassives.push(...newPas);
  D.evolvedPassives.push(...newEpas);
  D.characters.push(...newChars);

  // Hunters the game will not let you team together (from the v1.308 game files).
  const CANNOT_PAIR = {"The Warrior": ["The False Messiah"], "The Itchy Finger": ["The Tactician", "The False Messiah"], "The Repentant": ["The Shieldbearer", "The Flagellant", "The Tunneller", "The False Messiah", "The Recollector"], "The Cohabitants": ["The Makeshift Sisyphus", "The Spendthrift", "The Juggler", "The Falconer", "The False Messiah", "The Recollector"], "The Cogitator": ["The False Messiah"], "The Embedded": ["The False Messiah", "The Recollector"], "The Shade": ["The Makeshift Sisyphus", "The Falconer", "The False Messiah", "The Sentinel"], "The Shieldbearer": ["The Repentant", "The Flagellant", "The Physicist", "The Tactician", "The Tunneller", "The False Messiah", "The Recollector"], "The Spendthrift": ["The Cohabitants", "The Makeshift Sisyphus", "The False Messiah", "The Potager", "The Recollector"], "The Juggler": ["The Cohabitants", "The False Messiah", "The Recollector", "The Sentinel"], "The Empty Nester": ["The False Messiah", "The Potager"], "The Flagellant": ["The Repentant", "The Shieldbearer", "The Physicist", "The Tactician", "The Tunneller", "The False Messiah", "The Recollector"], "The Makeshift Sisyphus": ["The Cohabitants", "The Shade", "The Spendthrift", "The False Messiah"], "The Physicist": ["The Shieldbearer", "The Flagellant", "The False Messiah", "The Recollector", "The Scandalmonger", "The Scrupulous Scoundrel"], "The Tactician": ["The Itchy Finger", "The Shieldbearer", "The Flagellant", "The Carouser", "The False Messiah", "The Scandalmonger"], "The Radical": ["The False Messiah"], "The Falconer": ["The Cohabitants", "The Shade", "The False Messiah", "The Sentinel"], "The Carouser": ["The Tactician", "The False Messiah", "The Scandalmonger"], "The Tunneller": ["The Repentant", "The Shieldbearer", "The Flagellant", "The False Messiah", "The Recollector"], "The Tiptoer": ["The False Messiah"], "The Hoary Hoarder": ["The Ballbearer", "The False Messiah"], "The Ballbearer": ["The Hoary Hoarder", "The False Messiah"], "The False Messiah": ["The Warrior", "The Itchy Finger", "The Repentant", "The Cohabitants", "The Cogitator", "The Embedded", "The Shade", "The Shieldbearer", "The Spendthrift", "The Juggler", "The Empty Nester", "The Flagellant", "The Makeshift Sisyphus", "The Physicist", "The Tactician", "The Radical", "The Falconer", "The Carouser", "The Tunneller", "The Tiptoer", "The Hoary Hoarder", "The Ballbearer", "The Conduit", "The Potager", "The Recollector", "The Right Hand Man", "The Scandalmonger", "The Scrupulous Scoundrel", "The Sentinel", "The Wallbreaker"], "The Conduit": ["The False Messiah"], "The Potager": ["The Spendthrift", "The Empty Nester", "The False Messiah"], "The Recollector": ["The Cohabitants", "The Embedded", "The Flagellant", "The Juggler", "The Physicist", "The Repentant", "The Right Hand Man", "The Scrupulous Scoundrel", "The Sentinel", "The Shieldbearer", "The Spendthrift", "The Tunneller", "The Wallbreaker", "The False Messiah"], "The Right Hand Man": ["The Recollector", "The False Messiah"], "The Scandalmonger": ["The Carouser", "The Physicist", "The Sentinel", "The Tactician", "The False Messiah"], "The Scrupulous Scoundrel": ["The Physicist", "The Recollector", "The False Messiah"], "The Sentinel": ["The Falconer", "The Juggler", "The Recollector", "The Scandalmonger", "The Shade", "The False Messiah"], "The Wallbreaker": ["The Recollector", "The False Messiah"]};
  D.characters.forEach(c => { c.cannotPair = CANNOT_PAIR[c.name] || []; });

  // Synergy tags for DLC hunters, read from their in-game ability text (used by the Team Builder score).
  const DLC_TAGS = {"The Wallbreaker":["wrap"],"The Recollector":["pierce"],"The Right Hand Man":["bounceDamage"],"The Scandalmonger":["orbit"],"The Potager":["noBabyBalls"]};
  D.characters.forEach(c => { if (DLC_TAGS[c.name]) c.tags = DLC_TAGS[c.name]; });

  D.stages = [
    { name:"The BONExYARD", dlc:"base" }, { name:"The SNOWYxSHORES", dlc:"base" },
    { name:"The LIMINALxDESERT", dlc:"base" }, { name:"The FUNGALxFOREST", dlc:"base" },
    { name:"The GORYxGRASSLANDS", dlc:"base" }, { name:"The SMOLDERINGxDEPTHS", dlc:"base" },
    { name:"The HEAVENLYxGATES", dlc:"base" }, { name:"The VASTxVOID", dlc:"base" },
    { name:"The FLOODEDxSEWERS", dlc:"ballbylon" }, { name:"The SHADOWEDxALLEYS", dlc:"ballbylon" },
    { name:"The CASTLExRAMPARTS", dlc:"ballbylon" }, { name:"The OUTSTRETCHEDxSPIRE", dlc:"ballbylon" }
  ];

  console.assert(D.baseBalls.length===25, "Expected 25 base balls");
  console.assert(D.evolvedBalls.length===89, "Expected 89 evolved balls");
  console.assert(D.basePassives.length===77, "Expected 77 base passives");
  console.assert(D.evolvedPassives.length===39, "Expected 39 evolved passives");
  console.assert(D.characters.length===31, "Expected 31 characters");
})();
