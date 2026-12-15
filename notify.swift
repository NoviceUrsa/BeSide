// BeSide — notifications for Telegram and Calendar.
// • Telegram: on/off, and whether the banner shows the message text (off = "New message", for privacy).
//   A backup alert is posted when the unread count rises but Telegram Web didn't send a notification itself.
// • Calendar: an alert before each timed event in the calendars shown in BeSide (with Join for video calls and
//   Snooze), and an optional morning agenda of the day's events and to-dos. Scheduled with macOS notifications,
//   so they arrive even when the panel is closed. Calendar.app's own alerts are separate.
import Cocoa
import EventKit
import UserNotifications

extension Prefs {
    static var tgNotify: Bool { get { d.object(forKey: "tgNotify") as? Bool ?? true } set { d.set(newValue, forKey: "tgNotify") } }
    static var tgPreview: Bool { get { d.object(forKey: "tgPreview") as? Bool ?? true } set { d.set(newValue, forKey: "tgPreview") } }
    /// Minutes before an event to alert; -1 = off.
    static var evAlert: Int { get { d.object(forKey: "evAlert") as? Int ?? 10 } set { d.set(newValue, forKey: "evAlert") } }
    /// Minutes after midnight for the daily agenda; -1 = off.
    static var agendaAt: Int { get { d.object(forKey: "agendaAt") as? Int ?? -1 } set { d.set(newValue, forKey: "agendaAt") } }
}

enum CalAlerts {
    static let evOptions: [(String, Int)] = [("Off", -1), ("At start time", 0), ("5 min before", 5), ("10 min before", 10),
                                             ("15 min before", 15), ("30 min before", 30), ("1 hour before", 60)]
    static let agendaOptions: [(String, Int)] = [("Off", -1), ("6:00 AM", 360), ("6:30 AM", 390), ("7:00 AM", 420),
                                                 ("7:30 AM", 450), ("8:00 AM", 480), ("9:00 AM", 540)]
    static let videoRe = try! NSRegularExpression(pattern: "https?://[^\\s<>\"')]*(?:zoom\\.us/(?:j|my|w|s)/|meet\\.google\\.com/[a-z]|teams\\.microsoft\\.com/l/meetup-join|teams\\.live\\.com/meet|webex\\.com/(?:meet|join|\\S*j\\.php)|facetime\\.apple\\.com/join)[^\\s<>\"')]*", options: .caseInsensitive)
    static var timer: Timer?
    static var pending: DispatchWorkItem?

    static func registerCategories() {
        let join = UNNotificationAction(identifier: "join", title: "Join", options: [.foreground])
        let snooze = UNNotificationAction(identifier: "snooze", title: "Remind me in 5 min", options: [])
        UNUserNotificationCenter.current().setNotificationCategories([
            UNNotificationCategory(identifier: "ev-join", actions: [join, snooze], intentIdentifiers: [], options: []),
            UNNotificationCategory(identifier: "ev", actions: [snooze], intentIdentifiers: [], options: []),
        ])
    }

    /// Start: schedule now, again every hour, after waking from sleep, and whenever the calendar changes (debounced).
    static func start() {
        registerCategories()
        soon()
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 3600, repeats: true) { _ in soon() }
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { _ in soon() }
    }
    static func soon() {
        pending?.cancel()
        let w = DispatchWorkItem { reschedule() }
        pending = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 2, execute: w)
    }

    static func videoLink(_ e: EKEvent) -> String? {
        for s in [e.url?.absoluteString ?? "", e.location ?? "", e.notes ?? ""] where !s.isEmpty {
            if let m = videoRe.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)), let r = Range(m.range, in: s) { return String(s[r]) }
        }
        return nil
    }

    /// Calendars hidden in BeSide and the to-dos, from BeSide's own calendar data.
    static func calState() -> (hidden: Set<String>, todos: [[String: Any]]) {
        guard let s = Store.read("cal.json"), let d = s.data(using: .utf8),
              let k = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return ([], []) }
        return (Set(k["hidden"] as? [String] ?? []), k["todos"] as? [[String: Any]] ?? [])
    }

    static func reschedule() {
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { reqs in
            let mine = reqs.map(\.identifier).filter { $0.hasPrefix("ev-") || $0.hasPrefix("agenda-") }
            let others = reqs.count - mine.count // to-do and file reminders share the limit of 64 pending notifications
            DispatchQueue.main.async {
                center.removePendingNotificationRequests(withIdentifiers: mine)
                guard Cal.status() == "full" else { return }
                schedule(center, budget: max(0, 60 - others))
            }
        }
    }

    static func time(_ d: Date) -> String { DateFormatter.localizedString(from: d, dateStyle: .none, timeStyle: .short) }
    static func trigger(_ d: Date) -> UNCalendarNotificationTrigger {
        UNCalendarNotificationTrigger(dateMatching: Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: d), repeats: false)
    }
    static func dateKey(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
    static func visible(_ e: EKEvent, _ hidden: Set<String>) -> Bool {
        if e.status == .canceled || hidden.contains(e.calendar.calendarIdentifier) { return false }
        if let me = e.attendees?.first(where: { $0.isCurrentUser }), me.participantStatus == .declined { return false }
        return true
    }

    static func schedule(_ center: UNUserNotificationCenter, budget: Int) {
        let st = calState(), now = Date(), cal = Calendar.current
        var left = budget
        // Morning agenda for today (if the time hasn't passed) and tomorrow
        if Prefs.agendaAt >= 0 {
            for off in 0...1 where left > 0 {
                let day = cal.date(byAdding: .day, value: off, to: cal.startOfDay(for: now))!
                let fire = day.addingTimeInterval(TimeInterval(Prefs.agendaAt * 60))
                guard fire > now.addingTimeInterval(5) else { continue }
                let evs = Cal.store.events(matching: Cal.store.predicateForEvents(withStart: day, end: day.addingTimeInterval(86400), calendars: nil))
                center.add(agendaRequest(day: day, fire: fire, events: evs, todos: st.todos, hidden: st.hidden))
                left -= 1
            }
        }
        // An alert before each timed event in the next 36 hours
        guard Prefs.evAlert >= 0 else { return }
        let evs = Cal.store.events(matching: Cal.store.predicateForEvents(withStart: now, end: now.addingTimeInterval(36 * 3600), calendars: nil))
        for r in eventRequests(evs, hidden: st.hidden, now: now, lead: Prefs.evAlert, limit: left) { center.add(r) }
    }

    static func agendaRequest(day: Date, fire: Date, events: [EKEvent], todos: [[String: Any]], hidden: Set<String>) -> UNNotificationRequest {
                let evs = events.filter { visible($0, hidden) }.sorted { ($0.isAllDay ? 0 : 1, $0.startDate) < ($1.isAllDay ? 0 : 1, $1.startDate) }
                let key = dateKey(day)
                let st = (hidden: hidden, todos: todos)
                let open = st.todos.filter { ($0["done"] as? Bool) != true && ($0["deletedAt"] == nil) }
                let due = open.filter { ($0["when"] as? String) == key }.count
                let overdue = open.filter { if let w = $0["when"] as? String, w.count == 10, w.first?.isNumber == true { return w < key } else { return false } }.count
                let deadlines = open.filter { ($0["deadline"] as? String) == key }.count
                var parts: [String] = []
                if !evs.isEmpty {
                    let names = evs.prefix(3).map { ($0.isAllDay ? "" : time($0.startDate) + " ") + ($0.title ?? "Event") }
                    parts.append("\(evs.count) event\(evs.count == 1 ? "" : "s"): " + names.joined(separator: ", ") + (evs.count > 3 ? "…" : ""))
                }
                if due + overdue > 0 { parts.append("\(due + overdue) to-do\(due + overdue == 1 ? "" : "s")" + (overdue > 0 ? " (\(overdue) overdue)" : "")) }
                if deadlines > 0 { parts.append("\(deadlines) deadline\(deadlines == 1 ? "" : "s")") }
                let c = UNMutableNotificationContent()
                c.title = "Your day · " + DateFormatter.localizedString(from: day, dateStyle: .medium, timeStyle: .none)
                c.body = parts.isEmpty ? "Nothing scheduled." : parts.joined(separator: " · ")
                c.sound = .default
                c.threadIdentifier = "calendar"
                c.userInfo = ["mode": PanelMode.calendar.rawValue, "day": day.timeIntervalSince1970 * 1000]
                return UNNotificationRequest(identifier: "agenda-\(key)", content: c, trigger: trigger(fire))
    }

    static func eventRequests(_ events: [EKEvent], hidden: Set<String>, now: Date, lead minutes: Int, limit: Int) -> [UNNotificationRequest] {
        var out: [UNNotificationRequest] = []
        let lead = TimeInterval(minutes * 60)
        for e in events.sorted(by: { $0.startDate < $1.startDate }) where out.count < limit && !e.isAllDay && visible(e, hidden) {
            let fire = e.startDate.addingTimeInterval(-lead)
            guard fire > now.addingTimeInterval(5) else { continue }
            let link = videoLink(e)
            let c = UNMutableNotificationContent()
            c.title = (e.title?.isEmpty == false ? e.title! : "Event")
            var body = (lead == 0 ? "Now" : minutes >= 60 ? "In 1 hour" : "In \(minutes) min") + " · \(time(e.startDate))–\(time(e.endDate))"
            if let loc = e.location, !loc.isEmpty, link == nil || !loc.contains("http") { body += " · " + loc }
            if link != nil { body += " · video call" }
            c.body = body
            c.sound = .default
            c.threadIdentifier = "calendar"
            c.categoryIdentifier = link == nil ? "ev" : "ev-join"
            c.userInfo = ["mode": PanelMode.calendar.rawValue, "day": e.startDate.timeIntervalSince1970 * 1000, "join": link ?? ""]
            if #available(macOS 12.0, *) { c.interruptionLevel = .timeSensitive }
            out.append(UNNotificationRequest(identifier: "ev-\(e.eventIdentifier ?? UUID().uuidString)-\(Int(e.startDate.timeIntervalSince1970))", content: c, trigger: trigger(fire)))
        }
        return out
    }

    /// Developer check with made-up events (no calendar access needed): prints the alerts that would be scheduled.
    static func selfTest() {
        let s = Cal.store, now = Date()
        let shown = EKCalendar(for: .event, eventStore: s), hiddenCal = EKCalendar(for: .event, eventStore: s)
        func ev(_ title: String, _ inMin: Double, _ len: Double, cal: EKCalendar, allDay: Bool = false, loc: String? = nil, url: String? = nil) -> EKEvent {
            let e = EKEvent(eventStore: s); e.title = title; e.calendar = cal; e.isAllDay = allDay
            e.startDate = now.addingTimeInterval(inMin * 60); e.endDate = e.startDate.addingTimeInterval(len * 60)
            e.location = loc; if let u = url { e.url = URL(string: u) }
            return e
        }
        let evs = [ev("Grand rounds", 45, 60, cal: shown, loc: "PGH Science Hall"), ev("Journal club", 120, 60, cal: shown, url: "https://meet.google.com/abc-defg-hij"),
                   ev("Starts too soon", 5, 30, cal: shown), ev("Ward duty", 30, 600, cal: shown, allDay: true), ev("Hidden calendar", 90, 30, cal: hiddenCal),
                   ev("Late", 30 * 60, 30, cal: shown), ev("Too far", 40 * 60, 30, cal: shown)]
        let hidden: Set<String> = [hiddenCal.calendarIdentifier]
        let reqs = eventRequests(evs.filter { $0.startDate < now.addingTimeInterval(36 * 3600) }, hidden: hidden, now: now, lead: 10, limit: 60)
        let f = DateFormatter(); f.dateFormat = "HH:mm"
        for r in reqs { print("event", (r.trigger as? UNCalendarNotificationTrigger)?.nextTriggerDate().map(f.string) ?? "-", r.content.categoryIdentifier, "|", r.content.title, "|", r.content.body, "| join:", r.content.userInfo["join"] ?? "") }
        let day = Calendar.current.startOfDay(for: now)
        let key = dateKey(day), yest = dateKey(day.addingTimeInterval(-86400))
        let todos: [[String: Any]] = [["when": key, "done": false], ["when": yest, "done": false], ["when": key, "done": true], ["when": "someday", "done": false, "deadline": key]]
        let a = agendaRequest(day: day, fire: now.addingTimeInterval(60), events: evs, todos: todos, hidden: hidden)
        print("agenda |", a.content.title, "|", a.content.body)
        let none = agendaRequest(day: day, fire: now.addingTimeInterval(60), events: [], todos: [], hidden: [])
        print("agenda empty |", none.content.body)
    }

    /// "Remind me in 5 min" on an event alert.
    static func snooze(_ n: UNNotification) {
        guard let c = n.request.content.mutableCopy() as? UNMutableNotificationContent else { return }
        c.body = c.body.replacingOccurrences(of: #"^(In \d+ min|In 1 hour|Now)"#, with: "Snoozed", options: .regularExpression)
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "snz-" + UUID().uuidString, content: c,
                                                                     trigger: UNTimeIntervalNotificationTrigger(timeInterval: 300, repeats: false)))
    }
}
