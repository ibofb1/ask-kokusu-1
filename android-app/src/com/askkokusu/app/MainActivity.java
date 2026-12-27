package com.askkokusu.app;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.support.customtabs.ICustomTabsCallback;
import android.support.customtabs.ICustomTabsService;
import android.view.Gravity;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.List;

public final class MainActivity extends Activity {
    private static final Uri WEB = Uri.parse("https://ask-kokusu-1.vercel.app/");
    private static final String SERVICE = "android.support.customtabs.action.CustomTabsService";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean bound, launched, pausedAfterLaunch;
    private TextView message;
    private Button retry;
    private String provider;
    private final ICustomTabsCallback.Stub callback = new ICustomTabsCallback.Stub() {
        @Override public void onNavigationEvent(int event, Bundle extras) {}
        @Override public void extraCallback(String name, Bundle args) {}
        @Override public Bundle extraCallbackWithResult(String name, Bundle args) { return null; }
        @Override public void onMessageChannelReady(Bundle extras) {}
        @Override public void onPostMessage(String message, Bundle extras) {}
        @Override public void onRelationshipValidationResult(int relation, Uri origin, boolean result, Bundle extras) {}
        @Override public void onActivityResized(int height, int width, Bundle extras) {}
        @Override public void onWarmupCompleted(Bundle extras) {}
        @Override public void onActivityLayout(int left,int top,int right,int bottom,int state,Bundle extras) {}
        @Override public void onMinimized(Bundle extras) {}
        @Override public void onUnminimized(Bundle extras) {}
    };
    private final Runnable timeout = new Runnable() { @Override public void run() { launchBrowser(null); } };
    private final ServiceConnection connection = new ServiceConnection() {
        @Override public void onServiceConnected(ComponentName name, IBinder binder) {
            if (launched || isFinishing()) return;
            handler.removeCallbacks(timeout);
            try {
                ICustomTabsService service = ICustomTabsService.Stub.asInterface(binder);
                service.warmup(0L);
                if (service.newSession(callback)) {
                    launchBrowser(callback.asBinder());
                    return;
                }
            } catch (Exception ignored) {}
            launchBrowser(null);
        }
        @Override public void onServiceDisconnected(ComponentName name) {}
    };
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(28),dp(28),dp(28),dp(28));
        root.setBackgroundColor(Color.rgb(232,215,250));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.tosi_splash);
        root.addView(logo,new LinearLayout.LayoutParams(dp(178),dp(178)));
        TextView title = new TextView(this);
        title.setText("Aşk Kokusu");
        title.setTextSize(27);
        title.setTextColor(Color.rgb(96,60,132));
        title.setGravity(Gravity.CENTER);
        root.addView(title);
        message = new TextView(this);
        message.setText("Tosi sizi bekliyor…");
        message.setGravity(Gravity.CENTER);
        message.setTextSize(15);
        message.setTextColor(Color.rgb(98,71,130));
        root.addView(message);
        retry = new Button(this);
        retry.setText("Tekrar dene");
        retry.setVisibility(android.view.View.GONE);
        retry.setOnClickListener(new android.view.View.OnClickListener() { @Override public void onClick(android.view.View v) { begin(); } });
        root.addView(retry);
        setContentView(root);
        begin();
    }
    private int dp(int n) {return Math.round(n * getResources().getDisplayMetrics().density);}
    private void begin() {
        launched=false;
        pausedAfterLaunch=false;
        retry.setVisibility(android.view.View.GONE);
        message.setText("Tosi sizi bekliyor…");
        provider = findProvider();
        if (provider == null) {
            launchBrowser(null);
            return;
        }
        Intent service = new Intent(SERVICE).setPackage(provider);
        try { bound=bindService(service,connection,BIND_AUTO_CREATE); }
        catch (RuntimeException e) {bound=false;}
        if(bound) handler.postDelayed(timeout,2500);
        else launchBrowser(null);
    }
    private String findProvider() {
        PackageManager pm=getPackageManager();
        Intent web = new Intent(Intent.ACTION_VIEW,WEB).addCategory(Intent.CATEGORY_BROWSABLE);
        ResolveInfo preferred=pm.resolveActivity(web,PackageManager.MATCH_DEFAULT_ONLY);
        if(preferred!=null && preferred.activityInfo!=null && supports(preferred.activityInfo.packageName))
            return preferred.activityInfo.packageName;
        if(supports("com.android.chrome")) return "com.android.chrome";
        List<ResolveInfo> list=pm.queryIntentServices(new Intent(SERVICE),0);
        for(ResolveInfo r:list) if(r.serviceInfo!=null && supports(r.serviceInfo.packageName)) return r.serviceInfo.packageName;
        return null;
    }
    private boolean supports(String pkg) {
        PackageManager pm=getPackageManager();
        return pm.resolveService(new Intent(SERVICE).setPackage(pkg),0)!=null &&
            pm.resolveActivity(new Intent(Intent.ACTION_VIEW,WEB).setPackage(pkg),0)!=null;
    }
    private void launchBrowser(IBinder session) {
        if(launched || isFinishing() || isDestroyed()) return;
        handler.removeCallbacks(timeout);
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW,WEB);
            if(provider!=null) intent.setPackage(provider);
            if(session!=null) {
                Bundle extras=new Bundle();
                extras.putBinder("android.support.customtabs.extra.SESSION",session);
                intent.putExtras(extras);
                intent.putExtra("android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY",true);
                intent.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR",Color.rgb(131,80,185));
                intent.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY",0);
            }
            launched=true;
            startActivity(intent);
        } catch(RuntimeException e) {
            try { launched=true; startActivity(new Intent(Intent.ACTION_VIEW,WEB)); }
            catch(RuntimeException noBrowser) {
                launched=false;
                message.setText("Uygulamayı açmak için Chrome veya başka bir tarayıcı yükle.");
                retry.setVisibility(android.view.View.VISIBLE);
            }
        }
    }
    @Override protected void onPause() {super.onPause(); if(launched) pausedAfterLaunch=true;}
    @Override protected void onResume() {
        super.onResume();
        if(launched && pausedAfterLaunch) finish();
    }
    @Override protected void onDestroy() {
        handler.removeCallbacks(timeout);
        if(bound) {try{unbindService(connection);}catch(IllegalArgumentException ignored){}}
        super.onDestroy();
    }
}
