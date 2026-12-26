const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')
const { withNativeWind } = require('nativewind/metro')

const config = getDefaultConfig(__dirname)
/*
 * Opening hours, address, texts, categories and booking times are the website's own files ("@site/…"),
 * so a new phone number is changed once. Only these folders without server code are opened to the app.
 */
const site = path.resolve(__dirname, '../website-next/src')
config.watchFolders = [...(config.watchFolders ?? []), ...['config', 'content', 'utils', 'components/Icon'].map((folder) => path.join(site, folder))]
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')]

module.exports = withNativeWind(config, { input: './global.css' })
