package com.usefgamal.fitnessos.widget;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Stores the widget's lines for the coming days and redraws it. Also tells
 * the first-week card (FIRST-1) whether a widget is on the home screen and
 * asks the launcher to pin one where it can. */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        JSArray days = call.getArray("days");
        if (days == null) {
            call.reject("days is required");
            return;
        }
        getContext().getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE)
            .edit().putString(TodayWidget.KEY_DAYS, days.toString()).apply();
        JSObject words = call.getObject("words");
        if (words != null) Words.save(getContext(), words);
        TodayWidget.refresh(getContext());
        WeekWidget.refresh(getContext());
        JSObject water = call.getObject("water");
        if (water != null) {
            WaterWidget.saveSnapshot(getContext(), water);
            WaterWidget.refresh(getContext());
        }
        call.resolve();
    }

    /** { taps: [{ id, date, ml }] } logged on the water widget and not yet
     * in the app's data. They stay until a snapshot's upTo covers them. */
    @PluginMethod
    public void water(PluginCall call) {
        JSObject out = new JSObject();
        out.put("taps", WaterWidget.taps(getContext()));
        call.resolve(out);
    }

    /** { count, canPin }: widgets placed now, and whether the launcher
     * takes a pin request (many Samsung ones do; some HyperOS/XOS don't). */
    @PluginMethod
    public void status(PluginCall call) {
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        JSObject out = new JSObject();
        // Any Tafra widget on the home screen counts (the first-week card asks for one).
        int count = m.getAppWidgetIds(new ComponentName(getContext(), TodayWidget.class)).length
            + m.getAppWidgetIds(new ComponentName(getContext(), WeekWidget.class)).length
            + m.getAppWidgetIds(new ComponentName(getContext(), WaterWidget.class)).length;
        out.put("count", count);
        out.put("canPin", m.isRequestPinAppWidgetSupported());
        call.resolve(out);
    }

    /** Asks the launcher to show its "add widget" prompt. { asked } is false
     * when the launcher doesn't support it; the card then shows the steps. */
    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        boolean asked = m.isRequestPinAppWidgetSupported()
            && m.requestPinAppWidget(new ComponentName(getContext(), TodayWidget.class), null, null);
        JSObject out = new JSObject();
        out.put("asked", asked);
        call.resolve(out);
    }
}
