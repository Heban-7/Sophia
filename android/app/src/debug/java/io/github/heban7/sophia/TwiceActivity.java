package io.github.heban7.sophia;

import android.os.Bundle;

/**
 * Only in test versions. It asks Android to build the window again before it was ever shown, as happens on a phone whose
 * text size or colours change just as the app starts. tests/android.mjs starts it.
 */
public class TwiceActivity extends MainActivity {
    private static boolean done;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (done) return;
        done = true;
        recreate();
    }
}
