package com.example.data.remote

import android.os.PowerManager
import android.util.Log
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * Firebase Cloud Messaging listener for Luxytrades receipts. The server sends
 * a HIGH-priority DATA message { id, title, body } the moment a payout is
 * confirmed, so Android wakes this process even when the app was swiped away
 * or the phone has been idle — no poller needs to survive for delivery.
 */
class LuxyMessagingService : FirebaseMessagingService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        // A push can cold-start this process without FeedPollService ever
        // running — without the channel created first, Android silently
        // drops the notification (the "only shows when I open the app" bug).
        LuxyNotifier.ensureChannels(this)

        val data = remoteMessage.data
        // Fall back to the notification payload if the server sent one
        // instead of pure data — a data-only message never reaches here
        // once the app is backgrounded, so we synthesize it ourselves.
        val id = data["id"] ?: remoteMessage.notification?.title?.let {
            "fbm_" + remoteMessage.messageId
        } ?: return
        val title = data["title"]?.takeIf { it.isNotBlank() } ?: "MPESA"
        val body = data["body"] ?: remoteMessage.notification?.body ?: return

        // Our own wake lock keeps the CPU alive until the DB write + notify()
        // finish, even when the app was swiped away and the device is dozing.
        // Timeout-guarded so a stuck coroutine can never drain the battery.
        val wake = holdWakeLock()
        scope.launch {
            try {
                // Store it in the MPESA thread first (same path the poller uses),
                // then buzz. If the phone is unlocked, this fires the heads-up
                // within a second of the payout landing server-side.
                LuxyFeedIngest.ingestPush(this@LuxyMessagingService, id, title, body)?.let { message ->
                    LuxyNotifier.notify(this@LuxyMessagingService, message.id, message.title, message.body)
                }
            } catch (t: Throwable) {
                Log.e(TAG, "push handling failed", t)
            } finally {
                releaseWakeLock(wake)
            }
        }
    }

    override fun onNewToken(token: String) {
        // The device token rotated — re-register against the linked account.
        Log.d(TAG, "FCM token rotated; re-registering device")
        val wake = holdWakeLock()
        scope.launch {
            try {
                LuxyPush.register(applicationContext)
            } finally {
                releaseWakeLock(wake)
            }
        }
    }

    private fun holdWakeLock(): PowerManager.WakeLock? =
        try {
            val power = getSystemService(POWER_SERVICE) as PowerManager
            power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "example:luxy_push").apply {
                acquire(WAKE_LOCK_TIMEOUT_MS)
            }
        } catch (t: Throwable) {
            Log.w(TAG, "wake lock unavailable: ${t.message}")
            null
        }

    private fun releaseWakeLock(wake: PowerManager.WakeLock?) {
        try {
            wake?.takeIf { it.isHeld }?.release()
        } catch (_: Exception) {
        }
    }

    private companion object {
        const val TAG = "LuxyPush"
        const val WAKE_LOCK_TIMEOUT_MS = 60_000L
    }
}
