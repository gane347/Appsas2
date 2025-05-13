const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Disable the new package.json "exports" field resolution
config.resolver.unstable_enablePackageExports = false;

module.exports = config;