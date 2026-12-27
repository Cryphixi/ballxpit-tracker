using System;
using System.Collections.Generic;

namespace BallxPitTracker
{
    /// <summary>What the site sees. Plain managed data, built on the game's main thread, read by server threads.</summary>
    /// <summary>All baby balls together: one row on the Game Over screen.</summary>
    public class BabySnap
    {
        public int launches { get; set; }
        public long damage { get; set; }
    }

    public class ItemSnap
    {
        /// <summary>The game's own number for a ball in this run. A merged ball's "into" points at it.</summary>
        public int? id { get; set; }
        /// <summary>Only for balls in RunSnap.merged: the id of the ball it became part of.</summary>
        public int? into { get; set; }
        public string name { get; set; }
        public int level { get; set; }
        /// <summary>Names of the balls fused into this one (empty when not fused).</summary>
        public List<string> parts { get; set; } = new List<string>();
        public long? damage { get; set; }
        public int? launches { get; set; }
        public int? kills { get; set; }
    }

    public class OfferSnap
    {
        public string name { get; set; }
        public string kind { get; set; }
        public bool isNew { get; set; }
    }

    public class RunSnap
    {
        public int protocol { get; set; } = TrackerPlugin.Protocol;
        public bool inRun { get; set; }
        public string runId { get; set; }
        public string state { get; set; }
        public string screen { get; set; }
        public List<string> hunters { get; set; } = new List<string>();
        public string stage { get; set; }
        public int? difficulty { get; set; }
        public int? ngPlus { get; set; }
        public bool? endless { get; set; }
        public int? level { get; set; }
        /// <summary>Ball and passive slots this run has (StatUtl.GetMaxHeroes/GetMaxPassives; town upgrades add slots).</summary>
        public int? slotsBalls { get; set; }
        public int? slotsPassives { get; set; }
        /// <summary>Game clock in seconds (BattleSaveData.ElapsedTime). "time" is the clock the Game Over screen shows.</summary>
        public double? gameTime { get; set; }
        public double? time { get; set; }
        public int? kills { get; set; }
        public bool? cleared { get; set; }
        public List<ItemSnap> balls { get; set; } = new List<ItemSnap>();
        /// <summary>Balls used up by an evolution or fusion, with the damage they did before that.</summary>
        public List<ItemSnap> merged { get; set; } = new List<ItemSnap>();
        public List<ItemSnap> passives { get; set; } = new List<ItemSnap>();
        public BabySnap baby { get; set; }
        public List<OfferSnap> offers { get; set; } = new List<OfferSnap>();
        public string startedAt { get; set; }
        public List<string> warnings { get; set; } = new List<string>();
    }

    /// <summary>
    /// Reads the run from the game. Field reads only (see GAME-HOOKS.md), every step guarded:
    /// a missing or renamed field becomes a warning in the log and a gap in the data, never a crash.
    /// Called from TrackerBehaviour.Update on the main thread; no game method is patched.
    /// </summary>
    internal static class GameReader
    {
        static readonly HashSet<string> Warned = new HashSet<string>();
        static Dictionary<int, string> _heroNames, _passiveNames, _charNames, _levelNames;
        static int _heroCount = -1;

        internal static void Warn(string key, string msg)
        {
            lock (Warned)
            {
                if (!Warned.Add(key)) return;
            }
            TrackerPlugin.Logger?.LogWarning($"[tracker] {msg}");
        }

        static T Try<T>(string key, Func<T> f, T fallback, RunSnap snap = null)
        {
            try { return f(); }
            catch (Exception e)
            {
                Warn(key, $"Could not read {key}: {e.GetType().Name}: {e.Message}. Leaving it out and carrying on.");
                snap?.warnings.Add(key);
                return fallback;
            }
        }

        static void EnsureNames()
        {
            var db = InfoDB.I;
            if (db == null) return;
            var heroes = db.Heroes;
            int count = heroes == null ? 0 : heroes.Length;
            if (_heroNames != null && count == _heroCount) return;
            _heroCount = count;
            _heroNames = new Dictionary<int, string>();
            _passiveNames = new Dictionary<int, string>();
            _charNames = new Dictionary<int, string>();
            _levelNames = new Dictionary<int, string>();
            for (int i = 0; i < count; i++) { var h = heroes[i]; if (h != null) _heroNames[(int)h.Type] = h.Name; }
            var pas = db.Passives;
            for (int i = 0; pas != null && i < pas.Length; i++) { var p = pas[i]; if (p != null) _passiveNames[(int)p.Type] = p.Name; }
            var chars = db.Chars;
            for (int i = 0; chars != null && i < chars.Length; i++) { var c = chars[i]; if (c != null) _charNames[(int)c.Type] = c.Name; }
            var lv = db.Levels;
            for (int i = 0; lv != null && i < lv.Length; i++) { var l = lv[i]; if (l != null) _levelNames[(int)l.Type] = l.Name; }
        }

        // Game names can hold text tags such as "THE BONE{[x]}YARD" (seen in game, Dec 2026): keep the tag's text.
        static readonly System.Text.RegularExpressions.Regex Tag = new System.Text.RegularExpressions.Regex(@"\{\[([^\]}]*)\]\}");
        internal static string Clean(string n) => n == null ? null : Tag.Replace(n, "$1").Trim();

        // The game stores levels from 0; it shows them from 1 ("Level 3" in game = Lvl 2). Checked in game, Dec 2026.
        internal static int Shown(int lvl) => lvl + 1;

        static string Lookup(Dictionary<int, string> map, int key, string kind)
        {
            if (map != null && map.TryGetValue(key, out var n) && !string.IsNullOrEmpty(n)) return Clean(n);
            Warn($"name-{kind}-{key}", $"No {kind} name for type {key} in InfoDB. Sending it as \"{kind}#{key}\".");
            return $"{kind}#{key}";
        }

        internal static bool InBattle()
        {
            try { var gm = GameMgr.I; return gm != null; }
            catch { return false; }
        }

        internal static string StateName()
        {
            try { var gm = GameMgr.I; return gm == null ? null : gm.CurState.ToString(); }
            catch { return null; }
        }

        /// <summary>Cut, not rounded: the game shows 24:36 until the full second has passed.</summary>
        static double Tenths(float sec) => Math.Floor(sec * 10.0) / 10.0;

        internal static bool GameOverShowing()
        {
            try
            {
                var gm = GameMgr.I;
                if (gm != null && (gm.CurState == GameState.kGameOver || gm._enteredGameOver)) return true;
                var ui = GameOverUI.I;
                return ui != null && ui._isRunning;
            }
            catch { return false; }
        }

        internal static RunSnap Read()
        {
            var snap = new RunSnap();
            if (!InBattle()) return snap;
            Try("InfoDB names", () => { EnsureNames(); return true; }, false, snap);
            var bsd = Try("BattleSaveData.I", () => BattleSaveData.I, null, snap);
            if (bsd == null) return snap;
            snap.inRun = true;
            snap.state = StateName();

            Try("BattleSaveData.CurChar", () =>
            {
                var ch = bsd.CurChar;
                if (ch == null) return false;
                var t = (int)ch.Type;
                snap.hunters.Add(Lookup(_charNames, t, "hunter"));
                var more = ch.CombinedTypes;
                for (int i = 0; more != null && i < more.Count; i++)
                {
                    var n = Lookup(_charNames, (int)more[i], "hunter");
                    if (!snap.hunters.Contains(n)) snap.hunters.Add(n);
                }
                return true;
            }, false, snap);

            snap.stage = Try("LevelMgr.CurLevelInfo", () =>
            {
                var lm = LevelMgr.I;
                var li = lm != null ? lm.CurLevelInfo : null;
                if (li != null && !string.IsNullOrEmpty(li.Name)) return Clean(li.Name);
                return Lookup(_levelNames, (int)bsd.CurLevel, "stage");
            }, null, snap);

            snap.difficulty = Try<int?>("BattleSaveData.CurDifficulty", () => bsd.CurDifficulty, null, snap);
            snap.ngPlus = Try<int?>("BattleSaveData.CurNGPlusLvl", () => bsd.CurNGPlusLvl, null, snap);
            snap.endless = Try<bool?>("BattleSaveData.IsEndless", () => bsd.IsEndless, null, snap);
            snap.level = Try<int?>("BattleSaveData.UpgradeLvl", () => bsd.UpgradeLvl, null, snap);
            // The Game Over screen's "Final Time" is the real time since the run began (16:14 in game where
            // ElapsedTime said 412.6 s, Dec 2026). ElapsedTime is kept as gameTime.
            snap.gameTime = Try<double?>("BattleSaveData.ElapsedTime", () => Tenths(bsd.ElapsedTime), null, snap);
            snap.time = Try<double?>("BattleSaveData.ElapsedRealTime", () => Tenths(bsd.ElapsedRealTime), null, snap) ?? snap.gameTime;
            snap.slotsBalls = Try<int?>("StatUtl.GetMaxHeroes", () => StatUtl.GetMaxHeroes(), null, snap);
            snap.slotsPassives = Try<int?>("StatUtl.GetMaxPassives", () => StatUtl.GetMaxPassives(), null, snap);
            snap.baby = Try<BabySnap>("BattleSaveData.Baby*", () => new BabySnap { launches = bsd.BabyNumLaunched, damage = bsd.BabyDamageDealt }, null, snap);
            snap.kills = Try<int?>("BattleSaveData.NumKills", () => bsd.NumKills, null, snap);
            snap.cleared = Try<bool?>("BattleSaveData.CompletedLevel", () => bsd.CompletedLevel, null, snap);

            Try("BattleSaveData.Heroes", () =>
            {
                var list = bsd.Heroes;
                for (int i = 0; list != null && i < list.Count; i++)
                    if (list[i] != null) snap.balls.Add(ReadHero(list[i]));
                return true;
            }, false, snap);

            // Balls used up by an evolution or fusion. The results screen lists them under the ball they became.
            Try("BattleSaveData.OldHeroes", () =>
            {
                var list = bsd.OldHeroes;
                for (int i = 0; list != null && i < list.Count; i++)
                {
                    var h = list[i];
                    if (h == null) continue;
                    var it = ReadHero(h);
                    it.into = h.ParentId;
                    snap.merged.Add(it);
                }
                return true;
            }, false, snap);

            Try("BattleSaveData.Passives", () =>
            {
                var list = bsd.Passives;
                for (int i = 0; list != null && i < list.Count; i++)
                {
                    var p = list[i];
                    if (p == null) continue;
                    var it = new ItemSnap { name = Lookup(_passiveNames, (int)p.Type, "passive"), level = Shown(p.Lvl) };
                    var sd = p.StatData;
                    if (sd != null && sd.Count > 0)
                    {
                        long dmg = 0;
                        for (int j = 0; j < sd.Count; j++) { var s = sd[j]; if (s != null) dmg += s.BonusDamage; }
                        it.damage = dmg;
                    }
                    snap.passives.Add(it);
                }
                return true;
            }, false, snap);

            Try("LevelUpUI choices", () =>
            {
                var gm = GameMgr.I;
                // level-ups, and the ball and passive picks at the start of a run
                if (gm == null) return false;
                var st = gm.CurState;
                if (st != GameState.kLevelUp && st != GameState.kBonusBall && st != GameState.kBonusPassive) return false;
                var ui = LevelUpUI.I;
                if (ui == null) return false;
                snap.screen = ui.Type.ToString();
                if (ui.Type == LevelUpType.kFuser) return false;     // fusion choices are not picks of new items
                var ch = ui._choices;
                for (int i = 0; ch != null && i < ch.Count; i++)
                {
                    var c = ch[i];
                    var inf = c?.Info;
                    if (inf == null) continue;
                    var kind = c.Type == UpgradeType.kHero ? "ball" : c.Type == UpgradeType.kPassive ? "passive" : "other";
                    snap.offers.Add(new OfferSnap { name = Clean(inf.Name), kind = kind, isNew = c.IsNew });
                }
                return true;
            }, false, snap);

            return snap;
        }

        static ItemSnap ReadHero(HeroInst h)
        {
            var it = new ItemSnap { id = h.Id, name = Lookup(_heroNames, (int)h.Type, "ball"), level = Shown(h.Lvl) };
            var comb = h.CombinedHeroes;
            for (int j = 0; comb != null && j < comb.Count; j++)
            {
                var n = Lookup(_heroNames, (int)comb[j], "ball");
                if (!it.parts.Contains(n)) it.parts.Add(n);
            }
            ReadHeroStats(h, it);
            return it;
        }

        static void ReadHeroStats(HeroInst h, ItemSnap it)
        {
            // Damage is the sum of the four damage counters the game keeps per ball (HeroStatData).
            // It matched the results screen exactly in two runs (Dec 2026).
            var sd = h.StatData;
            if (sd == null || sd.Count == 0) return;
            long dmg = 0; int launches = 0, kills = 0;
            for (int j = 0; j < sd.Count; j++)
            {
                var s = sd[j];
                if (s == null) continue;
                dmg += (long)s.BounceDmgDealt + s.StatusEffectDmgDealt + s.AltDmgDealt + s.AOEDmgDealt;
                launches += s.NumLaunches;
                kills += s.NumKills;
            }
            it.damage = dmg; it.launches = launches; it.kills = kills;
        }
    }
}
