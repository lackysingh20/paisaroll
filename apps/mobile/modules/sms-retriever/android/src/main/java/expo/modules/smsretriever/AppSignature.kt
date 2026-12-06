package expo.modules.smsretriever

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import java.security.MessageDigest

/** Google's app-hash algorithm for SMS Retriever: base64(SHA-256("<package> <signature>"))[0, 11). */
object AppSignature {
  fun hash(context: Context): String? {
    val pkg = context.packageName
    val pm = context.packageManager
    val signature = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES).signingInfo?.apkContentsSigners?.firstOrNull()
    } else {
      @Suppress("DEPRECATION")
      pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES).signatures?.firstOrNull()
    } ?: return null
    val digest = MessageDigest.getInstance("SHA-256")
      .digest("$pkg ${signature.toCharsString()}".toByteArray(Charsets.UTF_8))
    return Base64.encodeToString(digest.copyOfRange(0, 9), Base64.NO_PADDING or Base64.NO_WRAP).substring(0, 11)
  }
}
