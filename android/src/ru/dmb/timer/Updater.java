package ru.dmb.timer;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.widget.Toast;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONArray;
import org.json.JSONObject;

/** Проверка обновлений через GitHub Releases (последний релиз с .apk во вложениях). */
public class Updater {
  private static final long AUTO_INTERVAL = 6L * 3600 * 1000;
  private final Activity act;
  private long downloadId = -1;
  private BroadcastReceiver receiver;

  public Updater(Activity a) { act = a; }

  public static String currentVersion(Context c) {
    try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; }
    catch (Exception e) { return "0"; }
  }

  /** @param manual true — показать результат даже если обновлений нет */
  public void check(final boolean manual) {
    final String repo = act.getString(R.string.update_repo);
    if (repo.startsWith("OWNER")) { if (manual) toast("Репозиторий обновлений не настроен"); return; }
    final SharedPreferences p = act.getSharedPreferences("upd", Context.MODE_PRIVATE);
    if (!manual && System.currentTimeMillis() - p.getLong("last", 0) < AUTO_INTERVAL) return;
    if (manual) toast("Проверяю обновления…");
    new Thread(() -> {
      try {
        HttpURLConnection c = (HttpURLConnection) new URL("https://api.github.com/repos/" + repo + "/releases/latest").openConnection();
        c.setRequestProperty("Accept", "application/vnd.github+json");
        c.setRequestProperty("User-Agent", "dmb-timer");
        c.setConnectTimeout(10000); c.setReadTimeout(15000);
        int code = c.getResponseCode();
        if (code == 404) {
          p.edit().putLong("last", System.currentTimeMillis()).apply();
          if (manual) act.runOnUiThread(() -> toast("У вас последняя версия (" + currentVersion(act) + ")"));
          return;
        }
        if (code != 200) throw new Exception("HTTP " + code);
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
          String l; while ((l = r.readLine()) != null) sb.append(l).append('\n');
        }
        JSONObject j = new JSONObject(sb.toString());
        p.edit().putLong("last", System.currentTimeMillis()).apply();
        final String tag = j.optString("tag_name", "");
        final String notes = j.optString("body", "").trim();
        String apk = null;
        JSONArray assets = j.optJSONArray("assets");
        if (assets != null) for (int i = 0; i < assets.length(); i++) {
          JSONObject a = assets.getJSONObject(i);
          if (a.optString("name").toLowerCase().endsWith(".apk")) { apk = a.optString("browser_download_url"); break; }
        }
        final String url = apk != null ? apk : j.optString("html_url");
        final String cur = currentVersion(act);
        if (compare(tag, cur) > 0) {
          act.runOnUiThread(() -> offer(tag, notes, url, url.endsWith(".apk")));
        } else if (manual) {
          act.runOnUiThread(() -> toast("У вас последняя версия (" + cur + ")"));
        }
      } catch (Exception e) {
        if (manual) act.runOnUiThread(() -> toast("Не удалось проверить обновления. Нет интернета?"));
      }
    }).start();
  }

  static int compare(String a, String b) {
    String[] x = a.replaceAll("^[vV]", "").split("[^0-9]+"), y = b.replaceAll("^[vV]", "").split("[^0-9]+");
    for (int i = 0; i < Math.max(x.length, y.length); i++) {
      int p = i < x.length && !x[i].isEmpty() ? Integer.parseInt(x[i]) : 0;
      int q = i < y.length && !y[i].isEmpty() ? Integer.parseInt(y[i]) : 0;
      if (p != q) return p > q ? 1 : -1;
    }
    return 0;
  }

  private void offer(String tag, String notes, final String url, final boolean isApk) {
    if (act.isFinishing()) return;
    String msg = "Доступна версия " + tag.replaceAll("^[vV]", "") + " (у вас " + currentVersion(act) + ")."
        + (notes.isEmpty() ? "" : "\n\n" + (notes.length() > 600 ? notes.substring(0, 600) + "…" : notes));
    new AlertDialog.Builder(act, android.R.style.Theme_DeviceDefault_Dialog_Alert)
        .setTitle("Вышло обновление")
        .setMessage(msg)
        .setPositiveButton(isApk ? "Скачать и установить" : "Открыть", (d, w) -> { if (isApk) download(url, tag); else openUrl(url); })
        .setNegativeButton("Позже", null)
        .show();
  }

  private void download(String url, String tag) {
    try {
      DownloadManager dm = (DownloadManager) act.getSystemService(Context.DOWNLOAD_SERVICE);
      DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url))
          .setTitle("ДМБ-таймер " + tag)
          .setDescription("Загрузка обновления")
          .setMimeType("application/vnd.android.package-archive")
          .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
          .setDestinationInExternalFilesDir(act, Environment.DIRECTORY_DOWNLOADS, "dmb-timer-" + tag + ".apk");
      downloadId = dm.enqueue(r);
      toast("Загружаю обновление…");
      if (receiver == null) {
        receiver = new BroadcastReceiver() {
          @Override public void onReceive(Context c, Intent i) {
            if (i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -2) == downloadId) install(dm, url);
          }
        };
        IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) act.registerReceiver(receiver, f, Context.RECEIVER_EXPORTED);
        else act.registerReceiver(receiver, f);
      }
    } catch (Exception e) { openUrl(url); }
  }

  private void install(DownloadManager dm, String url) {
    Uri uri = dm.getUriForDownloadedFile(downloadId);
    if (uri == null) { toast("Загрузка не удалась"); openUrl(url); return; }
    if (!act.getPackageManager().canRequestPackageInstalls()) {
      toast("Разрешите установку обновлений для ДМБ-таймера и нажмите «Проверить обновления» ещё раз");
      try { act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()))); }
      catch (Exception e) { openUrl(url); }
      return;
    }
    Intent i = new Intent(Intent.ACTION_VIEW);
    i.setDataAndType(uri, "application/vnd.android.package-archive");
    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
    try { act.startActivity(i); } catch (Exception e) { openUrl(url); }
  }

  private void openUrl(String url) {
    try { act.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) {}
  }

  private void toast(String t) { Toast.makeText(act, t, Toast.LENGTH_LONG).show(); }

  public void release() {
    if (receiver != null) { try { act.unregisterReceiver(receiver); } catch (Exception ignored) {} receiver = null; }
  }
}
