// babel.config.js
module.exports = function(api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Outros plugins podem estar aqui, mas...
      'react-native-reanimated/plugin', // ...este DEVE SER O ÚLTIMO.
    ],
  };
};