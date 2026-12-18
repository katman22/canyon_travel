# Canyon Traveller Android — API 36 implementation report

**15 December 2026 · API 36 debug APK verified · Standard ARM64 smoke test completed · 16 KB runtime pending**

Kam reported a successful iTerm2 build in 2m 18s, with 631 tasks executed and 37 up-to-date. The following checks were performed directly on the resulting APK.

## Checkout and change record

Branch confirmed before editing: `more-android-updates`, tracking `origin/main`. HEAD: `bd6f575b52c127b508f1ff6637d97b9f364a93ec`. Pre-change working tree:

```text
 M .idea/caches/deviceStreaming.xml
?? .ai/
?? .idea/markdown.xml
?? canyon-android-google-play-compliance-review.md
```

| Setting | Verified baseline | Implemented configuration |
|---|---|---|
| Compile / target SDK | 35 / 35 in debug APK | 36 / 36 in android/gradle.properties |
| Minimum SDK | 24 in debug APK | 24 inherited from the existing RN catalog |
| AGP | 8.8.2 in debug APK build metadata | 8.9.1 requested on the root buildscript classpath |
| Gradle | 8.13 | 8.13 wrapper |
| App identity | com.wharepumanawa.canyon_travel, version code 1, name 4 | Existing native settings |

**Files changed.** `android/gradle.properties` adds the two SDK properties consumed by Expo’s existing version catalog integration. `android/build.gradle` adds the explicit version on the existing AGP dependency. The RN catalog still lists 8.8.2 as its dependency request. The generated APK confirms that Gradle selected 8.9.1.

**Post-build Git review.** Against HEAD, the two Android build files contain the approved changes plus a trailing newline in gradle.properties. The other tracked diff is the pre-existing IDE device cache. The previously untracked IDE/assistant files and compliance review remain present. This implementation report is untracked. Nothing is staged. No unexpected tracked application, dependency, signing or version changes appeared. The local branch still tracks `origin/main`; ahead/behind counts against the local remote-tracking ref were 0/0. This was a read-only check without fetching or changing the upstream.

## Verified debug artifact

File: `android/app/build/outputs/apk/debug/app-debug.apk`

SHA-256: `584e1d3df9161628cdd4d51ad25ec1bd2f5221723cf5f4967c6470a7966292b0`

| Check | Measured result |
|---|---|
| Effective AGP | APK entry `META-INF/com/android/build/gradle/app-metadata.properties` reports 8.9.1 |
| Effective SDKs | Build Tools 35.0.0 `aapt dump badging` reports compile 36, target 36, minimum 24 |
| Application identity | Package `com.wharepumanawa.canyon_travel`, version code 1, version name 4 match the API 35 baseline and the new debug output metadata |
| ZIP alignment | Build Tools 35.0.0 `zipalign -c -P 16 -v 4` passed |
| 64-bit ELF alignment | All 32 shared objects passed, 16 ARM64 and 16 x86_64. Each of the 98 PT_LOAD segments has alignment of at least 0x4000 and congruent file offset and virtual address modulo 16384 |

Both 64-bit ABIs contain the same library inventory. The check covered each of the following files in each ABI:

```text
libNitroModules.so     libc++_shared.so           libexpo-modules-core.so
libfbjni.so            libgifimage.so             libhermes.so
libhermestooling.so    libimagepipeline.so        libjsi.so
libnative-filters.so   libnative-imagetranscoder.so
libreactnative.so      libreanimated.so           librnscreens.so
libstatic-webp.so      libworklets.so
```

## Kam’s initial manual regression test

Kam reports that the verified API 36 debug APK launches on the standard ARM64 emulator, which reported a **4096-byte** page size. General functionality worked as expected. Kam observed two exceptions:

- RevenueCat displayed “This device cannot make purchases the environment is not allowed.” The cause remains unconfirmed. Record the result as a potential test-environment limitation and defer purchase and entitlement validation to Google Play internal testing.
- Radar appeared as an extra bottom-right tab. The source and history findings below explain that observation. The initial smoke test did not record individual results for every layout, navigation and widget scenario.

## Radar tab visibility investigation

**Original intent.** On this branch’s history, commit `8529d94` explicitly declared `name="radar"` with `href: null`. Its adjacent suggestion of a null-returning custom tab button was a comment. A shared haptic tab button handled taps, and the layout separately hid the whole bar on selected screens. Commit `fb6cc8e` removed the radar declaration during a layout rewrite. Commit `bd6f575` introduced the current radar screen and Android Weather entry point without restoring the declaration. The current Weather design gives Pro and Premium users a “View Live Radar” action that pushes `/tabs/radar`; where that button is shown to other tiers it opens subscriptions. This supports hiding the bottom tab for everyone while keeping the Weather action. See `app/tabs/weather.tsx` and `components/FullSubs/FullSubs.android.tsx`.

**Cause and timing.** The responsible component is `TabLayout` in `app/tabs/_layout.tsx`. It declares eight screens, including two hidden with `href: null` (settings and subscriptions). The ninth route, `app/tabs/radar.tsx`, has no explicit screen options. Installed Expo Router **5.1.7** appends unlisted route files after the declared screens with default options (`build/useScreens.js`). Radar therefore receives a visible final tab. This configuration was present in the API 35 baseline. The API 36 changes touched native build settings only. The source establishes a pre-existing cause; there is no recorded side-by-side visual test of the two APKs.

**Custom controls and layout.** The current `components/GatedTabBarButton.tsx` intercepts presses and redirects unsubscribed users; it renders its children and has no caller in the current layout. The locations screen’s `tabBarStyle: {display: 'none'}` hides the whole bar while that screen is active. Neither implements per-item radar visibility. The Android Weather button is conditional on forecast data and tier determines its destination. Radar’s absolutely positioned WebView fills its screen, and its floating settings control uses top/left insets. Those positions and Android 16 system-bar insets can move content but cannot register a ninth navigator item. There is no radar-specific inset or platform condition in the tabs layout.

**Smallest correction for review.** Restore one explicit screen declaration inside the existing Tabs:

```tsx
<Tabs.Screen name="radar" options={{ href: null }} />
```

In the installed `node_modules/expo-router/build/layouts/TabsClient.js`, a null href sets the item style to `display: 'none'` and supplies a button that renders null. It preserves the screen, so the existing `router.push("/tabs/radar")` continues to resolve. The same screen options object cannot specify both a custom tabBarButton and href. The historical hiding option remains supported. Tab hiding controls discoverability; the radar screen itself has no tier check. The proposed change leaves the existing Weather gate intact. The layout is shared, so an approved edit there would apply to each platform using it. [Expo Router JavaScript tabs documentation](https://docs.expo.dev/router/advanced/tabs/#hiding-a-tab)

**Verification after approval.** Check that Radar disappears for all tiers with no empty slot, an eligible user can open it from Weather and return via Back, and the existing upgrade action still opens subscriptions for an ineligible user. The recommendation has not been applied.

## Runtime validation in iTerm2

**Next milestone:** establish the dedicated 16 KB ARM64 AVD, confirm `getconf PAGE_SIZE` returns **16384**, and run the same verified APK. The ordinary API 36.1 ARM64 image was the only image present at artifact inspection. The prior ADB listener restriction prevents this session from recording emulator results directly. The commands below cover both the standard setup and the dedicated image.

From the project root start Metro in its own terminal:

```zsh
cd ~/Dev/canyon_travel
./node_modules/.bin/expo start --dev-client --localhost --port 8081
```

In a second terminal set the SDK environment. Start the existing emulator if needed:

```zsh
cd ~/Dev/canyon_travel
export JAVA_HOME="$(/usr/libexec/java_home -v 17)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
emulator -list-avds
# Run only if the existing emulator is stopped:
emulator -avd Medium_Phone_API_36.1 &
```

Once the home screen appears, use the following block for each emulator, entering its serial from the device list. Confirm the printed AVD name before installing:

```zsh
adb devices -l
read "serial?Emulator serial: "
adb -s "$serial" emu avd name
adb -s "$serial" shell getprop ro.build.version.sdk
adb -s "$serial" shell getprop ro.product.cpu.abi
adb -s "$serial" shell getconf PAGE_SIZE
apk=android/app/build/outputs/apk/debug/app-debug.apk
adb -s "$serial" install -r "$apk" &&
adb -s "$serial" reverse tcp:8081 tcp:8081 &&
adb -s "$serial" shell am start -W -S -a android.intent.action.VIEW -d 'exp+canyontravel://expo-development-client/?url=http%3A%2F%2F127.0.0.1%3A8081' -p com.wharepumanawa.canyon_travel
```

1. **Edge-to-edge.** The native theme opts out on API 35. On Android 16 with target 36, exercise map controls, tab bar, paywall and widget setup with the keyboard open. Try gesture and three-button navigation. Record obscured controls and screenshots.
2. **Navigation and widgets.** Exercise back from a nested route, modal, widget configuration and root. Add both widgets, finish and cancel configuration, refresh, background the app and reboot. Verify both widgets retain configuration and update. Capture the screen, action, build hash and logcat for any failure. [Android 16 target behavior](https://developer.android.com/about/versions/16/behavior-changes-16)
3. **Separate 16 KB emulator.** In a second terminal with the SDK environment above, use the following commands for the dedicated ARM64 image. API 35 is sufficient for this page-size test; the existing Android 16 emulator covers target-specific changes. Reuse the named AVD on later runs.

```zsh
image='system-images;android-35;google_apis_ps16k;arm64-v8a'
sdkmanager "$image" &&
avdmanager create avd --name Canyon_16KB_ARM64 --package "$image"
emulator -avd Canyon_16KB_ARM64
```

4. Identify the new serial and confirm its AVD name. Record `adb -s SERIAL shell getconf PAGE_SIZE` (**16384** required) and `adb -s SERIAL shell getprop ro.product.cpu.abi` (**arm64-v8a**). Verify native execution without a page-size compatibility fallback. Install the same APK, reverse the Metro port for that serial and connect the app. Cold-start, open maps/radar and image-heavy screens, exercise gestures and widgets, and inspect logcat for linker errors or native crashes. Record results separately for each device. [Android’s 16 KB validation guide](https://developer.android.com/guide/practices/page-sizes)

## Remaining release work

Complete the device checks above. Kam’s Console review supplies the upload certificate, used version codes, track history and app-specific warnings. A separately authorized release candidate will need its signer, version, merged billing metadata, AAB page-alignment declaration, generated splits and standalone launch verified. The present changes are local working-tree changes. No Play upload or release action occurred.
