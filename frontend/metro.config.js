const path = require('path');
const {getDefaultConfig} = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
// The retailer configuration is shared with the sibling backend.
config.watchFolders = [path.resolve(__dirname, '../shared')];
module.exports = config;
