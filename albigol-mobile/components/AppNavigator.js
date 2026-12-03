import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';
import Inicio from './screens/Inicio';
import DetalleCamiseta from './screens/DetalleCamiseta';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Inicio" component={Inicio} options={{ title: 'Artículos deportivos' }} />
        <Stack.Screen name="DetalleCamiseta" component={DetalleCamiseta} options={{ title: 'Detalle de producto' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
