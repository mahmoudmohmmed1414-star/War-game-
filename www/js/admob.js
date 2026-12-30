/**
 * Google AdMob integration for Capacitor Android (vanilla JS, no bundler required).
 * Supports Banner (bottom center), Interstitial (on game over), and Rewarded Video (unlock skins).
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
    rewardedId: 'ca-app-pub-3940256099942544/5224354917',
    isTesting: true,
    // Set to 1 to show an interstitial on every game over
    lossesPerInterstitial: 1
  };

  class AdManager {
    constructor() {
      this.plugin = null;
      this.isNative = false;
      this.initialized = false;

      // Interstitial state
      this.interstitialReady = false;
      this.preparingInterstitial = false;
      this.showingInterstitial = false;
      this.lossCount = 0;

      // Rewarded video state
      this.rewardedReady = false;
      this.preparingRewarded = false;
      this.showingRewarded = false;
      this.rewardEarnedFlag = false;
      this.rewardResolver = null;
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
        console.info('[AdMob] Web preview mode — showing reserved test banner slot & simulated rewarded ads.');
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
        await this.prepareRewarded();
      } catch (err) {
        console.warn('[AdMob] Initialization failed:', err);
      }
    }

    attachListeners() {
      if (!this.plugin || typeof this.plugin.addListener !== 'function') return;

      try {
        // Banner height sync
        this.plugin.addListener('bannerAdSizeChanged', (info) => {
          if (info && typeof info.height === 'number' && info.height > 0) {
            document.documentElement.style.setProperty('--banner-height', `${info.height}px`);
          }
        });

        // Interstitial lifecycle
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

        // Rewarded video lifecycle
        this.plugin.addListener('onRewardedVideoAdLoaded', () => {
          this.rewardedReady = true;
          this.preparingRewarded = false;
        });

        this.plugin.addListener('onRewardedVideoAdFailedToLoad', (err) => {
          this.rewardedReady = false;
          this.preparingRewarded = false;
          console.warn('[AdMob] Rewarded ad failed to load:', err);
        });

        this.plugin.addListener('onRewardedVideoAdReward', () => {
          this.rewardEarnedFlag = true;
        });

        this.plugin.addListener('onRewardedVideoAdDismissed', () => {
          const earned = this.rewardEarnedFlag;
          this.rewardedReady = false;
          this.showingRewarded = false;
          this.rewardEarnedFlag = false;
          this.settleRewardPromise({ rewarded: earned, reason: earned ? 'rewarded' : 'dismissed' });
          this.prepareRewarded();
        });

        this.plugin.addListener('onRewardedVideoAdFailedToShow', (err) => {
          this.rewardedReady = false;
          this.showingRewarded = false;
          this.rewardEarnedFlag = false;
          console.warn('[AdMob] Rewarded ad failed to show:', err);
          this.settleRewardPromise({ rewarded: false, reason: 'failed_to_show' });
          this.prepareRewarded();
        });
      } catch (err) {
        console.warn('[AdMob] Listener registration failed:', err);
      }
    }

    settleRewardPromise(result) {
      if (this.rewardResolver) {
        const resolve = this.rewardResolver;
        this.rewardResolver = null;
        resolve(result);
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

    async prepareRewarded() {
      if (!this.isNative || !this.plugin) return;
      if (this.rewardedReady || this.preparingRewarded) return;

      this.preparingRewarded = true;
      try {
        await this.plugin.prepareRewardVideoAd({
          adId: ADMOB_CONFIG.rewardedId,
          isTesting: ADMOB_CONFIG.isTesting,
          immersiveMode: true
        });
        this.rewardedReady = true;
      } catch (err) {
        this.rewardedReady = false;
        console.warn('[AdMob] prepareRewardVideoAd failed:', err);
      } finally {
        this.preparingRewarded = false;
      }
    }

    /**
     * Shows a Rewarded Ad to unlock a bird skin.
     * Returns Promise<{ rewarded: boolean, simulated?: boolean, reason?: string }>
     */
    async showRewardedAd(onSimProgress) {
      // Web preview simulation so unlocking can be tested in any browser
      if (!this.isNative || !this.plugin) {
        return new Promise((resolve) => {
          let remaining = 2;
          if (typeof onSimProgress === 'function') onSimProgress(remaining);
          const timer = setInterval(() => {
            remaining -= 1;
            if (typeof onSimProgress === 'function') onSimProgress(Math.max(0, remaining));
            if (remaining <= 0) {
              clearInterval(timer);
              resolve({ rewarded: true, simulated: true, reason: 'simulated' });
            }
          }, 900);
        });
      }

      if (this.showingRewarded) {
        return { rewarded: false, reason: 'busy' };
      }

      if (!this.rewardedReady) {
        await this.prepareRewarded();
      }

      if (!this.rewardedReady) {
        return { rewarded: false, reason: 'not_ready' };
      }

      this.showingRewarded = true;
      this.rewardEarnedFlag = false;

      return new Promise(async (resolve) => {
        this.rewardResolver = resolve;

        // Safety timeout in case a native dismissal callback never fires
        const guardTimer = setTimeout(() => {
          if (this.rewardResolver) {
            const earned = this.rewardEarnedFlag;
            this.showingRewarded = false;
            this.rewardedReady = false;
            this.settleRewardPromise({ rewarded: earned, reason: earned ? 'rewarded' : 'timeout' });
            this.prepareRewarded();
          }
        }, 90000);

        const origResolve = this.rewardResolver;
        this.rewardResolver = (res) => {
          clearTimeout(guardTimer);
          origResolve(res);
        };

        try {
          const item = await this.plugin.showRewardVideoAd();
          if (item && (item.amount > 0 || item.type)) {
            this.rewardEarnedFlag = true;
          }
        } catch (err) {
          console.warn('[AdMob] showRewardVideoAd failed:', err);
          this.showingRewarded = false;
          this.rewardedReady = false;
          this.settleRewardPromise({ rewarded: this.rewardEarnedFlag, reason: 'error' });
          this.prepareRewarded();
        }
      });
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

      if (this.showingInterstitial || this.showingRewarded) return false;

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
