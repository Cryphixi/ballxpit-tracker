/* =====================================================================
   RISEN BALLBYLON (paid DLC, released Nov 12, 2026). DRAFT DATA.
   Recipes and character/building links come from launch guides
   (GameRant, Treyex Gaming, ballxpitguides.wiki). Every entry marked
   verify:true still needs checking against ballxpit.wiki.gg before merge.
   Descriptions marked "Pending wiki check" are placeholders on purpose.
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
