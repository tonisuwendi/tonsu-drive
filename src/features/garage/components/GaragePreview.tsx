import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';

import { AppText } from '../../../components/ui/AppText';

type GarageMetrics = {
  fps: number;
  cpuRenderMs: number;
  drawCalls: number;
  pixelRatio: number;
};

type GarageMessage = {
  type: 'ready' | 'metrics' | 'model' | 'error';
  data?: GarageMetrics | string;
};

function isGarageMetrics(value: unknown): value is GarageMetrics {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const data = value as Partial<GarageMetrics>;

  return (
    typeof data.fps === 'number' &&
    typeof data.cpuRenderMs === 'number' &&
    typeof data.drawCalls === 'number' &&
    typeof data.pixelRatio === 'number'
  );
}

export function GaragePreview() {
  const [status, setStatus] = useState('Loading 3D...');
  const [metrics, setMetrics] = useState<GarageMetrics | null>(null);

  const [modelInfo, setModelInfo] = useState('');

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data) as GarageMessage;

      if (message.type === 'ready') {
        setStatus('3D Ready');
      }

      if (message.type === 'metrics' && isGarageMetrics(message.data)) {
        setMetrics(message.data);
      }

      if (message.type === 'model') {
        setModelInfo(String(message.data ?? ''));
      }

      if (message.type === 'error') {
        setStatus(`3D Error: ${String(message.data)}`);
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

      <View pointerEvents="none" style={styles.diagnostics}>
        {metrics ? (
          <View style={styles.metricsRow}>
            <AppText variant="caption" style={styles.metric}>
              {metrics.fps} FPS
            </AppText>

            <AppText variant="caption" style={styles.metric}>
              {metrics.cpuRenderMs.toFixed(1)} ms CPU
            </AppText>

            <AppText variant="caption" style={styles.metric}>
              {metrics.drawCalls} calls
            </AppText>

            <AppText variant="caption" style={styles.metric}>
              DPR {metrics.pixelRatio.toFixed(1)}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" style={styles.metric}>
            {status}
          </AppText>
        )}

        {modelInfo ? (
          <AppText variant="caption" style={styles.modelInfo}>
            {modelInfo}
          </AppText>
        ) : null}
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

  diagnostics: {
    position: 'absolute',
    top: 54,
    left: 12,
    right: 12,
    gap: 6,
  },

  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    alignItems: 'center',
  },

  metric: {
    color: '#B9D6F5',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },

  modelInfo: {
    color: '#7DDEB5',
    fontSize: 12,
  },
});
