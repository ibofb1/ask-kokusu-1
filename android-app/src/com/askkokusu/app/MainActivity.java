package com.askkokusu.app;
import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.*;
import android.widget.Toast;
import org.json.JSONObject;

public final class MainActivity extends Activity {
 private static final String WEB="https://ask-kokusu-1.vercel.app/";
 private static final int SELECT_FILE=721, NOTIFY_PERMISSION=722, LOCATION_PERMISSION=723, NATIVE_LOCATION_PERMISSION=724;
 private WebView web;
 private ValueCallback<Uri[]> fileCallback;
 private String permissionRequest,nativeLocationRequest;
 private GeolocationPermissions.Callback locationCallback;
 private String locationOrigin;
 private final Handler timer=new Handler(Looper.getMainLooper());
 private final Runnable tick=new Runnable(){public void run(){DeviceNotifications.pollAsync(MainActivity.this);timer.postDelayed(this,15000);}};
 private static boolean trusted(Uri u){return u!=null&&"https".equals(u.getScheme())&&"ask-kokusu-1.vercel.app".equals(u.getHost())&&(u.getPort()==-1||u.getPort()==443);}
 private boolean trustedPage(){return web!=null&&web.getUrl()!=null&&trusted(Uri.parse(web.getUrl()));}
 @Override protected void onCreate(Bundle state){
  super.onCreate(state);
  getWindow().setStatusBarColor(Color.rgb(249,246,255));getWindow().setNavigationBarColor(Color.rgb(249,246,255));
  getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
  web=new WebView(this);web.setBackgroundColor(Color.rgb(249,246,255));setContentView(web);
  if(Build.VERSION.SDK_INT>=30)web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener(){public android.view.WindowInsets onApplyWindowInsets(View v,android.view.WindowInsets i){android.graphics.Insets b=i.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());v.setPadding(b.left,b.top,b.right,b.bottom);return i;}});
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setGeolocationEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setUserAgentString(s.getUserAgentString()+" AskKokusuAndroid/1.4");s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);if(Build.VERSION.SDK_INT>=26)s.setSafeBrowsingEnabled(true);
  WebView.setWebContentsDebuggingEnabled(false);
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();
    if("askkokosu-native".equals(u.getScheme())){if(r.isForMainFrame()&&trustedPage())bridge(u);return true;}
    if(trusted(u))return false;
    if(r.isForMainFrame()&&r.hasGesture()&&"https".equals(u.getScheme()))try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception e){Toast.makeText(MainActivity.this,"Bağlantı açılamadı.",Toast.LENGTH_SHORT).show();}
    return true;
   }
   @Override public boolean shouldOverrideUrlLoading(WebView v,String u){return !trusted(Uri.parse(u));}
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback callback){
    if(!trustedPage()||!trusted(Uri.parse(origin))){callback.invoke(origin,false,false);return;}
    if(locationAllowed()){callback.invoke(origin,true,false);return;}
    if(locationCallback!=null){callback.invoke(origin,false,false);return;}
    locationCallback=callback;locationOrigin=origin;
    requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},LOCATION_PERMISSION);
   }
   @Override public void onGeolocationPermissionsHidePrompt(){clearLocationPrompt(false);}

   @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams p){
    if(!trustedPage())return false;
    if(fileCallback!=null)fileCallback.onReceiveValue(null);fileCallback=cb;
    Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
    try{startActivityForResult(i,SELECT_FILE);return true;}catch(Exception e){fileCallback.onReceiveValue(null);fileCallback=null;return false;}
   }
  });
  DeviceNotifications.channel(this);if(state==null||web.restoreState(state)==null)web.loadUrl(WEB);
 }
 private void bridge(Uri u){
  String a=u.getHost(),id=u.getQueryParameter("id");if(id==null||!id.matches("[a-zA-Z0-9_-]{1,70}"))return;
  if("permission".equals(a)){
   if(DeviceNotifications.allowed(this)){reply(id,true,"");return;}
   if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){permissionRequest=id;requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},NOTIFY_PERMISSION);}
   else reply(id,false,"Telefon ayarlarından Aşk Kokusu bildirimlerine izin ver.");
  }else if("register".equals(a)){
   String token=u.getQueryParameter("token"),cursor=u.getQueryParameter("cursor");
   if(token==null||!token.matches("[a-f0-9]{64}")||!DeviceNotifications.allowed(this)){reply(id,false,"Bildirim izni veya cihaz anahtarı geçersiz.");return;}
   DeviceNotifications.register(this,token,cursor);reply(id,true,"");
  }else if("unregister".equals(a)){LocationShareService.stop(this);DeviceNotifications.unregister(this);reply(id,true,"");}
  else if("location-permission".equals(a)){
   LocationShareService.channel(this);
   if(locationAllowed()){reply(id,true,"");return;}
   nativeLocationRequest=id;
   requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},NATIVE_LOCATION_PERMISSION);
  }else if("location-start".equals(a)){
   String token=u.getQueryParameter("token");
   if(token==null||!token.matches("[a-f0-9]{64}")||!LocationShareService.canShare(this)){reply(id,false,"Konum ve görünür bildirim izni gerekli.");return;}
   try{LocationShareService.start(this,token);reply(id,true,"");}catch(Exception e){reply(id,false,"Arka plan konumu başlatılamadı. Uygulama açıkken tekrar dene.");}
  }else if("location-stop".equals(a)){LocationShareService.stop(this);reply(id,true,"");}
  else if("location-status".equals(a))reply(id,LocationShareService.isRunning(),"Konum paylaşımı kapalı.");
  else if("fcm-status".equals(a))DeviceNotifications.refreshFcm(this,ready->runOnUiThread(()->reply(id,ready,"Anlık bildirim henüz hazır değil.")));
  else if("status".equals(a))reply(id,DeviceNotifications.allowed(this)&&DeviceNotifications.enabled(this),"Bildirimler henüz açılmadı.");
 }
 private void reply(String id,boolean ok,String msg){
  if(!trustedPage())return;
  web.evaluateJavascript("window.dispatchEvent(new CustomEvent('askkokosu-native-result',{detail:{id:"+JSONObject.quote(id)+",ok:"+ok+",error:"+JSONObject.quote(msg)+"}}));",null);
 }
 private boolean locationAllowed(){return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED||checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED;}
 private void clearLocationPrompt(boolean allow){
  GeolocationPermissions.Callback callback=locationCallback;String origin=locationOrigin;locationCallback=null;locationOrigin=null;
  if(callback!=null)callback.invoke(origin,allow&&trustedPage()&&trusted(Uri.parse(origin)),false);
 }
 @Override public void onRequestPermissionsResult(int n,String[] p,int[] r){super.onRequestPermissionsResult(n,p,r);if(n==NOTIFY_PERMISSION&&permissionRequest!=null){String id=permissionRequest;permissionRequest=null;reply(id,DeviceNotifications.allowed(this),"Bildirim izni verilmedi.");}if(n==LOCATION_PERMISSION)clearLocationPrompt(locationAllowed());if(n==NATIVE_LOCATION_PERMISSION&&nativeLocationRequest!=null){String id=nativeLocationRequest;nativeLocationRequest=null;reply(id,locationAllowed(),"Konum izni verilmedi.");}}
 @Override protected void onActivityResult(int n,int r,Intent data){
  super.onActivityResult(n,r,data);if(n!=SELECT_FILE||fileCallback==null)return;
  Uri[] uris=null;if(r==RESULT_OK&&data!=null){if(data.getClipData()!=null){uris=new Uri[data.getClipData().getItemCount()];for(int i=0;i<uris.length;i++)uris[i]=data.getClipData().getItemAt(i).getUri();}else if(data.getData()!=null)uris=new Uri[]{data.getData()};}
  fileCallback.onReceiveValue(uris);fileCallback=null;
 }
 @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();timer.removeCallbacks(tick);timer.post(tick);DeviceNotifications.ensureBackgroundJob(this);DeviceNotifications.refreshFcm(this,null);}
 @Override protected void onPause(){timer.removeCallbacks(tick);if(web!=null)web.onPause();super.onPause();}
 @Override protected void onStop(){if(trustedPage())web.evaluateJavascript("window.dispatchEvent(new Event('askkokosu-app-background'));",null);super.onStop();}
 @Override protected void onSaveInstanceState(Bundle b){if(web!=null)web.saveState(b);super.onSaveInstanceState(b);}
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){timer.removeCallbacks(tick);clearLocationPrompt(false);if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
