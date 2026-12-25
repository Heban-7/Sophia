package io.github.heban7.sophia;

import android.os.Bundle;
import android.view.View;
import android.view.ViewTreeObserver;
import android.webkit.WebView;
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

    private boolean open = false;

    /**
     * Android shows its opening picture for as long as the app has drawn nothing. So the app draws nothing until the page
     * says that it has a picture of its own, and there is no empty moment between the two. It never waits longer than this.
     */
    private static final long LIMIT = 2000;

    private void keepOpening() {
        if (getBridge() == null) return;
        View glass = findViewById(android.R.id.content);
        glass.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
            @Override
            public boolean onPreDraw() {
                if (open) glass.getViewTreeObserver().removeOnPreDrawListener(this);
                return open;
            }
        });
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView page) {
                open();
            }
        });
        glass.postDelayed(this::open, LIMIT);
    }

    /** The page has something to show. */
    void open() {
        if (open) return;
        open = true;
        findViewById(android.R.id.content).invalidate();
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
