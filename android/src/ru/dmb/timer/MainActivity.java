package ru.dmb.timer;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
  private WebView web;
  private Updater updater;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    web.setBackgroundColor(Color.parseColor("#171A14"));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(true);
    s.setTextZoom(100);
    web.setVerticalScrollBarEnabled(false);
    web.addJavascriptInterface(new Bridge(), "Android");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("file".equals(u.getScheme())) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {}
        return true;
      }
    });
    setContentView(web);
    if (b != null) web.restoreState(b); else web.loadUrl("file:///android_asset/index.html");
    updater = new Updater(this);
    updater.check(false);
  }

  @Override protected void onDestroy() { if (updater != null) updater.release(); super.onDestroy(); }

  @Override protected void onSaveInstanceState(Bundle o) { super.onSaveInstanceState(o); web.saveState(o); }

  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

  class Bridge {
    @JavascriptInterface public void share(String text) {
      Intent i = new Intent(Intent.ACTION_SEND);
      i.setType("text/plain");
      i.putExtra(Intent.EXTRA_TEXT, text);
      startActivity(Intent.createChooser(i, "Поделиться"));
    }
    @JavascriptInterface public void checkUpdates() { runOnUiThread(() -> updater.check(true)); }
    @JavascriptInterface public String version() { return Updater.currentVersion(MainActivity.this); }
    @JavascriptInterface public void saveSettings(String date, int months, String name) {
      saveSettings(date, months, name, "army");
    }
    @JavascriptInterface public void saveSettings(String date, int months, String name, String theme) {
      SharedPreferences p = getSharedPreferences("dmb", MODE_PRIVATE);
      p.edit().putString("d", date).putInt("m", months).putString("n", name).putString("t", theme != null ? theme : "army").apply();
      DmbWidget.updateAll(MainActivity.this);
      DmbWidgetWide.updateAll(MainActivity.this);
    }
  }
}
