package com.tonsudrive

internal data class StartupRun(val windowId: Int, val id: Int, val video: Boolean)
internal data class StartupRecoveryEvent(
  val run: StartupRun,
  val kind: String,
  val reason: String? = null,
  val timelineLimitMs: Long? = null,
  val suppressNewWake: Boolean = false,
)

internal class StartupRecoveryPolicy {
  private var active: StartupRun? = null
  private var armedAtUptime: Long? = null
  private var deadline: Long? = null
  private var offered = false
  private var used = false

  fun arm(run: StartupRun, foreground: Int?, uptime: Long? = null) {
    if (foreground != run.windowId || active == run) return
    clear()
    active = run
    armedAtUptime = uptime
  }

  fun observe(
    now: Long, interactive: Boolean?, foreground: Int?, displayOn: Boolean, uptime: Long? = null,
  ): StartupRecoveryEvent? {
    val run = active ?: return null
    val expires = deadline
    if (expires != null && now >= expires) return reject("Recovery expired", run.windowId)
    if (interactive == null) return reject("Interactive state unavailable", run.windowId)
    if (!interactive) {
      if (used || offered) {
        val reason = if (used) "Recovery already used for this startup" else "Power interrupted again before recovery"
        return reject(reason, run.windowId)?.copy(suppressNewWake = true)
      }
      if (expires != null) return null
      deadline = now + RECOVERY_MS
      val limit = if (run.video || uptime == null) null else armedAtUptime?.let { (uptime - it).coerceAtLeast(0) }
      return StartupRecoveryEvent(run, "interrupted", timelineLimitMs = limit, suppressNewWake = true)
    }
    if (expires == null) {
      if (foreground != run.windowId) return reject("Dashboard lost foreground while interactive", run.windowId)
      return null
    }
    if (foreground != null && foreground != run.windowId) return reject("Another dashboard owns foreground", run.windowId)
    if (offered && foreground != run.windowId) return reject("Dashboard lost recovery focus", run.windowId)
    if (!offered && foreground == run.windowId && displayOn) {
      offered = true
      return StartupRecoveryEvent(run, "eligible")
    }
    return null
  }

  fun pending(windowId: Int, id: Int): Boolean =
    deadline != null && active?.let { it.windowId == windowId && it.id == id } == true

  fun claim(windowId: Int, id: Int, now: Long, foreground: Int?, displayOn: Boolean): StartupRun? {
    val run = active ?: return null
    if (!pending(windowId, id) || !offered || foreground != windowId || !displayOn ||
      now >= checkNotNull(deadline)
    ) return null
    deadline = null
    offered = false
    used = true
    return run
  }

  fun reject(reason: String, windowId: Int? = null): StartupRecoveryEvent? {
    val run = active ?: return null
    if (windowId != null && run.windowId != windowId) return null
    clear()
    return StartupRecoveryEvent(run, "rejected", reason)
  }

  fun finish(windowId: Int, id: Int) {
    if (active?.let { it.windowId == windowId && it.id == id } == true) clear()
  }

  fun nextCheck() = deadline

  private fun clear() {
    active = null
    armedAtUptime = null
    deadline = null
    offered = false
    used = false
  }

  companion object {
    const val RECOVERY_MS = 8_000L
  }
}
