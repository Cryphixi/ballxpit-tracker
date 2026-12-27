using System;
using System.Text.Json;
using UnityEngine;

namespace BallxPitTracker
{
    /// <summary>
    /// Runs on the game's main thread. Twice a second it reads the run (GameReader), tells the server
    /// what changed, and notices when a run ends. It also draws the small tracker box (pairing code and
    /// phone address). It only reads.
    /// </summary>
    public class TrackerBehaviour : MonoBehaviour
    {
        public TrackerBehaviour(IntPtr ptr) : base(ptr) { }

        float _next;
        string _runId, _startedAt, _lastKey, _endedRunId;
        float _lastPush;
        bool _show, _inputBroken;
        RunSnap _last;
        int _lastSeed = int.MinValue;
        double? _endTime, _endGameTime;

        static readonly JsonSerializerOptions Json = new JsonSerializerOptions { DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull };

        void Update()
        {
            try { CheckKey(); } catch { }
            // Watch for the end of a run every frame, so its time and damage are the ones on the results screen.
            var justEnded = _runId != null && _endedRunId != _runId && GameReader.GameOverShowing();
            if (!justEnded && Time.realtimeSinceStartup < _next) return;
            _next = Time.realtimeSinceStartup + 0.5f;
            try { Tick(); }
            catch (Exception e) { GameReader.Warn("tick", $"Reading the run failed ({e.Message}). Will keep trying."); }
        }

        void Tick()
        {
            var snap = GameReader.Read();
            if (snap.inRun)
            {
                int seed = 0;
                try { seed = BattleSaveData.I.Seed; } catch { }
                if (_runId == null || seed != _lastSeed)
                {
                    _lastSeed = seed;
                    _startedAt = DateTime.UtcNow.ToString("o");
                    _runId = $"{(uint)seed:x8}-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
                    _endedRunId = null;
                }
                snap.runId = _runId;
                snap.startedAt = _startedAt;
            }
            else
            {
                _runId = null; _lastSeed = int.MinValue;
            }

            // a run's end: the game-over screen is up. Send the end-of-run stats once.
            if (snap.inRun && _endedRunId != _runId && GameReader.GameOverShowing())
            {
                _endedRunId = _runId;
                _endTime = snap.time; _endGameTime = snap.gameTime;
                var end = EndOfRun.From(snap);
                var endJson = JsonSerializer.Serialize(end, Json);
                TrackerPlugin.Store.SaveLastRun(endJson);
                TrackerPlugin.Hub.Publish("end", endJson);
            }

            if (snap.inRun && _endedRunId == _runId)
            {
                if (snap.state != "kPlaying") { snap.time = _endTime; snap.gameTime = _endGameTime; }   // the game's clock keeps counting on the results screen; the run's time doesn't
                else if (!GameReader.GameOverShowing()) _endedRunId = null;                              // "Continue Expedition": same run, and its next end counts again
            }

            // a cheap "did anything but the clock change" key, so the stream isn't flooded
            var time = snap.time; var gtime = snap.gameTime; var kills = snap.kills; var balls = snap.balls;
            snap.time = null; snap.gameTime = null; snap.kills = null;
            var key = JsonSerializer.Serialize(new { snap.inRun, snap.runId, snap.state, snap.screen, snap.hunters, snap.stage, snap.level, b = balls.ConvertAll(b => b.name + b.level + string.Join("+", b.parts)), p = snap.passives.ConvertAll(p => p.name + p.level), o = snap.offers.ConvertAll(o => o.name) });
            snap.time = time; snap.gameTime = gtime; snap.kills = kills;
            _last = snap;
            var json = JsonSerializer.Serialize(snap, Json);
            TrackerPlugin.Hub.SetRun(json);
            if (key != _lastKey || Time.realtimeSinceStartup - _lastPush > 5f)
            {
                _lastKey = key; _lastPush = Time.realtimeSinceStartup;
                TrackerPlugin.Hub.Publish("run", json);
            }
        }

        void CheckKey()
        {
            if (_inputBroken) return;
            try { if (Input.GetKeyDown(TrackerPlugin.ShowKey.Value)) _show = !_show; }
            catch { _inputBroken = true; GameReader.Warn("input", "The show/hide key is not available in this game version. The box still shows while pairing."); }
        }

        // ---------------------------------------------------------------- the in-game box
        void OnGUI()
        {
            try
            {
                var pairing = TrackerPlugin.Store.PairingCode(out var secondsLeft);
                if (!_show && pairing == null) return;
                var lan = TrackerPlugin.Server?.LanUrls;
                var lines = new System.Collections.Generic.List<string> { "BallxPit Tracker (read only)" };
                if (pairing != null) lines.Add($"Pairing code:  {pairing.Substring(0, 3)} {pairing.Substring(3)}   ({secondsLeft / 60}:{secondsLeft % 60:00} left)");
                if (lan != null && lan.Count > 0) lines.Add($"Phone, same Wi-Fi:  {lan[0]}");
                else lines.Add($"This PC:  http://127.0.0.1:{TrackerPlugin.Port.Value}/");
                lines.Add($"Paired devices: {TrackerPlugin.Store.TokenCount}   ({TrackerPlugin.ShowKey.Value} hides this)");
                float w = 460f, h = 26f + lines.Count * 22f;
                var r = new Rect(Screen.width - w - 16f, 16f, w, h);
                GUI.Box(r, "");
                GUI.Box(r, "");
                for (int i = 0; i < lines.Count; i++)
                    GUI.Label(new Rect(r.x + 12f, r.y + 10f + i * 22f, w - 24f, 22f), lines[i]);
            }
            catch (Exception e) { GameReader.Warn("ongui", $"The tracker box could not be drawn ({e.Message})."); }
        }
    }

    /// <summary>The end-of-run record the site's Check step receives.</summary>
    public class EndOfRun
    {
        public int protocol { get; set; } = TrackerPlugin.Protocol;
        public string runId { get; set; }
        public string startedAt { get; set; }
        public string endedAt { get; set; }
        public string result { get; set; }
        public double? time { get; set; }
        public double? gameTime { get; set; }
        public string stage { get; set; }
        public System.Collections.Generic.List<string> hunters { get; set; }
        public int? level { get; set; }
        public int? kills { get; set; }
        public bool? endless { get; set; }
        public int? ngPlus { get; set; }
        public System.Collections.Generic.List<ItemSnap> balls { get; set; }
        public System.Collections.Generic.List<ItemSnap> merged { get; set; }
        public System.Collections.Generic.List<ItemSnap> passives { get; set; }
        public BabySnap baby { get; set; }

        internal static EndOfRun From(RunSnap s) => new EndOfRun
        {
            runId = s.runId, startedAt = s.startedAt, endedAt = DateTime.UtcNow.ToString("o"),
            result = s.cleared == true ? "cleared" : s.cleared == false ? "loss" : null,
            time = s.time, gameTime = s.gameTime, stage = s.stage, hunters = s.hunters, level = s.level, kills = s.kills,
            endless = s.endless, ngPlus = s.ngPlus, balls = s.balls, merged = s.merged, passives = s.passives, baby = s.baby,
        };
    }
}
