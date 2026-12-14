// BeSide — Med References data.
// • Renal dosing: built on this Mac from the user's own copy of The Renal Drug Handbook (PDF). Nothing from the book ships with
//   BeSide or leaves the Mac; the parsed monographs are stored in ~/Library/Application Support/BeSide/refs/renal.json.
// • LiverTox (NIDDK, copyright free): downloaded from NCBI's LitArch on request and indexed locally.
// • Sanford Guide: subscription content. With the user's own PDF, BeSide keeps only an index on this Mac (table names, drug
//   names and which page each word is on) and shows pages from the user's file; no text from the guide is stored or shown.
//   Without the PDF, the Sanford button opens the official web edition in the panel.
import Cocoa
import PDFKit
import Vision

enum Refs {
    static let dir: URL = {
        let d = ProcessInfo.processInfo.environment["BESIDE_REFS_DIR"].map { URL(fileURLWithPath: $0, isDirectory: true) } // developer aid
            ?? Store.dir.appendingPathComponent("refs", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }()
    static func file(_ name: String) -> URL { dir.appendingPathComponent("\(name).json") }

    static func status() -> [String: Any] {
        var out: [String: Any] = [:]
        for n in ["renal", "livertox", "sanford"] {
            let f = file(n)
            if let a = try? FileManager.default.attributesOfItem(atPath: f.path), let m = meta(n) {
                if n == "sanford" && (m["v"] as? Int) != 2 { continue } // an older text dump is ignored until the PDF is imported again
                var e: [String: Any] = ["count": m["count"] ?? 0, "source": m["source"] ?? "", "date": ((a[.modificationDate] as? Date) ?? Date()).timeIntervalSince1970 * 1000]
                if n == "sanford" {
                    let p = m["file"] as? String ?? ""
                    e["file"] = p; e["missing"] = !FileManager.default.fileExists(atPath: p)
                    e["tables"] = m["tables"] ?? 0; e["drugs"] = m["drugs"] ?? 0
                }
                out[n] = e
            }
        }
        out["ltProgress"] = ltProgress
        out["sfProgress"] = sfProgress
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
        guard ["renal", "livertox", "sanford"].contains(name) else { return nil }
        if name == "sanford" && (meta("sanford")?["v"] as? Int) != 2 { return nil }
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

// MARK: - Sanford Guide: an index of the user's own PDF
// Kept: table numbers and names, the drug names found on each page, and a word -> pages index. Not kept: any text of the guide.
// Pages are shown from the user's PDF file in a PDF viewer inside the panel.
extension Refs {
    static var sfProgress: Double = -1

    /// Table names (52nd ed.), used when the PDF's own heading can't be read cleanly.
    static let sfTables: [String: (String, String)] = [
        "1": ("Clinical Approach to Initial Choice of Antimicrobial Therapy", "clinical"), "2": ("Recommended Antimicrobial Agents Against Selected Bacteria", "bacteria"),
        "3": ("Suggested Duration of Antibiotic Therapy", "duration"), "4A": ("Antibacterial Activity Spectra", "spectra"), "4B": ("Antifungal Activity Spectra", "spectra"),
        "4C": ("Antiviral Activity Spectra", "spectra"), "5A": ("Multidrug-resistant Gram-positive Bacteria", "resistant"), "5B": ("ESBL-producing Enterobacterales", "resistant"),
        "5C": ("Carbapenem-resistant Enterobacterales", "resistant"), "5D": ("Highly resistant Pseudomonas aeruginosa", "resistant"), "5E": ("Resistant A. baumannii and S. maltophilia", "resistant"),
        "6": ("Management of S. aureus Infections", "clinical"), "7": ("Antibiotic Hypersensitivity and Desensitization", "safety"), "8": ("Pregnancy Risk and Safety in Lactation", "safety"),
        "9A": ("Pharmacologic Features of Antimicrobial Agents", "pharmacology"), "9B": ("Pharmacodynamics of Antibacterials", "pharmacology"), "9C": ("Enzyme- and Transporter-mediated Interactions", "pharmacology"),
        "10A": ("Antibiotic Dosage and Side Effects", "dosing"), "10B": ("Photosensitivity", "safety"), "10C": ("Aminoglycoside Dosing", "dosing"), "10D": ("Prolonged or Continuous Infusion Dosing", "dosing"),
        "10E": ("Inhaled Antibiotics", "dosing"), "10F": ("Dosing on ECMO", "dosing"), "10G": ("QTc Prolongation", "safety"), "11A": ("Treatment of Fungal Infections", "clinical"),
        "11B": ("Antifungal Drugs: Dosage and Adverse Effects", "dosing"), "12A": ("Treatment of Mycobacterial Infections", "clinical"), "12B": ("Antimycobacterial Drug Dosing", "dosing"),
        "13A": ("Treatment of Parasitic Infections", "clinical"), "13B": ("Antiparasitic Drug Dosing", "dosing"), "13C": ("Parasites that Cause Eosinophilia", "clinical"), "13D": ("Sources of Hard-to-find Antiparasitic Drugs", "reference"),
        "14A": ("Antiviral Therapy", "clinical"), "14B": ("Antiviral Drugs (non-HIV)", "dosing"), "14C": ("Antiretroviral Therapy for HIV", "clinical"), "14D": ("Antiretroviral Drugs: Adverse Effects", "dosing"),
        "14E": ("Hepatitis A and B Treatment", "clinical"), "14F": ("Hepatitis C Treatment", "clinical"), "15A": ("Prophylaxis for Selected Bacterial Infections", "prophylaxis"), "15B": ("Surgical Antibiotic Prophylaxis", "prophylaxis"),
        "15C": ("Endocarditis Prophylaxis", "prophylaxis"), "15D": ("Post-exposure Prophylaxis: HIV, Hepatitis B and C", "prophylaxis"), "15E": ("Prophylaxis in Transplant Recipients", "prophylaxis"),
        "16": ("Pediatric Dosing", "dosing"), "17A": ("Dosing in Renal Impairment", "renal"), "17B": ("No Renal Dose Adjustment Needed", "renal"), "17C": ("Dosing in Obesity", "dosing"),
        "17D": ("No Obesity Dose Adjustment Needed", "dosing"), "18": ("Dosing in Hepatic Disease", "hepatic"), "19": ("Treatment of CAPD Peritonitis", "clinical"), "20A": ("Tetanus Prophylaxis", "prophylaxis"),
        "20B": ("Rabies Post-exposure Prophylaxis", "prophylaxis"), "21": ("Directory of Resources", "reference"), "22": ("Anti-infective Drug–Drug Interactions", "interactions"), "23": ("Generic and Trade Names", "names"),
    ]

    /// Anti-infectives to look for, on top of the drug names in the renal and LiverTox indexes.
    static let antimicrobials = """
    Amikacin,Amoxicillin,Amoxicillin-clavulanate,Ampicillin,Ampicillin-sulbactam,Azithromycin,Aztreonam,Bacitracin,Bedaquiline,Benzathine penicillin,Cefaclor,Cefadroxil,Cefazolin,Cefdinir,Cefepime,Cefiderocol,Cefixime,Cefotaxime,Cefotetan,Cefoxitin,Cefpodoxime,Cefprozil,Ceftaroline,Ceftazidime,Ceftazidime-avibactam,Ceftolozane-tazobactam,Ceftriaxone,Cefuroxime,Cephalexin,Chloramphenicol,Ciprofloxacin,Clarithromycin,Clindamycin,Clofazimine,Colistin,Cotrimoxazole,Trimethoprim-sulfamethoxazole,Dalbavancin,Daptomycin,Delafloxacin,Dicloxacillin,Doxycycline,Eravacycline,Ertapenem,Erythromycin,Ethambutol,Ethionamide,Fidaxomicin,Flucloxacillin,Fosfomycin,Fusidic acid,Gentamicin,Imipenem,Imipenem-relebactam,Isoniazid,Lefamulin,Levofloxacin,Linezolid,Meropenem,Meropenem-vaborbactam,Methenamine,Metronidazole,Minocycline,Moxifloxacin,Mupirocin,Nafcillin,Nitrofurantoin,Ofloxacin,Omadacycline,Oritavancin,Oxacillin,Penicillin,Piperacillin-tazobactam,Plazomicin,Polymyxin B,Pretomanid,Pyrazinamide,Quinupristin-dalfopristin,Rifabutin,Rifampin,Rifampicin,Rifapentine,Rifaximin,Secnidazole,Streptomycin,Sulbactam-durlobactam,Tedizolid,Teicoplanin,Telavancin,Tetracycline,Tigecycline,Tinidazole,Tobramycin,Trimethoprim,Vancomycin,Sulfadiazine,Dapsone,Cycloserine,Aminosalicylic acid,Amphotericin B,Anidulafungin,Caspofungin,Micafungin,Rezafungin,Fluconazole,Itraconazole,Isavuconazonium,Isavuconazole,Posaconazole,Voriconazole,Flucytosine,Griseofulvin,Terbinafine,Ibrexafungerp,Nystatin,Clotrimazole,Acyclovir,Valacyclovir,Famciclovir,Ganciclovir,Valganciclovir,Foscarnet,Cidofovir,Letermovir,Maribavir,Oseltamivir,Zanamivir,Peramivir,Baloxavir,Remdesivir,Nirmatrelvir,Molnupiravir,Ribavirin,Tecovirimat,Entecavir,Tenofovir,Tenofovir alafenamide,Tenofovir disoproxil,Lamivudine,Emtricitabine,Abacavir,Zidovudine,Efavirenz,Rilpivirine,Doravirine,Etravirine,Nevirapine,Dolutegravir,Bictegravir,Raltegravir,Elvitegravir,Cabotegravir,Darunavir,Atazanavir,Lopinavir,Ritonavir,Cobicistat,Maraviroc,Lenacapavir,Fostemsavir,Ibalizumab,Sofosbuvir,Ledipasvir,Velpatasvir,Voxilaprevir,Glecaprevir,Pibrentasvir,Elbasvir,Grazoprevir,Albendazole,Mebendazole,Ivermectin,Praziquantel,Pyrantel,Niclosamide,Nitazoxanide,Artemether,Artemether-lumefantrine,Artesunate,Atovaquone,Atovaquone-proguanil,Chloroquine,Hydroxychloroquine,Mefloquine,Primaquine,Tafenoquine,Quinine,Quinidine,Pentamidine,Miltefosine,Benznidazole,Nifurtimox,Paromomycin,Iodoquinol,Diethylcarbamazine,Triclabendazole,Pyrimethamine,Leucovorin,Bezlotoxumab,Palivizumab,Nirsevimab
    """.split(separator: ",").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// Things in the LiverTox / renal lists that are ordinary words in an antibiotic guide.
    static let notDrugs: Set<String> = ["iron", "zinc", "oxygen", "alcohol", "water", "salt", "tea", "green tea", "coffee", "glucose", "dextrose", "saline", "heparin flush", "vitamin", "vitamins", "protein", "bile", "food", "milk", "sugar", "honey", "garlic", "ginger", "aloe", "copper", "silver", "gold", "lead", "arsenic", "carbon", "sulfur", "general", "overview", "antibiotics", "antiviral", "antifungal"]
    static let stop: Set<String> = ["the", "and", "for", "with", "not", "are", "see", "use", "may", "from", "that", "this", "have", "has", "was", "were", "been", "also", "than", "then", "into", "when", "who", "per", "but", "can", "its", "all", "any", "one", "two", "other", "only", "such", "more", "most", "some", "each", "which", "after", "before", "over", "under", "there", "their", "these", "those", "will", "should", "would", "could", "does", "did", "had", "you", "our", "his", "her", "they", "them", "what", "where", "why", "how"]
    static let shortOK: Set<String> = ["tb", "hd", "pd", "gi", "cf", "ra", "uc"]

    static let saltRe = try! NSRegularExpression(pattern: "\\b(hydrochloride|hcl|sodium|potassium|calcium|magnesium|maleate|mesilate|mesylate|tartrate|succinate|fumarate|citrate|phosphate|sulfate|sulphate|acetate|besilate|besylate|bromide|chloride|dipivoxil|disoproxil|fosamil|medoxomil|cilexetil|etexilate|dihydrate|monohydrate|trihydrate|hyclate|pivoxil|axetil|lysine|hydrobromide|dipropionate|propionate|valerate|furoate|lmwh|oral|parenteral|iv|im)\\b")
    /// Same as key() in refs.js, so the panel can look a drug up by the names it already uses.
    static func drugKey(_ s: String) -> String {
        var t = s.lowercased().replacingOccurrences(of: "\\(.*?\\)", with: " ", options: .regularExpression)
        t = saltRe.stringByReplacingMatches(in: t, range: NSRange(t.startIndex..., in: t), withTemplate: " ")
        return t.replacingOccurrences(of: "[^a-z0-9]+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
    }
    static func flat(_ s: String) -> String {
        " " + s.lowercased().replacingOccurrences(of: "[^a-z0-9]+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces) + " "
    }
    static func cleanTitle(_ s: String) -> String {
        let t = s.replacingOccurrences(of: "[^A-Za-z &,/\\-]", with: " ", options: .regularExpression)
            .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression).trimmingCharacters(in: CharacterSet(charactersIn: " -,/&"))
        guard t.filter({ $0.isLetter }).count >= 8 else { return "" }
        return String(t.prefix(70)).capitalized
    }
    /// A page's text; scanned pages without a text layer are read with on-device OCR.
    static func pageText(_ p: PDFPage) -> String {
        let s = p.string ?? ""
        if s.unicodeScalars.filter({ CharacterSet.letters.contains($0) }).count >= 150 { return s }
        let b = p.bounds(for: .mediaBox)
        let scale = 2200 / max(b.width, b.height, 1)
        let img = p.thumbnail(of: NSSize(width: b.width * scale, height: b.height * scale), for: .mediaBox)
        guard let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return s }
        let o = FilesIndex.recognize(cg)
        return o.count > s.count ? o : s
    }

    static func importSanford(_ url: URL) -> [String: Any] {
        guard let doc = PDFDocument(url: url), doc.pageCount > 0 else { return ["error": "That file couldn't be opened as a PDF."] }
        if doc.isLocked { return ["error": "That PDF is password-protected. Remove the password in Preview, then import it again."] }
        sfProgress = 0
        defer { sfProgress = -1 }
        let n = doc.pageCount

        // Drug names to look for
        var vocab: [String: String] = [:] // key -> display name
        func addName(_ name: String) {
            let k = drugKey(name)
            guard k.count >= 4, k.count <= 40, !notDrugs.contains(k), vocab[k] == nil else { return }
            vocab[k] = name.replacingOccurrences(of: "\\s*\\(.*?\\)", with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces)
        }
        antimicrobials.forEach(addName)
        for src in ["renal", "livertox"] {
            if let d = try? Data(contentsOf: file(src)), let arr = (try? JSONSerialization.jsonObject(with: d)) as? [[String: Any]] {
                for r in arr { if let nm = r["name"] as? String { addName(nm) } }
            }
        }
        let single = vocab.keys.filter { !$0.contains(" ") }
        let multi = vocab.keys.filter { $0.contains(" ") }

        // Running headers look like "TABLE 10A" (headings are in capitals; references in the text are "Table 10A")
        let headerRe = try! NSRegularExpression(pattern: "TABLE\\s*(\\d{1,2})\\s?([A-H])?(?![0-9A-Za-z])([^\\n]*)")
        var pageTable = [Int](repeating: -1, count: n)
        var tables: [[String: Any]] = []
        var tableIdx: [String: Int] = [:]
        var drugPages: [String: [[Int]]] = [:]
        var kw: [String: Set<Int>] = [:]
        var wordTotal: [String: Int] = [:]
        var offsets: [Int: Int] = [:]
        var head = ""
        var cur = -1
        for i in 0..<n {
            autoreleasepool {
                guard let p = doc.page(at: i) else { return }
                let s = pageText(p)
                if i < 8 { head += String(s.prefix(4000)) + "\n" }
                let ns = s as NSString
                var found: NSTextCheckingResult?
                for r in [NSRange(location: 0, length: min(320, ns.length)), NSRange(location: max(0, ns.length - 200), length: min(200, ns.length))] {
                    if let m = headerRe.firstMatch(in: s, range: r) { found = m; break }
                }
                if let m = found {
                    let id = ns.substring(with: m.range(at: 1)) + (m.range(at: 2).location != NSNotFound ? ns.substring(with: m.range(at: 2)) : "")
                    if let ti = tableIdx[id] { cur = ti } else {
                        var title = sfTables[id]?.0 ?? ""
                        if title.isEmpty, m.range(at: 3).location != NSNotFound { title = cleanTitle(ns.substring(with: m.range(at: 3))) }
                        tables.append(["t": id, "T": title, "c": sfTables[id]?.1 ?? "", "a": i, "b": i])
                        cur = tables.count - 1; tableIdx[id] = cur
                    }
                }
                if cur >= 0 { pageTable[i] = cur; tables[cur]["b"] = max(tables[cur]["b"] as? Int ?? i, i) }
                // printed page number: a line that is only a number, at the top or bottom of the page
                let lines = s.split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
                for l in Array(lines.prefix(2)) + Array(lines.suffix(2)) {
                    if l.count <= 4, let v = Int(l), v > 0 { offsets[v - i, default: 0] += 1; break }
                }
                // words and drug names
                let f = flat(s)
                var freq: [String: Int] = [:]
                for w in f.split(separator: " ") where w.count >= 2 && w.count <= 30 { freq[String(w), default: 0] += 1 }
                for (w, c) in freq where (w.count >= 3 || shortOK.contains(w)) && !stop.contains(w) && w.contains(where: { $0.isLetter }) {
                    kw[w, default: []].insert(i); wordTotal[w, default: 0] += c
                }
                for k in single { if let c = freq[k] { drugPages[k, default: []].append([i, c]) } }
                for k in multi {
                    let c = f.components(separatedBy: " " + k + " ").count - 1
                    if c > 0 { drugPages[k, default: []].append([i, c]) }
                }
            }
            sfProgress = Double(i + 1) / Double(n)
        }
        // A "drug" found on most pages is an ordinary word; one-off OCR noise is dropped from the word index.
        let limit = n < 10 ? n : max(8, n * 6 / 10)
        var drugs: [String: Any] = [:]
        for (k, ps) in drugPages where ps.count <= limit { drugs[k] = ["n": vocab[k] ?? k, "p": ps] }
        var words: [String: [Int]] = [:]
        for (w, ps) in kw where (wordTotal[w] ?? 0) >= 2 || (w.count >= 4 && w.allSatisfy({ $0.isLetter })) { words[w] = ps.sorted() }
        guard !drugs.isEmpty || !words.isEmpty else { return ["error": "No text could be read from that PDF."] }
        let best = offsets.max { $0.value < $1.value }
        let off: Any = (best.map { $0.value >= max(3, n / 20) } ?? false) ? best!.key : NSNull()
        var edition = ""
        if let m = try? NSRegularExpression(pattern: "\\b(\\d{2})\\s?(st|nd|rd|th)\\s+(?:ed\\b|edition)", options: .caseInsensitive).firstMatch(in: head, range: NSRange(head.startIndex..., in: head)),
           let r1 = Range(m.range(at: 1), in: head), let r2 = Range(m.range(at: 2), in: head) { edition = "\(head[r1])\(head[r2].lowercased()) ed." }
        let name = head.range(of: "sanford", options: .caseInsensitive) != nil ? "Sanford Guide" : url.deletingPathExtension().lastPathComponent
        let out: [String: Any] = ["v": 2, "name": name, "edition": edition, "file": url.path, "n": n, "off": off, "tables": tables, "pt": pageTable, "drugs": drugs, "kw": words]
        guard let data = try? JSONSerialization.data(withJSONObject: out) else { return ["error": "The index couldn't be saved."] }
        try? data.write(to: file("sanford"), options: .atomic)
        writeMeta("sanford", ["v": 2, "count": n, "tables": tables.count, "drugs": drugs.count, "source": edition.isEmpty ? name : "\(name), \(edition)", "file": url.path])
        return ["count": n, "tables": tables.count, "drugs": drugs.count]
    }
}

// MARK: - In-panel PDF page viewer
final class KeyPDFView: PDFView {
    var onEscape: (() -> Void)?
    var onRotate: (() -> Void)?
    override func keyDown(with e: NSEvent) {
        if e.keyCode == 53 || (e.keyCode == 33 && e.modifierFlags.contains(.command)) { onEscape?(); return } // Esc, ⌘[
        if e.keyCode == 15 && e.modifierFlags.contains(.command) { onRotate?(); return } // ⌘R
        if e.modifierFlags.contains(.command) {
            switch e.keyCode {
            case 24: zoomIn(nil); return                      // ⌘+ (⌘=)
            case 27: zoomOut(nil); return                     // ⌘−
            case 29: autoScales = true; return                // ⌘0 fit to width
            default: break
            }
        }
        super.keyDown(with: e)
    }
}

final class PDFRefView: NSView {
    let pdf = KeyPDFView()
    private(set) var path = ""
    var onBack: (() -> Void)?
    private var cap: NSButton!
    private var oriented = Set<Int>() // pages already turned upright (or turned by hand)
    private var rotGen = 0

    // MARK: Autorotation
    /// The /Rotate value that shows this page with its text reading left to right, from the text layer; nil if unclear.
    /// Works in page space, so it doesn't depend on the rotation the PDF already has.
    static func upright(_ p: PDFPage) -> Int? {
        guard let sel = p.selection(for: p.bounds(for: .mediaBox)) else { return nil }
        var tall = 0, wide = 0, up = 0, down = 0, right = 0, left = 0
        for l in sel.selectionsByLine() {
            let b = l.bounds(for: p)
            guard b.width > 1, b.height > 1 else { continue }
            if b.height > b.width * 1.6 && b.height > 12 {
                tall += 1
                let lo = p.characterIndex(at: NSPoint(x: b.midX, y: b.minY + 2)), hi = p.characterIndex(at: NSPoint(x: b.midX, y: b.maxY - 2))
                if lo >= 0, hi >= 0, lo != hi { if lo < hi { up += 1 } else { down += 1 } }
            } else if b.width > b.height * 1.6 && b.width > 12 {
                wide += 1
                let a = p.characterIndex(at: NSPoint(x: b.minX + 2, y: b.midY)), z = p.characterIndex(at: NSPoint(x: b.maxX - 2, y: b.midY))
                if a >= 0, z >= 0, a != z { if a < z { right += 1 } else { left += 1 } }
            }
        }
        if tall >= 4 && tall > wide * 2 {
            if up >= 3 && up > down * 2 { return 90 }   // reads bottom to top: turn clockwise
            if down >= 3 && down > up * 2 { return 270 } // reads top to bottom: turn counter-clockwise
            return nil
        }
        if wide >= 4 && wide > tall * 2 {
            if right >= 3 && right > left * 2 { return 0 }
            if left >= 3 && left > right * 2 { return 180 }
        }
        return nil
    }
    /// For pages without a text layer: read the page with on-device OCR in each orientation and keep the one that reads best.
    static func uprightByOCR(_ p: PDFPage) -> Int? {
        guard let ref = p.pageRef else { return nil }
        let box = ref.getBoxRect(.mediaBox)
        let scale = 1600 / max(box.width, box.height, 1)
        let w = Int(box.width * scale), h = Int(box.height * scale)
        guard w > 0, h > 0, let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        ctx.setFillColor(.white); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
        ctx.scaleBy(x: scale, y: scale); ctx.translateBy(x: -box.minX, y: -box.minY)
        ctx.drawPDFPage(ref) // page space, without the PDF's own /Rotate
        guard let img = ctx.makeImage() else { return nil }
        var best: (Int, Double)? = nil, base = 0.0
        for (o, rot) in [(CGImagePropertyOrientation.up, 0), (.right, 90), (.left, 270), (.down, 180)] {
            let req = VNRecognizeTextRequest()
            req.recognitionLevel = .fast
            req.usesLanguageCorrection = false
            try? VNImageRequestHandler(cgImage: img, orientation: o, options: [:]).perform([req])
            let score = (req.results ?? []).reduce(0.0) { s, r in s + Double(r.topCandidates(1).first.map { Float($0.string.count) * $0.confidence } ?? 0) }
            if rot == 0 { base = score }
            if score > (best?.1 ?? 0) { best = (rot, score) }
        }
        guard let b = best, b.1 >= 40, b.0 == 0 || b.1 > base * 1.5 else { return nil }
        return b.0
    }
    /// Turn one page upright now (used for the page being opened and its neighbours).
    private func orient(_ i: Int) {
        guard let d = pdf.document, i >= 0, i < d.pageCount, !oriented.contains(i), let p = d.page(at: i) else { return }
        oriented.insert(i)
        if let r = PDFRefView.upright(p), p.rotation != r { p.rotation = r }
    }
    /// Turn every page upright in the background (on a second copy of the document), then apply it without losing your place.
    private func autoRotate(_ d: PDFDocument, _ url: URL) {
        rotGen += 1
        let gen = rotGen
        DispatchQueue.global(qos: .utility).async {
            guard let a = PDFDocument(url: url) else { return }
            var rots: [Int: Int] = [:]
            for i in 0..<a.pageCount {
                autoreleasepool {
                    guard let p = a.page(at: i) else { return }
                    let letters = (p.string ?? "").unicodeScalars.filter { CharacterSet.letters.contains($0) }.count
                    if let r = letters >= 40 ? PDFRefView.upright(p) : PDFRefView.uprightByOCR(p) { rots[i] = r }
                }
            }
            DispatchQueue.main.async { [weak self] in
                guard let self = self, self.rotGen == gen, self.pdf.document === d else { return }
                let dest = self.pdf.currentDestination
                var changed = false
                for (i, r) in rots where !self.oriented.contains(i) {
                    if let p = d.page(at: i), p.rotation != r { p.rotation = r; changed = true }
                    self.oriented.insert(i)
                }
                if changed { self.pdf.layoutDocumentView(); if let dd = dest { self.pdf.go(to: dd) } }
            }
        }
    }
    /// Turn the page on screen a quarter turn clockwise (for a page the automatic check got wrong).
    @objc func rotateCurrent() {
        guard let p = pdf.currentPage, let d = pdf.document else { return }
        oriented.insert(d.index(for: p))
        p.rotation = (p.rotation + 90) % 360
        pdf.layoutDocumentView()
        pdf.go(to: p)
    }

    override init(frame: NSRect) {
        super.init(frame: frame)
        pdf.frame = bounds
        pdf.autoresizingMask = [.width, .height]
        pdf.autoScales = true
        pdf.displayMode = .singlePageContinuous
        pdf.displaysPageBreaks = true
        pdf.backgroundColor = .windowBackgroundColor
        pdf.onEscape = { [weak self] in self?.onBack?() }
        pdf.onRotate = { [weak self] in self?.rotateCurrent() }
        addSubview(pdf)
        cap = pill("", nil)
        let turn = pill("↻", #selector(rotateCurrent))
        turn.toolTip = "Rotate this page  ⌘R   (zoom: ⌘+ ⌘−, fit: ⌘0)"
        let bar = NSStackView(views: [pill("‹ BeSide", #selector(goBack)), pill("Open in Preview", #selector(openFile)), turn, cap])
        bar.orientation = .horizontal
        bar.spacing = 6
        bar.translatesAutoresizingMaskIntoConstraints = false
        addSubview(bar)
        NSLayoutConstraint.activate([
            bar.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 8),
            bar.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -10),
            bar.trailingAnchor.constraint(lessThanOrEqualTo: trailingAnchor, constant: -8),
        ])
    }
    required init?(coder: NSCoder) { fatalError() }

    private func title(_ t: String) -> NSAttributedString {
        NSAttributedString(string: "  \(t)  ", attributes: [.foregroundColor: NSColor.white, .font: NSFont.systemFont(ofSize: 12, weight: .semibold)])
    }
    private func pill(_ t: String, _ a: Selector?) -> NSButton {
        let b = NSButton(title: t, target: a == nil ? nil : self, action: a)
        b.isBordered = false
        b.wantsLayer = true
        b.layer?.backgroundColor = NSColor(red: 20 / 255, green: 24 / 255, blue: 34 / 255, alpha: 0.88).cgColor
        b.layer?.cornerRadius = 14
        b.attributedTitle = title(t)
        b.lineBreakMode = .byTruncatingTail
        b.translatesAutoresizingMaskIntoConstraints = false
        b.heightAnchor.constraint(equalToConstant: 28).isActive = true
        b.setContentCompressionResistancePriority(t.isEmpty ? .defaultLow : .required, for: .horizontal)
        return b
    }
    @objc private func goBack() { onBack?() }
    @objc private func openFile() { NSWorkspace.shared.open(URL(fileURLWithPath: path)) }

    func load(_ p: String) -> Bool {
        if p == path, pdf.document != nil { return true }
        guard FileManager.default.fileExists(atPath: p), let d = PDFDocument(url: URL(fileURLWithPath: p)) else { return false }
        pdf.document = d
        path = p
        oriented = []
        autoRotate(d, URL(fileURLWithPath: p))
        return true
    }

    /// Go to a page and highlight the search words on it.
    func show(page i: Int, find: [String], caption: String) {
        guard let d = pdf.document, d.pageCount > 0, let pg = d.page(at: max(0, min(i, d.pageCount - 1))) else { return }
        let at = d.index(for: pg)
        for j in (at - 1)...(at + 1) { orient(j) }
        var sels: [PDFSelection] = []
        if let s = pg.string, !s.isEmpty {
            let ns = s as NSString
            for term in find where term.count >= 3 {
                var r = NSRange(location: 0, length: ns.length)
                while sels.count < 80 {
                    let f = ns.range(of: term, options: [.caseInsensitive, .diacriticInsensitive], range: r)
                    if f.location == NSNotFound { break }
                    if let sel = pg.selection(for: f) { sel.color = NSColor.systemYellow.withAlphaComponent(0.6); sels.append(sel) }
                    let next = f.location + max(f.length, 1)
                    r = NSRange(location: next, length: ns.length - next)
                }
            }
        }
        pdf.highlightedSelections = sels.isEmpty ? nil : sels
        cap.attributedTitle = title(caption)
        cap.isHidden = caption.isEmpty
        pdf.layoutDocumentView()
        pdf.go(to: pg)
        if let f = sels.first {
            DispatchQueue.main.async {
                let b = f.bounds(for: pg)
                self.pdf.go(to: NSRect(x: b.minX, y: b.minY - 160, width: max(b.width, 1), height: b.height + 320), on: pg)
            }
        }
    }
}
