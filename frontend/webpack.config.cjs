const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = {
  mode: 'development',
  entry: './src/main.jsx',
  stats: 'errors-only',
  infrastructureLogging: {
    level: 'error',
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'bundle.js',
    publicPath: '/',
  },
  resolve: {
    extensions: ['.js', '.jsx'],
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: ['@babel/preset-env', ['@babel/preset-react', { runtime: 'automatic' }]],
          },
        },
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
    ],
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: './index.html',
    }),
  ],
  devServer: {
    port: 'auto',
    hot: true,
    historyApiFallback: true,
    client: {
      logging: 'error',
    },
    setupMiddlewares: (middlewares, devServer) => {
      const startTime = Date.now();
      devServer.compiler.hooks.done.tap('CustomBanner', () => {
        if (!devServer._printedBanner) {
          devServer._printedBanner = true;
          const port = devServer.server.address().port;
          const ms = Date.now() - startTime;
          console.log(`\n  \x1b[32m\x1b[1mBOOKSTORE V1.0\x1b[0m  ready in \x1b[1m${ms} ms\x1b[0m\n`);
          console.log(`  \x1b[32m➜\x1b[0m  \x1b[1mLocal:\x1b[0m   \x1b[36mhttp://localhost:${port}/\x1b[0m`);
          console.log(`  \x1b[32m➜\x1b[0m  \x1b[2mNetwork: use --host to expose\x1b[0m\n`);
        }
      });
      return middlewares;
    },
  },
};
