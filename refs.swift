// BeSide — Med References data.
// • Renal dosing: built on this Mac from the user's own copy of The Renal Drug Handbook (PDF). Nothing from the book ships with
//   BeSide or leaves the Mac; the parsed monographs are stored in ~/Library/Application Support/BeSide/refs/renal.json.
// • LiverTox (NIDDK, copyright free): downloaded from NCBI's LitArch on request and indexed locally.
// • Sanford Guide: subscription content, so BeSide opens the official web edition in the panel instead of copying it.
import Cocoa
import PDFKit

enum Refs {
    static let dir: URL = {
        let d = Store.dir.appendingPathComponent("refs", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    static func file(_ name: String) -> URL { dir.appendingPathComponent("\(name).json") }

    static func status() -> [String: Any] {
        var out: [String: Any] = [:]
        for n in ["renal", "livertox"] {
            let f = file(n)
            if let a = try? FileManager.default.attributesOfItem(atPath: f.path), let m = meta(n) {
                out[n] = ["count": m["count"] ?? 0, "source": m["source"] ?? "", "date": ((a[.modificationDate] as? Date) ?? Date()).timeIntervalSince1970 * 1000]
            }
        }
        out["ltProgress"] = ltProgress
        return out
    }
    static func meta(_ n: String) -> [String: Any]? {
        guard let d = try? Data(contentsOf: dir.appendingPathComponent("\(n).meta.json")) else { return nil }
        return try? JSONSerialization.jsonObject(with: d) as? [String: Any]
    }
    static func writeMeta(_ n: String, _ m: [String: Any]) {
        if let d = try? JSONSerialization.data(withJSONObject: m) { try? d.write(to: dir.appendingPathComponent("\(n).meta.json")) }
    }
    static func load(_ name: String) -> String? {
        guard ["renal", "livertox"].contains(name) else { return nil }
        return try? String(contentsOf: file(name), encoding: .utf8)
    }

    // MARK: Renal Drug Handbook (two-column monographs, alphabetical, with a table of contents)
    static let headings: [(key: String, starts: [String])] = [
        ("clinical", ["Clinical use"]),
        ("normal", ["Dose in normal renal function"]),
        ("pk", ["Pharmacokinetics"]),
        ("metabolism", ["Metabolism"]),
        ("renal", ["Dose in renal impairment"]),
        ("rrt", ["Dose in patients undergoing renal", "Dose in patients undergoing"]),
        ("interactions", ["Important drug interactions"]),
        ("admin", ["Administration"]),
        ("other", ["Other information", "Other Information"]),
    ]

    static func importRenal(_ url: URL) -> [String: Any] {
        guard let doc = PDFDocument(url: url), doc.pageCount > 50 else { return ["error": "That file couldn't be opened as a PDF."] }
        // 1. table of contents: "Name . . . . 124"
        var toc: [(String, Int)] = []
        let tocRe = try! NSRegularExpression(pattern: "^(.+?)\\s?(?:\\.\\s?){3,}\\s*(\\d{1,4})\\s*$")
        var pending = ""
        for i in 0..<min(60, doc.pageCount) {
            guard let s = doc.page(at: i)?.string, s.contains(". . . .") || s.contains("....") else { continue }
            for raw in s.components(separatedBy: .newlines) {
                let line = raw.trimmingCharacters(in: .whitespaces)
                if line.isEmpty || line.hasPrefix("Contents") || line.hasSuffix("Contents") { continue }
                let ns = line as NSString
                if let m = tocRe.firstMatch(in: line, range: NSRange(location: 0, length: ns.length)) {
                    var name = ns.substring(with: m.range(at: 1)).trimmingCharacters(in: CharacterSet(charactersIn: " ."))
                    if !pending.isEmpty { name = pending + " " + name; pending = "" }
                    if let p = Int(ns.substring(with: m.range(at: 2))) { toc.append((name, p)) }
                } else if line.count < 60, !line.contains(". .") {
                    pending = pending.isEmpty ? line : pending + " " + line   // entry wrapped onto two lines
                }
            }
        }
        toc = toc.filter { $0.1 > 0 }
        guard toc.count > 100 else { return ["error": "This doesn't look like The Renal Drug Handbook (no drug index found)."] }
        // 2. printed page → PDF page offset: find the page whose top line names the first entries
        func norm(_ s: String) -> String { s.lowercased().filter { $0.isLetter } }
        var offset: Int? = nil
        let probes = [toc[0], toc[toc.count / 3], toc[toc.count / 2]]
        for off in 0..<80 {
            let hits = probes.filter { (name, p) in
                guard p + off - 1 < doc.pageCount, let s = doc.page(at: p + off - 1)?.string else { return false }
                return norm(String(s.prefix(160))).contains(norm(name).prefix(18))
            }.count
            if hits >= 2 { offset = off; break }
        }
        guard let off = offset else { return ["error": "Couldn't match the index to the pages."] }
        // 3. monographs
        var out: [[String: Any]] = []
        let ordered = toc.sorted { $0.1 < $1.1 }
        for (k, entry) in ordered.enumerated() {
            let start = entry.1
            var end = k + 1 < ordered.count ? ordered[k + 1].1 - 1 : start
            if k + 1 < ordered.count, ordered[k + 1].1 == start { end = start } // two short monographs on one page
            end = min(max(end, start), start + 5)
            var text = ""
            for p in start...end {
                guard let page = doc.page(at: p + off - 1) else { continue }
                text += columns(page, drop: entry.0) + "\n"
            }
            if ordered.count > k + 1, ordered[k + 1].1 == start {
                // shared page: keep only this monograph's part
                if let r = text.range(of: ordered[k + 1].0) { text = String(text[..<r.lowerBound]) }
            }
            if k > 0, ordered[k - 1].1 == start, let r = text.range(of: entry.0) { text = String(text[r.upperBound...]) }
            let secs = sections(text)
            guard secs.count >= 2 else { continue }
            out.append(["name": entry.0, "page": start, "s": secs])
        }
        guard !out.isEmpty, let data = try? JSONSerialization.data(withJSONObject: out) else { return ["error": "No monographs could be read."] }
        try? data.write(to: file("renal"), options: [.atomic, .completeFileProtection])
        writeMeta("renal", ["count": out.count, "source": url.lastPathComponent])
        return ["count": out.count]
    }

    /// Left column then right column, minus the running header, the alphabet tab and the drug title.
    static func columns(_ page: PDFPage, drop title: String) -> String {
        let b = page.bounds(for: .cropBox)
        let mid = b.midX
        let top = b.maxY - 34 // running header strip
        func grab(_ r: NSRect) -> String { page.selection(for: r)?.string ?? "" }
        let left = grab(NSRect(x: b.minX + 20, y: b.minY + 20, width: mid - b.minX - 20, height: top - b.minY - 20))
        let right = grab(NSRect(x: mid, y: b.minY + 20, width: b.maxX - mid - 20, height: top - b.minY - 20))
        let t = title.lowercased()
        func clean(_ s: String) -> String {
            s.components(separatedBy: .newlines).filter { l in
                let x = l.trimmingCharacters(in: .whitespaces)
                if x.count == 1, x.first?.isUppercase == true { return false }     // alphabet tab
                // running header ("Gentamicin 479" / "480 Gentamicin")
                let bare = x.trimmingCharacters(in: CharacterSet.decimalDigits.union(.whitespaces)).lowercased()
                if bare == t, x.rangeOfCharacter(from: .decimalDigits) != nil { return false }
                if x.count > 2, x.count <= title.count + 2, t.contains(x.lowercased()) { return false } // title fragments
                return true
            }.joined(separator: "\n")
        }
        return clean(left) + "\n" + clean(right)
    }

    static func sections(_ text: String) -> [String: String] {
        var out: [String: String] = [:]
        var cur: String? = nil
        var buf: [String] = []
        func flush() { if let c = cur { out[c] = ((out[c].map { $0 + "\n" }) ?? "") + buf.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines) }; buf = [] }
        for raw in text.components(separatedBy: .newlines) {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.isEmpty { continue }
            // the first heading can share a line with the drug title ("Adefovir dipivoxil Clinical use")
            if cur == nil, let r = line.range(of: "Clinical use"), line.count <= 90 {
                flush(); cur = "clinical"
                let rest = line[r.upperBound...].trimmingCharacters(in: .whitespaces)
                if !rest.isEmpty { buf.append(rest) }
                continue
            }
            if let h = headings.first(where: { h in h.starts.contains { line.hasPrefix($0) && line.count <= $0.count + 22 } }) {
                flush(); cur = h.key
                continue
            }
            if cur == "rrt", line == "replacement therapies" { continue }
            buf.append(line)
        }
        flush()
        return out.filter { !$0.value.isEmpty }
    }

    // MARK: LiverTox (NCBI LitArch bulk file, ~200 MB download, indexed to a few MB)
    static var ltProgress: Double = -1
    static var ltTask: URLSessionDownloadTask?
    static var ltObs: NSKeyValueObservation?
    static let ltURL = URL(string: "https://ftp.ncbi.nlm.nih.gov/pub/litarch/29/31/livertox_NBK547852.tar.gz")!
    static let ltList = URL(string: "https://ftp.ncbi.nlm.nih.gov/pub/litarch/file_list.csv")!

    static func downloadLiverTox(_ done: @escaping ([String: Any]) -> Void) {
        guard ltTask == nil else { done(["busy": true]); return }
        ltProgress = 0
        // the archive path can change when NCBI updates it, so look it up first
        URLSession.shared.dataTask(with: ltList) { data, _, _ in
            var src = ltURL
            if let d = data, let s = String(data: d, encoding: .utf8),
               let line = s.split(separator: "\n").first(where: { $0.contains("NBK547852") }),
               let path = line.split(separator: ",").first {
                src = URL(string: "https://ftp.ncbi.nlm.nih.gov/pub/litarch/" + path) ?? ltURL
            }
            let t = URLSession.shared.downloadTask(with: src) { tmp, _, err in
                defer { ltTask = nil; ltObs = nil }
                guard let tmp = tmp, err == nil else { ltProgress = -1; DispatchQueue.main.async { done(["error": "Download failed."]) }; return }
                let work = FileManager.default.temporaryDirectory.appendingPathComponent("livertox-\(UUID().uuidString)", isDirectory: true)
                try? FileManager.default.createDirectory(at: work, withIntermediateDirectories: true)
                let tgz = work.appendingPathComponent("lt.tar.gz")
                try? FileManager.default.moveItem(at: tmp, to: tgz)
                ltProgress = 1
                _ = FilesIndex.run("/usr/bin/tar", ["-xzf", tgz.path, "-C", work.path, "--include", "*.nxml"], timeout: 600)
                let r = indexLiverTox(work)
                try? FileManager.default.removeItem(at: work)
                ltProgress = -1
                DispatchQueue.main.async { done(r) }
            }
            ltObs = t.progress.observe(\.fractionCompleted) { p, _ in ltProgress = min(0.99, p.fractionCompleted) }
            ltTask = t
            t.resume()
        }.resume()
    }

    static func strip(_ s: String) -> String {
        var x = s.replacingOccurrences(of: "<xref[^>]*>.*?</xref>", with: "", options: .regularExpression)
        x = x.replacingOccurrences(of: "</p>|<break/>|</list-item>", with: "\n", options: .regularExpression)
        x = x.replacingOccurrences(of: "<[^>]+>", with: "", options: .regularExpression)
        return decode(x).replacingOccurrences(of: "[ \\t]+", with: " ", options: .regularExpression)
            .replacingOccurrences(of: "\\n\\s*\\n+", with: "\n", options: .regularExpression).trimmingCharacters(in: .whitespacesAndNewlines)
    }
    static func decode(_ s: String) -> String { s.replacingOccurrences(of: "&amp;", with: "&").replacingOccurrences(of: "&lt;", with: "<").replacingOccurrences(of: "&gt;", with: ">").replacingOccurrences(of: "&quot;", with: "\"") }
    static func unescapeHex(_ s: String) -> String {
        let re = try! NSRegularExpression(pattern: "&#x([0-9a-fA-F]+);")
        let ns = s as NSString
        var out = "", last = 0
        for m in re.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
            out += ns.substring(with: NSRange(location: last, length: m.range.location - last))
            if let v = UInt32(ns.substring(with: m.range(at: 1)), radix: 16), let u = Unicode.Scalar(v) { out.unicodeScalars.append(u) }
            last = m.range.location + m.range.length
        }
        return out + ns.substring(from: last)
    }

    static func section(_ xml: String, _ title: String) -> String {
        guard let r = xml.range(of: "<title>\(title)</title>") else { return "" }
        let rest = xml[r.upperBound...]
        let end = [rest.range(of: "<sec ")?.lowerBound, rest.range(of: "</sec>")?.lowerBound].compactMap { $0 }.min() ?? rest.endIndex
        return strip(String(rest[..<end]))
    }

    static func indexLiverTox(_ work: URL) -> [String: Any] {
        guard let e = FileManager.default.enumerator(at: work, includingPropertiesForKeys: nil) else { return ["error": "Nothing to index."] }
        var out: [[String: Any]] = []
        let scoreRe = try! NSRegularExpression(pattern: "Likelihood score:?\\s*([A-EX](?:\\[[A-Z]\\])?)\\s*(\\([^)]{0,160}\\))?")
        for case let u as URL in e where u.pathExtension == "nxml" {
            guard var xml = try? String(contentsOf: u, encoding: .utf8) else { continue }
            xml = unescapeHex(xml)
            guard let tr = xml.range(of: "<book-part-meta>"), let t1 = xml.range(of: "<title>", range: tr.upperBound..<xml.endIndex),
                  let t2 = xml.range(of: "</title>", range: t1.upperBound..<xml.endIndex) else { continue }
            let title = strip(String(xml[t1.upperBound..<t2.lowerBound]))
            let id = u.deletingPathExtension().lastPathComponent
            let hep = section(xml, "Hepatotoxicity")
            let ns = hep as NSString
            var score = "", scoreText = ""
            if let m = scoreRe.firstMatch(in: hep, range: NSRange(location: 0, length: ns.length)) {
                score = ns.substring(with: m.range(at: 1))
                if m.range(at: 2).location != NSNotFound { scoreText = ns.substring(with: m.range(at: 2)).trimmingCharacters(in: CharacterSet(charactersIn: "()")) }
            }
            var cls = ""
            if let r = xml.range(of: "Drug Class:") {
                let tail = String(xml[r.upperBound...].prefix(600))
                cls = strip(String(tail.prefix(while: { $0 != "\n" }))).components(separatedBy: "\n").first ?? ""
                if let cut = tail.range(of: "</p>") { cls = strip(String(tail[..<cut.lowerBound])) }
            }
            let entry: [String: Any] = [
                "id": id, "name": title, "score": score, "scoreText": scoreText, "cls": cls,
                "intro": String(section(xml, "Introduction").prefix(1600)),
                "hep": String(hep.prefix(3000)),
                "mech": String(section(xml, "Mechanism of Injury").prefix(1200)),
                "outcome": String(section(xml, "Outcome and Management").prefix(1600)),
                "url": "https://www.ncbi.nlm.nih.gov/books/n/livertox/\(id)/",
            ]
            out.append(entry)
        }
        out.sort { ($0["name"] as? String ?? "").localizedCaseInsensitiveCompare($1["name"] as? String ?? "") == .orderedAscending }
        guard !out.isEmpty, let data = try? JSONSerialization.data(withJSONObject: out) else { return ["error": "No LiverTox records were found."] }
        try? data.write(to: file("livertox"), options: .atomic)
        writeMeta("livertox", ["count": out.count, "source": "NCBI LitArch"])
        return ["count": out.count]
    }
}
