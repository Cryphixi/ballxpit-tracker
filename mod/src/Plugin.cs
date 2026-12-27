using System;
using System.IO;
using BepInEx;
using BepInEx.Configuration;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;

namespace BallxPitTracker
{
    /// <summary>
    /// Read-only companion for the BALL x PIT Tracker site. It reads the run the game is playing
    /// (hunters, balls, passives, stage, level-up offers, end-of-run stats, DLC ownership) and serves
    /// it over a small local HTTP server. It never patches game methods, never changes gameplay and
    /// never touches the game's save files. Its own files live in BepInEx/config/BallxPitTracker.
    /// </summary>
    [BepInPlugin(Guid, Name, Version)]
    public class TrackerPlugin : BasePlugin
    {
        internal const string Guid = "allena.ballxpittracker";
        internal const string Name = "BallxPit Tracker";
        internal const string Version = "0.1.0";
        internal const int Protocol = 1;

        internal static ManualLogSource Logger;
        internal static ConfigEntry<int> Port;
        internal static ConfigEntry<bool> AllowLan;
        internal static ConfigEntry<string> SiteOrigins;
        internal static ConfigEntry<UnityEngine.KeyCode> ShowKey;

        internal static Store Store;
        internal static Hub Hub;
        internal static HttpServer Server;
        internal static string SiteDir;

        public override void Load()
        {
            Logger = Log;
            Port = Config.Bind("Server", "Port", 47821, "Port for the tracker's local server.");
            AllowLan = Config.Bind("Server", "AllowLan", true,
                "Also listen on your home network, so a phone on the same Wi-Fi can open the tracker from this PC. " +
                "Data still needs a pairing token. Turn off to listen on this PC only (127.0.0.1).");
            SiteOrigins = Config.Bind("Server", "SiteOrigins", "https://cryphixi.github.io",
                "Web pages allowed to read run data, separated by commas. The site's own copy served by this mod, " +
                "and http://localhost / http://127.0.0.1 pages (for testing), are always allowed.");
            ShowKey = Config.Bind("General", "ShowKey", UnityEngine.KeyCode.F9,
                "Shows or hides the tracker box (phone address and pairing code) in game.");

            var dataDir = Path.Combine(Paths.ConfigPath, "BallxPitTracker");
            SiteDir = Path.Combine(Path.GetDirectoryName(typeof(TrackerPlugin).Assembly.Location) ?? Paths.PluginPath, "site");

            try { Store = new Store(dataDir); }
            catch (Exception e) { Logger.LogWarning($"Tracker files could not be opened ({e.Message}); history and pairing will not persist."); Store = Store.InMemory(); }

            Hub = new Hub();
            try
            {
                Server = new HttpServer(Port.Value, AllowLan.Value, Hub, Store, SiteDir);
                Server.Start();
            }
            catch (Exception e)
            {
                Logger.LogWarning($"Tracker server did not start on port {Port.Value} ({e.Message}). The game is unaffected; change Port in the config and restart.");
            }

            try { AddComponent<TrackerBehaviour>(); }
            catch (Exception e) { Logger.LogWarning($"Tracker reader did not start ({e.Message}). The site will show Not connected."); }

            SteamDlc.CheckLater();
            Logger.LogInfo($"{Name} {Version} loaded. Read only. Site copy: {(Directory.Exists(SiteDir) ? SiteDir : "missing")}");
        }

        public override bool Unload()
        {
            try { Server?.Stop(); } catch { }
            try { Store?.WriteUnwritten(); } catch { }
            return true;
        }
    }
}
