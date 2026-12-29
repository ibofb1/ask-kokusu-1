package com.askkokusu.app;
import android.Manifest;
import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import org.json.*;
import com.google.firebase.messaging.FirebaseMessaging;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

final class DeviceNotifications {
 static final String CHANNEL="ask_kokusu_partner";
 private static final int JOB=8101;
 private static final String ENDPOINT="https://fofpmzbkgpuwaeuwadqq.supabase.co/functions/v1/android-notifications";
 private static final ExecutorService worker=Executors.newSingleThreadExecutor();
 private static final AtomicBoolean polling=new AtomicBoolean();
 private static SharedPreferences prefs(Context c){return c.getSharedPreferences("private_device_notifications",Context.MODE_PRIVATE);}
 static void channel(Context c){if(Build.VERSION.SDK_INT>=26){NotificationChannel ch=new NotificationChannel(CHANNEL,"Aşk Kokusu",NotificationManager.IMPORTANCE_HIGH);ch.setDescription("Özlem ve ortak etkinlik bildirimleri");c.getSystemService(NotificationManager.class).createNotificationChannel(ch);}}
 static boolean allowed(Context c){
  if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return false;
  NotificationManager m=c.getSystemService(NotificationManager.class);
  if(!m.areNotificationsEnabled())return false;
  return Build.VERSION.SDK_INT<26||m.getNotificationChannel(CHANNEL)==null||m.getNotificationChannel(CHANNEL).getImportance()!=NotificationManager.IMPORTANCE_NONE;
 }
 static boolean enabled(Context c){return prefs(c).contains("token");}
 static synchronized void register(Context c,String token,String cursor){
  SharedPreferences p=prefs(c);String old=p.getString("token",null);
  p.edit().putString("token",token).putString("cursor",cursor==null?"":cursor).putString("cursorId","").remove("fcmReady").commit();
  if(old!=null&&!old.equals(token))revokeAsync(old);
  ensureBackgroundJob(c);pollAsync(c);refreshFcm(c,null);
 }
 static void ensureBackgroundJob(Context c){
  if(!enabled(c)||!allowed(c))return;
  JobScheduler jobs=c.getSystemService(JobScheduler.class);
  if(jobs.getPendingJob(JOB)!=null)return;
  JobInfo job=new JobInfo.Builder(JOB,new ComponentName(c,NotificationJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(15*60*1000L).build();
  jobs.schedule(job);
 }
 static synchronized void unregister(Context c){
  String old=prefs(c).getString("token",null);prefs(c).edit().clear().commit();c.getSystemService(JobScheduler.class).cancel(JOB);NotificationManager nm=c.getSystemService(NotificationManager.class);
  // Do not dismiss the user's visible location-sharing status notification.
  for(android.service.notification.StatusBarNotification n:nm.getActiveNotifications())if(n.getTag()!=null)nm.cancel(n.getTag(),n.getId());if(old!=null)revokeAsync(old);
  try{FirebaseMessaging.getInstance().setAutoInitEnabled(false);FirebaseMessaging.getInstance().deleteToken();}catch(Exception ignored){}
 }
 interface FcmResult {void complete(boolean ready);}
 static void refreshFcm(Context c,FcmResult callback){
  final Context app=c.getApplicationContext();
  final String token=prefs(app).getString("token",null);
  if(token==null||!allowed(app)){if(callback!=null)callback.complete(false);return;}
  worker.execute(()->{
   try{
    if(!token.equals(prefs(app).getString("token",null))||!allowed(app)){if(callback!=null)callback.complete(false);return;}
    // FirebaseOptions uses only public Android configuration, not the server credential.
    if(!AskKokusuApplication.initialize(app,null)){
     JSONObject config=request("fcm_config",token,"","");
     if(config==null||!config.optBoolean("fcm_ready")||!AskKokusuApplication.initialize(app,config.optString("api_key",null))){
      if(callback!=null)callback.complete(false);return;
     }
    }
    FirebaseMessaging messaging=FirebaseMessaging.getInstance();messaging.setAutoInitEnabled(true);
    messaging.getToken().addOnCompleteListener(task->{
     if(!task.isSuccessful()||task.getResult()==null){if(callback!=null)callback.complete(false);return;}
     final String fcm=task.getResult();worker.execute(()->bindFcm(app,token,fcm,callback));
    });
   }catch(Exception e){if(callback!=null)callback.complete(false);}
  });
 }
 static void tokenRefreshed(Context c,String fcm){
  final Context app=c.getApplicationContext();String token=prefs(app).getString("token",null);
  if(token!=null&&allowed(app))worker.execute(()->bindFcm(app,token,fcm,null));
 }
 private static void bindFcm(Context c,String token,String fcm,FcmResult callback){
  boolean ready=false;
  try{
   if(token.equals(prefs(c).getString("token",null))&&allowed(c)){
    JSONObject result=request("bind_fcm",token,"","",fcm);
    ready=result!=null&&result.optBoolean("fcm_ready")&&token.equals(prefs(c).getString("token",null));
    if(!token.equals(prefs(c).getString("token",null)))revokeAsync(token);
   }
  }catch(Exception ignored){}
  if(token.equals(prefs(c).getString("token",null)))prefs(c).edit().putBoolean("fcmReady",ready).apply();
  if(callback!=null)callback.complete(ready);
 }
 private static void revokeAsync(final String token){worker.execute(new Runnable(){public void run(){try{request("revoke",token,"","");}catch(Exception ignored){}}});}
 static void pollAsync(Context c){final Context ctx=c.getApplicationContext();worker.execute(new Runnable(){public void run(){poll(ctx);}});}
 static boolean poll(Context c){if(!polling.compareAndSet(false,true))return true;try{return pollOnce(c);}finally{polling.set(false);}}
 private static boolean pollOnce(Context c){
  if(!allowed(c))return true;
  SharedPreferences p=prefs(c);String token=p.getString("token",null);if(token==null)return true;
  try{
   JSONObject result=request("poll",token,p.getString("cursor",""),p.getString("cursorId",""));
   if(result==null){synchronized(DeviceNotifications.class){if(token.equals(p.getString("token",null)))unregister(c);}return true;}
   JSONArray rows=result.optJSONArray("notifications");if(rows==null)return false;
   for(int i=0;i<rows.length();i++){
    JSONObject n=rows.getJSONObject(i);String id=n.getString("id"),at=n.getString("created_at");
    synchronized(DeviceNotifications.class){if(!token.equals(p.getString("token",null))||!allowed(c))return true;show(c,id,n.optString("title","Aşk Kokusu"),n.optString("body","Yeni bildirimin var 💜"));p.edit().putString("cursor",at).putString("cursorId",id).commit();}
   }return true;
  }catch(Exception e){return false;}
 }
 private static JSONObject request(String a,String token,String cursor,String id)throws Exception{return request(a,token,cursor,id,null);}
 private static JSONObject request(String a,String token,String cursor,String id,String fcm)throws Exception{
  HttpsURLConnection con=(HttpsURLConnection)new URL(ENDPOINT).openConnection();
  try{
   con.setConnectTimeout(10000);con.setReadTimeout(10000);con.setRequestMethod("POST");con.setInstanceFollowRedirects(false);con.setDoOutput(true);con.setRequestProperty("Content-Type","application/json");
   JSONObject body=new JSONObject();body.put("action",a);body.put("token",token);body.put("cursor",cursor);body.put("cursor_id",id);if(fcm!=null)body.put("fcm_token",fcm);
   try(OutputStream stream=con.getOutputStream()){stream.write(body.toString().getBytes(StandardCharsets.UTF_8));}
   int status=con.getResponseCode();if(status==401||status==403||status==410)return null;if(status!=200)throw new IOException("Notification check failed");
   try(InputStream in=con.getInputStream();ByteArrayOutputStream bytes=new ByteArrayOutputStream()){byte[] buf=new byte[2048];int n;while((n=in.read(buf))>0){bytes.write(buf,0,n);if(bytes.size()>256000)throw new IOException("Response too large");}return new JSONObject(new String(bytes.toByteArray(),StandardCharsets.UTF_8));}
  }finally{con.disconnect();}
 }
 private static void show(Context c,String id,String title,String body){
  channel(c);Intent i=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  PendingIntent tap=PendingIntent.getActivity(c,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,CHANNEL):new Notification.Builder(c);
  b.setSmallIcon(R.drawable.ic_notification).setContentTitle(title).setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true).setContentIntent(tap).setColor(0xff8350b9).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PRIVATE);
  if(Build.VERSION.SDK_INT<26)b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
  c.getSystemService(NotificationManager.class).notify(id,id.hashCode(),b.build());
 }
}
