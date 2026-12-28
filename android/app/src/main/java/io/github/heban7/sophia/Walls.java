package io.github.heban7.sophia;

import android.graphics.Color;
import android.os.Build;
import android.os.PowerManager;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** What is around the page: its walls, its light and its warmth. With an older web engine the page ends where the phone's own bars begin, and this paints what is left like the page. */
@CapacitorPlugin(name = "Walls")
public class Walls extends Plugin {
    private PowerManager.OnThermalStatusChangedListener heat;

    /** The phone tells when it gets hot. Then the page lets its pictures stand still until it has cooled down. */
    @Override
    public void load() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
        // Kept until the page listens.
        heat = (status) -> notifyListeners("warm", new JSObject().put("warm", status >= PowerManager.THERMAL_STATUS_MODERATE), true);
        getContext().getSystemService(PowerManager.class).addThermalStatusListener(heat);
    }

    @Override
    protected void handleOnDestroy() {
        if (heat != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) getContext().getSystemService(PowerManager.class).removeThermalStatusListener(heat);
    }

    /** Turns the light of the screen down while someone reads a book beside the phone. */
    @PluginMethod
    public void dim(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            WindowManager.LayoutParams window = getActivity().getWindow().getAttributes();
            window.screenBrightness = on ? 0.02f : WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
            getActivity().getWindow().setAttributes(window);
            call.resolve();
        });
    }

    /** The first page is painted, so the phone's own opening picture can go. */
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
            Runnable paint = () -> {
                View page = getBridge().getWebView();
                page.setBackgroundColor(color);
                if (page.getParent() instanceof View) ((View) page.getParent()).setBackgroundColor(color);
                getActivity().getWindow().getDecorView().setBackgroundColor(color);
            };
            if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).withPage(paint);
            else paint.run();
            call.resolve();
        });
    }
}
