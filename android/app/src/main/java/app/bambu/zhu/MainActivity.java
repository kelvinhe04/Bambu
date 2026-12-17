package app.bambu.zhu;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.util.Locale;

/**
 * Bambú para Android: muestra la página de Bambú y le da lo que el navegador no puede:
 * pedir a Android que baje la música de otras apps mientras Bambú habla, y la voz del celular.
 */
public class MainActivity extends Activity {
    static final String HOST = "bambu-fgod.onrender.com";
    static final String HOME = "https://" + HOST + "/";
    static final int REQ_MIC = 1, REQ_FILE = 2;

    WebView web;
    AudioManager audio;
    AudioFocusRequest focusReq;
    final Handler ui = new Handler(Looper.getMainLooper());
    boolean webDuck, ttsDuck, focused;
    TextToSpeech tts;
    volatile boolean ttsReady;
    PermissionRequest pendingMic;
    ValueCallback<Uri[]> fileCb;
    String pendingToken;
    boolean pageLoaded;

    final Runnable release = () -> {
        if (!webDuck && !ttsDuck && focused) {
            audio.abandonAudioFocusRequest(focusReq);
            focused = false;
        }
    };

    void updateFocus() {
        ui.removeCallbacks(release);
        if (webDuck || ttsDuck) {
            if (!focused) {
                audio.requestAudioFocus(focusReq);
                focused = true;
            }
        } else {
            ui.postDelayed(release, 150);
        }
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        audio = getSystemService(AudioManager.class);
        AudioAttributes speech = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANT)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
        focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(speech)
                .setOnAudioFocusChangeListener(change -> { })
                .build();

        tts = new TextToSpeech(this, status -> ttsReady = status == TextToSpeech.SUCCESS);
        tts.setAudioAttributes(speech);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { ui.post(() -> { ttsDuck = false; updateFocus(); }); }
            @Override public void onError(String id) { ui.post(() -> { ttsDuck = false; updateFocus(); }); }
            @Override public void onStop(String id, boolean interrupted) { ui.post(() -> { ttsDuck = false; updateFocus(); }); }
        });

        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " BambuApp/1");
        web.addJavascriptInterface(new Bridge(), "BambuAndroid");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                openOutside(u.toString());
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                pageLoaded = true;
                sendToken();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest req) {
                boolean mic = false;
                for (String r : req.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) mic = true;
                if (!mic) { req.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } else {
                    pendingMic = req;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                }
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    startActivityForResult(p.createIntent(), REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        readToken(getIntent());
        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME);
    }

    void openOutside(String url) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException e) { }
    }

    /** Chrome devuelve el inicio de sesión con Google como bambu://auth con el token en un extra. */
    void readToken(Intent i) {
        if (i == null || i.getData() == null) return;
        if (!"bambu".equals(i.getData().getScheme())) return;
        String t = i.getStringExtra("t");
        if (t != null && !t.isEmpty()) pendingToken = t;
    }

    void sendToken() {
        if (pendingToken == null || !pageLoaded) return;
        String js = "window.bambuNativeAuth && window.bambuNativeAuth(" + JSONObject.quote(pendingToken) + ")";
        pendingToken = null;
        web.evaluateJavascript(js, null);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        readToken(i);
        sendToken();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        if (code == REQ_MIC && pendingMic != null) {
            if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED)
                pendingMic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else pendingMic.deny();
            pendingMic = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code == REQ_FILE && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCb = null;
            return;
        }
        super.onActivityResult(code, result, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        if (focused) audio.abandonAudioFocusRequest(focusReq);
        web.destroy();
        super.onDestroy();
    }

    class Bridge {
        @JavascriptInterface
        public void duck(boolean on) {
            ui.post(() -> { webDuck = on; updateFocus(); });
        }

        @JavascriptInterface
        public boolean speak(String text, String lang, float rate, boolean lower) {
            if (!ttsReady) return false;
            Locale loc = Locale.forLanguageTag(lang);
            if (tts.isLanguageAvailable(loc) < TextToSpeech.LANG_AVAILABLE) return false;
            ui.post(() -> {
                tts.stop();
                tts.setLanguage(loc);
                tts.setSpeechRate(Math.max(0.3f, Math.min(2f, rate)));
                if (lower) { ttsDuck = true; updateFocus(); }
                ui.postDelayed(() -> tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "bambu"), lower ? 150 : 0);
            });
            return true;
        }

        @JavascriptInterface
        public void stopSpeak() {
            ui.post(() -> { if (tts != null) tts.stop(); ttsDuck = false; updateFocus(); });
        }

        @JavascriptInterface
        public void openUrl(String url) {
            ui.post(() -> openOutside(url));
        }

        /** Colores de las barras del sistema según el tema que se ve en Bambú. */
        @JavascriptInterface
        public void setBars(boolean dark) {
            ui.post(() -> {
                getWindow().setStatusBarColor(dark ? 0xFF0C0C0E : 0xFFC8102E);
                getWindow().setNavigationBarColor(dark ? 0xFF0C0C0E : 0xFFFFFFFF);
                View d = getWindow().getDecorView();
                int f = d.getSystemUiVisibility();
                f = dark ? (f & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR) : (f | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                d.setSystemUiVisibility(f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
            });
        }
    }
}
