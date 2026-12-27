const path = require('path');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = (_env, argv = {}) => ({
  context: __dirname,
  entry: './index.web.js',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'bundle.js',
  },
  mode: 'development',
  devServer: {
    host: '127.0.0.1',
    port: 3000,
    open: true,
    hot: true,
    // Webpack 5 dev-server expects `proxy` as an array of rule objects
    proxy: [
      {
        context: ['/api'],
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    ],
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx|ts|tsx)$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            babelrc: false,
            configFile: false,
            presets: [
              ['@babel/preset-env', {loose: true}],
              '@babel/preset-react',
              '@babel/preset-typescript',
            ],
          },
        },
      },
      {test: /\.(ttf|otf|woff2?)$/i, type: 'asset/resource'},
      {
        test: /\.(png|jpe?g|gif|svg)$/i,
        type: 'asset/resource',
      },
    ],
  },
  resolve: {
    extensions: [
      '.web.tsx',
      '.web.ts',
      '.web.js',
      '.tsx',
      '.ts',
      '.js',
      '.jsx',
    ],
    alias: {
      'react-native$': 'react-native-web',
    },
  },
  plugins: [
    new webpack.DefinePlugin({
      __DEV__: JSON.stringify(argv.mode !== 'production'),
    }),
    new HtmlWebpackPlugin({
      template: './public/index.html',
    }),
  ],
});
