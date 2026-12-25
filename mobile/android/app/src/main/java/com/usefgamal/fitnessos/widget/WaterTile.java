package com.usefgamal.fitnessos.widget;

import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

import com.usefgamal.fitnessos.R;

/**
 * Quick Settings tile (trendy pack): one tap adds 250 ml of water without
 * opening the app. It queues the tap exactly like the water widget's +250,
 * so the app picks it up the same way (lib/widgetWater.js). Offline, no data
 * leaves the phone.
 */
public class WaterTile extends TileService {
    @Override
    public void onStartListening() {
        show();
    }

    @Override
    public void onClick() {
        // On the lock screen the phone is unlocked first, so a pocket tap adds nothing.
        if (isLocked()) unlockAndRun(this::add);
        else add();
    }

    private void add() {
        WaterWidget.addTap(this, 250);
        WaterWidget.refresh(this);
        show();
    }

    private void show() {
        Tile tile = getQsTile();
        if (tile == null) return;
        int ml = WaterWidget.todayMl(this);
        tile.setIcon(Icon.createWithResource(this, R.drawable.ic_tile_water));
        Words w = Words.of(this);
        tile.setLabel(w.get("tileLabel", "+250 ml water"));
        tile.setState(Tile.STATE_INACTIVE);
        String sub = ml < 0 ? "Tafra" : w.get("tileToday", "{n} L today", "n", WaterWidget.litres(ml));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) tile.setSubtitle(sub);
        tile.setContentDescription(w.get("tileAdd", "Add 250 millilitres of water.") + " " + sub);
        tile.updateTile();
    }
}
