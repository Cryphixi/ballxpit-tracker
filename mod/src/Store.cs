using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;

namespace BallxPitTracker
{
    /// <summary>
    /// The mod's own files, in BepInEx/config/BallxPitTracker (never the game's saves):
    ///   devices.json  paired devices (token hashes only)
    ///   history.json  the shared run history the site syncs with
    ///   last-run.json the latest end-of-run record
    /// Every read and write is guarded; a bad file is renamed aside and started fresh. A write that Windows
    /// refuses (another program has the file open) is kept and tried again in the background.
    /// </summary>
    public class Store
    {
        readonly string _dir;
        readonly object _lock = new object();
        readonly List<Device> _devices = new List<Device>();
        string _lastRun;
        JsonArray _history = new JsonArray();
        JsonArray _deleted = new JsonArray();

        readonly Dictionary<string, string> _unwritten = new Dictionary<string, string>();   // file name -> newest text still to write
        Timer _retry; int _retries;

        string _code; DateTime _codeUntil; int _codeTries;

        public class Device { public string hash { get; set; } public string name { get; set; } public string paired { get; set; } }

        public Store(string dir)
        {
            _dir = dir;
            if (dir == null) return;
            Directory.CreateDirectory(dir);
            var d = ReadJson<List<Device>>("devices.json"); if (d != null) _devices.AddRange(d);
            _lastRun = ReadText("last-run.json");
            var h = ReadText("history.json");
            if (h != null)
            {
                try
                {
                    var node = JsonNode.Parse(h) as JsonObject;
                    if (node?["runs"] is JsonArray r) _history = (JsonArray)Clone(r);
                    if (node?["deleted"] is JsonArray del) _deleted = (JsonArray)Clone(del);
                }
                catch (Exception e) { SetAside("history.json", e); }
            }
        }

        public static Store InMemory() => new Store(null);

        // ------------------------------------------------------------------ pairing
        public string StartPairing()
        {
            lock (_lock)
            {
                _code = RandomNumberGenerator.GetInt32(0, 1000000).ToString("000000");
                _codeUntil = DateTime.UtcNow.AddMinutes(2);
                _codeTries = 0;
                return _code;
            }
        }

        public string PairingCode(out int secondsLeft)
        {
            lock (_lock)
            {
                secondsLeft = 0;
                if (_code == null || DateTime.UtcNow > _codeUntil) { _code = null; return null; }
                secondsLeft = (int)(_codeUntil - DateTime.UtcNow).TotalSeconds;
                return _code;
            }
        }

        /// <summary>Returns a new token, or null with a reason. Five wrong tries end the code.</summary>
        public string Pair(string code, string device, out string why)
        {
            lock (_lock)
            {
                why = null;
                if (_code == null || DateTime.UtcNow > _codeUntil) { _code = null; why = "no-code"; return null; }
                code = new string((code ?? "").Where(char.IsDigit).ToArray());
                if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(code), Encoding.ASCII.GetBytes(_code)))
                {
                    if (++_codeTries >= 5) { _code = null; why = "too-many"; }
                    else why = "wrong-code";
                    return null;
                }
                _code = null;
                var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
                _devices.Add(new Device { hash = Hash(token), name = Clip(device, 60) ?? "Browser", paired = DateTime.UtcNow.ToString("o") });
                while (_devices.Count > 20) _devices.RemoveAt(0);
                WriteJson("devices.json", _devices);
                return token;
            }
        }

        public bool Authorized(string token)
        {
            if (string.IsNullOrEmpty(token) || token.Length > 200) return false;
            var h = Hash(token);
            lock (_lock) return _devices.Any(d => d.hash == h);
        }

        public void Unpair(string token)
        {
            var h = Hash(token ?? "");
            lock (_lock) { _devices.RemoveAll(d => d.hash == h); WriteJson("devices.json", _devices); }
        }

        public int TokenCount { get { lock (_lock) return _devices.Count; } }

        // ------------------------------------------------------------------ runs
        public void SaveLastRun(string json)
        {
            lock (_lock) { _lastRun = json; WriteText("last-run.json", json); }
        }

        public string LastRun { get { lock (_lock) return _lastRun; } }

        /// <summary>
        /// Merge runs from a device into the shared history. A run is matched by its id; the copy with the
        /// later "updatedAt" (or "endedAt") wins. Deleted ids are kept so a delete on one device reaches the others.
        /// </summary>
        public string MergeHistory(string body)
        {
            lock (_lock)
            {
                if (!string.IsNullOrWhiteSpace(body))
                {
                    var node = JsonNode.Parse(body) as JsonObject ?? throw new FormatException("expected an object");
                    if (node["deleted"] is JsonArray del)
                        foreach (var d in del) { var id = IdOf(d); if (id != null && !_deleted.Any(x => IdOf(x) == id)) _deleted.Add(id); }
                    if (node["runs"] is JsonArray runs)
                    {
                        foreach (var r in runs)
                        {
                            if (r is not JsonObject ro) continue;
                            var id = IdOf(ro["id"]);
                            if (id == null) continue;
                            var at = Stamp(ro);
                            var i = IndexOf(id);
                            if (i < 0) _history.Add(Clone(ro));
                            else if (string.CompareOrdinal(at, Stamp(_history[i] as JsonObject)) > 0) _history[i] = Clone(ro);
                        }
                    }
                    var gone = new HashSet<string>(_deleted.Select(IdOf).Where(x => x != null));
                    for (int i = _history.Count - 1; i >= 0; i--) if (gone.Contains(IdOf(_history[i]?["id"]))) _history.RemoveAt(i);
                    while (_history.Count > 2000) _history.RemoveAt(0);
                    while (_deleted.Count > 2000) _deleted.RemoveAt(0);
                    WriteText("history.json", new JsonObject { ["runs"] = Clone(_history), ["deleted"] = Clone(_deleted) }.ToJsonString());
                }
                return new JsonObject { ["runs"] = Clone(_history), ["deleted"] = Clone(_deleted) }.ToJsonString();
            }
        }

        int IndexOf(string id) { for (int i = 0; i < _history.Count; i++) if (IdOf(_history[i]?["id"]) == id) return i; return -1; }
        static JsonNode Clone(JsonNode n) => n == null ? null : JsonNode.Parse(n.ToJsonString());
        static string IdOf(JsonNode n) { try { return n?.ToString(); } catch { return null; } }
        static string Stamp(JsonObject o)
        {
            var s = o?["updatedAt"]?.ToString() ?? o?["endedAt"]?.ToString() ?? o?["end"]?.ToString() ?? "";
            if (long.TryParse(s, out var ms)) s = DateTimeOffset.FromUnixTimeMilliseconds(ms).UtcDateTime.ToString("o");
            else if (DateTime.TryParse(s, null, System.Globalization.DateTimeStyles.AdjustToUniversal | System.Globalization.DateTimeStyles.AssumeUniversal, out var dt)) s = dt.ToString("o");
            return s;
        }

        // ------------------------------------------------------------------ files
        static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
        static string Clip(string s, int n) => string.IsNullOrWhiteSpace(s) ? null : (s.Length > n ? s.Substring(0, n) : s);

        string ReadText(string name)
        {
            if (_dir == null) return null;
            try { var p = Path.Combine(_dir, name); return File.Exists(p) ? File.ReadAllText(p) : null; }
            catch (Exception e) { TrackerPlugin.Logger?.LogWarning($"[tracker] Could not read {name}: {e.Message}"); return null; }
        }

        T ReadJson<T>(string name) where T : class
        {
            var s = ReadText(name);
            if (s == null) return null;
            try { return JsonSerializer.Deserialize<T>(s); }
            catch (Exception e) { SetAside(name, e); return null; }
        }

        // Always called with _lock held. Never waits: the end of a run is saved from the game's own thread.
        void WriteText(string name, string text)
        {
            if (_dir == null) return;
            if (TryWrite(name, text) == null) { _unwritten.Remove(name); return; }
            _unwritten[name] = text;
            _retries = 0;
            if (_retry == null) _retry = new Timer(OnRetry, null, 200, Timeout.Infinite); else _retry.Change(200, Timeout.Infinite);
        }
        void OnRetry(object _) { WriteUnwritten(); }

        /// <summary>Tries the refused writes again: every 0.2 s for 5 s, then every 5 s. Also called when the mod unloads.</summary>
        public void WriteUnwritten()
        {
            lock (_lock)
            {
                string why = null, which = null;
                foreach (var kv in _unwritten.ToList())
                {
                    var e = TryWrite(kv.Key, kv.Value);
                    if (e == null) _unwritten.Remove(kv.Key); else { why = e; which = kv.Key; }
                }
                if (_unwritten.Count == 0) return;
                if (++_retries == 25) TrackerPlugin.Logger?.LogWarning($"[tracker] Could not write {which} yet: {why} Still trying.");
                _retry?.Change(_retries < 25 ? 200 : 5000, Timeout.Infinite);
            }
        }

        // null when written, otherwise the reason
        string TryWrite(string name, string text)
        {
            try
            {
                var p = Path.Combine(_dir, name);
                var tmp = p + ".tmp";
                File.WriteAllText(tmp, text);
                File.Move(tmp, p, true);
                return null;
            }
            catch (Exception e) { return e.Message; }
        }

        void WriteJson<T>(string name, T value) => WriteText(name, JsonSerializer.Serialize(value));

        void SetAside(string name, Exception e)
        {
            TrackerPlugin.Logger?.LogWarning($"[tracker] {name} was unreadable ({e.Message}); keeping it as {name}.bad and starting fresh.");
            try { var p = Path.Combine(_dir, name); File.Move(p, p + ".bad", true); } catch { }
        }
    }

    /// <summary>The latest run JSON and the live event stream (Server-Sent Events) subscribers.</summary>
    public class Hub
    {
        volatile string _run = "{\"protocol\":1,\"inRun\":false}";
        readonly ConcurrentDictionary<int, BlockingCollection<string>> _subs = new ConcurrentDictionary<int, BlockingCollection<string>>();
        int _next;

        public string Run => _run;
        public void SetRun(string json) => _run = json;

        public void Publish(string ev, string json)
        {
            var msg = $"event: {ev}\ndata: {json}\n\n";
            foreach (var s in _subs.Values) { try { if (s.Count < 200) s.Add(msg); } catch { } }
        }

        public int Subscribe(out BlockingCollection<string> q)
        {
            q = new BlockingCollection<string>();
            var id = System.Threading.Interlocked.Increment(ref _next);
            _subs[id] = q;
            return id;
        }

        public void Unsubscribe(int id) { if (_subs.TryRemove(id, out var q)) q.Dispose(); }
        public int Listeners => _subs.Count;
    }
}
