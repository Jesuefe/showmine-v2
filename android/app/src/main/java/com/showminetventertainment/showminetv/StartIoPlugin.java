package com.showminetventertainment.showminetv;

import android.app.Activity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.startapp.sdk.adsbase.Ad;
import com.startapp.sdk.adsbase.StartAppAd;
import com.startapp.sdk.adsbase.StartAppSDK;
import com.startapp.sdk.adsbase.adlisteners.AdDisplayListener;
import com.startapp.sdk.adsbase.adlisteners.AdEventListener;

/** Start.io interstitial ads. The web app decides when to ask for one (never in Kids mode). */
@CapacitorPlugin(name = "StartIo")
public class StartIoPlugin extends Plugin {
    private StartAppAd ad;
    private boolean ready = false, loading = false, inited = false, testBuild = false;
    private boolean triedAny = false;
    private String lastError = "";

    @PluginMethod
    public void init(PluginCall call) {
        final Activity act = getActivity();
        if (act == null) { call.resolve(); return; }
        act.runOnUiThread(() -> {
            try {
                if (!inited) {
                    // Test ads only in the ".test" build, never in the Play release.
                    boolean test = act.getPackageName().endsWith(".test");
                    try {
                        int rid = act.getResources().getIdentifier("startio_test_ads", "bool", act.getPackageName());
                        if (rid != 0 && !act.getResources().getBoolean(rid)) test = false;   // "real ads" test APK
                    } catch (Throwable ignored) { }
                    testBuild = test;
                    StartAppSDK.setTestAdsEnabled(test);
                    StartAppSDK.init(act, call.getString("appId", "211528324"), false);
                    StartAppAd.disableSplash();
                    inited = true;
                }
                loadAdNow();
            } catch (Throwable t) { /* ads must never crash the app */ }
            JSObject r = new JSObject(); r.put("ok", inited); r.put("dbg", act.getPackageName().endsWith(".test")); call.resolve(r);
        });
    }

    private void loadAdNow() {
        final Activity act = getActivity();
        if (act == null || !inited || loading || ready) return;
        loading = true;
        ad = new StartAppAd(act);
        // Video interstitial (skippable after a few seconds); falls back to any format if no video is available
        ad.loadAd(StartAppAd.AdMode.VIDEO, new AdEventListener() {
            @Override public void onReceiveAd(Ad a) { loading = false; ready = true; }
            @Override public void onFailedToReceiveAd(Ad a) {
                if (!triedAny) { triedAny = true; loading = false; ad = new StartAppAd(act); loading = true;
                    ad.loadAd(StartAppAd.AdMode.AUTOMATIC, new AdEventListener() {
                        @Override public void onReceiveAd(Ad b) { loading = false; ready = true; triedAny = false; }
                        @Override public void onFailedToReceiveAd(Ad b) { loading = false; ready = false; triedAny = false; try { lastError = String.valueOf(b.getErrorMessage()); } catch (Throwable t) { lastError = "unknown"; } }
                    });
                    return; } loading = false; ready = false; try { lastError = String.valueOf(a.getErrorMessage()); } catch (Throwable t) { lastError = "unknown"; } }
        });
    }

    @PluginMethod
    public void isReady(PluginCall call) {
        JSObject r = new JSObject(); r.put("ready", ready); r.put("error", lastError); r.put("test", testBuild); r.put("dbg", getActivity() != null && getActivity().getPackageName().endsWith(".test")); r.put("inited", inited); call.resolve(r);
        if (!ready) getActivity().runOnUiThread(this::loadAdNow);
    }

    /** Resolves {shown:true} once the ad is closed, {shown:false} if none could be shown. */
    @PluginMethod
    public void show(PluginCall call) {
        final Activity act = getActivity();
        if (act == null || !inited || !ready || ad == null) {
            JSObject r = new JSObject(); r.put("shown", false); call.resolve(r);
            if (act != null) act.runOnUiThread(this::loadAdNow);
            return;
        }
        act.runOnUiThread(() -> {
            try {
                ready = false;
                ad.showAd(new AdDisplayListener() {
                    @Override public void adHidden(Ad a) { JSObject r = new JSObject(); r.put("shown", true); call.resolve(r); loadAdNow(); }
                    @Override public void adDisplayed(Ad a) { }
                    @Override public void adClicked(Ad a) { }
                    @Override public void adNotDisplayed(Ad a) { JSObject r = new JSObject(); r.put("shown", false); call.resolve(r); loadAdNow(); }
                });
            } catch (Throwable t) { JSObject r = new JSObject(); r.put("shown", false); call.resolve(r); }
        });
    }
}
