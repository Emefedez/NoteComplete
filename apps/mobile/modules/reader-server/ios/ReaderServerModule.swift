import ExpoModulesCore
import Foundation
import CryptoKit
import Network
import QuartzCore
import UIKit
import UIKit.UIGestureRecognizerSubclass
import WebKit

private final class ReaderTouchWake: UIGestureRecognizer {
  var wake: (() -> Void)?

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    wake?()
    state = .failed
  }

  override func canPrevent(_ preventedGestureRecognizer: UIGestureRecognizer) -> Bool { false }
  override func canBePrevented(by preventingGestureRecognizer: UIGestureRecognizer) -> Bool { false }
}

private final class PencilBridge: NSObject, UIPencilInteractionDelegate {
  private let onAction: (String) -> Void
  private var attachedWindow: UIWindow?
  private var interaction: UIPencilInteraction?

  init(onAction: @escaping (String) -> Void) {
    self.onAction = onAction
    super.init()
  }

  private var displayLink: CADisplayLink?
  private var lifecycleObservers: [NSObjectProtocol] = []
  private var touchWake: ReaderTouchWake?
  private var wakeDeadline: DispatchWorkItem?
  private var readerIdle = false
  private var appActive = false

  func setReaderIdle(_ idle: Bool) {
    readerIdle = idle
    updateDisplayLink()
  }

  private func updateDisplayLink() {
    displayLink?.isPaused = !appActive || (readerIdle && wakeDeadline == nil)
  }

  private func wakeForInput() {
    guard readerIdle else { return }
    wakeDeadline?.cancel()
    let task = DispatchWorkItem { [weak self] in
      self?.wakeDeadline = nil
      self?.updateDisplayLink()
    }
    wakeDeadline = task
    updateDisplayLink()
    DispatchQueue.main.asyncAfter(deadline: .now() + 1, execute: task)
  }

  func attach() {
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      let window = UIApplication.shared.connectedScenes
        .compactMap { $0 as? UIWindowScene }
        .flatMap { $0.windows }
        .first { $0.isKeyWindow }
        ?? UIApplication.shared.connectedScenes
          .compactMap { $0 as? UIWindowScene }
          .flatMap { $0.windows }
          .first
      guard let window else { return }
      self.tuneWebViews(in: window)
      self.enableProMotion()
      guard window !== self.attachedWindow else { return }
      if let oldWindow = self.attachedWindow, let old = self.interaction {
        oldWindow.removeInteraction(old)
      }
      if let old = self.touchWake { self.attachedWindow?.removeGestureRecognizer(old) }
      let wake = ReaderTouchWake(target: nil, action: nil)
      wake.cancelsTouchesInView = false
      wake.delaysTouchesBegan = false
      wake.delaysTouchesEnded = false
      wake.wake = { [weak self] in self?.wakeForInput() }
      window.addGestureRecognizer(wake)
      self.touchWake = wake
      let inter = UIPencilInteraction()
      inter.delegate = self
      window.addInteraction(inter)
      self.attachedWindow = window
      self.interaction = inter
    }
  }

  private func tuneWebViews(in root: UIView) {
    if let webView = root as? WKWebView {
      webView.scrollView.delaysContentTouches = false
      webView.scrollView.canCancelContentTouches = false
      webView.scrollView.isScrollEnabled = false
      webView.scrollView.bounces = false
      webView.scrollView.contentInsetAdjustmentBehavior = .never
      let prefs = webView.configuration.preferences
      let key = "preferPageRenderingUpdatesNear60FPS"
      if prefs.responds(to: NSSelectorFromString("setPreferPageRenderingUpdatesNear60FPS:")) {
        prefs.setValue(false, forKey: key)
      }
    }
    for sub in root.subviews {
      tuneWebViews(in: sub)
    }
  }

  private func enableProMotion() {
    guard displayLink == nil else { return }
    let link = CADisplayLink(target: self, selector: #selector(onDisplayTick))
    if #available(iOS 15.0, *) {
      link.preferredFrameRateRange = CAFrameRateRange(minimum: 80, maximum: 120, preferred: 120)
    }
    link.add(to: .main, forMode: .common)
    displayLink = link
    appActive = UIApplication.shared.applicationState == .active
    updateDisplayLink()
    let nc = NotificationCenter.default
    lifecycleObservers.append(
      nc.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
        self?.appActive = false
        self?.updateDisplayLink()
      }
    )
    lifecycleObservers.append(
      nc.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
        self?.appActive = true
        self?.setReaderIdle(false)
        if let w = self?.attachedWindow { self?.tuneWebViews(in: w) }
      }
    )
  }

  @objc private func onDisplayTick() {
    // Keeps ProMotion compositor unlocked up to 120 Hz while app is active
  }

  func pencilInteractionDidTap(_ interaction: UIPencilInteraction) {
    wakeForInput()
    onAction("tap")
  }

  @available(iOS 17.5, *)
  func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveSqueeze squeeze: UIPencilInteraction.Squeeze) {
    if squeeze.phase == .ended {
      wakeForInput()
      onAction("squeeze")
    }
  }
}

public final class ReaderServerModule: Module {
  private var listener: NWListener?
  private var boundPort: UInt16 = 0
  private let queue = DispatchQueue(label: "com.notecomplete.readerserver", qos: .userInitiated)
  private var pencilBridge: PencilBridge?

  public func definition() -> ModuleDefinition {
    Name("ReaderServer")

    OnCreate {
      // Allow WKWebView requestAnimationFrame to run at 120 Hz on ProMotion iPads
      // instead of WebKit's default 60 fps cap.
      UserDefaults.standard.register(defaults: ["WebKitPreferPageRenderingUpdatesNear60FPS": false])
      UserDefaults.standard.set(false, forKey: "WebKitPreferPageRenderingUpdatesNear60FPS")
    }

    Events("onPencilAction", "onShared", "onOtaUpdated")

    AsyncFunction("start") { () -> String in
      if self.pencilBridge == nil {
        self.pencilBridge = PencilBridge { [weak self] kind in
          self?.sendEvent("onPencilAction", ["kind": kind])
        }
      }
      self.pencilBridge?.attach()
      self.activatePendingReader()
      return try self.startLoopbackServer()
    }

    AsyncFunction("checkOtaUpdate") { () -> [String: Any] in
      return await self.performOtaUpdate()
    }

    AsyncFunction("setReaderIdle") { (idle: Bool) in
      self.pencilBridge?.setReaderIdle(idle)
    }.runOnQueue(.main)

    Function("takeShared") { () -> [String] in
      return []
    }
  }

  private var otaRootDir: URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
      ?? FileManager.default.temporaryDirectory
    return base.appendingPathComponent("reader-ota", isDirectory: true)
  }

  private var pendingOtaDir: URL {
    otaRootDir.deletingLastPathComponent().appendingPathComponent("reader-ota-pending", isDirectory: true)
  }

  private func activatePendingReader() {
    let fm = FileManager.default
    let current = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
    guard fm.fileExists(atPath: pendingOtaDir.appendingPathComponent(".ready").path),
          (try? String(contentsOf: pendingOtaDir.appendingPathComponent(".bundle-version"), encoding: .utf8)) == current else { return }
    do {
      if fm.fileExists(atPath: otaRootDir.path) {
        _ = try fm.replaceItemAt(otaRootDir, withItemAt: pendingOtaDir, options: .usingNewMetadataOnly)
      } else {
        try fm.moveItem(at: pendingOtaDir, to: otaRootDir)
      }
    } catch { NSLog("Could not activate reader update: %@", error.localizedDescription) }
  }

  private func activeReaderRoot(bundleRoot: URL) -> URL {
    let fm = FileManager.default
    let otaDir = otaRootDir
    let readyFlag = otaDir.appendingPathComponent(".ready")
    let bundleVerFile = otaDir.appendingPathComponent(".bundle-version")
    let currentBundleVer = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? ""
    if fm.fileExists(atPath: readyFlag.path) {
      let savedBundleVer = (try? String(contentsOf: bundleVerFile, encoding: .utf8))?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
      if savedBundleVer == currentBundleVer {
        return otaDir
      }
      // Newer .ipa binary installed — discard older OTA overlay
      try? fm.removeItem(at: otaDir)
    }
    return bundleRoot
  }

  private func performOtaUpdate() async -> [String: Any] {
    guard let bundleRoot = Bundle.main.url(forResource: "reader", withExtension: nil) else {
      return ["updated": false, "reason": "missing-bundle"]
    }
    let remoteBase = "https://emefedez.github.io/NoteComplete/"
    guard let manifestUrl = URL(string: remoteBase + "reader-update.json") else {
      return ["updated": false, "reason": "bad-url"]
    }
    do {
      var req = URLRequest(url: manifestUrl)
      req.cachePolicy = .reloadIgnoringLocalCacheData
      req.timeoutInterval = 15
      let (remoteData, response) = try await URLSession.shared.data(for: req)
      guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
        return ["updated": false, "reason": "http-error"]
      }
      guard let remoteObj = try JSONSerialization.jsonObject(with: remoteData) as? [String: Any],
            let remoteFiles = remoteObj["files"] as? [String: String], remoteFiles["index.html"] != nil else {
        return ["updated": false, "reason": "invalid-manifest"]
      }

      let bundledData = try Data(contentsOf: bundleRoot.appendingPathComponent("precache.json"))
      let bundled = try JSONSerialization.jsonObject(with: bundledData) as? [String: Any]
      guard let native = (bundled?["native"] as? [String: String])?["mobile"],
            native == (remoteObj["native"] as? [String: String])?["mobile"] else {
        return ["updated": false, "reason": "native-update-required"]
      }

      let currentRoot = activeReaderRoot(bundleRoot: bundleRoot)
      var localFiles: [String: String] = [:]
      if let localData = try? Data(contentsOf: currentRoot.appendingPathComponent("precache.json")),
         let localObj = try? JSONSerialization.jsonObject(with: localData) as? [String: Any],
         let lf = localObj["files"] as? [String: String] {
        localFiles = lf
      }

      let changed = remoteFiles.filter { (rel, hash) in localFiles[rel] != hash }
      if changed.isEmpty && remoteFiles.count == localFiles.count {
        return ["updated": false, "upToDate": true]
      }

      let fm = FileManager.default
      let staging = otaRootDir.deletingLastPathComponent().appendingPathComponent("reader-ota-staging", isDirectory: true)
      try? fm.removeItem(at: staging)
      try fm.createDirectory(at: staging, withIntermediateDirectories: true)

      var downloaded = 0
      for (rel, hash) in remoteFiles {
        guard !rel.split(separator: "/", omittingEmptySubsequences: false).contains(where: { $0.isEmpty || $0.hasPrefix(".") }),
              !rel.contains("\\"), rel != "precache.json",
              hash.range(of: "^[a-f0-9]{16}$", options: .regularExpression) != nil else {
          return ["updated": false, "reason": "invalid-asset-path"]
        }
        let dest = staging.appendingPathComponent(rel)
        try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
        let localSrc = currentRoot.appendingPathComponent(rel)
        if localFiles[rel] == hash, fm.fileExists(atPath: localSrc.path) {
          try fm.copyItem(at: localSrc, to: dest)
        } else {
          let source = rel == "index.html" ? "app.html" : rel
          let asset = manifestUrl.deletingLastPathComponent().appendingPathComponent(source)
          guard var components = URLComponents(url: asset, resolvingAgainstBaseURL: false) else {
            return ["updated": false, "reason": "invalid-asset-url"]
          }
          components.queryItems = [URLQueryItem(name: "v", value: hash)]
          guard let fileUrl = components.url else { return ["updated": false, "reason": "invalid-asset-url"] }
          var fReq = URLRequest(url: fileUrl)
          fReq.cachePolicy = .reloadIgnoringLocalCacheData
          fReq.timeoutInterval = 30
          let (bytes, fRes) = try await URLSession.shared.data(for: fReq)
          guard let fHttp = fRes as? HTTPURLResponse, fHttp.statusCode == 200 else {
            throw NSError(domain: "ReaderOTA", code: 2, userInfo: [NSLocalizedDescriptionKey: "HTTP error fetching \(rel)"])
          }
          let actual = SHA256.hash(data: bytes).prefix(8).map { String(format: "%02x", $0) }.joined()
          guard actual == hash else { return ["updated": false, "reason": "checksum-mismatch"] }
          try bytes.write(to: dest, options: .atomic)
          downloaded += 1
        }
      }

      try remoteData.write(to: staging.appendingPathComponent("precache.json"), options: .atomic)
      let currentBundleVer = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? ""
      try Data(currentBundleVer.utf8).write(to: staging.appendingPathComponent(".bundle-version"), options: .atomic)
      try Data("1".utf8).write(to: staging.appendingPathComponent(".ready"), options: .atomic)

      try? fm.removeItem(at: pendingOtaDir)
      try fm.moveItem(at: staging, to: pendingOtaDir)
      let types: Set<String> = [WKWebsiteDataTypeDiskCache, WKWebsiteDataTypeMemoryCache]
      await WKWebsiteDataStore.default().removeData(ofTypes: types, modifiedSince: .distantPast)
      self.sendEvent("onOtaUpdated", ["downloaded": downloaded])
      return ["updated": true, "downloaded": downloaded]
    } catch {
      return ["updated": false, "error": error.localizedDescription]
    }
  }

  private func startLoopbackServer() throws -> String {
    if let existing = listener, existing.state == .ready, boundPort > 0 {
      return "http://127.0.0.1:\(boundPort)/"
    }
    guard let rootDir = Bundle.main.url(forResource: "reader", withExtension: nil) else {
      throw NSError(domain: "ReaderServer", code: 1, userInfo: [NSLocalizedDescriptionKey: "Bundled reader/ assets missing from iOS app bundle."])
    }

    // Try fixed port 8768 first so WKWebView keeps a stable origin (localStorage,
    // IndexedDB, Setup Wizard completion, and AI Bridge pairing persist across launches),
    // falling back to an ephemeral port only if 8768 is busy.
    let preferredPorts: [NWEndpoint.Port] = [NWEndpoint.Port(rawValue: 8768)!, .any]
    var lastError: Error?

    for candidatePort in preferredPorts {
      let params = NWParameters.tcp
      params.allowLocalEndpointReuse = true
      params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: candidatePort)
      let nwListener: NWListener
      do {
        nwListener = try NWListener(using: params)
      } catch {
        lastError = error
        continue
      }

      let readySem = DispatchSemaphore(value: 0)
      var startErr: Error?
      var resolvedPort: UInt16 = 0

      nwListener.stateUpdateHandler = { state in
        switch state {
        case .ready:
          if let port = nwListener.port?.rawValue {
            resolvedPort = port
          }
          readySem.signal()
        case .failed(let err):
          startErr = err
          readySem.signal()
        default:
          break
        }
      }

      nwListener.newConnectionHandler = { [weak self] conn in
        self?.handleConnection(conn, rootDir: rootDir)
      }

      nwListener.start(queue: queue)
      _ = readySem.wait(timeout: .now() + 5)

      if let err = startErr {
        nwListener.cancel()
        lastError = err
        continue
      }
      if resolvedPort > 0 {
        self.boundPort = resolvedPort
        self.listener = nwListener
        return "http://127.0.0.1:\(resolvedPort)/"
      }
      nwListener.cancel()
    }

    throw lastError ?? NSError(domain: "ReaderServer", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to bind loopback port."])
  }

  private func handleConnection(_ conn: NWConnection, rootDir: URL) {
    conn.start(queue: queue)
    conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, _, error in
      guard let self, error == nil, let data, let req = String(data: data, encoding: .utf8) else {
        conn.cancel()
        return
      }
      let firstLine = req.split(separator: "\r\n", maxSplits: 1).first ?? ""
      let parts = firstLine.split(separator: " ")
      let method = parts.count > 0 ? String(parts[0]) : "GET"
      let rawTarget = parts.count > 1 ? String(parts[1]) : "/"
      let pathOnly = rawTarget.split(separator: "?", maxSplits: 1).first.map(String.init) ?? "/"
      let decoded = pathOnly.removingPercentEncoding ?? pathOnly
      let activeRoot = self.activeReaderRoot(bundleRoot: rootDir)
      let defaultDoc = FileManager.default.fileExists(atPath: activeRoot.appendingPathComponent("tabs.html").path)
        ? "tabs.html"
        : "index.html"
      let rel = decoded == "/" ? defaultDoc : String(decoded.dropFirst())

      let candidate = activeRoot.appendingPathComponent(rel).standardizedFileURL
      let rootStd = activeRoot.standardizedFileURL.path
      guard candidate.path.hasPrefix(rootStd) else {
        self.sendResponse(conn, status: "403 Forbidden", mime: "text/plain", body: Data("Forbidden".utf8))
        return
      }

      var fileUrl = candidate
      var isDir: ObjCBool = false
      if FileManager.default.fileExists(atPath: fileUrl.path, isDirectory: &isDir), isDir.boolValue {
        fileUrl = fileUrl.appendingPathComponent("index.html")
      }
      if !FileManager.default.fileExists(atPath: fileUrl.path), activeRoot != rootDir {
        fileUrl = rootDir.appendingPathComponent(rel).standardizedFileURL
      }

      guard let body = try? Data(contentsOf: fileUrl, options: .mappedIfSafe) else {
        self.sendResponse(conn, status: "404 Not Found", mime: "text/plain", body: Data("Not Found".utf8))
        return
      }

      let ext = fileUrl.pathExtension.lowercased()
      let mime = self.mimeType(for: ext)
      let cacheControl: String
      switch ext {
      case "html", "htm", "js", "mjs", "css", "json", "webmanifest":
        cacheControl = "no-store"
      default:
        cacheControl = "no-cache"
      }
      self.sendResponse(conn, status: "200 OK", mime: mime, body: method == "HEAD" ? Data() : body, contentLength: body.count, cacheControl: cacheControl)
    }
  }

  private func sendResponse(_ conn: NWConnection, status: String, mime: String, body: Data, contentLength: Int? = nil, cacheControl: String = "no-cache") {
    let len = contentLength ?? body.count
    let header = "HTTP/1.1 \(status)\r\nContent-Type: \(mime)\r\nContent-Length: \(len)\r\nCache-Control: \(cacheControl)\r\nConnection: close\r\n\r\n"
    var payload = Data(header.utf8)
    payload.append(body)
    conn.send(content: payload, completion: .contentProcessed { _ in
      conn.cancel()
    })
  }

  private func mimeType(for ext: String) -> String {
    switch ext {
    case "html", "htm": return "text/html; charset=utf-8"
    case "js", "mjs": return "text/javascript; charset=utf-8"
    case "css": return "text/css; charset=utf-8"
    case "json", "webmanifest": return "application/json; charset=utf-8"
    case "wasm": return "application/wasm"
    case "svg": return "image/svg+xml"
    case "png": return "image/png"
    case "jpg", "jpeg": return "image/jpeg"
    case "webp": return "image/webp"
    case "woff2": return "font/woff2"
    case "woff": return "font/woff"
    case "ttf": return "font/ttf"
    case "ico": return "image/x-icon"
    default: return "application/octet-stream"
    }
  }
}
