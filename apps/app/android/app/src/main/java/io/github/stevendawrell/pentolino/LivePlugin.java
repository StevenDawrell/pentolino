package io.github.stevendawrell.pentolino;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.service.notification.StatusBarNotification;
import android.webkit.WebView;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Restzeit in der Statusleiste und Meldungen, wenn die App nicht zu sehen ist. Solange der Status steht,
 * bleiben App, Bluetooth und Ansagen wach, auch bei gesperrtem Handy.
 */
@CapacitorPlugin(name = "Live", permissions = @Permission(alias = LivePlugin.ALIAS, strings = Manifest.permission.POST_NOTIFICATIONS))
public class LivePlugin extends Plugin {
    static final String ALIAS = "notifications";
    static final int LIVE_ID = 1;
    private static final int NEWS_ID = 2;
    private static final String LIVE = "live";
    private static final String NEWS = "news";
    /** Die Seite meldet sich spätestens alle 2 Minuten. Bleibt sie aus, räumt Android selbst auf. */
    private static final long AWAKE_MS = 5 * 60_000;
    private static final int ORANGE = Color.parseColor("#EF7B2A");

    private NotificationManager manager;
    private PowerManager.WakeLock awake;
    private volatile boolean visible = true;

    @Override
    public void load() {
        manager = getContext().getSystemService(NotificationManager.class);
        awake = getContext().getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pentolino:cook");
        awake.setReferenceCounted(false);
        // Reste von einem früheren Lauf, den Android beendet hat.
        manager.cancel(LIVE_ID);
    }

    @Override
    protected void handleOnStart() {
        visible = true;
        manager.cancel(NEWS_ID);
    }

    @Override
    protected void handleOnStop() {
        visible = false;
    }

    @Override
    protected void handleOnDestroy() {
        end();
    }

    @PluginMethod
    public void show(PluginCall call) {
        JSObject d = call.getData();
        channel(LIVE, call.getString("channel", LIVE), NotificationManager.IMPORTANCE_DEFAULT);
        int minutes = d.optInt("minutes", 0);
        int percent = d.optInt("percent", -1);
        long endsAt = d.optLong("endsAt", 0);
        NotificationCompat.Builder b = builder(LIVE, call)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setTimeoutAfter(AWAKE_MS)
            // Ab Android 16 steht die Zeit als eigenes Feld in der Statusleiste, sonst die Minuten als Symbol.
            .setRequestPromotedOngoing(true)
            .setShortCriticalText(d.optString("short", null))
            .setShowWhen(endsAt > 0);
        if (endsAt > 0) b.setWhen(endsAt).setUsesChronometer(true).setChronometerCountDown(true);
        if (percent >= 0) b.setProgress(100, percent, false);
        if (minutes > 0 && !promoted()) b.setSmallIcon(number(minutes));

        Notification n = b.build();
        CookService.notification = n;
        awake.acquire(AWAKE_MS);
        page(true);
        manager.notify(LIVE_ID, n);
        if (!CookService.running && visible) {
            try {
                getContext().startService(new Intent(getContext(), CookService.class));
            } catch (IllegalStateException e) {
                // Genau in diesem Moment verdeckt: Beim nächsten Mal klappt es.
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void hide(PluginCall call) {
        end();
        call.resolve();
    }

    /** Etwas ist passiert. Ist die App offen, sieht und hört man es dort. */
    @PluginMethod
    public void notice(PluginCall call) {
        boolean show = !visible && !tv() && NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        if (show) {
            channel(NEWS, call.getString("channel", NEWS), NotificationManager.IMPORTANCE_HIGH);
            manager.notify(NEWS_ID, builder(NEWS, call)
                .setAutoCancel(true)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setSilent(Boolean.TRUE.equals(call.getBoolean("silent", false)))
                .build());
        }
        call.resolve(new JSObject().put("shown", show));
    }

    @PluginMethod
    public void state(PluginCall call) {
        String state;
        if (tv()) state = "none";
        else if (NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) state = "on";
        else if (Build.VERSION.SDK_INT >= 33 && getPermissionState(ALIAS) != PermissionState.DENIED && getPermissionState(ALIAS) != PermissionState.GRANTED) state = "ask";
        else state = "blocked";
        call.resolve(new JSObject().put("state", state));
    }

    @PluginMethod
    public void ask(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && !tv() && getPermissionState(ALIAS) != PermissionState.GRANTED) requestPermissionForAlias(ALIAS, call, "asked");
        else state(call);
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        state(call);
    }

    @PluginMethod
    public void settings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
        call.resolve();
    }

    private void end() {
        CookService.notification = null;
        getContext().stopService(new Intent(getContext(), CookService.class));
        manager.cancel(LIVE_ID);
        page(false);
        if (awake.isHeld()) awake.release();
    }

    private void page(boolean live) {
        WebView view = getBridge().getWebView();
        view.post(() -> { if (view instanceof LiveWebView) ((LiveWebView) view).setLive(live); });
    }

    private NotificationCompat.Builder builder(String channel, PluginCall call) {
        Context c = getContext();
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        String text = call.getString("text", "");
        return new NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_stat_pot)
            .setColor(ORANGE)
            .setContentTitle(call.getString("title", ""))
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE));
    }

    /** Der Name folgt der Sprache der App. Wichtigkeit und Ton stellt danach nur noch der Nutzer um. */
    private void channel(String id, String name, int importance) {
        NotificationChannel c = new NotificationChannel(id, name, importance);
        c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        c.enableVibration(id.equals(NEWS));
        if (id.equals(LIVE)) {
            c.setSound(null, null);
            c.setShowBadge(false);
        }
        manager.createNotificationChannel(c);
    }

    /** Fernseher zeigen keine Meldungen fremder Apps. */
    private boolean tv() {
        return getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_LEANBACK);
    }

    private boolean promoted() {
        if (Build.VERSION.SDK_INT < 36) return false;
        for (StatusBarNotification s : manager.getActiveNotifications()) {
            if (s.getId() == LIVE_ID) return (s.getNotification().flags & Notification.FLAG_PROMOTED_ONGOING) != 0;
        }
        return false;
    }

    /** Restminuten als Symbol, damit man sie oben ohne Aufziehen liest. */
    private static IconCompat number(int minutes) {
        int size = 96;
        String text = String.valueOf(minutes);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(Color.WHITE);
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextAlign(Paint.Align.CENTER);
        p.setTextSize(size * 1.2f);
        p.setTextSize(p.getTextSize() * Math.min(1, size / p.measureText(text)));
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        new Canvas(bitmap).drawText(text, size / 2f, (size - p.ascent() - p.descent()) / 2, p);
        return IconCompat.createWithBitmap(bitmap);
    }
}
