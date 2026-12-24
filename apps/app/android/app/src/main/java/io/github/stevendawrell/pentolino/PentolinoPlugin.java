package io.github.stevendawrell.pentolino;

import android.annotation.SuppressLint;
import android.app.Dialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import androidx.core.content.IntentCompat;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Nimmt Geteiltes und Schnellzugriffe an und liest auf Knopfdruck den Text einer Rezeptseite, die man selbst geöffnet hat. */
@CapacitorPlugin(name = "Pentolino")
public class PentolinoPlugin extends Plugin {
    /** So lange braucht die Seite, um nach dem Umschalten auf „Schritte“ neu zu zeichnen. */
    private static final int REDRAW_MS = 900;
    /** Ziel eines Schnellzugriffs, wie „?go=“ in der Web-App. */
    private static final String GO = "go";
    /** Selbst eine Sicherung mit Hunderten Rezepten ist viel kleiner. */
    private static final int MAX_BYTES = 10_000_000;

    @Override
    public void load() {
        receive(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        receive(intent);
    }

    private void receive(Intent intent) {
        // Beim Drehen oder Zurückkehren, auch aus der Liste der letzten Apps, soll dasselbe nicht noch einmal ankommen.
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String go = intent.getStringExtra(GO);
        if (go != null) {
            intent.removeExtra(GO);
            notifyListeners("go", new JSObject().put("to", go), true);
            return;
        }
        boolean several = Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction());
        if (!several && !Intent.ACTION_SEND.equals(intent.getAction())) return;
        intent.setAction(Intent.ACTION_MAIN);
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        List<Uri> files = several
            ? IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class)
            : Collections.singletonList(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class));
        // Eine Datei kann erst aus dem Netz kommen, etwa aus einem Cloud-Speicher. Die App bleibt dabei bedienbar.
        new Thread(() -> {
            JSArray read = new JSArray();
            for (Uri file : files == null ? Collections.<Uri>emptyList() : files) {
                String content = readFile(file);
                if (content != null) read.put(content);
            }
            String words = text == null ? "" : text.toString().trim();
            if (read.length() == 0 && words.isEmpty()) return;
            getBridge().execute(() -> notifyListeners("shared", new JSObject().put("text", words).put("files", read), true));
        }).start();
    }

    /** Text einer geteilten Datei oder null. Nur content://, sonst könnte eine andere App auf Dateien von Pentolino zeigen. */
    private String readFile(Uri file) {
        if (file == null || !"content".equals(file.getScheme())) return null;
        try (InputStream in = getContext().getContentResolver().openInputStream(file)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] part = new byte[16_384];
            for (int n; (n = in.read(part)) > 0; ) {
                out.write(part, 0, n);
                if (out.size() > MAX_BYTES) return null;
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException | RuntimeException e) {
            return null; // gelöscht, keine Freigabe oder die andere App antwortet nicht
        }
    }

    /**
     * Legt die Schnellzugriffe am App-Symbol an. Feste aus dem Manifest würden Pentolino bei jedem Tipp neu starten
     * und damit Kochen und Bluetooth beenden. Diese hier holen die offene App nach vorn.
     */
    @PluginMethod
    public void setShortcuts(PluginCall call) {
        try {
            List<ShortcutInfoCompat> shortcuts = new ArrayList<>();
            JSArray items = call.getArray("items", new JSArray());
            int count = Math.min(items.length(), ShortcutManagerCompat.getMaxShortcutCountPerActivity(getContext()));
            for (int i = 0; i < count; i++) {
                JSONObject item = items.getJSONObject(i);
                Intent open = new Intent(Intent.ACTION_MAIN)
                    .setClass(getContext(), MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    .putExtra(GO, item.getString("id"));
                shortcuts.add(new ShortcutInfoCompat.Builder(getContext(), item.getString("id"))
                    .setShortLabel(item.getString("label"))
                    .setIcon(IconCompat.createWithResource(getContext(), R.mipmap.ic_launcher))
                    .setIntent(open)
                    .setRank(i)
                    .build());
            }
            ShortcutManagerCompat.setDynamicShortcuts(getContext(), shortcuts);
            call.resolve();
        } catch (JSONException | RuntimeException e) {
            call.reject("Schnellzugriffe nicht möglich", e);
        }
    }

    @PluginMethod
    public void readPage(PluginCall call) {
        String url = call.getString("url", "");
        if (!isWeb(Uri.parse(url))) {
            call.reject("Nur https-Adressen");
            return;
        }
        getActivity().runOnUiThread(() -> show(call, url));
    }

    private static boolean isWeb(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null;
    }

    /** Eigenes Fenster ohne Verbindung zur App: Die Seite kann nichts aufrufen, die App liest nur ihren Text. */
    @SuppressLint("SetJavaScriptEnabled")
    private void show(PluginCall call, String url) {
        Dialog dialog = new Dialog(getActivity(), android.R.style.Theme_DeviceDefault_NoActionBar);
        WebView page = new WebView(getActivity());
        WebSettings settings = page.getSettings();
        settings.setJavaScriptEnabled(true); // Rezeptseiten laden ihren Inhalt erst per Script
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        page.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isWeb(request.getUrl());
            }
        });

        boolean[] answered = { false };
        Button cancel = button(call.getString("cancel", "✕"), "#3A3F45");
        Button take = button(call.getString("take", "OK"), "#EF7B2A");
        cancel.setOnClickListener((v) -> dialog.dismiss());
        take.setOnClickListener((v) -> {
            take.setEnabled(false);
            page.evaluateJavascript(call.getString("prepare", "0"), (ignored) ->
                page.postDelayed(() -> page.evaluateJavascript("document.body.innerText", (json) -> {
                    answered[0] = true;
                    call.resolve(new JSObject().put("text", decode(json)));
                    dialog.dismiss();
                }), REDRAW_MS));
        });

        LinearLayout bar = new LinearLayout(getActivity());
        bar.setGravity(Gravity.CENTER);
        bar.setPadding(16, 12, 16, 12);
        LinearLayout.LayoutParams small = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
        LinearLayout.LayoutParams large = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 2);
        small.setMargins(8, 0, 8, 0);
        large.setMargins(8, 0, 8, 0);
        bar.addView(cancel, small);
        bar.addView(take, large);

        LinearLayout root = new LinearLayout(getActivity());
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#121417"));
        root.setFitsSystemWindows(true);
        root.addView(page, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        dialog.setContentView(root);
        dialog.setOnDismissListener((d) -> {
            page.destroy();
            if (!answered[0]) call.resolve(new JSObject().put("text", JSObject.NULL));
        });
        dialog.show();
        page.loadUrl(url);
    }

    private Button button(String label, String color) {
        Button b = new Button(getActivity());
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(18);
        b.setTextColor(Color.WHITE);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(Color.parseColor(color)));
        return b;
    }

    private static String decode(String json) {
        try {
            return new JSONArray("[" + json + "]").getString(0);
        } catch (JSONException e) {
            return "";
        }
    }
}
