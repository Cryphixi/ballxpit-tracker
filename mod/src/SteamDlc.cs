using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace BallxPitTracker
{
    /// <summary>
    /// Whether this Steam account owns Risen Ballbylon. The game's own Steamworks wrapper has its DLC calls
    /// stripped, so this asks the steam_api64.dll the game already loaded, through Steam's flat C API
    /// (read-only calls: count DLC, read each one's name and ownership). No Steam running: owned = null.
    /// </summary>
    internal static class SteamDlc
    {
        public class Info
        {
            public bool? owned { get; set; }
            public string name { get; set; }
            public uint? appId { get; set; }
            public string source { get; set; }
            public string note { get; set; }
        }

        static volatile Info _result = new Info { owned = null, source = "steam", note = "not checked yet" };
        public static Info Result => _result;

        const string Lib = "steam_api64";
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] static extern IntPtr SteamAPI_SteamApps_v008();
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)] static extern int SteamAPI_ISteamApps_GetDLCCount(IntPtr self);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        [return: MarshalAs(UnmanagedType.I1)]
        static extern bool SteamAPI_ISteamApps_BGetDLCDataByIndex(IntPtr self, int index, out uint appId, [MarshalAs(UnmanagedType.I1)] out bool available, byte[] name, int nameSize);
        [DllImport(Lib, CallingConvention = CallingConvention.Cdecl)]
        [return: MarshalAs(UnmanagedType.I1)]
        static extern bool SteamAPI_ISteamApps_BIsSubscribedApp(IntPtr self, uint appId);

        /// <summary>Checks once the game has had time to start Steam, then every 10 minutes.</summary>
        public static void CheckLater()
        {
            var t = new Thread(() =>
            {
                Thread.Sleep(15000);
                while (true) { Check(); Thread.Sleep(600000); }
            }) { IsBackground = true, Name = "tracker-dlc" };
            t.Start();
        }

        static void Check()
        {
            try
            {
                var apps = SteamAPI_SteamApps_v008();
                if (apps == IntPtr.Zero) { _result = new Info { owned = null, source = "steam", note = "Steam is not running" }; return; }
                int n = SteamAPI_ISteamApps_GetDLCCount(apps);
                var buf = new byte[256];
                for (int i = 0; i < n; i++)
                {
                    Array.Clear(buf, 0, buf.Length);
                    if (!SteamAPI_ISteamApps_BGetDLCDataByIndex(apps, i, out var id, out var available, buf, buf.Length)) continue;
                    var name = Encoding.UTF8.GetString(buf).TrimEnd('\0');
                    if (name.IndexOf("Ballbylon", StringComparison.OrdinalIgnoreCase) < 0) continue;
                    bool owned = available || SteamAPI_ISteamApps_BIsSubscribedApp(apps, id);
                    _result = new Info { owned = owned, name = name, appId = id, source = "steam" };
                    return;
                }
                _result = new Info { owned = null, source = "steam", note = n == 0 ? "Steam lists no DLC for this game" : "No DLC named Ballbylon on Steam" };
            }
            catch (Exception e)
            {
                _result = new Info { owned = null, source = "steam", note = "Steam could not be asked" };
                GameReader.Warn("steam-dlc", $"DLC check skipped: {e.GetType().Name}: {e.Message}");
            }
        }
    }
}
