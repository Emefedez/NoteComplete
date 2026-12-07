import ExpoModulesCore
import Foundation
import Network
import QuartzCore
import UIKit
import WebKit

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
    let nc = NotificationCenter.default
    lifecycleObservers.append(
      nc.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
        self?.displayLink?.isPaused = true
      }
    )
    lifecycleObservers.append(
      nc.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
        self?.displayLink?.isPaused = false
        if let w = self?.attachedWindow { self?.tuneWebViews(in: w) }
      }
    )
  }

  @objc private func onDisplayTick() {
    // Keeps ProMotion compositor unlocked up to 120 Hz while app is active
  }

  func pencilInteractionDidTap(_ interaction: UIPencilInteraction) {
    onAction("tap")
  }

  @available(iOS 17.5, *)
  func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveSqueeze squeeze: UIPencilInteraction.Squeeze) {
    if squeeze.phase == .ended {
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

    Events("onPencilAction", "onShared")

    AsyncFunction("start") { () -> String in
      if self.pencilBridge == nil {
        self.pencilBridge = PencilBridge { [weak self] kind in
          self?.sendEvent("onPencilAction", ["kind": kind])
        }
      }
      self.pencilBridge?.attach()
      return try self.startLoopbackServer()
    }

    Function("takeShared") { () -> [String] in
      return []
    }
  }

  private func startLoopbackServer() throws -> String {
    if let existing = listener, existing.state == .ready, boundPort > 0 {
      return "http://127.0.0.1:\(boundPort)/"
    }
    guard let rootDir = Bundle.main.url(forResource: "reader", withExtension: nil) else {
      throw NSError(domain: "ReaderServer", code: 1, userInfo: [NSLocalizedDescriptionKey: "Bundled reader/ assets missing from iOS app bundle."])
    }

    let params = NWParameters.tcp
    params.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: .any)
    let nwListener = try NWListener(using: params)

    let readySem = DispatchSemaphore(value: 0)
    var startErr: Error?

    nwListener.stateUpdateHandler = { [weak self] state in
      switch state {
      case .ready:
        if let port = nwListener.port?.rawValue {
          self?.boundPort = port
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
      throw err
    }
    guard boundPort > 0 else {
      nwListener.cancel()
      throw NSError(domain: "ReaderServer", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to bind loopback port."])
    }
    self.listener = nwListener
    return "http://127.0.0.1:\(boundPort)/"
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
      let rel = decoded == "/" ? "index.html" : String(decoded.dropFirst())

      let candidate = rootDir.appendingPathComponent(rel).standardizedFileURL
      let rootStd = rootDir.standardizedFileURL.path
      guard candidate.path.hasPrefix(rootStd) else {
        self.sendResponse(conn, status: "403 Forbidden", mime: "text/plain", body: Data("Forbidden".utf8))
        return
      }

      var fileUrl = candidate
      var isDir: ObjCBool = false
      if FileManager.default.fileExists(atPath: fileUrl.path, isDirectory: &isDir), isDir.boolValue {
        fileUrl = fileUrl.appendingPathComponent("index.html")
      }

      guard let body = try? Data(contentsOf: fileUrl, options: .mappedIfSafe) else {
        self.sendResponse(conn, status: "404 Not Found", mime: "text/plain", body: Data("Not Found".utf8))
        return
      }

      let ext = fileUrl.pathExtension.lowercased()
      let mime = self.mimeType(for: ext)
      let cacheControl = (ext == "html" || ext == "htm")
        ? "no-cache"
        : "public, max-age=31536000, immutable"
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
