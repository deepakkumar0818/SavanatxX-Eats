import type { ExpoConfig } from 'expo/config'

const burgundy = '#8F1D1D'
const site = 'the-coterie-house.vercel.app'
const usage = 'The Coterie House uses the camera to scan the QR code of your table. Our staff also use it to photograph dishes.'

const config: ExpoConfig = {
  name: 'The Coterie House',
  slug: 'the-coterie-house',
  // Fill in after "eas init" (or set EAS_PROJECT_ID). Builds and push notifications need it.
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID || undefined } },
  owner: process.env.EXPO_OWNER || undefined,
  version: '1.0.0',
  scheme: 'coteriehouse',
  orientation: 'default',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  backgroundColor: '#F7F2E9',
  ios: {
    bundleIdentifier: 'com.thecoteriehouse.restaurant',
    supportsTablet: true,
    // Links in the QR codes open the app once the website serves apple-app-site-association (see BUILD.md)
    associatedDomains: [`applinks:${site}`],
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      // The payment window shows the UPI apps that are on the phone
      LSApplicationQueriesSchemes: ['tez', 'phonepe', 'paytmmp', 'gpay', 'bhim', 'credpay'],
    },
  },
  android: {
    package: 'com.thecoteriehouse.restaurant',
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', monochromeImage: './assets/notification-icon.png', backgroundColor: '#761212' },
    // Phone backups would copy the login and unsent orders to another place
    allowBackup: false,
    // google-services.json comes from Firebase and is needed for push notifications. It is never in git.
    ...(process.env.GOOGLE_SERVICES_JSON && { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }),
    permissions: ['android.permission.CAMERA', 'android.permission.VIBRATE', 'android.permission.POST_NOTIFICATIONS', 'android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION'],
    // The QR code of a table and a receipt can open the app instead of the browser
    intentFilters: [{ action: 'VIEW', autoVerify: true, data: ['/t/', '/receipt/'].map((pathPrefix) => ({ scheme: 'https', host: site, pathPrefix })), category: ['BROWSABLE', 'DEFAULT'] }],
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.READ_MEDIA_IMAGES', 'android.permission.READ_MEDIA_VIDEO', 'android.permission.SYSTEM_ALERT_WINDOW'],
  },
  web: { bundler: 'metro', output: 'single', favicon: './assets/icon.png' },
  plugins: [
    'expo-router', 'expo-status-bar', 'expo-secure-store', 'expo-asset', 'expo-font', 'expo-image', 'expo-sharing', '@react-native-community/datetimepicker',
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 240, backgroundColor: '#761212' }],
    ['expo-notifications', { icon: './assets/notification-icon.png', color: burgundy, defaultChannel: 'orders' }],
    ['expo-camera', { cameraPermission: usage, recordAudioAndroid: false }],
    ['expo-image-picker', { cameraPermission: usage, photosPermission: 'Choose a photo of a dish.', microphonePermission: false }],
    ['expo-audio', { microphonePermission: false }],
    ['expo-location', { locationWhenInUsePermission: 'Used once to show the name of your area when you tap Detect.', locationAlwaysAndWhenInUsePermission: false, locationAlwaysPermission: false, isAndroidBackgroundLocationEnabled: false, isIosBackgroundLocationEnabled: false }],
    // http:// is only allowed in test builds, for a server in the same Wi-Fi
    ['expo-build-properties', { android: { usesCleartextTraffic: process.env.ALLOW_HTTP === 'yes' } }],
  ],
  experiments: { typedRoutes: false },
}
export default config
