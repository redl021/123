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

public class DmbWidgetMini extends AppWidgetProvider {
  @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
    for (int id : ids) m.updateAppWidget(id, build(c));
  }

  static void updateAll(Context c) {
    AppWidgetManager m = AppWidgetManager.getInstance(c);
    int[] ids = m.getAppWidgetIds(new ComponentName(c, DmbWidgetMini.class));
    for (int id : ids) m.updateAppWidget(id, build(c));
  }

  static RemoteViews build(Context c) {
    RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_mini);
    SharedPreferences p = c.getSharedPreferences("dmb", Context.MODE_PRIVATE);
    DmbWidget.applyTheme(v, p.getString("t", "army"), false);
    String d = p.getString("d", null);
    if (d == null) {
      v.setTextViewText(R.id.days, "ДМБ");
      v.setTextViewText(R.id.label, "—");
    } else {
      try {
        String[] parts = d.split("-");
        Calendar s = Calendar.getInstance();
        s.clear();
        s.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]), 0, 0, 0);
        Calendar e = (Calendar) s.clone();
        e.add(Calendar.MONTH, p.getInt("m", 12));
        long left = Math.max(0, e.getTimeInMillis() - System.currentTimeMillis());
        long days = left / 86400000L;
        if (left == 0) {
          v.setTextViewText(R.id.days, "0");
          v.setTextViewText(R.id.label, "ДМБ!");
        } else {
          v.setTextViewText(R.id.days, String.valueOf(days));
          v.setTextViewText(R.id.label, DmbWidget.plural(days));
        }
      } catch (Exception ex) {
        v.setTextViewText(R.id.days, "ДМБ");
      }
    }
    Intent i = new Intent(c, MainActivity.class);
    v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 2, i, PendingIntent.FLAG_IMMUTABLE));
    return v;
  }
}
