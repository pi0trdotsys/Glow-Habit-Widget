package app.lovable.glow_habit_widget;

import android.animation.ValueAnimator;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Shows the splash screen, lets its short animation finish (0.9 s from its start at most) and fades it into the page.
 * The fade waits for the page to draw something: over an empty page the light theme turned grey for a moment.
 * With animations switched off in the system settings, and before Android 12, it goes away as soon as the app is ready.
 */
final class AppSplash {
    private static final long ANIMATION_MS = 900;
    private static final long EXIT_MS = 220;
    /** A page that still shows nothing after this time does not hold the splash screen any longer. */
    private static final long PAGE_MS = 1000;
    private static final long CHECK_MS = 30;
    private static final String PAGE_DRAWN = "performance.getEntriesByName('first-contentful-paint').length > 0";

    private AppSplash() {}

    /** Call it before {@code super.onCreate()}. */
    static void show(BridgeActivity activity) {
        SplashScreen.installSplashScreen(activity).setOnExitAnimationListener(splash -> {
            long started = splash.getIconAnimationStartMillis();
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !ValueAnimator.areAnimatorsEnabled() || started <= 0) {
                splash.remove();
                return;
            }
            long left = Math.max(0, Math.min(ANIMATION_MS, started + ANIMATION_MS - System.currentTimeMillis()));
            View view = splash.getView();
            WebView page = activity.getBridge() == null ? null : activity.getBridge().getWebView();
            view.postDelayed(() -> whenDrawn(page, view, () -> view.animate().alpha(0f).scaleX(1.06f).scaleY(1.06f)
                    .setDuration(EXIT_MS).withEndAction(splash::remove).start()), left);
        });
    }

    /** The answers only set a flag, so one that never comes cannot keep the splash screen on. */
    private static void whenDrawn(WebView page, View view, Runnable then) {
        long until = SystemClock.uptimeMillis() + PAGE_MS;
        AtomicBoolean drawn = new AtomicBoolean(page == null);
        new Runnable() {
            @Override
            public void run() {
                if (drawn.get() || SystemClock.uptimeMillis() >= until) {
                    then.run();
                    return;
                }
                page.evaluateJavascript(PAGE_DRAWN, answer -> drawn.compareAndSet(false, "true".equals(answer)));
                view.postDelayed(this, CHECK_MS);
            }
        }.run();
    }
}
