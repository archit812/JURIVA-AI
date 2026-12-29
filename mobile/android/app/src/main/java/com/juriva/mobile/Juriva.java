package com.juriva.mobile;

import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.hardware.biometrics.*;
import android.net.Uri;
import android.os.*;
import android.security.keystore.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.security.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

public final class Juriva extends Activity {
    private static final String HOME="https://appassets.androidplatform.net/";
    private static final String KEY="Juriva device";
    private WebView web;
    private boolean active, authenticated, prompting;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest camera;
    private Uri selected;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        web=new WebView(this);
        android.widget.FrameLayout container=new android.widget.FrameLayout(this);
        container.setBackgroundColor(0xff171719);
        container.addView(web);
        setContentView(container);
        web.setBackgroundColor(0xff171719);
        container.setOnApplyWindowInsetsListener((v,insets)->{
            android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.ime()|WindowInsets.Type.displayCutout());
            v.setPadding(i.left,i.top,i.right,i.bottom);
            return insets;
        });
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return true;}
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest r){
                if(!authenticated||!active||!HOME.equals(r.getOrigin().buildUpon().path("/").build().toString())||
                    r.getResources().length!=1||!PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r.getResources()[0])){
                    r.deny();return;
                }
                if(granted(android.Manifest.permission.CAMERA))r.grant(r.getResources());
                else {camera=r;requestPermissions(new String[]{android.Manifest.permission.CAMERA},1);}
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r){if(camera==r)camera=null;}
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams spec){
                if(!active||!authenticated||picker!=null)return false;
                picker=cb;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(java.util.Arrays.toString(spec.getAcceptTypes()).contains("image")?"image/*":"text/plain");
                try{startActivityForResult(intent,3);}catch(ActivityNotFoundException ex){endPicker(null);}
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"Juriva");
        try(java.io.InputStream in=getAssets().open("index.html")){
            java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
            byte[] buf=new byte[8192];
            for(int n;(n=in.read(buf))!=-1;)bytes.write(buf,0,n);
            web.loadDataWithBaseURL(HOME,bytes.toString("UTF-8"),"text/html","UTF-8",HOME);
        }catch(Exception e){toast("Workspace unavailable.");}
    }
    private boolean granted(String s){return checkSelfPermission(s)==PackageManager.PERMISSION_GRANTED;}
    private void toast(String msg){Toast.makeText(this,msg,Toast.LENGTH_LONG).show();}
    public final class Bridge {
        @JavascriptInterface public void command(String action){runOnUiThread(()->{
            if(!active)return;
            if(action.equals("unlock"))unlock();
            if(action.equals("push")&&authenticated){
                if(Build.VERSION.SDK_INT>=33&&!granted(android.Manifest.permission.POST_NOTIFICATIONS))
                    requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},2);
                else push();
            }
        });}
    }
    public void deliver(String token){
        if(active&&authenticated)web.evaluateJavascript("window.jurivaPush("+JSONObject.quote(token)+")",null);
    }
    private void push(){
        try{Class.forName("com.juriva.mobile.Push").getMethod("register",Juriva.class).invoke(null,this);}
        catch(Exception e){deliver("");}
    }
    @Override public void onRequestPermissionsResult(int id,String[] perms,int[] results){
        boolean ok=results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED&&authenticated;
        if(id==1&&camera!=null){
            if(ok&&active)camera.grant(camera.getResources());else camera.deny();
            camera=null;
        }else if(id==2){if(ok)push();else deliver("");}
    }
    private void endPicker(Uri uri){
        if(picker!=null)picker.onReceiveValue(uri==null?null:new Uri[]{uri});
        picker=null;selected=null;
    }
    @Override protected void onActivityResult(int id,int result,Intent data){
        if(id!=3){super.onActivityResult(id,result,data);return;}
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(uri!=null&&"content".equals(uri.getScheme()))selected=uri;
        if(authenticated)endPicker(selected);
    }
    @Override protected void onResume(){
        super.onResume();active=true;
        if(picker!=null&&!authenticated)unlock();
    }
    private void lock(){
        authenticated=false;web.setVisibility(View.VISIBLE);
        web.evaluateJavascript("window.lockJuriva?.()",null);
    }
    @Override protected void onStop(){
        super.onStop();active=false;
        if(picker!=null){authenticated=false;web.setVisibility(View.INVISIBLE);}
        else lock();
    }
    private void cancel(){prompting=false;endPicker(null);lock();}
    private void unlock(){
        if(prompting||!active)return;
        try{
            KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
            SharedPreferences prefs=getSharedPreferences("device",MODE_PRIVATE);
            String wrapped=prefs.getString("sealed",null);
            if(!store.containsAlias(KEY)){
                if(wrapped!=null)throw new KeyStoreException();
                KeyGenerator generator=KeyGenerator.getInstance("AES","AndroidKeyStore");
                generator.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setUserAuthenticationRequired(true).setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG)
                    .setInvalidatedByBiometricEnrollment(true).build());
                generator.generateKey();
            }
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            Key key=store.getKey(KEY,null);
            if(wrapped==null)cipher.init(Cipher.ENCRYPT_MODE,key);
            else cipher.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP)));
            BiometricPrompt prompt=new BiometricPrompt.Builder(this).setTitle("Unlock Juriva")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .setNegativeButton("Cancel",getMainExecutor(),(dialog,which)->cancel()).build();
            prompting=true;
            prompt.authenticate(new BiometricPrompt.CryptoObject(cipher),new CancellationSignal(),getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
                @Override public void onAuthenticationError(int code,CharSequence msg){cancel();toast(msg.toString());}
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
                    prompting=false;
                    if(!active){cancel();return;}
                    try{
                        Cipher c=result.getCryptoObject().getCipher();
                        byte[] raw;
                        if(wrapped==null){
                            raw=new byte[32];new SecureRandom().nextBytes(raw);
                            if(!prefs.edit().putString("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP))
                                .putString("sealed",Base64.encodeToString(c.doFinal(raw),Base64.NO_WRAP)).commit())throw new KeyStoreException();
                        }else raw=c.doFinal(Base64.decode(wrapped,Base64.NO_WRAP));
                        authenticated=true;web.setVisibility(View.VISIBLE);
                        if(picker!=null)endPicker(selected);
                        else web.evaluateJavascript("window.openJuriva("+JSONObject.quote(Base64.encodeToString(raw,Base64.NO_WRAP))+")",null);
                        java.util.Arrays.fill(raw,(byte)0);
                    }catch(Exception e){cancel();toast("Device key unavailable. Revoke this pairing on the Mac.");}
                }
            });
        }catch(Exception e){cancel();toast("Check biometric enrollment. If it changed, revoke and pair again.");}
    }
}
