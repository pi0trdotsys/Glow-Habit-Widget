package app.lovable.glow_habit_widget;

import android.animation.ValueAnimator;
import android.os.Build;
import android.os.SystemClock;
import android.view.Choreographer;
import android.view.View;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

/**
 * Shows the splash screen, lets its short animation finish (0.9 s from its start at most) and fades it into the page.
 * With animations switched off in the system settings, and before Android 12, it goes away as soon as the app is ready.
 *
 * <p>The first drawing of the page holds up the whole window for about 0.3 s, usually right after the animation. A fade
 * that had already begun got stuck halfway, and in the light theme that was a grey screen. So the last picture of the
 * animation stays until that drawing is over.
 */
final class AppSplash {
    private static final long ANIMATION_MS = 900;
    private static final long EXIT_MS = 220;
    /** The splash screen stays at most this long after its animation, whatever the page does. */
    private static final long PAGE_MS = 1000;
    private static final long CHECK_MS = 30;
    /** The drawing begins about 0.1 s after the page has got its text. When nothing is late by then, it was a quick one. */
    private static final long DRAWING_BEGINS_MS = 300;
    private static final long LATE_FRAME_MS = 100;
    private static final String HAS_TEXT = "!!document.body && document.body.innerText.trim() !== ''";

    private final View splash;
    private final WebView page;
    private final long animationEnd;
    private final Runnable fade;
    private long textAt;
    private long lastFrame;
    private boolean drawn;
    private boolean faded;

    private AppSplash(View splash, WebView page, long animationEnd, Runnable fade) {
        this.splash = splash;
        this.page = page;
        this.animationEnd = animationEnd;
        this.fade = fade;
    }

    /** Call it before {@code super.onCreate()}. */
    static void show(BridgeActivity activity) {
        SplashScreen.installSplashScreen(activity).setOnExitAnimationListener(screen -> {
            long started = screen.getIconAnimationStartMillis();
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !ValueAnimator.areAnimatorsEnabled() || started <= 0) {
                screen.remove();
                return;
            }
            long left = Math.max(0, Math.min(ANIMATION_MS, started + ANIMATION_MS - System.currentTimeMillis()));
            View view = screen.getView();
            AppSplash splash = new AppSplash(view, activity.getBridge().getWebView(), SystemClock.uptimeMillis() + left,
                    () -> view.animate().alpha(0f).scaleX(1.06f).scaleY(1.06f).setDuration(EXIT_MS)
                            .withEndAction(screen::remove).start());
            view.postDelayed(splash::fadeOnce, left + PAGE_MS);
            splash.waitForText();
        });
    }

    private void fadeOnce() {
        if (faded) return;
        faded = true;
        fade.run();
    }

    private void waitForText() {
        if (faded || textAt > 0) return;
        page.evaluateJavascript(HAS_TEXT, answer -> {
            if (textAt > 0 || !"true".equals(answer)) return;
            textAt = SystemClock.uptimeMillis();
            lastFrame = textAt;
            Choreographer.getInstance().postFrameCallback(this::onFrame);
        });
        splash.postDelayed(this::waitForText, CHECK_MS);
    }

    /** Keeps drawing the still splash screen: the one frame that comes late is the drawing of the page. */
    private void onFrame(long ignored) {
        if (faded) return;
        long now = SystemClock.uptimeMillis();
        if (now - lastFrame > LATE_FRAME_MS || now - textAt > DRAWING_BEGINS_MS) drawn = true;
        lastFrame = now;
        if (drawn && now >= animationEnd) {
            fadeOnce();
            return;
        }
        splash.invalidate();
        Choreographer.getInstance().postFrameCallback(this::onFrame);
    }
}
