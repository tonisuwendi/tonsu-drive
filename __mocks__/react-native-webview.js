const React = require('react');
const { View } = require('react-native');

function WebView(props) {
  return React.createElement(View, {
    testID: props.testID || 'mock-webview',
  });
}

module.exports = {
  __esModule: true,
  default: WebView,
};
