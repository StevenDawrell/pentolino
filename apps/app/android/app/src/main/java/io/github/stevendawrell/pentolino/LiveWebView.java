package io.github.stevendawrell.pentolino;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.getcapacitor.CapacitorWebView;

/**
 * Verdeckte Seiten bremst Chromium: Zeitgeber laufen kaum noch, und nach etwa 5 Minuten kommen keine Meldungen
 * vom Bluetooth mehr an. Solange gekocht wird, gilt die Seite deshalb weiter als sichtbar.
 */
public class LiveWebView extends CapacitorWebView {
    private boolean live;

    public LiveWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    void setLive(boolean on) {
        if (live == on) return;
        live = on;
        super.onWindowVisibilityChanged(on ? View.VISIBLE : getWindowVisibility());
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(live ? View.VISIBLE : visibility);
    }
}
