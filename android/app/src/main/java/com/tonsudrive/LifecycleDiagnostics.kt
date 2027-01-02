package com.tonsudrive

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.os.SystemClock
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit

internal class LifecycleDiagnostics(context: Context) {
  private val main = Handler(Looper.getMainLooper())
  private val writer = ScheduledThreadPoolExecutor(1).apply { removeOnCancelPolicy = true }
  private val power = context.getSystemService(PowerManager::class.java)
  private val session = UUID.randomUUID().toString()
  private val bootCount = runCatching {
    Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, -1)
      .takeIf { it >= 0 }
  }.getOrNull()
  private val started = observe()
  private val wakeDetection = WakeDetectionPolicy(started)
  private val dashboardWake = DashboardWakePolicy()
  private val startupRecovery = StartupRecoveryPolicy()
  var onStartupRecovery: ((StartupRecoveryEvent, Long?) -> Unit)? = null
  private val checkStartupRecovery = Runnable { evaluateStartupRecovery(observe()) }
  private var continuingStartup = false
  var onDashboardWake: ((DashboardWake, String?) -> Unit)? = null
  private val checkDashboardWake = Runnable { evaluateDashboardWake(observe()) }
  private var presentedStageWindow: Int? = null
  private val listeners = CopyOnWriteArraySet<() -> Unit>()

  // The writer owns the history and serializes restores, appends, snapshots and clears.
  private val preferences by lazy {
    context.getSharedPreferences("lifecycle_diagnostics", Context.MODE_PRIVATE)
  }
  private var storageError = false
  private val history by lazy {
    LifecycleHistory(runCatching { restore() }.getOrElse {
      storageError = true
      emptyList()
    })
  }
  private var pendingWrite: ScheduledFuture<*>? = null

  init {
    append(LifecycleEvent("Process initialized", started, "PID ${Process.myPid()}"), processStart = true)
    val screenEvents = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
          Intent.ACTION_SCREEN_ON -> record("SCREEN_ON", wakeSignal = WakeSignal.SCREEN_ON)
          Intent.ACTION_SCREEN_OFF -> record("SCREEN_OFF", flush = true, wakeSignal = WakeSignal.SCREEN_OFF)
        }
      }
    }
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_ON)
      addAction(Intent.ACTION_SCREEN_OFF)
    }
    try {
      if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(screenEvents, filter, Context.RECEIVER_NOT_EXPORTED)
      else context.registerReceiver(screenEvents, filter)
    } catch (_: SecurityException) {
      record("Screen broadcasts unavailable")
    }
  }

  private fun observe() = LifecycleObservation(
    session, bootCount, System.currentTimeMillis(), SystemClock.elapsedRealtime(),
    SystemClock.uptimeMillis(), runCatching { power?.isInteractive }.getOrNull(),
  )

  // Android callbacks already arrive on main. Bridge requests use the same queue.
  fun onMain(action: () -> Unit) {
    if (Looper.myLooper() == main.looper) action() else main.post { action() }
  }

  fun record(
    name: String,
    detail: String? = null,
    flush: Boolean = false,
    wakeSignal: WakeSignal? = null,
  ) {
    onMain {
      val now = observe()
      val wake = wakeSignal?.let { wakeDetection.observe(it, now) }
      append(LifecycleEvent(name, now, detail?.take(160), wake), flush)
      if (wakeSignal != null) {
        evaluateStartupRecovery(now)
        evaluateDashboardWake(now, wake?.result == "Candidate")
      }
    }
  }

  fun setWakeDashboard(windowId: Int, uncovered: Boolean, allowEarly: Boolean, recoveryUncovered: Boolean) {
    onMain {
      MainActivity.findWindow(windowId)?.apply {
        wakeDashboardUncovered = uncovered
        wakeEarlyConfirmationEnabled = allowEarly
        startupRecoveryUncovered = recoveryUncovered
      }
      if (!recoveryUncovered) rejectStartupRecovery("Dashboard covered", windowId)
      if (!uncovered) publishDashboardWake(dashboardWake.covered(windowId))
      else if (!allowEarly) dismissWakeStage(windowId, "Dashboard is no longer eligible to stage wake")
      evaluateDashboardWake(observe())
    }
  }

  fun dashboardHome() {
    rejectStartupRecovery("Home navigation discarded recovery")
    publishDashboardWake(dashboardWake.home())
    // Re-observe the current screen for a future, independently witnessed sleep.
    evaluateDashboardWake(observe())
  }

  fun claimDashboardWake(windowId: Int, id: Long, resolve: (Boolean) -> Unit) {
    onMain {
      evaluateDashboardWake(observe())
      val claimed = dashboardWake.claim(id, windowId) != null
      scheduleDashboardWakeCheck()
      resolve(claimed)
    }
  }

  fun finishDashboardWake(windowId: Int, id: Long) {
    onMain {
      dashboardWake.finish(id, windowId)
      updateWakeHud()
      scheduleDashboardWakeCheck()
    }
  }

  fun armStartupRecovery(windowId: Int, id: Int, video: Boolean) {
    onMain {
      if (power?.isInteractive == true) {
        startupRecovery.arm(
          StartupRun(windowId, id, video), MainActivity.recoveryDashboardWindow(), SystemClock.uptimeMillis(),
        )
      }
    }
  }

  fun finishStartupRecovery(windowId: Int, id: Int) {
    onMain {
      startupRecovery.finish(windowId, id)
      scheduleStartupRecoveryCheck()
    }
  }

  fun rejectStartupRecovery(reason: String, windowId: Int? = null) {
    publishStartupRecovery(startupRecovery.reject(reason, windowId))
  }

  fun witnessStartupPower() {
    val now = observe()
    if (now.interactive == false) evaluateStartupRecovery(now)
  }

  fun startupRecoveryPending(windowId: Int, id: Int, resolve: (Boolean) -> Unit) {
    onMain {
      evaluateStartupRecovery(observe())
      resolve(startupRecovery.pending(windowId, id))
    }
  }

  fun claimStartupRecovery(windowId: Int, id: Int, resolve: (Boolean) -> Unit) {
    onMain {
      val now = observe()
      evaluateStartupRecovery(now)
      val owner = MainActivity.recoveryDashboardWindow().takeIf { now.interactive == true }
      val activity = MainActivity.findWindow(windowId)
      val claimed = startupRecovery.claim(windowId, id, now.elapsedMs, owner, activity?.wakeDisplayOn == true)
      val resumed = claimed != null && (!claimed.video || activity?.startupVideo?.resumeAfterPower(id) == true)
      if (claimed != null && !resumed) rejectStartupRecovery("Saved cinematic surface unavailable", windowId)
      scheduleStartupRecoveryCheck()
      resolve(resumed)
    }
  }

  private fun evaluateStartupRecovery(now: LifecycleObservation) {
    val foreground = MainActivity.recoveryDashboardWindow()
    val displayOn = foreground?.let(MainActivity::findWindow)?.wakeDisplayOn == true
    publishStartupRecovery(startupRecovery.observe(now.elapsedMs, now.interactive, foreground, displayOn, now.uptimeMs))
  }

  private fun publishStartupRecovery(event: StartupRecoveryEvent?) {
    if (event != null) {
      val run = event.run
      val position = if (event.kind == "interrupted" && run.video) {
        MainActivity.findWindow(run.windowId)?.startupVideo?.pauseForPower(run.id)
      } else null
      if (event.suppressNewWake) {
        continuingStartup = true
        dashboardWake.suppressForStartupRecovery()
        updateWakeHud()
      }
      if (event.kind == "interrupted" && run.video && position == null) {
        rejectStartupRecovery("No valid cinematic playback position", run.windowId)
        return
      }
      val detail = listOfNotNull("Window ${run.windowId} · Run ${run.id}", position?.let { "Position $it ms" }, event.reason)
      recordWakeStartup("Startup recovery ${event.kind}", detail.joinToString(" · "))
      onStartupRecovery?.invoke(event, position)
    }
    scheduleStartupRecoveryCheck()
  }

  private fun scheduleStartupRecoveryCheck() {
    main.removeCallbacks(checkStartupRecovery)
    startupRecovery.nextCheck()?.let {
      main.postDelayed(checkStartupRecovery, (it - SystemClock.elapsedRealtime()).coerceAtLeast(0))
    }
  }

  fun recordWakeStartup(name: String, detail: String? = null) {
    onMain { record(name, listOfNotNull(detail, GpsPipeline.wakeGpsDetails()).joinToString(" · ")) }
  }

  fun dismissWakeStage(windowId: Int, reason: String) {
    dashboardWake.leaveStage(windowId, reason)?.let { publishDashboardWake(it, observe()) }
  }

  fun wakeHudAttached(windowId: Int, view: WakeHudView) {
    MainActivity.findWindow(windowId)?.wakeHud = view
    view.setStaged(dashboardWake.stagedWindow == windowId)
    wakeHudReadinessChanged(windowId)
  }

  fun wakeHudReadinessChanged(windowId: Int) {
    if (MainActivity.findWindow(windowId)?.canStageWake != true) {
      dismissWakeStage(windowId, "Existing Showroom artwork is not ready to stage")
    }
    evaluateDashboardWake(observe())
  }

  fun wakeHudDetached(windowId: Int, view: WakeHudView) {
    val activity = MainActivity.findWindow(windowId)
    if (activity?.wakeHud !== view) return
    activity.wakeHud = null
    dismissWakeStage(windowId, "Dashboard presentation surface detached")
  }

  fun wakePresentationMounted(windowId: Int) {
    if (dashboardWake.presentationMounted(windowId)) {
      updateWakeHud()
      scheduleDashboardWakeCheck()
    }
  }

  private fun evaluateDashboardWake(now: LifecycleObservation, detected: Boolean = false) {
    val staged = dashboardWake.stagedWindow
    if (now.interactive == true && staged != null && MainActivity.findWindow(staged)?.canStageWake != true) {
      dismissWakeStage(staged, "Dashboard can no longer stage the wake presentation")
    }
    val foreground = MainActivity.focusedDashboardWindow()
    val activity = foreground?.let(MainActivity::findWindow)
    val suspendAt = wakeDetection.dashboardSuspendObservedAt(now)
    val allowImmediate = activity?.canConfirmWakeEarly == true
    val stageAllowed = activity?.canStageWake == true
    // A continuation owns this power cycle. The diagnostic detector still records and deduplicates candidates.
    val decision = dashboardWake.observe(
      now.elapsedMs, now.interactive, foreground, detected && !continuingStartup, suspendAt, allowImmediate, stageAllowed,
    )
    if (continuingStartup && now.interactive == false) dashboardWake.suppressForStartupRecovery()
    val early = dashboardWake.confirmFromFocus(now, foreground, wakeDetection, allowImmediate && !continuingStartup)
    if (continuingStartup && now.interactive == true) continuingStartup = false
    if (early == null) publishDashboardWake(decision, now)
    else {
      append(LifecycleEvent("Dashboard wake confirmed", now, wake = early))
      publishDashboardWake(
        dashboardWake.observe(
          now.elapsedMs, now.interactive, foreground, true, suspendAt, allowImmediate, stageAllowed,
        ), now,
      )
    }
  }

  private fun publishDashboardWake(decision: DashboardWakeDecision?, now: LifecycleObservation = observe()) {
    updateWakeHud()
    decision?.reason?.let {
      recordWakeStartup(if (decision.cancel == null) "Wake startup rejected" else "Wake startup cancelled", it)
    }
    decision?.offer?.let { wake ->
      val focusMs = now.elapsedMs - checkNotNull(decision.focusedAt)
      val candidateMs = now.elapsedMs - wake.id
      recordWakeStartup(
        "Wake startup offered",
        "Window ${wake.windowId} · Focus to offer $focusMs ms · Candidate to offer $candidateMs ms",
      )
      onDashboardWake?.invoke(wake, null)
    }
    decision?.cancel?.let { onDashboardWake?.invoke(it, decision.reason) }
    scheduleDashboardWakeCheck()
  }

  private fun updateWakeHud() {
    val next = dashboardWake.stagedWindow
    if (next == presentedStageWindow) return
    presentedStageWindow?.let { previous ->
      MainActivity.findWindow(previous)?.wakeHud?.setStaged(false)
      record("Wake presentation unstaged", "Window $previous")
    }
    if (next != null) {
      MainActivity.findWindow(next)?.wakeHud?.setStaged(true)
      record("Wake presentation staged", "Window $next · Existing Showroom artwork")
    }
    presentedStageWindow = next
  }

  private fun scheduleDashboardWakeCheck() {
    main.removeCallbacks(checkDashboardWake)
    val deadline = dashboardWake.nextCheck() ?: return
    main.postDelayed(checkDashboardWake, (deadline - SystemClock.elapsedRealtime()).coerceAtLeast(0))
  }

  private fun append(event: LifecycleEvent, flush: Boolean = false, processStart: Boolean = false) {
    writer.execute {
      val entry = if (processStart) {
        event.copy(wake = WakeDetectionPolicy.processBaseline(
          history.snapshot().lastOrNull()?.observation, event.observation,
        ))
      } else event
      history.append(entry)
      if (flush) {
        persist()
      } else if (pendingWrite == null) {
        pendingWrite = writer.schedule({ persist() }, 150, TimeUnit.MILLISECONDS)
      }
      notifyChanged()
    }
  }

  fun snapshot(resolve: (String) -> Unit) {
    onMain {
      val now = observe()
      writer.execute {
        val events = history.snapshot()
        resolve(JSONObject().apply {
          put("current", now.toSnapshotJson(events.lastOrNull()?.observation))
          put("pid", Process.myPid())
          put("processStartedAt", started.wallMs)
          put("storageError", storageError)
          put("limit", LifecycleHistory.LIMIT)
          put("events", JSONArray().apply {
            events.forEachIndexed { index, event ->
              put(event.toJson(event.observation.toSnapshotJson(events.getOrNull(index - 1)?.observation)))
            }
          })
        }.toString())
      }
    }
  }

  fun clear(resolve: (Boolean) -> Unit) {
    onMain {
      writer.execute {
        history.clear()
        persist()
        resolve(!storageError)
        notifyChanged()
      }
    }
  }

  fun addListener(listener: () -> Unit) { listeners.add(listener) }
  fun removeListener(listener: () -> Unit) { listeners.remove(listener) }
  private fun notifyChanged() {
    if (listeners.isNotEmpty()) main.post { listeners.forEach { it() } }
  }

  private fun persist() {
    pendingWrite?.cancel(false)
    pendingWrite = null
    val hadError = storageError
    storageError = !runCatching {
      val saved = JSONArray()
      history.snapshot().forEach { event ->
        saved.put(event.toJson(event.observation.toJson()))
      }
      preferences.edit().putString("events_v1", saved.toString()).commit()
    }.getOrDefault(false)
    if (storageError != hadError) notifyChanged()
  }

  private fun restore(): List<LifecycleEvent> {
    val saved = JSONArray(preferences.getString("events_v1", "[]"))
    return (maxOf(0, saved.length() - LifecycleHistory.LIMIT) until saved.length()).map { index ->
      val item = saved.getJSONObject(index)
      LifecycleEvent(
        item.getString("name"),
        LifecycleObservation(
          item.getString("session"),
          if (item.isNull("bootCount")) null else item.getInt("bootCount"),
          item.getLong("wallMs"),
          item.getLong("elapsedMs"),
          item.getLong("uptimeMs"),
          if (item.isNull("interactive")) null else item.getBoolean("interactive"),
        ),
        if (item.isNull("detail")) null else item.getString("detail"),
        item.optJSONObject("wake")?.let { wake ->
          WakeAssessment(
            wake.getString("result"), wake.getString("reason"),
            if (wake.isNull("suspendedMs")) null else wake.getLong("suspendedMs"),
          )
        },
      )
    }
  }

  private fun LifecycleEvent.toJson(observationJson: JSONObject) = observationJson.apply {
    put("name", name)
    put("detail", detail ?: JSONObject.NULL)
    wake?.let { assessment ->
      put("wake", JSONObject().apply {
        put("result", assessment.result)
        put("reason", assessment.reason)
        put("suspendedMs", assessment.suspendedMs ?: JSONObject.NULL)
      })
    }
  }

  private fun LifecycleObservation.toJson() = JSONObject().apply {
    put("session", session)
    put("bootCount", bootCount ?: JSONObject.NULL)
    put("wallMs", wallMs)
    put("elapsedMs", elapsedMs)
    put("uptimeMs", uptimeMs)
    put("interactive", interactive ?: JSONObject.NULL)
  }

  private fun LifecycleObservation.toSnapshotJson(previous: LifecycleObservation?) = toJson().apply {
    val interval = since(previous)
    put("intervalElapsedMs", interval?.elapsedMs ?: JSONObject.NULL)
    put("intervalSuspendedMs", interval?.suspendedMs ?: JSONObject.NULL)
  }
}
