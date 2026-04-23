/**
 * AdsManager — rewarded ad wrapper around react-native-google-mobile-ads.
 *
 * SETUP (one-time, required before shipping):
 *   1. Register for an AdMob account at https://admob.google.com
 *   2. Create an app (one per platform) — copy the App ID
 *   3. Create a "Rewarded" ad unit per platform — copy the Ad Unit ID
 *   4. In app.json replace the test App IDs under
 *        "plugins" -> "react-native-google-mobile-ads"
 *      with your real ones.
 *   5. Replace REWARDED_AD_UNIT_ID below with your production unit ID.
 *
 * Until replaced, the module falls back to Google's public test IDs so
 * the dev build still shows a (test) ad and the flow can be exercised.
 */

import { Platform } from 'react-native';

// ─── Lazy import — the native module is unavailable in Expo Go ───
// (require() is wrapped in try/catch so the app doesn't crash in Expo Go,
// the ad flow simply becomes a no-op that resolves false.)
let mobileAds: any = null;
let RewardedAd: any = null;
let RewardedAdEventType: any = null;
let AdEventType: any = null;
let TestIds: any = null;
let sdkAvailable = false;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const ads = require('react-native-google-mobile-ads');
  mobileAds = ads.default;
  RewardedAd = ads.RewardedAd;
  RewardedAdEventType = ads.RewardedAdEventType;
  AdEventType = ads.AdEventType;
  TestIds = ads.TestIds;
  sdkAvailable = true;
} catch (_) {
  sdkAvailable = false;
}

// ─── Ad Unit IDs ───
// In dev / when SDK unavailable we use Google's sanctioned test IDs.
// Replace these with your production IDs from the AdMob console before release.
const PROD_REWARDED_AD_UNIT_ID_ANDROID = ''; // TODO: fill in
const PROD_REWARDED_AD_UNIT_ID_IOS     = ''; // TODO: fill in

function resolveRewardedAdUnitId(): string {
  if (!sdkAvailable) return '';
  const testId = TestIds?.REWARDED ?? '';
  if (__DEV__) return testId;
  const prodId = Platform.OS === 'ios'
    ? PROD_REWARDED_AD_UNIT_ID_IOS
    : PROD_REWARDED_AD_UNIT_ID_ANDROID;
  return prodId || testId;
}

class AdsManagerClass {
  private initialized = false;
  private rewardedAd: any = null;
  private rewardedLoaded = false;
  private loadingPromise: Promise<void> | null = null;

  get isAvailable() { return sdkAvailable; }

  async init() {
    if (!sdkAvailable || this.initialized) return;
    try {
      await mobileAds().initialize();
      this.initialized = true;
      this.preload();
    } catch (e) {
      console.warn('AdsManager init failed:', e);
    }
  }

  /** Preload a rewarded ad so it's ready by the time the user needs it. */
  preload() {
    if (!sdkAvailable || this.rewardedLoaded || this.loadingPromise) return;
    this.loadingPromise = new Promise<void>((resolve) => {
      try {
        const unitId = resolveRewardedAdUnitId();
        if (!unitId) { resolve(); return; }
        const ad = RewardedAd.createForAdRequest(unitId, {
          requestNonPersonalizedAdsOnly: true,
        });

        const loadedSub = ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
          this.rewardedLoaded = true;
          this.loadingPromise = null;
          resolve();
        });
        const errorSub = ad.addAdEventListener(AdEventType.ERROR, (err: any) => {
          console.warn('Rewarded ad load error:', err);
          this.rewardedLoaded = false;
          this.loadingPromise = null;
          loadedSub?.();
          errorSub?.();
          resolve();
        });

        this.rewardedAd = ad;
        ad.load();
      } catch (e) {
        console.warn('Rewarded preload failed:', e);
        this.loadingPromise = null;
        resolve();
      }
    });
  }

  /**
   * Show a rewarded ad. Resolves to true only if the user earned the reward
   * (i.e. watched the ad to the end). False if skipped, errored, or SDK
   * not available.
   */
  async showRewarded(): Promise<boolean> {
    if (!sdkAvailable) return false;

    // If not loaded yet, wait up to 4s for preload to finish
    if (!this.rewardedLoaded) {
      if (!this.loadingPromise) this.preload();
      await Promise.race([
        this.loadingPromise ?? Promise.resolve(),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
    }

    if (!this.rewardedLoaded || !this.rewardedAd) {
      // Preload failed — trigger a fresh attempt for next time
      this.preload();
      return false;
    }

    return new Promise<boolean>((resolve) => {
      let earned = false;
      const ad = this.rewardedAd;

      const earnedSub = ad.addAdEventListener(
        RewardedAdEventType.EARNED_REWARD,
        () => { earned = true; }
      );
      const closedSub = ad.addAdEventListener(
        AdEventType.CLOSED,
        () => {
          earnedSub?.();
          closedSub?.();
          errorSub?.();
          // Mark used, queue next preload
          this.rewardedLoaded = false;
          this.rewardedAd = null;
          this.preload();
          resolve(earned);
        }
      );
      const errorSub = ad.addAdEventListener(
        AdEventType.ERROR,
        (err: any) => {
          console.warn('Rewarded show error:', err);
          earnedSub?.();
          closedSub?.();
          errorSub?.();
          this.rewardedLoaded = false;
          this.rewardedAd = null;
          this.preload();
          resolve(false);
        }
      );

      try {
        ad.show();
      } catch (e) {
        console.warn('Rewarded show threw:', e);
        resolve(false);
      }
    });
  }
}

export const adsManager = new AdsManagerClass();
