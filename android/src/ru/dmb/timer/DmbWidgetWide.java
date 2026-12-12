package ru.dmb.timer;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;

public class DmbWidgetWide extends AppWidgetProvider {
  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    for (int id : ids) m.updateAppWidget(id, build(c));
  }

  static void updateAll(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    int[] ids = m.getAppWidgetIds(new ComponentName(c, DmbWidgetWide.class));
    for (int id : ids) m.updateAppWidget(id, build(c));
  }

  static RemoteViews build(Context c) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_wide);
    SharedPreferences p = c.getSharedPreferences("dmb", Context.MODE_PRIVATE);
    String theme = p.getString("t", "army");
    DmbWidget.applyTheme(v, theme, true);
    int titleColor = "light".equals(theme) ? Color.parseColor("#1A1D14")
        : "neon".equals(theme) ? Color.parseColor("#F4F2FF")
        : "tactical".equals(theme) ? Color.parseColor("#EFECE6")
        : "matrix".equals(theme) ? Color.parseColor("#D4FFE0")
        : "pixel".equals(theme) ? Color.parseColor("#FFFFFF")
        : Color.parseColor("#ECE7D2");
    v.setTextColor(R.id.title, titleColor);

    String d = p.getString("d", null);
    String name = p.getString("n", "");
    if (d == null) {
      v.setTextViewText(R.id.days, "ДМБ");
      v.setTextViewText(R.id.label, "настрой");
      v.setTextViewText(R.id.title, "ДМБ-таймер");
      v.setTextViewText(R.id.rank, "Открой приложение и укажи дату");
    } else {
      try {
        String[] parts = d.split("-");
        Calendar s = Calendar.getInstance();
        s.clear();
        s.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]), 0, 0, 0);
        Calendar e = (Calendar) s.clone();
        e.add(Calendar.MONTH, p.getInt("m", 12));
        long now = System.currentTimeMillis();
        long start = s.getTimeInMillis(), end = e.getTimeInMillis();
        long left = Math.max(0, end - now);
        long days = left / 86400000L;
        double prog = end > start ? Math.max(0, Math.min(1, (now - start) / (double) (end - start))) : 0;
        int ri = 0;
        for (int i = 0; i < DmbWidget.T.length; i++) if (prog >= DmbWidget.T[i]) ri = i;
        if (now < start) ri = 0;

        String endStr = new SimpleDateFormat("dd.MM.yyyy", new Locale("ru")).format(e.getTime());
        String who = (name != null && !name.isEmpty()) ? name : "Боец";
        v.setTextViewText(R.id.title, who + " · ДМБ " + endStr);
        if (left == 0) {
          v.setTextViewText(R.id.days, "ДМБ!");
          v.setTextViewText(R.id.label, "домой");
        } else {
          v.setTextViewText(R.id.days, String.valueOf(days));
          v.setTextViewText(R.id.label, DmbWidget.plural(days) + " до ДМБ");
        }
        v.setProgressBar(R.id.progress, 1000, (int) Math.round(prog * 1000), false);
        v.setTextViewText(R.id.rank, DmbWidget.RANKS[ri] + " · " + String.format(Locale.US, "%.2f%%", prog * 100));
      } catch (Exception ex) {
        v.setTextViewText(R.id.days, "ДМБ");
      }
    }
    Intent i = new Intent(c, MainActivity.class);
    v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 1, i, PendingIntent.FLAG_IMMUTABLE));
    return v;
  }
}
