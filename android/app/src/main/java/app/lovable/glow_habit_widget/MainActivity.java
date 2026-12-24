package app.lovable.glow_habit_widget;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** The app is on the screen right now: new versions show up in it, not as a notification. */
    static volatile boolean onScreen;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HabitWidgetPlugin.class);
        AppSplash.show(this);
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                onBack(this);
            }
        });
        // An icon switch that never got applied (e.g. the app was killed while in front).
        if (savedInstanceState == null) applyAppIcon();
        takeRoute(getIntent());
    }

    /** A notification that opens a given screen (e.g. the day recap -> "/recap"). */
    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (takeRoute(intent) && bridge != null) {
            // Tapped while Szpila was already on screen (e.g. from the pulled-down shade): the page
            // never went hidden, so no "visibilitychange" - tell it there's a screen to open.
            bridge.triggerWindowJSEvent("szpilaroute");
        }
    }

    private boolean takeRoute(android.content.Intent intent) {
        if (intent == null) return false;
        String route = intent.getStringExtra(WidgetShared.EXTRA_ROUTE);
        if (route == null || !route.startsWith("/") || route.startsWith("//")) return false;
        intent.removeExtra(WidgetShared.EXTRA_ROUTE);
        ShopGuard.setPendingRoute(getApplicationContext(), route);
        // A notification's button doesn't take the notification away by itself.
        if (route.startsWith(WidgetShared.ROUTE_UPDATE)) HabitNotifier.cancelUpdate(this);
        return true;
    }

    @Override
    public void onStart() {
        super.onStart();
        onScreen = true;
    }

    /**
     * The launcher icon follows the theme (AppIcon): the web app only stores the wanted icon,
     * it is switched here once the app has left the screen - launchers may kill or refresh
     * the app when launcher components change.
     */
    @Override
    public void onStop() {
        super.onStop();
        onScreen = false;
        applyAppIcon();
    }

    private void applyAppIcon() {
        android.content.Context app = getApplicationContext();
        new Thread(() -> {
            try {
                AppIcon.applyPending(app);
            } catch (Exception ignored) {
            }
        }, "app-icon").start();
    }

    /**
     * System back: first let the web app close whatever is open (edit form,
     * expanded panel - see src/lib/back.ts), then go back through the screens
     * (WebView history), and only on the first screen leave the app.
     */
    private void onBack(OnBackPressedCallback callback) {
        WebView web = getBridge() != null ? getBridge().getWebView() : null;
        if (web == null) {
            exit(callback);
            return;
        }
        web.evaluateJavascript("(window.__loopBack && window.__loopBack()) ? 'handled' : ''", value -> {
            if (value != null && value.contains("handled")) return;
            if (web.canGoBack()) web.goBack();
            else exit(callback);
        });
    }

    private void exit(OnBackPressedCallback callback) {
        callback.setEnabled(false);
        getOnBackPressedDispatcher().onBackPressed();
        callback.setEnabled(true);
    }
}
