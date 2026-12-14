// BeSide — Files mode (Kepter-style): find files on your Mac by what's inside them.
// Reads files where they are (nothing is moved, copied or uploaded): PDF text, on-device OCR for images and scans,
// Office/RTF/plain text, zip listings and (optionally) on-device speech recognition for audio and video.
// The index (extracted text, words, dates, amounts) is kept AES-GCM encrypted in Application Support; the key lives in the Keychain.
import Cocoa
import PDFKit
import Vision
import Speech
import AVFoundation
import CryptoKit
import CoreServices
import UniformTypeIdentifiers

struct FileRec: Codable {
    var id: String
    var path: String
    var name: String
    var kind: String          // image, screenshot, pdf, document, text, video, audio, archive, installer, project, package, other
    var size: Int64
    var mtime: Double         // ms
    var added: Double         // ms, first seen
    var text: String          // excerpt of extracted text (for snippets and the detail view)
    var words: [String]       // sorted unique searchable words
    var dates: [Double]       // dates printed in the file (ms)
    var amounts: [Double]
    var from: String          // sender / first line (letters)
    var hash: String          // SHA-256 of the content ("" when not read)
    var phash: UInt64         // image difference hash (0 when none)
    var cloud: Bool           // contents only in iCloud (not downloaded)
    var zip: [String]
    var ok: Bool              // contents were read
}

private struct FilesState: Codable { var version = 2; var recs: [String: FileRec] = [:] }

enum IndexKey {
    static let service = "com.beaburgonio.beside.files", account = "index-key"
    static func get() -> SymmetricKey {
        let q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                                kSecAttrAccount as String: account, kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: CFTypeRef?
        if SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data, d.count == 32 { return SymmetricKey(data: d) }
        let k = SymmetricKey(size: .bits256)
        let data = k.withUnsafeBytes { Data($0) }
        SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account] as CFDictionary)
        SecItemAdd([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account,
                    kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly] as CFDictionary, nil)
        return k
    }
}

final class FilesIndex {
    static let shared = FilesIndex()
    let q = DispatchQueue(label: "beside.files", qos: .utility)
    private var state = FilesState()
    private var loaded = false
    private var stream: FSEventStreamRef?
    private var saveItem: DispatchWorkItem?
    private var notifyItem: DispatchWorkItem?
    private var lowerText: [String: String] = [:]
    private var key: SymmetricKey?
    /// Status for the UI (read on main).
    var status: [String: Any] = ["busy": false, "done": 0, "total": 0, "current": ""]
    var onChange: (() -> Void)?

    static let dir: URL = {
        let d = Store.dir.appendingPathComponent("files", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    private var indexFile: URL { Self.dir.appendingPathComponent("index.enc") }

    var folders: [String] {
        get { UserDefaults.standard.stringArray(forKey: "files.folders") ?? [] }
        set { UserDefaults.standard.set(newValue, forKey: "files.folders") }
    }
    var transcribe: Bool {
        get { UserDefaults.standard.bool(forKey: "files.transcribe") }
        set { UserDefaults.standard.set(newValue, forKey: "files.transcribe") }
    }

    // MARK: lifecycle
    func start() {
        q.async {
            self.load()
            self.watch()
            self.scanAll()
        }
    }

    private func load() {
        guard !loaded else { return }
        loaded = true
        key = IndexKey.get()
        guard let key = key, let blob = try? Data(contentsOf: indexFile),
              let box = try? AES.GCM.SealedBox(combined: blob), let plain = try? AES.GCM.open(box, using: key),
              let s = try? JSONDecoder().decode(FilesState.self, from: plain), s.version == FilesState().version else { return }
        state = s
        for (id, r) in s.recs { lowerText[id] = r.text.lowercased() }
    }

    private func save(now: Bool = false) {
        saveItem?.cancel()
        let w = DispatchWorkItem { [weak self] in
            guard let self = self, let key = self.key ?? Optional(IndexKey.get()) else { return }
            self.key = key
            guard let plain = try? JSONEncoder().encode(self.state), let box = try? AES.GCM.seal(plain, using: key), let out = box.combined else { return }
            try? out.write(to: self.indexFile, options: [.atomic, .completeFileProtection])
        }
        saveItem = w
        if now { q.async(execute: w) } else { q.asyncAfter(deadline: .now() + 8, execute: w) }
    }

    private func changed() {
        notifyItem?.cancel()
        let w = DispatchWorkItem { [weak self] in DispatchQueue.main.async { self?.onChange?() } }
        notifyItem = w
        q.asyncAfter(deadline: .now() + 0.8, execute: w)
    }

    func setFolders(_ f: [String]) {
        q.async {
            self.folders = f
            let keep = f
            self.state.recs = self.state.recs.filter { r in keep.contains { r.value.path.hasPrefix($0 + "/") || r.value.path == $0 } }
            self.lowerText = self.lowerText.filter { self.state.recs[$0.key] != nil }
            self.watch()
            self.scanAll()
            self.save(now: true)
        }
    }

    func rebuild() {
        q.async {
            self.state.recs = [:]; self.lowerText = [:]
            self.save(now: true)
            self.scanAll()
        }
    }

    // MARK: watching
    private func watch() {
        if let s = stream { FSEventStreamStop(s); FSEventStreamInvalidate(s); FSEventStreamRelease(s); stream = nil }
        let paths = folders
        guard !paths.isEmpty else { return }
        var ctx = FSEventStreamContext(version: 0, info: Unmanaged.passUnretained(self).toOpaque(), retain: nil, release: nil, copyDescription: nil)
        let cb: FSEventStreamCallback = { _, info, count, paths, _, _ in
            guard let info = info else { return }
            let me = Unmanaged<FilesIndex>.fromOpaque(info).takeUnretainedValue()
            let arr = (unsafeBitCast(paths, to: NSArray.self) as? [String]) ?? []
            me.pathsChanged(Array(arr.prefix(count)))
        }
        let flags = FSEventStreamCreateFlags(kFSEventStreamCreateFlagUseCFTypes | kFSEventStreamCreateFlagFileEvents | kFSEventStreamCreateFlagNoDefer)
        guard let s = FSEventStreamCreate(nil, cb, &ctx, paths as CFArray, FSEventStreamEventId(kFSEventStreamEventIdSinceNow), 2.0, flags) else { return }
        FSEventStreamSetDispatchQueue(s, q)
        FSEventStreamStart(s)
        stream = s
    }

    private func pathsChanged(_ paths: [String]) {
        var any = false
        for p in Set(paths) {
            let name = (p as NSString).lastPathComponent
            if name.hasPrefix(".") || p.contains("/.") { continue }
            let id = Self.id(p)
            var isDir: ObjCBool = false
            if FileManager.default.fileExists(atPath: p, isDirectory: &isDir) {
                if isDir.boolValue && !Self.isPackageOrProject(URL(fileURLWithPath: p)) {
                    for u in walk(URL(fileURLWithPath: p)) { if process(u) { any = true } }
                } else if process(URL(fileURLWithPath: p)) { any = true }
            } else {
                // removed or renamed: drop it and anything under it
                let before = state.recs.count
                state.recs = state.recs.filter { $0.key != id && !$0.value.path.hasPrefix(p + "/") }
                if state.recs.count != before { any = true; lowerText = lowerText.filter { state.recs[$0.key] != nil } }
            }
        }
        if any { save(); changed() }
    }

    // MARK: scanning
    static func id(_ path: String) -> String {
        SHA256.hash(data: Data(path.utf8)).prefix(10).map { String(format: "%02x", $0) }.joined()
    }

    static let projectMarkers = [".git", "package.json", "Package.swift", "Cargo.toml", "go.mod", "pyproject.toml", "pom.xml", "build.gradle", "Gemfile"]
    static func isPackageOrProject(_ u: URL) -> Bool {
        if (try? u.resourceValues(forKeys: [.isPackageKey]).isPackage) == true { return true }
        return projectMarkers.contains { FileManager.default.fileExists(atPath: u.appendingPathComponent($0).path) }
            || ((try? FileManager.default.contentsOfDirectory(atPath: u.path))?.contains { $0.hasSuffix(".xcodeproj") } ?? false)
    }

    private func walk(_ root: URL) -> [URL] {
        let keys: [URLResourceKey] = [.isDirectoryKey, .isPackageKey]
        guard let e = FileManager.default.enumerator(at: root, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles]) else { return [] }
        var out: [URL] = []
        for case let u as URL in e {
            let name = u.lastPathComponent
            let v = try? u.resourceValues(forKeys: Set(keys))
            if v?.isDirectory == true {
                if name.hasSuffix(".noindex") || name == "node_modules" || name == ".Trash"
                    || FileManager.default.fileExists(atPath: u.appendingPathComponent(".noindex").path) { e.skipDescendants(); continue }
                if Self.isPackageOrProject(u) { out.append(u); e.skipDescendants() } // apps, bundles and code projects: one tile
                continue
            }
            out.append(u)
            if out.count >= 30000 { break }
        }
        return out
    }

    private func scanAll() {
        let roots = folders.map { URL(fileURLWithPath: $0) }
        var all: [URL] = []
        for r in roots { all += walk(r) }
        let seen = Set(all.map { Self.id($0.path) })
        let before = state.recs.count
        state.recs = state.recs.filter { seen.contains($0.key) }
        if state.recs.count != before { lowerText = lowerText.filter { state.recs[$0.key] != nil }; changed() }
        // newest first, so recent screenshots and downloads are searchable soonest
        let dated = all.map { ($0, (try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast) }
            .sorted { $0.1 > $1.1 }.map(\.0)
        setStatus(busy: true, done: 0, total: dated.count, current: "")
        var n = 0
        for u in dated {
            n += 1
            if n % 10 == 0 { setStatus(busy: true, done: n, total: dated.count, current: u.lastPathComponent) }
            if process(u) {
                if n % 25 == 0 { changed() }
                if n % 200 == 0 { save() }
            }
        }
        setStatus(busy: false, done: dated.count, total: dated.count, current: "")
        save(); changed()
    }

    private func setStatus(busy: Bool, done: Int, total: Int, current: String) {
        let s: [String: Any] = ["busy": busy, "done": done, "total": total, "current": current]
        DispatchQueue.main.async { self.status = s }
    }

    /// Reads one file if it is new or changed. Returns true when the index changed.
    @discardableResult
    private func process(_ u: URL) -> Bool {
        let keys: Set<URLResourceKey> = [.fileSizeKey, .contentModificationDateKey, .isDirectoryKey, .isPackageKey,
                                         .ubiquitousItemDownloadingStatusKey, .isUbiquitousItemKey, .contentTypeKey]
        guard let v = try? u.resourceValues(forKeys: keys) else { return false }
        let path = u.path, id = Self.id(path)
        let mtime = (v.contentModificationDate ?? Date()).timeIntervalSince1970 * 1000
        let size = Int64(v.fileSize ?? 0)
        if let old = state.recs[id], old.mtime == mtime, old.size == size { return false }
        let cloud = v.isUbiquitousItem == true && v.ubiquitousItemDownloadingStatus != .current
        let ext = u.pathExtension.lowercased()
        let type = v.contentType ?? UTType(filenameExtension: ext)
        var kind = Self.kind(u, type: type, isDir: v.isDirectory == true)
        var rec = FileRec(id: id, path: path, name: u.lastPathComponent, kind: kind, size: size, mtime: mtime,
                          added: state.recs[id]?.added ?? Date().timeIntervalSince1970 * 1000,
                          text: "", words: [], dates: [], amounts: [], from: "", hash: "", phash: 0, cloud: cloud, zip: [], ok: false)
        if cloud, let old = state.recs[id] {
            // keep what we read before; never download just to index
            rec.text = old.text; rec.words = old.words; rec.dates = old.dates; rec.amounts = old.amounts
            rec.from = old.from; rec.hash = old.hash; rec.phash = old.phash; rec.zip = old.zip; rec.ok = old.ok
        } else if !cloud && v.isDirectory != true {
            var text = ""
            switch kind {
            case "image", "screenshot":
                if kind == "image", Self.isScreenshot(u) { kind = "screenshot"; rec.kind = kind }
                text = Self.ocr(url: u)
                rec.phash = Self.dHash(u)
            case "pdf": text = Self.pdfText(u)
            case "document": text = Self.documentText(u, ext: ext)
            case "text": text = Self.plainText(u)
            case "audio", "video": text = transcribeOn ? Self.transcribe(u) : ""
            case "archive":
                rec.zip = Self.zipList(u)
                text = rec.zip.joined(separator: "\n")
            default: break
            }
            rec.ok = kind != "installer" && kind != "other"
            text = text.replacingOccurrences(of: "\u{0}", with: "")
            rec.text = String(text.prefix(2400))
            rec.words = Self.words(rec.name + " " + text)
            if !text.isEmpty {
                rec.dates = Self.dates(text)
                rec.amounts = Self.amounts(text)
                rec.from = Self.sender(text)
            }
            if size <= 300_000_000 { rec.hash = Self.sha(u) }
        } else {
            rec.words = Self.words(rec.name)
        }
        state.recs[id] = rec
        lowerText[id] = rec.text.lowercased()
        return true
    }

    var transcribeOn: Bool { transcribe && SFSpeechRecognizer.authorizationStatus() == .authorized }

    // MARK: kinds & extraction
    static func kind(_ u: URL, type: UTType?, isDir: Bool) -> String {
        let ext = u.pathExtension.lowercased()
        if isDir { return isPackageOrProject(u) && ((try? u.resourceValues(forKeys: [.isPackageKey]).isPackage) == true) ? "package" : "project" }
        if ["dmg", "pkg", "mpkg", "iso", "app"].contains(ext) { return "installer" }
        if ["zip"].contains(ext) { return "archive" }
        guard let t = type else { return "other" }
        if t.conforms(to: .pdf) { return "pdf" }
        if t.conforms(to: .image) { return "image" }
        if t.conforms(to: .movie) || t.conforms(to: .video) { return "video" }
        if t.conforms(to: .audio) { return "audio" }
        if ["doc", "docx", "rtf", "rtfd", "odt", "xlsx", "pptx", "html", "htm", "webarchive", "pages", "numbers", "key"].contains(ext) { return "document" }
        if t.conforms(to: .text) || t.conforms(to: .sourceCode) || ["md", "csv", "json", "txt", "log", "tsv", "xml", "yaml", "yml"].contains(ext) { return "text" }
        if t.conforms(to: .archive) { return "archive" }
        return "other"
    }

    static func isScreenshot(_ u: URL) -> Bool {
        let n = u.lastPathComponent.lowercased()
        if n.hasPrefix("screenshot") || n.hasPrefix("screen shot") || n.hasPrefix("cleanshot") || n.hasPrefix("simulator screen") { return true }
        if let item = MDItemCreateWithURL(nil, u as CFURL), let v = MDItemCopyAttribute(item, "kMDItemIsScreenCapture" as CFString) as? Bool { return v }
        return false
    }

    static func recognize(_ cg: CGImage) -> String {
        let req = VNRecognizeTextRequest()
        req.recognitionLevel = .accurate
        req.usesLanguageCorrection = true
        let h = VNImageRequestHandler(cgImage: cg, options: [:])
        try? h.perform([req])
        return (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    }

    static func cgImage(_ u: URL, max: Int) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(u as CFURL, nil) else { return nil }
        let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: max,
                                     kCGImageSourceCreateThumbnailWithTransform: true]
        return CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary)
    }

    static func ocr(url: URL) -> String {
        guard let cg = cgImage(url, max: 2600) else { return "" }
        return recognize(cg)
    }

    static func pdfText(_ u: URL) -> String {
        guard let doc = PDFDocument(url: u) else { return "" }
        if doc.isEncrypted && doc.isLocked { return "" }
        var text = doc.string ?? ""
        let pages = doc.pageCount
        // scanned PDF: little or no text layer → OCR the first pages
        if pages > 0, text.trimmingCharacters(in: .whitespacesAndNewlines).count < 40 * min(pages, 3) {
            var parts: [String] = []
            for i in 0..<min(pages, 8) {
                guard let p = doc.page(at: i) else { continue }
                let b = p.bounds(for: .mediaBox)
                let scale = 2000 / max(b.width, b.height, 1)
                let img = p.thumbnail(of: CGSize(width: b.width * scale, height: b.height * scale), for: .mediaBox)
                if let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) { parts.append(recognize(cg)) }
            }
            text = parts.joined(separator: "\n")
        }
        return String(text.prefix(200_000))
    }

    static func documentText(_ u: URL, ext: String) -> String {
        switch ext {
        case "xlsx": return xmlText(unzip(u, ["xl/sharedStrings.xml"]))
        case "pptx": return xmlText(unzip(u, ["ppt/slides/slide*.xml"]))
        case "pages", "numbers", "key": return ""
        default:
            if let a = try? NSAttributedString(url: u, options: [:], documentAttributes: nil) { return String(a.string.prefix(200_000)) }
            return ""
        }
    }

    static func run(_ exe: String, _ args: [String], timeout: TimeInterval = 20) -> Data {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: exe)
        p.arguments = args
        let pipe = Pipe()
        p.standardOutput = pipe
        p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return Data() }
        let killer = DispatchWorkItem { if p.isRunning { p.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + timeout, execute: killer)
        let data = pipe.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        killer.cancel()
        return data
    }

    static func unzip(_ u: URL, _ members: [String]) -> String {
        String(decoding: run("/usr/bin/unzip", ["-p", u.path] + members).prefix(4_000_000), as: UTF8.self)
    }

    static func xmlText(_ xml: String) -> String {
        xml.replacingOccurrences(of: "</a:p>|</si>|</w:p>", with: "\n", options: .regularExpression)
            .replacingOccurrences(of: "<[^>]+>", with: " ", options: .regularExpression)
            .replacingOccurrences(of: "&amp;", with: "&").replacingOccurrences(of: "&lt;", with: "<").replacingOccurrences(of: "&gt;", with: ">")
            .replacingOccurrences(of: "[ \\t]+", with: " ", options: .regularExpression)
    }

    static func plainText(_ u: URL) -> String {
        guard let h = try? FileHandle(forReadingFrom: u) else { return "" }
        defer { try? h.close() }
        let data = h.readData(ofLength: 1_000_000)
        return String(decoding: data, as: UTF8.self)
    }

    static func zipList(_ u: URL) -> [String] {
        let out = String(decoding: run("/usr/bin/zipinfo", ["-1", u.path]), as: UTF8.self)
        return out.split(separator: "\n").map(String.init).filter { !$0.hasPrefix("__MACOSX") && !$0.hasSuffix("/") }.prefix(800).map { $0 }
    }

    static func transcribe(_ u: URL) -> String {
        guard let r = SFSpeechRecognizer(), r.isAvailable, r.supportsOnDeviceRecognition else { return "" }
        let asset = AVURLAsset(url: u)
        let dur = CMTimeGetSeconds(asset.duration)
        guard dur.isFinite, dur > 0.5, dur <= 900 else { return "" }
        var audio = u
        var tmp: URL?
        if !asset.tracks(withMediaType: .video).isEmpty {
            guard let ex = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetAppleM4A) else { return "" }
            let t = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".m4a")
            ex.outputURL = t; ex.outputFileType = .m4a
            let sem = DispatchSemaphore(value: 0)
            ex.exportAsynchronously { sem.signal() }
            _ = sem.wait(timeout: .now() + 180)
            guard ex.status == .completed else { try? FileManager.default.removeItem(at: t); return "" }
            audio = t; tmp = t
        }
        defer { if let t = tmp { try? FileManager.default.removeItem(at: t) } }
        let req = SFSpeechURLRecognitionRequest(url: audio)
        req.requiresOnDeviceRecognition = true
        req.shouldReportPartialResults = false
        let sem = DispatchSemaphore(value: 0)
        var text = ""
        let task = r.recognitionTask(with: req) { res, err in
            if let res = res, res.isFinal { text = res.bestTranscription.formattedString; sem.signal() }
            else if err != nil { sem.signal() }
        }
        if sem.wait(timeout: .now() + max(90, dur * 2)) == .timedOut { task.cancel() }
        return text
    }

    static func sha(_ u: URL) -> String {
        guard let h = try? FileHandle(forReadingFrom: u) else { return "" }
        defer { try? h.close() }
        var hasher = SHA256()
        while true {
            let chunk = h.readData(ofLength: 4 << 20)
            if chunk.isEmpty { break }
            hasher.update(data: chunk)
        }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }

    /// 64-bit difference hash: near-identical images differ in only a few bits.
    static func dHash(_ u: URL) -> UInt64 {
        guard let cg = cgImage(u, max: 128) else { return 0 }
        let w = 9, h = 8
        var px = [UInt8](repeating: 0, count: w * h)
        guard let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
                                  space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return 0 }
        ctx.interpolationQuality = .medium
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: w, height: h))
        var hash: UInt64 = 0
        for y in 0..<h { for x in 0..<(w - 1) { hash = (hash << 1) | (px[y * w + x] > px[y * w + x + 1] ? 1 : 0) } }
        return hash
    }

    static let stop: Set<String> = ["the", "and", "for", "with", "that", "this", "from", "are", "was", "you", "your", "have", "has", "not",
                                    "but", "all", "any", "can", "our", "out", "its", "into", "than", "then", "them", "they", "their"]
    static func fold(_ s: String) -> String { s.folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive], locale: nil) }
    static func words(_ s: String) -> [String] {
        var set = Set<String>()
        for w in fold(s).components(separatedBy: CharacterSet.alphanumerics.inverted) where w.count >= 2 && w.count <= 40 {
            if !stop.contains(w) { set.insert(w) }
            if set.count >= 2500 { break }
        }
        return set.sorted()
    }

    static let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.date.rawValue)
    static func dates(_ text: String) -> [Double] {
        guard let d = detector else { return [] }
        let s = String(text.prefix(20_000))
        var out: [Double] = []
        let lo = Date(timeIntervalSince1970: 631_152_000), hi = Date(timeIntervalSince1970: 4_102_444_800) // 1990–2100
        d.enumerateMatches(in: s, options: [], range: NSRange(s.startIndex..., in: s)) { m, _, stop in
            guard let m = m, let date = m.date, date > lo, date < hi else { return }
            // need a day, month and year in the text (skip bare times like "10:30")
            let frag = (s as NSString).substring(with: m.range)
            guard frag.range(of: "\\d{4}|'\\d{2}", options: .regularExpression) != nil else { return }
            let ms = (date.timeIntervalSince1970 * 1000).rounded()
            if !out.contains(ms) { out.append(ms) }
            if out.count >= 20 { stop.pointee = true }
        }
        return out
    }

    static let amountRe = try? NSRegularExpression(pattern: "(?:₱|PHP|Php|P(?=\\s?\\d)|\\$|USD|US\\$|€|EUR|£|GBP|¥|JPY)\\s?([0-9]{1,3}(?:,[0-9]{3})+(?:\\.[0-9]{1,2})?|[0-9]+(?:\\.[0-9]{1,2})?)|(?:total|amount due|balance|grand total|amount)\\s*:?\\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\\.[0-9]{2})?|[0-9]+\\.[0-9]{2})", options: [.caseInsensitive])
    static func amounts(_ text: String) -> [Double] {
        guard let re = amountRe else { return [] }
        let s = String(text.prefix(30_000)), ns = s as NSString
        var out: [Double] = []
        for m in re.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
            for g in 1...2 where m.range(at: g).location != NSNotFound {
                if let v = Double(ns.substring(with: m.range(at: g)).replacingOccurrences(of: ",", with: "")), v > 0, v < 1e9 { out.append(v) }
            }
            if out.count >= 40 { break }
        }
        return out
    }

    static func sender(_ text: String) -> String {
        let lines = text.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        if let l = lines.first(where: { $0.lowercased().hasPrefix("from:") }) { return String(l.dropFirst(5)).trimmingCharacters(in: .whitespaces) }
        return String((lines.first ?? "").prefix(60))
    }

    // MARK: search (called on q)
    static let months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
    static let kindWords: [String: String] = ["screenshot": "screenshot", "screenshots": "screenshot", "photo": "image", "photos": "image",
                                              "picture": "image", "pictures": "image", "image": "image", "images": "image", "pdf": "pdf", "pdfs": "pdf",
                                              "video": "video", "videos": "video", "recording": "audio", "recordings": "audio", "audio": "audio",
                                              "memo": "audio", "zip": "archive", "zips": "archive"]
    static let filler: Set<String> = ["my", "me", "show", "find", "the", "a", "an", "of", "for", "with", "from", "in", "on", "at", "to", "about",
                                      "that", "this", "where", "is", "was", "what", "file", "files", "and", "or", "some", "any", "which", "those", "these", "it"]
    static let autoStacks: [(id: String, name: String, any: [String])] = [
        ("bills", "Bills & receipts", ["invoice", "receipt", "bill", "billing", "statement", "due", "official", "payment", "total"]),
        ("labs", "Lab results", ["hemoglobin", "creatinine", "platelet", "wbc", "hematocrit", "sodium", "potassium", "glucose", "urinalysis", "cholesterol", "result"]),
        ("travel", "Tickets & bookings", ["boarding", "booking", "itinerary", "reservation", "flight", "ticket", "check-in", "hotel"]),
        ("certs", "Certificates", ["certificate", "certify", "certification", "diploma", "license", "licence"]),
    ]

    private func matches(_ r: FileRec, stack: String) -> Bool {
        switch stack {
        case "", "all": return true
        case "screens": return r.kind == "screenshot"
        case "installers": return r.kind == "installer" || r.kind == "archive"
        default:
            guard let s = Self.autoStacks.first(where: { $0.id == stack }) else { return true }
            let hit = s.any.contains { w in Self.hasPrefix(r.words, w) }
            return stack == "bills" ? hit && !r.amounts.isEmpty : hit
        }
    }

    static func hasPrefix(_ sorted: [String], _ p: String) -> Bool {
        var lo = 0, hi = sorted.count
        while lo < hi { let mid = (lo + hi) / 2; if sorted[mid] < p { lo = mid + 1 } else { hi = mid } }
        return lo < sorted.count && sorted[lo].hasPrefix(p)
    }

    func search(_ o: [String: Any]) -> [String: Any] {
        let query = Self.fold(o["q"] as? String ?? "")
        var kindF = o["kind"] as? String ?? ""
        let folder = o["folder"] as? String ?? ""
        let stack = o["stack"] as? String ?? ""
        let ids = o["ids"] as? [String]
        let sort = o["sort"] as? String ?? "recent"
        var terms: [String] = []
        var monthF: Int? = nil, yearF: Int? = nil
        for t in query.components(separatedBy: CharacterSet.alphanumerics.inverted) where !t.isEmpty {
            if let k = Self.kindWords[t], kindF.isEmpty { kindF = k; continue }
            if let mi = Self.months.firstIndex(where: { $0 == t || (t.count >= 3 && $0.hasPrefix(t) && t.count < $0.count && Self.months.filter { $0.hasPrefix(t) }.count == 1 && t.count >= 3 && !Self.filler.contains(t) && t.count <= 4) }) { monthF = mi + 1; continue }
            if t.count == 4, let y = Int(t), y >= 1990, y <= 2100 { yearF = y; continue }
            if Self.filler.contains(t) { continue }
            terms.append(t)
        }
        let cal = Calendar.current
        func dateHit(_ r: FileRec) -> Bool {
            guard monthF != nil || yearF != nil else { return true }
            let all = [r.mtime] + r.dates
            return all.contains { ms in
                let c = cal.dateComponents([.year, .month], from: Date(timeIntervalSince1970: ms / 1000))
                return (monthF == nil || c.month == monthF) && (yearF == nil || c.year == yearF)
            }
        }
        var hits: [(FileRec, Double)] = []
        let idSet = ids.map(Set.init)
        for r in state.recs.values {
            if let s = idSet, !s.contains(r.id) { continue }
            if !kindF.isEmpty {
                if kindF == "document" { if !["pdf", "document", "text"].contains(r.kind) { continue } }
                else if kindF == "image" { if r.kind != "image" && r.kind != "screenshot" { continue } }
                else if r.kind != kindF { continue }
            }
            if !folder.isEmpty && !r.path.hasPrefix(folder + "/") { continue }
            if !matches(r, stack: stack) || !dateHit(r) { continue }
            var score = 0.0
            var ok = true
            let lname = Self.fold(r.name)
            for t in terms {
                let inName = lname.contains(t)
                let inWords = Self.hasPrefix(r.words, t)
                if !inName && !inWords { ok = false; break }
                score += (inName ? 6 : 0) + (inWords ? 3 : 0)
                if let lt = lowerText[r.id] { score += Double(min(lt.components(separatedBy: t).count - 1, 6)) * 0.5 }
            }
            if !ok { continue }
            hits.append((r, score))
        }
        let byHash = Dictionary(grouping: state.recs.values.filter { !$0.hash.isEmpty }, by: \.hash)
        switch sort {
        case "amount": hits.sort { ($0.0.amounts.max() ?? -1) > ($1.0.amounts.max() ?? -1) }
        case "printed": hits.sort { ($0.0.dates.first ?? 0) > ($1.0.dates.first ?? 0) }
        case "sender": hits.sort { $0.0.from.localizedCaseInsensitiveCompare($1.0.from) == .orderedAscending }
        case "name": hits.sort { $0.0.name.localizedStandardCompare($1.0.name) == .orderedAscending }
        default:
            if terms.isEmpty { hits.sort { $0.0.mtime > $1.0.mtime } }
            else { hits.sort { $0.1 != $1.1 ? $0.1 > $1.1 : $0.0.mtime > $1.0.mtime } }
        }
        // identical files collapse into one tile with a count
        var seenHash = Set<String>()
        var items: [[String: Any]] = []
        for (r, _) in hits {
            if !r.hash.isEmpty { if seenHash.contains(r.hash) { continue }; seenHash.insert(r.hash) }
            items.append(summary(r, dups: r.hash.isEmpty ? 1 : (byHash[r.hash]?.count ?? 1), terms: terms))
            if items.count >= 400 { break }
        }
        let stacks = Self.autoStacks.map { ["id": $0.id, "name": $0.name] } + [["id": "screens", "name": "Screenshots"], ["id": "installers", "name": "Zips & installers"]]
        return ["items": items, "total": hits.count, "count": state.recs.count, "stacks": stacks]
    }

    private func summary(_ r: FileRec, dups: Int, terms: [String]) -> [String: Any] {
        var snip = ""
        if let t = terms.first, let lt = lowerText[r.id], let rg = lt.range(of: t) {
            let start = lt.index(rg.lowerBound, offsetBy: -40, limitedBy: lt.startIndex) ?? lt.startIndex
            let end = lt.index(rg.upperBound, offsetBy: 80, limitedBy: lt.endIndex) ?? lt.endIndex
            let o = r.text
            if o.count == lt.count {
                let s = o.index(o.startIndex, offsetBy: lt.distance(from: lt.startIndex, to: start))
                let e = o.index(o.startIndex, offsetBy: lt.distance(from: lt.startIndex, to: end))
                snip = (start > lt.startIndex ? "…" : "") + o[s..<e].replacingOccurrences(of: "\n", with: " ") + (end < lt.endIndex ? "…" : "")
            }
        }
        if snip.isEmpty { snip = String(r.text.prefix(110)).replacingOccurrences(of: "\n", with: " ") }
        return ["id": r.id, "name": r.name, "path": r.path, "kind": r.kind, "size": r.size, "mtime": r.mtime, "dups": dups, "snip": snip,
                "amount": r.amounts.max() ?? 0, "printed": r.dates.first ?? 0, "from": r.from, "cloud": r.cloud, "zip": r.zip.count]
    }

    func item(_ id: String) -> [String: Any]? {
        guard let r = state.recs[id] else { return nil }
        var d = summary(r, dups: 1, terms: [])
        d["text"] = r.text
        d["dates"] = r.dates
        d["amounts"] = Array(Set(r.amounts)).sorted(by: >).prefix(8).map { $0 }
        d["zipList"] = Array(r.zip.prefix(200))
        d["ok"] = r.ok
        d["dupPaths"] = r.hash.isEmpty ? [] : state.recs.values.filter { $0.hash == r.hash && $0.id != r.id }.map(\.path)
        if r.phash != 0 {
            d["related"] = state.recs.values.filter { $0.id != r.id && $0.phash != 0 && $0.hash != r.hash && ($0.phash ^ r.phash).nonzeroBitCount <= 6 }
                .prefix(12).map { ["id": $0.id, "name": $0.name, "path": $0.path] }
        }
        return d
    }

    func path(_ id: String) -> String? { q.sync { state.recs[id]?.path } }

    func forget(_ id: String) {
        q.async { self.state.recs[id] = nil; self.lowerText[id] = nil; self.save(); self.changed() }
    }

    func reread(_ path: String) { q.async { if self.process(URL(fileURLWithPath: path)) { self.save(); self.changed() } } }
}
