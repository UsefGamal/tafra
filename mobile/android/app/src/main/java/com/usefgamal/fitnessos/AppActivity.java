package com.usefgamal.fitnessos;

import android.os.Build;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import androidx.activity.BackEventCompat;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;
import com.usefgamal.fitnessos.label.LabelReaderPlugin;
import com.usefgamal.fitnessos.speech.SpeechPlugin;
import com.usefgamal.fitnessos.appicon.AppIconPlugin;
import com.usefgamal.fitnessos.appinfo.AppInfoPlugin;
import com.usefgamal.fitnessos.backup.BackupFolderPlugin;
import com.usefgamal.fitnessos.crash.CrashPlugin;
import com.usefgamal.fitnessos.device.DevicePlugin;
import com.usefgamal.fitnessos.health.HealthPlugin;
import com.usefgamal.fitnessos.photolock.PhotoLockPlugin;
import com.usefgamal.fitnessos.timer.RestTimerPlugin;
import com.usefgamal.fitnessos.widget.WidgetPlugin;

public class AppActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugins (phase 4); registered before the bridge starts.
        registerPlugin(RestTimerPlugin.class);
        registerPlugin(WidgetPlugin.class);
        registerPlugin(HealthPlugin.class);
        registerPlugin(AppInfoPlugin.class);
        registerPlugin(DevicePlugin.class);
        registerPlugin(PhotoLockPlugin.class);
        registerPlugin(CrashPlugin.class);
        registerPlugin(BackupFolderPlugin.class);
        registerPlugin(AppIconPlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(LabelReaderPlugin.class);
        super.onCreate(savedInstanceState);
        // Capacitor 9 no longer draws behind the bars by itself on Android
        // 14 and older; Android 15+ always does. The page pads with the
        // safe-area insets either way.
        EdgeToEdge.enable(this);
        fixTextZoom();
        addPredictiveBack();
    }

    /**
     * ICON-1: the launcher icon follows the colour palette only after the
     * person leaves the app (Home or Recents), and two seconds later, so the
     * data mirror has written. Android sends the same leave hint when the app
     * opens a screen of its own (folder or photo picker, Health Connect
     * permissions, share): those go through startActivityForResult, which
     * marks it, and the swap waits for a real leave.
     * Swapping it while the app is on screen can close it on some launchers.
     */
    private final Handler iconHandler = new Handler(Looper.getMainLooper());
    private final Runnable applyIcon = () -> AppIconPlugin.applyWanted(this);

    private boolean openedOwnScreen = false;

    @Override
    public void startActivityForResult(Intent intent, int requestCode, Bundle options) {
        openedOwnScreen = true;
        super.startActivityForResult(intent, requestCode, options);
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (openedOwnScreen) return;
        iconHandler.removeCallbacks(applyIcon);
        iconHandler.postDelayed(applyIcon, 2000);
    }

    @Override
    public void onStop() {
        super.onStop();
        // Left with Back: no leave hint comes, but the app is closing anyway.
        if (isFinishing()) {
            iconHandler.removeCallbacks(applyIcon);
            iconHandler.postDelayed(applyIcon, 2000);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        openedOwnScreen = false;
        iconHandler.removeCallbacks(applyIcon);
    }

    /**
     * Design laws #12: the WebView would scale text by Android's font size
     * on top of the app's own Text size, so a large phone font and 130% in
     * the app gave about 170%. Text zoom stays at 100 and the app starts its
     * Text size from the phone's font size instead (Device.fontScale).
     */
    private void fixTextZoom() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        getBridge().getWebView().getSettings().setTextZoom(100);
    }

    /**
     * MOVE-1, predictive back (Android 14+): while the back swipe moves, the
     * page shrinks towards the edge (motionFx.js, window.fosBack). This
     * callback sits on top only to hear the swipe's progress; when the swipe
     * completes it steps aside and hands the back press on, so Capacitor's
     * backButton (close a sheet, go back, leave the app) works as before.
     */
    private void addPredictiveBack() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return;
        OnBackPressedCallback cb = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackStarted(BackEventCompat e) { send("progress", 0f, e.getSwipeEdge()); }

            @Override
            public void handleOnBackProgressed(BackEventCompat e) { send("progress", e.getProgress(), e.getSwipeEdge()); }

            @Override
            public void handleOnBackCancelled() { send("cancel", 0f, 0); }

            @Override
            public void handleOnBackPressed() {
                send("end", 1f, 0);
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        };
        getOnBackPressedDispatcher().addCallback(this, cb);
    }

    private void send(String phase, float progress, int edge) {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        String js = "window.fosBack&&window.fosBack('" + phase + "'," + progress + "," + edge + ")";
        getBridge().getWebView().post(() -> getBridge().getWebView().evaluateJavascript(js, null));
    }
}
