package com.ahmed.rockid;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * The app is the web build, loaded from inside the APK. The library, the photographs, the
 * fonts and the data live in assets/www, so it opens and identifies with no network. Camera
 * and gallery are handed to the system pickers, so the app needs no camera permission.
 */
public class MainActivity extends Activity {

    private WebView web;
    private ValueCallback<Uri[]> pending;
    private Uri cameraOut;
    private static final int REQ_PICK = 4101;
    private static final int REQ_CAMERA = 4102;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0A0A0B"));
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0A0A0B"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (url != null && url.startsWith("file:///android_asset/")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (pending != null) pending.onReceiveValue(null);
                pending = cb;
                boolean wantsCamera = false;
                try { wantsCamera = params != null && params.isCaptureEnabled(); } catch (Exception e) { }
                try {
                    if (wantsCamera) {
                        ContentValues cv = new ContentValues();
                        cv.put(MediaStore.Images.Media.TITLE, "rockid");
                        cameraOut = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                        Intent take = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        if (cameraOut != null) take.putExtra(MediaStore.EXTRA_OUTPUT, cameraOut);
                        startActivityForResult(take, REQ_CAMERA);
                    } else {
                        Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                        pick.addCategory(Intent.CATEGORY_OPENABLE);
                        pick.setType("image/*");
                        startActivityForResult(Intent.createChooser(pick, null), REQ_PICK);
                    }
                    return true;
                } catch (Exception e) {
                    pending = null;
                    return false;
                }
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(Color.parseColor("#0A0A0B"));
            getWindow().setNavigationBarColor(Color.parseColor("#0A0A0B"));
        }
        if (state == null) web.loadUrl("file:///android_asset/www/index.html");
        else web.restoreState(state);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_PICK || req == REQ_CAMERA) {
            Uri[] out = null;
            if (res == RESULT_OK) {
                if (req == REQ_CAMERA) out = cameraOut != null ? new Uri[]{cameraOut} : null;
                else if (data != null && data.getData() != null) out = new Uri[]{data.getData()};
            }
            if (pending != null) { pending.onReceiveValue(out); pending = null; }
            cameraOut = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) { web.goBack(); return; }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }
}
