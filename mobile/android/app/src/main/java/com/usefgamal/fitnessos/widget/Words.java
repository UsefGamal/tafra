package com.usefgamal.fitnessos.widget;

import android.content.Context;
import org.json.JSONException;
import org.json.JSONObject;

/** The widgets' and the water tile's own words in the app's language, sent
 * from JS with the days (lib/widget.js widgetWords). Before the app has sent
 * any, or for a word it didn't send, the English fallback. */
final class Words {
    private static final String KEY = "words";

    private final JSONObject words;

    private Words(JSONObject words) {
        this.words = words;
    }

    static void save(Context context, JSONObject words) {
        context.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE).edit().putString(KEY, words.toString()).apply();
    }

    static Words of(Context context) {
        String raw = context.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE).getString(KEY, null);
        try {
            return new Words(raw == null ? new JSONObject() : new JSONObject(raw));
        } catch (JSONException e) {
            return new Words(new JSONObject());
        }
    }

    /** A value going into Arabic text keeps its own order ("7:42 PM"). */
    private static String isolated(String text, String value) {
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (ch >= '\u0600' && ch <= '\u06FF') return "\u2068" + value + "\u2069";
        }
        return value;
    }

    /** The word, with each {name} filled from name/value pairs. */
    String get(String key, String fallback, String... values) {
        String text = words.optString(key, "");
        if (text.isEmpty()) text = fallback;
        for (int i = 0; i + 1 < values.length; i += 2) text = text.replace("{" + values[i] + "}", isolated(text, values[i + 1]));
        return text;
    }
}
