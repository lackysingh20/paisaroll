package expo.modules.smsretriever

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.util.Log
import com.google.android.gms.auth.api.phone.SmsRetriever
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Status
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val SMS_EVENT = "onSms"
private const val TIMEOUT_EVENT = "onTimeout"

/**
 * Android SMS Retriever (master plan §6): Play services hands us the one sign-in SMS that ends
 * with this app's 11-character hash, for 5 minutes after start(). No SMS permission is needed.
 */
class SmsRetrieverModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.AppContextLost()
  private var receiver: BroadcastReceiver? = null

  override fun definition() = ModuleDefinition {
    Name("SmsRetriever")

    Events(SMS_EVENT, TIMEOUT_EVENT)

    AsyncFunction("start") { promise: Promise ->
      register()
      SmsRetriever.getClient(context).startSmsRetriever()
        .addOnSuccessListener { promise.resolve(null) }
        .addOnFailureListener { error -> promise.reject("ERR_SMS_RETRIEVER", error.message, error) }
    }

    Function("stop") { unregister() }

    /** The hash the server's SMS template must end with. Differs between debug and release keys. */
    Function("getAppHash") { AppSignature.hash(context) }

    OnDestroy { unregister() }
  }

  private fun register() {
    if (receiver != null) return
    val next = object : BroadcastReceiver() {
      override fun onReceive(c: Context, intent: Intent) {
        if (intent.action != SmsRetriever.SMS_RETRIEVED_ACTION) return
        val extras = intent.extras ?: return
        @Suppress("DEPRECATION")
        val status = extras.get(SmsRetriever.EXTRA_STATUS) as? Status ?: return
        try {
          when (status.statusCode) {
            CommonStatusCodes.SUCCESS ->
              sendEvent(SMS_EVENT, mapOf("message" to (extras.getString(SmsRetriever.EXTRA_SMS_MESSAGE) ?: "")))
            CommonStatusCodes.TIMEOUT -> sendEvent(TIMEOUT_EVENT, mapOf<String, Any?>())
          }
        } catch (error: Throwable) {
          Log.e("SmsRetriever", "Failed to emit SMS event: ${error.message}")
        }
      }
    }
    val filter = IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      context.registerReceiver(next, filter, SmsRetriever.SEND_PERMISSION, null, Context.RECEIVER_EXPORTED)
    } else {
      context.registerReceiver(next, filter, SmsRetriever.SEND_PERMISSION, null)
    }
    receiver = next
  }

  private fun unregister() {
    receiver?.let { runCatching { context.unregisterReceiver(it) } }
    receiver = null
  }
}
