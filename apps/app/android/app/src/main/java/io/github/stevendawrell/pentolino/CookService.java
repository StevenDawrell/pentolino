package io.github.stevendawrell.pentolino;

import android.app.Notification;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.util.Log;
import androidx.core.app.ServiceCompat;

/** Sagt Android, dass Pentolino gerade mit dem Compact verbunden ist. Sonst schliefe die App bei gesperrtem Handy ein. */
public class CookService extends Service {
    /** Wird mit dem Start gezeigt, setzt {@link LivePlugin} vorher. */
    static volatile Notification notification;
    static volatile boolean running;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification n = notification;
        if (n == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            ServiceCompat.startForeground(this, LivePlugin.LIVE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            running = true;
        } catch (RuntimeException e) {
            // Ohne Bluetooth-Recht (Demo) erlaubt Android den Dienst nicht. Der Status steht dann trotzdem da.
            Log.w("Pentolino", "Kein Betrieb im Hintergrund: " + e.getMessage());
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
