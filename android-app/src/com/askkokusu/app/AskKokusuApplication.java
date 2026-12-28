package com.askkokusu.app;
import android.app.Application;
import android.content.Context;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;

/** Public Android configuration is retrieved from the trusted server after device registration. */
public final class AskKokusuApplication extends Application {
 static final String PROJECT="ask-kokusu-ibosu-2026";
 static final String APP_ID="1:39207543794:android:2bca9689adc39f7fc0816b";
 static final String SENDER="39207543794";
 @Override public void onCreate(){super.onCreate();initialize(this,null);}
 static synchronized boolean initialize(Context c,String key){
  Context app=c.getApplicationContext();
  if(!FirebaseApp.getApps(app).isEmpty())return true;
  android.content.SharedPreferences prefs=app.getSharedPreferences("firebase_public_config",Context.MODE_PRIVATE);
  if(key==null)key=prefs.getString("apiKey",null);
  if(key==null||!key.matches("AIza[A-Za-z0-9_-]{30,60}"))return false;
  try{
   FirebaseOptions options=new FirebaseOptions.Builder().setApplicationId(APP_ID).setProjectId(PROJECT).setGcmSenderId(SENDER).setApiKey(key).build();
   FirebaseApp.initializeApp(app,options);
   prefs.edit().putString("apiKey",key).apply();
   return true;
  }catch(Exception ignored){return false;}
 }
}
