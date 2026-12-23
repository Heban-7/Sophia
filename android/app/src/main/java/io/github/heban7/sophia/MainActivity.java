package io.github.heban7.sophia;

import android.os.Bundle;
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
}
