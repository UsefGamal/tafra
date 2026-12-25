package com.usefgamal.fitnessos.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;

import com.usefgamal.fitnessos.R;
import com.usefgamal.fitnessos.appicon.Accent;

import org.json.JSONObject;

/**
 * Week widget (UX-15): the week strip, sessions this week against what keeps
 * the streak, and the streak. It reads the same snapshot as TodayWidget
 * (lib/widget.js: week, weekLine, weekStreak), so it is right after midnight
 * without the app running. A tap opens Plan.
 */
public class WeekWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    public static void refresh(Context context) {
        AppWidgetManager m = AppWidgetManager.getInstance(context);
        int[] ids = m.getAppWidgetIds(new ComponentName(context, WeekWidget.class));
        if (ids.length > 0) m.updateAppWidget(ids, views(context));
    }

    static RemoteViews views(Context context) {
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_week);
        JSONObject day = TodayWidget.today(context);
        Words w = Words.of(context);
        int accent = Accent.of(context).text;
        v.setTextColor(R.id.widget_week_line, accent);
        String line = day == null ? "" : day.optString("weekLine", "");
        String streak = day == null ? "" : day.optString("weekStreak", "");
        // Before the app has written a snapshot (or a week after it last ran).
        if (day == null) line = w.get("fillWeek", "Open Tafra to fill your week");
        if (line.isEmpty()) line = w.get("thisWeek", "This week");
        v.setTextViewText(R.id.widget_week_line, line);
        v.setTextViewText(R.id.widget_week_streak, streak.isEmpty() ? "" : "🔥 " + streak);
        TodayWidget.week(v, day == null ? null : day.optJSONArray("week"), accent);
        v.setContentDescription(R.id.widget_week_root, line + (streak.isEmpty() ? "" : ". " + streak) + ". " + w.get("openPlan", "Open the plan"));
        v.setOnClickPendingIntent(R.id.widget_week_root, TodayWidget.open(context, "plan", 11));
        return v;
    }
}
