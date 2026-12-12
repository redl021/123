package ru.dmb.timer;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.util.Calendar;

public class DmbWidgetMeme extends AppWidgetProvider {
  static final String[] DAILY_MEMES = {
    "Я просто chill guy. Наряд по кухне. Мне норм.",
    "Аура +1000: подшил подворотничок с первого раза.",
    "Сигма не ждёт дембель — дембель ждёт сигму.",
    "Кантик 90 градусов — геометрия казармы.",
    "Ждун — официальный тотем каждого, кто считает дни.",
    "Увал на 4 часа: свобода пахнет шаурмой.",
    "Берцы-растоптаны: теперь сидят как тапочки.",
    "Дембель неизбежен, как рассвет!"
  };

  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    for (int id : ids) m.updateAppWidget(id, build(c));
  }

  static void updateAll(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    int[] ids = m.getAppWidgetIds(new ComponentName(c, DmbWidgetMeme.class));
    for (int id : ids) m.updateAppWidget(id, build(c));
  }

  static RemoteViews build(Context c) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_meme);
    SharedPreferences p = c.getSharedPreferences("dmb", Context.MODE_PRIVATE);
    DmbWidget.applyTheme(v, p.getString("t", "army"), true);
    int dayIdx = (int) ((System.currentTimeMillis() / 86400000L) % DAILY_MEMES.length);
    v.setTextViewText(R.id.meme_txt, DAILY_MEMES[dayIdx]);

    String d = p.getString("d", null);
    if (d == null) {
      v.setTextViewText(R.id.days, "ДМБ");
      v.setTextViewText(R.id.label, "открой и настрой");
    } else {
      try {
        String[] parts = d.split("-");
        Calendar s = Calendar.getInstance(); s.clear();
        s.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]), 0, 0, 0);
        Calendar e = (Calendar) s.clone(); e.add(Calendar.MONTH, p.getInt("m", 12));
        long now = System.currentTimeMillis();
        long left = Math.max(0, e.getTimeInMillis() - now);
        long days = left / 86400000L;
        double prog = e.getTimeInMillis() > s.getTimeInMillis()
            ? Math.max(0, Math.min(1, (now - s.getTimeInMillis()) / (double) (e.getTimeInMillis() - s.getTimeInMillis()))) : 0;
        int ri = 0; for (int i = 0; i < DmbWidget.T.length; i++) if (prog >= DmbWidget.T[i]) ri = i;
        v.setTextViewText(R.id.days, left == 0 ? "0" : String.valueOf(days));
        v.setTextViewText(R.id.label, left == 0 ? "ДМБ!" : DmbWidget.plural(days) + " до ДМБ");
        v.setProgressBar(R.id.progress, 1000, (int) Math.round(prog * 1000), false);
        v.setTextViewText(R.id.rank, DmbWidget.RANKS[ri] + " · " + String.format(java.util.Locale.US, "%.1f%%", prog * 100));
      } catch (Exception ignored) {}
    }
    Intent ref = new Intent(c, DmbWidgetMeme.class);
    ref.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
    v.setOnClickPendingIntent(R.id.refresh, PendingIntent.getBroadcast(c, 3, ref, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
    Intent open = new Intent(c, MainActivity.class);
    v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 4, open, PendingIntent.FLAG_IMMUTABLE));
    return v;
  }
}
