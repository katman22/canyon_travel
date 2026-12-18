# Canyon Traveller Android — Google Play compliance review

**15 December 2026 · Android branch `more-android-updates` · commit `bd6f575` · package `com.wharepumanawa.canyon_travel`**

**Submission decision: hold the next update.** The built application targets API 35. Google requires API 36 for a phone app update. The smallest candidate is an Android build configuration change and a compatible Android Gradle Plugin (AGP). The evidence supports trying this with the current Expo and React Native versions. Release signing, the next version code and the Play-delivered native binaries still need verification. [Google Play target API requirements](https://developer.android.com/google/play/requirements/target-sdk)

| Submission question | Verified in this checkout | Decision |
|---|---|---|
| Android 16 target | Compiled and targeted 35, minimum 24 | Raise compile and target to 36 |
| 16 KB native support | All 27 packaged 64-bit ELF files and the debug APK’s ZIP alignment pass | Keep current dependencies for the first release-candidate test |
| Billing | Debug merged manifest and dependency provenance show Billing 8.0.0 | Within Google’s submission window. Verify release resolution |
| Release identity | Production profile requests an AAB. Local release selects the tracked debug keystore. Native version code is 1 | Verify actual upload certificate and unused version code before upload |
| Play acceptance | Available artifact is a debug APK. No release AAB found in this checkout | Production bundle, Play-generated splits, runtime tests and Console status remain open |

## Android SDK and build configuration

Build Tools 35.0.0 `aapt dump badging` on `android/app/build/outputs/apk/debug/app-debug.apk` reports compile 35, target 35, minimum 24, version code 1 and version name 4. APK SHA-256 is `04a15a16c9ed989189cc08e522857a307573e69d7c36f78dbaa1d455debad20d`. This identifies the artifact Kam launched.

| Component | Baseline | Evidence |
|---|---|---|
| AGP | 8.8.2 | APK entry `META-INF/com/android/build/gradle/app-metadata.properties` |
| Gradle | 8.13 | `android/gradle/wrapper/gradle-wrapper.properties` and successful baseline build |
| NDK | 27.1.12297006 | RN version catalog, app’s root-project NDK selection and installed side-by-side revision |
| Kotlin Gradle plugin version configured | 2.0.21 | RN version catalog and Expo root plugin, with no project Kotlin override |
| React Native / Expo | 0.79.5 / 53.0.24 (SDK 53) | Installed package metadata and npm lockfile |
| Runtime | Hermes, legacy RN architecture | `android/gradle.properties` |

**Where the values come from.** The tracked native project’s `android/settings.gradle` calls `expoAutolinking.useExpoVersionCatalog()`. The installed Expo autolinking plugin’s `ExpoAutolinkingSettingsExtension.kt` imports `node_modules/react-native/gradle/libs.versions.toml` and maps Gradle properties such as `android.compileSdkVersion` and `android.targetSdkVersion` onto that catalog. The `expo-root-project` plugin in `android/build.gradle` supplies missing root properties. The app reads `rootProject.ext` in `android/app/build.gradle`. The project has no explicit SDK override in `android/gradle.properties`. Editing the JavaScript app version or changing the emulator image cannot change the compiled target.

**Minimum supported candidate.** Google’s deadline for phone app updates was 31 August 2026. Install the stable `platforms;android-36` package on the build hosts (this Mac has 35 and 36.1). Set both mapped Gradle properties to 36, retain minimum 24, and explicitly select AGP 8.9.1 or a compatible patch in the tracked Android buildscript classpath. Verify the resolved plugin and APK metadata because RN also supplies an AGP dependency. Google lists 8.9.1 as the floor for API 36 and Gradle 8.11.1 as the minimum for AGP 8.9. The existing Gradle 8.13 satisfies that floor. Expo SDK 53 plus this override is a candidate requiring a build and device test. There is no reason from the SDK numbers alone to change Kotlin, Hermes, architecture or minimum Android version. [Google Play submission rules](https://support.google.com/googleplay/android-developer/answer/11926878) · [Google’s AGP and API compatibility tables](https://developer.android.com/build/releases/about-agp)

### Android 16 behavior checks

| Change | Project evidence | Acceptance check |
|---|---|---|
| Edge-to-edge opt-out loses effect at target 36 on Android 16 | Native `res/values/styles.xml` sets `windowOptOutEdgeToEdgeEnforcement=true`. Expo app config says edge-to-edge true while native Gradle property says false | Inspect status/navigation insets on maps, radar, tab bar, ads, paywall and keyboard with gesture and three-button navigation. Correct observed clipping |
| Predictive back becomes the default | Expo Router, native screens, `MainActivity.invokeDefaultOnBackPressed` and a separate widget configuration activity | Gesture and button back should close a modal, unwind a route, exit widget configuration and return home correctly |
| Large displays can override orientation, aspect ratio and resizability restrictions at 600 dp and above | Main activity uses unspecified orientation. Maps, embedded ads and purchase screens still need resize testing | Rotate and resize on tablet/foldable, including split-screen. Check controls, map viewport and retained state |
| Job quotas change on Android 16, including for apps targeting older APIs | `WidgetScheduler.kt` schedules periodic and one-time WorkManager work, with boot handling and two widget providers | Add both widgets, trigger manual refresh, background the app and reboot. Verify eventual refresh and truthful stale-data presentation under standby/network constraints |

[Android 16 target-specific changes](https://developer.android.com/about/versions/16/behavior-changes-16) · [Android 16 changes for all apps](https://developer.android.com/about/versions/16/behavior-changes-all)

## 16 KB memory pages

Google requires support on 64-bit devices for apps targeting API 35 and above. Its current guide gives **1 February 2027** as the date incompatible updates will be blocked. Check the app-specific message in Play Console. ELF segment alignment, archive entry alignment and runtime behavior require separate checks. [Google’s 16 KB compatibility guide](https://developer.android.com/guide/practices/page-sizes)

**Measured on the existing APK.** Read every packaged `.so` as ELF, inspected every `PT_LOAD` program header and grouped by ABI and minimum `p_align`. All 49 native entries were stored uncompressed. Build Tools 35.0.0 `zipalign -c -P 16 4 app-debug.apk` exited 0.

| ABI | Native entries | Minimum load-segment alignment |
|---|---:|---|
| arm64-v8a | 16 | 16 KB for every library |
| x86_64 | 11 | 16 KB for every library |
| armeabi-v7a | 11 | Six at 4 KB, five at 16 KB |
| x86 | 11 | Six at 4 KB, five at 16 KB |

The common eleven are `libc++_shared.so`, `libfbjni.so`, `libhermes.so`, `libhermestooling.so`, `libjsi.so`, `libreactnative.so`, `libgifimage.so`, `libimagepipeline.so`, `libnative-filters.so`, `libnative-imagetranscoder.so` and `libstatic-webp.so`. The first six account for the 4 KB entries in each 32-bit ABI. The ARM64 build also contains `libNitroModules.so`, `libexpo-modules-core.so`, `libreanimated.so`, `librnscreens.so` and `libworklets.so`. The debug ABI inventories differ even though four architectures are configured. Check completeness as well as alignment in each release split.

**Interpretation.** The 32-bit findings fall outside the 64-bit requirement. The existing 64-bit binaries show that an Expo/RN upgrade is unnecessary solely to obtain aligned debug binaries. AGP already exceeds Google’s 8.5.1 packaging floor and `expo.useLegacyPackaging=false`. NDK r27 can produce compatible binaries. If a release library fails, identify its ABI, owning AAR or native module and build origin first. Use flexible-page-size support when rebuilding an r27 source library, or obtain a compatible prebuilt from its supplier. An app-level linker flag cannot repair an existing shared object. [Android native build and packaging guidance](https://developer.android.com/guide/practices/page-sizes)

**Release validation after implementation approval**

1. Build the production-profile AAB. Run `bundletool dump config --bundle=app-release.aab` and require `PAGE_ALIGNMENT_16K`. Inspect every 64-bit library in every module for load-segment alignment of at least 0x4000 using NDK `llvm-readelf -lW`.
2. Generate device-specific APK sets with `bundletool build-apks` for the shipping 64-bit ABIs. Unpack each set and run `zipalign -c -P 16 -v 4` on the APKs. Compare the packaged native inventory across ABIs. Repeat on Play-generated APKs from the approved internal test build.
3. On Apple Silicon, create a separate ARM64 AVD using Google’s experimental **16 KB Page Size** image for Android 15 or later. The baseline AVD uses the ordinary API 36.1 Google Play ARM64 image. Its successful launch establishes no page-size result. Require `adb -s SERIAL shell getconf PAGE_SIZE` to print **16384** and ensure page-size compatibility mode is disabled for the test. A compatibility-mode warning requires investigation.
4. Install the release splits with `bundletool install-apks`, cold-start without Metro, exercise maps/images, gestures, navigation, subscriptions and widgets, and check logcat for linker failures or native crashes. Repeat on a verified 4 KB device. Use a Play-enabled test device for real Play Billing tests if the 16 KB image lacks the Play Store. [Google’s emulator and verification procedure](https://developer.android.com/guide/practices/page-sizes) · [bundletool](https://developer.android.com/tools/bundletool)

## Release bundle, identity and billing

**Artifact and signing.** In `eas.json`, production requests `android.buildType=app-bundle`. Preview and development request APKs. The native release variant embeds JS through Expo’s `export:embed`. Local `buildTypes.release` selects `signingConfigs.debug` and the debug keystore is tracked. A plain local release build therefore has unsuitable signing for normal Play upload. EAS can inject its managed release signing configuration. Identify the intended build route, then compare the final AAB signer’s SHA-256 certificate fingerprint (`keytool -printcert -jarfile app-release.aab`) with **App integrity → Upload key certificate**. Play signs delivered APKs with the separate app signing key. If EAS already produces the correct signer, that route requires no key replacement. For local production builds configure the registered upload credential outside version control. [Expo Android build process](https://docs.expo.dev/build-reference/android-builds/) · [Android app signing](https://developer.android.com/studio/publish/app-signing)

**Version identity.** Native Gradle and the debug APK agree on code **1**, name **4**. Dynamic Expo config declares version **3**. EAS uses remote app version sourcing and the production profile omits auto-increment. The remote counter, previously uploaded codes and final EAS manifest are unknown. Before creating the candidate, record the highest uploaded code across tracks, choose an unused higher value and agree the visible version name. Verify package, code, name and target in the final base manifest using `bundletool dump manifest --bundle=app-release.aab --module=base`. Expo and native version names warrant reconciliation for predictable builds. [Expo version management](https://docs.expo.dev/build-reference/app-versions/) · [Android versioning](https://developer.android.com/studio/publish/versioning)

**Billing.** The lockfile resolves `react-native-purchases` 9.6.9. The debug manifest merger identifies RevenueCat Android 9.15.1 and Google Billing / Billing KTX **8.0.0**. The merged manifest retains `com.google.android.play.billingclient.version=8.0.0` and the billing permission. Native Gradle separately declares OpenIAP Google **1.1.12**. Google accepts Billing 8 for submissions through **31 August 2027**, so no billing upgrade follows from the current deadline. Check release resolution with `./gradlew :app:dependencyInsight --dependency com.android.billingclient:billing --configuration releaseRuntimeClasspath` and verify the billing marker in the final bundle. With a Play license tester exercise product loading, purchase, cancellation, acknowledgement, restore and entitlement refresh on the subscription screen. Changes to either purchase integration can affect the shared Billing version. [Google Play Billing submission deadlines](https://developer.android.com/google/play/billing/deprecation-faq)

**Additional items requiring confirmation.** The main manifest declares overlay, legacy storage, billing and Advertising ID permissions. The debug APK also requests phone state and foreground service permissions. Debug merger evidence includes Google Mobile Ads 24.6.0. Review the *release* merged manifest and merger provenance, strip unnecessary permissions if approved, assess any foreground-service types and declarations, and match actual ads, identifier and purchase data flows to the ads declaration, Data safety and privacy policy. Confirm SDK warnings, content rating, audience, reviewer access and product/base-plan activation in Console. These are checks with unresolved outcomes. Production configuration also contains an embedded API credential. Its scope and handling warrant a separately approved security review. No credential values are included here. [Play review declarations](https://support.google.com/googleplay/android-developer/answer/9859455) · [Advertising ID policy](https://support.google.com/googleplay/android-developer/answer/6048248) · [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)

## Implementation order and decision points

1. **Kam, read-only Console check.** Record package, upload certificate fingerprint, maximum version code, track history, Policy status and App Bundle Explorer warnings for the last upload. Compare the EAS remote version and upload fingerprint. This determines which signing and version changes are actually required.
2. **Approval for the Android configuration change.** Trial the SDK properties and AGP floor above on the Android branch. Resolve the release classpath, run debug and release builds, inspect compiled manifests and confirm that native widgets, autolinking and Kotlin modules compile. Compare against the recorded baseline. If a failure identifies a specific plugin or module, isolate that dependency before proposing a framework change.
3. **Produce a signed release candidate.** Require the registered upload signer, chosen version code, target 36, working standalone JS bundle, acceptable billing metadata and complete 64-bit splits. Verify ELF, bundle config, generated APKs and both page-size environments. Correct only demonstrated failures.
4. **Validate delivery with approval.** Upload to an internal test track, inspect Play’s API/page-size/SDK findings and pre-launch report, install through Play, and run the subscription, widget and Android 16 checks above. Verify both a clean install and an update over the prior Play build, including retained entitlements and widget configuration. Record bundle digest, versions and disposition of each warning. Production rollout remains a separate approval.

**Optional or conditional work.** Gradle 9 migration, NDK r28+, Billing 9, enabling the new architecture and a broad Expo/RN upgrade are outside the minimum demonstrated changes. If the API 36 trial exposes a framework incompatibility, capture the failing task, dependency and smallest reproducer before requesting an upgrade. No Rails API change has been identified.

**Evidence boundary.** This review used the checked-out Android branch, installed packages, existing debug output and public documentation. Production AAB alignment and signing, device page size, release runtime behavior and account-specific Play decisions need the evidence named above.
