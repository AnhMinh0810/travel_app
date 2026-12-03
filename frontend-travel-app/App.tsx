import 'react-native-gesture-handler'; // phải import đầu tiên
import React from 'react';
import { StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';

/**
 * Root component:
 * - GestureHandlerRootView bọc ngoài cùng để kích hoạt react-native-gesture-handler
 *   (cần thiết cho DraggableFlatList và các gesture trên toàn app).
 * - AuthProvider bọc toàn bộ app để mọi màn hình đều có thể dùng useAuth() hook.
 */
export default function App() {
  return (
    <GestureHandlerRootView style={styles.flex}>
      <AuthProvider>
        <StatusBar style="auto" />
        <AppNavigator />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
