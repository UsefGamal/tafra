package com.usefgamal.fitnessos.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;

import com.usefgamal.fitnessos.AppActivity;
import com.usefgamal.fitnessos.R;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;
import java.util.Locale;

/**
 * Add-water widget: today's water against the goal and +250 / +500 buttons
 * that log water without opening the app. A tap is kept here as
 * { id, date, ml } (the app's data lives in the WebView, out of reach while
 * the app is closed); the app takes the taps through WidgetPlugin.water()
 * when it opens and adds them once each (lib/widgetWater.js). The app's
 * snapshot carries the newest tap it has saved (upTo); taps up to it are
 * dropped here, so nothing is counted twice or lost.
 */
public class WaterWidget extends AppWidgetProvider {
    static final String KEY_WATER = "water";
    static final String KEY_TAPS = "water_taps";
    // The next tap id: always rising, even when the phone's clock is moved back.
    static final String KEY_NEXT_ID = "water_next_id";
    static final String ACTION_ADD = "com.usefgamal.fitnessos.widget.ADD_WATER";
    static final String EXTRA_ML = "ml";
    private static final int MAX_TAPS = 200;
    private static final int DEFAULT_GOAL = 3000;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (ACTION_ADD.equals(intent.getAction())) {
            int ml = intent.getIntExtra(EXTRA_ML, 0);
            if (ml > 0 && ml <= 1000) {
                addTap(context, ml);
                refresh(context);
            }
            return;
        }
        super.onReceive(context, intent);
    }

    public static void refresh(Context context) {
        AppWidgetManager m = AppWidgetManager.getInstance(context);
        int[] ids = m.getAppWidgetIds(new ComponentName(context, WaterWidget.class));
        if (ids.length > 0) m.updateAppWidget(ids, views(context));
    }

    static RemoteViews views(Context context) {
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_water);
        JSONObject snap = snapshot(context);
        String today = LocalDate.now().toString();
        int goal = snap == null ? DEFAULT_GOAL : Math.max(1, snap.optInt("goal", DEFAULT_GOAL));
        int ml = (snap != null && today.equals(snap.optString("date")) ? snap.optInt("ml", 0) : 0) + pendingToday(context, today);
        boolean hide = snap != null && snap.optBoolean("hide", false);
        Words w = Words.of(context);
        if (hide) {
            // No totals on show, but a tap still needs a sign that it worked.
            int waiting = pendingToday(context, today);
            v.setTextViewText(R.id.widget_water_total, "💧 " + (waiting > 0 ? w.get("waterAdded", "Added {n} ml", "n", String.valueOf(waiting)) : w.get("waterTap", "Tap + to log")));
            v.setViewVisibility(R.id.widget_water_bar, View.GONE);
            v.setContentDescription(R.id.widget_water_open, w.get("waterOpen", "Water. Open Tafra"));
        } else {
            String total = w.get("waterTotal", "{n} / {goal} L", "n", litres(ml), "goal", litres(goal));
            v.setTextViewText(R.id.widget_water_total, "💧 " + total);
            v.setViewVisibility(R.id.widget_water_bar, View.VISIBLE);
            v.setProgressBar(R.id.widget_water_bar, 100, Math.min(100, ml * 100 / goal), false);
            v.setContentDescription(R.id.widget_water_open, w.get("waterToday", "Water today {total}. Open Tafra", "total", total));
        }
        v.setContentDescription(R.id.widget_water_250, w.get("tileAdd", "Add 250 millilitres of water"));
        v.setContentDescription(R.id.widget_water_500, w.get("add500", "Add 500 millilitres of water"));
        v.setOnClickPendingIntent(R.id.widget_water_open, open(context));
        v.setOnClickPendingIntent(R.id.widget_water_250, add(context, 250));
        v.setOnClickPendingIntent(R.id.widget_water_500, add(context, 500));
        return v;
    }

    /** Today's water in ml, saved plus taps the app hasn't picked up yet; -1 when totals are hidden. */
    static int todayMl(Context context) {
        JSONObject snap = snapshot(context);
        String today = LocalDate.now().toString();
        if (snap != null && snap.optBoolean("hide", false)) return -1;
        return (snap != null && today.equals(snap.optString("date")) ? snap.optInt("ml", 0) : 0) + pendingToday(context, today);
    }

    /** 1500 -> "1.5", 3000 -> "3" (the goal), like Home's water card. */
    static String litres(int ml) {
        double l = ml / 1000.0;
        if (ml % 1000 == 0) return String.valueOf(ml / 1000);
        return String.format(Locale.US, "%.1f", l);
    }

    private static PendingIntent add(Context context, int ml) {
        Intent i = new Intent(context, WaterWidget.class).setAction(ACTION_ADD).putExtra(EXTRA_ML, ml);
        return PendingIntent.getBroadcast(context, 100 + ml, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Opens the app on Home, where the water card has undo. */
    private static PendingIntent open(Context context) {
        Intent i = new Intent(context, AppActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, 10, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE);
    }

    private static JSONObject snapshot(Context context) {
        String raw = prefs(context).getString(KEY_WATER, null);
        if (raw == null) return null;
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    static synchronized JSONArray taps(Context context) {
        String raw = prefs(context).getString(KEY_TAPS, "[]");
        try {
            return new JSONArray(raw);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** Also used by the Quick Settings tile (WaterTile). */
    static synchronized void addTap(Context context, int ml) {
        JSONArray all = taps(context);
        if (all.length() >= MAX_TAPS) return; // the app hasn't been opened in a long while
        long id = Math.max(System.currentTimeMillis(), prefs(context).getLong(KEY_NEXT_ID, 0));
        try {
            all.put(new JSONObject().put("id", id).put("date", LocalDate.now().toString()).put("ml", ml));
        } catch (JSONException e) {
            return;
        }
        prefs(context).edit().putString(KEY_TAPS, all.toString()).putLong(KEY_NEXT_ID, id + 1).commit();
    }

    /** The app's snapshot (WidgetPlugin.update): store it and drop the taps it has saved. */
    static synchronized void saveSnapshot(Context context, JSONObject snap) {
        long upTo = snap.optLong("upTo", 0);
        JSONArray kept = new JSONArray();
        JSONArray all = taps(context);
        for (int i = 0; i < all.length(); i++) {
            JSONObject t = all.optJSONObject(i);
            if (t != null && t.optLong("id") > upTo) kept.put(t);
        }
        long next = Math.max(prefs(context).getLong(KEY_NEXT_ID, 0), upTo + 1);
        prefs(context).edit().putString(KEY_WATER, snap.toString()).putString(KEY_TAPS, kept.toString())
            .putLong(KEY_NEXT_ID, next).commit();
    }

    private static int pendingToday(Context context, String today) {
        JSONObject snap = snapshot(context);
        long upTo = snap == null ? 0 : snap.optLong("upTo", 0);
        JSONArray all = taps(context);
        int ml = 0;
        for (int i = 0; i < all.length(); i++) {
            JSONObject t = all.optJSONObject(i);
            if (t != null && t.optLong("id") > upTo && today.equals(t.optString("date"))) ml += t.optInt("ml", 0);
        }
        return ml;
    }
}
