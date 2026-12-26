package com.littlecar.factory;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;

/** 只负责打开云端的游戏；网页更新后，不用重新安装 APK。 */
public class MainActivity extends AppCompatActivity {
    private static final String GAME_URL =
            "https://little-car-factory-cognitive-python-d9e3uc073cb2774.webapps.tcloudbase.com/";
    private static final long SLOW_MS = 45000;

    private WebView webView;
    private View cover;
    private TextView tip;
    private Button retry;
    private boolean failed = false;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable slow = () -> showRetry("网络有点慢，还在加载…");

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUI();

        webView = new WebView(this);
        webView.setBackgroundColor(getResources().getColor(R.color.sky, getTheme()));
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);

        final String host = Uri.parse(GAME_URL).getHost();
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // 只留在游戏里，不跳到别的网站
                Uri u = request.getUrl();
                return !("https".equals(u.getScheme()) && host.equals(u.getHost()));
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) fail();
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame()) fail();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (failed) return;
                handler.removeCallbacks(slow);
                cover.setVisibility(View.GONE);
            }
        });

        FrameLayout root = new FrameLayout(this);
        root.addView(webView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        cover = makeCover();
        root.addView(cover, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        load();
    }

    private View makeCover() {
        float dp = getResources().getDisplayMetrics().density;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setClickable(true);
        box.setBackgroundColor(getResources().getColor(R.color.sky, getTheme()));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo);
        box.addView(logo, new LinearLayout.LayoutParams((int) (180 * dp), (int) (180 * dp)));

        tip = new TextView(this);
        tip.setTextSize(22);
        tip.setTextColor(Color.rgb(23, 22, 29));
        tip.setGravity(Gravity.CENTER);
        tip.setPadding(0, (int) (18 * dp), 0, (int) (12 * dp));
        box.addView(tip);

        retry = new Button(this);
        retry.setText("再试一次");
        retry.setTextSize(20);
        retry.setOnClickListener(v -> load());
        box.addView(retry, new LinearLayout.LayoutParams((int) (180 * dp), (int) (60 * dp)));
        return box;
    }

    private void load() {
        failed = false;
        cover.setVisibility(View.VISIBLE);
        tip.setText("车车正在赶来…");
        retry.setVisibility(View.INVISIBLE);
        handler.removeCallbacks(slow);
        handler.postDelayed(slow, SLOW_MS);
        webView.loadUrl(GAME_URL);
    }

    private void fail() {
        failed = true;
        handler.removeCallbacks(slow);
        showRetry("连不上网，请大人检查一下 Wi-Fi");
    }

    private void showRetry(String text) {
        cover.setVisibility(View.VISIBLE);
        tip.setText(text);
        retry.setVisibility(View.VISIBLE);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUI();
    }

    private void hideSystemUI() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN);
    }

    @Override
    protected void onPause() {
        // 息屏或切到后台：让网页把背景音乐、配音和音效都停下来，再暂停 WebView
        if (webView != null) {
            webView.evaluateJavascript("window.__appPause && window.__appPause()", null);
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.evaluateJavascript("window.__appResume && window.__appResume()", null);
        }
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        webView.destroy();
        super.onDestroy();
    }
}
