package expo.modules.readerserver

import android.app.DownloadManager
import android.os.Environment
import android.app.Activity
import android.content.Intent
import android.content.res.AssetManager
import android.net.Uri
import android.os.Looper
import android.provider.OpenableColumns
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.webkit.MimeTypeMap
import android.webkit.WebView
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import fi.iki.elonen.NanoHTTPD
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.lang.reflect.Proxy
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URL
import java.net.URLEncoder
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Collections
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

class ReaderServerModule : Module() {
  private var server: ReaderServer? = null
  private var shareServer: ShareHttpServer? = null
  private var shareAddress: String = ""
  private var hoverHookedWindow: Window? = null
  private var originalWindowCallback: Window.Callback? = null
  @Volatile private var stylusTouching: Boolean = false

  private fun findWebView(root: View?): WebView? {
    if (root is WebView) return root
    if (root is ViewGroup) {
      for (i in 0 until root.childCount) {
        findWebView(root.getChildAt(i))?.let { return it }
      }
    }
    return null
  }

  private fun installStylusHoverHook() {
    val activity: Activity = appContext.currentActivity ?: return
    activity.runOnUiThread {
      val window = activity.window ?: return@runOnUiThread
      if (hoverHookedWindow === window) return@runOnUiThread
      val current = window.callback ?: return@runOnUiThread
      originalWindowCallback = current
      hoverHookedWindow = window
      val proxy = Proxy.newProxyInstance(
        Window.Callback::class.java.classLoader,
        arrayOf(Window.Callback::class.java),
      ) { _, method, args ->
        if (args?.size == 1) {
          when (method.name) {
            "dispatchTouchEvent" -> (args[0] as? MotionEvent)?.let { noteStylusTouch(it) }
            "dispatchGenericMotionEvent" -> (args[0] as? MotionEvent)?.let { forwardStylusHover(window, it) }
          }
        }
        val unwrapped = args ?: emptyArray()
        method.invoke(current, *unwrapped)
      } as Window.Callback
      window.callback = proxy
    }
  }

  private fun uninstallStylusHoverHook() {
    val window = hoverHookedWindow ?: return
    val orig = originalWindowCallback
    hoverHookedWindow = null
    originalWindowCallback = null
    window.decorView.post {
      if (window.callback !== orig && orig != null) {
        window.callback = orig
      }
    }
  }

  private fun noteStylusTouch(event: MotionEvent) {
    val pointerIndex = event.actionIndex.coerceIn(0, (event.pointerCount - 1).coerceAtLeast(0))
    val tool = event.getToolType(pointerIndex)
    if (tool != MotionEvent.TOOL_TYPE_STYLUS && tool != MotionEvent.TOOL_TYPE_ERASER) return
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN, MotionEvent.ACTION_MOVE -> stylusTouching = true
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> stylusTouching = false
    }
  }

  private fun forwardStylusHover(window: Window, event: MotionEvent) {
    val phase = when (event.actionMasked) {
      MotionEvent.ACTION_HOVER_ENTER -> {
        stylusTouching = false
        "enter"
      }
      MotionEvent.ACTION_HOVER_MOVE -> {
        if (stylusTouching) return
        "move"
      }
      MotionEvent.ACTION_HOVER_EXIT -> "exit"
      else -> return
    }
    val pointerIndex = event.actionIndex.coerceIn(0, (event.pointerCount - 1).coerceAtLeast(0))
    val tool = event.getToolType(pointerIndex)
    if (tool != MotionEvent.TOOL_TYPE_STYLUS && tool != MotionEvent.TOOL_TYPE_ERASER) return

    val webView = findWebView(window.decorView) ?: return
    val loc = IntArray(2)
    webView.getLocationInWindow(loc)
    val density = webView.resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
    val cssX = (event.getX(pointerIndex) - loc[0]) / density
    val cssY = (event.getY(pointerIndex) - loc[1]) / density
    val dist = event.getAxisValue(MotionEvent.AXIS_DISTANCE, pointerIndex)
    if (!cssX.isFinite() || !cssY.isFinite()) return

    val js = String.format(
      Locale.US,
      "window.__notecompleteNativeHover?.('%s',%.2f,%.2f,'pen',%.2f)",
      phase,
      cssX,
      cssY,
      if (dist.isFinite()) dist else 0f,
    )
    if (Looper.myLooper() == Looper.getMainLooper()) {
      webView.evaluateJavascript(js, null)
    } else {
      webView.post { webView.evaluateJavascript(js, null) }
    }
  }

  @Synchronized
  private fun queueUpdate(tag: String): String {
    require(Regex("""v?\d+\.\d+\.\d+(?:-[A-Za-z0-9._-]+)?""").matches(tag))
    val context = requireNotNull(appContext.reactContext)
    val manager = requireNotNull(context.getSystemService(DownloadManager::class.java))
    val uri = Uri.parse("https://github.com/Emefedez/NoteComplete/releases/download/$tag/NoteComplete-android.apk")
    manager.query(DownloadManager.Query())?.use { cursor ->
      val source = cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_URI)
      val status = cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)
      val id = cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_ID)
      while (cursor.moveToNext()) {
        if (cursor.getString(source) != uri.toString()) continue
        when (cursor.getInt(status)) {
          DownloadManager.STATUS_PENDING, DownloadManager.STATUS_PAUSED, DownloadManager.STATUS_RUNNING -> return "queued"
          DownloadManager.STATUS_SUCCESSFUL -> try {
            manager.openDownloadedFile(cursor.getLong(id)).close()
            return "ready"
          } catch (_: FileNotFoundException) { }
        }
      }
    }
    val request = DownloadManager.Request(uri)
      .setTitle("NoteComplete $tag")
      .setMimeType("application/vnd.android.package-archive")
      .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "NoteComplete-$tag.apk")
      .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
    manager.enqueue(request)
    return "queued"
  }

  override fun definition() = ModuleDefinition {
    Name("ReaderServer")
    OnCreate { installStylusHoverHook() }
    OnActivityEntersForeground { installStylusHoverHook() }
    AsyncFunction("start") {
      installStylusHoverHook()
      val context = requireNotNull(appContext.reactContext)
      val ota = otaRootDir(context)
      val pending = File(context.filesDir, "reader-ota-pending")
      val backup = File(context.filesDir, "reader-ota-backup")
      if (!ota.exists() && backup.exists()) backup.renameTo(ota)
      if (isValidOtaDir(pending, currentAppVersion(context))) {
        backup.deleteRecursively()
        if (!ota.exists() || ota.renameTo(backup)) {
          if (pending.renameTo(ota)) backup.deleteRecursively()
          else backup.renameTo(ota)
        }
      }
      if (server == null) {
        val assets = context.assets
        assets.open("reader/index.html").close()
        incomingDir(context.cacheDir).listFiles()?.forEach { it.delete() }
        val next = ReaderServer(assets, incomingDir(context.cacheDir), otaRootDir(context), currentAppVersion(context))
        next.start(NanoHTTPD.SOCKET_READ_TIMEOUT, true)
        server = next
      }
      "http://127.0.0.1:8768/"
    }
    AsyncFunction("checkOtaUpdate") {
      val context = requireNotNull(appContext.reactContext)
      performOtaUpdate(context)
    }
    AsyncFunction("queueUpdate") { tag: String -> queueUpdate(tag) }
    AsyncFunction("describe") { uri: String ->
      val context = requireNotNull(appContext.reactContext)
      val parsed = Uri.parse(uri)
      var name: String? = null
      if (parsed.scheme == "content") {
        try {
          context.contentResolver.query(parsed, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst() && !cursor.isNull(0)) name = cursor.getString(0)
          }
        } catch (_: Exception) {   }
      } else name = parsed.lastPathSegment
      val mime = if (parsed.scheme == "content") context.contentResolver.getType(parsed)
        else MimeTypeMap.getSingleton().getMimeTypeFromExtension(MimeTypeMap.getFileExtensionFromUrl(uri))
      mapOf("name" to name, "mime" to mime)
    }
    AsyncFunction("stage") { uri: String ->
      val context = requireNotNull(appContext.reactContext)
      val parsed = Uri.parse(uri)
      if (parsed.scheme != "content" && parsed.scheme != "file") throw IllegalArgumentException("Unsupported scheme: ${parsed.scheme}")
      val dir = incomingDir(context.cacheDir).apply { mkdirs() }
      val token = ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
      val target = File(dir, token)
      try {
        val input = context.contentResolver.openInputStream(parsed)
          ?: throw FileNotFoundException("The other app did not provide the file.")
        input.use { source -> target.outputStream().use { source.copyTo(it, 1 shl 16) } }
      } catch (e: Exception) { target.delete(); throw e }
      token
    }
    Function("release") { token: String ->
      if (TOKEN.matches(token)) File(incomingDir(requireNotNull(appContext.reactContext).cacheDir), token).delete()
      Unit
    }
    Events("onShared", "onOtaUpdated")
    Function("takeShared") {
      val intent = appContext.currentActivity?.intent ?: return@Function emptyList<String>()
      val uris = sharedUris(intent)
      intent.removeExtra(Intent.EXTRA_STREAM)
      if (intent.action == Intent.ACTION_VIEW && uris.isNotEmpty()) intent.data = null
      uris
    }
    OnNewIntent { intent ->
      val uris = sharedUris(intent)
      if (uris.isNotEmpty()) sendEvent("onShared", mapOf("uris" to uris))
    }
    AsyncFunction("shareFile") { path: String, name: String, mime: String ->
      val cacheRoot = requireNotNull(appContext.reactContext).cacheDir.canonicalFile
      val target = File(path).canonicalFile
      if (!target.path.startsWith(cacheRoot.path + File.separator) || !target.isFile) {
        throw FileNotFoundException("Invalid shared file")
      }
      val srv = shareServer ?: ShareHttpServer().also { it.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false); shareServer = it }
      val addresses = lanIpv4Addresses()
      if (shareAddress !in addresses) shareAddress = addresses.firstOrNull() ?: "127.0.0.1"
      val entry = srv.register(target, name, mime)
      buildSharePayload(entry, srv.listeningPort, addresses)
    }
    AsyncFunction("shareLinks") { id: String, preferred: String? ->
      val srv = shareServer ?: return@AsyncFunction null
      val addresses = lanIpv4Addresses()
      if (!preferred.isNullOrEmpty() && preferred in addresses) {
        shareAddress = preferred
      } else if (shareAddress !in addresses) {
        shareAddress = addresses.firstOrNull() ?: "127.0.0.1"
      }
      val entry = srv.find(id) ?: return@AsyncFunction null
      buildSharePayload(entry, srv.listeningPort, addresses)
    }
    AsyncFunction("unshareFile") { id: String ->
      val srv = shareServer ?: return@AsyncFunction false
      val removed = srv.remove(id)
      if (srv.isEmpty()) {
        srv.stop()
        shareServer = null
      }
      removed
    }
    OnDestroy {
      uninstallStylusHoverHook()
      server?.stop()
      server = null
      shareServer?.clearAll()
      shareServer?.stop()
      shareServer = null
    }
  }

  private fun performOtaUpdate(context: android.content.Context): Map<String, Any> {
    val remoteBase = "https://emefedez.github.io/NoteComplete/"
    return try {
      val manifestBytes = httpGetBytes("${remoteBase}reader-update.json", 10_000, 15_000)
        ?: return mapOf("updated" to false, "reason" to "http-error")
      val remoteObj = JSONObject(String(manifestBytes, Charsets.UTF_8))
      val bundled = context.assets.open("reader/precache.json").bufferedReader(Charsets.UTF_8).use { JSONObject(it.readText()) }
      val native = bundled.optJSONObject("native")?.optString("mobile").orEmpty()
      if (native.isEmpty() || native != remoteObj.optJSONObject("native")?.optString("mobile")) {
        return mapOf("updated" to false, "reason" to "native-update-required")
      }
      val remoteFilesObj = remoteObj.optJSONObject("files")
        ?: return mapOf("updated" to false, "reason" to "invalid-manifest")
      val remoteFiles = LinkedHashMap<String, String>()
      val keys = remoteFilesObj.keys()
      while (keys.hasNext()) {
        val k = keys.next()
        remoteFiles[k] = remoteFilesObj.optString(k, "")
      }
      if (!remoteFiles.containsKey("index.html")) return mapOf("updated" to false, "reason" to "invalid-manifest")

      val appVer = currentAppVersion(context)
      val otaDir = otaRootDir(context)
      val otaValid = isValidOtaDir(otaDir, appVer)
      val localFiles = HashMap<String, String>()
      try {
        val localStr = if (otaValid && File(otaDir, "precache.json").isFile) {
          File(otaDir, "precache.json").readText(Charsets.UTF_8)
        } else {
          context.assets.open("reader/precache.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
        }
        val localObj = JSONObject(localStr).optJSONObject("files")
        if (localObj != null) {
          val lk = localObj.keys()
          while (lk.hasNext()) {
            val k = lk.next()
            localFiles[k] = localObj.optString(k, "")
          }
        }
      } catch (_: Exception) { }

      val changedCount = remoteFiles.count { (rel, hash) -> localFiles[rel] != hash }
      if (changedCount == 0 && remoteFiles.size == localFiles.size) {
        return mapOf("updated" to false, "upToDate" to true)
      }

      val staging = File(context.filesDir, "reader-ota-staging")
      if (staging.exists()) staging.deleteRecursively()
      staging.mkdirs()

      var downloaded = 0
      for ((rel, hash) in remoteFiles) {
        require(rel.split('/').none { it.isEmpty() || it.startsWith(".") } &&
          !rel.contains('\\') && rel != "precache.json" && hash.matches(Regex("[a-f0-9]{16}")))
        val dest = File(staging, rel)
        dest.parentFile?.mkdirs()
        val sameHash = localFiles[rel] == hash
        var copied = false
        if (sameHash) {
          if (otaValid) {
            val src = File(otaDir, rel)
            if (src.isFile) {
              src.copyTo(dest, overwrite = true)
              copied = true
            }
          }
          if (!copied && !otaValid) {
            try {
              context.assets.open("reader/$rel").use { inp ->
                dest.outputStream().use { out -> inp.copyTo(out) }
              }
              copied = true
            } catch (_: Exception) { }
          }
        }
        if (!copied) {
          val source = if (rel == "index.html") "app.html" else rel
          val encodedPath = source.split("/").joinToString("/") { seg ->
            URLEncoder.encode(seg, "UTF-8").replace("+", "%20")
          }
          val fileBytes = httpGetBytes("$remoteBase$encodedPath?v=$hash", 10_000, 30_000)
            ?: throw java.io.IOException("Failed to fetch $rel")
          val actual = MessageDigest.getInstance("SHA-256").digest(fileBytes).take(8).joinToString("") { "%02x".format(it) }
          require(actual == hash) { "Reader update checksum mismatch for $rel" }
          dest.writeBytes(fileBytes)
          downloaded++
        }
      }

      File(staging, "precache.json").writeBytes(manifestBytes)
      File(staging, ".bundle-version").writeText(appVer, Charsets.UTF_8)
      File(staging, ".ready").writeText("1", Charsets.UTF_8)

      val pending = File(context.filesDir, "reader-ota-pending")
      pending.deleteRecursively()
      check(staging.renameTo(pending)) { "Could not stage reader update" }
      sendEvent("onOtaUpdated", mapOf("downloaded" to downloaded))
      mapOf("updated" to true, "downloaded" to downloaded)
    } catch (e: Exception) {
      mapOf("updated" to false, "error" to (e.message ?: "ota-error"))
    }
  }

  private fun buildSharePayload(entry: SharedNoteEntry, port: Int, addresses: List<String>): Map<String, Any> {
    val activeAddress = shareAddress.ifEmpty { addresses.firstOrNull() ?: "127.0.0.1" }
    val encoded = URLEncoder.encode(entry.name, "UTF-8").replace("+", "%20")
    return mapOf(
      "id" to entry.id,
      "name" to entry.name,
      "size" to entry.file.length(),
      "port" to port,
      "address" to activeAddress,
      "addresses" to addresses,
      "link" to "http://$activeAddress:$port/share/${entry.id}/${entry.token}/$encoded",
    )
  }
}

private val TOKEN = Regex("[0-9a-f]{32}")
private fun incomingDir(cache: File) = File(cache, "incoming")
private fun otaRootDir(context: android.content.Context) = File(context.filesDir, "reader-ota")

@Suppress("DEPRECATION")
private fun currentAppVersion(context: android.content.Context): String = try {
  context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: ""
} catch (_: Exception) { "" }

private fun isValidOtaDir(otaDir: File, appVersion: String): Boolean {
  val ready = File(otaDir, ".ready")
  val verFile = File(otaDir, ".bundle-version")
  if (!ready.isFile || !verFile.isFile) return false
  return try {
    verFile.readText(Charsets.UTF_8).trim() == appVersion.trim()
  } catch (_: Exception) { false }
}

private fun httpGetBytes(urlStr: String, connectMs: Int, readMs: Int): ByteArray? {
  val conn = (URL(urlStr).openConnection() as? HttpURLConnection) ?: return null
  return try {
    conn.requestMethod = "GET"
    conn.connectTimeout = connectMs
    conn.readTimeout = readMs
    conn.useCaches = false
    conn.setRequestProperty("Cache-Control", "no-cache")
    if (conn.responseCode != 200) return null
    conn.inputStream.use { it.readBytes() }
  } finally {
    conn.disconnect()
  }
}

@Suppress("DEPRECATION")
private fun sharedUris(intent: Intent): List<String> = when (intent.action) {
  Intent.ACTION_VIEW -> listOfNotNull(intent.data?.takeIf { it.scheme == "content" || it.scheme == "file" }?.toString())
  Intent.ACTION_SEND -> listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.toString())
  Intent.ACTION_SEND_MULTIPLE -> intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.map { it.toString() } ?: emptyList()
  else -> emptyList()
}

private class ReaderServer(
  private val assets: AssetManager,
  private val incoming: File,
  private val otaDir: File,
  private val appVersion: String,
) : NanoHTTPD("127.0.0.1", 8768) {
  private fun hasAsset(rel: String): Boolean = try {
    assets.open("reader/$rel").close()
    true
  } catch (_: java.io.IOException) { false }

  override fun serve(session: IHTTPSession): Response {
    if (session.method != Method.GET && session.method != Method.HEAD)
      return newFixedLengthResponse(Response.Status.METHOD_NOT_ALLOWED, "text/plain", "GET only")
    if (session.headers["host"] != "127.0.0.1:8768")
      return newFixedLengthResponse(Response.Status.FORBIDDEN, "text/plain", "Invalid host")
    val otaActive = isValidOtaDir(otaDir, appVersion)
    val defaultDoc = if ((otaActive && File(otaDir, "tabs.html").isFile) || hasAsset("tabs.html")) "tabs.html" else "index.html"
    val path = session.uri.removePrefix("/").ifEmpty { defaultDoc }
    if (path.split('/').any { it == ".." || it == "." } || path.contains('\\') || path.contains('\u0000'))
      return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found")
    if (path.startsWith("incoming/")) {
      val token = path.removePrefix("incoming/")
      val file = File(incoming, token)
      if (!TOKEN.matches(token) || !file.isFile) return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found")
      return newFixedLengthResponse(Response.Status.OK, "application/octet-stream", FileInputStream(file), file.length()).apply {
        addHeader("Cache-Control", "no-store")
        addHeader("X-Content-Type-Options", "nosniff")
      }
    }
    return try {
      val mime = when (path.substringAfterLast('.')) {
        "js", "mjs" -> "text/javascript"
        "wasm" -> "application/wasm"
        "json", "webmanifest" -> "application/json"
        "svg" -> "image/svg+xml"
        else -> getMimeTypeForFile(path)
      }
      val otaFile = if (otaActive) File(otaDir, path) else null
      val stream = if (otaFile != null && otaFile.isFile) FileInputStream(otaFile) else assets.open("reader/$path")
      newChunkedResponse(Response.Status.OK, mime, stream).apply {
        addHeader("Cache-Control", "no-store")
        addHeader("X-Content-Type-Options", "nosniff")
        addHeader("Cross-Origin-Opener-Policy", "same-origin")
        addHeader("Cross-Origin-Embedder-Policy", "credentialless")
      }
    } catch (_: java.io.IOException) {
      newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found")
    }
  }
}

private data class SharedNoteEntry(
  val id: String,
  val token: String,
  val name: String,
  val mime: String,
  val file: File
)

private fun lanIpv4Addresses(): List<String> {
  val out = mutableListOf<String>()
  val ifaces = Collections.list(NetworkInterface.getNetworkInterfaces() ?: return out)
  for (iface in ifaces) {
    if (!iface.isUp || iface.isLoopback || iface.isVirtual) continue
    for (addr in Collections.list(iface.inetAddresses)) {
      if (addr is Inet4Address && !addr.isLoopbackAddress) {
        addr.hostAddress?.let { ip -> if (!out.contains(ip)) out.add(ip) }
      }
    }
  }
  out.sortWith(compareBy { if (it.startsWith("192.168.") || it.startsWith("10.")) 0 else 1 })
  return out
}

private class ShareHttpServer : NanoHTTPD("0.0.0.0", 0) {
  private val entries = ConcurrentHashMap<String, SharedNoteEntry>()

  fun register(file: File, name: String, mime: String): SharedNoteEntry {
    val digest = MessageDigest.getInstance("SHA-256").digest("${System.nanoTime()}-${file.absolutePath}".toByteArray())
    val hex = digest.joinToString("") { "%02x".format(it) }
    val id = hex.substring(0, 12)
    val token = hex.substring(12, 44)
    val entry = SharedNoteEntry(id = id, token = token, name = name, mime = mime, file = file)
    entries[id] = entry
    return entry
  }

  fun find(id: String): SharedNoteEntry? = entries[id]

  fun remove(id: String): Boolean {
    val prev = entries.remove(id) ?: return false
    prev.file.delete()
    return true
  }

  fun clearAll() {
    for (entry in entries.values) {
      entry.file.delete()
    }
    entries.clear()
  }

  fun isEmpty(): Boolean = entries.isEmpty()

  override fun serve(session: IHTTPSession): Response {
    if (session.method != Method.GET && session.method != Method.HEAD) {
      return newFixedLengthResponse(Response.Status.METHOD_NOT_ALLOWED, "text/plain", "Method not allowed")
    }
    val parts = session.uri.trim('/').split('/')
    if (parts.size < 3 || parts[0] != "share") {
      return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found")
    }
    val id = parts[1]
    val token = session.parameters["t"]?.firstOrNull() ?: parts[2]
    val entry = entries[id] ?: return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Not found")
    if (token != entry.token || !entry.file.isFile) {
      return newFixedLengthResponse(Response.Status.FORBIDDEN, "text/plain", "Forbidden")
    }
    val encoded = URLEncoder.encode(entry.name, "UTF-8").replace("+", "%20")
    val response = if (session.method == Method.HEAD) {
      newFixedLengthResponse(Response.Status.OK, entry.mime, "")
    } else {
      newFixedLengthResponse(Response.Status.OK, entry.mime, ByteArrayInputStream(entry.file.readBytes()), entry.file.length())
    }
    response.addHeader("Content-Disposition", "attachment; filename*=UTF-8''$encoded")
    response.addHeader("Cache-Control", "no-store")
    return response
  }
}
