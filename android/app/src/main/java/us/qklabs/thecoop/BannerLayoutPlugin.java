package us.qklabs.thecoop;

import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.content.pm.PackageManager;
import android.os.Bundle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BannerLayout")
public class BannerLayoutPlugin extends Plugin {
    private View webView;
    private ViewGroup parent;
    private int originalTopMargin;
    private int bannerHeight;
    private ViewTreeObserver.OnGlobalLayoutListener layoutListener;

    @PluginMethod
    public void getAppId(PluginCall call) {
        try {
            Bundle metadata = getContext().getPackageManager().getApplicationInfo(
                getContext().getPackageName(), PackageManager.GET_META_DATA
            ).metaData;
            String appId = metadata != null ? metadata.getString("com.google.android.gms.ads.APPLICATION_ID") : null;
            if (appId == null) {
                call.reject("Android AdMob app ID is missing");
                return;
            }
            JSObject result = new JSObject();
            result.put("appId", appId);
            call.resolve(result);
        } catch (PackageManager.NameNotFoundException error) {
            call.reject("Unable to read Android AdMob app ID", error);
        }
    }

    @PluginMethod
    public void setHeight(PluginCall call) {
        Double height = call.getDouble("height");
        if (height == null || !Double.isFinite(height) || height < 0 || height > 500) {
            call.reject("Banner height must be between 0 and 500 dp");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (webView == null) {
                webView = getBridge().getWebView();
                if (webView == null || !(webView.getParent() instanceof ViewGroup)
                    || !(webView.getLayoutParams() instanceof ViewGroup.MarginLayoutParams)) {
                    webView = null;
                    call.reject("Unable to reserve space for the banner");
                    return;
                }
                parent = (ViewGroup) webView.getParent();
                originalTopMargin = ((ViewGroup.MarginLayoutParams) webView.getLayoutParams()).topMargin;
                layoutListener = this::updateMargin;
                parent.getViewTreeObserver().addOnGlobalLayoutListener(layoutListener);
            }
            bannerHeight = (int) Math.ceil(height * getContext().getResources().getDisplayMetrics().density);
            updateMargin();
            call.resolve();
        });
    }

    private void updateMargin() {
        if (webView == null || parent == null) return;
        int inset = 0;
        if (bannerHeight > 0) {
            WindowInsetsCompat windowInsets = ViewCompat.getRootWindowInsets(parent);
            if (windowInsets != null) {
                Insets safeArea = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                int[] location = new int[2];
                parent.getLocationOnScreen(location);
                inset = Math.max(0, safeArea.top - location[1] - parent.getPaddingTop());
            }
        }
        ViewGroup.MarginLayoutParams params = (ViewGroup.MarginLayoutParams) webView.getLayoutParams();
        int topMargin = originalTopMargin + bannerHeight + inset;
        if (params.topMargin != topMargin) {
            params.topMargin = topMargin;
            webView.setLayoutParams(params);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (parent != null && layoutListener != null && parent.getViewTreeObserver().isAlive()) {
            parent.getViewTreeObserver().removeOnGlobalLayoutListener(layoutListener);
        }
        super.handleOnDestroy();
    }
}
