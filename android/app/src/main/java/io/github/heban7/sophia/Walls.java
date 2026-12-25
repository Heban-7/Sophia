package io.github.heban7.sophia;

import android.graphics.Color;
import android.view.View;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** What is around the page. With an older web engine the page ends where the phone's own bars begin, and this paints what is left like the page. */
@CapacitorPlugin(name = "Walls")
public class Walls extends Plugin {
    /** Called by first.js: the first picture is there, so the phone's own opening picture can go. */
    @PluginMethod
    public void open(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).open();
            call.resolve();
        });
    }

    @PluginMethod
    public void paint(PluginCall call) {
        final int color;
        try {
            color = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException e) {
            call.reject("Not a colour");
            return;
        }
        getActivity().runOnUiThread(() -> {
            View page = getBridge().getWebView();
            page.setBackgroundColor(color);
            if (page.getParent() instanceof View) ((View) page.getParent()).setBackgroundColor(color);
            getActivity().getWindow().getDecorView().setBackgroundColor(color);
            call.resolve();
        });
    }
}
