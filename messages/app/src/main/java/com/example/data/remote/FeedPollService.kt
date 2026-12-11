package com.example.data.remote

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.example.MainActivity
import com.example.R
import com.example.data.local.LuxyLink
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Foreground-service poller so Luxytrades withdrawal receipts arrive as real
 * MPESA texts even with the app closed / screen off. Every few seconds it
 * fetches {linked site}/api/messages?username=<linked account> and runs the
 * result through [LuxyFeedIngest], which stores new rows and reports which
 * ones should buzz.
 */
class FeedPollService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var wakeLock: PowerManager.WakeLock? = null
    private val started = AtomicBoolean(false)

    override fun onCreate() {
        super.onCreate()
        LuxyNotifier.ensureChannels(this)
        startForeground(SERVICE_NOTIFICATION_ID, watcherNotification())
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startPollingOnce()
        return START_STICKY
    }

    private fun startPollingOnce() {
        if (!started.compareAndSet(false, true)) return
        scope.launch {
            delay(1_500)
            while (true) {
                // Hold a partial wake lock across the sleep interval too, not
                // just during the fetch. Without it the CPU sleeps between
                // ticks and Doze / OEM killers (Transsion "Hork" etc.) freeze
                // the delay() loop, so receipts only surface when the user
                // reopens the app. Re-acquiring each tick refreshes the capped
                // timeout so a wedged service can never drain the battery.
                // onDestroy() cancels this scope, so delay() throws and the
                // loop exits when the watcher stops.
                acquireWakeLock()
                pollOnce()
                delay(POLL_INTERVAL_MS)
            }
        }
    }

    private suspend fun pollOnce() {
        var identifier = LuxyLink.identifier(this)
        if (identifier == null) {
            // Zero-config: resolve the account from the SIM number once, then
            // remember it. Falls back to the manual link dialog when the SIM
            // number is not available or doesn't match any site account.
            val autoLinked = LuxyAutoLink.tryAutoLink(
                this,
                LuxyLink.baseUrl(this),
                LuxyAutoLink.simNumber(this)
            )
            if (!autoLinked) return
            identifier = LuxyLink.identifier(this) ?: return
        }
        try {
            val feed = withContext(Dispatchers.IO) {
                LuxyFeedClient.fetch(LuxyLink.baseUrl(this@FeedPollService), identifier)
            } ?: return // identity no longer resolves (unlinked/inactive) — retry next tick
            val notifyNow = LuxyFeedIngest.ingest(this, feed)
            for (message in notifyNow) {
                LuxyNotifier.notify(this, message.id, message.title, message.body)
            }
        } catch (_: Exception) {
            // transient network/API failure — the next tick retries
        }
    }

    private fun acquireWakeLock() {
        try {
            val power = getSystemService(POWER_SERVICE) as PowerManager
            val lock = wakeLock ?: power.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK, "example:luxy_poll",
            ).also { wakeLock = it }
            // Release-then-acquire refreshes the timeout on a non-reference-
            // counted lock (re-acquiring while held would throw).
            if (lock.isHeld) lock.release()
            lock.acquire(WAKE_LOCK_TIMEOUT_MS)
        } catch (_: Exception) {
        }
    }

    private fun releaseWakeLock() {
        try {
            wakeLock?.takeIf { it.isHeld }?.release()
        } catch (_: Exception) {
        }
    }

    /** The persistent, silent "Alert watcher" notification that keeps us alive. */
    private fun watcherNotification(): Notification {
        val click = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pending = PendingIntent.getActivity(
            this, WATCHER_REQUEST_CODE, click,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, "luxy_watcher")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Alerts active")
            .setContentText("Luxytrades payout alerts are on.")
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setOngoing(true)
            .setShowWhen(false)
            .setContentIntent(pending)
            .build()
    }

    override fun onDestroy() {
        scope.cancel()
        releaseWakeLock()
        super.onDestroy()
    }

    /**
     * Swipe-away insurance: removing the app from Recents is where OEM
     * killers are most aggressive, and START_STICKY restarts can be delayed
     * or dropped. Scheduling an allow-while-idle alarm revives the watcher a
     * few seconds later even under Doze, with no special alarm permission.
     */
    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        try {
            val alarm = getSystemService(ALARM_SERVICE) as android.app.AlarmManager
            val revive = PendingIntent.getService(
                this,
                2003,
                Intent(this, FeedPollService::class.java),
                PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_IMMUTABLE
            )
            alarm.setAndAllowWhileIdle(
                android.app.AlarmManager.RTC_WAKEUP,
                System.currentTimeMillis() + 5_000,
                revive
            )
        } catch (_: Exception) {
            // Watchdog + START_STICKY remain as fallbacks.
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        private const val POLL_INTERVAL_MS = 5_000L
        private const val WAKE_LOCK_TIMEOUT_MS = 60_000L
        private const val SERVICE_NOTIFICATION_ID = 2001
        private const val WATCHER_REQUEST_CODE = 2002

        /**
         * Disabled: the persistent "Alerts active" foreground notification is
         * gone. Payout alerts now arrive ONLY as real FCM pushes
         * (LuxyMessagingService → LuxyNotifier heads-up), so the shade shows
         * nothing except actual alerts. Cancels any leftover watcher
         * notification from a previous build that ran the poller.
         */
        fun ensureStarted(context: Context) {
            try {
                NotificationManagerCompat.from(context).cancel(SERVICE_NOTIFICATION_ID)
            } catch (_: Exception) {
            }
        }

        fun restartIfLinked(context: Context) {
            ensureStarted(context)
        }
    }
}
