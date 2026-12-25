package com.usefgamal.fitnessos.speech;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.activity.result.ActivityResult;

import java.util.ArrayList;
import com.usefgamal.fitnessos.timer.TonePlayer;

import java.util.Locale;

/**
 * Spoken cues (UX-16) with the phone's own text-to-speech engine, which
 * works offline. Like the tones (TonePlayer.allowed), nothing is said on
 * silent, vibrate or Do Not Disturb unless headphones are in. Each line asks
 * for transient, may-duck audio focus, so music dips while it is said and
 * comes back after. A new line replaces the one being said. The cue words
 * come in the app's language ("en" or "ar"), so the voice has that language
 * whatever the phone's. Without an Arabic voice nothing is said: an English
 * one would read the Arabic as noise.
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {
    private static final AudioAttributes ATTRS = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build();

    private TextToSpeech tts;
    private boolean ready = false;
    private boolean failed = false;
    private String waiting = null;
    private String waitingLang = "en";
    private String voice = ""; // the language the voice is set to
    private PluginCall asking = null; // has(), asked before the engine was up
    private AudioFocusRequest focus;

    @Override
    public void load() {
        tts = new TextToSpeech(getContext(), status -> {
            if (tts == null) return;
            if (status != TextToSpeech.SUCCESS) { failed = true; waiting = null; answer(); return; }
            tts.setAudioAttributes(ATTRS);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { release(); }
                @Override public void onError(String id) { release(); }
                @Override public void onStop(String id, boolean interrupted) { if (!interrupted) release(); }
            });
            ready = true;
            if (waiting != null) {
                if (use(waitingLang)) say(waiting);
                waiting = null;
            }
            answer();
        });
    }

    /** Voices to try, best first. */
    private static Locale[] voices(String lang) {
        return "ar".equals(lang) ? new Locale[] {new Locale("ar", "EG"), new Locale("ar")} : new Locale[] {Locale.US, Locale.UK};
    }

    /** Set the voice to this language; false when the phone has none. */
    private boolean use(String lang) {
        if (lang.equals(voice)) return true;
        for (Locale l : voices(lang)) {
            if (tts.setLanguage(l) >= TextToSpeech.LANG_AVAILABLE) {
                voice = lang;
                return true;
            }
        }
        voice = "";
        return false;
    }

    /** Is there a voice for `lang`? Resolves { ok }. */
    @PluginMethod
    public void has(PluginCall call) {
        if (asking != null) asking.resolve(new JSObject());
        asking = call;
        if (ready || failed) answer();
    }

    private void answer() {
        if (asking == null) return;
        String lang = asking.getString("lang", "en");
        JSObject out = new JSObject();
        boolean ok = false;
        if (!failed && tts != null) {
            for (Locale l : voices(lang)) ok = ok || tts.isLanguageAvailable(l) >= TextToSpeech.LANG_AVAILABLE;
        }
        out.put("ok", ok);
        asking.resolve(out);
        asking = null;
    }

    private AudioManager audio() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    @SuppressWarnings("deprecation")
    private void duck() {
        AudioManager am = audio();
        if (am == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (focus == null) focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(ATTRS).build();
            am.requestAudioFocus(focus);
        } else {
            am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
        }
    }

    @SuppressWarnings("deprecation")
    private void release() {
        AudioManager am = audio();
        if (am == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (focus != null) am.abandonAudioFocusRequest(focus);
        } else {
            am.abandonAudioFocus(null);
        }
    }

    private void say(String text) {
        duck();
        if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, new Bundle(), "cue") != TextToSpeech.SUCCESS) release();
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        String lang = "ar".equals(call.getString("lang", "en")) ? "ar" : "en";
        JSObject out = new JSObject();
        if (text == null || text.isEmpty() || text.length() > 300 || tts == null || failed || !TonePlayer.allowed(getContext())) {
            out.put("spoken", false);
            call.resolve(out);
            return;
        }
        boolean spoken = true;
        if (ready) {
            spoken = use(lang);
            if (spoken) say(text);
        } else {
            waiting = text;
            waitingLang = lang;
        }
        out.put("spoken", spoken);
        call.resolve(out);
    }

    /**
     * Voice logging (trendy pack): the phone's own speech screen, offline
     * when the phone has the language pack. Tafra holds no microphone
     * permission and sends nothing anywhere; it only gets the words back.
     * Resolves { text } ("" when nothing was heard or there is no speech app).
     */
    @PluginMethod
    public void listen(PluginCall call) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-EG".equals(call.getString("lang", "")) ? "ar-EG" : "en-US")
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        String prompt = call.getString("prompt", "");
        if (prompt != null && !prompt.isEmpty() && prompt.length() <= 80) i.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt);
        try {
            startActivityForResult(call, i, "heard");
        } catch (ActivityNotFoundException e) {
            bridge.releaseCall(call);
            JSObject out = new JSObject();
            out.put("text", "");
            out.put("missing", true);
            call.resolve(out);
        }
    }

    @ActivityCallback
    private void heard(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject out = new JSObject();
        String text = "";
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> words = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (words != null && !words.isEmpty() && words.get(0) != null) text = words.get(0);
        }
        out.put("text", text.length() > 200 ? text.substring(0, 200) : text);
        call.resolve(out);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        waiting = null;
        release();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        release();
    }
}
