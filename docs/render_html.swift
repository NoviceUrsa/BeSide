// Renders a local HTML file to PNG at 2x.
// usage: render_html <in.html> <out.png> <width> <height> [folder the page may read, default: its parent's parent]
import Cocoa
import WebKit

let a = CommandLine.arguments
let input = URL(fileURLWithPath: a[1]), out = a[2]
let W = CGFloat(Double(a[3])!), H = CGFloat(Double(a[4])!)

final class Nav: NSObject, WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // give web fonts a moment
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
            let cfg = WKSnapshotConfiguration()
            cfg.rect = NSRect(x: 0, y: 0, width: W, height: H)
            webView.takeSnapshot(with: cfg) { img, err in
                guard let img = img, let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
                    print("snapshot failed", err as Any); exit(1)
                }
                let rep = NSBitmapImageRep(cgImage: cg)
                try? rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: out))
                print("saved", out, cg.width, "x", cg.height)
                exit(0)
            }
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
NSApp.appearance = NSAppearance(named: .aqua)
let nav = Nav()
let win = NSWindow(contentRect: NSRect(x: -6000, y: -6000, width: W, height: H), styleMask: [.borderless], backing: .buffered, defer: false)
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: W, height: H), configuration: WKWebViewConfiguration())
web.navigationDelegate = nav
win.contentView = web
win.orderFrontRegardless()
let root = a.count > 5 ? URL(fileURLWithPath: a[5]) : input.deletingLastPathComponent().deletingLastPathComponent()
web.loadFileURL(input, allowingReadAccessTo: root)
DispatchQueue.main.asyncAfter(deadline: .now() + 25) { print("timeout"); exit(1) }
app.run()
