package io.github.heban7.sophia;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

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
