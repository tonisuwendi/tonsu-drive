import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';

import { AppText } from '../../../components/ui/AppText';

type GarageMessage = {
  type: string;
  value?: string | number;
};

export function GaragePreview() {
  const [status, setStatus] = useState('Loading 3D...');
  const [fps, setFps] = useState<number | null>(null);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as GarageMessage;

      if (message.type === 'ready') {
        setStatus('3D Preview');
      }

      if (message.type === 'fps' && typeof message.value === 'number') {
        setFps(message.value);
      }

      if (message.type === 'error') {
        setStatus(`3D Error: ${String(message.value)}`);
      }
    } catch {
      setStatus('Invalid garage message');
    }
  }, []);

  return (
    <View style={styles.container}>
      <WebView
        testID="garage-webview"
        source={{
          uri: 'file:///android_asset/garage/index.html',
        }}
        originWhitelist={['*']}
        javaScriptEnabled
        allowFileAccess
        scrollEnabled={false}
        setSupportMultipleWindows={false}
        mixedContentMode="never"
        onMessage={handleMessage}
        onError={() => {
          setStatus('Failed to load 3D garage');
        }}
        style={styles.webview}
      />

      <View pointerEvents="none" style={styles.status}>
        <AppText variant="caption" style={styles.statusText}>
          {status}
        </AppText>

        {fps !== null && (
          <AppText variant="caption" style={styles.statusText}>
            {fps} FPS
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#101927',
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: '#101927',
  },
  status: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusText: {
    color: '#B9D6F5',
  },
});
