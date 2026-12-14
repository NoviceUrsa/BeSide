// Offscreen screenshot harness for the BeSide web app (no effect on the running app).
// usage: shot <webDir> <mode> <stateDir> <out.png> <width> <height> <dark 0|1> [js to run before the shot]
import Cocoa
import WebKit

let a = CommandLine.arguments
let webDir = URL(fileURLWithPath: a[1]), mode = a[2], stateDir = URL(fileURLWithPath: a[3]), out = a[4]
let W = CGFloat(Double(a[5])!), H = CGFloat(Double(a[6])!), dark = a[7] == "1", js = a.count > 8 ? a[8] : ""

// Made-up calendar data for screenshots (times relative to today).
let demoCalendars: [[String: Any]] = [
    ["id": "work", "title": "Work", "color": "#1b6ef3", "source": "iCloud", "editable": true],
    ["id": "duty", "title": "Duty", "color": "#e0483e", "source": "iCloud", "editable": true],
    ["id": "home", "title": "Personal", "color": "#2fb14d", "source": "Google", "editable": true],
    ["id": "ph", "title": "Holidays in the Philippines", "color": "#8e8e93", "source": "Google", "editable": false],
]
func demoEvents() -> [[String: Any]] {
    let cal = Calendar.current, today = cal.startOfDay(for: Date())
    func at(_ day: Int, _ h: Double) -> Double { (today.addingTimeInterval(Double(day) * 86400 + h * 3600)).timeIntervalSince1970 * 1000 }
    func ev(_ id: String, _ c: String, _ title: String, _ day: Int, _ s: Double, _ e: Double, loc: String = "", url: String = "", allDay: Bool = false, rec: Bool = false) -> [String: Any] {
        let color = demoCalendars.first { $0["id"] as? String == c }?["color"] as? String ?? "#888"
        let calTitle = demoCalendars.first { $0["id"] as? String == c }?["title"] as? String ?? ""
        return ["id": id, "cal": c, "calTitle": calTitle, "color": color, "title": title, "allDay": allDay,
                "start": allDay ? at(day, 0) : at(day, s), "end": allDay ? at(day, 23.99) : at(day, e), "location": loc, "notes": "",
                "url": url, "recurring": rec, "editable": c != "ph", "canceled": false]
    }
    let nowH = Double(cal.component(.hour, from: Date())) + Double(cal.component(.minute, from: Date())) / 60
    return [
        ev("1", "duty", "Ward duty", 0, 0, 0, allDay: true),
        ev("2", "work", "Morning endorsement", 0, 7, 7.5, loc: "Ward 1 nurses' station", rec: true),
        ev("3", "work", "Grand rounds", 0, max(nowH - 0.5, 8), max(nowH + 0.75, 9.5), loc: "Science Hall"),
        ev("4", "work", "Journal club", 0, max(nowH + 2, 13), max(nowH + 3, 14), url: "https://meet.google.com/abc-defg-hij"),
        ev("5", "home", "Dinner with batchmates", 0, 19, 21, loc: "Malate"),
        ev("6", "work", "OPD clinic", 1, 13, 17, loc: "Medicine OPD"),
        ev("7", "home", "Gym", 1, 18.5, 19.5, rec: true),
        ev("8", "work", "Hema conference", 2, 14, 15, url: "https://us02web.zoom.us/j/123456789"),
        ev("9", "duty", "Overnight duty", 3, 17, 31),
        ev("10", "ph", "Rizal Day", max(30 - cal.component(.day, from: Date()), 5), 0, 0, allDay: true),
        ev("11", "home", "Batch lunch", 6, 12, 14, loc: "Ermita"),
        ev("12", "work", "Morbidity & mortality conference", 9, 13, 15, loc: "Science Hall"),
    ]
}

final class Harness: NSObject, WKURLSchemeHandler, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        var path = url.path; if path.isEmpty || path == "/" { path = "/index.html" }
        let f = webDir.appendingPathComponent(String(path.dropFirst()))
        guard url.host == "app", let d = try? Data(contentsOf: f) else { task.didFailWithError(URLError(.fileDoesNotExist)); return }
        let mime = ["html": "text/html", "js": "text/javascript", "css": "text/css"][f.pathExtension] ?? "application/octet-stream"
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: nil, headerFields: ["Content-Type": mime])!)
        task.didReceive(d); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        let d = m.body as? [String: Any] ?? [:]
        switch d["type"] as? String ?? "" {
        case "load": replyHandler(try? String(contentsOf: stateDir.appendingPathComponent("\(d["name"] as? String ?? "notes").json"), encoding: .utf8), nil)
        case "ready": replyHandler(["mode": mode, "clips": [], "ax": false, "ignored": []], nil)
        case "rates": replyHandler("{\"rates\":{\"USD\":1,\"PHP\":58.6,\"EUR\":0.92}}", nil)
        case "calStatus": replyHandler("full", nil)
        case "calCalendars": replyHandler(["calendars": demoCalendars, "defaultId": "work"], nil)
        case "calEvents": replyHandler(demoEvents(), nil)
        // Med References: read the indexes from $BESIDE_REFS (local checks only; never used for README images)
        case "refsStatus":
            let dir = ProcessInfo.processInfo.environment["BESIDE_REFS"] ?? ""
            var st: [String: Any] = ["ltProgress": -1, "sfProgress": -1]
            for n in ["renal", "livertox", "sanford"] where !dir.isEmpty && FileManager.default.fileExists(atPath: dir + "/\(n).json") { st[n] = ["count": 1, "missing": false] }
            replyHandler(st, nil)
        case "refsLoad":
            let dir = ProcessInfo.processInfo.environment["BESIDE_REFS"] ?? ""
            replyHandler(dir.isEmpty ? nil : try? String(contentsOfFile: dir + "/\(d["name"] as? String ?? "").json", encoding: .utf8), nil)
        // Files: demo tiles made from the repo's own images
        case "filesStatus": replyHandler(["folders": [webDir.deletingLastPathComponent().path + "/docs"], "busy": false, "done": 9, "total": 9, "transcribe": false], nil)
        case "filesSearch":
            let docs = webDir.deletingLastPathComponent().appendingPathComponent("docs/images")
            let names = ((try? FileManager.default.contentsOfDirectory(atPath: docs.path)) ?? []).filter { $0.hasSuffix(".png") }.sorted()
            let items: [[String: Any]] = names.enumerated().map { i, n in
                ["id": "f\(i)", "name": n, "path": docs.appendingPathComponent(n).path, "kind": n.hasPrefix("shot") ? "screenshot" : "image", "size": 200000,
                 "mtime": Date().timeIntervalSince1970 * 1000 - Double(i) * 3.6e6, "dups": i == 1 ? 2 : 1, "snip": "", "amount": 0, "printed": 0, "from": "", "cloud": false, "zip": 0]
            }
            replyHandler(["items": items, "total": items.count, "count": items.count,
                          "stacks": [["id": "bills", "name": "Bills & receipts"], ["id": "labs", "name": "Lab results"], ["id": "screens", "name": "Screenshots"]]], nil)
        default: replyHandler(nil, nil)
        }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
            webView.evaluateJavaScript(js.isEmpty ? "0" : js) { res, err in
                if let err = err { print("js error:", err) }
                if let r = res as? String { print("js:", r) }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) {
                    webView.takeSnapshot(with: nil) { img, _ in
                        if let img = img, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff) {
                            try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: out))
                            print("saved", out)
                        }
                        exit(0)
                    }
                }
            }
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
NSApp.appearance = NSAppearance(named: dark ? .darkAqua : .aqua)
let h = Harness()
let cfg = WKWebViewConfiguration()
cfg.setURLSchemeHandler(h, forURLScheme: "spn")
cfg.userContentController.addScriptMessageHandler(h, contentWorld: .page, name: "sp")
let win = NSWindow(contentRect: NSRect(x: -4000, y: -4000, width: W, height: H), styleMask: [.borderless], backing: .buffered, defer: false)
win.backgroundColor = dark ? NSColor(white: 0.16, alpha: 1) : NSColor(white: 0.9, alpha: 1)
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: W, height: H), configuration: cfg)
web.setValue(false, forKey: "drawsBackground")
web.navigationDelegate = h
win.contentView = web
win.orderFrontRegardless()
web.load(URLRequest(url: URL(string: "spn://app/index.html")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 20) { print("timeout"); exit(1) }
app.run()
