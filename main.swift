// BeSide — a slide-over panel for macOS with seven modes, each of which can be switched off in Settings:
//   Telegram (Telegram Web), Notes (Sidenotes/Antinote-style scratchpad), Clipboard (Paste-style history),
//   Calculators (clinical formulas + the MDCalc index), Calendar (events and Things-style to-dos),
//   Med References (renal dosing, LiverTox, Sanford) and Files (find files by what's inside them; see files.swift).
// Hover the chosen screen edge or press a hotkey and the panel slides over your work.
// Build: ./build.sh   Install + launch: ./install.sh

import Cocoa
import WebKit
import Carbon.HIToolbox
import ApplicationServices
import UserNotifications
import ServiceManagement
import Vision
import QuickLookThumbnailing
import EventKit
import LocalAuthentication
import Speech

// MARK: - Config

let telegramURL = URL(string: "https://web.telegram.org/a/")!
let localURL = URL(string: "spn://app/index.html")!
let safariUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Safari/605.1.15"
let outerRadius: CGFloat = 14
let innerRadius: CGFloat = 10

enum PanelMode: String, CaseIterable {
    case telegram, notes, clips, calc, calendar, refs, files
    /// Modes drawn by the local web app (Telegram is a full web page).
    var isLocal: Bool { self != .telegram }
}
enum Edge: String { case left, right }
enum ShowMode { case hover, sticky }

struct HotkeyPreset { let name: String; let keyCode: UInt32; let mods: UInt32 }
func hk(_ name: String, _ key: Int, _ mods: Int) -> HotkeyPreset { HotkeyPreset(name: name, keyCode: UInt32(key), mods: UInt32(mods)) }
let hotkeyPresets: [PanelMode: [HotkeyPreset]] = [
    .telegram: [hk("⌃⌥T", kVK_ANSI_T, controlKey | optionKey), hk("⌥⇧T", kVK_ANSI_T, optionKey | shiftKey),
                hk("⌃⌘T", kVK_ANSI_T, controlKey | cmdKey), hk("Off", 0, 0)],
    .notes:    [hk("⌃⌥N", kVK_ANSI_N, controlKey | optionKey), hk("⌥⇧N", kVK_ANSI_N, optionKey | shiftKey),
                hk("⌃⌘N", kVK_ANSI_N, controlKey | cmdKey), hk("Off", 0, 0)],
    .clips:    [hk("⌃⌥V", kVK_ANSI_V, controlKey | optionKey), hk("⇧⌘V", kVK_ANSI_V, shiftKey | cmdKey),
                hk("⌥⇧V", kVK_ANSI_V, optionKey | shiftKey), hk("Off", 0, 0)],
    .calc:     [hk("⌃⌥C", kVK_ANSI_C, controlKey | optionKey), hk("⌥⇧C", kVK_ANSI_C, optionKey | shiftKey),
                hk("⌃⌘C", kVK_ANSI_C, controlKey | cmdKey), hk("Off", 0, 0)],
    .calendar: [hk("⌃⌥K", kVK_ANSI_K, controlKey | optionKey), hk("⌥⇧K", kVK_ANSI_K, optionKey | shiftKey),
                hk("⌃⌘K", kVK_ANSI_K, controlKey | cmdKey), hk("Off", 0, 0)],
    .refs:     [hk("⌃⌥R", kVK_ANSI_R, controlKey | optionKey), hk("⌥⇧R", kVK_ANSI_R, optionKey | shiftKey),
                hk("⌃⌘R", kVK_ANSI_R, controlKey | cmdKey), hk("Off", 0, 0)],
    .files:    [hk("⌃⌥F", kVK_ANSI_F, controlKey | optionKey), hk("⌥⇧F", kVK_ANSI_F, optionKey | shiftKey),
                hk("⌃⌘F", kVK_ANSI_F, controlKey | cmdKey), hk("Off", 0, 0)],
]
let hotkeyIDs: [PanelMode: UInt32] = [.telegram: 1, .notes: 2, .clips: 3, .calc: 4, .calendar: 5, .refs: 6, .files: 7]
let modeTitles: [PanelMode: String] = [.telegram: "Telegram", .notes: "Notes", .clips: "Clipboard", .calc: "Calculators",
                                       .calendar: "Calendar", .refs: "Refs", .files: "Files"]
let modeLongTitles: [PanelMode: String] = [.telegram: "Telegram", .notes: "Notes", .clips: "Clipboard", .calc: "Calculators",
                                           .calendar: "Calendar", .refs: "Med References", .files: "Files"]
let modeIcons: [PanelMode: String] = [.telegram: "paperplane.fill", .notes: "note.text", .clips: "doc.on.clipboard",
                                      .calc: "stethoscope", .calendar: "calendar", .refs: "cross.case", .files: "doc.text.magnifyingglass"]
func dataFile(_ name: String) -> String { ["clips", "calc", "cal", "files", "refs", "calculators"].contains(name) ? "\(name).json" : "notes.json" }

/// Sites that open inside the panel's reference viewer (MDCalc pages, LiverTox, Sanford Guide); other links go to the browser.
let refHosts = ["mdcalc.com", "ncbi.nlm.nih.gov", "nih.gov", "sanfordguide.com", "webedition.sanfordguide.com"]
func hostMatches(_ host: String, _ list: [String]) -> Bool { list.contains { host == $0 || host.hasSuffix("." + $0) } }

/// Which modifier, held with 1–9, switches modes.
struct ModeKey { let id: String; let title: String; let flags: NSEvent.ModifierFlags; let symbol: String }
let modeKeys: [ModeKey] = [
    ModeKey(id: "cmd", title: "⌘ 1–9", flags: [.command], symbol: "⌘"),
    ModeKey(id: "opt", title: "⌥ 1–9", flags: [.option], symbol: "⌥"),
    ModeKey(id: "ctrl", title: "⌃ 1–9", flags: [.control], symbol: "⌃"),
    ModeKey(id: "ctrlopt", title: "⌃⌥ 1–9", flags: [.control, .option], symbol: "⌃⌥"),
    ModeKey(id: "shiftcmd", title: "⇧⌘ 1–9", flags: [.shift, .command], symbol: "⇧⌘"),
    ModeKey(id: "off", title: "Off", flags: [], symbol: ""),
]
/// Hardware key codes of the 1–9 keys on the main row (layout independent).
let digitKeys: [Int: Int] = [18: 1, 19: 2, 20: 3, 21: 4, 23: 5, 22: 6, 26: 7, 28: 8, 25: 9]
let defaultIgnoredApps = ["com.1password.1password", "com.agilebits.onepassword7", "com.bitwarden.desktop",
                          "com.apple.keychainaccess", "com.apple.Passwords"]

enum Prefs {
    static let d = UserDefaults.standard
    private static func num(_ k: String, _ def: Double) -> Double { (d.object(forKey: k) as? NSNumber)?.doubleValue ?? def }
    static var edge: Edge {
        get { Edge(rawValue: d.string(forKey: "edge") ?? "right") ?? .right }
        set { d.set(newValue.rawValue, forKey: "edge") }
    }
    static var width: CGFloat {
        get { CGFloat(num("width", 440)) }
        set { d.set(Double(newValue), forKey: "width") }
    }
    static var heightFraction: CGFloat {
        get { CGFloat(min(max(num("heightFraction", 1), 0.4), 1)) }
        set { d.set(Double(newValue), forKey: "heightFraction") }
    }
    /// 0 top, 1 center, 2 bottom
    static var vAlign: Int { get { Int(num("vAlign", 1)) } set { d.set(newValue, forKey: "vAlign") } }
    /// 0 instant, 1 fast, 2 smooth
    static var animation: Int { get { Int(num("animation", 1)) } set { d.set(newValue, forKey: "animation") } }
    static var hoverEnabled: Bool {
        get { d.object(forKey: "hover") as? Bool ?? true }
        set { d.set(newValue, forKey: "hover") }
    }
    static var pinned: Bool { get { d.bool(forKey: "pinned") } set { d.set(newValue, forKey: "pinned") } }
    static var barSide: Bool { get { d.bool(forKey: "barSide") } set { d.set(newValue, forKey: "barSide") } }
    static var barHover: Bool { get { d.bool(forKey: "barHover") } set { d.set(newValue, forKey: "barHover") } }
    static var borderless: Bool { get { d.bool(forKey: "borderless") } set { d.set(newValue, forKey: "borderless") } }
    /// Modes shown in the tab bar, in their fixed order. Never empty.
    static var enabledModes: [PanelMode] {
        get {
            guard var raw = d.stringArray(forKey: "modes.enabled") else { return PanelMode.allCases }
            // Modes added in an update start switched on once; choices about modes the user already had are kept.
            let seen = d.stringArray(forKey: "modes.seen") ?? ["telegram", "notes", "clips", "calc", "calendar", "ai"]
            let fresh = PanelMode.allCases.map(\.rawValue).filter { !seen.contains($0) }
            if !fresh.isEmpty {
                raw += fresh
                d.set(raw, forKey: "modes.enabled")
                d.set(seen + fresh, forKey: "modes.seen")
            }
            let on = PanelMode.allCases.filter { raw.contains($0.rawValue) }
            return on.isEmpty ? [.notes] : on
        }
        set { d.set(newValue.map(\.rawValue), forKey: "modes.enabled") }
    }
    static var mode: PanelMode {
        get {
            let m = PanelMode(rawValue: d.string(forKey: "mode") ?? "telegram") ?? .telegram
            let on = enabledModes
            return on.contains(m) ? m : on[0]
        }
        set { d.set(newValue.rawValue, forKey: "mode") }
    }
    static var modeKey: ModeKey {
        get { modeKeys.first { $0.id == d.string(forKey: "modeKey") } ?? modeKeys[0] }
        set { d.set(newValue.id, forKey: "modeKey") }
    }
    static func hotkeyIndex(_ m: PanelMode) -> Int {
        let key = m == .telegram ? "hotkey" : "hotkey.\(m.rawValue)"
        return min(max(Int(num(key, 0)), 0), hotkeyPresets[m]!.count - 1)
    }
    static func setHotkeyIndex(_ m: PanelMode, _ i: Int) { d.set(i, forKey: m == .telegram ? "hotkey" : "hotkey.\(m.rawValue)") }
    private static func zoomKey(_ m: PanelMode) -> String { m == .telegram ? "zoom" : "zoom.local" }
    static func zoom(_ m: PanelMode) -> CGFloat {
        let z = num(zoomKey(m), 1); return z > 0 ? CGFloat(z) : 1
    }
    static func setZoom(_ m: PanelMode, _ z: CGFloat) { d.set(Double(z), forKey: zoomKey(m)) }
    static var ignoredApps: [String] {
        get { d.stringArray(forKey: "ignoredApps") ?? defaultIgnoredApps }
        set { d.set(newValue, forKey: "ignoredApps") }
    }
}

// MARK: - Telegram notification bridge (Telegram Web -> macOS notifications)

let notificationShim = #"""
(function () {
  if (window.__tsShim) return; window.__tsShim = true;
  var seq = 0; window.__tsN = {};
  function post(title, opts) {
    var id = String(++seq);
    try {
      window.webkit.messageHandlers.notify.postMessage({
        id: id, title: String(title || 'Telegram'), body: String((opts && opts.body) || '')
      });
    } catch (e) {}
    return id;
  }
  try { delete window.PushManager; } catch (e) {}
  class TSNotification extends EventTarget {
    constructor(title, opts) {
      super(); opts = opts || {};
      this.title = title; this.body = opts.body || ''; this.tag = opts.tag || '';
      this.icon = opts.icon || ''; this.data = opts.data;
      this.onclick = null; this.onclose = null; this.onshow = null; this.onerror = null;
      window.__tsN[post(title, opts)] = this;
    }
    close() {}
    static get permission() { return 'granted'; }
    static requestPermission(cb) { if (typeof cb === 'function') cb('granted'); return Promise.resolve('granted'); }
  }
  TSNotification.maxActions = 0;
  window.Notification = TSNotification;
  try {
    if (window.ServiceWorker && ServiceWorker.prototype.postMessage) {
      var origPM = ServiceWorker.prototype.postMessage;
      ServiceWorker.prototype.postMessage = function (m) {
        try {
          if (m && typeof m === 'object' && /notification/i.test(String(m.type || '')) && m.payload && m.payload.title)
            post(m.payload.title, { body: m.payload.body });
        } catch (e) {}
        return origPM.apply(this, arguments);
      };
    }
    if (window.ServiceWorkerRegistration) {
      ServiceWorkerRegistration.prototype.showNotification = function (title, opts) { post(title, opts); return Promise.resolve(); };
    }
    if (navigator.permissions && navigator.permissions.query) {
      var q = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = function (d) {
        if (d && d.name === 'notifications')
          return Promise.resolve({ state: 'granted', status: 'granted', onchange: null,
            addEventListener: function () {}, removeEventListener: function () {} });
        return q(d);
      };
    }
  } catch (e) {}
})();
"""#

// MARK: - Storage (~/Library/Application Support/BeSide)

enum Store {
    static let dir: URL = {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("BeSide", isDirectory: true)
        for sub in ["attachments/clips", "backups"] {
            try? FileManager.default.createDirectory(at: d.appendingPathComponent(sub, isDirectory: true), withIntermediateDirectories: true)
        }
        return d
    }()
    static var attachments: URL { dir.appendingPathComponent("attachments", isDirectory: true) }

    static func file(_ name: String) -> URL { dir.appendingPathComponent(name) }
    static func read(_ name: String) -> String? { try? String(contentsOf: file(name), encoding: .utf8) }

    static func write(_ name: String, _ s: String) {
        guard !s.isEmpty, let data = s.data(using: .utf8) else { return }
        backupIfNeeded(name)
        try? data.write(to: file(name), options: .atomic)
    }

    /// Keeps one copy per day of each data file (30 days).
    static func backupIfNeeded(_ name: String) {
        let fm = FileManager.default
        let src = file(name)
        guard fm.fileExists(atPath: src.path) else { return }
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        let backups = dir.appendingPathComponent("backups", isDirectory: true)
        let stem = (name as NSString).deletingPathExtension
        let target = backups.appendingPathComponent("\(stem)-\(f.string(from: Date())).json")
        guard !fm.fileExists(atPath: target.path) else { return }
        try? fm.copyItem(at: src, to: target)
        if let files = try? fm.contentsOfDirectory(atPath: backups.path).filter({ $0.hasPrefix(stem + "-") }).sorted(),
           files.count > 30 {
            for old in files.prefix(files.count - 30) { try? fm.removeItem(at: backups.appendingPathComponent(old)) }
        }
    }

    static func decodeDataURL(_ s: String) -> (data: Data, mime: String)? {
        guard s.hasPrefix("data:"), let comma = s.firstIndex(of: ",") else { return nil }
        let header = s[s.index(s.startIndex, offsetBy: 5)..<comma]
        let mime = header.split(separator: ";").first.map(String.init) ?? "image/png"
        guard let data = Data(base64Encoded: String(s[s.index(after: comma)...]), options: .ignoreUnknownCharacters) else { return nil }
        return (data, mime)
    }

    static func saveImage(dataURL: String) -> String? {
        guard let r = decodeDataURL(dataURL) else { return nil }
        var ext = String(r.mime.split(separator: "/").last ?? "png")
        if ext == "jpeg" { ext = "jpg" }
        let name = UUID().uuidString.prefix(12).lowercased() + "." + ext
        do { try r.data.write(to: attachments.appendingPathComponent(name)); return "spn://att/\(name)" } catch { return nil }
    }

    static func saveClipImage(_ img: NSImage) -> String? {
        guard let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
              let png = rep.representation(using: .png, properties: [:]) else { return nil }
        let name = "clips/" + UUID().uuidString.prefix(12).lowercased() + ".png"
        do { try png.write(to: attachments.appendingPathComponent(name)); return "spn://att/\(name)" } catch { return nil }
    }

    /// Maps spn://att/<path> to a file inside the attachments folder (nil if it escapes the folder).
    static func attachmentFile(for urlString: String) -> URL? {
        guard let u = URL(string: urlString), u.scheme == "spn", u.host == "att" else { return nil }
        let f = attachments.appendingPathComponent(String(u.path.dropFirst())).standardizedFileURL
        return f.path.hasPrefix(attachments.standardizedFileURL.path + "/") ? f : nil
    }

    static func image(fromDataURL s: String) -> NSImage? { decodeDataURL(s).flatMap { NSImage(data: $0.data) } }

    static func exportToDownloads(name: String, content: String) -> String? {
        let dl = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        let safe = name.components(separatedBy: CharacterSet(charactersIn: "/:\\?%*|\"<>")).joined(separator: "-")
        var url = dl.appendingPathComponent(safe.isEmpty ? "Note.txt" : safe)
        let base = url.deletingPathExtension().lastPathComponent, ext = url.pathExtension
        var i = 1
        while FileManager.default.fileExists(atPath: url.path) {
            url = dl.appendingPathComponent(ext.isEmpty ? "\(base) \(i)" : "\(base) \(i).\(ext)"); i += 1
        }
        do { try content.write(to: url, atomically: true, encoding: .utf8); return url.path } catch { return nil }
    }
}

enum OCR {
    static func recognize(_ image: NSImage, done: @escaping (String) -> Void) {
        guard let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { done(""); return }
        DispatchQueue.global(qos: .userInitiated).async {
            let req = VNRecognizeTextRequest()
            req.recognitionLevel = .accurate
            req.usesLanguageCorrection = true
            var text = ""
            do {
                try VNImageRequestHandler(cgImage: cg, options: [:]).perform([req])
                text = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
            } catch {}
            DispatchQueue.main.async { done(text) }
        }
    }
}

enum Rates {
    /// USD-based exchange rates, cached for 12 hours.
    static func get(_ done: @escaping (String?) -> Void) {
        let file = Store.file("rates.json")
        if let attrs = try? FileManager.default.attributesOfItem(atPath: file.path),
           let m = attrs[.modificationDate] as? Date, Date().timeIntervalSince(m) < 12 * 3600,
           let s = try? String(contentsOf: file, encoding: .utf8) { done(s); return }
        URLSession.shared.dataTask(with: URL(string: "https://open.er-api.com/v6/latest/USD")!) { data, _, _ in
            DispatchQueue.main.async {
                if let data = data, let s = String(data: data, encoding: .utf8), s.contains("\"rates\"") {
                    try? data.write(to: file); done(s)
                } else {
                    done(try? String(contentsOf: file, encoding: .utf8))
                }
            }
        }.resume()
    }
}

enum AppleNotes {
    static func add(title: String, text: String) -> String? {
        func h(_ s: String) -> String {
            s.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;")
        }
        var html = "<h1>\(h(title))</h1>"
        for line in text.components(separatedBy: "\n") { html += line.isEmpty ? "<div><br></div>" : "<div>\(h(line))</div>" }
        let lit = html.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "\"", with: "\\\"")
        let src = "tell application \"Notes\"\nmake new note at default folder of default account with properties {body:\"\(lit)\"}\nend tell"
        var err: NSDictionary?
        NSAppleScript(source: src)?.executeAndReturnError(&err)
        if let e = err { return (e[NSAppleScript.errorMessage] as? String) ?? "Apple Notes export failed" }
        return nil
    }
}

/// Title / image / site name of a copied link, for clipboard cards. Skips local and IP-address hosts.
enum LinkMeta {
    static func isPrivate(_ host: String) -> Bool {
        host == "localhost" || host.hasSuffix(".local") || host.range(of: #"^[\d.]+$|:"#, options: .regularExpression) != nil
    }
    static func decode(_ s: String) -> String {
        s.replacingOccurrences(of: "&amp;", with: "&").replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "&#39;", with: "'").replacingOccurrences(of: "&#x27;", with: "'")
            .replacingOccurrences(of: "&lt;", with: "<").replacingOccurrences(of: "&gt;", with: ">")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }
    static func first(_ pattern: String, in html: String) -> String? {
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]),
              let m = re.firstMatch(in: html, range: NSRange(html.startIndex..., in: html)),
              let r = Range(m.range(at: 1), in: html) else { return nil }
        let v = decode(String(html[r]))
        return v.isEmpty ? nil : v
    }
    static func meta(_ key: String, _ html: String) -> String? {
        let k = NSRegularExpression.escapedPattern(for: key)
        return first(#"<meta[^>]+(?:property|name)=["']"# + k + #"["'][^>]*content=["']([^"']*)["']"#, in: html)
            ?? first(#"<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']"# + k + #"["']"#, in: html)
    }
    static func fetch(_ s: String, done: @escaping ([String: String]?) -> Void) {
        guard let u = URL(string: s.trimmingCharacters(in: .whitespacesAndNewlines)), ["http", "https"].contains(u.scheme ?? ""),
              let host = u.host, !isPrivate(host) else { done(nil); return }
        var req = URLRequest(url: u, timeoutInterval: 8)
        req.setValue(safariUA, forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            var out: [String: String] = [:]
            if let data = data {
                let chunk = data.prefix(400_000)
                let html = String(data: chunk, encoding: .utf8) ?? String(data: chunk, encoding: .isoLatin1) ?? ""
                out["title"] = meta("og:title", html) ?? meta("twitter:title", html) ?? first(#"<title[^>]*>([^<]+)</title>"#, in: html)
                out["site"] = meta("og:site_name", html)
                out["desc"] = meta("og:description", html) ?? meta("description", html)
                if let img = meta("og:image", html) ?? meta("twitter:image", html),
                   let abs = URL(string: img, relativeTo: resp?.url ?? u)?.absoluteURL, abs.scheme == "https" {
                    out["image"] = abs.absoluteString
                }
            }
            out = out.filter { !$0.value.isEmpty }
            DispatchQueue.main.async { done(out.isEmpty ? nil : out) }
        }.resume()
    }
}

// MARK: - spn:// scheme (bundled web app, attachments, app icons)

final class SchemeHandler: NSObject, WKURLSchemeHandler {
    let appDir = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)
    var iconCache: [String: Data] = [:]

    var active = Set<ObjectIdentifier>()

    func respond(_ task: WKURLSchemeTask, _ url: URL, _ data: Data?, _ mime: String) {
        guard active.remove(ObjectIdentifier(task)) != nil else { return }
        guard let body = data else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                   headerFields: ["Content-Type": mime, "Cache-Control": "max-age=3600"])!
        task.didReceive(resp)
        task.didReceive(body)
        task.didFinish()
    }

    /// QuickLook thumbnail of any file the user copied (images, PDFs, documents…).
    func thumbnail(_ task: WKURLSchemeTask, _ url: URL) {
        let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        var path = q.first(where: { $0.name == "p" })?.value ?? ""
        if let a = q.first(where: { $0.name == "a" })?.value, let f = Store.attachmentFile(for: a) { path = f.path } // our own saved clip images
        let size = CGFloat(Double(q.first(where: { $0.name == "s" })?.value ?? "") ?? 360)
        guard !path.isEmpty, FileManager.default.fileExists(atPath: path) else { respond(task, url, nil, ""); return }
        let req = QLThumbnailGenerator.Request(fileAt: URL(fileURLWithPath: path), size: CGSize(width: size, height: size),
                                               scale: 2, representationTypes: .all)
        QLThumbnailGenerator.shared.generateBestRepresentation(for: req) { rep, _ in
            let png = rep.flatMap { NSBitmapImageRep(cgImage: $0.cgImage).representation(using: .png, properties: [:]) }
            DispatchQueue.main.async { self.respond(task, url, png, "image/png") }
        }
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        active.insert(ObjectIdentifier(task))
        if url.host == "thumb" { thumbnail(task, url); return }
        var data: Data?
        var mime = "application/octet-stream"
        switch url.host {
        case "att":
            if let f = Store.attachmentFile(for: url.absoluteString) { data = try? Data(contentsOf: f); mime = mimeType(f.pathExtension) }
        case "icon":
            let bundle = String(url.path.dropFirst())
            data = iconPNG(bundle); mime = "image/png"
        default:
            var path = url.path
            if path.isEmpty || path == "/" { path = "/index.html" }
            let f = appDir.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
            if f.path.hasPrefix(appDir.standardizedFileURL.path) { data = try? Data(contentsOf: f); mime = mimeType(f.pathExtension) }
        }
        respond(task, url, data, mime)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { active.remove(ObjectIdentifier(task)) }

    func iconPNG(_ bundle: String) -> Data? {
        if let c = iconCache[bundle] { return c }
        guard !bundle.isEmpty else { return nil }
        let icon: NSImage
        if bundle == Bundle.main.bundleIdentifier { icon = NSApp.applicationIconImage }
        else if let appURL = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundle) { icon = NSWorkspace.shared.icon(forFile: appURL.path) }
        else { return nil }
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 64, pixelsHigh: 64, bitsPerSample: 8, samplesPerPixel: 4,
                                   hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        icon.draw(in: NSRect(x: 0, y: 0, width: 64, height: 64))
        NSGraphicsContext.restoreGraphicsState()
        let png = rep.representation(using: .png, properties: [:])
        iconCache[bundle] = png
        return png
    }

    func mimeType(_ ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "heic": return "image/heic"
        case "svg": return "image/svg+xml"
        default: return "application/octet-stream"
        }
    }
}

// MARK: - Calendar (EventKit: every calendar account added to macOS — iCloud, Google, Exchange, local)

enum Cal {
    static let store = EKEventStore()

    static func status() -> String {
        // raw values: 0 notDetermined, 1 restricted, 2 denied, 3 full access ("authorized" before macOS 14), 4 write-only
        switch EKEventStore.authorizationStatus(for: .event).rawValue {
        case 0: return "notDetermined"
        case 1: return "restricted"
        case 3: return "full"
        case 4: return "writeOnly"
        default: return "denied"
        }
    }

    static func request(_ done: @escaping (String) -> Void) {
        let finish: (Bool, Error?) -> Void = { _, _ in DispatchQueue.main.async { store.reset(); done(status()) } }
        NSApp.activate(ignoringOtherApps: true)
        if #available(macOS 14.0, *) { store.requestFullAccessToEvents(completion: finish) }
        else { store.requestAccess(to: .event, completion: finish) }
    }

    static func hex(_ c: NSColor?) -> String {
        guard let c = c?.usingColorSpace(.sRGB) else { return "#8e8e93" }
        return String(format: "#%02x%02x%02x", Int(c.redComponent * 255), Int(c.greenComponent * 255), Int(c.blueComponent * 255))
    }

    static func calendars() -> [String: Any] {
        let list = store.calendars(for: .event).sorted {
            ($0.source.title, $0.title) < ($1.source.title, $1.title)
        }.map { c -> [String: Any] in
            ["id": c.calendarIdentifier, "title": c.title, "color": hex(c.color), "source": c.source.title,
             "editable": c.allowsContentModifications]
        }
        return ["calendars": list, "defaultId": store.defaultCalendarForNewEvents?.calendarIdentifier ?? ""]
    }

    static func events(from: Double, to: Double) -> [[String: Any]] {
        guard to > from, to - from < 400 * 86_400_000 else { return [] }
        let pred = store.predicateForEvents(withStart: Date(timeIntervalSince1970: from / 1000),
                                            end: Date(timeIntervalSince1970: to / 1000), calendars: nil)
        return store.events(matching: pred).sorted { $0.startDate < $1.startDate }.map { e in
            var d: [String: Any] = [
                "id": e.eventIdentifier ?? "", "cal": e.calendar.calendarIdentifier, "calTitle": e.calendar.title,
                "color": hex(e.calendar.color), "title": e.title ?? "", "allDay": e.isAllDay,
                "start": e.startDate.timeIntervalSince1970 * 1000, "end": e.endDate.timeIntervalSince1970 * 1000,
                "location": e.location ?? "", "notes": String((e.notes ?? "").prefix(3000)),
                "url": e.url?.absoluteString ?? "", "recurring": e.hasRecurrenceRules,
                "editable": e.calendar.allowsContentModifications, "canceled": e.status == .canceled,
            ]
            if let a = e.attendees, !a.isEmpty { d["attendees"] = a.count }
            return d
        }
    }

    /// The occurrence with this id that starts at `start` (recurring events share one id).
    static func occurrence(_ id: String, start: Double) -> EKEvent? {
        if start > 0 {
            let s = Date(timeIntervalSince1970: start / 1000)
            let pred = store.predicateForEvents(withStart: s.addingTimeInterval(-60), end: s.addingTimeInterval(60), calendars: nil)
            if let e = store.events(matching: pred).first(where: { $0.eventIdentifier == id }) { return e }
        }
        return store.event(withIdentifier: id)
    }

    static func create(_ d: [String: Any]) -> [String: Any] {
        let e = EKEvent(eventStore: store)
        e.title = (d["title"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "New event"
        e.startDate = Date(timeIntervalSince1970: (d["start"] as? Double ?? Date().timeIntervalSince1970 * 1000) / 1000)
        e.endDate = Date(timeIntervalSince1970: (d["end"] as? Double ?? (e.startDate.timeIntervalSince1970 + 3600) * 1000) / 1000)
        e.isAllDay = d["allDay"] as? Bool ?? false
        if let l = d["location"] as? String, !l.isEmpty { e.location = l }
        if let n = d["notes"] as? String, !n.isEmpty { e.notes = n }
        let calId = d["cal"] as? String ?? ""
        e.calendar = store.calendar(withIdentifier: calId).flatMap { $0.allowsContentModifications ? $0 : nil }
            ?? store.defaultCalendarForNewEvents
        if let m = d["alert"] as? Double, m >= 0 { e.addAlarm(EKAlarm(relativeOffset: -m * 60)) }
        guard e.calendar != nil else { return ["ok": false, "error": "No calendar can take new events"] }
        do {
            try store.save(e, span: .thisEvent, commit: true)
            return ["ok": true, "id": e.eventIdentifier ?? "", "calTitle": e.calendar.title]
        } catch { return ["ok": false, "error": error.localizedDescription] }
    }

    static func delete(_ id: String, start: Double) -> [String: Any] {
        guard let e = occurrence(id, start: start) else { return ["ok": false, "error": "Event not found"] }
        do { try store.remove(e, span: .thisEvent, commit: true); return ["ok": true] }
        catch { return ["ok": false, "error": error.localizedDescription] }
    }

    /// Opens the event in Calendar.app (falls back to the event's day).
    static func open(_ id: String, start: Double) {
        if let e = occurrence(id, start: start), let u = URL(string: "ical://ekevent/\(e.calendarItemIdentifier)?method=show&options=more"),
           NSWorkspace.shared.open(u) { return }
        let day = Date(timeIntervalSince1970: (start > 0 ? start : Date().timeIntervalSince1970 * 1000) / 1000)
        let src = """
        tell application "Calendar"
            activate
            switch view to day view
            view calendar at (date "\(DateFormatter.localizedString(from: day, dateStyle: .full, timeStyle: .none))")
        end tell
        """
        var err: NSDictionary?
        if NSAppleScript(source: src)?.executeAndReturnError(&err) == nil {
            NSWorkspace.shared.open(URL(fileURLWithPath: "/System/Applications/Calendar.app"))
        }
    }
}

// MARK: - PDF export (renders HTML off screen, saves to ~/Downloads)

final class PDFExport: NSObject, WKNavigationDelegate {
    static var running: [PDFExport] = []
    let web: WKWebView
    let name: String
    let done: (String?) -> Void
    init(name: String, done: @escaping (String?) -> Void) {
        self.name = name; self.done = done
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 612, height: 792), configuration: WKWebViewConfiguration())
        super.init()
        web.navigationDelegate = self
    }
    static func run(html: String, name: String, done: @escaping (String?) -> Void) {
        let job = PDFExport(name: name, done: done)
        running.append(job)
        job.web.loadHTMLString(html, baseURL: nil)
    }
    func finish(_ path: String?) {
        done(path)
        PDFExport.running.removeAll { $0 === self }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
            webView.createPDF(configuration: WKPDFConfiguration()) { result in
                guard case .success(let data) = result else { self.finish(nil); return }
                let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
                let base = self.name.replacingOccurrences(of: "/", with: "-").trimmingCharacters(in: .whitespaces)
                var url = dir.appendingPathComponent((base.isEmpty ? "Note" : base) + ".pdf")
                var i = 2
                while FileManager.default.fileExists(atPath: url.path) { url = dir.appendingPathComponent("\(base) \(i).pdf"); i += 1 }
                do { try data.write(to: url); self.finish(url.path) } catch { self.finish(nil) }
            }
        }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finish(nil) }
}

// MARK: - Bridge for the local web app (notes, clipboard, calculators, calendar)

final class LocalBridge: NSObject, WKScriptMessageHandlerWithReply {
    weak var app: AppDelegate?

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let d = message.body as? [String: Any], let type = d["type"] as? String, let app = app else {
            replyHandler(nil, "bad message"); return
        }
        let str = { (k: String) -> String in d[k] as? String ?? "" }
        switch type {
        case "ready": replyHandler(app.localReady(), nil)
        case "load": replyHandler(Store.read(dataFile(str("name"))), nil)
        case "save":
            Store.write(dataFile(str("name")), str("data")); replyHandler(true, nil)
            if str("name") == "cal" { CalAlerts.soon() } // hidden calendars and to-dos feed the agenda and event alerts
        case "linkMeta": LinkMeta.fetch(str("url")) { replyHandler($0, nil) }
        case "notify": app.postNotification(title: str("title"), body: str("body"), info: ["mode": "notes"]); replyHandler(true, nil)
        case "openURL":
            if let u = URL(string: str("url")) { NSWorkspace.shared.open(u) }
            replyHandler(true, nil)
        case "reveal":
            NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: str("path"))]); replyHandler(true, nil)
        case "copy": app.copyText(str("text")); replyHandler(true, nil)
        case "saveImage": replyHandler(Store.saveImage(dataURL: str("dataURL")), nil)
        case "deleteAttachment":
            if let f = Store.attachmentFile(for: str("url")) { try? FileManager.default.removeItem(at: f) }
            replyHandler(true, nil)
        case "ocr":
            if let img = Store.image(fromDataURL: str("dataURL")) { OCR.recognize(img) { replyHandler($0, nil) } } else { replyHandler("", nil) }
        case "ocrClipboard":
            if let img = NSPasteboard.general.readObjects(forClasses: [NSImage.self])?.first as? NSImage {
                OCR.recognize(img) { replyHandler($0, nil) }
            } else { replyHandler(nil, nil) }
        case "ocrAttachment":
            if let f = Store.attachmentFile(for: str("url")), let img = NSImage(contentsOf: f) { OCR.recognize(img) { replyHandler($0, nil) } }
            else { replyHandler("", nil) }
        case "exportFile": replyHandler(Store.exportToDownloads(name: str("name"), content: str("content")), nil)
        case "appleNotes": replyHandler(AppleNotes.add(title: str("title"), text: str("text")), nil)
        case "rates": Rates.get { replyHandler($0, nil) }
        case "paste":
            let item = d["item"] as? [String: Any] ?? [:]
            replyHandler(app.pasteItem(item, plain: (d["plain"] as? Bool) ?? false, autoPaste: (d["auto"] as? Bool) ?? true), nil)
        case "axStatus": replyHandler(AXIsProcessTrusted(), nil)
        case "requestAX":
            let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
            replyHandler(AXIsProcessTrustedWithOptions(opts), nil)
        case "setIgnored": Prefs.ignoredApps = d["list"] as? [String] ?? defaultIgnoredApps; replyHandler(true, nil)
        case "calStatus": replyHandler(Cal.status(), nil)
        case "calRequest": Cal.request { replyHandler($0, nil); CalAlerts.soon() }
        case "calCalendars": replyHandler(Cal.status() == "full" ? Cal.calendars() : nil, nil)
        case "calEvents":
            replyHandler(Cal.status() == "full" ? Cal.events(from: d["from"] as? Double ?? 0, to: d["to"] as? Double ?? 0) : [], nil)
        case "calCreate": replyHandler(Cal.create(d["event"] as? [String: Any] ?? [:]), nil)
        case "calDelete": replyHandler(Cal.delete(str("id"), start: d["start"] as? Double ?? 0), nil)
        case "calOpen": Cal.open(str("id"), start: d["start"] as? Double ?? 0); replyHandler(true, nil)
        case "remind": // a to-do reminder at a time (ms); replaces any earlier one for the same id
            app.scheduleReminder(id: str("id"), at: d["at"] as? Double ?? 0, title: str("title"), body: str("body"))
            replyHandler(true, nil)
        case "unremind":
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["todo-" + str("id")])
            replyHandler(true, nil)
        case "auth": // Touch ID or the Mac password, for locked notes
            let ctx = LAContext()
            var err: NSError?
            guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else { replyHandler(true, nil); return }
            ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: str("reason").isEmpty ? "unlock this note" : str("reason")) { ok, _ in
                DispatchQueue.main.async { replyHandler(ok, nil) }
            }
        case "exportPDF":
            PDFExport.run(html: str("html"), name: str("name")) { path in
                if let p = path, (d["open"] as? Bool) == true { NSWorkspace.shared.open(URL(fileURLWithPath: p)) }
                replyHandler(path, nil)
            }
        case "calSettings":
            if let u = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars") { NSWorkspace.shared.open(u) }
            replyHandler(true, nil)
        case "hide": app.hide(); replyHandler(true, nil)
        case "openRef":
            if let u = URL(string: str("url")), ["http", "https"].contains(u.scheme ?? "") { app.openRef(u) }
            replyHandler(true, nil)
        // Files mode
        case "filesStatus":
            let fi = FilesIndex.shared
            var st = fi.status
            st["folders"] = fi.folders
            st["transcribe"] = fi.transcribe
            st["speech"] = ["authorized", "denied", "restricted", "notDetermined"][[SFSpeechRecognizerAuthorizationStatus.authorized, .denied, .restricted, .notDetermined].firstIndex(of: SFSpeechRecognizer.authorizationStatus()) ?? 3]
            replyHandler(st, nil)
        case "filesSearch": FilesIndex.shared.q.async { let r = FilesIndex.shared.search(d); DispatchQueue.main.async { replyHandler(r, nil) } }
        case "filesItem": FilesIndex.shared.q.async { let r = FilesIndex.shared.item(str("id")); DispatchQueue.main.async { replyHandler(r, nil) } }
        case "filesAddFolder":
            app.modalActive = true
            let op = NSOpenPanel()
            op.canChooseDirectories = true; op.canChooseFiles = false; op.allowsMultipleSelection = true
            op.prompt = "Watch"
            op.message = "Choose folders for BeSide to read. Files stay where they are."
            if let p = d["path"] as? String, !p.isEmpty { op.directoryURL = URL(fileURLWithPath: (p as NSString).expandingTildeInPath) }
            NSApp.activate(ignoringOtherApps: true)
            let ok = op.runModal() == .OK
            app.modalActive = false
            app.panel.makeKeyAndOrderFront(nil)
            if ok {
                var f = FilesIndex.shared.folders
                for u in op.urls where !f.contains(u.path) { f.append(u.path) }
                FilesIndex.shared.setFolders(f)
                FilesIndex.shared.start()
            }
            replyHandler(FilesIndex.shared.folders, nil)
        case "filesRemoveFolder":
            FilesIndex.shared.setFolders(FilesIndex.shared.folders.filter { $0 != str("path") }); replyHandler(true, nil)
        case "filesRebuild": FilesIndex.shared.rebuild(); replyHandler(true, nil)
        case "filesTranscribe":
            let on = d["on"] as? Bool ?? false
            if on {
                SFSpeechRecognizer.requestAuthorization { st in
                    DispatchQueue.main.async {
                        FilesIndex.shared.transcribe = st == .authorized
                        if st == .authorized { FilesIndex.shared.rebuild() }
                        replyHandler(st == .authorized, nil)
                    }
                }
            } else { FilesIndex.shared.transcribe = false; replyHandler(false, nil) }
        case "filesAction":
            let id = str("id")
            guard let path = FilesIndex.shared.path(id) else { replyHandler(nil, "missing"); return }
            let url = URL(fileURLWithPath: path)
            switch str("action") {
            case "open": NSWorkspace.shared.open(url); replyHandler(true, nil)
            case "reveal": NSWorkspace.shared.activateFileViewerSelecting([url]); replyHandler(true, nil)
            case "share": app.shareFile(path); replyHandler(true, nil)
            case "trash":
                do { try FileManager.default.trashItem(at: url, resultingItemURL: nil); FilesIndex.shared.forget(id); replyHandler(true, nil) }
                catch { replyHandler(false, nil) }
            case "rename":
                let name = str("name").replacingOccurrences(of: "/", with: "-").trimmingCharacters(in: .whitespacesAndNewlines)
                let dest = url.deletingLastPathComponent().appendingPathComponent(name)
                guard !name.isEmpty, !FileManager.default.fileExists(atPath: dest.path) else { replyHandler(false, nil); return }
                do { try FileManager.default.moveItem(at: url, to: dest); FilesIndex.shared.forget(id); FilesIndex.shared.reread(dest.path); replyHandler(true, nil) }
                catch { replyHandler(false, nil) }
            case "unzip":
                var dest = url.deletingPathExtension()
                var i = 2
                while FileManager.default.fileExists(atPath: dest.path) { dest = url.deletingPathExtension().appendingPathExtension("\(i)"); i += 1 }
                DispatchQueue.global().async {
                    _ = FilesIndex.run("/usr/bin/ditto", ["-x", "-k", path, dest.path], timeout: 300)
                    DispatchQueue.main.async { NSWorkspace.shared.activateFileViewerSelecting([dest]); replyHandler(dest.path, nil) }
                }
            case "remind":
                app.scheduleFileReminder(id: id, at: d["at"] as? Double ?? 0, title: str("title"), body: url.lastPathComponent); replyHandler(true, nil)
            default: replyHandler(nil, "unknown action")
            }
        case "filesDrag":
            let ids = d["ids"] as? [String] ?? []
            app.dragFiles(ids.compactMap { FilesIndex.shared.path($0) }); replyHandler(true, nil)
        case "filesOpenPath": // related / duplicate entries shown by path
            NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: str("path"))]); replyHandler(true, nil)
        // Med References
        case "refsStatus": replyHandler(Refs.status(), nil)
        case "refsImportRenal":
            app.modalActive = true
            let op = NSOpenPanel()
            op.allowedContentTypes = [.pdf]
            op.message = "Choose your copy of The Renal Drug Handbook (PDF). It is read on this Mac only."
            NSApp.activate(ignoringOtherApps: true)
            let ok = op.runModal() == .OK
            app.modalActive = false
            app.panel.makeKeyAndOrderFront(nil)
            guard ok, let u = op.url else { replyHandler(nil, nil); return }
            DispatchQueue.global(qos: .userInitiated).async {
                let r = Refs.importRenal(u)
                DispatchQueue.main.async { replyHandler(r, nil) }
            }
        case "refsImportSanford":
            app.modalActive = true
            let op = NSOpenPanel()
            op.allowedContentTypes = [.pdf]
            op.message = "Choose your copy of the Sanford Guide (PDF). BeSide indexes it on this Mac and opens pages from your file."
            if let p = Refs.meta("sanford")?["file"] as? String, !p.isEmpty { op.directoryURL = URL(fileURLWithPath: p).deletingLastPathComponent() }
            NSApp.activate(ignoringOtherApps: true)
            let ok = op.runModal() == .OK
            app.modalActive = false
            app.panel.makeKeyAndOrderFront(nil)
            guard ok, let u = op.url else { replyHandler(nil, nil); return }
            DispatchQueue.global(qos: .userInitiated).async {
                let r = Refs.importSanford(u)
                DispatchQueue.main.async { replyHandler(r, nil) }
            }
        case "refsOpenSanford":
            let file = Refs.meta("sanford")?["file"] as? String ?? ""
            let ok = !file.isEmpty && app.openPDF(file, page: d["page"] as? Int ?? 0, find: d["find"] as? [String] ?? [], caption: str("caption"))
            replyHandler(ok, nil)
        case "refsDownloadLiverTox":
            Refs.downloadLiverTox { r in replyHandler(r, nil) }
        case "refsLoad": replyHandler(Refs.load(str("name")), nil)
        default: replyHandler(nil, "unknown \(type)")
        }
    }
}

// MARK: - Global hotkeys (Carbon; no Accessibility permission needed)

final class HotKeys {
    static var shared: HotKeys?
    var onPress: ((UInt32) -> Void)?
    private var refs: [UInt32: EventHotKeyRef] = [:]
    private var handlerRef: EventHandlerRef?

    init() {
        HotKeys.shared = self
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, event, _ in
            var hkID = EventHotKeyID()
            GetEventParameter(event, EventParamName(kEventParamDirectObject), EventParamType(typeEventHotKeyID),
                              nil, MemoryLayout<EventHotKeyID>.size, nil, &hkID)
            let id = hkID.id
            DispatchQueue.main.async { HotKeys.shared?.onPress?(id) }
            return noErr
        }, 1, &spec, nil, &handlerRef)
    }

    @discardableResult
    func register(id: UInt32, _ p: HotkeyPreset) -> Bool {
        if let r = refs[id] { UnregisterEventHotKey(r); refs[id] = nil }
        guard p.mods != 0 else { return true }
        var ref: EventHotKeyRef?
        let st = RegisterEventHotKey(p.keyCode, p.mods, EventHotKeyID(signature: OSType(0x53504E4C), id: id),
                                     GetApplicationEventTarget(), 0, &ref)
        if st == noErr, let r = ref { refs[id] = r; return true }
        NSLog("BeSide: hotkey \(p.name) unavailable (\(st))")
        return false
    }
}

// MARK: - Views

final class SlidePanel: NSPanel {
    var onCommandKey: ((String, Bool) -> Bool)?
    var onKeyDown: (() -> Void)?
    /// A 1–9 key with these modifiers; return true to swallow it (mode switching).
    var onModeDigit: ((Int, NSEvent.ModifierFlags) -> Bool)?
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
    override func sendEvent(_ event: NSEvent) {
        if event.type == .keyDown {
            onKeyDown?()
            let mods = event.modifierFlags.intersection([.command, .option, .control, .shift])
            if let n = digitKeys[Int(event.keyCode)], !mods.isEmpty, onModeDigit?(n, mods) == true { return }
        }
        super.sendEvent(event)
    }
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        let flags = event.modifierFlags.intersection(.deviceIndependentFlagsMask)
        let mods = flags.intersection([.command, .option, .control, .shift])
        if let n = digitKeys[Int(event.keyCode)], !mods.isEmpty, onModeDigit?(n, mods) == true { return true }
        if flags.contains(.command), !flags.contains(.control), let ch = event.charactersIgnoringModifiers?.lowercased(),
           onCommandKey?(ch, flags.contains(.shift)) == true {
            return true
        }
        return super.performKeyEquivalent(with: event)
    }
}

/// Hairline border drawn on top of the glass; never intercepts clicks.
final class BorderView: NSView {
    let strength: CGFloat
    init(radius: CGFloat, strength: CGFloat) {
        self.strength = strength
        super.init(frame: .zero)
        wantsLayer = true
        layer?.cornerRadius = radius
        layer?.borderWidth = 1
        updateColors()
    }
    required init?(coder: NSCoder) { fatalError() }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }
    override func viewDidChangeEffectiveAppearance() { updateColors() }
    func updateColors() {
        let dark = effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let c = dark ? NSColor.white.withAlphaComponent(0.20 * strength) : NSColor.black.withAlphaComponent(0.13 * strength)
        layer?.borderColor = c.cgColor
    }
}

final class ResizeHandle: NSView {
    var onDrag: ((CGFloat) -> Void)?
    var onEnd: (() -> Void)?
    private var lastX: CGFloat = 0
    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        trackingAreas.forEach(removeTrackingArea)
        addTrackingArea(NSTrackingArea(rect: bounds, options: [.cursorUpdate, .activeAlways, .inVisibleRect], owner: self, userInfo: nil))
    }
    override func resetCursorRects() { addCursorRect(bounds, cursor: .resizeLeftRight) }
    override func cursorUpdate(with event: NSEvent) { NSCursor.resizeLeftRight.set() }
    override func mouseDown(with event: NSEvent) { lastX = NSEvent.mouseLocation.x }
    override func mouseDragged(with event: NSEvent) {
        let x = NSEvent.mouseLocation.x
        onDrag?(x - lastX); lastX = x
    }
    override func mouseUp(with event: NSEvent) { onEnd?() }
}

/// Segmented tabs: a soft rounded track with a white "pill" behind the selected tab. Horizontal (labels) or vertical (icons).
final class TabBar: NSView {
    let titles: [String]
    let icons: [String]
    let hint: String // modifier symbol shown before each number, "" = no hints
    var selected = 0 { didSet { if oldValue != selected { layoutItems(animated: true) } } }
    var vertical = false { didSet { if oldValue != vertical { needsLayout = true } } }
    var onSelect: ((Int) -> Void)?
    private let track = CALayer()
    private let pill = CALayer()
    private var labels: [NSTextField] = []
    private var images: [NSImageView] = []
    private var hints: [NSTextField] = []

    init(titles: [String], icons: [String], hint: String = "⌘") {
        self.titles = titles
        self.icons = icons
        self.hint = hint
        super.init(frame: .zero)
        wantsLayer = true
        layer?.addSublayer(track)
        layer?.addSublayer(pill)
        pill.shadowColor = NSColor.black.cgColor
        pill.shadowOpacity = 0.16
        pill.shadowRadius = 1.5
        pill.shadowOffset = CGSize(width: 0, height: 0.5)
        for (i, t) in titles.enumerated() {
            let l = NSTextField(labelWithString: t)
            l.font = .systemFont(ofSize: 12, weight: .medium)
            l.alignment = .center
            l.lineBreakMode = .byClipping
            let iv = NSImageView(image: symbol(icons[i], size: 13))
            iv.imageScaling = .scaleProportionallyDown
            let h = NSTextField(labelWithString: hint.isEmpty || i > 8 ? "" : "\(hint)\(i + 1)")
            h.font = .systemFont(ofSize: 9.5, weight: .medium)
            h.alignment = .center
            addSubview(l); addSubview(iv); addSubview(h)
            labels.append(l); images.append(iv); hints.append(h)
        }
    }
    required init?(coder: NSCoder) { fatalError() }
    override var isFlipped: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func layout() { super.layout(); layoutItems(animated: false) }
    override func viewDidChangeEffectiveAppearance() { updateColors() }

    func slot(_ i: Int) -> NSRect {
        let n = CGFloat(max(titles.count, 1)), pad: CGFloat = 3
        if vertical {
            let h = (bounds.height - pad * 2) / n
            return NSRect(x: pad, y: pad + CGFloat(i) * h, width: bounds.width - pad * 2, height: h)
        }
        let w = (bounds.width - pad * 2) / n
        return NSRect(x: pad + CGFloat(i) * w, y: pad, width: w, height: bounds.height - pad * 2)
    }

    func layoutItems(animated: Bool) {
        CATransaction.begin()
        CATransaction.setDisableActions(!animated)
        CATransaction.setAnimationDuration(0.16)
        track.frame = bounds
        track.cornerRadius = 9
        let showText = !vertical && slot(0).width >= 62
        for i in 0..<titles.count {
            let r = slot(i)
            labels[i].isHidden = !showText
            images[i].isHidden = showText
            hints[i].sizeToFit()
            let hw = hints[i].frame.width, hh = hints[i].frame.height
            if showText {
                labels[i].sizeToFit()
                let lw = labels[i].frame.width, h = labels[i].frame.height
                let fits = !hint.isEmpty && lw + hw + 6 <= r.width - 8 // show "⌘1" beside the title only when there is room
                hints[i].isHidden = !fits
                if fits {
                    let x0 = (r.midX - (lw + 4 + hw) / 2).rounded()
                    labels[i].frame = NSRect(x: x0, y: (r.midY - h / 2).rounded(), width: lw, height: h)
                    hints[i].frame = NSRect(x: x0 + lw + 4, y: (r.midY - hh / 2).rounded() + 0.5, width: hw, height: hh)
                } else {
                    labels[i].frame = NSRect(x: r.minX + 2, y: (r.midY - h / 2).rounded(), width: r.width - 4, height: h)
                }
            } else {
                let room = r.height >= 34 && !hint.isEmpty
                hints[i].isHidden = !room
                images[i].frame = NSRect(x: r.midX - 9, y: r.midY - 9 - (room ? 5 : 0), width: 18, height: 18)
                hints[i].frame = NSRect(x: r.minX, y: r.midY + 5, width: r.width, height: hh)
            }
            labels[i].toolTip = hint.isEmpty ? titles[i] : "\(titles[i])  \(hint)\(i + 1)"
            images[i].toolTip = labels[i].toolTip
        }
        pill.frame = slot(selected)
        pill.cornerRadius = 7
        CATransaction.commit()
        updateColors()
    }

    func updateColors() {
        let dark = effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        track.backgroundColor = (dark ? NSColor.white.withAlphaComponent(0.08) : NSColor.black.withAlphaComponent(0.055)).cgColor
        pill.backgroundColor = (dark ? NSColor.white.withAlphaComponent(0.2) : NSColor.white).cgColor
        for i in 0..<titles.count {
            let on = i == selected
            labels[i].textColor = on ? .labelColor : .secondaryLabelColor
            images[i].contentTintColor = on ? .labelColor : .secondaryLabelColor
            hints[i].textColor = on ? .secondaryLabelColor : .tertiaryLabelColor
        }
    }

    override func mouseDown(with event: NSEvent) {
        let p = convert(event.locationInWindow, from: nil)
        for i in 0..<titles.count where slot(i).contains(p) {
            selected = i
            onSelect?(i)
            return
        }
    }
}

/// Toolbar buttons must react to the first click even when the panel is not the key window.
final class FirstMouseButton: NSButton {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

func roundedMask(radius r: CGFloat) -> NSImage {
    let edge = 2 * r + 1
    let img = NSImage(size: NSSize(width: edge, height: edge), flipped: false) { rect in
        NSColor.black.set()
        NSBezierPath(roundedRect: rect, xRadius: r, yRadius: r).fill()
        return true
    }
    img.capInsets = NSEdgeInsets(top: r, left: r, bottom: r, right: r)
    img.resizingMode = .stretch
    return img
}

func symbol(_ name: String, size: CGFloat = 13) -> NSImage {
    let img = NSImage(systemSymbolName: name, accessibilityDescription: nil) ?? NSImage()
    return img.withSymbolConfiguration(.init(pointSize: size, weight: .medium)) ?? img
}

// MARK: - Settings popover

final class SettingsVC: NSViewController {
    weak var app: AppDelegate?
    let widthValue = NSTextField(labelWithString: "")
    let heightValue = NSTextField(labelWithString: "")

    init(app: AppDelegate) { self.app = app; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { fatalError() }

    override func loadView() {
        func label(_ s: String) -> NSTextField {
            let t = NSTextField(labelWithString: s); t.textColor = .secondaryLabelColor; t.alignment = .right; return t
        }
        let side = NSSegmentedControl(labels: ["Left", "Right"], trackingMode: .selectOne, target: self, action: #selector(side(_:)))
        side.selectedSegment = Prefs.edge == .left ? 0 : 1
        let w = NSSlider(value: Double(Prefs.width), minValue: 320, maxValue: 1000, target: self, action: #selector(width(_:)))
        let h = NSSlider(value: Double(Prefs.heightFraction * 100), minValue: 40, maxValue: 100, target: self, action: #selector(height(_:)))
        for s in [w, h] { s.isContinuous = true; s.widthAnchor.constraint(equalToConstant: 150).isActive = true }
        for l in [widthValue, heightValue] {
            l.font = .monospacedDigitSystemFont(ofSize: 11, weight: .regular)
            l.textColor = .secondaryLabelColor
            l.widthAnchor.constraint(equalToConstant: 46).isActive = true
        }
        let v = NSSegmentedControl(labels: ["Top", "Center", "Bottom"], trackingMode: .selectOne, target: self, action: #selector(valign(_:)))
        v.selectedSegment = Prefs.vAlign
        let a = NSSegmentedControl(labels: ["Instant", "Fast", "Smooth"], trackingMode: .selectOne, target: self, action: #selector(anim(_:)))
        a.selectedSegment = Prefs.animation
        let hover = NSButton(checkboxWithTitle: "Open on screen-edge hover", target: self, action: #selector(hover(_:)))
        hover.state = Prefs.hoverEnabled ? .on : .off
        let bar = NSSegmentedControl(labels: ["Top", "Side"], trackingMode: .selectOne, target: self, action: #selector(barPos(_:)))
        bar.selectedSegment = Prefs.barSide ? 1 : 0
        let barHover = NSButton(checkboxWithTitle: "Show bar only on hover", target: self, action: #selector(barHover(_:)))
        barHover.state = Prefs.barHover ? .on : .off
        let borderless = NSButton(checkboxWithTitle: "Borderless (no glass frame)", target: self, action: #selector(borderless(_:)))
        borderless.state = Prefs.borderless ? .on : .off
        // Notifications
        let tgOn = NSButton(checkboxWithTitle: "Telegram messages", target: self, action: #selector(tgNotify(_:)))
        tgOn.state = Prefs.tgNotify ? .on : .off
        tgText.title = "Show message text"
        tgText.setButtonType(.switch)
        tgText.target = self; tgText.action = #selector(tgPreview(_:))
        tgText.state = Prefs.tgPreview ? .on : .off
        tgText.isEnabled = Prefs.tgNotify
        tgText.toolTip = "Off: banners say only “New message”, so chat names and patient details don't show on screen."
        let evPop = popup(CalAlerts.evOptions.map(\.0), selected: CalAlerts.evOptions.firstIndex { $0.1 == Prefs.evAlert } ?? 0, #selector(evAlert(_:)))
        evPop.toolTip = "An alert before each timed event in the calendars shown in BeSide (separate from Calendar.app's own alerts)."
        let agPop = popup(CalAlerts.agendaOptions.map(\.0), selected: CalAlerts.agendaOptions.firstIndex { $0.1 == Prefs.agendaAt } ?? 0, #selector(agenda(_:)))
        agPop.toolTip = "A morning summary of the day's events, to-dos and deadlines."
        let tgBox = NSStackView(views: [tgOn, tgText]); tgBox.orientation = .vertical; tgBox.alignment = .leading; tgBox.spacing = 4
        updateLabels()

        // Which modes appear in the tab bar (at least one stays on).
        let on = Prefs.enabledModes
        let boxes: [NSButton] = PanelMode.allCases.enumerated().map { i, m in
            let b = NSButton(checkboxWithTitle: modeLongTitles[m]!, target: self, action: #selector(toggleMode(_:)))
            b.tag = i
            b.state = on.contains(m) ? .on : .off
            b.widthAnchor.constraint(equalToConstant: 132).isActive = true
            return b
        }
        // two per row; an odd count leaves the last cell empty
        let modes = NSGridView(views: stride(from: 0, to: boxes.count, by: 2).map { [boxes[$0], $0 + 1 < boxes.count ? boxes[$0 + 1] : NSGridCell.emptyContentView] })
        modes.rowSpacing = 5
        modes.columnSpacing = 6
        let mk = NSPopUpButton(frame: .zero, pullsDown: false)
        mk.addItems(withTitles: modeKeys.map(\.title))
        mk.selectItem(at: modeKeys.firstIndex { $0.id == Prefs.modeKey.id } ?? 0)
        mk.target = self
        mk.action = #selector(modeKey(_:))
        mk.controlSize = .small
        mk.toolTip = "Hold this with a number key to switch modes. Clipboard quick paste and Notes slots use ⌥ 1–9, or ⌘ 1–9 when modes use ⌥."

        let grid = NSGridView(views: [
            [label("Modes"), modes],
            [label("Switch with"), mk],
            [label("Side"), side],
            [label("Width"), NSStackView(views: [w, widthValue])],
            [label("Height"), NSStackView(views: [h, heightValue])],
            [label("Position"), v],
            [label("Animation"), a],
            [NSGridCell.emptyContentView, hover],
            [label("Tab bar"), bar],
            [NSGridCell.emptyContentView, barHover],
            [NSGridCell.emptyContentView, borderless],
            [label("Notify"), tgBox],
            [label("Events"), evPop],
            [label("Day agenda"), agPop],
        ])
        grid.rowSpacing = 10
        grid.columnSpacing = 10
        grid.column(at: 0).xPlacement = .trailing
        grid.column(at: 0).width = 74
        for r in 0..<grid.numberOfRows { grid.row(at: r).yPlacement = .center }
        grid.row(at: 0).yPlacement = .top
        grid.row(at: 2).bottomPadding = 6
        grid.row(at: 10).bottomPadding = 6
        grid.row(at: 11).yPlacement = .top

        let title = NSTextField(labelWithString: "Panel")
        title.font = .boldSystemFont(ofSize: 13)
        let tip = NSTextField(wrappingLabelWithString: "Tip: drag the panel's inner edge to resize. Typing in the panel keeps it open.")
        tip.font = .systemFont(ofSize: 11); tip.textColor = .tertiaryLabelColor
        tip.preferredMaxLayoutWidth = 290
        let stack = NSStackView(views: [title, grid, tip])
        stack.orientation = .vertical
        stack.alignment = .leading
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        // Pin the content with real margins and size the popover to fit it, so nothing spills past the edge.
        let container = NSView()
        container.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 18),
            stack.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -18),
            stack.topAnchor.constraint(equalTo: container.topAnchor, constant: 14),
            stack.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -16),
        ])
        view = container
        container.layoutSubtreeIfNeeded()
        preferredContentSize = container.fittingSize
    }

    func updateLabels() {
        widthValue.stringValue = "\(Int(Prefs.width)) pt"
        heightValue.stringValue = "\(Int((Prefs.heightFraction * 100).rounded()))%"
    }
    @objc func side(_ s: NSSegmentedControl) { Prefs.edge = s.selectedSegment == 0 ? .left : .right; app?.edgeChanged() }
    @objc func width(_ s: NSSlider) { Prefs.width = CGFloat(s.doubleValue.rounded()); updateLabels(); app?.applyLayoutPrefs() }
    @objc func height(_ s: NSSlider) { Prefs.heightFraction = CGFloat(s.doubleValue / 100); updateLabels(); app?.applyLayoutPrefs() }
    @objc func valign(_ s: NSSegmentedControl) { Prefs.vAlign = s.selectedSegment; app?.applyLayoutPrefs() }
    @objc func anim(_ s: NSSegmentedControl) { Prefs.animation = s.selectedSegment }
    @objc func hover(_ b: NSButton) { Prefs.hoverEnabled = b.state == .on; app?.rebuildMenu() }
    @objc func barPos(_ s: NSSegmentedControl) { Prefs.barSide = s.selectedSegment == 1; app?.applyChrome() }
    @objc func barHover(_ b: NSButton) { Prefs.barHover = b.state == .on; app?.applyChrome() }
    @objc func borderless(_ b: NSButton) { Prefs.borderless = b.state == .on; app?.applyChrome() }
    let tgText = NSButton(checkboxWithTitle: "", target: nil, action: nil)
    func popup(_ titles: [String], selected: Int, _ action: Selector) -> NSPopUpButton {
        let p = NSPopUpButton(frame: .zero, pullsDown: false)
        p.addItems(withTitles: titles); p.selectItem(at: selected)
        p.target = self; p.action = action; p.controlSize = .small
        return p
    }
    @objc func tgNotify(_ b: NSButton) { Prefs.tgNotify = b.state == .on; tgText.isEnabled = Prefs.tgNotify }
    @objc func tgPreview(_ b: NSButton) { Prefs.tgPreview = b.state == .on }
    @objc func evAlert(_ p: NSPopUpButton) { Prefs.evAlert = CalAlerts.evOptions[max(0, p.indexOfSelectedItem)].1; CalAlerts.soon() }
    @objc func agenda(_ p: NSPopUpButton) { Prefs.agendaAt = CalAlerts.agendaOptions[max(0, p.indexOfSelectedItem)].1; CalAlerts.soon() }
    @objc func toggleMode(_ b: NSButton) {
        let m = PanelMode.allCases[b.tag]
        if app?.setMode(m, enabled: b.state == .on) != true { b.state = .on; NSSound.beep() } // the last mode can't be turned off
    }
    @objc func modeKey(_ p: NSPopUpButton) {
        let i = p.indexOfSelectedItem
        if modeKeys.indices.contains(i) { app?.setModeKey(modeKeys[i]) }
    }
}

// MARK: - App

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler,
                         WKDownloadDelegate, UNUserNotificationCenterDelegate, NSPopoverDelegate {
    var panel: SlidePanel!
    var root: NSView!
    var effect: NSVisualEffectView!
    var toolbar: NSView!
    var tabs: TabBar!
    var barBackdrop: NSVisualEffectView!
    var barTarget: CGFloat = -1
    var pinBtn: NSButton!
    var gearBtn: NSButton!
    var content: NSView!
    var border: BorderView!
    var innerBorder: BorderView!
    var handle: ResizeHandle!
    var webView: WKWebView!      // Telegram
    var localView: WKWebView!    // Notes, Clipboard, Calculators, Calendar
    var refView: WKWebView?      // in-panel viewer for MDCalc / LiverTox / Sanford pages (created when first needed)
    var refOwner: PanelMode?     // the mode whose screen the viewer is covering
    var pdfRef: PDFRefView?      // in-panel PDF page viewer (Sanford Guide pages from the user's own file)
    var pdfOwner: PanelMode?
    let bridge = LocalBridge()
    var statusItem: NSStatusItem!
    let hotKeys = HotKeys()
    var popover: NSPopover?

    var visible = false
    var mode: ShowMode = .hover
    var edgeSince: Date?
    var outsideSince: Date?
    var modalActive = false
    var menuTracking = false
    var popoverOpen = false
    var animGen = 0
    var lastScreen: NSScreen?
    var titleObs: NSKeyValueObservation?
    let gap: CGFloat = 6
    let inset: CGFloat = 7
    let toolbarHeight: CGFloat = 38
    let handleWidth: CGFloat = 6

    // Clipboard capture
    var lastChange = NSPasteboard.general.changeCount
    var pendingClips: [[String: Any]] = []
    var localIsReady = false
    var lastUnread = 0           // Telegram unread count from the page title
    var lastShimAt = Date.distantPast // when Telegram Web last sent a notification

    var activeWebView: WKWebView {
        switch Prefs.mode {
        case .telegram: return webView
        default: return refOwner == Prefs.mode && refView != nil ? refView! : localView
        }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        bridge.app = self
        buildPanel()
        buildStatusItem()
        hotKeys.onPress = { [weak self] id in
            guard let m = hotkeyIDs.first(where: { $0.value == id })?.key else { return }
            self?.hotkeyPressed(m)
        }
        registerHotkeys()
        FilesIndex.shared.onChange = { [weak self] in self?.callLocal("SP.filesChanged", "") }
        if !FilesIndex.shared.folders.isEmpty && Prefs.enabledModes.contains(.files) { FilesIndex.shared.start() }
        NSAppleEventManager.shared().setEventHandler(self, andSelector: #selector(handleURL(_:reply:)),
                                                     forEventClass: AEEventClass(kInternetEventClass), andEventID: AEEventID(kAEGetURL))

        let t = Timer(timeInterval: 1.0 / 40.0, repeats: true) { [weak self] _ in self?.tick() }
        RunLoop.main.add(t, forMode: .common)
        let c = Timer(timeInterval: 0.4, repeats: true) { [weak self] _ in self?.pollPasteboard() }
        RunLoop.main.add(c, forMode: .common)

        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(panelResignedKey), name: NSWindow.didResignKeyNotification, object: panel)
        nc.addObserver(self, selector: #selector(panelResized), name: NSWindow.didResizeNotification, object: panel)
        nc.addObserver(self, selector: #selector(screensChanged), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        nc.addObserver(forName: NSMenu.didBeginTrackingNotification, object: nil, queue: .main) { [weak self] _ in self?.menuTracking = true }
        nc.addObserver(forName: NSMenu.didEndTrackingNotification, object: nil, queue: .main) { [weak self] _ in self?.menuTracking = false }
        nc.addObserver(forName: .EKEventStoreChanged, object: Cal.store, queue: .main) { [weak self] _ in
            self?.callLocal("SP.calChanged", "")
            CalAlerts.soon()
        }

        let un = UNUserNotificationCenter.current()
        un.delegate = self
        un.requestAuthorization(options: [.alert, .sound, .badge]) { ok, err in
            NSLog("BeSide: notification authorization granted=\(ok) error=\(String(describing: err))")
            un.getNotificationSettings { s in
                NSLog("BeSide: notification settings auth=\(s.authorizationStatus.rawValue) alert=\(s.alertSetting.rawValue) style=\(s.alertStyle.rawValue)")
            }
        }
        CalAlerts.start()

        // Developer aid: BESIDE_SNAPSHOT_DIR=/some/dir renders the settings popover and the tab bar to PNGs there, then exits
        // (without saving anything), so the native UI can be checked without screenshotting the screen.
        // Developer aid: BESIDE_IMPORT_RENAL=/path/to/book.pdf runs the Renal Drug Handbook import headless, prints the result, exits.
        if let pdf = ProcessInfo.processInfo.environment["BESIDE_IMPORT_RENAL"] {
            DispatchQueue.global().async { print(Refs.importRenal(URL(fileURLWithPath: pdf))); exit(0) }
            return
        }
        // Developer aid: BESIDE_TEST_NOTIFY=1 posts one test banner through the same path as Telegram messages, prints whether macOS took it, exits.
        if ProcessInfo.processInfo.environment["BESIDE_TEST_NOTIFY"] != nil {
            un.getNotificationSettings { s in
                print("authorization:", s.authorizationStatus.rawValue, "(2 = allowed) | alert style:", s.alertStyle.rawValue, "(0 none, 1 banner, 2 alert)")
                let c = UNMutableNotificationContent(); c.title = "BeSide test"; c.body = "If you can see this, Telegram banners can show too."; c.sound = .default
                c.threadIdentifier = "telegram"
                un.add(UNNotificationRequest(identifier: "test-" + UUID().uuidString, content: c, trigger: nil)) { err in
                    print(err.map { "add failed: \($0)" } ?? "posted")
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                        un.getDeliveredNotifications { ns in print("delivered now:", ns.filter { $0.request.identifier.hasPrefix("test-") }.count); exit(0) }
                    }
                }
            }
            return
        }
        // Developer aid: BESIDE_TEST_ALERTS=1 prints the alerts made from made-up events (no calendar access needed), exits.
        if ProcessInfo.processInfo.environment["BESIDE_TEST_ALERTS"] != nil { CalAlerts.selfTest(); exit(0) }
        // Developer aid: BESIDE_LIST_ALERTS=1 schedules the calendar alerts, prints when they fire (no titles), exits.
        if ProcessInfo.processInfo.environment["BESIDE_LIST_ALERTS"] != nil {
            CalAlerts.reschedule()
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) {
                UNUserNotificationCenter.current().getPendingNotificationRequests { reqs in
                    let f = DateFormatter(); f.dateFormat = "EEE HH:mm"
                    print("calendar access:", Cal.status(), "| alert lead:", Prefs.evAlert, "| agenda:", Prefs.agendaAt)
                    for r in reqs.sorted(by: { $0.identifier < $1.identifier }) {
                        let at = (r.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate().map(f.string) ?? "-"
                        let kind = r.identifier.hasPrefix("ev-") ? "event" : r.identifier.hasPrefix("agenda-") ? "agenda" : "other"
                        print(kind, at, r.content.categoryIdentifier, "body:", r.content.body.replacingOccurrences(of: #" · .*"#, with: " · …", options: .regularExpression))
                    }
                    exit(0)
                }
            }
            return
        }
        // Developer aid: BESIDE_IMPORT_SANFORD=/path/to/guide.pdf builds the Sanford index headless (into BESIDE_REFS_DIR if set), prints the result, exits.
        if let pdf = ProcessInfo.processInfo.environment["BESIDE_IMPORT_SANFORD"] {
            DispatchQueue.global().async { print(Refs.importSanford(URL(fileURLWithPath: pdf))); exit(0) }
            return
        }
        // Developer aid: BESIDE_INDEX_LIVERTOX=/folder/with/nxml indexes an already-extracted LiverTox archive, prints the result, exits.
        if let dir = ProcessInfo.processInfo.environment["BESIDE_INDEX_LIVERTOX"] {
            DispatchQueue.global().async { print(Refs.indexLiverTox(URL(fileURLWithPath: dir))); exit(0) }
            return
        }
        if let dir = ProcessInfo.processInfo.environment["BESIDE_SNAPSHOT_DIR"] {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { self.snapshotUI(to: dir) }
            return
        }

        if !UserDefaults.standard.bool(forKey: "launchedBefore") {
            UserDefaults.standard.set(true, forKey: "launchedBefore")
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { self.show(mode: .sticky) }
        }
    }

    func snapshotUI(to dir: String) {
        func save(_ v: NSView, _ name: String) {
            v.layoutSubtreeIfNeeded()
            guard let rep = v.bitmapImageRepForCachingDisplay(in: v.bounds) else { return }
            v.cacheDisplay(in: v.bounds, to: rep)
            try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: dir).appendingPathComponent(name))
        }
        let vc = SettingsVC(app: self)
        let sv = vc.view
        sv.frame = NSRect(origin: .zero, size: vc.preferredContentSize)
        let w = NSWindow(contentRect: sv.frame, styleMask: [.borderless], backing: .buffered, defer: false)
        w.contentView = sv
        sv.wantsLayer = true
        sv.layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor
        save(sv, "settings.png")
        panel.setFrame(NSRect(x: 0, y: 0, width: Prefs.width, height: 720), display: true)
        layoutContents()
        save(toolbar, "tabbar.png")
        exit(0)
    }

    func applicationWillTerminate(_ notification: Notification) {
        callLocal("SP.flush", "")
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.3)) // let the save messages arrive
    }

    // MARK: Build UI

    func buildPanel() {
        let startFrame = NSRect(x: 0, y: 0, width: Prefs.width, height: 700)
        panel = SlidePanel(contentRect: startFrame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.isFloatingPanel = true
        panel.level = .floating
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        panel.hidesOnDeactivate = false
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = true
        panel.isReleasedWhenClosed = false
        panel.becomesKeyOnlyIfNeeded = false
        panel.isMovable = false
        panel.animationBehavior = .none
        panel.onCommandKey = { [weak self] ch, shift in self?.handleCommandKey(ch, shift: shift) ?? false }
        panel.onKeyDown = { [weak self] in self?.pinBecauseTyping() }
        panel.onModeDigit = { [weak self] n, mods in self?.modeDigit(n, mods) ?? false }

        root = NSView(frame: startFrame)
        root.wantsLayer = true
        panel.contentView = root

        effect = NSVisualEffectView(frame: startFrame)
        effect.material = .hudWindow
        effect.blendingMode = .behindWindow
        effect.state = .active
        effect.maskImage = roundedMask(radius: outerRadius)
        root.addSubview(effect)

        toolbar = NSView()
        root.addSubview(toolbar)
        barBackdrop = NSVisualEffectView()
        barBackdrop.material = .hudWindow
        barBackdrop.blendingMode = .withinWindow
        barBackdrop.state = .active
        barBackdrop.maskImage = roundedMask(radius: 12)
        toolbar.addSubview(barBackdrop)
        tabs = makeTabs()
        toolbar.addSubview(tabs)
        pinBtn = iconButton("pin", #selector(togglePin), tip: "Keep open")
        gearBtn = iconButton("slider.horizontal.3", #selector(openSettings), tip: "Settings: modes, size & side  ⌘,")
        toolbar.addSubview(pinBtn)
        toolbar.addSubview(gearBtn)

        content = NSView()
        content.wantsLayer = true
        content.layer?.cornerRadius = innerRadius
        content.layer?.masksToBounds = true
        root.addSubview(content)
        toolbar.removeFromSuperview()
        root.addSubview(toolbar, positioned: .above, relativeTo: content)

        border = BorderView(radius: outerRadius, strength: 1)
        root.addSubview(border)
        handle = ResizeHandle(frame: .zero)
        handle.onDrag = { [weak self] dx in self?.resizeBy(dx) }
        handle.onEnd = { [weak self] in if let w = self?.panel.frame.width { Prefs.width = w } }
        root.addSubview(handle)
        layoutContents()

        // Telegram
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        cfg.preferences.javaScriptCanOpenWindowsAutomatically = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        if #available(macOS 14.0, *) { cfg.preferences.inactiveSchedulingPolicy = .none }
        cfg.userContentController.addUserScript(
            WKUserScript(source: notificationShim, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController.add(self, name: "notify")
        webView = WKWebView(frame: content.bounds, configuration: cfg)
        webView.autoresizingMask = [.width, .height]
        webView.customUserAgent = safariUA
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.pageZoom = Prefs.zoom(.telegram)
        if #available(macOS 13.3, *) { webView.isInspectable = true }
        content.addSubview(webView)

        // Notes + Clipboard
        let lcfg = WKWebViewConfiguration()
        lcfg.setURLSchemeHandler(SchemeHandler(), forURLScheme: "spn")
        lcfg.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "sp")
        if #available(macOS 14.0, *) { lcfg.preferences.inactiveSchedulingPolicy = .none }
        localView = WKWebView(frame: content.bounds, configuration: lcfg)
        localView.autoresizingMask = [.width, .height]
        localView.setValue(false, forKey: "drawsBackground")
        if #available(macOS 12.0, *) { localView.underPageBackgroundColor = .clear }
        localView.navigationDelegate = self
        localView.uiDelegate = self
        localView.pageZoom = Prefs.zoom(.notes)
        if #available(macOS 13.3, *) { localView.isInspectable = true }
        content.addSubview(localView)

        innerBorder = BorderView(radius: innerRadius, strength: 0.7)
        innerBorder.frame = content.bounds
        innerBorder.autoresizingMask = [.width, .height]
        content.addSubview(innerBorder)

        titleObs = webView.observe(\.title, options: [.new]) { [weak self] wv, _ in
            let t = wv.title ?? ""
            DispatchQueue.main.async { self?.titleChanged(t) }
        }
        webView.load(URLRequest(url: telegramURL))
        localView.load(URLRequest(url: localURL))
        applyMode()
    }

    func makeTabs() -> TabBar {
        let on = Prefs.enabledModes
        let t = TabBar(titles: on.map { modeTitles[$0]! }, icons: on.map { modeIcons[$0]! }, hint: Prefs.modeKey.symbol)
        t.onSelect = { [weak self] i in
            let on = Prefs.enabledModes
            if on.indices.contains(i) { self?.setPanelMode(on[i]) }
        }
        t.selected = on.firstIndex(of: Prefs.mode) ?? 0
        return t
    }

    func rebuildTabs() {
        tabs.removeFromSuperview()
        tabs = makeTabs()
        toolbar.addSubview(tabs)
        layoutContents()
    }

    /// The reference viewer: real web pages (MDCalc, LiverTox, Sanford Guide) shown over a local mode, with a bar to go back.
    @discardableResult
    func ensureRefView() -> WKWebView {
        if let v = refView { return v }
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        cfg.preferences.javaScriptCanOpenWindowsAutomatically = true
        let ucc = WKUserContentController()
        ucc.add(self, name: "ref")
        let bar = """
        (function(){if(window.top!==window||document.getElementById('__bsbar'))return;
        var b=document.createElement('div');b.id='__bsbar';
        b.style.cssText='position:fixed;left:8px;bottom:10px;z-index:2147483647;display:flex;gap:6px;font:600 12px -apple-system,system-ui;';
        function mk(t,a){var x=document.createElement('button');x.textContent=t;x.style.cssText='border:0;border-radius:99px;padding:7px 12px;background:rgba(20,24,34,.88);color:#fff;font:inherit;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:default';x.onclick=function(e){e.preventDefault();window.webkit.messageHandlers.ref.postMessage(a)};return x}
        b.appendChild(mk('‹ BeSide','back'));b.appendChild(mk('Open in browser','browser'));
        (document.body||document.documentElement).appendChild(b);})();
        """
        ucc.addUserScript(WKUserScript(source: bar, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        cfg.userContentController = ucc
        let v = WKWebView(frame: content.bounds, configuration: cfg)
        v.autoresizingMask = [.width, .height]
        v.customUserAgent = safariUA
        v.navigationDelegate = self
        v.uiDelegate = self
        v.isHidden = true
        if #available(macOS 13.3, *) { v.isInspectable = true }
        content.addSubview(v, positioned: .below, relativeTo: innerBorder)
        refView = v
        return v
    }

    func openRef(_ u: URL) {
        pdfOwner = nil
        let v = ensureRefView()
        v.frame = localView.frame
        if v.url != u { v.load(URLRequest(url: u)) }
        refOwner = Prefs.mode.isLocal ? Prefs.mode : .calc
        if Prefs.mode != refOwner { Prefs.mode = refOwner! }
        applyMode()
    }

    func closeRef() {
        refOwner = nil
        applyMode()
    }

    /// Shows a page of a PDF on this Mac over the current mode, with the search words highlighted.
    func openPDF(_ path: String, page: Int, find: [String], caption: String) -> Bool {
        let v: PDFRefView
        if let x = pdfRef { v = x } else {
            v = PDFRefView(frame: localView.frame)
            v.autoresizingMask = [.width, .height]
            v.isHidden = true
            v.onBack = { [weak self] in self?.closePDF() }
            content.addSubview(v, positioned: .below, relativeTo: innerBorder)
            pdfRef = v
        }
        guard v.load(path) else { return false }
        refOwner = nil
        pdfOwner = Prefs.mode.isLocal ? Prefs.mode : .refs
        if Prefs.mode != pdfOwner { Prefs.mode = pdfOwner! }
        applyMode()
        v.show(page: page, find: find, caption: caption)
        panel.makeFirstResponder(v.pdf)
        return true
    }
    func closePDF() {
        pdfOwner = nil
        applyMode()
    }

    // beside://calc/<id> · beside://mdcalc/<id> · beside://refs?q=… · beside://files?q=… · beside://todo/add?title=… · beside://mode/<name>
    @objc func handleURL(_ event: NSAppleEventDescriptor, reply: NSAppleEventDescriptor) {
        guard let s = event.paramDescriptor(forKeyword: keyDirectObject)?.stringValue, let u = URL(string: s), u.scheme == "beside" else { return }
        let host = u.host ?? "", arg = u.pathComponents.dropFirst().first ?? ""
        let q = URLComponents(url: u, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "q" })?.value ?? ""
        var target: PanelMode? = nil, js: (String, String)? = nil
        switch host {
        case "calc": target = .calc; js = ("SP.openCalc", jsonString(arg))
        case "mdcalc": target = .calc; js = ("SP.openMDCalc", jsonString(arg))
        case "refs": target = .refs; js = ("SP.refsSearch", jsonString(q.isEmpty ? arg : q))
        case "files": target = .files; js = ("SP.filesSearch", jsonString(q))
        case "todo": target = .calendar; js = ("SP.calAdd", jsonString(u.query ?? "")) // beside://todo/add?title=…&when=…
        case "mode": target = PanelMode(rawValue: arg)
        default: return
        }
        guard let m = target else { return }
        if !Prefs.enabledModes.contains(m) { setMode(m, enabled: true) }
        refOwner = nil
        pdfOwner = nil
        setPanelMode(m)
        show(mode: .sticky)
        if let (fn, a) = js {
            // the web app may still be loading after launch
            func go(_ tries: Int) {
                if localIsReady { callLocal(fn, a) } else if tries > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { go(tries - 1) } }
            }
            go(30)
        }
    }

    // Files mode: drag tiles out as the real files.
    func dragFiles(_ paths: [String]) {
        guard let ev = NSApp.currentEvent, [.leftMouseDragged, .leftMouseDown].contains(ev.type) else { return }
        let p = localView.convert(ev.locationInWindow, from: nil)
        let items: [NSDraggingItem] = paths.prefix(50).enumerated().map { i, path in
            let it = NSDraggingItem(pasteboardWriter: URL(fileURLWithPath: path) as NSURL)
            let icon = NSWorkspace.shared.icon(forFile: path)
            icon.size = NSSize(width: 48, height: 48)
            it.setDraggingFrame(NSRect(x: p.x - 24 + CGFloat(i * 4), y: p.y - 24 - CGFloat(i * 4), width: 48, height: 48), contents: icon)
            return it
        }
        guard !items.isEmpty else { return }
        modalActive = true
        localView.beginDraggingSession(with: items, event: ev, source: self)
    }

    func shareFile(_ path: String) {
        let picker = NSSharingServicePicker(items: [URL(fileURLWithPath: path)])
        let p = localView.convert(panel.mouseLocationOutsideOfEventStream, from: nil)
        picker.show(relativeTo: NSRect(x: p.x, y: p.y, width: 1, height: 1), of: localView, preferredEdge: .minY)
    }

    func registerHotkeys() {
        let on = Prefs.enabledModes
        for m in PanelMode.allCases {
            hotKeys.register(id: hotkeyIDs[m]!, on.contains(m) ? hotkeyPresets[m]![Prefs.hotkeyIndex(m)] : hk("Off", 0, 0))
        }
    }

    /// Turns a mode on or off. Returns false when asked to turn off the last mode that's on.
    @discardableResult
    func setMode(_ m: PanelMode, enabled: Bool) -> Bool {
        var on = Prefs.enabledModes
        if enabled {
            if !on.contains(m) { on.append(m) }
        } else {
            guard on.count > 1 || !on.contains(m) else { return false }
            on.removeAll { $0 == m }
        }
        Prefs.enabledModes = PanelMode.allCases.filter { on.contains($0) }
        Prefs.mode = Prefs.mode // store the fallback if the current mode was just turned off
        if m == .files { if enabled && !FilesIndex.shared.folders.isEmpty { FilesIndex.shared.start() } }
        registerHotkeys()
        rebuildTabs()
        rebuildMenu()
        applyMode()
        return true
    }

    /// The chosen modifier + 1–9 switches to the nth mode that's on. Returns false when the keys aren't ours.
    func modeDigit(_ n: Int, _ mods: NSEvent.ModifierFlags) -> Bool {
        let mk = Prefs.modeKey
        guard mk.id != "off", mods == mk.flags else { return false }
        let on = Prefs.enabledModes
        if on.indices.contains(n - 1) { setPanelMode(on[n - 1]) }
        return true
    }

    func setModeKey(_ k: ModeKey) {
        Prefs.modeKey = k
        rebuildTabs()
        callLocal("SP.setKeys", jsonString(k.id))
    }


    func iconButton(_ name: String, _ action: Selector, tip: String) -> NSButton {
        let b = FirstMouseButton(image: symbol(name), target: self, action: action)
        b.isBordered = false
        b.imageScaling = .scaleProportionallyDown
        b.contentTintColor = .secondaryLabelColor
        b.toolTip = tip
        return b
    }

    func layoutContents() {
        let b = root.bounds
        let borderless = Prefs.borderless, side = Prefs.barSide, hover = Prefs.barHover
        let i: CGFloat = borderless ? 0 : inset
        let railW: CGFloat = 46
        let railLeft = Prefs.edge == .right // the side bar sits on the inner (screen-centre) side
        effect.frame = b
        border.frame = b
        border.isHidden = borderless
        innerBorder?.isHidden = borderless
        content.layer?.cornerRadius = borderless ? outerRadius : innerRadius

        var c = NSRect(x: i, y: i, width: b.width - 2 * i, height: b.height - 2 * i)
        var bar: NSRect
        if side {
            bar = railLeft ? NSRect(x: 0, y: 0, width: railW, height: b.height) : NSRect(x: b.width - railW, y: 0, width: railW, height: b.height)
            if !hover { if railLeft { c.origin.x = railW; c.size.width = b.width - railW - i } else { c.size.width = b.width - railW - i } }
            if hover { bar = bar.insetBy(dx: 4, dy: 8) }
        } else {
            bar = NSRect(x: 0, y: b.height - toolbarHeight, width: b.width, height: toolbarHeight)
            if !hover { c.size.height = b.height - toolbarHeight - i }
            if hover { bar = NSRect(x: 8, y: b.height - toolbarHeight - 6, width: b.width - 16, height: toolbarHeight) }
        }
        content.frame = NSRect(x: c.minX, y: c.minY, width: max(0, c.width), height: max(0, c.height))
        toolbar.frame = bar
        barBackdrop.isHidden = !hover
        barBackdrop.frame = toolbar.bounds
        if !hover { toolbar.isHidden = false; toolbar.alphaValue = 1; barTarget = -1 }

        let tb = toolbar.bounds
        tabs.vertical = side
        if side {
            let tabH = CGFloat(Prefs.enabledModes.count) * 38 + 6
            tabs.frame = NSRect(x: 6, y: tb.height - 10 - tabH, width: tb.width - 12, height: tabH)
            gearBtn.frame = NSRect(x: (tb.width - 26) / 2, y: 10, width: 26, height: 26)
            pinBtn.frame = NSRect(x: (tb.width - 26) / 2, y: 40, width: 26, height: 26)
        } else {
            gearBtn.frame = NSRect(x: tb.width - 10 - 26, y: (tb.height - 26) / 2, width: 26, height: 26)
            pinBtn.frame = NSRect(x: gearBtn.frame.minX - 2 - 26, y: (tb.height - 26) / 2, width: 26, height: 26)
            tabs.frame = NSRect(x: 10, y: ((tb.height - 28) / 2).rounded(), width: max(0, pinBtn.frame.minX - 8 - 10), height: 28)
        }
        handle.frame = Prefs.edge == .right
            ? NSRect(x: 0, y: 0, width: handleWidth, height: b.height)
            : NSRect(x: b.width - handleWidth, y: 0, width: handleWidth, height: b.height)
        handle.window?.invalidateCursorRects(for: handle)
    }

    @objc func panelResized() { layoutContents() }

    func buildStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let b = statusItem.button {
            let img = NSImage(systemSymbolName: "rectangle.righthalf.inset.filled", accessibilityDescription: "BeSide")
            img?.isTemplate = true
            b.image = img
            b.imagePosition = .imageLeading
        }
        rebuildMenu()
    }

    func item(_ title: String, _ sel: Selector?) -> NSMenuItem {
        let i = NSMenuItem(title: title, action: sel, keyEquivalent: "")
        i.target = self
        return i
    }

    func rebuildMenu() {
        let m = NSMenu()
        let on = Prefs.enabledModes
        for (idx, mode) in PanelMode.allCases.enumerated() where on.contains(mode) {
            let p = hotkeyPresets[mode]![Prefs.hotkeyIndex(mode)]
            let i = item("Show \(modeLongTitles[mode]!)" + (p.mods != 0 ? "   \(p.name)" : ""), #selector(menuShowMode(_:)))
            i.tag = idx
            m.addItem(i)
        }
        m.addItem(.separator())
        m.addItem(item("Settings…", #selector(menuSettings)))
        let modesMenu = NSMenu()
        for (idx, mode) in PanelMode.allCases.enumerated() {
            let i = item(modeLongTitles[mode]!, #selector(toggleModeMenu(_:)))
            i.tag = idx
            i.state = on.contains(mode) ? .on : .off
            modesMenu.addItem(i)
        }
        let modesItem = item("Modes", nil); modesItem.submenu = modesMenu; m.addItem(modesItem)
        let hover = item("Open when pointer hits the screen edge", #selector(toggleHover))
        hover.state = Prefs.hoverEnabled ? .on : .off
        m.addItem(hover)
        let edgeMenu = NSMenu()
        for (title, e) in [("Left edge", Edge.left), ("Right edge", Edge.right)] {
            let i = item(title, #selector(setEdge(_:)))
            i.representedObject = e.rawValue
            i.state = Prefs.edge == e ? .on : .off
            edgeMenu.addItem(i)
        }
        let edgeItem = item("Side", nil); edgeItem.submenu = edgeMenu; m.addItem(edgeItem)

        let hkMenu = NSMenu()
        for (mi, mode) in PanelMode.allCases.enumerated() where on.contains(mode) {
            if hkMenu.numberOfItems > 0 { hkMenu.addItem(.separator()) }
            let header = NSMenuItem(title: modeLongTitles[mode]!, action: nil, keyEquivalent: "")
            header.isEnabled = false
            hkMenu.addItem(header)
            for (idx, p) in hotkeyPresets[mode]!.enumerated() {
                let i = item(p.name, #selector(setHotkey(_:)))
                i.tag = mi * 100 + idx
                i.state = Prefs.hotkeyIndex(mode) == idx ? .on : .off
                hkMenu.addItem(i)
            }
        }
        let hkItem = item("Hotkeys", nil); hkItem.submenu = hkMenu; m.addItem(hkItem)

        m.addItem(.separator())
        if on.contains(.telegram) { m.addItem(item("Reload Telegram", #selector(reloadTelegram))) }
        m.addItem(item("Show data folder", #selector(showDataFolder)))
        if #available(macOS 13.0, *) {
            let login = item("Open at login", #selector(toggleLogin))
            login.state = SMAppService.mainApp.status == .enabled ? .on : .off
            m.addItem(login)
        }
        m.addItem(.separator())
        m.addItem(NSMenuItem(title: "Quit BeSide", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        statusItem.menu = m
    }

    // MARK: Modes

    func applyMode() {
        let m = Prefs.mode
        webView.isHidden = m != .telegram
        let ref = refOwner == m && refView != nil
        refView?.isHidden = !ref
        if ref { refView?.frame = localView.frame }
        let pdfOn = pdfOwner == m && pdfRef != nil
        pdfRef?.isHidden = !pdfOn
        if pdfOn { pdfRef?.frame = localView.frame }
        localView.isHidden = !m.isLocal || ref || pdfOn
        tabs.selected = Prefs.enabledModes.firstIndex(of: m) ?? 0
        content.layer?.backgroundColor = m.isLocal ? NSColor.clear.cgColor : NSColor.windowBackgroundColor.cgColor
        if m.isLocal { callLocal("SP.setMode", jsonString(m.rawValue)) }
        if visible { focusActive() }
    }

    func setPanelMode(_ m: PanelMode) {
        guard Prefs.mode != m else { return }
        Prefs.mode = m
        applyMode()
    }

    func focusActive() {
        if pdfOwner == Prefs.mode, let v = pdfRef { panel.makeFirstResponder(v.pdf); return }
        panel.makeFirstResponder(activeWebView)
        if Prefs.mode.isLocal { callLocal("SP.onShow", "") }
    }


    func hotkeyPressed(_ m: PanelMode) {
        if visible && mode == .sticky && Prefs.mode == m { hide(); return }
        setPanelMode(m)
        show(mode: .sticky)
    }

    func callLocal(_ fn: String, _ argJSON: String) {
        localView?.evaluateJavaScript("window.SP && \(fn)(\(argJSON))", completionHandler: nil)
    }

    func jsonString(_ v: Any) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: [v]), var s = String(data: d, encoding: .utf8) else { return "null" }
        s.removeFirst(); s.removeLast()
        return s
    }

    /// Called by the web app once it has booted; hands over its mode and any clips captured before it was ready.
    func localReady() -> [String: Any] {
        localIsReady = true
        let clips = pendingClips
        pendingClips = []
        return ["mode": Prefs.mode.isLocal ? Prefs.mode.rawValue : "notes", "clips": clips, "modeKey": Prefs.modeKey.id,
                "ax": AXIsProcessTrusted(), "ignored": Prefs.ignoredApps]
    }

    // MARK: Geometry

    func screenUnderMouse() -> NSScreen {
        let p = NSEvent.mouseLocation
        return NSScreen.screens.first { NSMouseInRect(p, $0.frame, false) } ?? NSScreen.main ?? NSScreen.screens[0]
    }

    func shownFrame(on s: NSScreen) -> NSRect {
        let vf = s.visibleFrame
        let w = min(max(Prefs.width, 320), vf.width * 0.9)
        let h = ((vf.height - gap * 2) * Prefs.heightFraction).rounded()
        let x = Prefs.edge == .right ? vf.maxX - w - gap : vf.minX + gap
        let y: CGFloat
        switch Prefs.vAlign {
        case 0: y = vf.maxY - gap - h
        case 2: y = vf.minY + gap
        default: y = (vf.midY - h / 2).rounded()
        }
        return NSRect(x: x, y: y, width: w, height: h)
    }

    func hiddenFrame(from f: NSRect) -> NSRect { f.offsetBy(dx: Prefs.edge == .right ? 24 : -24, dy: 0) }

    /// Area the pointer may wander in without a hover-opened panel closing: the panel plus the strip to the screen edge.
    func keepRect() -> NSRect {
        var r = panel.frame.insetBy(dx: -14, dy: -14)
        if let s = lastScreen {
            if Prefs.edge == .right {
                r.size.width = max(r.width, s.frame.maxX - r.minX)
            } else {
                let minX = s.frame.minX
                r.size.width += max(0, r.minX - minX)
                r.origin.x = min(r.origin.x, minX)
            }
        }
        return r
    }

    func applyLayoutPrefs() {
        guard visible, let s = lastScreen else { return }
        panel.setFrame(shownFrame(on: s), display: true)
        layoutContents()
        panel.invalidateShadow()
    }

    func edgeChanged() {
        applyLayoutPrefs()
        layoutContents()
        rebuildMenu()
    }

    /// Re-applies bar position, hover-only bar and borderless settings.
    func applyChrome() {
        barTarget = -1
        toolbar.isHidden = false
        toolbar.alphaValue = 1
        layoutContents()
        panel.invalidateShadow()
    }

    /// In "bar on hover" mode, fades the bar in when the pointer is near it.
    func updateBarReveal(_ screenPoint: NSPoint) {
        guard Prefs.barHover else { return }
        let local = root.convert(panel.convertPoint(fromScreen: screenPoint), from: nil)
        let want: CGFloat = (popoverOpen || toolbar.frame.insetBy(dx: -12, dy: -12).contains(local)) ? 1 : 0
        guard want != barTarget else { return }
        barTarget = want
        if want == 1 { toolbar.isHidden = false }
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = 0.12
            self.toolbar.animator().alphaValue = want
        }, completionHandler: { [weak self] in
            if let s = self, s.barTarget == 0 { s.toolbar.isHidden = true }
        })
    }

    // MARK: Show / hide

    var showDuration: Double { [0, 0.09, 0.18][min(max(Prefs.animation, 0), 2)] }
    var hideDuration: Double { [0, 0.07, 0.14][min(max(Prefs.animation, 0), 2)] }

    func show(mode m: ShowMode) {
        mode = Prefs.pinned ? .sticky : m
        outsideSince = nil
        updatePinButton()
        if NSApp.isHidden { NSApp.unhideWithoutActivation() }
        if visible {
            panel.makeKeyAndOrderFront(nil)
            focusActive()
            return
        }
        visible = true
        animGen += 1
        let s = screenUnderMouse()
        lastScreen = s
        let target = shownFrame(on: s)
        layoutContents()
        if showDuration == 0 {
            panel.setFrame(target, display: true)
            panel.alphaValue = 1
            panel.makeKeyAndOrderFront(nil)
            focusActive()
            panel.invalidateShadow()
            return
        }
        panel.setFrame(hiddenFrame(from: target), display: false)
        panel.alphaValue = 0
        panel.makeKeyAndOrderFront(nil)
        focusActive()
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = self.showDuration
            ctx.timingFunction = CAMediaTimingFunction(name: .easeOut)
            self.panel.animator().setFrame(target, display: true)
            self.panel.animator().alphaValue = 1
        }, completionHandler: { [weak self] in self?.panel.invalidateShadow() })
    }

    func hide(animated: Bool = true) {
        guard visible else { return }
        visible = false
        callLocal("SP.flush", "") // write notes/clips/calc state now instead of after the debounce
        animGen += 1
        let gen = animGen
        popover?.close()
        let finish = { [weak self] in
            guard let self = self, self.animGen == gen, !self.visible else { return }
            self.panel.orderOut(nil)
            // If we had to activate (file picker, alert), hand focus back to the previous app.
            if NSApp.isActive { NSApp.hide(nil) }
        }
        if !animated || hideDuration == 0 { finish(); return }
        let target = hiddenFrame(from: panel.frame)
        NSAnimationContext.runAnimationGroup({ ctx in
            ctx.duration = self.hideDuration
            ctx.timingFunction = CAMediaTimingFunction(name: .easeIn)
            self.panel.animator().setFrame(target, display: true)
            self.panel.animator().alphaValue = 0
        }, completionHandler: finish)
    }

    /// Brings a pinned panel back after a paste without taking keyboard focus from the app you pasted into.
    func reshowPassive() {
        guard !visible, let s = lastScreen else { return }
        visible = true
        mode = .sticky
        animGen += 1
        panel.setFrame(shownFrame(on: s), display: true)
        layoutContents()
        panel.alphaValue = 1
        panel.orderFrontRegardless()
        panel.invalidateShadow()
        updatePinButton()
    }

    /// Pinned = stays on top through clicks elsewhere and pointer moves; only the hotkey, ⌘W or unpinning hides it.
    @objc func togglePin() {
        Prefs.pinned.toggle()
        mode = .sticky // un-pinning leaves it open until you click away
        outsideSince = nil
        updatePinButton()
    }

    func pinBecauseTyping() {
        guard visible, mode == .hover else { return }
        mode = .sticky
        updatePinButton()
    }

    func updatePinButton() {
        guard pinBtn != nil else { return }
        let on = Prefs.pinned
        pinBtn.image = symbol(on ? "pin.fill" : "pin")
        pinBtn.contentTintColor = on ? .controlAccentColor : .secondaryLabelColor
        pinBtn.toolTip = on ? "Pinned on top — click to unpin" : "Pin on top (stays open when you click other apps)"
    }

    // MARK: Pointer polling (no Accessibility permission needed)

    func tick() {
        let p = NSEvent.mouseLocation
        if visible { updateBarReveal(p) }
        if modalActive || menuTracking || popoverOpen { return }
        let buttons = NSEvent.pressedMouseButtons != 0

        if !visible {
            guard Prefs.hoverEnabled,
                  let s = NSScreen.screens.first(where: { NSMouseInRect(p, $0.frame, false) }) else { edgeSince = nil; return }
            let f = s.frame, vf = s.visibleFrame
            let onEdge = Prefs.edge == .right ? p.x >= f.maxX - 2 : p.x <= f.minX + 1
            let inBand = p.y > vf.minY + 8 && p.y < vf.maxY - 8
            if onEdge && inBand {
                if edgeSince == nil { edgeSince = Date() }
                // Longer dwell while dragging, so a file can be dragged to the edge on purpose.
                if Date().timeIntervalSince(edgeSince!) >= (buttons ? 0.4 : 0.06) {
                    edgeSince = nil
                    show(mode: .hover)
                }
            } else {
                edgeSince = nil
            }
        } else if mode == .hover {
            if buttons || NSMouseInRect(p, keepRect(), false) {
                outsideSince = nil
            } else {
                if outsideSince == nil { outsideSince = Date() }
                if Date().timeIntervalSince(outsideSince!) >= 0.2 { outsideSince = nil; hide() }
            }
        }
    }

    @objc func panelResignedKey() {
        guard visible, mode == .sticky, !Prefs.pinned, !modalActive, !menuTracking, !popoverOpen else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
            guard self.visible, self.mode == .sticky, !Prefs.pinned, !self.modalActive, !self.popoverOpen, !self.panel.isKeyWindow else { return }
            if let k = NSApp.keyWindow, k !== self.panel { return } // another of our own windows
            self.hide()
        }
    }

    @objc func screensChanged() {
        guard visible else { return }
        let s = NSScreen.screens.contains(where: { $0 == lastScreen }) ? lastScreen! : screenUnderMouse()
        lastScreen = s
        panel.setFrame(shownFrame(on: s), display: true)
    }

    func resizeBy(_ dx: CGFloat) {
        var f = panel.frame
        let vf = (lastScreen ?? screenUnderMouse()).visibleFrame
        let proposed = Prefs.edge == .right ? f.width - dx : f.width + dx
        let w = min(max(proposed, 320), vf.width * 0.9)
        if Prefs.edge == .right { f.origin.x = f.maxX - w }
        f.size.width = w
        panel.setFrame(f, display: true)
    }

    // MARK: Settings popover

    @objc func openSettings() {
        if let p = popover, p.isShown { p.close(); return }
        let p = NSPopover()
        p.behavior = .transient
        p.contentViewController = SettingsVC(app: self)
        p.delegate = self
        popover = p
        popoverOpen = true
        p.show(relativeTo: gearBtn.bounds, of: gearBtn, preferredEdge: .minY)
    }

    func popoverDidClose(_ notification: Notification) {
        popoverOpen = false
        outsideSince = nil
    }

    // MARK: Keys

    func handleCommandKey(_ ch: String, shift: Bool) -> Bool {
        var sel: Selector?
        // ⇧⌘ combinations (⇧⌘X strikethrough, ⇧⌘A archive, ⇧⌘R read-only…) go to the page, except redo.
        if shift && ch != "z" { return false }
        // While a PDF page is open (Sanford), ⌘R turns the page and ⌘+ / ⌘− / ⌘0 zoom it.
        if pdfOwner == Prefs.mode, let v = pdfRef, !v.isHidden {
            switch ch {
            case "r": v.rotateCurrent(); return true
            case "=", "+": v.pdf.zoomIn(nil); return true
            case "-": v.pdf.zoomOut(nil); return true
            case "0": v.pdf.autoScales = true; return true
            default: break
            }
        }
        switch ch {
        case "c": sel = #selector(NSText.copy(_:))
        case "v": sel = #selector(NSText.paste(_:))
        case "x": sel = #selector(NSText.cut(_:))
        case "a" where Prefs.mode == .calendar && refOwner == nil && pdfOwner == nil:
            callLocal("window.CAL.cmdA", ""); return true // selects all to-dos, or the text when typing
        case "a": sel = #selector(NSResponder.selectAll(_:))
        case "z": sel = shift ? Selector(("redo:")) : Selector(("undo:"))
        case "r": activeWebView.reload(); return true
        case "w": hide(); return true
        case "q": NSApp.terminate(nil); return true
        case ",": openSettings(); return true
        case "=", "+": setZoom(activeWebView.pageZoom + 0.1); return true
        case "-": setZoom(activeWebView.pageZoom - 0.1); return true
        case "0": setZoom(1.0); return true
        default: break
        }
        if let s = sel { return NSApp.sendAction(s, to: nil, from: panel) }
        return false
    }

    func setZoom(_ z: CGFloat) {
        let v = min(max(z, 0.6), 2.0)
        activeWebView.pageZoom = v
        Prefs.setZoom(Prefs.mode, v)
    }

    // MARK: Menu actions

    @objc func menuShowMode(_ sender: NSMenuItem) {
        setPanelMode(PanelMode.allCases[sender.tag])
        show(mode: .sticky)
    }
    @objc func menuSettings() {
        show(mode: .sticky)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self.openSettings() }
    }
    @objc func toggleHover() { Prefs.hoverEnabled.toggle(); rebuildMenu() }
    @objc func setEdge(_ sender: NSMenuItem) {
        guard let raw = sender.representedObject as? String, let e = Edge(rawValue: raw) else { return }
        Prefs.edge = e
        edgeChanged()
    }
    @objc func setHotkey(_ sender: NSMenuItem) {
        let mode = PanelMode.allCases[sender.tag / 100], idx = sender.tag % 100
        Prefs.setHotkeyIndex(mode, idx)
        let p = hotkeyPresets[mode]![idx]
        if !hotKeys.register(id: hotkeyIDs[mode]!, p) {
            let a = NSAlert()
            a.messageText = "\(p.name) is already used by another app"
            a.informativeText = "Pick a different hotkey from the BeSide menu."
            NSApp.activate(ignoringOtherApps: true)
            a.runModal()
        }
        rebuildMenu()
    }
    @objc func reloadTelegram() { webView.load(URLRequest(url: telegramURL)) }
    @objc func toggleModeMenu(_ sender: NSMenuItem) {
        let m = PanelMode.allCases[sender.tag]
        if !setMode(m, enabled: !Prefs.enabledModes.contains(m)) { NSSound.beep() }
    }
    @objc func showDataFolder() { NSWorkspace.shared.activateFileViewerSelecting([Store.dir]) }
    @objc func toggleLogin() {
        if #available(macOS 13.0, *) {
            let s = SMAppService.mainApp
            do { if s.status == .enabled { try s.unregister() } else { try s.register() } }
            catch { NSLog("BeSide: login item error \(error)") }
        }
        rebuildMenu()
    }

    // MARK: Telegram unread count in the menu bar

    func titleChanged(_ t: String) {
        var n = 0
        if let r = t.range(of: #"\((\d+)\)"#, options: .regularExpression) {
            n = Int(t[r].dropFirst().dropLast()) ?? 0
        } else if let r = t.range(of: #"^\d+(?= )"#, options: .regularExpression) {
            n = Int(t[r]) ?? 0
        }
        statusItem.button?.title = n > 0 ? " \(n)" : ""
        // Backup alert: the unread count went up but Telegram Web sent no notification (e.g. muted in its own settings
        // or the page was asleep). Wait a moment so a real notification for the same message wins.
        let before = lastUnread
        lastUnread = n
        if n == 0 { UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["tg-unread"]) }
        guard n > before, Prefs.tgNotify else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
            guard let self = self, self.lastUnread >= n, Date().timeIntervalSince(self.lastShimAt) > 8 else { return }
            if self.visible && self.panel.isKeyWindow && Prefs.mode == .telegram { return }
            self.postNotification(title: "Telegram", body: "\(self.lastUnread) unread message\(self.lastUnread == 1 ? "" : "s")",
                                  info: ["mode": "telegram"], id: "tg-unread", thread: "telegram")
        }
    }

    // MARK: Clipboard capture

    func pollPasteboard() {
        let pb = NSPasteboard.general
        guard pb.changeCount != lastChange else { return }
        lastChange = pb.changeCount
        let types = (pb.types ?? []).map(\.rawValue)
        let skip = ["org.nspasteboard.ConcealedType", "org.nspasteboard.TransientType", "org.nspasteboard.AutoGeneratedType",
                    "com.agilebits.onepassword", "de.petermaurer.TransientPasteboardType"]
        if types.contains(where: { skip.contains($0) }) { return }
        let own = visible && panel.isKeyWindow
        let front = NSWorkspace.shared.frontmostApplication
        let bundle = own ? (Bundle.main.bundleIdentifier ?? "") : (front?.bundleIdentifier ?? "")
        if Prefs.ignoredApps.contains(bundle) { return }
        var item: [String: Any] = ["at": Date().timeIntervalSince1970 * 1000,
                                   "app": own ? (modeTitles[Prefs.mode] ?? "BeSide") : (front?.localizedName ?? ""), "bundle": bundle]
        if let urls = pb.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL], !urls.isEmpty {
            item["kind"] = "file"
            item["files"] = urls.map(\.path)
            item["text"] = urls.map(\.lastPathComponent).joined(separator: "\n")
            if let first = urls.first, let sz = (try? FileManager.default.attributesOfItem(atPath: first.path))?[.size] as? NSNumber {
                item["size"] = sz.intValue
            }
        } else if let s = pb.string(forType: .string), !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            item["kind"] = "text"
            item["text"] = s.count > 200_000 ? String(s.prefix(200_000)) : s
            if let r = pb.data(forType: .rtf), r.count < 300_000 { item["rtf"] = r.base64EncodedString() }
        } else if let img = NSImage(pasteboard: pb), let url = Store.saveClipImage(img) {
            let pw = img.representations.first?.pixelsWide ?? Int(img.size.width)
            let ph = img.representations.first?.pixelsHigh ?? Int(img.size.height)
            item["kind"] = "image"
            item["image"] = url
            item["text"] = "\(pw) × \(ph)"
        } else {
            return
        }
        if localIsReady { callLocal("SP.onClip", jsonString(item)) } else { pendingClips.append(item) }
    }

    func copyText(_ s: String) {
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(s, forType: .string)
        lastChange = pb.changeCount
    }

    /// Writes a clip to the pasteboard, then (if allowed) hides the panel and sends ⌘V to the app underneath.
    func pasteItem(_ d: [String: Any], plain: Bool, autoPaste: Bool) -> [String: Any] {
        let pb = NSPasteboard.general
        pb.clearContents()
        switch d["kind"] as? String ?? "text" {
        case "image":
            if let u = d["image"] as? String, let f = Store.attachmentFile(for: u), let img = NSImage(contentsOf: f) { pb.writeObjects([img]) }
        case "file":
            let urls = (d["files"] as? [String] ?? []).map { URL(fileURLWithPath: $0) as NSURL }
            pb.writeObjects(urls)
        default:
            let text = d["text"] as? String ?? ""
            if !plain, let r = d["rtf"] as? String, let data = Data(base64Encoded: r) {
                pb.declareTypes([.rtf, .string], owner: nil)
                pb.setData(data, forType: .rtf)
                pb.setString(text, forType: .string)
            } else {
                pb.setString(text, forType: .string)
            }
        }
        lastChange = pb.changeCount
        guard autoPaste else { return ["copied": true, "pasted": false] }
        guard AXIsProcessTrusted() else { return ["copied": true, "pasted": false, "needsAX": true] }
        let wasPinned = Prefs.pinned
        hide(animated: false)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self.sendCommandV() }
        if wasPinned { DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { self.reshowPassive() } }
        return ["copied": true, "pasted": true]
    }

    func sendCommandV() {
        let src = CGEventSource(stateID: .combinedSessionState)
        let down = CGEvent(keyboardEventSource: src, virtualKey: CGKeyCode(kVK_ANSI_V), keyDown: true)
        let up = CGEvent(keyboardEventSource: src, virtualKey: CGKeyCode(kVK_ANSI_V), keyDown: false)
        down?.flags = .maskCommand
        up?.flags = .maskCommand
        down?.post(tap: .cghidEventTap)
        up?.post(tap: .cghidEventTap)
    }

    // MARK: Notifications

    func postNotification(title: String, body: String, info: [String: String] = [:], id: String? = nil, thread: String? = nil) {
        let c = UNMutableNotificationContent()
        c.title = title
        c.body = body
        c.sound = .default
        c.userInfo = info
        if let t = thread { c.threadIdentifier = t } // grouped per chat / per source in Notification Center
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id ?? UUID().uuidString, content: c, trigger: nil)) { err in
            if let err = err { NSLog("BeSide: notification failed: \(err)") }
        }
    }

    func scheduleFileReminder(id: String, at: Double, title: String, body: String) {
        let date = Date(timeIntervalSince1970: at / 1000)
        guard date > Date() else { return }
        let c = UNMutableNotificationContent()
        c.title = title; c.body = body; c.sound = .default
        c.userInfo = ["mode": PanelMode.files.rawValue, "file": id]
        if #available(macOS 12.0, *) { c.interruptionLevel = .timeSensitive }
        let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "file-\(id)-\(Int(at))", content: c,
                                                                     trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)))
    }

    func scheduleReminder(id: String, at: Double, title: String, body: String) {
        let center = UNUserNotificationCenter.current()
        let rid = "todo-" + id
        center.removePendingNotificationRequests(withIdentifiers: [rid])
        let date = Date(timeIntervalSince1970: at / 1000)
        guard date > Date() else { return }
        let c = UNMutableNotificationContent()
        c.title = title.isEmpty ? "To-do" : title
        c.body = body
        c.sound = .default
        c.userInfo = ["mode": PanelMode.calendar.rawValue, "todo": id]
        if #available(macOS 12.0, *) { c.interruptionLevel = .timeSensitive }
        let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        center.add(UNNotificationRequest(identifier: rid, content: c, trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)))
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "ref" {
            if (message.body as? String) == "browser", let u = refView?.url { NSWorkspace.shared.open(u) }
            else { closeRef() }
            return
        }
        guard message.name == "notify", let d = message.body as? [String: Any] else { return }
        NSLog("BeSide: Telegram Web sent a notification (on=\(Prefs.tgNotify), panel focused=\(visible && panel.isKeyWindow && Prefs.mode == .telegram))")
        lastShimAt = Date()
        if !Prefs.tgNotify { return }
        if visible && panel.isKeyWindow && Prefs.mode == .telegram { return }
        let chat = d["title"] as? String ?? "Telegram"
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["tg-unread"])
        postNotification(title: Prefs.tgPreview ? chat : "Telegram", body: Prefs.tgPreview ? (d["body"] as? String ?? "") : "New message",
                         info: ["mode": "telegram", "nid": (d["id"] as? String ?? "").filter(\.isNumber)],
                         thread: Prefs.tgPreview ? "tg-" + chat : "telegram")
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let info = response.notification.request.content.userInfo
        if response.actionIdentifier == "snooze" { CalAlerts.snooze(response.notification); completionHandler(); return }
        if response.actionIdentifier == "join", let s = info["join"] as? String, let u = URL(string: s) {
            NSWorkspace.shared.open(u); completionHandler(); return
        }
        let day = info["day"] as? Double ?? 0
        let m = PanelMode(rawValue: info["mode"] as? String ?? "") ?? .telegram
        let nid = info["nid"] as? String ?? ""
        let todo = info["todo"] as? String ?? ""
        let file = info["file"] as? String ?? ""
        DispatchQueue.main.async {
            self.setPanelMode(m)
            self.show(mode: .sticky)
            if !todo.isEmpty { self.callLocal("SP.calOpenTodo", self.jsonString(todo)) }
            if !file.isEmpty { self.callLocal("SP.filesOpenItem", self.jsonString(file)) }
            if day > 0 && todo.isEmpty { self.callLocal("SP.calShowDay", self.jsonString(day)) }
            if m == .telegram, !nid.isEmpty {
                let js = "(function(){var n=window.__tsN&&window.__tsN['\(nid)'];if(n){try{if(n.onclick)n.onclick.call(n,{target:n,preventDefault:function(){}});n.dispatchEvent(new Event('click'));}catch(e){}}})()"
                self.webView.evaluateJavaScript(js, completionHandler: nil)
            }
        }
        completionHandler()
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }

    // MARK: WKUIDelegate

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = navigationAction.request.url, ["http", "https", "mailto", "tel"].contains(u.scheme ?? "") {
            // Reference viewer: the reference sites' own pages stay in the panel.
            if webView === refView, let host = u.host, hostMatches(host, refHosts) {
                webView.load(navigationAction.request)
            } else {
                NSWorkspace.shared.open(u)
            }
        }
        return nil
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        modalActive = true
        let op = NSOpenPanel()
        op.allowsMultipleSelection = parameters.allowsMultipleSelection
        op.canChooseDirectories = parameters.allowsDirectories
        op.canChooseFiles = true
        NSApp.activate(ignoringOtherApps: true)
        let r = op.runModal()
        modalActive = false
        completionHandler(r == .OK ? op.urls : nil)
        panel.makeKeyAndOrderFront(nil)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        modalActive = true
        let a = NSAlert(); a.messageText = message
        NSApp.activate(ignoringOtherApps: true)
        a.runModal()
        modalActive = false
        panel.makeKeyAndOrderFront(nil)
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        modalActive = true
        let a = NSAlert(); a.messageText = message
        a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        NSApp.activate(ignoringOtherApps: true)
        let ok = a.runModal() == .alertFirstButtonReturn
        modalActive = false
        panel.makeKeyAndOrderFront(nil)
        completionHandler(ok)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        modalActive = true
        let a = NSAlert(); a.messageText = prompt
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 240, height: 24))
        field.stringValue = defaultText ?? ""
        a.accessoryView = field
        a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        NSApp.activate(ignoringOtherApps: true)
        a.window.initialFirstResponder = field
        let ok = a.runModal() == .alertFirstButtonReturn
        modalActive = false
        panel.makeKeyAndOrderFront(nil)
        completionHandler(ok ? field.stringValue : nil)
    }

    @available(macOS 12.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host.hasSuffix("telegram.org") ? .grant : .prompt)
    }

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if navigationAction.shouldPerformDownload { decisionHandler(.download); return }
        if let u = navigationAction.request.url, navigationAction.targetFrame?.isMainFrame ?? true {
            let scheme = u.scheme ?? ""
            if webView === localView, scheme != "spn" {
                if ["http", "https", "mailto", "obsidian"].contains(scheme) { NSWorkspace.shared.open(u) }
                decisionHandler(.cancel); return
            }
            if webView === self.webView, navigationAction.navigationType == .linkActivated,
               ["http", "https"].contains(scheme), let host = u.host, !host.hasSuffix("telegram.org") {
                NSWorkspace.shared.open(u)
                decisionHandler(.cancel); return
            }
            if webView === refView, navigationAction.navigationType == .linkActivated,
               ["http", "https"].contains(scheme), let host = u.host, !hostMatches(host, refHosts + ["accounts.google.com", "appleid.apple.com", "login.microsoftonline.com"]) {
                NSWorkspace.shared.open(u) // links to other sites open in the browser
                decisionHandler(.cancel); return
            }
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        if webView === localView { localIsReady = false }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(navigationResponse.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === localView { localIsReady = false; localView.load(URLRequest(url: localURL)) }
        else if webView === refView { webView.reload() }
        else { webView.load(URLRequest(url: telegramURL)) }
    }

    // MARK: WKDownloadDelegate (saves to ~/Downloads)

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        let name = suggestedFilename.isEmpty ? "Telegram download" : suggestedFilename
        var url = dir.appendingPathComponent(name)
        let base = url.deletingPathExtension().lastPathComponent, ext = url.pathExtension
        var i = 1
        while FileManager.default.fileExists(atPath: url.path) {
            url = dir.appendingPathComponent(ext.isEmpty ? "\(base) \(i)" : "\(base) \(i).\(ext)")
            i += 1
        }
        completionHandler(url)
    }

    func downloadDidFinish(_ download: WKDownload) {
        postNotification(title: "Download finished", body: "Saved to your Downloads folder", info: ["mode": "telegram"])
    }
}

extension AppDelegate: NSDraggingSource {
    func draggingSession(_ session: NSDraggingSession, sourceOperationMaskFor context: NSDraggingContext) -> NSDragOperation {
        context == .outsideApplication ? [.copy, .link, .generic] : []
    }
    func draggingSession(_ session: NSDraggingSession, endedAt screenPoint: NSPoint, operation: NSDragOperation) {
        modalActive = false
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
