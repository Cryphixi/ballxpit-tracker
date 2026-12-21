using System;
using System.IO;

namespace BallxPitTracker
{
    // Stand-ins for the plugin's BepInEx pieces.
    internal static class TrackerPlugin
    {
        internal const string Version = "harness";
        internal const int Protocol = 1;
        internal class Log { public void LogInfo(string s) => Console.Error.WriteLine(s); public void LogWarning(string s) => Console.Error.WriteLine(s); }
        internal class Setting { public string Value; }
        internal static Log Logger = new Log();
        internal static Setting SiteOrigins = new Setting { Value = "https://cryphixi.github.io" };
    }
    internal static class GameReader { internal static void Warn(string key, string msg) => Console.Error.WriteLine(msg); }

    /// <summary>
    /// TrackerHarness PORT DATA_DIR SITE_DIR
    /// stdin: "code" prints the pairing code; "run JSON" and "end JSON" act as the game would.
    /// </summary>
    public static class Program
    {
        public static void Main(string[] args)
        {
            int port = int.Parse(args[0]);
            var store = new Store(args[1]);
            var hub = new Hub();
            var server = new HttpServer(port, false, hub, store, args[2]);
            server.Start();
            Console.WriteLine("ready");
            string line;
            while ((line = Console.ReadLine()) != null)
            {
                if (line == "code") Console.WriteLine("code " + (store.PairingCode(out _) ?? "none"));
                else if (line.StartsWith("run ")) { hub.SetRun(line.Substring(4)); hub.Publish("run", line.Substring(4)); Console.WriteLine("ok"); }
                else if (line.StartsWith("end ")) { store.SaveLastRun(line.Substring(4)); hub.Publish("end", line.Substring(4)); Console.WriteLine("ok"); }
                else if (line == "quit") break;
            }
            server.Stop();
        }
    }
}
