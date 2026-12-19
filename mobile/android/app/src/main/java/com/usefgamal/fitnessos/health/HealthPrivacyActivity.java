package com.usefgamal.fitnessos.health;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * What Health Connect shows when you ask why Tafra wants your data
 * (Android requires one). Plain text, no network.
 */
public class HealthPrivacyActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        TextView t = new TextView(this);
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        t.setPadding(pad, pad, pad, pad);
        t.setTextSize(17);
        t.setTextColor(Color.WHITE);
        t.setText(
            "Tafra and Health Connect\n\n"
                + "Tafra reads your weight so weigh-ins from a scale or another app show up in your progress, "
                + "and writes your finished workouts as exercise sessions. If you allow it, it also reads daily steps, "
                + "active calories, sleep and resting heart rate (from your phone or a watch) to show your recovery "
                + "and, only if you switch it on, to adjust your calorie target. If you switch on \"Heart rate for each set\", it reads your heart rate "
                + "during your own workouts only, to show it per set on that workout's page.\n\n"
                + "Tafra has no server, no account, no analytics and no ads, and it never sends your "
                + "health data anywhere itself. Two things can copy it off the phone, both under your control: "
                + "Android's own backup to your Google account, which runs only if the phone has a screen lock "
                + "and is then encrypted with it, and a backup file you choose to save or share.\n\n"
                + "You can turn this off any time in Health Connect's settings or in Tafra > Settings.");
        ScrollView s = new ScrollView(this);
        s.setBackgroundColor(Color.BLACK);
        s.addView(t);
        setContentView(s);
    }
}
