import fs from 'node:fs';
import path from 'node:path';

const rawTarget = String(
  process.argv[2] || process.env.APP_MODE || process.env.VITE_APP_MODE || 'message'
)
  .trim()
  .toLowerCase();

const TARGET =
  rawTarget === 'admin'
    ? {
        mode: 'admin',
        appId: 'com.glamourgalleria.admin',
        appName: 'GG Admin Panel',
        themeColor: '#6D28D9',
      }
    : rawTarget === 'storefront' || rawTarget === 'customer'
      ? {
          mode: 'customer',
          appId: 'com.glamourgalleria.shopping',
          appName: 'GG SHOPPING',
          themeColor: '#7E22CE',
        }
      : {
          mode: 'message',
          appId: 'com.glamourgalleria.message',
          appName: 'GG MESSAGE',
          themeColor: '#0F4C5C',
        };

const androidDir = path.resolve(process.cwd(), 'android');
if (!fs.existsSync(androidDir)) {
  throw new Error(
    'android/ directory not found. Run `npx cap add android` before configure-android-project.mjs.'
  );
}

// 1. Update android/app/build.gradle namespace & applicationId
const buildGradlePath = path.join(androidDir, 'app', 'build.gradle');
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');
  gradle = gradle
    .replace(/applicationId\s+["'][^"']+["']/g, `applicationId "${TARGET.appId}"`)
    .replace(/namespace\s+["'][^"']+["']/g, `namespace "${TARGET.appId}"`);
  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
}

// 2. Update strings.xml app_name & custom scheme
const stringsPath = path.join(
  androidDir,
  'app',
  'src',
  'main',
  'res',
  'values',
  'strings.xml'
);
if (fs.existsSync(stringsPath)) {
  let xml = fs.readFileSync(stringsPath, 'utf8');
  xml = xml
    .replace(
      /<string name="app_name">.*?<\/string>/,
      `<string name="app_name">${TARGET.appName}</string>`
    )
    .replace(
      /<string name="title_activity_main">.*?<\/string>/,
      `<string name="title_activity_main">${TARGET.appName}</string>`
    )
    .replace(
      /<string name="package_name">.*?<\/string>/,
      `<string name="package_name">${TARGET.appId}</string>`
    )
    .replace(
      /<string name="custom_url_scheme">.*?<\/string>/,
      `<string name="custom_url_scheme">${TARGET.appId}</string>`
    );
  fs.writeFileSync(stringsPath, xml, 'utf8');
}

// 3. Configure AndroidManifest.xml with full WebRTC, Notification & explicit Contacts permissions
const manifestPath = path.join(
  androidDir,
  'app',
  'src',
  'main',
  'AndroidManifest.xml'
);
if (fs.existsSync(manifestPath)) {
  const requiredPermissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
    '<uses-permission android:name="android.permission.READ_CONTACTS" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    '<uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />',
    '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
  ];

  let manifest = fs.readFileSync(manifestPath, 'utf8');
  manifest = manifest.replace(/package="[^"]+"/, `package="${TARGET.appId}"`);

  // Strip old injected/default permissions so there are no duplicates
  manifest = manifest
    .replace(/\s*<uses-permission\b[^>]*\/>\s*/g, '\n    ')
    .replace(/\s*<uses-feature\b[^>]*\/>\s*/g, '\n    ');

  const permBlock = requiredPermissions.map((p) => `    ${p}`).join('\n');
  manifest = manifest.replace(
    /<\/manifest>/,
    `\n    <!-- GG MESSAGE / Storefront WebRTC, Media, Notification & Contacts Permissions -->\n${permBlock}\n</manifest>`
  );

  // Add clean singleTask & audio/screen config attributes if missing
  if (!manifest.includes('android:launchMode=')) {
    manifest = manifest.replace(
      /<activity/,
      '<activity\n            android:launchMode="singleTask"'
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// 4. Write MainActivity.java under target appId package with native audio routing, explicit contacts sync, & notifications
const javaSrcRoot = path.join(androidDir, 'app', 'src', 'main', 'java');
if (fs.existsSync(javaSrcRoot)) {
  // Remove previous MainActivity.java files generated under template package
  const walkAndRemoveMainActivity = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkAndRemoveMainActivity(fullPath);
      } else if (entry.name === 'MainActivity.java') {
        fs.unlinkSync(fullPath);
      }
    }
  };
  walkAndRemoveMainActivity(javaSrcRoot);

  const packageDir = path.join(javaSrcRoot, ...TARGET.appId.split('.'));
  fs.mkdirSync(packageDir, { recursive: true });
  const mainActivityPath = path.join(packageDir, 'MainActivity.java');

  const mainActivityJava = `package ${TARGET.appId};

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.ContactsContract;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.LinkedHashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String CALL_CHANNEL_ID = "gg_incoming_calls";
    private static final int CALL_NOTIFICATION_ID = 4401;

    private final ActivityResultLauncher<String> contactsPermissionLauncher =
        registerForActivityResult(
            new ActivityResultContracts.RequestPermission(),
            isGranted -> {
                if (Boolean.TRUE.equals(isGranted)) {
                    readDeviceContactsAsync();
                } else {
                    emitContactsResult("[]", "Contacts permission was denied on Android.");
                }
            }
        );

    private final ActivityResultLauncher<String> notificationsPermissionLauncher =
        registerForActivityResult(
            new ActivityResultContracts.RequestPermission(),
            isGranted -> {
                emitNotificationPermissionState(Boolean.TRUE.equals(isGranted) ? "granted" : "denied");
            }
        );

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ensureIncomingCallChannel();

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
            webView.addJavascriptInterface(new GgNativeBridge(), "GgNativeBridge");
        }
    }

    private void ensureIncomingCallChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel existing = nm.getNotificationChannel(CALL_CHANNEL_ID);
            if (existing == null) {
                NotificationChannel channel = new NotificationChannel(
                    CALL_CHANNEL_ID,
                    "Incoming GG MESSAGE Calls",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("High-priority alerts for incoming audio & video calls");
                channel.enableVibration(true);
                channel.setVibrationPattern(new long[] { 0, 320, 140, 320 });
                channel.setSound(
                    android.provider.Settings.System.DEFAULT_RINGTONE_URI,
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
                nm.createNotificationChannel(channel);
            }
        }
    }

    private void emitContactsResult(String json, String error) {
        runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String js = error == null
                ? "window.__ggOnNativeContactsResult && window.__ggOnNativeContactsResult(" + JSONObject.quote(json) + ");"
                : "window.__ggOnNativeContactsResult && window.__ggOnNativeContactsResult(" + JSONObject.quote(json) + ", " + JSONObject.quote(error) + ");";
            getBridge().getWebView().evaluateJavascript(js, null);
        });
    }

    private void emitNotificationPermissionState(String state) {
        runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String js = "window.__ggOnNativeNotificationPermission && window.__ggOnNativeNotificationPermission(" + JSONObject.quote(state) + ");";
            getBridge().getWebView().evaluateJavascript(js, null);
        });
    }

    private void readDeviceContactsAsync() {
        new Thread(() -> {
            JSONArray array = new JSONArray();
            Set<String> seenKeys = new LinkedHashSet<>();
            Cursor cursor = null;
            try {
                cursor = getContentResolver().query(
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[] {
                        ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                        ContactsContract.CommonDataKinds.Phone.NUMBER
                    },
                    null,
                    null,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC"
                );
                if (cursor != null) {
                    int nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME);
                    int numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER);
                    while (cursor.moveToNext() && array.length() < 1000) {
                        String name = nameIdx >= 0 ? cursor.getString(nameIdx) : "";
                        String phone = numIdx >= 0 ? cursor.getString(numIdx) : "";
                        String cleanPhone = phone == null ? "" : phone.trim();
                        String digits = cleanPhone.replaceAll("\\\\D", "");
                        if (digits.length() < 7) continue;
                        String dedupKey = digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
                        if (seenKeys.contains(dedupKey)) continue;
                        seenKeys.add(dedupKey);
                        JSONObject item = new JSONObject();
                        item.put("name", name == null ? "" : name.trim());
                        item.put("phone", cleanPhone);
                        array.put(item);
                    }
                }
                emitContactsResult(array.toString(), null);
            } catch (Exception ex) {
                emitContactsResult("[]", "Could not read Android contacts: " + ex.getMessage());
            } finally {
                if (cursor != null) {
                    try {
                        cursor.close();
                    } catch (Exception ignored) {}
                }
            }
        }).start();
    }

    private final class GgNativeBridge {
        @JavascriptInterface
        public void setSpeakerphone(boolean enabled) {
            runOnUiThread(() -> {
                try {
                    AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                    if (am == null) return;
                    am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                    am.setSpeakerphoneOn(enabled);
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void resetAudioRoute() {
            runOnUiThread(() -> {
                try {
                    AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                    if (am == null) return;
                    am.setSpeakerphoneOn(false);
                    am.setMode(AudioManager.MODE_NORMAL);
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void requestContactsSync() {
            runOnUiThread(() -> {
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS)
                        == PackageManager.PERMISSION_GRANTED) {
                    readDeviceContactsAsync();
                } else {
                    contactsPermissionLauncher.launch(Manifest.permission.READ_CONTACTS);
                }
            });
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33) {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                            == PackageManager.PERMISSION_GRANTED) {
                        emitNotificationPermissionState("granted");
                    } else {
                        notificationsPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS);
                    }
                } else {
                    emitNotificationPermissionState("granted");
                }
            });
        }

        @JavascriptInterface
        public void showIncomingCallNotification(String callId, String callerName, String mode) {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= 33 &&
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                            != PackageManager.PERMISSION_GRANTED) {
                        return;
                    }
                    ensureIncomingCallChannel();
                    Intent intent = new Intent(MainActivity.this, MainActivity.class);
                    intent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
                    intent.putExtra("ggCallId", callId);
                    int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                        : PendingIntent.FLAG_UPDATE_CURRENT;
                    PendingIntent pendingIntent = PendingIntent.getActivity(MainActivity.this, CALL_NOTIFICATION_ID, intent, piFlags);

                    String safeName = (callerName == null || callerName.trim().isEmpty()) ? "Customer" : callerName.trim();
                    String callType = "video".equalsIgnoreCase(mode) ? "Video Call" : "Audio Call";
                    NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, CALL_CHANNEL_ID)
                        .setSmallIcon(getApplicationInfo().icon)
                        .setContentTitle("Incoming GG MESSAGE " + callType)
                        .setContentText(safeName + " is calling you. Tap to answer.")
                        .setPriority(NotificationCompat.PRIORITY_MAX)
                        .setCategory(NotificationCompat.CATEGORY_CALL)
                        .setAutoCancel(true)
                        .setOngoing(true)
                        .setContentIntent(pendingIntent);

                    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.notify(CALL_NOTIFICATION_ID, builder.build());
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void cancelIncomingCallNotification(String callId) {
            runOnUiThread(() -> {
                try {
                    NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                    if (nm != null) {
                        nm.cancel(CALL_NOTIFICATION_ID);
                    }
                } catch (Exception ignored) {}
            });
        }
    }
}
`;

  fs.writeFileSync(mainActivityPath, mainActivityJava, 'utf8');
}

console.log(
  `Configured Android project for mode="${TARGET.mode}" (${TARGET.appId} / ${TARGET.appName})`
);
