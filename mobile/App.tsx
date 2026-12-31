import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, BackHandler, Linking, Pressable,
  StyleSheet, Text, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { HOME_URL, navigationAction } from './src/navigation';

export default function App() {
  const webView = useRef<WebView<object>>(null);
  const canGoBackRef = useRef(false);
  const externalPromptOpen = useRef(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [source, setSource] = useState({ uri: HOME_URL });
  const [session, setSession] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBackRef.current) return false;
      webView.current?.goBack();
      return true;
    });
    return () => subscription.remove();
  }, []);

  function showLoadError() {
    setLoading(false);
    setFailed(true);
  }

  function retry() {
    canGoBackRef.current = false;
    setCanGoBack(false);
    setFailed(false);
    setLoading(true);
    setSource({ uri: HOME_URL });
    setSession((value) => value + 1);
  }

  function confirmExternal(url: string) {
    if (externalPromptOpen.current) return;
    externalPromptOpen.current = true;
    const close = () => { externalPromptOpen.current = false; };
    Alert.alert('Abrir fuera de CalorIA',
      'Este enlace se abrirá en tu navegador o aplicación de correo. ¿Querés continuar?', [
        { text: 'Cancelar', style: 'cancel', onPress: close },
        { text: 'Abrir', onPress: () => {
          close();
          void Linking.openURL(url).catch(() => {
            Alert.alert('No se pudo abrir el enlace', 'Intentá nuevamente más tarde.');
          });
        } },
      ], { cancelable: true, onDismiss: close });
  }

  function handleNavigation(url: string, newWindow = false) {
    const action = navigationAction(url);
    if (action === 'internal') {
      if (newWindow) setSource({ uri: url });
      return true;
    }
    if (action === 'external') confirmExternal(url);
    else Alert.alert('Enlace no compatible',
      'Esta acción todavía no está disponible dentro de la app.');
    return false;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.toolbar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Volver a la página anterior"
            accessibilityState={{ disabled: !canGoBack }} disabled={!canGoBack}
            onPress={() => webView.current?.goBack()}
            style={[styles.button, !canGoBack && styles.disabled]}>
            <Text style={styles.buttonText}>Volver</Text>
          </Pressable>
          <Text style={styles.title} accessibilityRole="header">CalorIA</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Recargar CalorIA"
            onPress={() => {
              if (failed) retry();
              else webView.current?.reload();
            }} style={styles.button}>
            <Text style={styles.buttonText}>Recargar</Text>
          </Pressable>
        </View>
        {loading && !failed && (
          <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel="Cargando CalorIA">
            <ActivityIndicator color="#77E5B4" />
            <Text style={styles.body}>Cargando CalorIA…</Text>
          </View>
        )}
        <View style={styles.content}>
          <WebView<object>
            key={session}
            ref={webView}
            source={source}
            style={styles.webView}
            // Catch every navigation here instead of letting WebView auto-open schemes.
            originWhitelist={['*']}
            onShouldStartLoadWithRequest={(request) => {
              if (request.isTopFrame === false) {
                return navigationAction(request.url) === 'internal';
              }
              return handleNavigation(request.url);
            }}
            onOpenWindow={({ nativeEvent }) => handleNavigation(nativeEvent.targetUrl, true)}
            onNavigationStateChange={(state) => {
              canGoBackRef.current = state.canGoBack;
              setCanGoBack(state.canGoBack);
            }}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            onError={showLoadError}
            onHttpError={showLoadError}
            onContentProcessDidTerminate={showLoadError}
            onRenderProcessGone={showLoadError}
            renderError={() => <View />}
            javaScriptEnabled
            domStorageEnabled
            allowsBackForwardNavigationGestures
            allowsInlineMediaPlayback
            mediaCapturePermissionGrantType="prompt"
            javaScriptCanOpenWindowsAutomatically={false}
            setSupportMultipleWindows
            mixedContentMode="never"
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            geolocationEnabled={false}
            thirdPartyCookiesEnabled={false}
            webviewDebuggingEnabled={false}
          />
          {failed && (
            <View style={styles.error} accessibilityLiveRegion="polite">
              <Text style={styles.errorTitle}>No pudimos cargar CalorIA</Text>
              <Text style={styles.body}>Revisá tu conexión a internet e intentá de nuevo.</Text>
              <Pressable accessibilityRole="button" onPress={retry} style={styles.button}>
                <Text style={styles.buttonText}>Reintentar</Text>
              </Pressable>
            </View>
          )}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#10231C' },
  toolbar: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', padding: 8, gap: 6 },
  title: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  button: { minHeight: 48, minWidth: 64, padding: 12, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#214436' },
  buttonText: { color: '#A4F2CE', fontWeight: '600', fontSize: 15 },
  disabled: { opacity: 0.4 },
  content: { flex: 1 },
  webView: { flex: 1, backgroundColor: '#10231C' },
  loading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 8, gap: 8 },
  body: { fontSize: 16, color: '#D5E7DE', textAlign: 'center' },
  error: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#10231C',
    alignItems: 'center', justifyContent: 'center', padding: 24, gap: 20 },
  errorTitle: { fontSize: 22, color: '#FFFFFF', textAlign: 'center', fontWeight: '700' },
});
