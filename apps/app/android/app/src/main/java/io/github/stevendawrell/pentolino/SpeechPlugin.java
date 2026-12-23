package io.github.stevendawrell.pentolino;

import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.util.Locale;

/**
 * Spricht die Ansagen mit der Stimme des Systems. Diese Stimme ist eine eigene App, und die darf Android ab Version 17
 * stumm schalten, wenn Pentolino nicht zu sehen ist. Dann schreibt sie den Satz nur in eine Datei, und Pentolino spielt
 * ihn selbst ab: Solange der Status läuft, ist das erlaubt.
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {
    private static final String ALOUD = "aloud";

    private TextToSpeech voice;
    private MediaPlayer player;
    private boolean ready;
    private boolean visible = true;
    /** Die letzte Ansage. Nur sie zählt, eine neue löst die alte ab. */
    private Speech last;
    private int count;

    private static class Speech {
        final String id;
        final String text;
        final Locale locale;
        final float rate;
        boolean retried;

        Speech(int id, String text, Locale locale, float rate) {
            this.id = String.valueOf(id);
            this.text = text;
            this.locale = locale;
            this.rate = rate;
        }
    }

    @Override
    public void load() {
        connect();
    }

    @Override
    protected void handleOnStart() {
        visible = true;
    }

    @Override
    protected void handleOnStop() {
        visible = false;
    }

    @Override
    protected void handleOnDestroy() {
        last = null;
        silence();
        voice.shutdown();
    }

    @PluginMethod
    public void speak(PluginCall call) {
        Speech speech = new Speech(++count, call.getString("text", ""), Locale.forLanguageTag(call.getString("lang", "")), call.getFloat("rate", 1f));
        ui(() -> {
            last = speech;
            if (ready) say(speech);
        });
        call.resolve();
    }

    /** Verbindet mit der Stimme. Was schon wartet, spricht sie danach. */
    private void connect() {
        ready = false;
        voice = new TextToSpeech(getContext(), (status) -> ui(() -> {
            ready = status == TextToSpeech.SUCCESS;
            if (!ready) return;
            voice.setOnUtteranceProgressListener(progress);
            if (last != null) say(last);
        }));
    }

    private void say(Speech s) {
        silence();
        if (voice.stop() != TextToSpeech.SUCCESS && !s.retried) {
            // Die Stimme wurde inzwischen beendet, z. B. durch ein Update. Einmal neu verbinden.
            s.retried = true;
            voice.shutdown();
            connect();
            return;
        }
        // Lieber still als mit der Stimme einer anderen Sprache.
        if (voice.setLanguage(s.locale) == TextToSpeech.LANG_NOT_SUPPORTED) return;
        voice.setSpeechRate(s.rate);
        if (visible || voice.synthesizeToFile(s.text, new Bundle(), file(), s.id) != TextToSpeech.SUCCESS) aloud(s);
    }

    private void aloud(Speech s) {
        voice.speak(s.text, TextToSpeech.QUEUE_FLUSH, null, ALOUD);
    }

    private final UtteranceProgressListener progress = new UtteranceProgressListener() {
        @Override
        public void onStart(String id) {}

        @Override
        public void onDone(String id) {
            ui(() -> { if (current(id)) play(); });
        }

        @Override
        public void onError(String id) {
            ui(() -> { if (current(id)) aloud(last); });
        }
    };

    private boolean current(String id) {
        return last != null && last.id.equals(id);
    }

    private void play() {
        silence();
        player = new MediaPlayer();
        player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        player.setOnCompletionListener((p) -> silence());
        try {
            player.setDataSource(file().getPath());
            player.prepare();
            player.start();
        } catch (IOException | IllegalStateException e) {
            Log.w("Pentolino", "Ansage nicht abspielbar: " + e.getMessage());
            silence();
            aloud(last);
        }
    }

    private void silence() {
        if (player != null) player.release();
        player = null;
    }

    private File file() {
        return new File(getContext().getCacheDir(), "ansage.wav");
    }

    private void ui(Runnable r) {
        getBridge().executeOnMainThread(r);
    }
}
