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
import java.util.Calendar;

public class DmbWidget extends AppWidgetProvider {
  static final String[] RANKS = {"Запах", "Дух", "Слон", "Черпак", "Дед", "Дембель"};
  static final double[] T = {0, .05, .25, .5, .75, 1};

  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    for (int id : ids) m.updateAppWidget(id, build(c));
  }

  static void updateAll(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    int[] ids = m.getAppWidgetIds(new ComponentName(c, DmbWidget.class));
    for (int id : ids) m.updateAppWidget(id, build(c));
  }

  static String plural(long n) {
    long a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return "дней";
    if (b > 1 && b < 5) return "дня";
    if (b == 1) return "день";
    return "дней";
  }

  static void applyTheme(RemoteViews v, String theme, boolean hasRank) {
    int bg = R.drawable.widget_bg_army;
    int accent = Color.parseColor("#C8FF3E");
    int text = Color.parseColor("#ECE7D2");
    int muted = Color.parseColor("#A3A58F");
    if ("neon".equals(theme)) {
      bg = R.drawable.widget_bg_neon; accent = Color.parseColor("#00F5D4"); text = Color.parseColor("#F4F2FF"); muted = Color.parseColor("#9B95C9");
    } else if ("light".equals(theme)) {
      bg = R.drawable.widget_bg_light; accent = Color.parseColor("#4A6B1D"); text = Color.parseColor("#1A1D14"); muted = Color.parseColor("#616654");
    } else if ("tactical".equals(theme)) {
      bg = R.drawable.widget_bg_tactical; accent = Color.parseColor("#E0B05C"); text = Color.parseColor("#EFECE6"); muted = Color.parseColor("#A69F91");
    } else if ("matrix".equals(theme)) {
      bg = R.drawable.widget_bg_matrix; accent = Color.parseColor("#00FF66"); text = Color.parseColor("#D4FFE0"); muted = Color.parseColor("#4FB36E");
    } else if ("pixel".equals(theme)) {
      bg = R.drawable.widget_bg_pixel; accent = Color.parseColor("#FFCC00"); text = Color.parseColor("#FFFFFF"); muted = Color.parseColor("#A8A4CE");
    } else if ("winter".equals(theme)) {
      accent = Color.parseColor("#7DD3FC"); text = Color.parseColor("#EEF6FF");
    } else if ("spring".equals(theme)) {
      accent = Color.parseColor("#6EE7B7"); text = Color.parseColor("#F0FDF4");
    } else if ("summer".equals(theme)) {
      accent = Color.parseColor("#FACC15"); text = Color.parseColor("#FFFBEB");
    } else if ("autumn".equals(theme)) {
      accent = Color.parseColor("#FB923C"); text = Color.parseColor("#FFF5F0");
    } else if ("gold".equals(theme)) {
      accent = Color.parseColor("#FFD700"); text = Color.parseColor("#FFF8DC");
    }
    v.setInt(R.id.root, "setBackgroundResource", bg);
    v.setTextColor(R.id.days, accent);
    v.setTextColor(R.id.label, text);
    if (hasRank) v.setTextColor(R.id.rank, muted);
  }

  static RemoteViews build(Context c) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
    SharedPreferences p = c.getSharedPreferences("dmb", Context.MODE_PRIVATE);
    applyTheme(v, p.getString("t", "army"), true);
    String d = p.getString("d", null);
    if (d == null) {
      v.setTextViewText(R.id.days, "ДМБ");
      v.setTextViewText(R.id.label, "открой и настрой");
      v.setTextViewText(R.id.rank, "");
    } else {
      try {
        String[] parts = d.split("-");
        Calendar s = Calendar.getInstance(); s.clear();
        s.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]), 0, 0, 0);
        Calendar e = (Calendar) s.clone(); e.add(Calendar.MONTH, p.getInt("m", 12));
        long now = System.currentTimeMillis();
        long start = s.getTimeInMillis(), end = e.getTimeInMillis();
        long left = Math.max(0, end - now);
        long days = left / 86400000L;
        double prog = end > start ? Math.max(0, Math.min(1, (now - start) / (double) (end - start))) : 0;
        int ri = 0; for (int i = 0; i < T.length; i++) if (prog >= T[i]) ri = i;
        if (now < start) ri = 0;
        if (left == 0) {
          v.setTextViewText(R.id.days, "ДМБ!"); v.setTextViewText(R.id.label, "chill guy, домой");
        } else {
          v.setTextViewText(R.id.days, String.valueOf(days)); v.setTextViewText(R.id.label, plural(days) + " до ДМБ");
        }
        v.setProgressBar(R.id.progress, 1000, (int) Math.round(prog * 1000), false);
        v.setTextViewText(R.id.rank, RANKS[ri] + " · " + String.format(java.util.Locale.US, "%.1f%%", prog * 100));
      } catch (Exception ex) { v.setTextViewText(R.id.days, "ДМБ"); }
    }
    Intent i = new Intent(c, MainActivity.class);
    v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE));
    return v;
  }
}
