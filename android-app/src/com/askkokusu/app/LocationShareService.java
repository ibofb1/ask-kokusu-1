package com.askkokusu.app;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.*;
import android.os.*;
import org.json.JSONObject;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

/** Explicit sharing only. Never starts at boot or silently resumes after a process kill. */
public final class LocationShareService extends Service implements LocationListener {
 static final String ACTION_START="com.askkokusu.app.LOCATION_START",ACTION_STOP="com.askkokusu.app.LOCATION_STOP";
 private static final String CHANNEL="ask_kokusu_live_location";
 private static final int NOTIFICATION=8112;
 private static final long MAX_SESSION=24*60*60*1000L;
 private static final String ENDPOINT="https://fofpmzbkgpuwaeuwadqq.supabase.co/functions/v1/android-location";
 private static volatile boolean running=false;
 private final Handler main=new Handler(Looper.getMainLooper());
 private final ExecutorService network=Executors.newSingleThreadExecutor();
 private LocationManager manager;
 private Location latest;
 private String token;
 private long started,lastPosted,lastPoll;
 private boolean posting=false,ending=false;
 static boolean isRunning(){return running;}
 static boolean canShare(Context c){
  boolean loc=c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED||c.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED;
  NotificationManager nm=c.getSystemService(NotificationManager.class);
  NotificationChannel ch=Build.VERSION.SDK_INT>=26?nm.getNotificationChannel(CHANNEL):null;
  return loc&&DeviceNotifications.allowed(c)&&(ch==null||ch.getImportance()!=NotificationManager.IMPORTANCE_NONE);
 }
 static void channel(Context c){
  if(Build.VERSION.SDK_INT>=26){
   NotificationChannel ch=new NotificationChannel(CHANNEL,"Canlı konum paylaşımı",NotificationManager.IMPORTANCE_LOW);
   ch.setDescription("Konum paylaşımının aktif olduğunu gösterir");ch.setShowBadge(false);
   c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
  }
 }
 static void start(Context c,String deviceToken){
  Intent i=new Intent(c,LocationShareService.class).setAction(ACTION_START).putExtra("token",deviceToken);
  if(Build.VERSION.SDK_INT>=26)c.startForegroundService(i);else c.startService(i);
 }
 static void stop(Context c){
  if(running)c.startService(new Intent(c,LocationShareService.class).setAction(ACTION_STOP));
 }
 @Override public IBinder onBind(Intent i){return null;}
 @Override public int onStartCommand(Intent intent,int flags,int startId){
  if(intent==null){stopSelf();return START_NOT_STICKY;}
  if(ACTION_STOP.equals(intent.getAction())){finish();return START_NOT_STICKY;}
  if(!ACTION_START.equals(intent.getAction())){stopSelf();return START_NOT_STICKY;}
  String next=intent.getStringExtra("token");
  if(next==null||!next.matches("[a-f0-9]{64}")){stopSelf();return START_NOT_STICKY;}
  if(running&&token!=null){if(token.equals(next))return START_NOT_STICKY;revoke(token);}
  token=next;ending=false;latest=null;started=SystemClock.elapsedRealtime();lastPosted=0;lastPoll=0;
  channel(this);
  try {
   Notification n=notification();
   if(Build.VERSION.SDK_INT>=29)startForeground(NOTIFICATION,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);else startForeground(NOTIFICATION,n);
   if(!canShare(this)){finish();return START_NOT_STICKY;}
   running=true;
   manager=getSystemService(LocationManager.class);
   manager.removeUpdates(this);
   boolean registered=false;
   if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED&&manager.isProviderEnabled(LocationManager.GPS_PROVIDER)){
    manager.requestLocationUpdates(LocationManager.GPS_PROVIDER,15000,0,this);registered=true;
   }
   if(manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)){
    manager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER,15000,0,this);registered=true;
   }
   if(!registered){finish();return START_NOT_STICKY;}
   main.removeCallbacks(tick);main.post(tick);
  }catch(Exception e){finish();}
  return START_NOT_STICKY;
 }
 private Notification notification(){
  PendingIntent open=PendingIntent.getActivity(this,8112,new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  PendingIntent stop=PendingIntent.getService(this,8113,new Intent(this,LocationShareService.class).setAction(ACTION_STOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CHANNEL):new Notification.Builder(this);
  b.setSmallIcon(R.drawable.ic_notification).setContentTitle("Konumun paylaşılıyor").setContentText("Yalnızca eşleştirdiğin kişi görebilir.").setOngoing(true).setContentIntent(open).setVisibility(Notification.VISIBILITY_PRIVATE).setOnlyAlertOnce(true).addAction(new Notification.Action.Builder(null,"Paylaşımı kapat",stop).build());
  if(Build.VERSION.SDK_INT<26)b.setPriority(Notification.PRIORITY_LOW);
  return b.build();
 }
 private final Runnable tick=new Runnable(){public void run(){
  if(ending||!running)return;
  if(!canShare(LocationShareService.this)||SystemClock.elapsedRealtime()-started>=MAX_SESSION){finish();return;}
  if(lastPoll==0||SystemClock.elapsedRealtime()-lastPoll>=15000){lastPoll=SystemClock.elapsedRealtime();DeviceNotifications.ensureBackgroundJob(LocationShareService.this);DeviceNotifications.pollAsync(LocationShareService.this);}
  Location p=latest;
  if(p!=null&&SystemClock.elapsedRealtimeNanos()-p.getElapsedRealtimeNanos()<=60000000000L&&!posting&&(lastPosted==0||SystemClock.elapsedRealtime()-lastPosted>=15000)){
   String session=token;posting=true;lastPosted=SystemClock.elapsedRealtime();
   network.execute(()->{int status=0;try{status=request("update",session,p);}catch(Exception ignored){}
    final int result=status;main.post(()->{posting=false;if(session.equals(token)&&(result==401||result==403||result==410))finish();});
   });
  }
  main.postDelayed(this,15000);
 }};
 @Override public void onLocationChanged(Location p){if(p!=null&&p.hasAccuracy()&&p.getAccuracy()>=0&&p.getAccuracy()<=10000000){latest=new Location(p);if(running&&!posting){main.removeCallbacks(tick);main.post(tick);}}}
 @Override public void onProviderEnabled(String provider){}
 @Override public void onProviderDisabled(String provider){try{if(manager!=null&&!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)&&!manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER))finish();}catch(Exception e){finish();}}
 @Override public void onStatusChanged(String provider,int status,Bundle extras){}
 private void revoke(String value){if(value!=null)try{network.execute(()->{try{request("stop",value,null);}catch(Exception ignored){}});}catch(RejectedExecutionException ignored){}}
 private void finish(){
  if(ending)return;ending=true;running=false;
  main.removeCallbacks(tick);try{if(manager!=null)manager.removeUpdates(this);}catch(Exception ignored){}
  String old=token;token=null;latest=null;revoke(old);
  stopForeground(true);stopSelf();
 }
 @Override public void onDestroy(){finish();network.shutdown();super.onDestroy();}
 private static int request(String action,String token,Location p)throws Exception{
  HttpsURLConnection con=(HttpsURLConnection)new URL(ENDPOINT).openConnection();
  try{
   con.setConnectTimeout(8000);con.setReadTimeout(8000);con.setRequestMethod("POST");con.setInstanceFollowRedirects(false);con.setDoOutput(true);con.setRequestProperty("Content-Type","application/json");
   JSONObject body=new JSONObject();body.put("action",action);body.put("token",token);
   if(p!=null){body.put("latitude",p.getLatitude());body.put("longitude",p.getLongitude());body.put("accuracy",p.getAccuracy());}
   try(OutputStream stream=con.getOutputStream()){stream.write(body.toString().getBytes(StandardCharsets.UTF_8));}
   return con.getResponseCode();
  }finally{con.disconnect();}
 }
}
