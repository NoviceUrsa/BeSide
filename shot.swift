// Offscreen screenshot harness for the BeSide web app (no effect on the running app).
// usage: shot <webDir> <mode> <stateDir> <out.png> <width> <height> <dark 0|1> [js to run before the shot]
import Cocoa
import WebKit

let a = CommandLine.arguments
let webDir = URL(fileURLWithPath: a[1]), mode = a[2], stateDir = URL(fileURLWithPath: a[3]), out = a[4]
let W = CGFloat(Double(a[5])!), H = CGFloat(Double(a[6])!), dark = a[7] == "1", js = a.count > 8 ? a[8] : ""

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
        default: replyHandler(nil, nil)
        }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
            webView.evaluateJavaScript(js.isEmpty ? "0" : js) { _, err in
                if let err = err { print("js error:", err) }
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
