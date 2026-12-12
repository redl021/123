package ru.dmb.timer;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import java.util.Calendar;

public class NotifyReceiver extends BroadcastReceiver {
  private static final String CH_ID = "dmb_daily";

  @Override public void onReceive(Context c, Intent intent) {
    if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
      SharedPreferences p = c.getSharedPreferences("dmb", Context.MODE_PRIVATE);
      if (p.getBoolean("notif", false)) schedule(c, p.getInt("notif_h", 8));
      return;
    }
    sendDaily(c);
  }

  static void schedule(Context c, int hour) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    Intent i = new Intent(c, NotifyReceiver.class);
    PendingIntent pi = PendingIntent.getBroadcast(c, 10, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Calendar cal = Calendar.getInstance();
    cal.set(Calendar.HOUR_OF_DAY, hour);
    cal.set(Calendar.MINUTE, 0);
    cal.set(Calendar.SECOND, 0);
    if (cal.getTimeInMillis() <= System.currentTimeMillis()) cal.add(Calendar.DAY_OF_YEAR, 1);
    am.setInexactRepeating(AlarmManager.RTC_WAKEUP, cal.getTimeInMillis(), AlarmManager.INTERVAL_DAY, pi);
  }

  static void cancel(Context c) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    Intent i = new Intent(c, NotifyReceiver.class);
    PendingIntent pi = PendingIntent.getBroadcast(c, 10, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    am.cancel(pi);
  }

  static void sendDaily(Context c) {
    SharedPreferences p = c.getSharedPreferences("dmb", Context.MODE_PRIVATE);
    if (!p.getBoolean("notif", false)) return;
    String d = p.getString("d", null);
    if (d == null) return;

    try {
      String[] parts = d.split("-");
      Calendar s = Calendar.getInstance();
      s.clear();
      s.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]), 0, 0, 0);
      Calendar e = (Calendar) s.clone();
      e.add(Calendar.MONTH, p.getInt("m", 12));
      long now = System.currentTimeMillis();
      long left = Math.max(0, e.getTimeInMillis() - now);
      long days = left / 86400000L;
      double prog = (e.getTimeInMillis() > s.getTimeInMillis())
          ? Math.max(0, Math.min(1, (now - s.getTimeInMillis()) / (double) (e.getTimeInMillis() - s.getTimeInMillis()))) : 0;
      int ri = 0;
      for (int i = 0; i < DmbWidget.T.length; i++) if (prog >= DmbWidget.T[i]) ri = i;
      if (now < s.getTimeInMillis()) ri = 0;

      String title;
      String body;
      if (days == 0) {
        title = "ДМБ наступил!";
        body = "Поздравляем, ты свободен! Забери финальную ауру.";
      } else if (days == 100) {
        title = "Ровно 100 дней до ДМБ!";
        body = "Сотня разменяна. Статус: " + DmbWidget.RANKS[ri];
      } else if (days == 30) {
        title = "Остался 1 месяц (30 дней)!";
        body = "Пора готовить дембельку. Прогресс: " + String.format(java.util.Locale.US, "%.1f%%", prog * 100);
      } else {
        title = "До ДМБ: " + days + " " + DmbWidget.plural(days);
        body = "Статус: " + DmbWidget.RANKS[ri] + " · Пройдено " + String.format(java.util.Locale.US, "%.1f%%", prog * 100);
      }

      NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
      if (nm == null) return;
      if (Build.VERSION.SDK_INT >= 26) {
        NotificationChannel ch = new NotificationChannel(CH_ID, "Утренний отчёт ДМБ", NotificationManager.IMPORTANCE_DEFAULT);
        nm.createNotificationChannel(ch);
      }
      Intent open = new Intent(c, MainActivity.class);
      PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE);
      Notification.Builder b = Build.VERSION.SDK_INT >= 26
          ? new Notification.Builder(c, CH_ID)
          : new Notification.Builder(c);
      b.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
          .setContentTitle(title)
          .setContentText(body)
          .setContentIntent(pi)
          .setAutoCancel(true);
      nm.notify(1001, b.build());
    } catch (Exception ignored) {}
  }
}
