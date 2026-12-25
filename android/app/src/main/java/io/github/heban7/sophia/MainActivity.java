package io.github.heban7.sophia;

import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.ImageView;
import androidx.activity.EdgeToEdge;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // First, or the window is made with the opening picture's theme, which has a title bar.
        setTheme(R.style.AppTheme_NoActionBar);
        EdgeToEdge.enable(this);
        registerPlugin(Walls.class);
        super.onCreate(savedInstanceState);
        // Without this the page flashes white between the opening picture and the first page.
        if (getBridge() != null) getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.room));
        keepOpening();
    }

    /** The phone's opening picture once more, over the page. Never longer than this. */
    private static final long LIMIT = 2500;
    private ImageView coin;
    private boolean open = false;
    private long began;

    /**
     * Android takes its opening picture away as soon as the app has drawn anything, and that is long before the page has.
     * So the same picture lies over the page, in the same place, and there is no empty moment between the two.
     */
    private void keepOpening() {
        if (getBridge() == null) return;
        coin = new ImageView(this);
        coin.setBackgroundColor(ContextCompat.getColor(this, R.color.room));
        coin.setImageResource(R.drawable.ic_splash);
        coin.setScaleType(ImageView.ScaleType.CENTER);
        coin.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        // On the whole glass, as Android's own. The page may begin below the status bar, and the coin would jump.
        ((ViewGroup) getWindow().getDecorView()).addView(coin, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        began = SystemClock.uptimeMillis();
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView page) {
                open();
            }
        });
        coin.postDelayed(this::uncover, LIMIT);
    }

    /** The page has something to show. When that has really been painted, the coin fades away. */
    void open() {
        if (open || getBridge() == null) return;
        open = true;
        getBridge().getWebView().postVisualStateCallback(1, new WebView.VisualStateCallback() {
            @Override
            public void onComplete(long id) {
                uncover();
            }
        });
    }

    private void uncover() {
        if (coin == null) return;
        ImageView gone = coin;
        coin = null;
        Log.i("Sophia", "The first page was there after " + (SystemClock.uptimeMillis() - began) + " ms");
        gone.animate().alpha(0).setDuration(220).withEndAction(() -> {
            if (gone.getParent() instanceof ViewGroup) ((ViewGroup) gone.getParent()).removeView(gone);
        });
    }

    /**
     * Capacitor closes the page when its window goes. But when Android builds the window again before it was ever shown,
     * for example because the text size or the colours of the phone change just as the app starts, there is no window to
     * go. The first page would live on unseen and keep the library to itself, and the one you see would wait for it.
     */
    @Override
    public void onDestroy() {
        WebView page = getBridge() == null ? null : getBridge().getWebView();
        super.onDestroy();
        if (page != null && !page.isAttachedToWindow()) page.destroy();
    }
}
