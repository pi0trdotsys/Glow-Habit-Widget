package app.lovable.glow_habit_widget;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import android.widget.Toast;

import org.json.JSONObject;

/**
 * "Szpila: odhacz" in the Quick Settings: the planner's next habit (the same pick as the
 * "Następne zadanie" widget, never a forbidden or discreet one - the shade shows on the lock
 * screen too) with its icon and progress; a tap logs one step of it. Water from Kropi opens
 * Kropi's quick add, steps open "Popraw kroki", app minutes open the app. Long-press opens
 * Szpila (QS_TILE_PREFERENCES on MainActivity). Refreshed whenever the shade opens.
 */
public class QuickTileService extends TileService {

    @Override
    public void onStartListening() {
        render();
    }

    @Override
    public void onClick() {
        // Logging a step works from the lock screen; opening an app asks to unlock first.
        String what = "open";
        try {
            what = actionFor(NextTaskWidgetProvider.content(getApplicationContext(), null).main);
        } catch (Exception ignored) {
        }
        if (isLocked() && !"log".equals(what)) {
            unlockAndRun(this::act);
        } else {
            act();
        }
    }

    /** What a tap does with this row: "log" a step, "kropi", "steps" (correct by hand) or "open". Pure. */
    static String actionFor(JSONObject h) {
        if (h == null) return "open";
        if (Kropi.isKropi(h)) return "kropi";
        if ("steps".equals(h.optString("source"))) return "steps";
        if (AppMinutes.isApps(h) || WidgetShared.isAvoid(h)) return "open";
        return "log";
    }

    private void act() {
        Context c = getApplicationContext();
        WidgetShared.normalizeIfStale(c);
        NextWidgetContent.Content content = NextTaskWidgetProvider.content(c, null);
        JSONObject h = content.main;
        switch (actionFor(h)) {
            case "log": {
                String id = h.optString("id");
                WidgetShared.applyTap(c, id, true);
                JSONObject after = WidgetShared.row(c, id);
                boolean en = WidgetShared.en(c);
                String msg;
                if (after != null && WidgetShared.isDone(after)) {
                    String praise = after.optString("praise", "");
                    msg = "✓ " + h.optString("name") + (praise.isEmpty() ? "" : " · " + praise);
                } else {
                    String amount = after != null ? WidgetShared.amountText(after) : "";
                    msg = "+1 · " + h.optString("name") + (amount.isEmpty() ? "" : ": " + amount);
                }
                Toast.makeText(c, msg, Toast.LENGTH_SHORT).show();
                WidgetShared.updateAll(c);
                render();
                break;
            }
            case "kropi":
                launch(Kropi.addIntent(), 7401);
                break;
            case "steps":
                launch(routeIntent(c, "/steps"), 7402);
                break;
            default:
                launch(routeIntent(c, null), 7403);
        }
    }

    private static Intent routeIntent(Context c, String route) {
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (open == null) open = new Intent(c, MainActivity.class);
        if (route != null) open.putExtra(WidgetShared.EXTRA_ROUTE, route);
        return open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    /** Opens an activity and closes the shade (Android 14+ only takes a PendingIntent). */
    private void launch(Intent intent, int req) {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startActivityAndCollapse(PendingIntent.getActivity(this, req, intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            } else {
                startActivityAndCollapseCompat(intent);
            }
        } catch (Exception ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private void startActivityAndCollapseCompat(Intent intent) {
        startActivityAndCollapse(intent);
    }

    private void render() {
        Tile tile = getQsTile();
        if (tile == null) return;
        Context c = getApplicationContext();
        boolean en = WidgetShared.en(c);
        NextWidgetContent.Content content;
        try {
            WidgetShared.normalizeIfStale(c);
            content = NextTaskWidgetProvider.content(c, null);
        } catch (Exception e) {
            content = null;
        }
        JSONObject h = content != null ? content.main : null;
        String iconName = h != null ? h.optString("icon", "") : content != null && content.icon != null ? content.icon : "";
        tile.setIcon(Icon.createWithResource(c, iconName.isEmpty() ? R.drawable.ic_stat_szpila : WidgetShared.iconRes(c, iconName)));
        if (h != null) {
            tile.setLabel(h.optString("name"));
            tile.setState(Tile.STATE_ACTIVE);
            if (Build.VERSION.SDK_INT >= 29) tile.setSubtitle(content.status);
            tile.setContentDescription((en ? "Log a step: " : "Odhacz krok: ") + h.optString("name"));
        } else {
            tile.setLabel(content != null && content.name != null ? content.name : "Szpila");
            tile.setState(Tile.STATE_INACTIVE);
            if (Build.VERSION.SDK_INT >= 29) tile.setSubtitle(content != null ? content.status : "");
        }
        tile.updateTile();
    }
}
