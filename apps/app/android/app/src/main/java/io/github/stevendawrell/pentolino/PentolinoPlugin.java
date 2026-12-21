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
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;

/** Nimmt Geteiltes an und liest auf Knopfdruck den Text einer Rezeptseite, die man selbst geöffnet hat. */
@CapacitorPlugin(name = "Pentolino")
public class PentolinoPlugin extends Plugin {
    /** So lange braucht die Seite, um nach dem Umschalten auf „Schritte“ neu zu zeichnen. */
    private static final int REDRAW_MS = 900;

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
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) return;
        // Beim Drehen oder Zurückkehren soll dasselbe nicht noch einmal ankommen.
        intent.setAction(Intent.ACTION_MAIN);
        notifyListeners("shared", new JSObject().put("text", text), true);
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
