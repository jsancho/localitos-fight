package com.jsancho.localitosfight;
import android.app.Activity;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.hardware.input.InputManager;
import java.util.*;
import org.json.*;

public class MainActivity extends Activity implements InputManager.InputDeviceListener {
 private WebView web;
 private final LinkedHashMap<Integer, Pad> pads = new LinkedHashMap<>();
 private static class Pad { boolean[] buttons = new boolean[16]; float x,y,hx,hy; }
 private boolean ready;
 @Override public void onCreate(Bundle b) {
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  immersive();
  web = new WebView(this);
  web.getSettings().setJavaScriptEnabled(true);
  web.getSettings().setDomStorageEnabled(true);
  web.getSettings().setMediaPlaybackRequiresUserGesture(false);
  web.getSettings().setAllowFileAccess(true);
  web.getSettings().setAllowContentAccess(false);
  web.setWebViewClient(new WebViewClient() {
   @Override public void onPageFinished(WebView v,String url) { ready=true; publish(); }
   @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
  });
  setContentView(web); web.setFocusableInTouchMode(true); web.requestFocus();
  ((InputManager)getSystemService(INPUT_SERVICE)).registerInputDeviceListener(this,null);
  web.loadUrl("file:///android_asset/index.html?mando");
 }
 private void immersive(){getWindow().getDecorView().setSystemUiVisibility(5894);}
 @Override public void onWindowFocusChanged(boolean f){super.onWindowFocusChanged(f);if(f)immersive();}
 private boolean gamepad(int s){return (s & InputDevice.SOURCE_GAMEPAD)==InputDevice.SOURCE_GAMEPAD || (s & InputDevice.SOURCE_JOYSTICK)==InputDevice.SOURCE_JOYSTICK;}
 private Pad pad(int id){if(!pads.containsKey(id))pads.put(id,new Pad());return pads.get(id);}
 private int button(int k){switch(k){
 case KeyEvent.KEYCODE_BUTTON_A:return 0;case KeyEvent.KEYCODE_BUTTON_B:return 1;case KeyEvent.KEYCODE_BUTTON_X:return 2;case KeyEvent.KEYCODE_BUTTON_Y:return 3;
 case KeyEvent.KEYCODE_BUTTON_L1:return 4;case KeyEvent.KEYCODE_BUTTON_R1:return 5;case KeyEvent.KEYCODE_BUTTON_L2:return 6;case KeyEvent.KEYCODE_BUTTON_R2:return 7;
 case KeyEvent.KEYCODE_BUTTON_SELECT:return 8;case KeyEvent.KEYCODE_BUTTON_START:return 9;case KeyEvent.KEYCODE_DPAD_UP:return 12;case KeyEvent.KEYCODE_DPAD_DOWN:return 13;case KeyEvent.KEYCODE_DPAD_LEFT:return 14;case KeyEvent.KEYCODE_DPAD_RIGHT:return 15;default:return -1;}}
 @Override public boolean dispatchKeyEvent(KeyEvent e){
  InputDevice d=e.getDevice(); int k=button(e.getKeyCode());
  if(k>=0 && (gamepad(e.getSource()) || (d!=null && gamepad(d.getSources())))){pad(e.getDeviceId()).buttons[k]=e.getAction()==KeyEvent.ACTION_DOWN;publish();return true;}
  return super.dispatchKeyEvent(e);
 }
 @Override public boolean dispatchGenericMotionEvent(MotionEvent e){
  if(gamepad(e.getSource()) && e.getAction()==MotionEvent.ACTION_MOVE){Pad p=pad(e.getDeviceId());p.x=e.getAxisValue(MotionEvent.AXIS_X);p.y=e.getAxisValue(MotionEvent.AXIS_Y);p.hx=e.getAxisValue(MotionEvent.AXIS_HAT_X);p.hy=e.getAxisValue(MotionEvent.AXIS_HAT_Y);publish();return true;}
  return super.dispatchGenericMotionEvent(e);
 }
 private void publish(){if(!ready)return; JSONArray a=new JSONArray();try{for(Pad p:pads.values()){JSONObject o=new JSONObject();JSONArray b=new JSONArray();for(int i=0;i<16;i++){boolean down=p.buttons[i]||(i==12&&p.hy<-.5)||(i==13&&p.hy>.5)||(i==14&&p.hx<-.5)||(i==15&&p.hx>.5);b.put(new JSONObject().put("pressed",down).put("value",down?1:0));}o.put("connected",true).put("buttons",b).put("axes",new JSONArray().put(p.x).put(p.y));a.put(o);}}catch(JSONException ex){return;}
 web.evaluateJavascript("window.__androidPads="+a+";if(window.__androidPads.some(p=>p.buttons.some(b=>b.pressed))) {if(typeof iniciaAudio==='function') iniciaAudio();}",null);}
 @Override public void onInputDeviceAdded(int id){}
 @Override public void onInputDeviceChanged(int id){}
 @Override public void onInputDeviceRemoved(int id){pads.remove(id);publish();}
 @Override protected void onPause(){pads.clear();publish();web.onPause();super.onPause();}
 @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();immersive();}
 @Override protected void onDestroy(){((InputManager)getSystemService(INPUT_SERVICE)).unregisterInputDeviceListener(this);web.destroy();super.onDestroy();}
}
