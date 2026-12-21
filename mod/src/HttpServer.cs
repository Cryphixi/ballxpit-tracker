using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace BallxPitTracker
{
    /// <summary>
    /// A small HTTP/1.1 server on a TcpListener (no admin rights or URL reservations needed).
    /// API (JSON, CORS for the site origins only):
    ///   GET  /status          app, version, whether a run is on; DLC and device info with a token
    ///   POST /pair/start      shows a 6-digit code in game for 2 minutes
    ///   POST /pair            {code, device} -> {token}
    ///   POST /unpair          forget this token
    ///   GET  /run             the run being played
    ///   GET  /runs/last       the latest end-of-run record
    ///   GET  /events?token=   Server-Sent Events: run, end
    ///   GET  /history, POST /history   the shared run history
    /// Anything else is a file from the site copy (the phone's way in).
    /// Server threads never touch game objects; they read strings the main thread prepared.
    /// </summary>
    public class HttpServer
    {
        readonly int _port; readonly bool _lan; readonly Hub _hub; readonly Store _store; readonly string _site;
        TcpListener _listener; volatile bool _stop;
        public List<string> LanUrls { get; private set; } = new List<string>();

        public HttpServer(int port, bool lan, Hub hub, Store store, string siteDir)
        { _port = port; _lan = lan; _hub = hub; _store = store; _site = siteDir; }

        public void Start()
        {
            _listener = new TcpListener(_lan ? IPAddress.Any : IPAddress.Loopback, _port);
            _listener.Start();
            LanUrls = _lan ? LanAddresses().Select(a => $"http://{a}:{_port}/").ToList() : new List<string>();
            var t = new Thread(AcceptLoop) { IsBackground = true, Name = "tracker-http" };
            t.Start();
            TrackerPlugin.Logger?.LogInfo($"[tracker] Listening on {(_lan ? "all networks" : "this PC only")}, port {_port}. {string.Join(" ", LanUrls)}");
        }

        public void Stop() { _stop = true; try { _listener?.Stop(); } catch { } }

        void AcceptLoop()
        {
            while (!_stop)
            {
                TcpClient c;
                try { c = _listener.AcceptTcpClient(); }
                catch { if (_stop) return; Thread.Sleep(200); continue; }
                Task.Run(() => Handle(c));
            }
        }

        static IEnumerable<string> LanAddresses()
        {
            var list = new List<string>();
            try
            {
                foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (ni.OperationalStatus != OperationalStatus.Up || ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    var hasGateway = ni.GetIPProperties().GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any));
                    foreach (var ua in ni.GetIPProperties().UnicastAddresses)
                    {
                        var a = ua.Address;
                        if (a.AddressFamily != AddressFamily.InterNetwork || !IsPrivate(a)) continue;
                        if (hasGateway) list.Insert(0, a.ToString()); else list.Add(a.ToString());
                    }
                }
            }
            catch (Exception e) { TrackerPlugin.Logger?.LogWarning($"[tracker] Could not list network addresses: {e.Message}"); }
            return list.Distinct();
        }

        static bool IsPrivate(IPAddress a)
        {
            var b = a.GetAddressBytes();
            return b[0] == 10 || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) || (b[0] == 192 && b[1] == 168);
        }

        // ------------------------------------------------------------------ one connection
        class Req
        {
            public string Method, Path, Query, Body;
            public Dictionary<string, string> Headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            public string Q(string k)
            {
                foreach (var part in (Query ?? "").Split('&'))
                {
                    var i = part.IndexOf('=');
                    if (i > 0 && Uri.UnescapeDataString(part.Substring(0, i)) == k) return Uri.UnescapeDataString(part.Substring(i + 1).Replace('+', ' '));
                }
                return null;
            }
        }

        void Handle(TcpClient client)
        {
            using (client)
            {
                try
                {
                    client.ReceiveTimeout = 10000; client.SendTimeout = 10000;
                    var stream = client.GetStream();
                    var req = Read(stream);
                    if (req == null) return;
                    Route(req, stream, client);
                }
                catch (Exception e) when (e is IOException || e is SocketException || e is ObjectDisposedException) { }
                catch (Exception e) { TrackerPlugin.Logger?.LogWarning($"[tracker] Request failed: {e.Message}"); }
            }
        }

        static Req Read(NetworkStream s)
        {
            var buf = new byte[16384]; int len = 0, headerEnd = -1;
            while (headerEnd < 0)
            {
                if (len == buf.Length) return null;
                int n = s.Read(buf, len, buf.Length - len);
                if (n <= 0) return null;
                len += n;
                for (int i = 3; i < len; i++) if (buf[i - 3] == '\r' && buf[i - 2] == '\n' && buf[i - 1] == '\r' && buf[i] == '\n') { headerEnd = i + 1; break; }
            }
            var head = Encoding.ASCII.GetString(buf, 0, headerEnd).Split("\r\n");
            var first = head[0].Split(' ');
            if (first.Length < 2) return null;
            var r = new Req { Method = first[0].ToUpperInvariant() };
            var target = first[1]; var q = target.IndexOf('?');
            r.Path = q >= 0 ? target.Substring(0, q) : target; r.Query = q >= 0 ? target.Substring(q + 1) : "";
            foreach (var line in head.Skip(1)) { var i = line.IndexOf(':'); if (i > 0) r.Headers[line.Substring(0, i).Trim()] = line.Substring(i + 1).Trim(); }
            if (r.Headers.TryGetValue("Content-Length", out var cl) && int.TryParse(cl, out var want) && want > 0)
            {
                if (want > 4 * 1024 * 1024) return null;
                var body = new byte[want]; int have = Math.Min(len - headerEnd, want);
                Array.Copy(buf, headerEnd, body, 0, have);
                while (have < want) { int n = s.Read(body, have, want - have); if (n <= 0) break; have += n; }
                r.Body = Encoding.UTF8.GetString(body, 0, have);
            }
            return r;
        }

        // ------------------------------------------------------------------ CORS
        string AllowedOrigin(Req r)
        {
            if (!r.Headers.TryGetValue("Origin", out var o) || string.IsNullOrEmpty(o)) return null;
            o = o.TrimEnd('/');
            var allowed = (TrackerPlugin.SiteOrigins?.Value ?? "").Split(',').Select(x => x.Trim().TrimEnd('/')).Where(x => x.Length > 0);
            if (allowed.Contains(o, StringComparer.OrdinalIgnoreCase)) return o;
            if (Uri.TryCreate(o, UriKind.Absolute, out var u) && u.Scheme == "http")
            {
                if (u.Host == "localhost" || u.Host == "127.0.0.1") return o;              // the site run locally for testing
                if (u.Port == _port && LanUrls.Any(l => l.StartsWith(o + "/"))) return o;  // our own LAN copy
            }
            return null;
        }

        string CorsHeaders(Req r)
        {
            var o = AllowedOrigin(r);
            if (o == null) return "";
            var sb = new StringBuilder();
            sb.Append($"Access-Control-Allow-Origin: {o}\r\nVary: Origin\r\n");
            if (r.Method == "OPTIONS")
            {
                sb.Append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Authorization, Content-Type\r\nAccess-Control-Max-Age: 600\r\n");
                // Chrome's Private Network Access / Local Network Access preflight
                if (r.Headers.TryGetValue("Access-Control-Request-Private-Network", out var pna) && pna == "true")
                    sb.Append("Access-Control-Allow-Private-Network: true\r\n");
            }
            return sb.ToString();
        }

        string Token(Req r)
        {
            if (r.Headers.TryGetValue("Authorization", out var a) && a.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return a.Substring(7).Trim();
            return r.Q("token");
        }

        // ------------------------------------------------------------------ routes
        void Route(Req r, NetworkStream s, TcpClient c)
        {
            var cors = CorsHeaders(r);
            bool crossBlocked = r.Headers.ContainsKey("Origin") && cors.Length == 0 && !SameOrigin(r);
            if (r.Method == "OPTIONS") { Send(s, 204, "text/plain", "", cors); return; }

            var path = r.Path.TrimEnd('/');
            bool api = path == "/status" || path.StartsWith("/pair") || path == "/unpair" || path == "/run" || path == "/runs/last" || path == "/events" || path == "/history";
            if (!api) { ServeFile(r, s); return; }
            if (crossBlocked) { Json(s, 403, new { error = "origin-not-allowed", hint = "Add this page's address to SiteOrigins in BepInEx/config/allena.ballxpittracker.cfg" }, cors); return; }

            var token = Token(r);
            bool authed = _store.Authorized(token);

            switch (path)
            {
                case "/status":
                    Json(s, 200, new
                    {
                        app = "ballxpit-tracker-mod", version = TrackerPlugin.Version, protocol = TrackerPlugin.Protocol,
                        authorized = authed, pairing = _store.PairingCode(out _) != null,
                        inRun = RunIsOn(), lan = LanUrls,
                        dlc = authed ? SteamDlc.Result : null,
                        devices = authed ? _store.TokenCount : (int?)null,
                    }, cors);
                    return;
                case "/pair/start":
                    if (r.Method != "POST") { Json(s, 405, new { error = "use-post" }, cors); return; }
                    _store.StartPairing();
                    Json(s, 200, new { ok = true, seconds = 120 }, cors);
                    return;
                case "/pair":
                    if (r.Method != "POST") { Json(s, 405, new { error = "use-post" }, cors); return; }
                    string code = null, device = null;
                    try { using var d = JsonDocument.Parse(r.Body ?? "{}"); code = d.RootElement.TryGetProperty("code", out var cv) ? cv.ToString() : null; device = d.RootElement.TryGetProperty("device", out var dv) ? dv.ToString() : null; }
                    catch { Json(s, 400, new { error = "bad-json" }, cors); return; }
                    var t = _store.Pair(code, device, out var why);
                    if (t == null) { Json(s, 403, new { error = why }, cors); return; }
                    Json(s, 200, new { token = t }, cors);
                    return;
            }

            if (!authed) { Json(s, 401, new { error = "not-paired" }, cors); return; }

            switch (path)
            {
                case "/unpair": _store.Unpair(token); Json(s, 200, new { ok = true }, cors); return;
                case "/run": Send(s, 200, "application/json", _hub.Run, cors); return;
                case "/runs/last":
                    var last = _store.LastRun;
                    if (last == null) Json(s, 404, new { error = "no-finished-run" }, cors); else Send(s, 200, "application/json", last, cors);
                    return;
                case "/history":
                    try { Send(s, 200, "application/json", _store.MergeHistory(r.Method == "POST" ? r.Body : null), cors); }
                    catch (Exception e) { Json(s, 400, new { error = "bad-history", detail = e.Message }, cors); }
                    return;
                case "/events": Stream(s, c, cors); return;
            }
            Json(s, 404, new { error = "not-found" }, cors);
        }

        bool SameOrigin(Req r)
        {
            if (!r.Headers.TryGetValue("Origin", out var o) || !r.Headers.TryGetValue("Host", out var h)) return false;
            return Uri.TryCreate(o, UriKind.Absolute, out var u) && string.Equals(u.Authority, h, StringComparison.OrdinalIgnoreCase);
        }

        bool RunIsOn()
        {
            try { using var d = JsonDocument.Parse(_hub.Run); return d.RootElement.TryGetProperty("inRun", out var v) && v.GetBoolean(); }
            catch { return false; }
        }

        void Stream(NetworkStream s, TcpClient c, string cors)
        {
            var head = $"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: keep-alive\r\n{cors}\r\n";
            var hb = Encoding.UTF8.GetBytes(head);
            s.Write(hb, 0, hb.Length);
            var id = _hub.Subscribe(out var q);
            try
            {
                Write(s, $"retry: 3000\nevent: run\ndata: {_hub.Run}\n\n");
                c.ReceiveTimeout = 0;
                while (!_stop)
                {
                    if (q.TryTake(out var msg, 15000)) Write(s, msg);
                    else Write(s, ": still here\n\n");
                }
            }
            finally { _hub.Unsubscribe(id); }
        }

        static void Write(NetworkStream s, string text) { var b = Encoding.UTF8.GetBytes(text); s.Write(b, 0, b.Length); s.Flush(); }

        static void Json(NetworkStream s, int code, object o, string cors) =>
            Send(s, code, "application/json", JsonSerializer.Serialize(o, new JsonSerializerOptions { DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull }), cors);

        static void Send(NetworkStream s, int code, string type, string body, string extra = "") =>
            SendBytes(s, code, type, Encoding.UTF8.GetBytes(body ?? ""), extra);

        static void SendBytes(NetworkStream s, int code, string type, byte[] body, string extra = "")
        {
            var reason = code switch { 200 => "OK", 204 => "No Content", 301 => "Moved Permanently", 400 => "Bad Request", 401 => "Unauthorized", 403 => "Forbidden", 404 => "Not Found", 405 => "Method Not Allowed", _ => "Error" };
            var head = $"HTTP/1.1 {code} {reason}\r\nContent-Type: {type}\r\nContent-Length: {body.Length}\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n{extra}\r\n";
            var hb = Encoding.ASCII.GetBytes(head);
            s.Write(hb, 0, hb.Length);
            if (body.Length > 0) s.Write(body, 0, body.Length);
            s.Flush();
        }

        // ------------------------------------------------------------------ the site copy (phones open this)
        static readonly Dictionary<string, string> Types = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            [".html"] = "text/html; charset=utf-8", [".js"] = "text/javascript; charset=utf-8", [".css"] = "text/css; charset=utf-8",
            [".json"] = "application/json", [".png"] = "image/png", [".svg"] = "image/svg+xml", [".ttf"] = "font/ttf",
            [".woff2"] = "font/woff2", [".ico"] = "image/x-icon", [".webmanifest"] = "application/manifest+json", [".txt"] = "text/plain; charset=utf-8",
        };

        void ServeFile(Req r, NetworkStream s)
        {
            if (r.Method != "GET" && r.Method != "HEAD") { Send(s, 405, "text/plain", "GET only"); return; }
            if (_site == null || !Directory.Exists(_site)) { Send(s, 404, "text/plain; charset=utf-8", "The site copy is missing. Reinstall the mod with its site folder."); return; }
            var rel = Uri.UnescapeDataString(r.Path).TrimStart('/');
            if (rel == "") { Send(s, 301, "text/plain", "", "Location: /draft/\r\n"); return; }
            var full = Path.GetFullPath(Path.Combine(_site, rel.Replace('/', Path.DirectorySeparatorChar)));
            var root = Path.GetFullPath(_site).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            if (!full.StartsWith(root, StringComparison.OrdinalIgnoreCase)) { Send(s, 404, "text/plain", "Not found"); return; }
            if (Directory.Exists(full))
            {
                if (!r.Path.EndsWith("/")) { Send(s, 301, "text/plain", "", $"Location: {r.Path}/\r\n"); return; }
                full = Path.Combine(full, "index.html");
            }
            if (!File.Exists(full)) { Send(s, 404, "text/plain", "Not found"); return; }
            Types.TryGetValue(Path.GetExtension(full), out var type);
            SendBytes(s, 200, type ?? "application/octet-stream", r.Method == "HEAD" ? Array.Empty<byte>() : File.ReadAllBytes(full));
        }
    }
}
