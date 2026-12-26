/**
 * Google AdMob integration for Capacitor Android (vanilla JS, no bundler required).
 * Uses Google's official TEST ad unit IDs by default.
 * Replace the IDs below (and in android/app/src/main/res/values/strings.xml) before publishing.
 */
(function (global) {
  'use strict';

  const ADMOB_CONFIG = {
    // Official Google AdMob Test Ad Unit IDs (Android)
    // App ID (set in strings.xml / AndroidManifest.xml): ca-app-pub-3940256099942544~3347511713
    bannerId: 'ca-app-pub-3940256099942544/6300978111',
    interstitialId: 'ca-app-pub-3940256099942544/1033173712',
    isTesting: true,
    // Set to 1 to show an interstitial on every game over (per request)
    lossesPerInterstitial: 1
  };

  class AdManager {
    constructor() {
      this.plugin = null;
      this.isNative = false;
      this.initialized = false;
      this.interstitialReady = false;
      this.preparingInterstitial = false;
      this.showingInterstitial = false;
      this.lossCount = 0;
    }

    getPlugin() {
      const cap = global.Capacitor;
      if (!cap) return null;
      const native = typeof cap.isNativePlatform === 'function'
        ? cap.isNativePlatform()
        : cap.platform === 'android' || cap.platform === 'ios';
      if (!native) return null;
      return cap.Plugins && cap.Plugins.AdMob ? cap.Plugins.AdMob : null;
    }

    async init() {
      if (this.initialized) return;
      this.initialized = true;

      this.plugin = this.getPlugin();
      this.isNative = Boolean(this.plugin);

      if (!this.isNative) {
        console.info('[AdMob] Web preview mode — showing reserved test banner slot.');
        return;
      }

      document.body.classList.add('native-ad-active');

      try {
        await this.plugin.initialize({
          initializeForTesting: ADMOB_CONFIG.isTesting
        });

        this.attachListeners();
        await this.showBanner();
        await this.prepareInterstitial();
      } catch (err) {
        console.warn('[AdMob] Initialization failed:', err);
      }
    }

    attachListeners() {
      if (!this.plugin || typeof this.plugin.addListener !== 'function') return;

      try {
        this.plugin.addListener('bannerAdSizeChanged', (info) => {
          if (info && typeof info.height === 'number' && info.height > 0) {
            document.documentElement.style.setProperty('--banner-height', `${info.height}px`);
          }
        });

        this.plugin.addListener('interstitialAdLoaded', () => {
          this.interstitialReady = true;
          this.preparingInterstitial = false;
        });

        this.plugin.addListener('interstitialAdFailedToLoad', (err) => {
          this.interstitialReady = false;
          this.preparingInterstitial = false;
          console.warn('[AdMob] Interstitial failed to load:', err);
        });

        this.plugin.addListener('interstitialAdDismissed', () => {
          this.interstitialReady = false;
          this.showingInterstitial = false;
          this.prepareInterstitial();
        });

        this.plugin.addListener('interstitialAdFailedToShow', (err) => {
          this.interstitialReady = false;
          this.showingInterstitial = false;
          console.warn('[AdMob] Interstitial failed to show:', err);
          this.prepareInterstitial();
        });
      } catch (err) {
        console.warn('[AdMob] Listener registration failed:', err);
      }
    }

    async showBanner() {
      if (!this.isNative || !this.plugin) return;

      try {
        await this.plugin.showBanner({
          adId: ADMOB_CONFIG.bannerId,
          adSize: 'ADAPTIVE_BANNER',
          position: 'BOTTOM_CENTER',
          margin: 0,
          isTesting: ADMOB_CONFIG.isTesting
        });
      } catch (err) {
        console.warn('[AdMob] showBanner failed:', err);
      }
    }

    async prepareInterstitial() {
      if (!this.isNative || !this.plugin) return;
      if (this.interstitialReady || this.preparingInterstitial) return;

      this.preparingInterstitial = true;
      try {
        await this.plugin.prepareInterstitial({
          adId: ADMOB_CONFIG.interstitialId,
          isTesting: ADMOB_CONFIG.isTesting,
          immersiveMode: true
        });
        this.interstitialReady = true;
      } catch (err) {
        this.interstitialReady = false;
        console.warn('[AdMob] prepareInterstitial failed:', err);
      } finally {
        this.preparingInterstitial = false;
      }
    }

    /**
     * Called when the player loses a round.
     * Shows an interstitial ad if ready (never blocks game over UI if offline/unavailable).
     */
    async onGameOver() {
      this.lossCount += 1;
      if (this.lossCount % ADMOB_CONFIG.lossesPerInterstitial !== 0) {
        return false;
      }

      if (!this.isNative || !this.plugin) {
        console.info('[AdMob] Simulated interstitial trigger on game over (web preview).');
        return false;
      }

      if (this.showingInterstitial) return false;

      if (!this.interstitialReady) {
        await this.prepareInterstitial();
      }

      if (!this.interstitialReady) return false;

      this.showingInterstitial = true;
      try {
        await this.plugin.showInterstitial();
        return true;
      } catch (err) {
        this.showingInterstitial = false;
        this.interstitialReady = false;
        console.warn('[AdMob] showInterstitial failed:', err);
        this.prepareInterstitial();
        return false;
      }
    }
  }

  global.AdManager = new AdManager();
  global.ADMOB_CONFIG = ADMOB_CONFIG;
})(window);
