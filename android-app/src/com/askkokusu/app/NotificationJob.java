package com.askkokusu.app;
import android.app.job.*;
import java.util.concurrent.*;
public final class NotificationJob extends JobService{
 private final ExecutorService executor=Executors.newSingleThreadExecutor();private Future<?> current;
 @Override public boolean onStartJob(final JobParameters job){current=executor.submit(new Runnable(){public void run(){boolean ok=DeviceNotifications.poll(NotificationJob.this);jobFinished(job,!ok);}});return true;}
 @Override public boolean onStopJob(JobParameters job){if(current!=null)current.cancel(true);return true;}
 @Override public void onDestroy(){executor.shutdownNow();super.onDestroy();}
}
