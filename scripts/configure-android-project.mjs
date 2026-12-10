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

// 1. Update android/app/build.gradle namespace, applicationId & version metadata
let manifestVersionCode = TARGET.mode === 'message' ? 2 : 1;
let manifestVersionName = TARGET.mode === 'message' ? '1.1.0' : '1.0.0';
if (TARGET.mode === 'message') {
  const apkManifestPath = path.resolve(process.cwd(), 'public', 'apk-version.json');
  if (fs.existsSync(apkManifestPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(apkManifestPath, 'utf8'));
      const jsonCode = Number.parseInt(String(parsed?.latestVersionCode ?? ''), 10);
      const jsonName = String(parsed?.latestVersionName || '').trim();
      if (Number.isInteger(jsonCode) && jsonCode > 0) {
        manifestVersionCode = jsonCode;
      }
      if (jsonName) {
        manifestVersionName = jsonName;
      }
    } catch {
      // keep safe fallback 2 / 1.1.0
    }
  }
}

const buildGradlePath = path.join(androidDir, 'app', 'build.gradle');
let appliedVersionCode = manifestVersionCode;
let appliedVersionName = manifestVersionName;
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');
  gradle = gradle
    .replace(/applicationId\s+["'][^"']+["']/g, `applicationId "${TARGET.appId}"`)
    .replace(/namespace\s+["'][^"']+["']/g, `namespace "${TARGET.appId}"`);

  const envVersionCode = Number.parseInt(String(process.env.GG_ANDROID_VERSION_CODE || '').trim(), 10);
  appliedVersionCode =
    Number.isInteger(envVersionCode) && envVersionCode > 0 ? envVersionCode : manifestVersionCode;
  gradle = gradle.replace(/versionCode\s+\d+/g, `versionCode ${appliedVersionCode}`);

  const envVersionName = String(process.env.GG_ANDROID_VERSION_NAME || '').trim();
  appliedVersionName = (envVersionName || manifestVersionName).replace(/"/g, '');
  if (appliedVersionName) {
    gradle = gradle.replace(
      /versionName\s+["'][^"']+["']/g,
      `versionName "${appliedVersionName}"`
    );
  }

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

// 3. Configure AndroidManifest.xml with full WebRTC, Notification, Foreground Service, FullScreenIntent & Contacts permissions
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
    '<uses-permission android:name="android.permission.READ_PHONE_NUMBERS" />',
    '<uses-permission android:name="android.permission.READ_PHONE_STATE" android:maxSdkVersion="29" />',
    '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />',
    '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
    '<uses-permission android:name="android.permission.VIBRATE" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_PHONE_CALL" />',
    '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />',
    '<uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />',
    '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
    '<uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />',
    '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    '<uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />',
    '<uses-feature android:name="android.hardware.microphone" android:required="false" />',
  ];

  let manifest = fs.readFileSync(manifestPath, 'utf8');
  manifest = manifest.replace(/package="[^"]+"/, `package="${TARGET.appId}"`);

  // Strip old injected/default permissions and previously injected service/receiver
  manifest = manifest
    .replace(/\s*<uses-permission\b[^>]*\/>\s*/g, '\n    ')
    .replace(/\s*<uses-feature\b[^>]*\/>\s*/g, '\n    ')
    .replace(/\s*<service\s+android:name="\.GgCallMonitorService"[\s\S]*?\/>\s*/g, '\n        ')
    .replace(/\s*<receiver\s+android:name="\.GgCallActionReceiver"[\s\S]*?\/>\s*/g, '\n        ')
    .replace(/\s*<receiver\s+android:name="\.GgMessageReplyReceiver"[\s\S]*?\/>\s*/g, '\n        ');

  const permBlock = requiredPermissions.map((p) => `    ${p}`).join('\n');
  manifest = manifest.replace(
    /<\/manifest>/,
    `\n    <!-- GG MESSAGE / Storefront WebRTC, Media, Background Call/Message Service & Contacts Permissions -->\n${permBlock}\n</manifest>`
  );

  // Add clean singleTask + lock-screen wakeup attributes on MainActivity if missing
  if (!manifest.includes('android:launchMode=')) {
    manifest = manifest.replace(
      /<activity/,
      '<activity\n            android:launchMode="singleTask"\n            android:showWhenLocked="true"\n            android:turnScreenOn="true"'
    );
  } else {
    if (!manifest.includes('android:showWhenLocked=')) {
      manifest = manifest.replace(
        /<activity/,
        '<activity\n            android:showWhenLocked="true"'
      );
    }
    if (!manifest.includes('android:turnScreenOn=')) {
      manifest = manifest.replace(
        /<activity/,
        '<activity\n            android:turnScreenOn="true"'
      );
    }
  }

  // Register foreground monitor service, call Decline receiver, and inline chat Reply receiver inside <application>
  manifest = manifest.replace(
    /<\/application>/,
    `        <service
            android:name=".GgCallMonitorService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="dataSync" />
        <receiver
            android:name=".GgCallActionReceiver"
            android:enabled="true"
            android:exported="false" />
        <receiver
            android:name=".GgMessageReplyReceiver"
            android:enabled="true"
            android:exported="false" />
    </application>`
  );

  if (!manifest.includes('androidx.core.content.FileProvider')) {
    manifest = manifest.replace(
      /<\/application>/,
      `        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>
    </application>`
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// Ensure FileProvider file_paths.xml covers internal app-external Downloads folder for in-app APK installer
const xmlDir = path.join(androidDir, 'app', 'src', 'main', 'res', 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const filePathsXmlPath = path.join(xmlDir, 'file_paths.xml');
fs.writeFileSync(
  filePathsXmlPath,
  `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <external-path name="my_images" path="." />
    <external-files-path name="gg_app_downloads" path="." />
    <cache-path name="my_cache_images" path="." />
</paths>
`,
  'utf8'
);

// 4. Write MainActivity.java, GgCallMonitorService.java, GgCallActionReceiver.java & GgMessageReplyReceiver.java under target appId package
const javaSrcRoot = path.join(androidDir, 'app', 'src', 'main', 'java');
if (fs.existsSync(javaSrcRoot)) {
  const managedJavaNames = new Set([
    'MainActivity.java',
    'GgCallMonitorService.java',
    'GgCallActionReceiver.java',
    'GgMessageReplyReceiver.java',
  ]);
  const walkAndRemoveManaged = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkAndRemoveManaged(fullPath);
      } else if (managedJavaNames.has(entry.name)) {
        fs.unlinkSync(fullPath);
      }
    }
  };
  walkAndRemoveManaged(javaSrcRoot);

  const packageDir = path.join(javaSrcRoot, ...TARGET.appId.split('.'));
  fs.mkdirSync(packageDir, { recursive: true });

  const mainActivityJava = `package ${TARGET.appId};

import android.Manifest;
import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.telephony.SubscriptionInfo;
import android.telephony.SubscriptionManager;
import android.telephony.TelephonyManager;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileInputStream;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    public static final String PREFS_NAME = "gg_native_prefs";
    public static final String PREF_UID = "gg_uid";
    public static final String PREF_USER_NAME = "gg_user_name";
    public static final String PREF_SEEN_THREADS = "gg_seen_threads";
    public static final String CALL_CHANNEL_ID = "gg_incoming_calls_v2";
    public static final String MSG_CHANNEL_ID = "gg_messages_v2";
    public static final int CALL_NOTIFICATION_ID = 4401;

    private static volatile boolean appInForeground = false;
    private String pendingLaunchActionJson = null;
    private PowerManager.WakeLock proximityWakeLock = null;
    private PowerManager.WakeLock callCpuWakeLock = null;
    private WifiManager.WifiLock callWifiLock = null;
    private boolean activeCallOngoing = false;
    private String currentAudioRoute = "earpiece";
    private SensorManager sensorManager = null;
    private Sensor proximitySensor = null;
    private boolean proximityEnabled = false;
    private boolean clearedInitialCache = false;
    private long lastPausedAtMs = 0L;
    private long activeApkDownloadId = -1L;
    private File pendingApkInstallFile = null;
    private boolean waitingUnknownSourcesPermission = false;
    private final Handler apkUpdateHandler = new Handler(Looper.getMainLooper());
    private BroadcastReceiver apkDownloadReceiver = null;
    private BroadcastReceiver audioScoReceiver = null;
    private Object audioDeviceCallbackObj = null;
    private Runnable apkProgressRunnable = null;

    private final SensorEventListener proximitySensorListener = new SensorEventListener() {
        @Override
        public void onSensorChanged(SensorEvent event) {
            if (!proximityEnabled || event == null || event.sensor == null || event.values == null || event.values.length == 0) {
                return;
            }
            float distance = event.values[0];
            float maxRange = event.sensor.getMaximumRange();
            boolean isNear = distance < 5.0f && distance < maxRange;
            emitProximityState(isNear);
        }

        @Override
        public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    };

    public static boolean isAppInForeground() {
        return appInForeground;
    }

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

    private final ActivityResultLauncher<String[]> startupPermissionsLauncher =
        registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            results -> {
                emitStartupPermissionsState();
            }
        );

    private final ActivityResultLauncher<String[]> simPhonePermissionLauncher =
        registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            results -> {
                boolean hasNumPerm = ContextCompat.checkSelfPermission(
                    MainActivity.this,
                    Manifest.permission.READ_PHONE_NUMBERS
                ) == PackageManager.PERMISSION_GRANTED;
                boolean hasStatePerm = Build.VERSION.SDK_INT < 30 && ContextCompat.checkSelfPermission(
                    MainActivity.this,
                    Manifest.permission.READ_PHONE_STATE
                ) == PackageManager.PERMISSION_GRANTED;
                if (hasNumPerm || hasStatePerm) {
                    readSimPhoneNumberAsync();
                } else {
                    emitSimPhoneResult("", "Phone number permission was not granted.");
                }
            }
        );

    private final ActivityResultLauncher<String> bluetoothPermissionLauncher =
        registerForActivityResult(
            new ActivityResultContracts.RequestPermission(),
            isGranted -> {
                if (Boolean.TRUE.equals(isGranted) && "bluetooth".equals(currentAudioRoute)) {
                    applyAudioRouteInternal("bluetooth");
                }
                emitAudioRouteChanged();
            }
        );

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }

        ensureNotificationChannels(this);
        ensureApkDownloadReceiver();
        registerAudioRoutingCallbacks();
        captureLaunchIntent(getIntent(), false);

        SharedPreferences bootPrefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String savedUid = bootPrefs.getString(PREF_UID, "");
        if (savedUid != null && !savedUid.trim().isEmpty()) {
            GgCallMonitorService.startMonitor(this);
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            webView.addJavascriptInterface(new GgNativeBridge(), "GgNativeBridge");

            if (!clearedInitialCache) {
                clearedInitialCache = true;
                webView.clearCache(true);
                String currentUrl = webView.getUrl();
                String serverUrl = getBridge().getServerUrl();
                String targetBase = (currentUrl != null && currentUrl.startsWith("https://"))
                    ? currentUrl
                    : (serverUrl != null ? serverUrl : "");
                if (targetBase.startsWith("https://") &&
                    targetBase.contains("glamourgalleria.top") &&
                    !targetBase.contains("gg_boot=")) {
                    String sep = targetBase.contains("?") ? "&" : "?";
                    webView.stopLoading();
                    webView.loadUrl(targetBase + sep + "gg_boot=" + System.currentTimeMillis());
                }
            }
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        appInForeground = true;
        GgCallMonitorService.stopActiveRingtone();
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                WebSettings settings = webView.getSettings();
                settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
                if (lastPausedAtMs > 0L && (System.currentTimeMillis() - lastPausedAtMs) > 15_000L && !activeCallOngoing) {
                    webView.clearCache(true);
                }
            }
        } catch (Exception ignored) {}

        if (waitingUnknownSourcesPermission && pendingApkInstallFile != null && pendingApkInstallFile.exists()) {
            waitingUnknownSourcesPermission = false;
            boolean allowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls();
            if (allowed) {
                launchApkInstaller(pendingApkInstallFile);
            } else {
                emitApkUpdateStatus(
                    "permission_required",
                    100,
                    pendingApkInstallFile.length(),
                    pendingApkInstallFile.length(),
                    "Allow \\"Install unknown apps\\" for GG MESSAGE to complete the update."
                );
            }
        }
    }

    @Override
    public void onPause() {
        appInForeground = false;
        lastPausedAtMs = System.currentTimeMillis();
        // Keep PROXIMITY_SCREEN_OFF_WAKE_LOCK & call wake locks active when screen turns off near ear or over lock screen
        super.onPause();
    }

    @Override
    public void onDestroy() {
        disableProximityScreenOff();
        releaseCallContinuityLocks();
        unregisterAudioRoutingCallbacks();
        stopApkProgressPolling();
        if (apkDownloadReceiver != null) {
            try {
                unregisterReceiver(apkDownloadReceiver);
            } catch (Exception ignored) {}
            apkDownloadReceiver = null;
        }
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureLaunchIntent(intent, true);
    }

    private void captureLaunchIntent(Intent intent, boolean dispatchImmediately) {
        if (intent == null) return;
        String action = intent.getStringExtra("ggAction");
        String callId = intent.getStringExtra("ggCallId");
        String threadId = intent.getStringExtra("ggThreadId");

        if ((action == null || action.trim().isEmpty()) && callId != null && !callId.trim().isEmpty()) {
            action = "open_call";
        }
        if (action == null || action.trim().isEmpty()) return;

        try {
            JSONObject payload = new JSONObject();
            payload.put("action", action.trim());
            if (callId != null && !callId.trim().isEmpty()) {
                payload.put("callId", callId.trim());
                cancelCallNotification(this);
                GgCallMonitorService.stopActiveRingtone();
            }
            if (threadId != null && !threadId.trim().isEmpty()) {
                payload.put("threadId", threadId.trim());
                cancelThreadNotification(this, threadId.trim());
            }
            String json = payload.toString();
            pendingLaunchActionJson = json;

            if (dispatchImmediately) {
                runOnUiThread(() -> {
                    if (getBridge() != null && getBridge().getWebView() != null) {
                        String js = "window.dispatchEvent(new CustomEvent('gg-native-call-intent', { detail: " + json + " }));";
                        getBridge().getWebView().evaluateJavascript(js, null);
                    }
                });
            }
        } catch (Exception ignored) {}
    }

    public static void ensureNotificationChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (nm.getNotificationChannel(CALL_CHANNEL_ID) == null) {
            NotificationChannel callChannel = new NotificationChannel(
                CALL_CHANNEL_ID,
                "Incoming GG MESSAGE Calls",
                NotificationManager.IMPORTANCE_HIGH
            );
            callChannel.setDescription("High-priority alerts and full-screen ringtone for incoming audio & video calls");
            callChannel.enableVibration(true);
            callChannel.setVibrationPattern(new long[] { 0, 380, 180, 380 });
            callChannel.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
            callChannel.setSound(
                android.provider.Settings.System.DEFAULT_RINGTONE_URI,
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
            nm.createNotificationChannel(callChannel);
        }

        if (nm.getNotificationChannel(MSG_CHANNEL_ID) == null) {
            NotificationChannel msgChannel = new NotificationChannel(
                MSG_CHANNEL_ID,
                "GG MESSAGE Chats",
                NotificationManager.IMPORTANCE_HIGH
            );
            msgChannel.setDescription("New message notifications from contacts and customers");
            msgChannel.enableVibration(true);
            msgChannel.setVibrationPattern(new long[] { 0, 160, 80, 160 });
            nm.createNotificationChannel(msgChannel);
        }
    }

    public static int pendingIntentFlags() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
            ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            : PendingIntent.FLAG_UPDATE_CURRENT;
    }

    public static void postIncomingCallNotification(Context ctx, String callId, String callerName, String mode) {
        try {
            if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            ensureNotificationChannels(ctx);

            Intent fullScreenIntent = new Intent(ctx, MainActivity.class);
            fullScreenIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
            fullScreenIntent.putExtra("ggAction", "open_call");
            fullScreenIntent.putExtra("ggCallId", callId);
            PendingIntent fullScreenPi = PendingIntent.getActivity(ctx, CALL_NOTIFICATION_ID, fullScreenIntent, pendingIntentFlags());

            Intent acceptIntent = new Intent(ctx, MainActivity.class);
            acceptIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
            acceptIntent.putExtra("ggAction", "accept_call");
            acceptIntent.putExtra("ggCallId", callId);
            PendingIntent acceptPi = PendingIntent.getActivity(ctx, CALL_NOTIFICATION_ID + 1, acceptIntent, pendingIntentFlags());

            Intent declineIntent = new Intent(ctx, GgCallActionReceiver.class);
            declineIntent.setAction(GgCallActionReceiver.ACTION_DECLINE_CALL);
            declineIntent.putExtra("ggCallId", callId);
            PendingIntent declinePi = PendingIntent.getBroadcast(ctx, CALL_NOTIFICATION_ID + 2, declineIntent, pendingIntentFlags());

            String safeName = (callerName == null || callerName.trim().isEmpty()) ? "Customer" : callerName.trim();
            String callType = "video".equalsIgnoreCase(mode) ? "Video Call" : "Audio Call";

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CALL_CHANNEL_ID)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle("Incoming GG MESSAGE " + callType)
                .setContentText(safeName + " is calling you")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(fullScreenPi)
                .setFullScreenIntent(fullScreenPi, true)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePi)
                .addAction(android.R.drawable.ic_menu_call, "Accept", acceptPi);

            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(CALL_NOTIFICATION_ID, builder.build());
            }
        } catch (Exception ignored) {}
    }

    public static void cancelCallNotification(Context ctx) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(CALL_NOTIFICATION_ID);
            }
        } catch (Exception ignored) {}
    }

    public static void postChatMessageNotification(Context ctx, String threadId, String senderName, String previewText) {
        postChatMessageNotification(ctx, threadId, senderName, previewText, "", "");
    }

    public static void postChatMessageNotification(
        Context ctx,
        String threadId,
        String senderName,
        String previewText,
        String peerId,
        String connectionId
    ) {
        try {
            if (Build.VERSION.SDK_INT >= 33 &&
                ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            ensureNotificationChannels(ctx);

            String safeThreadId = threadId == null ? "general" : threadId.trim();
            String safeSender = (senderName == null || senderName.trim().isEmpty()) ? "Customer" : senderName.trim();
            String safePreview = (previewText == null || previewText.trim().isEmpty()) ? "Sent a message" : previewText.trim();
            String safePeerId = peerId == null ? "" : peerId.trim();
            String safeConnId = connectionId == null ? "" : connectionId.trim();
            int notifId = 5100 + Math.abs(safeThreadId.hashCode() % 10000);

            Intent openIntent = new Intent(ctx, MainActivity.class);
            openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
            openIntent.putExtra("ggAction", "open_thread");
            openIntent.putExtra("ggThreadId", safeThreadId);
            PendingIntent openPi = PendingIntent.getActivity(ctx, notifId, openIntent, pendingIntentFlags());

            RemoteInput remoteInput = new RemoteInput.Builder(GgMessageReplyReceiver.KEY_TEXT_REPLY)
                .setLabel("Reply to " + safeSender)
                .build();

            Intent replyIntent = new Intent(ctx, GgMessageReplyReceiver.class);
            replyIntent.setAction(GgMessageReplyReceiver.ACTION_REPLY_MESSAGE);
            replyIntent.putExtra("ggThreadId", safeThreadId);
            replyIntent.putExtra("ggPeerId", safePeerId);
            replyIntent.putExtra("ggSenderName", safeSender);
            replyIntent.putExtra("ggConnectionId", safeConnId);
            replyIntent.putExtra("ggNotifId", notifId);
            int replyFlags = Build.VERSION.SDK_INT >= 31
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent replyPi = PendingIntent.getBroadcast(
                ctx,
                notifId + 10000,
                replyIntent,
                replyFlags
            );

            NotificationCompat.Action replyAction = new NotificationCompat.Action.Builder(
                android.R.drawable.ic_menu_send,
                "Reply",
                replyPi
            )
                .addRemoteInput(remoteInput)
                .setAllowGeneratedReplies(true)
                .build();

            NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, MSG_CHANNEL_ID)
                .setSmallIcon(ctx.getApplicationInfo().icon)
                .setContentTitle(safeSender)
                .setContentText(safePreview)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(safePreview))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setAutoCancel(true)
                .setContentIntent(openPi)
                .addAction(replyAction);

            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(notifId, builder.build());
            }
        } catch (Exception ignored) {}
    }

    public static void cancelThreadNotification(Context ctx, String threadId) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (threadId == null || threadId.trim().isEmpty()) {
                nm.cancelAll();
            } else {
                int notifId = 5100 + Math.abs(threadId.trim().hashCode() % 10000);
                nm.cancel(notifId);
            }
        } catch (Exception ignored) {}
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

    private void emitStartupPermissionsState() {
        boolean notifGranted = Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        boolean contactsGranted =
            ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS)
                == PackageManager.PERMISSION_GRANTED;
        try {
            JSONObject obj = new JSONObject();
            obj.put("notifications", notifGranted ? "granted" : "denied");
            obj.put("contacts", contactsGranted ? "granted" : "denied");
            final String json = obj.toString();
            runOnUiThread(() -> {
                if (getBridge() == null || getBridge().getWebView() == null) return;
                String js = "window.__ggOnNativeStartupPermissionsResult && window.__ggOnNativeStartupPermissionsResult(" + JSONObject.quote(json) + ");";
                getBridge().getWebView().evaluateJavascript(js, null);
            });
        } catch (Exception ignored) {}
    }

    private void emitSimPhoneResult(String phone, String error) {
        runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String js = error == null
                ? "window.__ggOnNativeSimPhoneResult && window.__ggOnNativeSimPhoneResult(" + JSONObject.quote(phone == null ? "" : phone) + ");"
                : "window.__ggOnNativeSimPhoneResult && window.__ggOnNativeSimPhoneResult(" + JSONObject.quote(phone == null ? "" : phone) + ", " + JSONObject.quote(error) + ");";
            getBridge().getWebView().evaluateJavascript(js, null);
        });
    }

    private void emitProximityState(boolean isNear) {
        runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String js = "window.__ggOnNativeProximityState && window.__ggOnNativeProximityState(" + (isNear ? "true" : "false") + ");";
            getBridge().getWebView().evaluateJavascript(js, null);
        });
    }

    private synchronized void enableProximityScreenOff() {
        proximityEnabled = true;
        try {
            if (sensorManager == null) {
                sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
            }
            if (sensorManager != null) {
                if (proximitySensor == null) {
                    proximitySensor = sensorManager.getDefaultSensor(Sensor.TYPE_PROXIMITY);
                }
                if (proximitySensor != null) {
                    sensorManager.unregisterListener(proximitySensorListener);
                    sensorManager.registerListener(
                        proximitySensorListener,
                        proximitySensor,
                        SensorManager.SENSOR_DELAY_NORMAL
                    );
                }
            }
        } catch (Exception ignored) {}

        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                int proximityLevel = 32; // PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK
                boolean supported = Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP || pm.isWakeLockLevelSupported(proximityLevel);
                if (supported) {
                    if (proximityWakeLock == null) {
                        proximityWakeLock = pm.newWakeLock(proximityLevel, "ggmessage:CallProximity");
                        proximityWakeLock.setReferenceCounted(false);
                    }
                    if (!proximityWakeLock.isHeld()) {
                        proximityWakeLock.acquire(4L * 60L * 60L * 1000L);
                    }
                }
            }
        } catch (Exception ignored) {}
    }

    private synchronized void disableProximityScreenOff() {
        proximityEnabled = false;
        try {
            if (sensorManager != null) {
                sensorManager.unregisterListener(proximitySensorListener);
            }
        } catch (Exception ignored) {}

        try {
            if (proximityWakeLock != null && proximityWakeLock.isHeld()) {
                proximityWakeLock.release();
            }
        } catch (Exception ignored) {}

        emitProximityState(false);
    }

    private boolean isBluetoothDeviceAvailable(AudioManager am) {
        if (am == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                List<AudioDeviceInfo> commDevices = am.getAvailableCommunicationDevices();
                if (commDevices != null) {
                    for (AudioDeviceInfo dev : commDevices) {
                        int type = dev.getType();
                        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                            type == 26 ||
                            type == 27) {
                            return true;
                        }
                    }
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                AudioDeviceInfo[] outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS);
                if (outputs != null) {
                    for (AudioDeviceInfo dev : outputs) {
                        int type = dev.getType();
                        if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                            type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                            type == 26 ||
                            type == 27) {
                            return true;
                        }
                    }
                }
            }
        } catch (Exception ignored) {}
        return false;
    }

    private void emitAudioRouteChanged() {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            boolean btAvail = isBluetoothDeviceAvailable(am);
            JSONObject obj = new JSONObject();
            obj.put("bluetoothAvailable", btAvail);
            obj.put("route", currentAudioRoute);
            final String json = obj.toString();
            runOnUiThread(() -> {
                if (getBridge() == null || getBridge().getWebView() == null) return;
                String js = "window.__ggOnNativeAudioRouteChanged && window.__ggOnNativeAudioRouteChanged(" + JSONObject.quote(json) + ");";
                getBridge().getWebView().evaluateJavascript(js, null);
            });
        } catch (Exception ignored) {}
    }

    @SuppressWarnings("deprecation")
    private synchronized void applyAudioRouteInternal(String rawMode) {
        String mode = "earpiece";
        if ("bluetooth".equalsIgnoreCase(rawMode)) {
            mode = "bluetooth";
        } else if ("speaker".equalsIgnoreCase(rawMode)) {
            mode = "speaker";
        }
        currentAudioRoute = mode;
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            am.setMode(AudioManager.MODE_IN_COMMUNICATION);

            if ("bluetooth".equals(mode)) {
                am.setSpeakerphoneOn(false);
                boolean routedApi31 = false;
                if (Build.VERSION.SDK_INT >= 31) {
                    try {
                        List<AudioDeviceInfo> commDevices = am.getAvailableCommunicationDevices();
                        if (commDevices != null) {
                            for (AudioDeviceInfo dev : commDevices) {
                                int t = dev.getType();
                                if (t == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || t == 26 || t == 27) {
                                    routedApi31 = am.setCommunicationDevice(dev);
                                    if (routedApi31) break;
                                }
                            }
                        }
                    } catch (Exception ignored) {}
                }
                if (!routedApi31) {
                    try {
                        am.startBluetoothSco();
                        am.setBluetoothScoOn(true);
                    } catch (Exception ignored) {}
                }
            } else if ("speaker".equals(mode)) {
                try {
                    am.setBluetoothScoOn(false);
                    am.stopBluetoothSco();
                } catch (Exception ignored) {}
                if (Build.VERSION.SDK_INT >= 31) {
                    try {
                        am.clearCommunicationDevice();
                        List<AudioDeviceInfo> commDevices = am.getAvailableCommunicationDevices();
                        if (commDevices != null) {
                            for (AudioDeviceInfo dev : commDevices) {
                                if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                                    am.setCommunicationDevice(dev);
                                    break;
                                }
                            }
                        }
                    } catch (Exception ignored) {}
                }
                am.setSpeakerphoneOn(true);
            } else {
                try {
                    am.setBluetoothScoOn(false);
                    am.stopBluetoothSco();
                } catch (Exception ignored) {}
                if (Build.VERSION.SDK_INT >= 31) {
                    try {
                        am.clearCommunicationDevice();
                        List<AudioDeviceInfo> commDevices = am.getAvailableCommunicationDevices();
                        if (commDevices != null) {
                            for (AudioDeviceInfo dev : commDevices) {
                                if (dev.getType() == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                                    am.setCommunicationDevice(dev);
                                    break;
                                }
                            }
                        }
                    } catch (Exception ignored) {}
                }
                am.setSpeakerphoneOn(false);
            }
        } catch (Exception ignored) {}
        emitAudioRouteChanged();
    }

    private void registerAudioRoutingCallbacks() {
        try {
            if (!scoReceiverRegistered()) {
                audioScoReceiver = new BroadcastReceiver() {
                    @Override
                    public void onReceive(Context context, Intent intent) {
                        emitAudioRouteChanged();
                    }
                };
                IntentFilter filter = new IntentFilter();
                filter.addAction(AudioManager.ACTION_SCO_AUDIO_STATE_UPDATED);
                filter.addAction(AudioManager.ACTION_HEADSET_PLUG);
                if (Build.VERSION.SDK_INT >= 33) {
                    registerReceiver(audioScoReceiver, filter, Context.RECEIVER_EXPORTED);
                } else {
                    registerReceiver(audioScoReceiver, filter);
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && audioDeviceCallbackObj == null) {
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    AudioDeviceCallback cb = new AudioDeviceCallback() {
                        @Override
                        public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
                            emitAudioRouteChanged();
                        }

                        @Override
                        public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
                            emitAudioRouteChanged();
                        }
                    };
                    audioDeviceCallbackObj = cb;
                    am.registerAudioDeviceCallback(cb, apkUpdateHandler);
                }
            }
        } catch (Exception ignored) {}
    }

    private boolean scoReceiverRegistered() {
        return audioScoReceiver != null;
    }

    private void unregisterAudioRoutingCallbacks() {
        if (audioScoReceiver != null) {
            try {
                unregisterReceiver(audioScoReceiver);
            } catch (Exception ignored) {}
            audioScoReceiver = null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && audioDeviceCallbackObj instanceof AudioDeviceCallback) {
            try {
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    am.unregisterAudioDeviceCallback((AudioDeviceCallback) audioDeviceCallbackObj);
                }
            } catch (Exception ignored) {}
            audioDeviceCallbackObj = null;
        }
    }

    @SuppressWarnings("deprecation")
    private synchronized void acquireCallContinuityLocks(boolean isVideo) {
        activeCallOngoing = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            }
            if (isVideo) {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        } catch (Exception ignored) {}

        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                if (callCpuWakeLock == null) {
                    callCpuWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ggmessage:ActiveCallCpu");
                    callCpuWakeLock.setReferenceCounted(false);
                }
                if (!callCpuWakeLock.isHeld()) {
                    callCpuWakeLock.acquire(4L * 60L * 60L * 1000L);
                }
            }
        } catch (Exception ignored) {}

        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                if (callWifiLock == null) {
                    callWifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "ggmessage:ActiveCallWifi");
                    callWifiLock.setReferenceCounted(false);
                }
                if (!callWifiLock.isHeld()) {
                    callWifiLock.acquire();
                }
            }
        } catch (Exception ignored) {}
    }

    private synchronized void releaseCallContinuityLocks() {
        activeCallOngoing = false;
        try {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } catch (Exception ignored) {}
        try {
            if (callCpuWakeLock != null && callCpuWakeLock.isHeld()) {
                callCpuWakeLock.release();
            }
        } catch (Exception ignored) {}
        try {
            if (callWifiLock != null && callWifiLock.isHeld()) {
                callWifiLock.release();
            }
        } catch (Exception ignored) {}
    }

    @SuppressWarnings("deprecation")
    private void readSimPhoneNumberAsync() {
        new Thread(() -> {
            String bestPhone = "";
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
                    SubscriptionManager sm = (SubscriptionManager) getSystemService(Context.TELEPHONY_SUBSCRIPTION_SERVICE);
                    if (sm != null) {
                        List<SubscriptionInfo> subs = sm.getActiveSubscriptionInfoList();
                        if (subs != null) {
                            for (SubscriptionInfo info : subs) {
                                if (info == null) continue;
                                String candidate = "";
                                if (Build.VERSION.SDK_INT >= 33) {
                                    try {
                                        candidate = sm.getPhoneNumber(info.getSubscriptionId());
                                    } catch (Exception ignored) {}
                                }
                                if (candidate == null || candidate.trim().isEmpty()) {
                                    try {
                                        candidate = info.getNumber();
                                    } catch (Exception ignored) {}
                                }
                                String clean = candidate == null ? "" : candidate.trim();
                                String digits = clean.replaceAll("\\\\D", "");
                                if (digits.length() >= 7) {
                                    bestPhone = clean;
                                    break;
                                }
                            }
                        }
                    }
                }
                if (bestPhone.isEmpty()) {
                    TelephonyManager tm = (TelephonyManager) getSystemService(Context.TELEPHONY_SERVICE);
                    if (tm != null) {
                        try {
                            String line1 = tm.getLine1Number();
                            String clean = line1 == null ? "" : line1.trim();
                            if (clean.replaceAll("\\\\D", "").length() >= 7) {
                                bestPhone = clean;
                            }
                        } catch (Exception ignored) {}
                    }
                }
            } catch (Exception ignored) {}
            emitSimPhoneResult(bestPhone, bestPhone.isEmpty() ? "SIM number not exposed by carrier" : null);
        }).start();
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
                    while (cursor.moveToNext() && array.length() < 2500) {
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

    private void emitApkUpdateStatus(String state, int progress, long downloadedBytes, long totalBytes, String message) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("state", state);
            obj.put("progress", Math.max(0, Math.min(100, progress)));
            obj.put("downloadedBytes", Math.max(0L, downloadedBytes));
            obj.put("totalBytes", Math.max(0L, totalBytes));
            obj.put("message", message == null ? "" : message);
            final String json = obj.toString();
            runOnUiThread(() -> {
                if (getBridge() == null || getBridge().getWebView() == null) return;
                String js = "window.__ggOnNativeApkUpdateStatus && window.__ggOnNativeApkUpdateStatus(" + JSONObject.quote(json) + ");";
                getBridge().getWebView().evaluateJavascript(js, null);
            });
        } catch (Exception ignored) {}
    }

    private void stopApkProgressPolling() {
        if (apkProgressRunnable != null) {
            apkUpdateHandler.removeCallbacks(apkProgressRunnable);
            apkProgressRunnable = null;
        }
    }

    private void ensureApkDownloadReceiver() {
        if (apkDownloadReceiver != null) return;
        apkDownloadReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null || !DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) {
                    return;
                }
                long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
                if (completedId != -1L && completedId == activeApkDownloadId) {
                    handleApkDownloadFinished(completedId);
                }
            }
        };
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(apkDownloadReceiver, filter, Context.RECEIVER_EXPORTED);
            } else {
                registerReceiver(apkDownloadReceiver, filter);
            }
        } catch (Exception ignored) {}
    }

    private void startApkProgressPolling() {
        stopApkProgressPolling();
        apkProgressRunnable = new Runnable() {
            @Override
            public void run() {
                if (activeApkDownloadId == -1L) return;
                try {
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm == null) return;
                    DownloadManager.Query q = new DownloadManager.Query().setFilterById(activeApkDownloadId);
                    try (Cursor cursor = dm.query(q)) {
                        if (cursor != null && cursor.moveToFirst()) {
                            int statusIdx = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                            int bytesIdx = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
                            int totalIdx = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
                            int status = statusIdx >= 0 ? cursor.getInt(statusIdx) : DownloadManager.STATUS_RUNNING;
                            long downloaded = bytesIdx >= 0 ? cursor.getLong(bytesIdx) : 0L;
                            long total = totalIdx >= 0 ? cursor.getLong(totalIdx) : 0L;

                            if (status == DownloadManager.STATUS_SUCCESSFUL || status == DownloadManager.STATUS_FAILED) {
                                handleApkDownloadFinished(activeApkDownloadId);
                                return;
                            }
                            int pct = (total > 0L) ? (int) ((downloaded * 100L) / total) : 0;
                            emitApkUpdateStatus(
                                "downloading",
                                Math.max(2, Math.min(99, pct)),
                                downloaded,
                                total,
                                total > 0L ? "Downloading update... " + pct + "%" : "Downloading update..."
                            );
                        }
                    }
                } catch (Exception ignored) {}
                if (activeApkDownloadId != -1L) {
                    apkUpdateHandler.postDelayed(this, 450L);
                }
            }
        };
        apkUpdateHandler.postDelayed(apkProgressRunnable, 350L);
    }

    private void startInAppApkDownload(String apkUrl, String versionName) {
        String cleanUrl = apkUrl == null ? "" : apkUrl.trim();
        if (!cleanUrl.startsWith("https://")) {
            emitApkUpdateStatus("error", 0, 0L, 0L, "Invalid APK update download URL.");
            return;
        }
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                emitApkUpdateStatus("error", 0, 0L, 0L, "Android DownloadManager is unavailable on this device.");
                return;
            }
            if (activeApkDownloadId != -1L) {
                try {
                    dm.remove(activeApkDownloadId);
                } catch (Exception ignored) {}
                activeApkDownloadId = -1L;
            }
            stopApkProgressPolling();

            File downloadDir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (downloadDir == null) {
                emitApkUpdateStatus("error", 0, 0L, 0L, "App download directory is unavailable.");
                return;
            }
            if (!downloadDir.exists()) {
                downloadDir.mkdirs();
            }
            File[] existing = downloadDir.listFiles();
            if (existing != null) {
                for (File f : existing) {
                    if (f != null && f.getName().startsWith("gg-message-update") && f.getName().endsWith(".apk")) {
                        f.delete();
                    }
                }
            }

            String safeVer = (versionName == null || versionName.trim().isEmpty())
                ? "latest"
                : versionName.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
            String fileName = "gg-message-update-" + safeVer + ".apk";
            File targetFile = new File(downloadDir, fileName);
            if (targetFile.exists()) {
                targetFile.delete();
            }
            pendingApkInstallFile = targetFile;

            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(cleanUrl));
            req.setTitle("GG MESSAGE Update");
            req.setDescription("Downloading v" + safeVer);
            req.setMimeType("application/vnd.android.package-archive");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            req.setAllowedOverMetered(true);
            req.setAllowedOverRoaming(true);
            req.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, fileName);

            ensureApkDownloadReceiver();
            activeApkDownloadId = dm.enqueue(req);
            emitApkUpdateStatus("downloading", 1, 0L, 0L, "Starting download...");
            startApkProgressPolling();
        } catch (Exception ex) {
            activeApkDownloadId = -1L;
            stopApkProgressPolling();
            emitApkUpdateStatus("error", 0, 0L, 0L, "Could not start download: " + ex.getMessage());
        }
    }

    private void handleApkDownloadFinished(long downloadId) {
        stopApkProgressPolling();
        activeApkDownloadId = -1L;
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                emitApkUpdateStatus("error", 0, 0L, 0L, "Download service unavailable.");
                return;
            }
            DownloadManager.Query q = new DownloadManager.Query().setFilterById(downloadId);
            try (Cursor cursor = dm.query(q)) {
                if (cursor == null || !cursor.moveToFirst()) {
                    emitApkUpdateStatus("error", 0, 0L, 0L, "Update download was interrupted.");
                    return;
                }
                int statusIdx = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                int localUriIdx = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
                int status = statusIdx >= 0 ? cursor.getInt(statusIdx) : DownloadManager.STATUS_FAILED;
                if (status != DownloadManager.STATUS_SUCCESSFUL) {
                    emitApkUpdateStatus("error", 0, 0L, 0L, "APK download failed. Please check your internet connection and retry.");
                    return;
                }
                if (localUriIdx >= 0) {
                    String localUri = cursor.getString(localUriIdx);
                    if (localUri != null && localUri.startsWith("file://")) {
                        String path = Uri.parse(localUri).getPath();
                        if (path != null && !path.isEmpty()) {
                            pendingApkInstallFile = new File(path);
                        }
                    }
                }
            }

            if (pendingApkInstallFile == null || !pendingApkInstallFile.exists() || pendingApkInstallFile.length() < 100_000L) {
                emitApkUpdateStatus("error", 0, 0L, 0L, "Downloaded update file is incomplete or unavailable yet.");
                return;
            }

            // Verify PK zip magic header so HTML error/release pages fail gracefully
            boolean isValidZip = false;
            try (FileInputStream fis = new FileInputStream(pendingApkInstallFile)) {
                int b0 = fis.read();
                int b1 = fis.read();
                isValidZip = (b0 == 0x50 && b1 == 0x4B);
            } catch (Exception ignored) {}

            if (!isValidZip) {
                pendingApkInstallFile.delete();
                pendingApkInstallFile = null;
                emitApkUpdateStatus(
                    "error",
                    0,
                    0L,
                    0L,
                    "APK binary is not published on the release server yet. Please rebuild/publish APK or try again shortly."
                );
                return;
            }

            triggerApkInstallOrPermission(pendingApkInstallFile);
        } catch (Exception ex) {
            emitApkUpdateStatus("error", 0, 0L, 0L, "Could not prepare APK installer: " + ex.getMessage());
        }
    }

    private void triggerApkInstallOrPermission(File apkFile) {
        if (apkFile == null || !apkFile.exists()) {
            emitApkUpdateStatus("error", 0, 0L, 0L, "Downloaded APK file could not be found.");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            pendingApkInstallFile = apkFile;
            waitingUnknownSourcesPermission = true;
            emitApkUpdateStatus(
                "permission_required",
                100,
                apkFile.length(),
                apkFile.length(),
                "Allow \\"Install unknown apps\\" for GG MESSAGE to continue installation."
            );
            try {
                Intent settingsIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())
                );
                settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(settingsIntent);
            } catch (Exception ex) {
                emitApkUpdateStatus("error", 100, apkFile.length(), apkFile.length(), "Please allow app installs from unknown sources in Android Settings.");
            }
            return;
        }
        launchApkInstaller(apkFile);
    }

    private void launchApkInstaller(File apkFile) {
        try {
            Uri apkUri = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                ? FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apkFile)
                : Uri.fromFile(apkFile);
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivity(installIntent);
            emitApkUpdateStatus(
                "installing",
                100,
                apkFile.length(),
                apkFile.length(),
                "Installer opened. Tap Install to complete update."
            );
        } catch (Exception ex) {
            emitApkUpdateStatus("error", 100, apkFile.length(), apkFile.length(), "Could not open Android installer: " + ex.getMessage());
        }
    }

    private final class GgNativeBridge {
        @JavascriptInterface
        public void setSpeakerphone(boolean enabled) {
            runOnUiThread(() -> applyAudioRouteInternal(enabled ? "speaker" : "earpiece"));
        }

        @JavascriptInterface
        public void setAudioRouteMode(String mode) {
            runOnUiThread(() -> {
                if ("bluetooth".equalsIgnoreCase(mode) && Build.VERSION.SDK_INT >= 31 &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.BLUETOOTH_CONNECT)
                        != PackageManager.PERMISSION_GRANTED) {
                    currentAudioRoute = "bluetooth";
                    bluetoothPermissionLauncher.launch(Manifest.permission.BLUETOOTH_CONNECT);
                }
                applyAudioRouteInternal(mode);
            });
        }

        @JavascriptInterface
        public boolean isBluetoothAudioAvailable() {
            try {
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                return isBluetoothDeviceAvailable(am);
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public String getCurrentAudioRoute() {
            return currentAudioRoute;
        }

        @JavascriptInterface
        public void setActiveCallContinuity(boolean active, boolean isVideo) {
            runOnUiThread(() -> {
                if (active) {
                    acquireCallContinuityLocks(isVideo);
                } else {
                    releaseCallContinuityLocks();
                }
            });
        }

        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void resetAudioRoute() {
            runOnUiThread(() -> {
                currentAudioRoute = "earpiece";
                try {
                    AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                    if (am != null) {
                        try {
                            am.setBluetoothScoOn(false);
                            am.stopBluetoothSco();
                        } catch (Exception ignored) {}
                        if (Build.VERSION.SDK_INT >= 31) {
                            try {
                                am.clearCommunicationDevice();
                            } catch (Exception ignored) {}
                        }
                        am.setSpeakerphoneOn(false);
                        am.setMode(AudioManager.MODE_NORMAL);
                    }
                } catch (Exception ignored) {}
                disableProximityScreenOff();
                releaseCallContinuityLocks();
                emitAudioRouteChanged();
            });
        }

        @JavascriptInterface
        public void setProximitySensorEnabled(boolean enabled) {
            runOnUiThread(() -> {
                if (enabled) {
                    enableProximityScreenOff();
                } else {
                    disableProximityScreenOff();
                }
            });
        }

        @JavascriptInterface
        public void requestStartupPermissions() {
            runOnUiThread(() -> {
                List<String> needed = new ArrayList<>();
                if (Build.VERSION.SDK_INT >= 33 &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    needed.add(Manifest.permission.POST_NOTIFICATIONS);
                }
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS)
                        != PackageManager.PERMISSION_GRANTED) {
                    needed.add(Manifest.permission.READ_CONTACTS);
                }
                if (Build.VERSION.SDK_INT >= 31 &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.BLUETOOTH_CONNECT)
                        != PackageManager.PERMISSION_GRANTED) {
                    needed.add(Manifest.permission.BLUETOOTH_CONNECT);
                }
                if (needed.isEmpty()) {
                    emitStartupPermissionsState();
                } else {
                    startupPermissionsLauncher.launch(needed.toArray(new String[0]));
                }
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
        public void fetchGrantedContactsSilent() {
            runOnUiThread(() -> {
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.READ_CONTACTS)
                        == PackageManager.PERMISSION_GRANTED) {
                    readDeviceContactsAsync();
                } else {
                    emitContactsResult("[]", "Contacts permission not granted yet.");
                }
            });
        }

        @JavascriptInterface
        public void requestSimPhoneNumber() {
            runOnUiThread(() -> {
                boolean hasNumPerm = ContextCompat.checkSelfPermission(
                    MainActivity.this,
                    Manifest.permission.READ_PHONE_NUMBERS
                ) == PackageManager.PERMISSION_GRANTED;
                boolean hasStatePerm = Build.VERSION.SDK_INT < 30 && ContextCompat.checkSelfPermission(
                    MainActivity.this,
                    Manifest.permission.READ_PHONE_STATE
                ) == PackageManager.PERMISSION_GRANTED;

                if (hasNumPerm || hasStatePerm) {
                    readSimPhoneNumberAsync();
                } else {
                    List<String> req = new ArrayList<>();
                    req.add(Manifest.permission.READ_PHONE_NUMBERS);
                    if (Build.VERSION.SDK_INT < 30) {
                        req.add(Manifest.permission.READ_PHONE_STATE);
                    }
                    simPhonePermissionLauncher.launch(req.toArray(new String[0]));
                }
            });
        }

        @JavascriptInterface
        public boolean isIgnoringBatteryOptimizations() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
            try {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                return pm == null || pm.isIgnoringBatteryOptimizations(getPackageName());
            } catch (Exception ignored) {
                return true;
            }
        }

        @JavascriptInterface
        public void requestIgnoreBatteryOptimizations() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    intent.setData(Uri.parse("package:" + getPackageName()));
                    startActivity(intent);
                } catch (Exception ex) {
                    try {
                        startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                    } catch (Exception ignored) {}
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
            runOnUiThread(() -> postIncomingCallNotification(MainActivity.this, callId, callerName, mode));
        }

        @JavascriptInterface
        public void cancelIncomingCallNotification(String callId) {
            runOnUiThread(() -> {
                cancelCallNotification(MainActivity.this);
                GgCallMonitorService.stopActiveRingtone();
            });
        }

        @JavascriptInterface
        public void showMessageNotification(String threadId, String senderName, String previewText) {
            runOnUiThread(() -> postChatMessageNotification(MainActivity.this, threadId, senderName, previewText, "", ""));
        }

        @JavascriptInterface
        public void showMessageNotification(
            String threadId,
            String senderName,
            String previewText,
            String peerId,
            String connectionId
        ) {
            runOnUiThread(() -> postChatMessageNotification(MainActivity.this, threadId, senderName, previewText, peerId, connectionId));
        }

        @JavascriptInterface
        public void cancelMessageNotification(String threadId) {
            runOnUiThread(() -> cancelThreadNotification(MainActivity.this, threadId));
        }

        @JavascriptInterface
        public void syncSignedInUser(String userId, String userName) {
            runOnUiThread(() -> {
                try {
                    String cleanId = userId == null ? "" : userId.trim();
                    if (cleanId.isEmpty()) return;
                    SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                    prefs.edit()
                        .putString(PREF_UID, cleanId)
                        .putString(PREF_USER_NAME, userName == null ? "Customer" : userName.trim())
                        .apply();
                    GgCallMonitorService.startMonitor(MainActivity.this);
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void clearSignedInUser() {
            runOnUiThread(() -> {
                try {
                    SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                    prefs.edit()
                        .remove(PREF_UID)
                        .remove(PREF_USER_NAME)
                        .remove(PREF_SEEN_THREADS)
                        .apply();
                    GgCallMonitorService.stopMonitor(MainActivity.this);
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public String getSignedInUserId() {
            try {
                SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                String uid = prefs.getString(PREF_UID, "");
                return uid == null ? "" : uid.trim();
            } catch (Exception ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public String consumePendingLaunchIntent() {
            String out = pendingLaunchActionJson;
            pendingLaunchActionJson = null;
            return out == null ? "" : out;
        }

        @JavascriptInterface
        public String getAppVersionInfo() {
            try {
                PackageInfo info = Build.VERSION.SDK_INT >= 33
                    ? getPackageManager().getPackageInfo(getPackageName(), PackageManager.PackageInfoFlags.of(0))
                    : getPackageManager().getPackageInfo(getPackageName(), 0);
                long versionCode = Build.VERSION.SDK_INT >= 28
                    ? info.getLongVersionCode()
                    : info.versionCode;
                String versionName = info.versionName == null ? "1.0" : info.versionName;
                JSONObject obj = new JSONObject();
                obj.put("versionCode", versionCode);
                obj.put("versionName", versionName);
                return obj.toString();
            } catch (Exception ignored) {
                return "{}";
            }
        }

        @JavascriptInterface
        public boolean openExternalUrl(String rawUrl) {
            try {
                String clean = rawUrl == null ? "" : rawUrl.trim();
                if (!clean.startsWith("https://")) {
                    return false;
                }
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(clean));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public void clearWebCacheAndReload(String targetUrl) {
            runOnUiThread(() -> {
                try {
                    if (getBridge() != null && getBridge().getWebView() != null) {
                        WebView webView = getBridge().getWebView();
                        WebSettings settings = webView.getSettings();
                        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
                        webView.clearCache(true);
                        String clean = targetUrl == null ? "" : targetUrl.trim();
                        if (clean.startsWith("https://")) {
                            webView.loadUrl(clean);
                        } else {
                            webView.reload();
                        }
                    }
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public boolean downloadAndInstallApk(String apkUrl, String versionName) {
            try {
                runOnUiThread(() -> startInAppApkDownload(apkUrl, versionName));
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean installPendingApk() {
            try {
                runOnUiThread(() -> {
                    if (pendingApkInstallFile != null && pendingApkInstallFile.exists()) {
                        triggerApkInstallOrPermission(pendingApkInstallFile);
                    } else {
                        emitApkUpdateStatus("error", 0, 0L, 0L, "No downloaded APK is ready yet. Tap Update to download.");
                    }
                });
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean canRequestPackageInstalls() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
            try {
                return getPackageManager().canRequestPackageInstalls();
            } catch (Exception ignored) {
                return true;
            }
        }
    }
}
`;

  const monitorServiceJava = `package ${TARGET.appId};

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

public class GgCallMonitorService extends Service {
    private static final String MONITOR_CHANNEL_ID = "gg_monitor_service_v1";
    private static final int MONITOR_NOTIFICATION_ID = 4499;
    private static final String FIRESTORE_QUERY_URL =
        "https://firestore.googleapis.com/v1/projects/rahul-bill/databases/(default)/documents:runQuery";

    private static volatile Ringtone activeRingtone = null;
    private static volatile String activeRingingCallId = null;

    private ScheduledExecutorService scheduler = null;

    public static void startMonitor(Context ctx) {
        try {
            Intent intent = new Intent(ctx, GgCallMonitorService.class);
            ContextCompat.startForegroundService(ctx, intent);
        } catch (Exception ignored) {}
    }

    public static void stopMonitor(Context ctx) {
        try {
            stopActiveRingtone();
            MainActivity.cancelCallNotification(ctx);
            ctx.stopService(new Intent(ctx, GgCallMonitorService.class));
        } catch (Exception ignored) {}
    }

    public static synchronized void stopActiveRingtone() {
        activeRingingCallId = null;
        if (activeRingtone != null) {
            try {
                if (activeRingtone.isPlaying()) {
                    activeRingtone.stop();
                }
            } catch (Exception ignored) {}
            activeRingtone = null;
        }
    }

    private synchronized void ensureRingtonePlaying(String callId) {
        if (callId == null || callId.equals(activeRingingCallId)) {
            if (activeRingtone != null && !activeRingtone.isPlaying()) {
                try {
                    activeRingtone.play();
                } catch (Exception ignored) {}
            }
            return;
        }
        stopActiveRingtone();
        activeRingingCallId = callId;
        try {
            Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            Ringtone ringtone = RingtoneManager.getRingtone(getApplicationContext(), uri);
            if (ringtone != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    ringtone.setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    );
                }
                if (Build.VERSION.SDK_INT >= 28) {
                    ringtone.setLooping(true);
                }
                ringtone.play();
                activeRingtone = ringtone;
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        MainActivity.ensureNotificationChannels(this);
        ensureMonitorChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification notification = buildMonitorNotification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(
                MONITOR_NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            );
        } else {
            startForeground(MONITOR_NOTIFICATION_ID, notification);
        }

        if (scheduler == null || scheduler.isShutdown()) {
            scheduler = Executors.newSingleThreadScheduledExecutor();
            scheduler.scheduleWithFixedDelay(this::pollOnceSafe, 2, 4, TimeUnit.SECONDS);
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        stopActiveRingtone();
        if (scheduler != null) {
            try {
                scheduler.shutdownNow();
            } catch (Exception ignored) {}
            scheduler = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void ensureMonitorChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(MONITOR_CHANNEL_ID) == null) {
            NotificationChannel ch = new NotificationChannel(
                MONITOR_CHANNEL_ID,
                "GG MESSAGE Background Alerts",
                NotificationManager.IMPORTANCE_MIN
            );
            ch.setDescription("Keeps incoming call and chat alerts active when closed");
            nm.createNotificationChannel(ch);
        }
    }

    private Notification buildMonitorNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(this, MONITOR_NOTIFICATION_ID, openIntent, MainActivity.pendingIntentFlags());

        return new NotificationCompat.Builder(this, MONITOR_CHANNEL_ID)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle("${TARGET.appName}")
            .setContentText("Ready for incoming calls & messages")
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setOngoing(true)
            .setSilent(true)
            .setContentIntent(pi)
            .build();
    }

    private void pollOnceSafe() {
        try {
            SharedPreferences prefs = getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE);
            String uid = prefs.getString(MainActivity.PREF_UID, "");
            if (uid == null || uid.trim().isEmpty()) {
                stopActiveRingtone();
                return;
            }
            if (MainActivity.isAppInForeground()) {
                return;
            }
            pollIncomingCalls(uid.trim());
            pollUnreadThreads(uid.trim(), prefs);
        } catch (Exception ignored) {}
    }

    private void pollIncomingCalls(String uid) {
        try {
            JSONObject body = new JSONObject();
            JSONObject query = new JSONObject();
            query.put("from", new JSONArray().put(new JSONObject().put("collectionId", "gg_calls")));

            JSONObject f1 = new JSONObject().put("fieldFilter", new JSONObject()
                .put("field", new JSONObject().put("fieldPath", "calleeId"))
                .put("op", "EQUAL")
                .put("value", new JSONObject().put("stringValue", uid)));
            JSONObject f2 = new JSONObject().put("fieldFilter", new JSONObject()
                .put("field", new JSONObject().put("fieldPath", "status"))
                .put("op", "EQUAL")
                .put("value", new JSONObject().put("stringValue", "ringing")));

            query.put("where", new JSONObject().put("compositeFilter", new JSONObject()
                .put("op", "AND")
                .put("filters", new JSONArray().put(f1).put(f2))));
            query.put("limit", 5);
            body.put("structuredQuery", query);

            JSONArray results = postRunQuery(body);
            if (results == null) return;

            String foundCallId = null;
            String foundCallerName = "Customer";
            String foundMode = "audio";
            long nowMs = System.currentTimeMillis();

            for (int i = 0; i < results.length(); i++) {
                JSONObject row = results.optJSONObject(i);
                if (row == null || !row.has("document")) continue;
                JSONObject doc = row.getJSONObject("document");
                String docName = doc.optString("name", "");
                String callId = docName.contains("/") ? docName.substring(docName.lastIndexOf('/') + 1) : "";
                JSONObject fields = doc.optJSONObject("fields");
                if (callId.isEmpty() || fields == null) continue;

                String createdAt = readStringField(fields, "createdAt");
                long createdMs = parseIsoUtcMillis(createdAt);
                if (createdMs > 0 && Math.abs(nowMs - createdMs) > 5 * 60_000L) {
                    continue;
                }

                foundCallId = callId;
                String cname = readStringField(fields, "callerName");
                if (!cname.isEmpty()) foundCallerName = cname;
                String cmode = readStringField(fields, "mode");
                if ("video".equalsIgnoreCase(cmode)) foundMode = "video";
                break;
            }

            if (foundCallId != null) {
                acquireBriefWakeLock();
                boolean isNewCall = !foundCallId.equals(activeRingingCallId);
                ensureRingtonePlaying(foundCallId);
                if (isNewCall) {
                    MainActivity.postIncomingCallNotification(getApplicationContext(), foundCallId, foundCallerName, foundMode);
                }
            } else if (activeRingingCallId != null) {
                stopActiveRingtone();
                MainActivity.cancelCallNotification(getApplicationContext());
            }
        } catch (Exception ignored) {}
    }

    private void pollUnreadThreads(String uid, SharedPreferences prefs) {
        try {
            JSONObject body = new JSONObject();
            JSONObject query = new JSONObject();
            query.put("from", new JSONArray().put(new JSONObject().put("collectionId", "gg_chat_threads")));
            query.put("where", new JSONObject().put("fieldFilter", new JSONObject()
                .put("field", new JSONObject().put("fieldPath", "participantIds"))
                .put("op", "ARRAY_CONTAINS")
                .put("value", new JSONObject().put("stringValue", uid))));
            query.put("limit", 25);
            body.put("structuredQuery", query);

            JSONArray results = postRunQuery(body);
            if (results == null) return;

            String prevRaw = prefs.getString(MainActivity.PREF_SEEN_THREADS, "");
            boolean firstSeed = prevRaw == null || prevRaw.isEmpty();
            JSONObject seenMap = firstSeed ? new JSONObject() : new JSONObject(prevRaw);
            JSONObject nextMap = new JSONObject();

            for (int i = 0; i < results.length(); i++) {
                JSONObject row = results.optJSONObject(i);
                if (row == null || !row.has("document")) continue;
                JSONObject doc = row.getJSONObject("document");
                String docName = doc.optString("name", "");
                String threadId = docName.contains("/") ? docName.substring(docName.lastIndexOf('/') + 1) : "";
                JSONObject fields = doc.optJSONObject("fields");
                if (threadId.isEmpty() || fields == null) continue;

                long unread = readNestedIntField(fields, "unreadCountByUser", uid);
                String updatedAt = readStringField(fields, "updatedAt");
                String stateKey = unread + ":" + updatedAt;
                nextMap.put(threadId, stateKey);

                if (firstSeed) continue;

                String prevState = seenMap.optString(threadId, "");
                String lastSenderId = readStringField(fields, "lastSenderId");
                if (unread > 0 && !stateKey.equals(prevState) && !lastSenderId.isEmpty() && !uid.equals(lastSenderId)) {
                    String participantAId = readStringField(fields, "participantAId");
                    String participantBId = readStringField(fields, "participantBId");
                    String peerId = uid.equals(participantAId) ? participantBId : participantAId;
                    String connectionId = readStringField(fields, "connectionId");
                    String senderName = uid.equals(participantAId)
                        ? readStringField(fields, "participantBName")
                        : readStringField(fields, "participantAName");
                    String previewText = readStringField(fields, "lastMessageText");
                    MainActivity.postChatMessageNotification(
                        getApplicationContext(),
                        threadId,
                        senderName.isEmpty() ? "Customer" : senderName,
                        previewText.isEmpty() ? "Sent a message" : previewText,
                        peerId,
                        connectionId
                    );
                }
            }

            prefs.edit().putString(MainActivity.PREF_SEEN_THREADS, nextMap.toString()).apply();
        } catch (Exception ignored) {}
    }

    private void acquireBriefWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm == null) return;
            PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ggmessage:CallAlert");
            wl.acquire(8000L);
        } catch (Exception ignored) {}
    }

    private JSONArray postRunQuery(JSONObject body) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(FIRESTORE_QUERY_URL);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }

            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) return null;

            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line);
                }
            }
            return new JSONArray(sb.toString());
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignored) {}
            }
        }
    }

    private static String readStringField(JSONObject fields, String key) {
        JSONObject obj = fields.optJSONObject(key);
        return obj == null ? "" : obj.optString("stringValue", "");
    }

    private static long readNestedIntField(JSONObject fields, String mapKey, String nestedKey) {
        JSONObject outer = fields.optJSONObject(mapKey);
        if (outer == null) return 0L;
        JSONObject mapVal = outer.optJSONObject("mapValue");
        if (mapVal == null) return 0L;
        JSONObject innerFields = mapVal.optJSONObject("fields");
        if (innerFields == null) return 0L;
        JSONObject numObj = innerFields.optJSONObject(nestedKey);
        if (numObj == null) return 0L;
        String intStr = numObj.optString("integerValue", "");
        if (!intStr.isEmpty()) {
            try {
                return Long.parseLong(intStr);
            } catch (Exception ignored) {}
        }
        return (long) numObj.optDouble("doubleValue", 0);
    }

    private static long parseIsoUtcMillis(String iso) {
        if (iso == null || iso.length() < 19) return 0L;
        try {
            SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date dt = sdf.parse(iso.substring(0, 19));
            return dt != null ? dt.getTime() : 0L;
        } catch (Exception ignored) {
            return 0L;
        }
    }
}
`;

  const callActionReceiverJava = `package ${TARGET.appId};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONObject;

public class GgCallActionReceiver extends BroadcastReceiver {
    public static final String ACTION_DECLINE_CALL = "${TARGET.appId}.ACTION_DECLINE_CALL";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_DECLINE_CALL.equals(intent.getAction())) return;

        GgCallMonitorService.stopActiveRingtone();
        MainActivity.cancelCallNotification(context);

        String callId = intent.getStringExtra("ggCallId");
        if (callId == null || callId.trim().isEmpty()) return;

        PendingResult pendingResult = goAsync();
        final String cleanCallId = callId.trim();
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                String nowIso = sdf.format(new Date());

                String urlStr =
                    "https://firestore.googleapis.com/v1/projects/rahul-bill/databases/(default)/documents/gg_calls/" +
                    cleanCallId +
                    "?updateMask.fieldPaths=status&updateMask.fieldPaths=endedAt&updateMask.fieldPaths=updatedAt";

                JSONObject fields = new JSONObject();
                fields.put("status", new JSONObject().put("stringValue", "rejected"));
                fields.put("endedAt", new JSONObject().put("stringValue", nowIso));
                fields.put("updatedAt", new JSONObject().put("stringValue", nowIso));
                JSONObject body = new JSONObject().put("fields", fields);

                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

                try (OutputStream os = conn.getOutputStream()) {
                    os.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
                conn.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (conn != null) {
                    try {
                        conn.disconnect();
                    } catch (Exception ignored) {}
                }
                pendingResult.finish();
            }
        }).start();
    }
}
`;

  const messageReplyReceiverJava = `package ${TARGET.appId};

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;
import org.json.JSONObject;

public class GgMessageReplyReceiver extends BroadcastReceiver {
    public static final String ACTION_REPLY_MESSAGE = "${TARGET.appId}.ACTION_REPLY_MESSAGE";
    public static final String KEY_TEXT_REPLY = "gg_key_text_reply";
    private static final String FIRESTORE_DOCS_BASE =
        "https://firestore.googleapis.com/v1/projects/rahul-bill/databases/(default)/documents";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_REPLY_MESSAGE.equals(intent.getAction())) return;

        Bundle remoteInput = RemoteInput.getResultsFromIntent(intent);
        CharSequence rawReply = remoteInput != null ? remoteInput.getCharSequence(KEY_TEXT_REPLY) : null;
        String replyText = rawReply == null ? "" : rawReply.toString().trim();
        String threadId = intent.getStringExtra("ggThreadId");
        String peerIdExtra = intent.getStringExtra("ggPeerId");
        String senderTitle = intent.getStringExtra("ggSenderName");
        int notifId = intent.getIntExtra("ggNotifId", 5100);

        if (replyText.isEmpty() || threadId == null || threadId.trim().isEmpty()) return;

        SharedPreferences prefs = context.getSharedPreferences(MainActivity.PREFS_NAME, Context.MODE_PRIVATE);
        String uid = prefs.getString(MainActivity.PREF_UID, "");
        String myName = prefs.getString(MainActivity.PREF_USER_NAME, "Customer");
        if (uid == null || uid.trim().isEmpty()) return;

        final String cleanUid = uid.trim();
        final String cleanMyName = (myName == null || myName.trim().isEmpty()) ? "Customer" : myName.trim();
        final String cleanThreadId = threadId.trim();
        final String cleanReply = replyText.length() > 1000 ? replyText.substring(0, 1000) : replyText;
        final String cleanTitle = (senderTitle == null || senderTitle.trim().isEmpty()) ? "GG MESSAGE" : senderTitle.trim();
        final PendingResult pendingResult = goAsync();

        new Thread(() -> {
            try {
                String encodedThread = URLEncoder.encode(cleanThreadId, "UTF-8");
                String threadUrl = FIRESTORE_DOCS_BASE + "/gg_chat_threads/" + encodedThread;
                JSONObject threadDoc = getJson(threadUrl);
                JSONObject existingFields = threadDoc != null ? threadDoc.optJSONObject("fields") : null;

                String resolvedPeerId = peerIdExtra == null ? "" : peerIdExtra.trim();
                if (resolvedPeerId.isEmpty() && existingFields != null) {
                    String partA = readStr(existingFields, "participantAId");
                    String partB = readStr(existingFields, "participantBId");
                    resolvedPeerId = cleanUid.equals(partA) ? partB : partA;
                }
                if (resolvedPeerId.isEmpty()) {
                    return;
                }

                SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                String nowIso = sdf.format(new Date());
                String msgId = "msg-" + UUID.randomUUID().toString();

                JSONObject msgFields = new JSONObject();
                msgFields.put("id", strVal(msgId));
                msgFields.put("threadId", strVal(cleanThreadId));
                msgFields.put("senderId", strVal(cleanUid));
                msgFields.put("receiverId", strVal(resolvedPeerId));
                msgFields.put("senderName", strVal(cleanMyName));
                msgFields.put("type", strVal("text"));
                msgFields.put("text", strVal(cleanReply));
                msgFields.put("createdAt", strVal(nowIso));

                String createMsgUrl =
                    threadUrl + "/messages?documentId=" + URLEncoder.encode(msgId, "UTF-8");
                int msgCode = sendJson(createMsgUrl, "POST", null, new JSONObject().put("fields", msgFields));
                if (msgCode < 200 || msgCode >= 300) {
                    return;
                }

                JSONObject unreadFields = new JSONObject();
                if (existingFields != null) {
                    JSONObject existingUnreadObj = existingFields.optJSONObject("unreadCountByUser");
                    JSONObject existingMapVal = existingUnreadObj != null ? existingUnreadObj.optJSONObject("mapValue") : null;
                    JSONObject innerFields = existingMapVal != null ? existingMapVal.optJSONObject("fields") : null;
                    if (innerFields != null) {
                        Iterator<String> keys = innerFields.keys();
                        while (keys.hasNext()) {
                            String k = keys.next();
                            unreadFields.put(k, innerFields.get(k));
                        }
                    }
                }
                long prevPeerUnread = readIntFromMap(unreadFields, resolvedPeerId);
                unreadFields.put(cleanUid, new JSONObject().put("integerValue", "0"));
                unreadFields.put(resolvedPeerId, new JSONObject().put("integerValue", String.valueOf(prevPeerUnread + 1L)));

                String previewTrim = cleanReply.length() > 120 ? cleanReply.substring(0, 117) + "..." : cleanReply;
                JSONObject patchFields = new JSONObject();
                patchFields.put("lastMessageText", strVal(previewTrim));
                patchFields.put("lastMessageType", strVal("text"));
                patchFields.put("lastSenderId", strVal(cleanUid));
                patchFields.put("updatedAt", strVal(nowIso));
                patchFields.put(
                    "unreadCountByUser",
                    new JSONObject().put("mapValue", new JSONObject().put("fields", unreadFields))
                );

                String patchUrl =
                    threadUrl +
                    "?updateMask.fieldPaths=lastMessageText" +
                    "&updateMask.fieldPaths=lastMessageType" +
                    "&updateMask.fieldPaths=lastSenderId" +
                    "&updateMask.fieldPaths=unreadCountByUser" +
                    "&updateMask.fieldPaths=updatedAt";
                sendJson(patchUrl, "POST", "PATCH", new JSONObject().put("fields", patchFields));

                try {
                    String rawSeen = prefs.getString(MainActivity.PREF_SEEN_THREADS, "");
                    JSONObject seenMap = (rawSeen == null || rawSeen.isEmpty()) ? new JSONObject() : new JSONObject(rawSeen);
                    seenMap.put(cleanThreadId, "0:" + nowIso);
                    prefs.edit().putString(MainActivity.PREF_SEEN_THREADS, seenMap.toString()).apply();
                } catch (Exception ignored) {}

                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    NotificationCompat.Builder replied = new NotificationCompat.Builder(context, MainActivity.MSG_CHANNEL_ID)
                        .setSmallIcon(context.getApplicationInfo().icon)
                        .setContentTitle(cleanTitle)
                        .setContentText("You: " + previewTrim)
                        .setPriority(NotificationCompat.PRIORITY_LOW)
                        .setAutoCancel(true)
                        .setTimeoutAfter(2500L);
                    nm.notify(notifId, replied.build());
                }
            } catch (Exception ignored) {
            } finally {
                pendingResult.finish();
            }
        }).start();
    }

    private static JSONObject strVal(String val) throws Exception {
        return new JSONObject().put("stringValue", val == null ? "" : val);
    }

    private static String readStr(JSONObject fields, String key) {
        JSONObject o = fields.optJSONObject(key);
        return o == null ? "" : o.optString("stringValue", "");
    }

    private static long readIntFromMap(JSONObject mapFields, String key) {
        JSONObject numObj = mapFields.optJSONObject(key);
        if (numObj == null) return 0L;
        String s = numObj.optString("integerValue", "");
        if (!s.isEmpty()) {
            try {
                return Long.parseLong(s);
            } catch (Exception ignored) {}
        }
        return (long) numObj.optDouble("doubleValue", 0);
    }

    private static JSONObject getJson(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) return null;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line);
                }
            }
            return new JSONObject(sb.toString());
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignored) {}
            }
        }
    }

    private static int sendJson(String urlStr, String method, String overrideMethod, JSONObject body) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod(method);
            if (overrideMethod != null) {
                conn.setRequestProperty("X-HTTP-Method-Override", overrideMethod);
            }
            conn.setConnectTimeout(7000);
            conn.setReadTimeout(7000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            return conn.getResponseCode();
        } catch (Exception ignored) {
            return -1;
        } finally {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignored) {}
            }
        }
    }
}
`;

  fs.writeFileSync(path.join(packageDir, 'MainActivity.java'), mainActivityJava, 'utf8');
  fs.writeFileSync(path.join(packageDir, 'GgCallMonitorService.java'), monitorServiceJava, 'utf8');
  fs.writeFileSync(path.join(packageDir, 'GgCallActionReceiver.java'), callActionReceiverJava, 'utf8');
  fs.writeFileSync(path.join(packageDir, 'GgMessageReplyReceiver.java'), messageReplyReceiverJava, 'utf8');
}

console.log(
  `Configured Android project for mode="${TARGET.mode}" (${TARGET.appId} / ${TARGET.appName}, versionCode=${appliedVersionCode}, versionName=${appliedVersionName})`
);

