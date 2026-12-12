// Renders the 1024px BeSide app icon: navy rounded square, a faint screen outline,
// and a white panel sliding in at the right edge.
import AppKit

let px = 1024
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8,
                           samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                           bytesPerRow: 0, bitsPerPixel: 0)!
rep.size = NSSize(width: px, height: px)
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)

func rgb(_ r: Double, _ g: Double, _ b: Double, _ a: Double = 1) -> NSColor {
    NSColor(calibratedRed: r / 255, green: g / 255, blue: b / 255, alpha: a)
}

// Tile with a soft drop shadow (macOS icon grid: 824pt tile inside 1024 canvas).
let tile = NSRect(x: 100, y: 100, width: 824, height: 824)
let tilePath = NSBezierPath(roundedRect: tile, xRadius: 185, yRadius: 185)
NSGraphicsContext.saveGraphicsState()
let sh = NSShadow()
sh.shadowColor = NSColor.black.withAlphaComponent(0.35)
sh.shadowBlurRadius = 28
sh.shadowOffset = NSSize(width: 0, height: -10)
sh.set()
rgb(14, 26, 61).setFill()
tilePath.fill()
NSGraphicsContext.restoreGraphicsState()

// Navy gradient: lighter at top, deep at bottom.
NSGradient(colors: [rgb(38, 58, 122), rgb(22, 36, 84), rgb(11, 20, 50)],
           atLocations: [0, 0.55, 1], colorSpace: .deviceRGB)!.draw(in: tilePath, angle: -90)

// Subtle top sheen.
NSGraphicsContext.saveGraphicsState()
tilePath.addClip()
let sheen = NSBezierPath(ovalIn: NSRect(x: -60, y: 600, width: 1144, height: 560))
NSGradient(starting: NSColor.white.withAlphaComponent(0.10), ending: NSColor.white.withAlphaComponent(0))!
    .draw(in: sheen, angle: -90)
NSGraphicsContext.restoreGraphicsState()

// Screen outline.
let screen = NSRect(x: 230, y: 300, width: 564, height: 424)
let screenPath = NSBezierPath(roundedRect: screen, xRadius: 54, yRadius: 54)
screenPath.lineWidth = 22
NSColor.white.withAlphaComponent(0.28).setStroke()
screenPath.stroke()

// Faint content lines on the screen's left side.
NSColor.white.withAlphaComponent(0.22).setFill()
for (i, w) in [170.0, 120.0, 150.0].enumerated() {
    let y = 610.0 - Double(i) * 62
    NSBezierPath(roundedRect: NSRect(x: 292, y: y, width: w, height: 24), xRadius: 12, yRadius: 12).fill()
}

// The side panel, overlapping the screen's right edge, with a shadow.
let panel = NSRect(x: 560, y: 248, width: 272, height: 528)
let panelPath = NSBezierPath(roundedRect: panel, xRadius: 58, yRadius: 58)
NSGraphicsContext.saveGraphicsState()
let ps = NSShadow()
ps.shadowColor = NSColor.black.withAlphaComponent(0.45)
ps.shadowBlurRadius = 40
ps.shadowOffset = NSSize(width: -14, height: -8)
ps.set()
NSColor.white.setFill()
panelPath.fill()
NSGraphicsContext.restoreGraphicsState()
NSGradient(starting: rgb(255, 255, 255), ending: rgb(226, 232, 246))!.draw(in: panelPath, angle: -90)

// Panel contents: a tab pill and three navy lines.
rgb(22, 36, 84, 0.16).setFill()
NSBezierPath(roundedRect: NSRect(x: 600, y: 690, width: 192, height: 42), xRadius: 21, yRadius: 21).fill()
rgb(22, 36, 84).setFill()
NSBezierPath(roundedRect: NSRect(x: 606, y: 696, width: 82, height: 30), xRadius: 15, yRadius: 15).fill()
for (i, w) in [176.0, 132.0, 156.0, 104.0].enumerated() {
    let y = 610.0 - Double(i) * 64
    rgb(22, 36, 84, i == 0 ? 0.85 : 0.38).setFill()
    NSBezierPath(roundedRect: NSRect(x: 608, y: y, width: w, height: 26), xRadius: 13, yRadius: 13).fill()
}

NSGraphicsContext.restoreGraphicsState()
let out = URL(fileURLWithPath: CommandLine.arguments[1])
try! rep.representation(using: .png, properties: [:])!.write(to: out)
