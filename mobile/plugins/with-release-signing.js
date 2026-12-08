// Expo config plugin: sign release builds with a keystore given by environment variables (never committed).
//   SENTINEL_KEYSTORE=/abs/path.keystore SENTINEL_KEYSTORE_PASSWORD=... SENTINEL_KEY_ALIAS=... SENTINEL_KEY_PASSWORD=...
// Without them, release builds fall back to the template's debug signing (fine for local testing only).
const { withAppBuildGradle } = require('expo/config-plugins')

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents
    if (g.includes('sentinelRelease')) return cfg
    g = g.replace(
      /signingConfigs \{/,
      `signingConfigs {
        sentinelRelease {
            if (System.getenv("SENTINEL_KEYSTORE")) {
                storeFile file(System.getenv("SENTINEL_KEYSTORE"))
                storePassword System.getenv("SENTINEL_KEYSTORE_PASSWORD")
                keyAlias System.getenv("SENTINEL_KEY_ALIAS")
                keyPassword System.getenv("SENTINEL_KEY_PASSWORD")
            }
        }`,
    )
    g = g.replace(
      /(release \{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig System.getenv("SENTINEL_KEYSTORE") ? signingConfigs.sentinelRelease : signingConfigs.debug',
    )
    cfg.modResults.contents = g
    return cfg
  })
}
